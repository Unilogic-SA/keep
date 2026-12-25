import { and, asc, desc, eq, sql } from "drizzle-orm"
import { Hono } from "hono"
import { parseScan } from "../../shared/domain.ts"
import { auditCompleteSchema, auditScanSchema, auditSchema } from "../../shared/schemas.ts"
import type { AuditDetail, AuditRow, AuditScanResult } from "../../shared/types.ts"
import { auditItems, audits, batch, categories, equipment, inList, insertMany, locations, members, tags } from "../db/index.ts"
import { newId } from "../lib/crypto.ts"
import { ApiError, type AppEnv, body, type Ctx, need, notFound } from "../lib/http.ts"
import { logActivity, logItems } from "../lib/log.ts"
import { assertOwned } from "../lib/refs.ts"
import { requireMember } from "../lib/session.ts"

const tally = (test: string) => sql<number>`(select count(*) from audit_items i where i.audit_id = "audits"."id" and ${sql.raw(test)})`
const columns = {
  id: audits.id, name: audits.name, scope: audits.scope, startedBy: members.name, createdAt: audits.createdAt, completedAt: audits.completedAt,
  expected: tally("i.expected = 1"), found: tally("i.expected = 1 and i.scanned_at is not null"), extra: tally("i.expected = 0"),
}

async function load(c: Ctx): Promise<AuditRow> {
  const [row] = await c.var.db.select(columns).from(audits).leftJoin(members, eq(members.id, audits.startedBy))
    .where(and(eq(audits.id, c.req.param("id")!), eq(audits.orgId, c.var.org.id)))
  if (!row) throw notFound("That stocktake")
  return row
}

