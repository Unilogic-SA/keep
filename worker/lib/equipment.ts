import { and, desc, eq, isNull, sql } from "drizzle-orm"
import { rangesOverlap, shortDay, shortRange } from "../../shared/domain.ts"
import type { BookingInfo, Conflict, EquipmentRow, MaintenanceInfo } from "../../shared/types.ts"
import {
  bookingItems, bookings, checkouts, type Db, equipment, inList, insertMany, maintenance, members, orgs, type Statement, tags,
} from "../db/index.ts"
import { newCode, newId } from "./crypto.ts"
import { allow, ApiError, type Ctx, type Org } from "./http.ts"

export type EquipmentRecord = typeof equipment.$inferSelect

/** The columns the list needs, leaving out long text so thousands of rows stay a small download. */
export const equipmentColumns = {
  id: equipment.id, assetTag: equipment.assetTag, name: equipment.name, brand: equipment.brand, model: equipment.model, serial: equipment.serial,
  categoryId: equipment.categoryId, locationId: equipment.locationId, kitId: equipment.kitId, status: equipment.status,
  condition: equipment.condition, holderId: equipment.holderId, dueOn: equipment.dueOn, purchasedOn: equipment.purchasedOn,
  priceCents: equipment.priceCents, warrantyUntil: equipment.warrantyUntil, nextServiceOn: equipment.nextServiceOn,
  photoFileId: equipment.photoFileId, createdAt: equipment.createdAt, updatedAt: equipment.updatedAt, lastSeenAt: equipment.lastSeenAt,
  code: sql<string | null>`(select code from tags where tags.equipment_id = "equipment"."id" order by tags.created_at desc limit 1)`,
}

/** Blanks what someone without cost access shouldn't see. */
export function redact<T extends EquipmentRow>(c: Ctx, row: T): T {
  return allow(c, "equipment.costs") ? row
    : { ...row, purchasedOn: null, priceCents: null, warrantyUntil: null, nextServiceOn: null, vendor: null, receiptUrl: null, serviceIntervalMonths: null }
}

const COST_COLUMNS = ["purchasedOn", "priceCents", "warrantyUntil", "nextServiceOn"]

/**
 * The whole equipment list as JSON text, written by the database 500 items at a time. Building
 * it here instead would cost thousands of rows' worth of the few milliseconds a request may use.
 */
export async function equipmentListJson(c: Ctx): Promise<string> {
  const { db, org } = c.var
  const costs = allow(c, "equipment.costs")
  const fields = Object.entries(equipmentColumns).map(([key, column], i) =>
    sql`${sql.raw(`'${i ? "," : "{"}"${key}":' ||`)} ${!costs && COST_COLUMNS.includes(key) ? sql.raw("'null'") : sql`json_quote(${column})`}`)
  const chunks = await db.all<{ json: string }>(sql`
    select group_concat(item, ',') as json from (
      select ${sql.join(fields, sql` || `)} || '}' as item, row_number() over (order by ${equipment.name} collate nocase, ${equipment.assetTag}) as n
      from ${equipment} where ${equipment.orgId} = ${org.id}
    ) group by (n - 1) / 500`)
  return `[${chunks.map((chunk) => chunk.json).join(",")}]`
}

/** Takes the next free asset tags, stepping over any that were typed in by hand. */
export async function reserveAssetTags(db: Db, org: Org, count: number): Promise<string[]> {
  const free: string[] = []
  while (free.length < count) {
    const need = count - free.length
    const [row] = await db.update(orgs).set({ nextAssetNo: sql`${orgs.nextAssetNo} + ${need}` }).where(eq(orgs.id, org.id))
      .returning({ next: orgs.nextAssetNo, prefix: orgs.assetPrefix })
    const candidates = Array.from({ length: need }, (_, i) => `${row!.prefix}-${String(row!.next - need + i).padStart(4, "0")}`)
    const taken = await db.select({ tag: equipment.assetTag }).from(equipment).where(and(eq(equipment.orgId, org.id), inList(equipment.assetTag, candidates)))
    const used = new Set(taken.map((t) => t.tag))
    free.push(...candidates.filter((t) => !used.has(t)))
  }
  return free
}

