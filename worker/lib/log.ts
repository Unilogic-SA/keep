import { and, eq, isNotNull } from "drizzle-orm"
import { can, type Permission } from "../../shared/domain.ts"
import { activity, connect, type EntityType, inList, insertMany, members, type Statement } from "../db/index.ts"
import { newId } from "./crypto.ts"
import { type Brand, brandOf, type Email, sendEmails } from "./email.ts"
import type { Ctx } from "./http.ts"

type Entity = { type: EntityType; id: string; name: string }

const entry = (c: Ctx, entity: Entity, action: string, data?: Record<string, unknown>, actorName?: string) => ({
  id: newId(), orgId: c.var.org.id, actorName: actorName ?? c.var.member.name, entityType: entity.type, entityId: entity.id,
  entityName: entity.name, action, data: data ?? null, createdAt: Date.now(),
})

/** Returns the insert instead of running it, so it commits together with the change it describes. */
export const logActivity = (c: Ctx, entity: Entity, action: string, data?: Record<string, unknown>, actorName?: string): Statement =>
  c.var.db.insert(activity).values(entry(c, entity, action, data, actorName))

/** The same action on many items, as a single statement. `data` may differ per item. */
export const logItems = <T extends { id: string; name: string }>(
  c: Ctx, items: T[], action: string, data?: Record<string, unknown> | ((item: T) => Record<string, unknown> | null),
): Statement[] =>
  insertMany(c.var.db, activity, items.map((i) =>
    entry(c, { type: "equipment", id: i.id, name: i.name }, action, (typeof data === "function" ? data(i) : data) ?? undefined)))

/** The fields that really changed, as `{ field: [before, after] }`. Null when nothing did. */
export function diff(before: Record<string, unknown>, after: Record<string, unknown>) {
  const changes: Record<string, [unknown, unknown]> = {}
  for (const [key, value] of Object.entries(after)) {
    if ((before[key] ?? null) !== (value ?? null)) changes[key] = [before[key] ?? null, value ?? null]
  }
  return Object.keys(changes).length ? changes : null
}

export type Notice = { kind: string; title: string; body?: string; link: string; dedupeKey?: string }
export type Recipient = { id: string; orgId: string; email: string | null; notifyEmail: boolean; brand?: Brand }

/**
 * Puts notices in people's inboxes and emails those who want it. A notice whose
 * `dedupeKey` was already delivered is dropped, email included. Someone with
 * several new notices gets one summary email.
 */
export async function deliver(env: Env, origin: string, notices: { to: Recipient; notice: Notice }[]): Promise<void> {
  if (!notices.length) return
  const rows = notices.map(({ to, notice }) => ({ id: newId(), to, notice }))
  const values = rows.map(({ id, to, notice: n }) => [id, to.orgId, to.id, n.kind, n.title, n.body ?? "", n.link, n.dedupeKey ?? null, Date.now()])
  const { results } = await env.DB.prepare(`
    insert into notifications (id, org_id, member_id, kind, title, body, link, dedupe_key, created_at)
    select value ->> 0, value ->> 1, value ->> 2, value ->> 3, value ->> 4, value ->> 5, value ->> 6, value ->> 7, value ->> 8 from json_each(?) where true
    on conflict do nothing returning id`).bind(JSON.stringify(values)).all<{ id: string }>()
  const fresh = new Set(results.map((r) => r.id))
  const byPerson = Map.groupBy(rows.filter((r) => fresh.has(r.id) && r.to.notifyEmail && r.to.email), (r) => r.to.id)
  const footer = "Turn these emails off in Keep under Settings, Profile."
  await sendEmails(env, [...byPerson.values()].map((list): Email => {
    const { to, notice } = list[0]!
    return list.length === 1
      ? { brand: to.brand, to: to.email!, subject: notice.title, heading: notice.title, body: notice.body ?? "", action: { label: "Open in Keep", url: origin + notice.link }, footer }
      : {
        brand: to.brand, to: to.email!, subject: `${list.length} reminders from ${to.brand?.name ?? "Keep"}`, heading: "Here's what needs attention",
        body: list.map((r) => [r.notice.title, r.notice.body].filter(Boolean).join("\n")).join("\n\n"), action: { label: "Open Keep", url: `${origin}/` }, footer,
      }
  }))
}

export async function notify(env: Env, origin: string, orgId: string, memberIds: Iterable<string | null>, notice: Notice, brand?: Brand): Promise<void> {
  const ids = [...new Set([...memberIds].filter((id): id is string => Boolean(id)))]
  if (!ids.length) return
  const people = await connect(env).select({ id: members.id, orgId: members.orgId, email: members.email, notifyEmail: members.notifyEmail }).from(members)
    .where(and(eq(members.orgId, orgId), eq(members.active, true), isNotNull(members.userId), inList(members.id, ids)))
  await deliver(env, origin, people.map((to) => ({ to: { ...to, brand }, notice })))
}

export async function membersWho(env: Env, orgId: string, permission: Permission): Promise<string[]> {
  const rows = await connect(env).select({ id: members.id, role: members.role }).from(members)
    .where(and(eq(members.orgId, orgId), eq(members.active, true), isNotNull(members.userId)))
  return rows.filter((r) => can(r.role, permission)).map((r) => r.id)
}

/** Notify from a request handler without holding up the response. */
export function notifyLater(c: Ctx, to: (string | null)[] | Permission, notice: Notice): void {
  const { id: orgId } = c.var.org
  const brand = brandOf(c.var.org)
  const self = c.var.member?.id
  const origin = new URL(c.req.url).origin
  c.executionCtx.waitUntil((async () => {
    const ids = typeof to === "string" ? await membersWho(c.env, orgId, to) : to
    await notify(c.env, origin, orgId, ids.filter((id) => id !== self), notice, brand)
  })())
}
