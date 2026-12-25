import { and, eq, ne } from "drizzle-orm"
import { Hono } from "hono"
import { addMonths } from "../../shared/domain.ts"
import { maintenanceSchema, maintenanceUpdateSchema } from "../../shared/schemas.ts"
import type { MaintenanceInfo } from "../../shared/types.ts"
import { batch, equipment, maintenance, requests, type Statement } from "../db/index.ts"
import { newId } from "../lib/crypto.ts"
import { loadItems, loadMaintenance, returnStatements } from "../lib/equipment.ts"
import { ApiError, type AppEnv, body, type Ctx, need, notFound, patchBody } from "../lib/http.ts"
import { logItems } from "../lib/log.ts"
import { assertOwned } from "../lib/refs.ts"
import { resolveStatements, tellRequester } from "../lib/requests.ts"
import { requireMember } from "../lib/session.ts"

async function load(c: Ctx) {
  const [row] = await c.var.db.select().from(maintenance).where(and(eq(maintenance.id, c.req.param("id")!), eq(maintenance.orgId, c.var.org.id)))
  if (!row) throw notFound("That job")
  const [item] = await loadItems(c, [row.equipmentId])
  return { row, item: item! }
}

/** Puts the item back on the shelf, unless another job still has it on the bench. */
async function release(c: Ctx, jobId: string, item: typeof equipment.$inferSelect): Promise<Statement[]> {
  if (item.status !== "repair") return []
  const others = await c.var.db.$count(maintenance, and(eq(maintenance.equipmentId, item.id), eq(maintenance.status, "in_progress"), ne(maintenance.id, jobId)))
  return others ? [] : returnStatements(c.var.db, c.var.org.id, [item.id], { status: "available", condition: item.condition === "broken" ? "good" : null })
}

export const maintenanceRoutes = new Hono<AppEnv>()
  .use(requireMember, need("equipment.manage"))

  .get("/", async (c) => c.json(await loadMaintenance(c.var.db, eq(maintenance.orgId, c.var.org.id)) satisfies MaintenanceInfo[]))

  .post("/", async (c) => {
    const { start, ...input } = await body(c, maintenanceSchema)
    const [item] = await loadItems(c, [input.equipmentId])
    await assertOwned(c, { request: input.requestId })
    const { db, org } = c.var
    if (start && (item!.status === "lost" || item!.status === "retired")) throw new ApiError(409, `${item!.name} is marked as ${item!.status}. Bring it back into use first.`)
    const id = newId()
    const now = Date.now()
    await batch(db, [
      db.insert(maintenance).values({ ...input, id, orgId: org.id, status: start ? "in_progress" : "scheduled", startedAt: start ? now : null, createdAt: now }),
      ...(start ? returnStatements(db, org.id, [item!.id], { status: "repair", note: input.title }) : []),
      ...(input.requestId ? [db.update(requests).set({ status: "in_progress", updatedAt: now }).where(and(eq(requests.id, input.requestId), eq(requests.orgId, org.id)))] : []),
      ...logItems(c, [item!], start ? "repair_started" : "repair_scheduled", { title: input.title, vendor: input.vendor }),
    ])
    return c.json({ id }, 201)
  })

  .patch("/:id", async (c) => {
    const { status, ...input } = await patchBody(c, maintenanceUpdateSchema)
    const { row, item } = await load(c)
    const { db, org, today } = c.var
    const now = Date.now()
    const statements: Statement[] = []
    const patch: Partial<typeof maintenance.$inferInsert> = { ...input }
    const finishing = status === "done" && row.status !== "done"
    if (status && status !== row.status) {
      if (row.status === "done") throw new ApiError(409, "This job is finished. Log a new one instead.")
      if (status === "scheduled") throw new ApiError(409, "This job has already started.")
      patch.status = status
      patch.startedAt = row.startedAt ?? now
      if (status === "in_progress") {
        statements.push(...returnStatements(db, org.id, [item.id], { status: "repair", note: row.title }), ...logItems(c, [item], "repair_started", { title: row.title }))
      } else {
        patch.completedAt = now
        statements.push(...(await release(c, row.id, item)), ...logItems(c, [item], "repair_done", { title: row.title, costCents: input.costCents ?? row.costCents }))
        if (item.serviceIntervalMonths) {
          statements.push(db.update(equipment).set({ nextServiceOn: addMonths(today, item.serviceIntervalMonths) }).where(eq(equipment.id, item.id)))
        }
      }
    }
    if (Object.keys(patch).length) statements.push(db.update(maintenance).set(patch).where(eq(maintenance.id, row.id)))
    // Finishing the job answers the request that started it.
    const [request] = finishing && row.requestId ? await db.select().from(requests).where(and(eq(requests.id, row.requestId), eq(requests.orgId, org.id))) : []
    if (request && !request.closedAt) statements.push(...resolveStatements(c, request))
    await batch(db, statements)
    if (request && !request.closedAt) tellRequester(c, request, `${item.name} is fixed`, `Request #${request.number}: ${request.title}`)
    return c.json({ ok: true })
  })

  .delete("/:id", async (c) => {
    const { row, item } = await load(c)
    await batch(c.var.db, [
      ...(row.status === "in_progress" ? await release(c, row.id, item) : []),
      c.var.db.delete(maintenance).where(eq(maintenance.id, row.id)),
    ])
    return c.json({ ok: true })
  })
