import { and, asc, count, desc, eq, inArray, isNull, sql } from "drizzle-orm"
import { Hono } from "hono"
import { canManageRole, type Role } from "../../shared/domain.ts"
import { personSchema } from "../../shared/schemas.ts"
import type { PersonDetail, PersonRow } from "../../shared/types.ts"
import { batch, bookings, checkouts, equipment, members, requests, sessions, subscriptions, subscriptionSeats, type Statement } from "../db/index.ts"
import { newId, newToken, sha256 } from "../lib/crypto.ts"
import { brandOf, sendEmail } from "../lib/email.ts"
import { equipmentColumns, loadBookings } from "../lib/equipment.ts"
import { ApiError, type AppEnv, body, type Ctx, isUniqueViolation, type Member, need, notFound, patchBody } from "../lib/http.ts"
import { diff, logActivity } from "../lib/log.ts"
import { requestColumns } from "../lib/requests.ts"
import { requireMember } from "../lib/session.ts"
import { createResetLink } from "./auth.ts"

const INVITE_LIFETIME = 14 * 86_400_000
const emailTaken = (error: unknown): never => {
  if (isUniqueViolation(error, "members.email")) throw new ApiError(409, "Someone here already uses that email.", { email: "Already in this workspace" })
  throw error
}

/** Their few most valuable items, enough to recognise someone's setup at a glance. */
export const holdingNames = sql<string>`(select json_group_array(name) from (select e.name from equipment e where e.holder_id = "members"."id" order by e.price_cents desc, e.name limit 3))`

const rowColumns = (today: string) => ({
  id: members.id, name: members.name, email: members.email, title: members.title, team: members.team, phone: members.phone, startedOn: members.startedOn, role: members.role, active: members.active,
  access: sql<PersonRow["access"]>`case when ${members.userId} is not null then 'active' when ${members.inviteExpiresAt} > ${Date.now()} then 'invited' else 'none' end`,
  holding: sql<number>`(select count(*) from equipment e where e.holder_id = "members"."id")`,
  lent: sql<number>`(select count(*) from equipment e where e.holder_id = "members"."id" and e.due_on is not null)`,
  valueCents: sql<number>`(select coalesce(sum(e.price_cents), 0) from equipment e where e.holder_id = "members"."id")`,
  preview: holdingNames.mapWith((v: string) => JSON.parse(v) as string[]),
  overdue: sql<number>`(select count(*) from equipment e where e.holder_id = "members"."id" and e.due_on < ${today})`,
  seats: sql<number>`(select count(*) from subscription_seats s where s.member_id = "members"."id")`,
  createdAt: members.createdAt,
})

async function load(c: Ctx): Promise<Member> {
  const [row] = await c.var.db.select().from(members).where(and(eq(members.id, c.req.param("id")!), eq(members.orgId, c.var.org.id)))
  if (!row) throw notFound("That person")
  return row
}

function assertCanManage(c: Ctx, target: Role) {
  if (!canManageRole(c.var.member.role, target)) throw new ApiError(403, "Only an owner can manage other admins and owners.")
}

/** A workspace nobody owns can never be recovered, so refuse to remove the last one. */
async function assertNotLastOwner(c: Ctx, person: Member) {
  if (person.role !== "owner") return
  const [row] = await c.var.db.select({ n: count() }).from(members)
    .where(and(eq(members.orgId, c.var.org.id), eq(members.role, "owner"), eq(members.active, true), sql`${members.userId} is not null`))
  if ((row?.n ?? 0) <= 1) throw new ApiError(409, "This is the only owner. Make someone else an owner first.")
}

async function invite(c: Ctx, person: { id: string; name: string; email: string | null }) {
  if (!person.email) throw new ApiError(422, "Add an email address before inviting them.")
  const token = newToken()
  const { db, org, member } = c.var
  await db.update(members).set({ inviteHash: await sha256(token), inviteExpiresAt: Date.now() + INVITE_LIFETIME }).where(eq(members.id, person.id))
  const url = `${new URL(c.req.url).origin}/invite/${token}`
  const emailed = await sendEmail(c.env, {
    to: person.email, brand: brandOf(org), subject: `${member.name} invited you to ${org.name}`, heading: `Join ${org.name}`,
    body: `Hi ${person.name},\n\n${member.name} added you to ${org.name}. See the assets that are with you, book what you need for a few days, and report anything that breaks.`,
    action: { label: "Accept the invitation", url }, footer: "This link works for 14 days. If you weren't expecting it, you can ignore it.",
  })
  return { url, emailed }
}

