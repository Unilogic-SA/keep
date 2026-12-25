import { and, desc, eq, gte, inArray, isNotNull, isNull, lt, lte, ne, or, sql } from "drizzle-orm"
import { Hono } from "hono"
import { addDays, bookValueCents, EQUIPMENT_STATUSES, type EquipmentStatus } from "../../shared/domain.ts"
import type { ActivityEntry, AttentionItem, Dashboard, NotificationInfo } from "../../shared/types.ts"
import { activity, bookings, categories, type EntityType, equipment, members, notifications, requests, subscriptions } from "../db/index.ts"
import { equipmentColumns, loadBookings, redact } from "../lib/equipment.ts"
import { loadFx } from "../lib/fx.ts"
import { allow, type AppEnv, type Ctx, need } from "../lib/http.ts"
import { holdingNames } from "./people.ts"
import { relativeDay, renewalToFlag, summariseSpend } from "../lib/insights.ts"
import { requestColumns } from "../lib/requests.ts"
import { requireMember } from "../lib/session.ts"

/** Managers don't see money spent on software, so its history is kept from them too. */
const visible = (c: Ctx) => and(eq(activity.orgId, c.var.org.id), allow(c, "subscriptions.manage") ? undefined : ne(activity.entityType, "subscription"))

export const dashboardRoutes = new Hono<AppEnv>().use(requireMember).get("/", async (c) => {
  const { db, org, member, today } = c.var
  const manage = allow(c, "equipment.manage")
  const money = allow(c, "subscriptions.manage")
  const soon = addDays(today, 30)

  const [totals, mine, myRequests, log, stock, plans, flagged, waiting, team] = await Promise.all([
    db.select({ status: equipment.status, n: sql<number>`count(*)`, lent: sql<number>`count(${equipment.dueOn})`, broken: sql<number>`sum(${equipment.condition} = 'broken')` }).from(equipment).where(eq(equipment.orgId, org.id)).groupBy(equipment.status),
    db.select(equipmentColumns).from(equipment).where(and(eq(equipment.orgId, org.id), eq(equipment.holderId, member.id))).orderBy(sql`${equipment.dueOn} is null`, equipment.dueOn),
    db.select(requestColumns).from(requests).leftJoin(equipment, eq(equipment.id, requests.equipmentId))
      .where(and(eq(requests.orgId, org.id), eq(requests.requesterId, member.id), isNull(requests.closedAt))).orderBy(desc(requests.updatedAt)).limit(10),
    db.select().from(activity).where(visible(c)).orderBy(desc(activity.createdAt)).limit(manage ? 12 : 0),
    db.select({
      priceCents: equipment.priceCents, purchasedOn: equipment.purchasedOn, life: categories.usefulLifeMonths, category: categories.name,
    }).from(equipment).leftJoin(categories, eq(categories.id, equipment.categoryId))
      .where(and(eq(equipment.orgId, org.id), sql`${equipment.status} not in ('lost', 'retired')`)).limit(manage ? 50_000 : 0),
    db.select({
      id: subscriptions.id, name: subscriptions.name, costCents: subscriptions.costCents, currency: subscriptions.currency, cycle: subscriptions.cycle,
      renewsOn: subscriptions.renewsOn, autoRenew: subscriptions.autoRenew, status: subscriptions.status, category: categories.name,
    }).from(subscriptions).leftJoin(categories, eq(categories.id, subscriptions.categoryId)).where(eq(subscriptions.orgId, org.id)).limit(money ? 5000 : 0),
    db.select({
      id: equipment.id, name: equipment.name, dueOn: equipment.dueOn, status: equipment.status, holder: members.name,
      warrantyUntil: equipment.warrantyUntil, nextServiceOn: equipment.nextServiceOn,
    }).from(equipment).leftJoin(members, eq(members.id, equipment.holderId)).where(and(
      eq(equipment.orgId, org.id), sql`${equipment.status} not in ('lost', 'retired')`,
      or(lt(equipment.dueOn, today), and(gte(equipment.warrantyUntil, today), lte(equipment.warrantyUntil, soon)), lte(equipment.nextServiceOn, addDays(today, 14))),
    )).limit(manage ? 200 : 0),
    db.select({ id: requests.id, number: requests.number, title: requests.title, requester: requests.requesterName, priority: requests.priority, createdAt: requests.createdAt })
      .from(requests).where(and(eq(requests.orgId, org.id), eq(requests.status, "open"))).orderBy(desc(requests.createdAt)).limit(manage ? 20 : 0),
    db.select({
      id: members.id, name: members.name, title: members.title, team: members.team, startedOn: members.startedOn, holding: sql<number>`count(${equipment.id})`, overdue: sql<number>`coalesce(sum(${equipment.dueOn} < ${today}), 0)`,
      valueCents: sql<number>`coalesce(sum(${equipment.priceCents}), 0)`, preview: holdingNames.mapWith((v: string) => JSON.parse(v) as string[]),
    }).from(members).leftJoin(equipment, eq(equipment.holderId, members.id)).where(and(eq(members.orgId, org.id), eq(members.active, true)))
      .groupBy(members.id).orderBy(desc(sql`count(${equipment.id})`), members.name).limit(manage ? 5000 : 0),
  ])

  const attention: AttentionItem[] = []
  for (const e of flagged) {
    const link = `/assets/${e.id}`
    if (e.dueOn && e.dueOn < today) attention.push({ kind: "overdue", id: e.id, title: e.name, detail: `${e.holder ?? "Someone"} was due to return it ${relativeDay(today, e.dueOn)}`, date: e.dueOn, link })
    if (e.nextServiceOn && e.nextServiceOn <= addDays(today, 14)) attention.push({ kind: "service", id: e.id, title: e.name, detail: `Service ${e.nextServiceOn < today ? "was due" : "due"} ${relativeDay(today, e.nextServiceOn)}`, date: e.nextServiceOn, link })
    if (e.warrantyUntil && e.warrantyUntil >= today && e.warrantyUntil <= soon) attention.push({ kind: "warranty", id: e.id, title: e.name, detail: `Warranty ends ${relativeDay(today, e.warrantyUntil)}`, date: e.warrantyUntil, link })
  }
  for (const r of waiting) attention.push({ kind: "request", id: r.id, title: r.title, detail: `#${r.number} from ${r.requester}`, date: null, link: `/requests/${r.id}` })
  for (const p of plans) {
    const date = renewalToFlag(p, today, org.settings.renewalNoticeDays)
    if (!date) continue
    const verb = p.status === "trial" ? "Trial ends" : p.autoRenew ? "Renews" : "Runs out"
    attention.push({ kind: p.status === "trial" ? "trial" : "renewal", id: p.id, title: p.name, detail: `${verb} ${relativeDay(today, date)}`, date, link: `/subscriptions?id=${p.id}` })
  }
  // Somebody who has just started, or is about to, with nothing assigned yet still needs setting up.
  for (const p of team) {
    if (!p.startedOn || p.holding > 0 || p.startedOn < addDays(today, -30) || p.startedOn > soon) continue
    const detail = `${p.startedOn > today ? "Starts" : "Started"} ${relativeDay(today, p.startedOn)}, nothing assigned yet`
    attention.push({ kind: "starter", id: p.id, title: p.name, detail, date: p.startedOn, link: `/people/${p.id}` })
  }
  const urgency = { overdue: 0, starter: 1, request: 2, trial: 3, renewal: 4, service: 5, warranty: 6 }
  attention.sort((a, b) => urgency[a.kind] - urgency[b.kind] || (a.date ?? "").localeCompare(b.date ?? ""))

  const active = await loadBookings(db, and(
    eq(bookings.orgId, org.id), inArray(bookings.status, ["booked", "out"]),
    manage ? lte(bookings.startsOn, addDays(today, 14)) : eq(bookings.memberId, member.id), or(gte(bookings.endsOn, today), eq(bookings.status, "out")),
  ), 50)

  const byCategory = new Map<string, { cents: number; count: number }>()
  let purchaseCents = 0
  let bookCents = 0
  for (const e of stock) {
    const group = byCategory.get(e.category ?? "Uncategorised") ?? { cents: 0, count: 0 }
    group.count++
    group.cents += e.priceCents ?? 0
    byCategory.set(e.category ?? "Uncategorised", group)
    purchaseCents += e.priceCents ?? 0
    bookCents += bookValueCents(e.priceCents, e.purchasedOn, e.life, today) ?? 0
  }

  return c.json({
    brokenOnShelf: totals.find((t) => t.status === "available")?.broken ?? 0,
    lent: totals.find((t) => t.status === "out")?.lent ?? 0,
    people: manage ? { total: team.length, equipped: team.filter((p) => p.holding > 0).length, holders: team.filter((p) => p.holding > 0).slice(0, 6) } : null,
    counts: Object.fromEntries(EQUIPMENT_STATUSES.map((s) => [s, totals.find((t) => t.status === s)?.n ?? 0])) as Record<EquipmentStatus, number>,
    mine: { equipment: mine.map((e) => redact(c, e)), requests: myRequests, bookings: active.filter((b) => b.memberId === member.id) },
    attention, upcomingBookings: manage ? active : [], activity: log,
    value: manage ? { purchaseCents, bookCents, byCategory: [...byCategory].map(([name, v]) => ({ name, ...v })).sort((a, b) => b.cents - a.cents || b.count - a.count) } : null,
    spend: money ? summariseSpend(plans, org.currency, plans.some((p) => p.currency !== org.currency) ? (await loadFx(db, org)).rates : {}, today) : null,
  } satisfies Dashboard)
})

