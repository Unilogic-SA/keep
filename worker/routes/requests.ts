import { and, asc, desc, eq, inArray } from "drizzle-orm"
import { Hono } from "hono"
import { can, shortDay } from "../../shared/domain.ts"
import { commentSchema, requestCreateSchema, requestUpdateSchema } from "../../shared/schemas.ts"
import type { RequestDetail, RequestRow } from "../../shared/types.ts"
import { activity, batch, bookingItems, bookings, equipment, files, insertMany, requestComments, requests, type Statement } from "../db/index.ts"
import { newId } from "../lib/crypto.ts"
import { checkoutStatements, findConflicts, FAR_FUTURE, loadItems, returnStatements } from "../lib/equipment.ts"
import { deleteFilesFor } from "../lib/files.ts"
import { allow, ApiError, type AppEnv, body, type Ctx, isUniqueViolation, need, notFound, patchBody } from "../lib/http.ts"
import { diff, logActivity, logItems, notifyLater } from "../lib/log.ts"
import { assertOwned, getMember } from "../lib/refs.ts"
import { createRequest, requestColumns, resolveStatements, tellRequester } from "../lib/requests.ts"
import { requireMember } from "../lib/session.ts"

/** Members can follow only what they filed themselves. */
async function load(c: Ctx) {
  const [row] = await c.var.db.select().from(requests).where(and(eq(requests.id, c.req.param("id")!), eq(requests.orgId, c.var.org.id)))
  if (!row || (!allow(c, "requests.manage") && row.requesterId !== c.var.member.id)) throw notFound("That request")
  return row
}

