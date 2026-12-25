import { and, eq, gte, lte, or, sql } from "drizzle-orm"
import { Hono } from "hono"
import { shortDay, shortRange } from "../../shared/domain.ts"
import { bookingSchema, isoDate } from "../../shared/schemas.ts"
import type { BookingInfo } from "../../shared/types.ts"
import { batch, bookingItems, bookings, equipment, insertMany } from "../db/index.ts"
import { newId } from "../lib/crypto.ts"
import { checkoutStatements, findConflicts, loadBookings, loadItems, returnStatements } from "../lib/equipment.ts"
import { allow, ApiError, type AppEnv, body, type Ctx, isUniqueViolation, need, notFound, parse } from "../lib/http.ts"
import { logActivity, logItems, notifyLater } from "../lib/log.ts"
import { getMember } from "../lib/refs.ts"
import { requireMember } from "../lib/session.ts"

async function load(c: Ctx): Promise<BookingInfo> {
  const [row] = await loadBookings(c.var.db, and(eq(bookings.id, c.req.param("id")!), eq(bookings.orgId, c.var.org.id)))
  if (!row) throw notFound("That booking")
  if (!allow(c, "bookings.manage") && row.memberId !== c.var.member.id) throw new ApiError(403, "That's someone else's booking.")
  return row
}

async function check(c: Ctx, input: { memberId: string; equipmentIds: string[]; startsOn: string; endsOn: string }, ignore?: string) {
  const { db, org, today, member } = c.var
  if (!allow(c, "bookings.manage") && input.memberId !== member.id) throw new ApiError(403, "You can only book equipment for yourself.")
  if (input.endsOn < today) throw new ApiError(422, "Those dates are in the past.", { endsOn: "Choose today or later" })
  await getMember(c, input.memberId)
  await loadItems(c, input.equipmentIds)
  const [clash] = await findConflicts(db, org.id, today, input.equipmentIds, input.startsOn, input.endsOn, ignore)
  if (clash) throw new ApiError(409, `${clash.equipmentName}: ${clash.reason}.`)
}

/** True if an earlier booking holds one of these items on overlapping dates. */
async function lostRace(c: Ctx, id: string): Promise<boolean> {
  const row = await c.env.DB.prepare(`
    select 1 from bookings me join booking_items mi on mi.booking_id = me.id
    join booking_items oi on oi.equipment_id = mi.equipment_id and oi.booking_id <> me.id join bookings o on o.id = oi.booking_id
    where me.id = ? and o.status in ('booked', 'out') and o.starts_on <= me.ends_on and o.ends_on >= me.starts_on
      and (o.created_at < me.created_at or (o.created_at = me.created_at and o.id < me.id)) limit 1`).bind(id).first()
  return Boolean(row)
}

