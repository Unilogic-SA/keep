import { and, asc, desc, eq, sql } from "drizzle-orm"
import { Hono } from "hono"
import { idsSchema, seatsSchema, subscriptionSchema } from "../../shared/schemas.ts"
import type { SubscriptionDetail, SubscriptionList } from "../../shared/types.ts"
import { activity, batch, files, inList, insertMany, subscriptions, subscriptionSeats } from "../db/index.ts"
import { newId } from "../lib/crypto.ts"
import { deleteFilesFor } from "../lib/files.ts"
import { loadFx } from "../lib/fx.ts"
import { type AppEnv, body, type Ctx, need, notFound, patchBody } from "../lib/http.ts"
import { diff, logActivity } from "../lib/log.ts"
import { assertOwned } from "../lib/refs.ts"
import { requireMember } from "../lib/session.ts"

async function load(c: Ctx) {
  const [row] = await c.var.db.select().from(subscriptions).where(and(eq(subscriptions.id, c.req.param("id")!), eq(subscriptions.orgId, c.var.org.id)))
  if (!row) throw notFound("That subscription")
  return row
}

export const subscriptionRoutes = new Hono<AppEnv>()
  .use(requireMember, need("subscriptions.manage"))

  .get("/", async (c) => {
    const { db, org } = c.var
    const [rows, fx] = await Promise.all([
      db.select({
        id: subscriptions.id, name: subscriptions.name, url: subscriptions.url, categoryId: subscriptions.categoryId, costCents: subscriptions.costCents,
        currency: subscriptions.currency, cycle: subscriptions.cycle, renewsOn: subscriptions.renewsOn, autoRenew: subscriptions.autoRenew,
        status: subscriptions.status, ownerId: subscriptions.ownerId, team: subscriptions.team, seats: subscriptions.seats,
        paymentMethod: subscriptions.paymentMethod, notes: subscriptions.notes, createdAt: subscriptions.createdAt, updatedAt: subscriptions.updatedAt,
        members: sql<string>`(select json_group_array(member_id) from subscription_seats s where s.subscription_id = "subscriptions"."id")`,
      }).from(subscriptions).where(eq(subscriptions.orgId, org.id)).orderBy(asc(subscriptions.name)),
      loadFx(db, org),
    ])
    return c.json({ subscriptions: rows.map(({ members, ...s }) => ({ ...s, memberIds: JSON.parse(members) as string[] })), fx } satisfies SubscriptionList)
  })

  .post("/", async (c) => {
    const input = await body(c, subscriptionSchema)
    await assertOwned(c, { category: input.categoryId, member: input.ownerId })
    const { db, org } = c.var
    const id = newId()
    await batch(db, [
      db.insert(subscriptions).values({ ...input, id, orgId: org.id, createdAt: Date.now(), updatedAt: Date.now() }),
      logActivity(c, { type: "subscription", id, name: input.name }, "created"),
    ])
    return c.json({ id }, 201)
  })

  .post("/delete", async (c) => {
    const { ids } = await body(c, idsSchema)
    const { db, org } = c.var
    const mine = and(eq(subscriptions.orgId, org.id), inList(subscriptions.id, ids))
    const rows = await db.select({ id: subscriptions.id, name: subscriptions.name }).from(subscriptions).where(mine)
    await deleteFilesFor(c, "subscription", rows.map((r) => r.id))
    await batch(db, [db.delete(subscriptions).where(mine), ...rows.map((r) => logActivity(c, { type: "subscription", id: r.id, name: r.name }, "deleted"))])
    return c.json({ ok: true })
  })

  .get("/:id", async (c) => {
    const { db, org } = c.var
    const { id } = await load(c)
    const [attachments, log] = await Promise.all([
      db.select().from(files).where(and(eq(files.orgId, org.id), eq(files.entityType, "subscription"), eq(files.entityId, id))).orderBy(desc(files.createdAt)),
      db.select().from(activity).where(and(eq(activity.orgId, org.id), eq(activity.entityType, "subscription"), eq(activity.entityId, id)))
        .orderBy(desc(activity.createdAt)).limit(50),
    ])
    return c.json({ files: attachments, activity: log } satisfies SubscriptionDetail)
  })

  .patch("/:id", async (c) => {
    const input = await patchBody(c, subscriptionSchema)
    const row = await load(c)
    await assertOwned(c, { category: input.categoryId, member: input.ownerId })
    const changes = diff(row, input)
    if (changes) {
      await batch(c.var.db, [
        c.var.db.update(subscriptions).set({ ...input, updatedAt: Date.now() }).where(eq(subscriptions.id, row.id)),
        logActivity(c, { type: "subscription", id: row.id, name: input.name ?? row.name }, "updated", { changes }),
      ])
    }
    return c.json({ ok: true })
  })

  .put("/:id/seats", async (c) => {
    const { memberIds } = await body(c, seatsSchema)
    const row = await load(c)
    await assertOwned(c, { member: memberIds })
    const { db } = c.var
    await batch(db, [
      db.delete(subscriptionSeats).where(eq(subscriptionSeats.subscriptionId, row.id)),
      ...insertMany(db, subscriptionSeats, [...new Set(memberIds)].map((memberId) => ({ subscriptionId: row.id, memberId }))),
      logActivity(c, { type: "subscription", id: row.id, name: row.name }, "seats", { count: memberIds.length }),
    ])
    return c.json({ ok: true })
  })