export const peopleRoutes = new Hono<AppEnv>()
  .use(requireMember)

  .get("/", need("people.view"), async (c) =>
    c.json(await c.var.db.select(rowColumns(c.var.today)).from(members).where(eq(members.orgId, c.var.org.id)).orderBy(asc(members.name)) satisfies PersonRow[]))

  .post("/", need("people.manage"), async (c) => {
    const input = await body(c, personSchema)
    assertCanManage(c, input.role)
    const { db, org } = c.var
    const id = newId()
    await batch(db, [
      db.insert(members).values({ id, orgId: org.id, createdAt: Date.now(), ...input }),
      logActivity(c, { type: "person", id, name: input.name }, "created"),
    ]).catch(emailTaken)
    return c.json({ id }, 201)
  })

  .get("/:id", need("people.view"), async (c) => {
    const { db, org, today } = c.var
    const id = c.req.param("id")
    const [[row], held, seats, history, asked, trips] = await Promise.all([
      db.select(rowColumns(today)).from(members).where(and(eq(members.id, id), eq(members.orgId, org.id))),
      db.select(equipmentColumns).from(equipment).where(and(eq(equipment.orgId, org.id), eq(equipment.holderId, id))).orderBy(asc(equipment.name)),
      db.select({ id: subscriptions.id, name: subscriptions.name, status: subscriptions.status }).from(subscriptionSeats)
        .innerJoin(subscriptions, eq(subscriptions.id, subscriptionSeats.subscriptionId))
        .where(and(eq(subscriptions.orgId, org.id), eq(subscriptionSeats.memberId, id))).orderBy(asc(subscriptions.name)),
      db.select({
        id: checkouts.id, equipmentId: checkouts.equipmentId, equipmentName: equipment.name, memberId: checkouts.memberId, memberName: checkouts.memberName,
        project: checkouts.project, note: checkouts.note, outAt: checkouts.outAt, dueOn: checkouts.dueOn, returnedAt: checkouts.returnedAt,
        returnCondition: checkouts.returnCondition, returnNote: checkouts.returnNote,
      }).from(checkouts).innerJoin(equipment, eq(equipment.id, checkouts.equipmentId))
        .where(and(eq(checkouts.orgId, org.id), eq(checkouts.memberId, id))).orderBy(desc(checkouts.outAt)).limit(100),
      db.select(requestColumns).from(requests).leftJoin(equipment, eq(equipment.id, requests.equipmentId))
        .where(and(eq(requests.orgId, org.id), eq(requests.requesterId, id))).orderBy(desc(requests.createdAt)).limit(50),
      loadBookings(db, and(eq(bookings.orgId, org.id), eq(bookings.memberId, id), inArray(bookings.status, ["booked", "out"]))),
    ])
    if (!row) throw notFound("That person")
    return c.json({ ...row, equipment: held, subscriptions: seats, history, requests: asked, bookings: trips } satisfies PersonDetail)
  })

  .patch("/:id", need("people.manage"), async (c) => {
    const input = await patchBody(c, personSchema)
    const person = await load(c)
    const self = person.id === c.var.member.id
    if (!self) assertCanManage(c, person.role)
    if (input.role && input.role !== person.role) assertCanManage(c, input.role)
    if ((input.role && input.role !== "owner") || input.active === false) await assertNotLastOwner(c, person)
    if (person.userId && input.email !== undefined && input.email !== person.email) {
      throw new ApiError(409, "They sign in with this email, so it can't be changed here.", { email: "Used to sign in" })
    }
    const changes = diff(person, input)
    if (!changes) return c.json({ ok: true })
    const { db, org } = c.var
    const statements: Statement[] = [
      db.update(members).set({ ...input, ...(input.email !== undefined ? { inviteHash: null, inviteExpiresAt: null } : {}) })
        .where(and(eq(members.id, person.id), eq(members.orgId, org.id))),
      logActivity(c, { type: "person", id: person.id, name: input.name ?? person.name }, "updated", { changes }),
    ]
    // Someone who has left shouldn't keep occupying paid seats.
    if (input.active === false) statements.push(db.delete(subscriptionSeats).where(eq(subscriptionSeats.memberId, person.id)))
    await batch(db, statements).catch(emailTaken)
    return c.json({ ok: true })
  })

  .delete("/:id", need("people.manage"), async (c) => {
    const person = await load(c)
    if (person.id === c.var.member.id) throw new ApiError(409, "You can't remove yourself.")
    assertCanManage(c, person.role)
    await assertNotLastOwner(c, person)
    const { db } = c.var
    const [held] = await db.select({ n: count() }).from(checkouts).where(and(eq(checkouts.memberId, person.id), isNull(checkouts.returnedAt)))
    if (held?.n) throw new ApiError(409, `${person.name} still has ${held.n} ${held.n === 1 ? "asset" : "assets"}. Return ${held.n === 1 ? "it" : "them"} first.`)
    await batch(db, [
      db.delete(members).where(eq(members.id, person.id)), logActivity(c, { type: "person", id: person.id, name: person.name }, "deleted"),
    ])
    return c.json({ ok: true })
  })

  .post("/:id/invite", need("people.manage"), async (c) => {
    const person = await load(c)
    assertCanManage(c, person.role)
    if (person.userId) throw new ApiError(409, `${person.name} can already sign in.`)
    if (!person.active) throw new ApiError(409, "Reactivate them before sending an invitation.")
    const result = await invite(c, person)
    await batch(c.var.db, [logActivity(c, { type: "person", id: person.id, name: person.name }, "invited")])
    return c.json(result)
  })

  .post("/:id/reset-link", need("people.manage"), async (c) => {
    const person = await load(c)
    assertCanManage(c, person.role)
    if (!person.userId) throw new ApiError(409, `${person.name} doesn't have an account yet. Send an invitation instead.`)
    const { db } = c.var
    // The link opens their whole account. If they belong to another workspace too, handing it out here would expose that one.
    const [row] = await db.select({ n: count() }).from(members).where(eq(members.userId, person.userId))
    if ((row?.n ?? 0) > 1) throw new ApiError(409, `${person.name} belongs to other workspaces too, so only they can reset their password.`)
    const url = await createResetLink(c, person.userId)
    await batch(db, [logActivity(c, { type: "person", id: person.id, name: person.name }, "reset_link")])
    return c.json({ url })
  })

  .post("/:id/sign-out", need("people.manage"), async (c) => {
    const person = await load(c)
    assertCanManage(c, person.role)
    if (person.userId) await c.var.db.delete(sessions).where(and(eq(sessions.userId, person.userId), eq(sessions.orgId, c.var.org.id)))
    return c.json({ ok: true })
  })
