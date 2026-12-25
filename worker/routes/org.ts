import { and, asc, eq, sql } from "drizzle-orm"
import { Hono } from "hono"
import * as z from "zod"
import { DEFAULT_ORG_SETTINGS } from "../../shared/schemas.ts"
import { categorySchema, kitSchema, locationSchema, orgUpdateSchema } from "../../shared/schemas.ts"
import type { Catalog } from "../../shared/types.ts"
import { batch, categories, equipment, files, inList, kits, locations, members, orgs } from "../db/index.ts"
import { newId } from "../lib/crypto.ts"
import { purge } from "../lib/files.ts"
import { ApiError, type AppEnv, body, isUniqueViolation, need, notFound, patchBody } from "../lib/http.ts"
import { diff, logActivity } from "../lib/log.ts"
import { assertOwned } from "../lib/refs.ts"
import { requireMember } from "../lib/session.ts"

const nameTaken = (error: unknown): never => {
  if (isUniqueViolation(error, "UNIQUE") || isUniqueViolation(error, "_name")) throw new ApiError(409, "That name is already in use.", { name: "Already in use" })
  throw error
}

export const catalogRoutes = new Hono<AppEnv>().use(requireMember).get("/", async (c) => {
  const { db, org } = c.var
  const [cats, locs, people, allKits] = await Promise.all([
    db.select({
      id: categories.id, kind: categories.kind, name: categories.name, icon: categories.icon, usefulLifeMonths: categories.usefulLifeMonths, sort: categories.sort,
    }).from(categories).where(eq(categories.orgId, org.id)).orderBy(asc(categories.sort), asc(categories.name)),
    db.select({ id: locations.id, name: locations.name, notes: locations.notes }).from(locations).where(eq(locations.orgId, org.id)).orderBy(asc(locations.name)),
    db.select({
      id: members.id, name: members.name, team: members.team, active: members.active, role: members.role, hasAccount: sql<boolean>`${members.userId} is not null`.mapWith(Boolean),
    }).from(members).where(eq(members.orgId, org.id)).orderBy(asc(members.name)),
    db.select({ id: kits.id, name: kits.name, notes: kits.notes, createdAt: kits.createdAt }).from(kits).where(eq(kits.orgId, org.id)).orderBy(asc(kits.name)),
  ])
  return c.json({ categories: cats, locations: locs, members: people, kits: allKits } satisfies Catalog)
})

