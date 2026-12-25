import { and, desc, eq, isNull, lt } from "drizzle-orm"
import { Hono } from "hono"
import { normalizeCode } from "../../shared/domain.ts"
import { blankTagsSchema, claimTagSchema } from "../../shared/schemas.ts"
import type { ScanResult } from "../../shared/types.ts"
import { batch, equipment, insertMany, tags } from "../db/index.ts"
import { newCode } from "../lib/crypto.ts"
import { loadItems } from "../lib/equipment.ts"
import { ApiError, type AppEnv, body, need, notFound } from "../lib/http.ts"
import { logActivity } from "../lib/log.ts"
import { requireMember } from "../lib/session.ts"

/** Printed QR labels, including rolls printed before anyone knows what they'll be stuck to. */
export const tagRoutes = new Hono<AppEnv>()
  .use(requireMember)

  .get("/blank", need("equipment.manage"), async (c) =>
    c.json(await c.var.db.select({ code: tags.code, createdAt: tags.createdAt }).from(tags)
      .where(and(eq(tags.orgId, c.var.org.id), isNull(tags.equipmentId))).orderBy(desc(tags.createdAt), tags.code).limit(1000)))

  .post("/blank", need("equipment.manage"), async (c) => {
    const { count } = await body(c, blankTagsSchema)
    const { db, org } = c.var
    const unused = await db.$count(tags, and(eq(tags.orgId, org.id), isNull(tags.equipmentId)))
    if (unused + count > 1000) throw new ApiError(409, `You already have ${unused} blank labels waiting. Use some of those before printing more.`)
    const codes = Array.from({ length: count }, newCode)
    await batch(db, insertMany(db, tags, codes.map((code) => ({ code, orgId: org.id, createdAt: Date.now() }))))
    return c.json({ codes }, 201)
  })

  .delete("/blank", need("equipment.manage"), async (c) => {
    await c.var.db.delete(tags).where(and(eq(tags.orgId, c.var.org.id), isNull(tags.equipmentId), lt(tags.createdAt, Date.now())))
    return c.json({ ok: true })
  })

  .get("/:code", async (c) => {
    const code = normalizeCode(c.req.param("code"))
    const [row] = await c.var.db.select().from(tags).where(and(eq(tags.code, code), eq(tags.orgId, c.var.org.id)))
    if (!row) throw notFound("That label")
    return c.json({ code, equipmentId: row.equipmentId } satisfies ScanResult)
  })

  .post("/:code/claim", need("equipment.manage"), async (c) => {
    const { equipmentId } = await body(c, claimTagSchema)
    const { db, org } = c.var
    const code = normalizeCode(c.req.param("code"))
    const [item] = await loadItems(c, [equipmentId])
    const [claimed] = await db.update(tags).set({ equipmentId, createdAt: Date.now() })
      .where(and(eq(tags.code, code), eq(tags.orgId, org.id), isNull(tags.equipmentId))).returning()
    if (!claimed) throw new ApiError(409, "That label is already on another item.")
    await batch(db, [
      db.update(equipment).set({ updatedAt: Date.now() }).where(eq(equipment.id, equipmentId)),
      logActivity(c, { type: "equipment", id: equipmentId, name: item!.name }, "labelled"),
    ])
    return c.json({ ok: true })
  })