export const bookingRoutes = new Hono<AppEnv>()
  .use(requireMember)

  .get("/", async (c) => {
    const from = c.req.query("from")
    const to = c.req.query("to")
    return c.json(await loadBookings(c.var.db, and(
      eq(bookings.orgId, c.var.org.id),
      from ? or(gte(bookings.endsOn, parse(isoDate, from)), eq(bookings.status, "out")) : undefined,
      to ? lte(bookings.startsOn, parse(isoDate, to)) : undefined,
    ), 1000) satisfies BookingInfo[])
  })

  .post("/", async (c) => {
    const { equipmentIds, ...input } = await body(c, bookingSchema)
    await check(c, { ...input, equipmentIds })
    const { db, org, member } = c.var
    const id = newId()
    await batch(db, [
      db.insert(bookings).values({ id, orgId: org.id, createdBy: member.id, createdAt: Date.now(), ...input }),
      ...insertMany(db, bookingItems, equipmentIds.map((equipmentId) => ({ bookingId: id, equipmentId }))),
      logActivity(c, { type: "booking", id, name: input.title }, "created", { startsOn: input.startsOn, endsOn: input.endsOn, count: equipmentIds.length }),
    ])
    // Two people can pass the check at the same moment. The later booking steps aside.
    if (await lostRace(c, id)) {
      await db.delete(bookings).where(eq(bookings.id, id))
      throw new ApiError(409, "Someone just booked one of those items for the same dates.")
    }
    notifyLater(c, "bookings.manage", {
      kind: "booking", title: `${member.name} booked ${equipmentIds.length} ${equipmentIds.length === 1 ? "item" : "items"} for ${input.title}`,
      body: shortRange(input.startsOn, input.endsOn), link: `/bookings?id=${id}`,
    })
    return c.json({ id }, 201)
  })

  .put("/:id", async (c) => {
    const { equipmentIds, ...input } = await body(c, bookingSchema)
    const booking = await load(c)
    if (booking.status !== "booked") throw new ApiError(409, "Only upcoming bookings can be changed.")
    await check(c, { ...input, equipmentIds }, booking.id)
    const { db } = c.var
    await batch(db, [
      db.update(bookings).set(input).where(eq(bookings.id, booking.id)),
      db.delete(bookingItems).where(eq(bookingItems.bookingId, booking.id)),
      ...insertMany(db, bookingItems, equipmentIds.map((equipmentId) => ({ bookingId: booking.id, equipmentId }))),
      logActivity(c, { type: "booking", id: booking.id, name: input.title }, "updated"),
    ])
    return c.json({ ok: true })
  })

  .post("/:id/cancel", async (c) => {
    const booking = await load(c)
    if (booking.status !== "booked") throw new ApiError(409, "This booking has already started or finished.")
    const { db } = c.var
    await batch(db, [
      db.update(bookings).set({ status: "cancelled" }).where(eq(bookings.id, booking.id)),
      logActivity(c, { type: "booking", id: booking.id, name: booking.title }, "cancelled"),
    ])
    return c.json({ ok: true })
  })

  /** Hands the whole booking over in one go. */
  .post("/:id/checkout", need("bookings.manage"), async (c) => {
    const booking = await load(c)
    if (booking.status !== "booked") throw new ApiError(409, "This booking has already been collected or closed.")
    if (!booking.memberId) throw new ApiError(409, "The person who made this booking has been removed.")
    if (!booking.equipmentIds.length) throw new ApiError(409, "Every item on this booking has been deleted.")
    const { db, org, today } = c.var
    if (booking.endsOn < today) throw new ApiError(409, "This booking has already ended. Change its dates first.")
    const person = await getMember(c, booking.memberId)
    const items = await loadItems(c, booking.equipmentIds)
    const missing = items.filter((i) => i.status !== "available")
    if (missing.length) throw new ApiError(409, `Not here yet: ${missing.map((i) => i.name).join(", ")}. Return ${missing.length === 1 ? "it" : "them"} or change the booking.`)
    try {
      await batch(db, [
        ...checkoutStatements(db, org.id, items, person, { dueOn: booking.endsOn, project: booking.title, note: null, bookingId: booking.id }),
        db.update(bookings).set({ status: "out" }).where(eq(bookings.id, booking.id)),
        ...logItems(c, items, "checked_out", { to: person.name, dueOn: booking.endsOn, project: booking.title }),
      ])
    } catch (error) {
      if (isUniqueViolation(error, "checkouts.equipment_id")) throw new ApiError(409, "Someone just checked one of those items out. Refresh and try again.")
      throw error
    }
    notifyLater(c, [person.id], { kind: "checkout", title: `Everything for ${booking.title} is checked out to you`, body: `Due back ${shortDay(booking.endsOn)}.`, link: "/" })
    return c.json({ ok: true })
  })

  .post("/:id/return", need("bookings.manage"), async (c) => {
    const booking = await load(c)
    if (booking.status !== "out") throw new ApiError(409, "Nothing from this booking is out.")
    const { db, org } = c.var
    const out = await db.select({ id: equipment.id, name: equipment.name }).from(equipment).where(and(
      eq(equipment.orgId, org.id),
      sql`exists (select 1 from checkouts where checkouts.equipment_id = "equipment"."id" and checkouts.booking_id = ${booking.id} and checkouts.returned_at is null)`,
    ))
    await batch(db, [
      ...returnStatements(db, org.id, out.map((i) => i.id), { status: "available" }),
      ...logItems(c, out, "returned"),
    ])
    return c.json({ ok: true })
  })