export const orgRoutes = new Hono<AppEnv>()
  .use(requireMember)

  .patch("/", need("workspace.manage"), async (c) => {
    const { settings, ...input } = await patchBody(c, orgUpdateSchema)
    const { db, org } = c.var
    if (input.timezone) {
      try {
        new Intl.DateTimeFormat("en", { timeZone: input.timezone })
      } catch {
        throw new ApiError(422, "That time zone isn't recognised.", { timezone: "Choose a time zone from the list" })
      }
    }
    const changes = diff({ ...org, ...org.settings }, { ...input, ...settings, fxOverrides: undefined })
    delete changes?.fxOverrides
    await batch(db, [
      db.update(orgs).set({ ...input, ...(settings ? { settings: { ...DEFAULT_ORG_SETTINGS, ...settings } } : {}) }).where(eq(orgs.id, org.id)),
      ...(changes && Object.keys(changes).length ? [logActivity(c, { type: "workspace", id: org.id, name: input.name ?? org.name }, "updated", { changes })] : []),
    ])
    return c.json({ ok: true })
  })

  .delete("/", need("workspace.delete"), async (c) => {
    const { name } = await body(c, z.object({ name: z.string() }))
    const { db, org } = c.var
    if (name.trim() !== org.name) throw new ApiError(422, "Type the workspace name exactly to confirm.", { name: "That doesn't match" })
    const stored = await db.select({ id: files.id }).from(files).where(eq(files.orgId, org.id))
    await db.delete(orgs).where(eq(orgs.id, org.id))
    await purge(c, stored.map((f) => `${org.id}/${f.id}`))
    return c.json({ ok: true })
  })

  .post("/categories", need("equipment.manage"), async (c) => {
    const input = await body(c, categorySchema)
    if (input.kind === "subscription" && c.var.member.role === "manager") throw new ApiError(403, "Only admins can change subscription categories.")
    const id = newId()
    await c.var.db.insert(categories).values({ id, orgId: c.var.org.id, sort: 100, ...input }).catch(nameTaken)
    return c.json({ id }, 201)
  })
  .patch("/categories/:id", need("workspace.manage"), async (c) => {
    const input = await patchBody(c, categorySchema.omit({ kind: true }))
    const [row] = await c.var.db.update(categories).set(input).where(and(eq(categories.id, c.req.param("id")), eq(categories.orgId, c.var.org.id))).returning().catch(nameTaken)
    if (!row) throw notFound("That category")
    return c.json({ ok: true })
  })
  .delete("/categories/:id", need("workspace.manage"), async (c) => {
    await c.var.db.delete(categories).where(and(eq(categories.id, c.req.param("id")), eq(categories.orgId, c.var.org.id)))
    return c.json({ ok: true })
  })

  .post("/locations", need("equipment.manage"), async (c) => {
    const id = newId()
    await c.var.db.insert(locations).values({ id, orgId: c.var.org.id, ...(await body(c, locationSchema)) }).catch(nameTaken)
    return c.json({ id }, 201)
  })
  .patch("/locations/:id", need("equipment.manage"), async (c) => {
    const input = await patchBody(c, locationSchema)
    const [row] = await c.var.db.update(locations).set(input).where(and(eq(locations.id, c.req.param("id")), eq(locations.orgId, c.var.org.id))).returning().catch(nameTaken)
    if (!row) throw notFound("That location")
    return c.json({ ok: true })
  })
  .delete("/locations/:id", need("equipment.manage"), async (c) => {
    await c.var.db.delete(locations).where(and(eq(locations.id, c.req.param("id")), eq(locations.orgId, c.var.org.id)))
    return c.json({ ok: true })
  })

/** Items that travel together, like an interview kit. An item is in at most one kit. */
export const kitRoutes = new Hono<AppEnv>()
  .use(requireMember, need("equipment.manage"))
  .post("/", async (c) => {
    const { equipmentIds, ...input } = await body(c, kitSchema)
    await assertOwned(c, { equipment: equipmentIds })
    const { db, org } = c.var
    const id = newId()
    await batch(db, [
      db.insert(kits).values({ id, orgId: org.id, createdAt: Date.now(), ...input }),
      db.update(equipment).set({ kitId: id }).where(and(eq(equipment.orgId, org.id), inList(equipment.id, equipmentIds))),
      logActivity(c, { type: "kit", id, name: input.name }, "created", { count: equipmentIds.length }),
    ])
    return c.json({ id }, 201)
  })
  .put("/:id", async (c) => {
    const { equipmentIds, ...input } = await body(c, kitSchema)
    await assertOwned(c, { equipment: equipmentIds, kit: c.req.param("id") })
    const { db, org } = c.var
    const id = c.req.param("id")
    await batch(db, [
      db.update(kits).set(input).where(and(eq(kits.id, id), eq(kits.orgId, org.id))),
      db.update(equipment).set({ kitId: null }).where(and(eq(equipment.orgId, org.id), eq(equipment.kitId, id))),
      db.update(equipment).set({ kitId: id }).where(and(eq(equipment.orgId, org.id), inList(equipment.id, equipmentIds))),
      logActivity(c, { type: "kit", id, name: input.name }, "updated"),
    ])
    return c.json({ ok: true })
  })
  .delete("/:id", async (c) => {
    const { db, org } = c.var
    const [row] = await db.delete(kits).where(and(eq(kits.id, c.req.param("id")), eq(kits.orgId, org.id))).returning()
    if (!row) throw notFound("That kit")
    await batch(db, [logActivity(c, { type: "kit", id: row.id, name: row.name }, "deleted")])
    return c.json({ ok: true })
  })
