import { and, desc, eq, ne } from "drizzle-orm"
import { Hono } from "hono"
import * as z from "zod"
import type { FileInfo } from "../../shared/types.ts"
import { equipment, files, orgs, requests, subscriptions } from "../db/index.ts"
import { MAX_FILE, purge, serveFile, storeFile } from "../lib/files.ts"
import { allow, ApiError, type AppEnv, type Ctx, notFound, parse } from "../lib/http.ts"
import { requireMember } from "../lib/session.ts"

const targetSchema = z.object({ entityType: z.enum(["equipment", "request", "subscription", "workspace"]), entityId: z.string(), role: z.enum(["photo", "document", "logo"]) })
type Target = z.infer<typeof targetSchema>

/** Files follow the rules of whatever they're attached to. */
async function assertAccess(c: Ctx, t: { entityType: string; entityId: string; role: string }, write: boolean): Promise<void> {
  const { db, org, member } = c.var
  const deny = () => new ApiError(write ? 403 : 404, write ? "You don't have permission to change these files." : "That file was deleted.")
  if (t.entityType === "equipment") {
    if (!allow(c, "equipment.manage") && (write || t.role !== "photo")) throw deny()
    if (write && !(await db.$count(equipment, and(eq(equipment.id, t.entityId), eq(equipment.orgId, org.id))))) throw notFound("That asset")
  } else if (t.entityType === "request") {
    const [row] = await db.select({ by: requests.requesterId }).from(requests).where(and(eq(requests.id, t.entityId), eq(requests.orgId, org.id)))
    if (!row) throw notFound("That request")
    if (!allow(c, "requests.manage") && row.by !== member.id) throw deny()
  } else if (t.entityType === "subscription") {
    if (!allow(c, "subscriptions.manage")) throw deny()
    if (write && !(await db.$count(subscriptions, and(eq(subscriptions.id, t.entityId), eq(subscriptions.orgId, org.id))))) throw notFound("That subscription")
  } else if (write && (!allow(c, "workspace.manage") || t.entityId !== org.id || t.role !== "logo")) throw deny()
}

export const fileRoutes = new Hono<AppEnv>()
  .use(requireMember)

  .post("/", async (c) => {
    if (Number(c.req.header("content-length") ?? 0) > MAX_FILE + 100_000) throw new ApiError(413, "Files can be up to 15 MB.")
    const form = await c.req.formData().catch(() => { throw new ApiError(400, "That upload couldn't be read. Try again.") })
    const target: Target = parse(targetSchema, { entityType: form.get("entityType"), entityId: form.get("entityId"), role: form.get("role") })
    const file = form.get("file")
    if (!(file instanceof File)) throw new ApiError(400, "Choose a file to upload.")
    await assertAccess(c, target, true)
    const { db, org, member } = c.var
    const row = await storeFile(c, org.id, { ...target, name: file.name, mime: file.type, bytes: await file.arrayBuffer(), uploadedBy: member.id })
    if (target.entityType === "workspace") {
      await db.update(orgs).set({ logoFileId: row.id }).where(eq(orgs.id, org.id))
      const old = await db.delete(files).where(and(eq(files.orgId, org.id), eq(files.entityType, "workspace"), ne(files.id, row.id))).returning({ id: files.id })
      await purge(c, old.map((f) => `${org.id}/${f.id}`))
    }
    // The newest photo becomes the cover; an earlier one can be picked again from the gallery.
    if (target.entityType === "equipment" && target.role === "photo") {
      await db.update(equipment).set({ photoFileId: row.id, updatedAt: Date.now() }).where(eq(equipment.id, target.entityId))
    }
    return c.json({ id: row.id, name: row.name, mime: row.mime, size: row.size, role: row.role, createdAt: row.createdAt } satisfies FileInfo, 201)
  })

  .get("/:id", async (c) => {
    const [row] = await c.var.db.select().from(files).where(and(eq(files.id, c.req.param("id")), eq(files.orgId, c.var.org.id)))
    if (!row) throw new ApiError(404, "That file was deleted.")
    await assertAccess(c, row, false)
    return serveFile(c, c.var.org.id, row.id)
  })

  .post("/:id/cover", async (c) => {
    const { db, org } = c.var
    const [row] = await db.select().from(files).where(and(eq(files.id, c.req.param("id")), eq(files.orgId, org.id)))
    if (!row || row.entityType !== "equipment" || row.role !== "photo") throw notFound("That photo")
    await assertAccess(c, row, true)
    await db.update(equipment).set({ photoFileId: row.id, updatedAt: Date.now() }).where(eq(equipment.id, row.entityId))
    return c.json({ ok: true })
  })

  .delete("/:id", async (c) => {
    const { db, org } = c.var
    const [row] = await db.select().from(files).where(and(eq(files.id, c.req.param("id")), eq(files.orgId, org.id)))
    if (!row) return c.json({ ok: true })
    await assertAccess(c, row, true)
    await db.delete(files).where(eq(files.id, row.id))
    await purge(c, [`${org.id}/${row.id}`])
    if (row.entityType === "workspace") await db.update(orgs).set({ logoFileId: null }).where(and(eq(orgs.id, org.id), eq(orgs.logoFileId, row.id)))
    if (row.entityType === "equipment" && row.role === "photo") {
      const [next] = await db.select({ id: files.id }).from(files)
        .where(and(eq(files.orgId, org.id), eq(files.entityType, "equipment"), eq(files.entityId, row.entityId), eq(files.role, "photo"))).orderBy(desc(files.createdAt)).limit(1)
      await db.update(equipment).set({ photoFileId: next?.id ?? null, updatedAt: Date.now() }).where(and(eq(equipment.id, row.entityId), eq(equipment.photoFileId, row.id)))
    }
    return c.json({ ok: true })
  })