export const requestRoutes = new Hono<AppEnv>()
  .use(requireMember)

  .get("/", async (c) => c.json(await c.var.db.select(requestColumns).from(requests).leftJoin(equipment, eq(equipment.id, requests.equipmentId))
    .where(and(eq(requests.orgId, c.var.org.id), allow(c, "requests.manage") ? undefined : eq(requests.requesterId, c.var.member.id)))
    .orderBy(desc(requests.createdAt)).limit(1000) satisfies RequestRow[]))

  .post("/", async (c) => {
    const input = await body(c, requestCreateSchema)
    if (input.neededFrom && input.neededTo && input.neededTo < input.neededFrom) {
      throw new ApiError(422, "The end date is before the start date.", { neededTo: "Choose a later date" })
    }
    await assertOwned(c, { equipment: input.equipmentId })
    const { member } = c.var
    const { id, number } = await createRequest(c, { ...input, requesterId: member.id, requesterName: member.name, requesterEmail: null, viaLabel: false })
    return c.json({ id, number }, 201)
  })

  .get("/:id", async (c) => {
    const row = await load(c)
    const { db, org } = c.var
    const manage = allow(c, "requests.manage")
    const [[item], comments, attachments, log] = await Promise.all([
      db.select({
        id: equipment.id, name: equipment.name, assetTag: equipment.assetTag, status: equipment.status, photoFileId: equipment.photoFileId, holderId: equipment.holderId,
      }).from(equipment).where(and(eq(equipment.orgId, org.id), eq(equipment.id, row.equipmentId ?? ""))),
      db.select().from(requestComments).where(eq(requestComments.requestId, row.id)).orderBy(asc(requestComments.createdAt)),
      db.select().from(files).where(and(eq(files.orgId, org.id), eq(files.entityType, "request"), eq(files.entityId, row.id))).orderBy(asc(files.createdAt)),
      db.select().from(activity).where(and(eq(activity.orgId, org.id), eq(activity.entityType, "request"), eq(activity.entityId, row.id))).orderBy(asc(activity.createdAt)),
    ])
    return c.json({
      ...row, equipmentName: item?.name ?? null, equipment: item ?? null, comments: comments.filter((x) => manage || !x.internal), files: attachments, activity: log,
    } satisfies RequestDetail)
  })

  .patch("/:id", need("requests.manage"), async (c) => {
    const input = await patchBody(c, requestUpdateSchema)
    const row = await load(c)
    const { db, member } = c.var
    if (input.assigneeId) {
      const assignee = await getMember(c, input.assigneeId)
      if (!assignee.active || !can(assignee.role, "requests.manage")) throw new ApiError(422, `${assignee.name} can't handle requests. Make them a manager first.`)
    }
    const changes = diff(row, input)
    if (!changes) return c.json({ ok: true })
    const closed = input.status === "resolved" || input.status === "declined"
    await batch(db, [
      db.update(requests).set({ ...input, ...(input.status ? { closedAt: closed ? Date.now() : null } : {}), updatedAt: Date.now() }).where(eq(requests.id, row.id)),
      logActivity(c, { type: "request", id: row.id, name: row.title }, "updated", { changes }),
    ])
    if (input.assigneeId && input.assigneeId !== row.assigneeId) {
      notifyLater(c, [input.assigneeId], { kind: "request", title: `${member.name} assigned you #${row.number}`, body: row.title, link: `/requests/${row.id}` })
    }
    if (changes.status) {
      const verb = { open: "was reopened", in_progress: "is being looked at", resolved: "is resolved", declined: "was declined" }[input.status!]
      tellRequester(c, row, `Your request #${row.number} ${verb}`, row.title)
    }
    return c.json({ ok: true })
  })

  .post("/:id/comments", async (c) => {
    const input = await body(c, commentSchema)
    const row = await load(c)
    const { db, member } = c.var
    const manage = allow(c, "requests.manage")
    const internal = manage && input.internal
    const reopen = member.id === row.requesterId && !manage && row.closedAt !== null
    const id = newId()
    await batch(db, [
      db.insert(requestComments).values({ id, requestId: row.id, memberId: member.id, authorName: member.name, body: input.body, internal, createdAt: Date.now() }),
      db.update(requests).set({ updatedAt: Date.now(), ...(reopen ? { status: "open", closedAt: null } : {}) }).where(eq(requests.id, row.id)),
    ])
    if (manage && !internal && member.id !== row.requesterId) tellRequester(c, row, `${member.name} replied to your request #${row.number}`, input.body)
    const notice = { kind: "request", title: `${member.name} ${internal ? "left a note" : "commented"} on #${row.number}`, body: input.body, link: `/requests/${row.id}` }
    if (row.assigneeId && row.assigneeId !== row.requesterId) notifyLater(c, [row.assigneeId], notice)
    else if (!manage) notifyLater(c, "requests.manage", notice)
    return c.json({ id }, 201)
  })

  /** Does what was asked for in one step: hands the item over, books it for later, or takes it back. */
  .post("/:id/fulfil", need("requests.manage"), async (c) => {
    const row = await load(c)
    const { db, org, today, member } = c.var
    if (row.closedAt) throw new ApiError(409, "This request is already closed.")
    if (!row.equipmentId) throw new ApiError(422, "This request isn't about a specific item.")
    const [item] = await loadItems(c, [row.equipmentId])
    const statements: Statement[] = []
    let outcome: string
    if (row.type === "borrow") {
      if (!row.requesterId) throw new ApiError(422, `${row.requesterName} isn't in this workspace. Add them under People, then give it to them.`)
      const person = await getMember(c, row.requesterId)
      const later = row.neededFrom !== null && row.neededFrom > today
      const from = later ? row.neededFrom! : today
      const until = row.neededTo && row.neededTo >= from ? row.neededTo : null
      const [clash] = await findConflicts(db, org.id, today, [item!.id], from, until ?? (later ? from : FAR_FUTURE))
      if (clash) throw new ApiError(409, `${clash.equipmentName}: ${clash.reason}.`)
      if (later) {
        const id = newId()
        statements.push(
          db.insert(bookings).values({ id, orgId: org.id, title: row.title, memberId: person.id, startsOn: from, endsOn: until ?? from, createdBy: member.id, createdAt: Date.now() }),
          ...insertMany(db, bookingItems, [{ bookingId: id, equipmentId: item!.id }]),
        )
        outcome = `${item!.name} is booked for you from ${shortDay(from)}`
      } else {
        statements.push(...checkoutStatements(db, org.id, [item!], person, { dueOn: until, project: null, note: row.title }), ...logItems(c, [item!], "checked_out", { to: person.name, dueOn: until }))
        outcome = `${item!.name} is ${until ? "with you" : "yours to use"}`
      }
    } else if (row.type === "return") {
      if (item!.status !== "out") throw new ApiError(409, `${item!.name} isn't with anyone.`)
      statements.push(...returnStatements(db, org.id, [item!.id], { status: "available" }), ...logItems(c, [item!], "returned"))
      outcome = `${item!.name} is back, thanks`
    } else {
      throw new ApiError(422, "Only borrow and return requests can be completed this way.")
    }
    try {
      await batch(db, [...statements, ...resolveStatements(c, row)])
    } catch (error) {
      if (isUniqueViolation(error, "checkouts.equipment_id")) throw new ApiError(409, "Someone just took that item. Refresh and try again.")
      throw error
    }
    tellRequester(c, row, outcome, `Request #${row.number}: ${row.title}`)
    return c.json({ ok: true })
  })

  .post("/delete", need("requests.manage"), async (c) => {
    const { ids } = await c.req.json<{ ids: string[] }>().catch(() => ({ ids: [] as string[] }))
    if (!Array.isArray(ids) || !ids.length || ids.length > 50) throw new ApiError(400, "Choose the requests to delete.")
    const { db, org } = c.var
    const rows = await db.select({ id: requests.id }).from(requests).where(and(eq(requests.orgId, org.id), inArray(requests.id, ids)))
    await deleteFilesFor(c, "request", rows.map((r) => r.id))
    await db.delete(requests).where(and(eq(requests.orgId, org.id), inArray(requests.id, rows.map((r) => r.id))))
    return c.json({ ok: true })
  })
