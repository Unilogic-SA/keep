import { and, eq, isNotNull, lt, notInArray, sql } from "drizzle-orm"
import { addDays, can, type Permission, todayIn } from "../shared/domain.ts"
import { bookings, connect, equipment, ensureMigrated, members, meta, notifications, orgs, passwordResets, sessions, subscriptions } from "./db/index.ts"
import { brandOf } from "./lib/email.ts"
import { refreshRates } from "./lib/fx.ts"
import { relativeDay, renewalToFlag } from "./lib/insights.ts"
import { deliver, type Notice, type Recipient } from "./lib/log.ts"
import { hydrateOrg } from "./lib/session.ts"

/** The daily job: tidy up, refresh exchange rates and remind people about what's coming. */
export async function runDaily(env: Env, now = new Date()): Promise<{ notices: number }> {
  await ensureMigrated(env)
  const db = connect(env)
  await db.batch([
    db.delete(sessions).where(lt(sessions.expiresAt, now.getTime())),
    db.delete(passwordResets).where(lt(passwordResets.expiresAt, now.getTime())),
    db.delete(notifications).where(lt(notifications.createdAt, now.getTime() - 180 * 86_400_000)),
  ])
  await refreshRates(db)

  // One pass over each table for every workspace, so the number of queries stays the same as Keep grows.
  // Dates are compared per workspace below, because "today" depends on its time zone; two days of slack covers any of them.
  const horizon = addDays(now.toISOString().slice(0, 10), 95)
  const [origins, allOrgs, people, items, plans, trips] = await Promise.all([
    db.select().from(meta).where(eq(meta.key, "origin")),
    db.select().from(orgs),
    db.select({ id: members.id, orgId: members.orgId, email: members.email, notifyEmail: members.notifyEmail, role: members.role }).from(members)
      .where(and(eq(members.active, true), isNotNull(members.userId))),
    db.select({
      id: equipment.id, orgId: equipment.orgId, name: equipment.name, dueOn: equipment.dueOn, holderId: equipment.holderId,
      warrantyUntil: equipment.warrantyUntil, nextServiceOn: equipment.nextServiceOn,
    }).from(equipment).where(and(
      notInArray(equipment.status, ["lost", "retired"]),
      sql`(${equipment.dueOn} < ${horizon} or ${equipment.warrantyUntil} between ${addDays(horizon, -100)} and ${horizon} or ${equipment.nextServiceOn} < ${horizon})`,
    )),
    db.select().from(subscriptions).where(sql`${subscriptions.status} in ('active', 'trial')`),
    db.select().from(bookings).where(and(eq(bookings.status, "booked"), lt(bookings.startsOn, horizon))),
  ])
  const origin = origins[0]?.value ?? ""
  const outbox: { to: Recipient; notice: Notice }[] = []

  for (const row of allOrgs) {
    const org = hydrateOrg(row)
    const today = todayIn(org.timezone, now)
    const tomorrow = addDays(today, 1)
    const team = people.filter((p) => p.orgId === org.id)
    const send = (to: (string | null)[], notice: Notice) => {
      for (const p of team) if (to.includes(p.id)) outbox.push({ to: { ...p, brand: brandOf(org) }, notice })
    }
    const who = (permission: Permission) => team.filter((p) => can(p.role, permission)).map((p) => p.id)
    const managers = who("equipment.manage")
    const admins = who("subscriptions.manage")

    const mine = items.filter((i) => i.orgId === org.id)
    for (const i of mine) {
      const link = `/equipment/${i.id}`
      if (i.dueOn === tomorrow) send([i.holderId], { kind: "due", title: `${i.name} is due back tomorrow`, link, dedupeKey: `due:${i.id}:${i.dueOn}` })
      if (i.dueOn && i.dueOn < today) send([i.holderId], { kind: "overdue", title: `${i.name} is overdue`, body: `It was due back ${relativeDay(today, i.dueOn)}.`, link, dedupeKey: `overdue:${i.id}:${i.dueOn}` })
      if (i.warrantyUntil && i.warrantyUntil >= today && i.warrantyUntil <= addDays(today, 30)) {
        send(managers, { kind: "warranty", title: `Warranty on ${i.name} ends ${relativeDay(today, i.warrantyUntil)}`, body: "Now is the time to report any faults.", link, dedupeKey: `warranty:${i.id}:${i.warrantyUntil}` })
      }
      if (i.nextServiceOn && i.nextServiceOn <= addDays(today, 7)) {
        send(managers, { kind: "service", title: `${i.name} is due for a service`, body: `Scheduled for ${i.nextServiceOn}.`, link, dedupeKey: `service:${i.id}:${i.nextServiceOn}` })
      }
    }
    // Managers hear about an item once, on the day it goes overdue, in a single notice.
    const late = mine.filter((i) => i.dueOn === addDays(today, -1))
    if (late.length) {
      send(managers, {
        kind: "overdue", title: late.length === 1 ? `${late[0]!.name} wasn't returned` : `${late.length} items weren't returned`,
        body: late.length === 1 ? "It was due back yesterday." : late.map((i) => i.name).slice(0, 10).join(", "), link: "/equipment?view=overdue", dedupeKey: `late:${today}`,
      })
    }
    for (const s of plans.filter((p) => p.orgId === org.id)) {
      const date = renewalToFlag(s, today, org.settings.renewalNoticeDays)
      if (!date) continue
      const verb = s.status === "trial" ? "trial ends" : s.autoRenew ? "renews" : "runs out"
      const notice = { kind: "renewal", title: `${s.name} ${verb} ${relativeDay(today, date)}`, body: s.autoRenew ? "Cancel or change it before then if you no longer need it." : "Renew it if you still need it.", dedupeKey: `renewal:${s.id}:${date}` }
      send(admins, { ...notice, link: `/subscriptions?id=${s.id}` })
      if (s.ownerId && !admins.includes(s.ownerId)) send([s.ownerId], { ...notice, link: "/" })
    }
    for (const b of trips.filter((t) => t.orgId === org.id && t.startsOn === tomorrow)) {
      send([b.memberId], { kind: "booking", title: `Your booking for ${b.title} starts tomorrow`, link: `/bookings?id=${b.id}`, dedupeKey: `booking:${b.id}:${b.startsOn}` })
    }
  }
  // A few hundred at a time keeps each statement well under D1's 2 MB limit.
  for (let i = 0; i < outbox.length; i += 500) await deliver(env, origin, outbox.slice(i, i + 500))
  return { notices: outbox.length }
}