type NewEquipment = Omit<typeof equipment.$inferInsert, "id" | "orgId" | "createdAt" | "updatedAt">

/** Inserts for items and one QR label each. */
export function insertEquipment(db: Db, orgId: string, items: NewEquipment[]) {
  const now = Date.now()
  // Later rows get later timestamps so a batch keeps its order when sorted by date.
  const rows = items.map((item, i) => ({ ...item, id: newId(), orgId, createdAt: now + i, updatedAt: now }))
  const labels = rows.map((r) => ({ code: newCode(), orgId, equipmentId: r.id, createdAt: now }))
  const statements: Statement[] = [...insertMany(db, equipment, rows), ...insertMany(db, tags, labels)]
  return { ids: rows.map((r) => r.id), rows, statements }
}

export async function loadItems(c: Ctx, ids: string[]): Promise<EquipmentRecord[]> {
  const rows = await c.var.db.select().from(equipment).where(and(eq(equipment.orgId, c.var.org.id), inList(equipment.id, ids)))
  if (rows.length !== new Set(ids).size) throw new ApiError(404, "Some of those assets were deleted. Refresh and try again.")
  return rows
}

/** Everything that stops these items being used between two dates, inclusive. */
export async function findConflicts(
  db: Db, orgId: string, today: string, ids: string[], from: string, to: string, ignoreBookingId?: string,
  /** The items are being taken from whoever has them, so being out is no obstacle. */
  moving = false,
): Promise<Conflict[]> {
  const [items, booked] = await Promise.all([
    db.select({
      id: equipment.id, name: equipment.name, status: equipment.status, condition: equipment.condition, dueOn: equipment.dueOn, holder: members.name, bookingId: checkouts.bookingId,
    }).from(equipment).leftJoin(members, eq(members.id, equipment.holderId))
      .leftJoin(checkouts, and(eq(checkouts.equipmentId, equipment.id), isNull(checkouts.returnedAt)))
      .where(and(eq(equipment.orgId, orgId), inList(equipment.id, ids))),
    db.select({
      equipmentId: bookingItems.equipmentId, bookingId: bookings.id, title: bookings.title, startsOn: bookings.startsOn, endsOn: bookings.endsOn,
    }).from(bookingItems).innerJoin(bookings, eq(bookings.id, bookingItems.bookingId))
      .where(and(eq(bookings.orgId, orgId), eq(bookings.status, "booked"), inList(bookingItems.equipmentId, ids))),
  ])
  const conflicts: Conflict[] = []
  for (const item of items) {
    const add = (reason: string, bookingId: string | null = null) =>
      conflicts.push({ equipmentId: item.id, equipmentName: item.name, reason, bookingId })
    if (item.status === "retired" || item.status === "lost") {
      add(item.status === "lost" ? "Marked as lost" : "Retired")
      continue
    }
    if (item.status === "repair" && from <= today) add("In for repair")
    if (item.status === "available" && item.condition === "broken") add("Marked as broken")
    // An overdue item is still out today, whatever its due date says.
    const backOn = item.dueOn && item.dueOn < today ? today : item.dueOn
    if (item.status === "out" && !moving && !(ignoreBookingId && item.bookingId === ignoreBookingId) && (!backOn || backOn >= from)) {
      add(item.dueOn ? `Out with ${item.holder ?? "someone"} until ${shortDay(item.dueOn)}` : `Assigned to ${item.holder ?? "someone"}`)
    }
    for (const b of booked) {
      if (b.equipmentId === item.id && b.bookingId !== ignoreBookingId && rangesOverlap(from, to, b.startsOn, b.endsOn)) {
        add(`Booked for ${b.title}, ${shortRange(b.startsOn, b.endsOn)}`, b.bookingId)
      }
    }
  }
  return conflicts
}

export const FAR_FUTURE = "9999-12-31"

