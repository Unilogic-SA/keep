import { and, desc, eq, ne, sql } from "drizzle-orm"
import { Hono } from "hono"
import { shortDay } from "../../shared/domain.ts"
import {
  checkoutSchema, equipmentBulkSchema, equipmentCreateSchema, equipmentUpdateSchema, idsSchema, importSchema, isoDate, returnSchema,
} from "../../shared/schemas.ts"
import type { Conflict, EquipmentDetail, EquipmentRow } from "../../shared/types.ts"
import {
  activity, batch, bookingItems, bookings, categories, checkouts, equipment, files, inList, insertMany, locations, maintenance, requests,
  type Statement, tags,
} from "../db/index.ts"
import { newCode, newId } from "../lib/crypto.ts"
import {
  checkoutStatements, equipmentColumns, FAR_FUTURE, findConflicts, insertEquipment, loadBookings, loadItems, loadMaintenance, redact,
  reserveAssetTags, returnStatements,
} from "../lib/equipment.ts"
import { deleteFilesFor } from "../lib/files.ts"
import { allow, ApiError, type AppEnv, body, type Ctx, isUniqueViolation, need, notFound, parse, patchBody } from "../lib/http.ts"
import { diff, logActivity, logItems, notifyLater } from "../lib/log.ts"
import { assertOwned, getMember } from "../lib/refs.ts"
import { requireMember } from "../lib/session.ts"
import { requestColumns } from "../lib/requests.ts"

const TAG_TAKEN = () => new ApiError(409, "Another item already uses that asset tag.", { assetTag: "Already in use" })
const count = (n: number) => `${n} ${n === 1 ? "item" : "items"}`

/** Commits a checkout or return, turning a lost race into something a person can act on. */
async function commitCustody(c: Ctx, statements: Statement[]) {
  try {
    await batch(c.var.db, statements)
  } catch (error) {
    if (isUniqueViolation(error, "checkouts.equipment_id")) throw new ApiError(409, "Someone just checked one of those items out. Refresh and try again.")
    throw error
  }
}

