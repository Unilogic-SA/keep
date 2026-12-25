import { and, asc, eq } from "drizzle-orm"
import { Hono } from "hono"
import { normalizeCode } from "../../shared/domain.ts"
import { publicCommentSchema, publicRequestSchema } from "../../shared/schemas.ts"
import type { PublicRequest, PublicTag } from "../../shared/types.ts"
import { batch, categories, equipment, orgs, requestComments, requests, tags } from "../db/index.ts"
import { newId } from "../lib/crypto.ts"
import { assertFile, serveFile, storeFile } from "../lib/files.ts"
import { ApiError, type AppEnv, body, clientIp, type Ctx, notFound, parse, rateLimit } from "../lib/http.ts"
import { notifyLater } from "../lib/log.ts"
import { createRequest } from "../lib/requests.ts"
import { hydrateOrg } from "../lib/session.ts"

/**
 * What someone holding a labelled item can reach without an account. A label code
 * reveals only the item's name and state, never who has it, its cost or its serial number.
 */
async function loadTag(c: Ctx) {
  const [row] = await c.var.db.select({ org: orgs, item: equipment, category: categories }).from(tags)
    .innerJoin(orgs, eq(orgs.id, tags.orgId)).leftJoin(equipment, eq(equipment.id, tags.equipmentId)).leftJoin(categories, eq(categories.id, equipment.categoryId))
    .where(eq(tags.code, normalizeCode(c.req.param("code")!)))
  if (!row) throw new ApiError(404, "We don't recognise this label. It may have been replaced.")
  return { ...row, org: hydrateOrg(row.org) }
}

async function loadTracked(c: Ctx) {
  const [row] = await c.var.db.select({ request: requests, org: orgs, item: equipment.name }).from(requests)
    .innerJoin(orgs, eq(orgs.id, requests.orgId)).leftJoin(equipment, eq(equipment.id, requests.equipmentId))
    .where(eq(requests.trackToken, c.req.param("token")!))
  if (!row) throw notFound("That request")
  c.set("org", hydrateOrg(row.org))
  return row
}

export const publicRoutes = new Hono<AppEnv>()
  .get("/tag/:code", async (c) => {
    const { org, item, category } = await loadTag(c)
    return c.json({
      workspace: org.name, logo: Boolean(org.logoFileId), foundMessage: org.settings.foundMessage, acceptsRequests: org.settings.publicRequests, accent: org.settings.accent,
      contact: { phone: org.settings.phone, email: org.settings.email, website: org.settings.website },
      item: item && {
        name: item.name, assetTag: item.assetTag, icon: category?.icon ?? "package", category: category?.name ?? null, status: item.status, hasPhoto: Boolean(item.photoFileId),
      },
    } satisfies PublicTag)
  })

  .get("/tag/:code/photo", async (c) => {
    const { org, item } = await loadTag(c)
    if (!item?.photoFileId) throw notFound("That photo")
    return serveFile(c, org.id, item.photoFileId, "public, max-age=3600")
  })

  .get("/tag/:code/logo", async (c) => {
    const { org } = await loadTag(c)
    if (!org.logoFileId) throw notFound("That logo")
    return serveFile(c, org.id, org.logoFileId, "public, max-age=3600")
  })

  .post("/tag/:code/requests", async (c) => {
    await rateLimit(c.env.PUBLIC_LIMITER, clientIp(c))
    const { org, item } = await loadTag(c)
    if (!org.settings.publicRequests) throw new ApiError(403, `${org.name} only takes requests from people who are signed in.`)
    if (!item) throw new ApiError(409, "This label isn't on anything yet, so there's nothing to report.")
    const form = await c.req.formData().catch(() => { throw new ApiError(400, "That form couldn't be read. Try again.") })
    let payload: unknown
    try {
      payload = JSON.parse(String(form.get("request")))
    } catch {
      throw new ApiError(400, "That form couldn't be read. Try again.")
    }
    const input = parse(publicRequestSchema, payload)
    const photos = form.getAll("photos").filter((f): f is File => f instanceof File)
    if (photos.length > 3) throw new ApiError(422, "Add up to 3 photos.")
    for (const p of photos) assertFile("photo", p.type, p.size)
    c.set("org", org)
    const { id, trackToken, number } = await createRequest(c, {
      type: input.type, title: input.title, body: input.body, equipmentId: item.id,
      requesterId: null, requesterName: input.name, requesterEmail: input.email, viaLabel: true,
    })
    for (const p of photos) {
      await storeFile(c, org.id, { entityType: "request", entityId: id, role: "photo", name: p.name, mime: p.type, bytes: await p.arrayBuffer(), uploadedBy: null })
    }
    return c.json({ number, trackToken }, 201)
  })

  .get("/requests/:token", async (c) => {
    const { request, org, item } = await loadTracked(c)
    const comments = await c.var.db.select().from(requestComments)
      .where(and(eq(requestComments.requestId, request.id), eq(requestComments.internal, false))).orderBy(asc(requestComments.createdAt))
    return c.json({
      workspace: org.name, logo: Boolean(org.logoFileId), accent: hydrateOrg(org).settings.accent, number: request.number, title: request.title, body: request.body, status: request.status, type: request.type, item,
      createdAt: request.createdAt,
      comments: comments.map((x) => ({ authorName: x.authorName, body: x.body, createdAt: x.createdAt, mine: x.memberId === null || x.memberId === request.requesterId })),
    } satisfies PublicRequest)
  })

  .get("/requests/:token/logo", async (c) => {
    const { org } = await loadTracked(c)
    if (!org.logoFileId) throw notFound("That logo")
    return serveFile(c, org.id, org.logoFileId, "public, max-age=3600")
  })

  .post("/requests/:token/comments", async (c) => {
    await rateLimit(c.env.PUBLIC_LIMITER, clientIp(c))
    const input = await body(c, publicCommentSchema)
    const { request } = await loadTracked(c)
    const { db } = c.var
    await batch(db, [
      db.insert(requestComments).values({ id: newId(), requestId: request.id, memberId: null, authorName: request.requesterName, body: input.body, createdAt: Date.now() }),
      // Writing back on a closed request opens it again, so a reply is never missed.
      db.update(requests).set({ updatedAt: Date.now(), ...(request.closedAt ? { status: "open", closedAt: null } : {}) }).where(eq(requests.id, request.id)),
    ])
    notifyLater(c, request.assigneeId ? [request.assigneeId] : "requests.manage", {
      kind: "request", title: `${request.requesterName} replied on #${request.number}`, body: input.body, link: `/requests/${request.id}`,
    })
    return c.json({ ok: true }, 201)
  })