/** Checks items out to one person. The open-checkout index rejects the batch if somebody else got there first. */
export function checkoutStatements(
  db: Db, orgId: string, items: { id: string }[], to: { id: string; name: string },
  details: { dueOn: string | null; project: string | null; note: string | null; bookingId?: string },
): Statement[] {
  const now = Date.now()
  const rows = items.map((item) => ({
    id: newId(), orgId, equipmentId: item.id, memberId: to.id, memberName: to.name, bookingId: details.bookingId ?? null,
    project: details.project, note: details.note, outAt: now, dueOn: details.dueOn,
  }))
  return [
    ...insertMany(db, checkouts, rows),
    db.update(equipment).set({ status: "out", holderId: to.id, dueOn: details.dueOn, updatedAt: now })
      .where(and(eq(equipment.orgId, orgId), inList(equipment.id, items.map((i) => i.id)))),
  ]
}

/** Open checkouts for items that are created already in someone's hands. */
export function assignedFromStart(db: Db, orgId: string, rows: { id: string; holderId?: string | null }[], names: Map<string, string>): Statement[] {
  const now = Date.now()
  return insertMany(db, checkouts, rows.filter((r) => r.holderId).map((r) => ({
    id: newId(), orgId, equipmentId: r.id, memberId: r.holderId!, memberName: names.get(r.holderId!) ?? "Someone", outAt: now,
  })))
}

/** Closes any open checkout and clears the holder. `status` is where the items end up. */
export function returnStatements(
  db: Db, orgId: string, ids: string[],
  details: { status: "available" | "repair" | "lost" | "retired"; condition?: EquipmentRecord["condition"] | null; locationId?: string | null; note?: string | null },
): Statement[] {
  const now = Date.now()
  return [
    db.update(checkouts).set({ returnedAt: now, returnCondition: details.condition ?? null, returnNote: details.note ?? null })
      .where(and(eq(checkouts.orgId, orgId), isNull(checkouts.returnedAt), inList(checkouts.equipmentId, ids))),
    db.update(equipment).set({
      status: details.status, holderId: null, dueOn: null, updatedAt: now,
      ...(details.condition ? { condition: details.condition } : {}), ...(details.locationId ? { locationId: details.locationId } : {}),
    }).where(and(eq(equipment.orgId, orgId), inList(equipment.id, ids))),
    // A booking is finished once nothing from it is still out.
    db.update(bookings).set({ status: "returned" }).where(and(
      eq(bookings.orgId, orgId), eq(bookings.status, "out"),
      sql`not exists (select 1 from checkouts where checkouts.booking_id = "bookings"."id" and checkouts.returned_at is null)`,
    )),
  ]
}

export async function loadBookings(db: Db, where: ReturnType<typeof and>, limit = 500): Promise<BookingInfo[]> {
  const rows = await db.select({
    id: bookings.id, title: bookings.title, memberId: bookings.memberId, startsOn: bookings.startsOn, endsOn: bookings.endsOn, status: bookings.status,
    notes: bookings.notes, createdAt: bookings.createdAt,
    items: sql<string>`(select json_group_array(equipment_id) from booking_items where booking_items.booking_id = "bookings"."id")`,
  }).from(bookings).where(where).orderBy(bookings.startsOn, bookings.createdAt).limit(limit)
  return rows.map(({ items, ...b }) => ({ ...b, equipmentIds: JSON.parse(items) as string[] }))
}

export const loadMaintenance = (db: Db, where: ReturnType<typeof and>): Promise<MaintenanceInfo[]> =>
  db.select({
    id: maintenance.id, equipmentId: maintenance.equipmentId, equipmentName: equipment.name, assetTag: equipment.assetTag,
    requestId: maintenance.requestId, title: maintenance.title, status: maintenance.status, dueOn: maintenance.dueOn, vendor: maintenance.vendor,
    costCents: maintenance.costCents, notes: maintenance.notes, startedAt: maintenance.startedAt, completedAt: maintenance.completedAt,
    createdAt: maintenance.createdAt,
  }).from(maintenance).innerJoin(equipment, eq(equipment.id, maintenance.equipmentId)).where(where).orderBy(desc(maintenance.createdAt)).limit(500)