export const equipmentRoutes = new Hono<AppEnv>()
  .use(requireMember)

  .get("/", async (c) => {
    const rows = await c.var.db.select(equipmentColumns).from(equipment).where(eq(equipment.orgId, c.var.org.id)).orderBy(sql`${equipment.name} collate nocase`, equipment.assetTag)
    return c.json(rows.map((r) => redact(c, r)) satisfies EquipmentRow[])
  })

  .post("/", need("equipment.manage"), async (c) => {
    const { quantity, assetTag, ...input } = await body(c, equipmentCreateSchema)
    await assertOwned(c, { category: input.categoryId, location: input.locationId })
    const { db, org } = c.var
    if (assetTag && quantity > 1) throw new ApiError(422, "Leave the asset tag empty to add several at once.", { assetTag: "Leave empty to add several" })
    const assetTags = assetTag ? [assetTag] : await reserveAssetTags(db, org, quantity)
    // Serial numbers are unique, so copying one across a batch would only create bad data.
    const items = assetTags.map((tag) => ({ ...input, serial: quantity > 1 ? null : input.serial, assetTag: tag }))
    const { ids, rows, statements } = insertEquipment(db, org.id, items)
    try {
      await batch(db, [...statements, ...logItems(c, rows, "created")])
    } catch (error) {
      if (isUniqueViolation(error, "equipment.asset_tag")) throw TAG_TAKEN()
      throw error
    }
    return c.json({ ids }, 201)
  })

  .post("/import", need("equipment.manage"), async (c) => {
    const { rows } = await body(c, importSchema)
    const { db, org } = c.var
    const [cats, locs] = await Promise.all([
      db.select().from(categories).where(and(eq(categories.orgId, org.id), eq(categories.kind, "equipment"))),
      db.select().from(locations).where(eq(locations.orgId, org.id)),
    ])
    const typed = rows.map((r) => r.assetTag).filter((t): t is string => Boolean(t))
    const repeated = typed.find((t, i) => typed.indexOf(t) !== i)
    if (repeated) throw new ApiError(422, `Asset tag ${repeated} appears more than once in your file.`)
    const taken = typed.length ? await db.select({ tag: equipment.assetTag }).from(equipment).where(and(eq(equipment.orgId, org.id), inList(equipment.assetTag, typed))) : []
    if (taken.length) throw new ApiError(409, `Already in Keep: ${taken.slice(0, 5).map((t) => t.tag).join(", ")}${taken.length > 5 ? ` and ${taken.length - 5} more` : ""}. Remove those rows and import again.`)

    // Categories and locations named in the file are matched by name, and created when they're new.
    const byName = <T extends { id: string; name: string }>(list: T[]) => new Map(list.map((x) => [x.name.toLowerCase(), x.id]))
    const catIds = byName(cats)
    const locIds = byName(locs)
    const newCats: (typeof categories.$inferInsert)[] = []
    const newLocs: (typeof locations.$inferInsert)[] = []
    const resolve = (name: string | null, map: Map<string, string>, create: (id: string, name: string) => void) => {
      if (!name) return null
      const key = name.toLowerCase()
      if (!map.has(key)) {
        const id = newId()
        map.set(key, id)
        create(id, name)
      }
      return map.get(key)!
    }
    const auto = await reserveAssetTags(db, org, rows.length - typed.length)
    const free = auto.filter((t) => !typed.includes(t))
    if (free.length < auto.length) free.push(...(await reserveAssetTags(db, org, auto.length - free.length)))
    const items = rows.map(({ category, location, assetTag, ...r }) => ({
      ...r,
      assetTag: assetTag ?? free.shift()!,
      categoryId: resolve(category, catIds, (id, name) => newCats.push({ id, orgId: org.id, kind: "equipment", name, icon: "package", sort: 100 })),
      locationId: resolve(location, locIds, (id, name) => newLocs.push({ id, orgId: org.id, name })),
    }))
    const { ids, statements } = insertEquipment(db, org.id, items)
    try {
      await batch(db, [
        ...insertMany(db, categories, newCats), ...insertMany(db, locations, newLocs), ...statements,
        logActivity(c, { type: "workspace", id: org.id, name: org.name }, "imported", { count: ids.length }),
      ])
    } catch (error) {
      if (isUniqueViolation(error, "equipment.asset_tag")) throw TAG_TAKEN()
      throw error
    }
    return c.json({ ids }, 201)
  })

  .post("/conflicts", async (c) => {
    const { ids } = await body(c, idsSchema)
    const from = parse(isoDate, c.req.query("from") ?? c.var.today)
    const to = parse(isoDate, c.req.query("to") || FAR_FUTURE)
    return c.json(await findConflicts(c.var.db, c.var.org.id, c.var.today, ids, from, to, c.req.query("ignore")) satisfies Conflict[])
  })

  .post("/checkout", async (c) => {
    const input = await body(c, checkoutSchema)
    const { db, org, member, today } = c.var
    const manage = allow(c, "equipment.manage")
    if (!manage && !org.settings.selfCheckout) throw new ApiError(403, "Self check-out is turned off here. Ask whoever looks after the equipment.")
    if (!manage && input.memberId !== member.id) throw new ApiError(403, "You can only check equipment out to yourself.")
    if (input.dueOn && input.dueOn < today) throw new ApiError(422, "The return date is in the past.", { dueOn: "Choose today or later" })
    const items = await loadItems(c, input.ids)
    const unavailable = items.filter((i) => i.status !== "available")
    if (unavailable.length) throw new ApiError(409, `${unavailable.map((i) => i.name).slice(0, 3).join(", ")} ${unavailable.length === 1 ? "isn't" : "aren't"} available right now.`)
    const person = await getMember(c, input.memberId)
    if (!person.active) throw new ApiError(422, `${person.name} is no longer active in this workspace.`)
    if (!(manage && input.override)) {
      const [clash] = await findConflicts(db, org.id, today, input.ids, today, input.dueOn ?? FAR_FUTURE)
      if (clash) throw new ApiError(409, `${clash.equipmentName}: ${clash.reason}.`)
    }
    await commitCustody(c, [
      ...checkoutStatements(db, org.id, items, person, input),
      ...logItems(c, items, "checked_out", { to: person.name, dueOn: input.dueOn, project: input.project }),
    ])
    notifyLater(c, [person.id], {
      kind: "checkout", title: items.length === 1 ? `${items[0]!.name} is checked out to you` : `${count(items.length)} checked out to you`,
      body: input.dueOn ? `Due back ${shortDay(input.dueOn)}.` : "", link: items.length === 1 ? `/equipment/${items[0]!.id}` : "/",
    })
    return c.json({ ok: true })
  })

  .post("/return", async (c) => {
    const input = await body(c, returnSchema)
    const { db, org, member } = c.var
    const items = await loadItems(c, input.ids)
    if (!allow(c, "equipment.manage") && items.some((i) => i.holderId !== member.id)) throw new ApiError(403, "You can only return equipment that's checked out to you.")
    if (items.some((i) => i.status !== "out")) throw new ApiError(409, "Some of those items have already been returned.")
    await assertOwned(c, { location: input.locationId })
    const broken = input.condition === "broken"
    await commitCustody(c, [
      ...returnStatements(db, org.id, input.ids, { status: "available", condition: input.condition, locationId: input.locationId, note: input.note }),
      ...logItems(c, items, "returned", { condition: input.condition ?? null, note: input.note }),
    ])
    if (broken || input.note) {
      notifyLater(c, "equipment.manage", {
        kind: "return", title: `${items.length === 1 ? items[0]!.name : count(items.length)} came back ${broken ? "broken" : "with a note"}`,
        body: input.note ?? "", link: items.length === 1 ? `/equipment/${items[0]!.id}` : "/equipment",
      })
    }
    return c.json({ ok: true })
  })

  .post("/bulk", need("equipment.manage"), async (c) => {
    const { ids, status, ...fields } = await body(c, equipmentBulkSchema)
    await assertOwned(c, { category: fields.categoryId, location: fields.locationId })
    const { db, org } = c.var
    const items = await loadItems(c, ids)
    const statements: Statement[] = []
    // Leaving circulation, or coming back into it, also ends any open checkout.
    if (status) statements.push(...returnStatements(db, org.id, ids, { status }))
    if (Object.keys(fields).length) {
      statements.push(db.update(equipment).set({ ...fields, updatedAt: Date.now() }).where(and(eq(equipment.orgId, org.id), inList(equipment.id, ids))))
    }
    const changesTo = (i: (typeof items)[number]) => diff(i, { ...fields, ...(status ? { status } : {}) })
    statements.push(...logItems(c, items.filter(changesTo), "updated", (i) => ({ changes: changesTo(i) })))
    await batch(db, statements)
    return c.json({ ok: true })
  })

  .post("/delete", need("equipment.manage"), async (c) => {
    const { ids } = await body(c, idsSchema)
    const { db, org } = c.var
    const items = await loadItems(c, ids)
    await deleteFilesFor(c, "equipment", ids)
    await batch(db, [
      db.delete(equipment).where(and(eq(equipment.orgId, org.id), inList(equipment.id, ids))),
      ...logItems(c, items, "deleted", (i) => ({ assetTag: i.assetTag })),
    ])
    return c.json({ ok: true })
  })

  .get("/:id", async (c) => {
    const { db, org, member } = c.var
    const id = c.req.param("id")
    const mine = and(eq(equipment.id, id), eq(equipment.orgId, org.id))
    const [[row], history, linked, attachments, log] = await Promise.all([
      db.select({
        ...equipmentColumns, vendor: equipment.vendor, receiptUrl: equipment.receiptUrl, serviceIntervalMonths: equipment.serviceIntervalMonths, notes: equipment.notes,
      }).from(equipment).where(mine),
      db.select().from(checkouts).where(and(eq(checkouts.equipmentId, id), eq(checkouts.orgId, org.id))).orderBy(desc(checkouts.outAt)).limit(100),
      db.select(requestColumns).from(requests).leftJoin(equipment, eq(equipment.id, requests.equipmentId))
        .where(and(eq(requests.orgId, org.id), eq(requests.equipmentId, id))).orderBy(desc(requests.createdAt)).limit(50),
      db.select().from(files).where(and(eq(files.orgId, org.id), eq(files.entityType, "equipment"), eq(files.entityId, id))).orderBy(desc(files.createdAt)),
      db.select().from(activity).where(and(eq(activity.orgId, org.id), eq(activity.entityType, "equipment"), eq(activity.entityId, id)))
        .orderBy(desc(activity.createdAt)).limit(100),
    ])
    if (!row) throw notFound("That item")
    const upcoming = await loadBookings(db, and(
      eq(bookings.orgId, org.id), eq(bookings.status, "booked"),
      inList(bookings.id, (await db.select({ id: bookingItems.bookingId }).from(bookingItems).where(eq(bookingItems.equipmentId, id))).map((b) => b.id)),
    ))
    const manage = allow(c, "equipment.manage")
    return c.json({
      ...redact(c, row),
      checkouts: manage ? history.map((h) => ({ ...h, equipmentName: row.name })) : [],
      maintenance: manage ? await loadMaintenance(db, and(eq(maintenance.orgId, org.id), eq(maintenance.equipmentId, id))) : [],
      requests: linked.filter((r) => manage || r.requesterId === member.id),
      bookings: upcoming,
      files: attachments.filter((f) => manage || f.role === "photo"),
      activity: manage ? log : [],
    } satisfies EquipmentDetail)
  })

  .patch("/:id", need("equipment.manage"), async (c) => {
    const input = await patchBody(c, equipmentUpdateSchema)
    await assertOwned(c, { category: input.categoryId, location: input.locationId })
    const { db, org } = c.var
    const id = c.req.param("id")
    const [before] = await db.select().from(equipment).where(and(eq(equipment.id, id), eq(equipment.orgId, org.id)))
    if (!before) throw notFound("That item")
    const { assetTag, ...rest } = input
    // An asset tag can be changed but not blanked.
    const patch = { ...rest, ...(assetTag ? { assetTag } : {}) }
    const changes = diff(before, patch)
    if (!changes) return c.json({ ok: true })
    try {
      await batch(db, [
        db.update(equipment).set({ ...patch, updatedAt: Date.now() }).where(eq(equipment.id, id)),
        logActivity(c, { type: "equipment", id, name: input.name ?? before.name }, "updated", { changes }),
      ])
    } catch (error) {
      if (isUniqueViolation(error, "equipment.asset_tag")) throw TAG_TAKEN()
      throw error
    }
    return c.json({ ok: true })
  })

  /** Replaces a lost or damaged label. Codes that were on this item stop working. */
  .post("/:id/relabel", need("equipment.manage"), async (c) => {
    const { db, org } = c.var
    const [item] = await loadItems(c, [c.req.param("id")])
    const code = newCode()
    await batch(db, [
      db.insert(tags).values({ code, orgId: org.id, equipmentId: item!.id, createdAt: Date.now() }),
      db.delete(tags).where(and(eq(tags.orgId, org.id), eq(tags.equipmentId, item!.id), ne(tags.code, code))),
      logActivity(c, { type: "equipment", id: item!.id, name: item!.name }, "relabelled"),
    ])
    return c.json({ code })
  })