export const auditRoutes = new Hono<AppEnv>()
  .use(requireMember, need("audits.manage"))

  .get("/", async (c) => c.json(await c.var.db.select(columns).from(audits).leftJoin(members, eq(members.id, audits.startedBy))
    .where(eq(audits.orgId, c.var.org.id)).orderBy(desc(audits.createdAt)).limit(200) satisfies AuditRow[]))

  .post("/", async (c) => {
    const { name, categoryId, locationId } = await body(c, auditSchema)
    await assertOwned(c, { category: categoryId, location: locationId })
    const { db, org, member } = c.var
    const [items, cats, locs] = await Promise.all([
      db.select({ id: equipment.id }).from(equipment).where(and(
        eq(equipment.orgId, org.id), sql`${equipment.status} not in ('lost', 'retired')`,
        categoryId ? eq(equipment.categoryId, categoryId) : undefined, locationId ? eq(equipment.locationId, locationId) : undefined,
      )),
      db.select({ name: categories.name }).from(categories).where(eq(categories.id, categoryId ?? "")),
      db.select({ name: locations.name }).from(locations).where(eq(locations.id, locationId ?? "")),
    ])
    if (!items.length) throw new ApiError(422, "There are no assets in that selection to count.")
    const id = newId()
    await batch(db, [
      db.insert(audits).values({ id, orgId: org.id, name, scope: [cats[0]?.name, locs[0]?.name].filter(Boolean).join(" in ") || "Everything", startedBy: member.id, createdAt: Date.now() }),
      ...insertMany(db, auditItems, items.map((i) => ({ auditId: id, equipmentId: i.id }))),
      logActivity(c, { type: "audit", id, name }, "created", { count: items.length }),
    ])
    return c.json({ id }, 201)
  })

  .get("/:id", async (c) => {
    const audit = await load(c)
    const items = await c.var.db.select({
      equipmentId: equipment.id, name: equipment.name, assetTag: equipment.assetTag, status: equipment.status, holderId: equipment.holderId,
      locationId: equipment.locationId, expected: auditItems.expected, scannedAt: auditItems.scannedAt, scannedBy: auditItems.scannedBy,
    }).from(auditItems).innerJoin(equipment, eq(equipment.id, auditItems.equipmentId)).where(eq(auditItems.auditId, audit.id)).orderBy(asc(equipment.assetTag))
    return c.json({ ...audit, items } satisfies AuditDetail)
  })

  .post("/:id/scan", async (c) => {
    const input = await body(c, auditScanSchema)
    const audit = await load(c)
    if (audit.completedAt) throw new ApiError(409, "This stocktake is finished.")
    const { db, org, member } = c.var
    let equipmentId = input.equipmentId ?? null
    if (!equipmentId) {
      const code = parseScan(input.code!)
      if (!code) throw new ApiError(422, "That isn't a Keep label.")
      const [tag] = await db.select().from(tags).where(and(eq(tags.code, code), eq(tags.orgId, org.id)))
      if (!tag) throw new ApiError(404, "That label belongs to someone else, or it was replaced.")
      if (!tag.equipmentId) throw new ApiError(409, "That label isn't on anything yet.")
      equipmentId = tag.equipmentId
    }
    const [item] = await db.select().from(equipment).where(and(eq(equipment.id, equipmentId), eq(equipment.orgId, org.id)))
    if (!item) throw notFound("That asset")
    const [existing] = await db.select().from(auditItems).where(and(eq(auditItems.auditId, audit.id), eq(auditItems.equipmentId, item.id)))
    const outcome = existing?.scannedAt ? "already" : existing ? "found" : "extra"
    const now = Date.now()
    if (outcome !== "already") {
      await batch(db, [
        db.insert(auditItems).values({ auditId: audit.id, equipmentId: item.id, expected: false, scannedAt: now, scannedBy: member.name })
          .onConflictDoUpdate({ target: [auditItems.auditId, auditItems.equipmentId], set: { scannedAt: now, scannedBy: member.name } }),
        // Holding a lost item in your hand means it isn't lost any more.
        db.update(equipment).set({ lastSeenAt: now, ...(item.status === "lost" ? { status: "available", updatedAt: now } : {}) }).where(eq(equipment.id, item.id)),
        ...(item.status === "lost" ? logItems(c, [item], "found") : []),
      ])
    }
    return c.json({ equipmentId: item.id, name: item.name, assetTag: item.assetTag, outcome } satisfies AuditScanResult)
  })

  .post("/:id/unscan", async (c) => {
    const { equipmentId } = await body(c, auditScanSchema)
    const audit = await load(c)
    if (audit.completedAt) throw new ApiError(409, "This stocktake is finished.")
    const { db } = c.var
    const row = and(eq(auditItems.auditId, audit.id), eq(auditItems.equipmentId, equipmentId ?? ""))
    await batch(db, [
      db.delete(auditItems).where(and(row, eq(auditItems.expected, false))),
      db.update(auditItems).set({ scannedAt: null, scannedBy: null }).where(row),
    ])
    return c.json({ ok: true })
  })

  .post("/:id/complete", async (c) => {
    const { markMissingLost } = await body(c, auditCompleteSchema)
    const audit = await load(c)
    if (audit.completedAt) throw new ApiError(409, "This stocktake is already finished.")
    const { db, org } = c.var
    // Only items that should have been on the shelf count as missing. Whatever is out or in repair has an explanation.
    const missing = markMissingLost
      ? await db.select({ id: equipment.id, name: equipment.name }).from(auditItems).innerJoin(equipment, eq(equipment.id, auditItems.equipmentId))
        .where(and(eq(auditItems.auditId, audit.id), eq(auditItems.expected, true), sql`${auditItems.scannedAt} is null`, eq(equipment.status, "available")))
      : []
    await batch(db, [
      db.update(audits).set({ completedAt: Date.now() }).where(eq(audits.id, audit.id)),
      db.update(equipment).set({ status: "lost", updatedAt: Date.now() }).where(and(eq(equipment.orgId, org.id), inList(equipment.id, missing.map((m) => m.id)))),
      ...logItems(c, missing, "updated", { changes: { status: ["available", "lost"] }, stocktake: audit.name }),
      logActivity(c, { type: "audit", id: audit.id, name: audit.name }, "completed", { found: audit.found, expected: audit.expected }),
    ])
    return c.json({ ok: true })
  })

  .delete("/:id", async (c) => {
    const audit = await load(c)
    await batch(c.var.db, [c.var.db.delete(audits).where(eq(audits.id, audit.id)), logActivity(c, { type: "audit", id: audit.id, name: audit.name }, "deleted")])
    return c.json({ ok: true })
  })