export const activityRoutes = new Hono<AppEnv>().use(requireMember, need("people.view")).get("/", async (c) => {
  const before = Number(c.req.query("before")) || Number.MAX_SAFE_INTEGER
  const type = c.req.query("type") as EntityType | undefined
  const rows = await c.var.db.select().from(activity).where(and(visible(c), lt(activity.createdAt, before), type ? eq(activity.entityType, type) : undefined))
    .orderBy(desc(activity.createdAt)).limit(60)
  return c.json(rows satisfies ActivityEntry[])
})

export const notificationRoutes = new Hono<AppEnv>()
  .use(requireMember)
  .get("/", async (c) => c.json(await c.var.db.select({
    id: notifications.id, kind: notifications.kind, title: notifications.title, body: notifications.body, link: notifications.link,
    readAt: notifications.readAt, createdAt: notifications.createdAt,
  }).from(notifications).where(eq(notifications.memberId, c.var.member.id)).orderBy(desc(notifications.createdAt)).limit(60) satisfies NotificationInfo[]))
  .post("/read", async (c) => {
    const id = c.req.query("id")
    await c.var.db.update(notifications).set({ readAt: Date.now() })
      .where(and(eq(notifications.memberId, c.var.member.id), isNull(notifications.readAt), id ? eq(notifications.id, id) : undefined))
    return c.json({ ok: true })
  })
  .delete("/", async (c) => {
    await c.var.db.delete(notifications).where(and(eq(notifications.memberId, c.var.member.id), isNotNull(notifications.readAt)))
    return c.json({ ok: true })
  })
