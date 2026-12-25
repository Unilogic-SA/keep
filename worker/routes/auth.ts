import { and, count, eq, gt, isNull, ne } from "drizzle-orm"
import { Hono } from "hono"
import { DEFAULT_EQUIPMENT_CATEGORIES, DEFAULT_SUBSCRIPTION_CATEGORIES, type Role } from "../../shared/domain.ts"
import {
  acceptInviteRequest, changePasswordRequest, forgotSchema, loginRequest, profileSchema, resetRequest, signupRequest,
  workspaceCreateSchema,
} from "../../shared/schemas.ts"
import type { InviteInfo, Me, SessionInfo } from "../../shared/types.ts"
import {
  activity, batch, categories, type Db, insertMany, members, notifications, orgs, passwordResets, requests, sessions, type Statement, users,
} from "../db/index.ts"
import { hashPassword, newId, newToken, sha256, verifyPassword } from "../lib/crypto.ts"
import { emailEnabled, sendEmail } from "../lib/email.ts"
import { serveFile } from "../lib/files.ts"
import { allow, ApiError, type AppEnv, body, clientIp, type Ctx, isUniqueViolation, rateLimit } from "../lib/http.ts"
import { endSession, hydrateOrg, requireUser, startSession } from "../lib/session.ts"

const RESET_LIFETIME = 60 * 60_000

const prefixFor = (name: string) => {
  const words = name.toUpperCase().replace(/[^A-Z0-9 ]/g, "").split(/\s+/).filter(Boolean)
  return (words.length > 1 ? words.map((w) => w[0]).join("") : words[0] ?? "").slice(0, 3) || "KP"
}

/** Everything a new workspace starts with, as statements for the caller to commit in one go. */
function createWorkspace(db: Db, user: { id: string; name: string; email: string }, input: { workspace: string; currency: string; timezone: string }) {
  const orgId = newId()
  const now = Date.now()
  const rows = [
    ...DEFAULT_EQUIPMENT_CATEGORIES.map((c, sort) => ({ id: newId(), orgId, kind: "equipment" as const, sort, ...c })),
    ...DEFAULT_SUBSCRIPTION_CATEGORIES.map((name, sort) => ({ id: newId(), orgId, kind: "subscription" as const, sort, name, icon: "package", usefulLifeMonths: null })),
  ]
  const statements: Statement[] = [
    db.insert(orgs).values({
      id: orgId, name: input.workspace, currency: input.currency, timezone: input.timezone, assetPrefix: prefixFor(input.workspace),
      settings: {}, createdAt: now,
    }),
    db.insert(members).values({ id: newId(), orgId, userId: user.id, name: user.name, email: user.email, role: "owner", createdAt: now }),
    ...insertMany(db, categories, rows),
    db.insert(activity).values({
      id: newId(), orgId, actorName: user.name, entityType: "workspace", entityId: orgId, entityName: input.workspace, action: "created", createdAt: now,
    }),
  ]
  return { orgId, statements }
}

export async function me(c: Ctx): Promise<Me> {
  const { db, user, member, org } = c.var
  const workspaces = await db.select({ id: orgs.id, name: orgs.name, logoFileId: orgs.logoFileId, role: members.role })
    .from(members).innerJoin(orgs, eq(orgs.id, members.orgId)).where(and(eq(members.userId, user.id), eq(members.active, true))).orderBy(orgs.name)
  let unread = 0
  let openRequests = 0
  if (member) {
    const [u, r] = await Promise.all([
      db.select({ n: count() }).from(notifications).where(and(eq(notifications.memberId, member.id), isNull(notifications.readAt))),
      db.select({ n: count() }).from(requests).where(and(
        eq(requests.orgId, org.id), eq(requests.status, "open"), allow(c, "requests.manage") ? undefined : eq(requests.requesterId, member.id),
      )),
    ])
    unread = u[0]?.n ?? 0
    openRequests = r[0]?.n ?? 0
  }
  return {
    user, workspaces, unread, openRequests, emailEnabled: emailEnabled(c.env),
    member: member ? { id: member.id, name: member.name, role: member.role, title: member.title, team: member.team, notifyEmail: member.notifyEmail } : null,
    org: org ? {
      id: org.id, name: org.name, logoFileId: org.logoFileId, currency: org.currency, timezone: org.timezone, assetPrefix: org.assetPrefix,
      settings: org.settings, createdAt: org.createdAt,
    } : null,
  }
}

const limitAuth = (c: Ctx, scope: string) => rateLimit(c.env.AUTH_LIMITER, `${scope}:${clientIp(c)}`)
const EMAIL_TAKEN = new ApiError(409, "There's already an account with that email. Sign in instead.", { email: "Already has an account" })

async function findInvite(c: Ctx, token: string) {
  const [row] = await c.var.db.select({ member: members, org: orgs }).from(members).innerJoin(orgs, eq(orgs.id, members.orgId))
    .where(and(eq(members.inviteHash, await sha256(token)), gt(members.inviteExpiresAt, Date.now()), isNull(members.userId), eq(members.active, true)))
  if (!row) throw new ApiError(404, "This invitation has expired or was already used. Ask for a new one.")
  return { member: row.member, org: hydrateOrg(row.org) }
}

export const authRoutes = new Hono<AppEnv>()
  .post("/signup", async (c) => {
    const input = await body(c, signupRequest)
    await limitAuth(c, "signup")
    const { db } = c.var
    const user = { id: newId(), name: input.name, email: input.email }
    const { orgId, statements } = createWorkspace(db, user, input)
    try {
      await batch(db, [
        db.insert(users).values({ ...user, passwordHash: await hashPassword(input.password), createdAt: Date.now() }), ...statements,
      ])
    } catch (error) {
      if (isUniqueViolation(error, "users.email")) throw EMAIL_TAKEN
      throw error
    }
    await startSession(c, user.id, orgId)
    return c.json({ ok: true }, 201)
  })

  .post("/login", async (c) => {
    const input = await body(c, loginRequest)
    await limitAuth(c, "login")
    // Also by account, so many addresses can't share the work of guessing one password.
    await rateLimit(c.env.AUTH_LIMITER, `login:${input.email}`)
    const [user] = await c.var.db.select().from(users).where(eq(users.email, input.email))
    if (!user || !(await verifyPassword(input.password, user.passwordHash))) throw new ApiError(401, "That email and password don't match.")
    await startSession(c, user.id, null)
    return c.json({ ok: true })
  })

  .post("/logout", async (c) => {
    await endSession(c)
    return c.json({ ok: true })
  })

  .post("/forgot", async (c) => {
    const input = await body(c, forgotSchema)
    await limitAuth(c, "forgot")
    const [user] = await c.var.db.select().from(users).where(eq(users.email, input.email))
    if (user && emailEnabled(c.env)) {
      // All of it after the response, so the time taken gives nothing away either.
      c.executionCtx.waitUntil((async () => {
        const url = await createResetLink(c, user.id)
        await sendEmail(c.env, {
          to: user.email, subject: "Reset your Keep password", heading: "Reset your password",
          body: `Hi ${user.name},\n\nUse the button below to choose a new password. The link works once, for the next hour.`,
          action: { label: "Choose a new password", url },
          footer: "If you didn't ask for this, you can ignore it. Your password hasn't changed.",
        })
      })())
    }
    // Same answer either way, so this can't be used to find out who has an account.
    return c.json({ emailEnabled: emailEnabled(c.env) })
  })

  /** Whose link this is. The browser needs the email to stretch the new password. */
  .get("/reset/:token", async (c) => {
    await limitAuth(c, "reset")
    const [row] = await c.var.db.select({ email: users.email }).from(passwordResets).innerJoin(users, eq(users.id, passwordResets.userId))
      .where(and(eq(passwordResets.id, await sha256(c.req.param("token"))), gt(passwordResets.expiresAt, Date.now())))
    if (!row) throw new ApiError(404, "This reset link has expired or was already used. Request a new one.")
    return c.json(row)
  })

  .post("/reset", async (c) => {
    const input = await body(c, resetRequest)
    await limitAuth(c, "reset")
    const { db } = c.var
    // Deleting the row is what claims the link, so it can't be used twice even by two requests at once.
    const [reset] = await db.delete(passwordResets)
      .where(and(eq(passwordResets.id, await sha256(input.token)), gt(passwordResets.expiresAt, Date.now()))).returning()
    if (!reset) throw new ApiError(400, "This reset link has expired or was already used. Request a new one.")
    await db.batch([
      db.update(users).set({ passwordHash: await hashPassword(input.password) }).where(eq(users.id, reset.userId)),
      db.delete(sessions).where(eq(sessions.userId, reset.userId)),
      db.delete(passwordResets).where(eq(passwordResets.userId, reset.userId)),
    ])
    await startSession(c, reset.userId, null)
    return c.json({ ok: true })
  })

  .get("/invite/:token", async (c) => {
    await limitAuth(c, "invite")
    const { member, org } = await findInvite(c, c.req.param("token"))
    const [account] = member.email ? await c.var.db.select({ id: users.id }).from(users).where(eq(users.email, member.email)) : []
    return c.json({
      workspace: org.name, name: member.name, email: member.email!, role: member.role, hasAccount: Boolean(account),
      signedInAs: c.var.user?.email ?? null, logo: Boolean(org.logoFileId), accent: org.settings.accent,
    } satisfies InviteInfo)
  })

  .get("/invite/:token/logo", async (c) => {
    const { org } = await findInvite(c, c.req.param("token"))
    if (!org.logoFileId) throw new ApiError(404, "That logo was removed.")
    return serveFile(c, org.id, org.logoFileId, "private, max-age=3600")
  })

  .post("/invite/:token", async (c) => {
    const input = await body(c, acceptInviteRequest)
    await limitAuth(c, "invite")
    const { db } = c.var
    const { member, org } = await findInvite(c, c.req.param("token"))
    const email = member.email!
    const join = (userId: string) => db.update(members).set({ userId, inviteHash: null, inviteExpiresAt: null })
      .where(and(eq(members.id, member.id), isNull(members.userId)))
    const joined = db.insert(activity).values({
      id: newId(), orgId: org.id, actorName: member.name, entityType: "person", entityId: member.id, entityName: member.name, action: "joined",
      createdAt: Date.now(),
    })

    let userId: string
    const [account] = await db.select().from(users).where(eq(users.email, email))
    if (account && c.var.user?.id === account.id) {
      userId = account.id
      await db.batch([join(userId), joined])
    } else if (account) {
      if (!input.password || !(await verifyPassword(input.password, account.passwordHash))) {
        throw new ApiError(401, "That password doesn't match your Keep account.", { password: "Incorrect password" })
      }
      userId = account.id
      await db.batch([join(userId), joined])
    } else {
      if (!input.password) throw new ApiError(422, "Choose a password first.", { password: "Use at least 10 characters" })
      userId = newId()
      const name = input.name || member.name
      await batch(db, [
        db.insert(users).values({ id: userId, name, email, passwordHash: await hashPassword(input.password), createdAt: Date.now() }),
        join(userId), db.update(members).set({ name }).where(eq(members.id, member.id)), joined,
      ])
    }
    await startSession(c, userId, org.id)
    return c.json({ ok: true })
  })

export async function createResetLink(c: Ctx, userId: string): Promise<string> {
  const token = newToken()
  await c.var.db.insert(passwordResets).values({ id: await sha256(token), userId, expiresAt: Date.now() + RESET_LIFETIME })
  return `${new URL(c.req.url).origin}/reset?token=${token}`
}

export const meRoutes = new Hono<AppEnv>()
  .use(requireUser)
  .get("/", async (c) => c.json(await me(c)))

  .patch("/", async (c) => {
    const input = await body(c, profileSchema)
    const { db, user } = c.var
    await db.batch([
      db.update(users).set({ name: input.name }).where(eq(users.id, user.id)),
      db.update(members).set({ name: input.name, notifyEmail: input.notifyEmail }).where(eq(members.userId, user.id)),
    ])
    return c.json({ ok: true })
  })

  .post("/password", async (c) => {
    const input = await body(c, changePasswordRequest)
    await limitAuth(c, "password")
    const { db, user, sessionId } = c.var
    const [row] = await db.select({ hash: users.passwordHash }).from(users).where(eq(users.id, user.id))
    if (!row || !(await verifyPassword(input.current, row.hash))) {
      throw new ApiError(422, "Your current password isn't right.", { current: "Incorrect password" })
    }
    await db.batch([
      db.update(users).set({ passwordHash: await hashPassword(input.password) }).where(eq(users.id, user.id)),
      db.delete(sessions).where(and(eq(sessions.userId, user.id), ne(sessions.id, sessionId))),
    ])
    return c.json({ ok: true })
  })

  .get("/sessions", async (c) => {
    const rows = await c.var.db.select().from(sessions).where(and(eq(sessions.userId, c.var.user.id), gt(sessions.expiresAt, Date.now())))
    return c.json(rows.sort((a, b) => b.lastSeenAt - a.lastSeenAt).map((s) => ({
      id: s.id, userAgent: s.userAgent, createdAt: s.createdAt, lastSeenAt: s.lastSeenAt, current: s.id === c.var.sessionId,
    })) satisfies SessionInfo[])
  })

  .delete("/sessions/:id", async (c) => {
    await c.var.db.delete(sessions).where(and(eq(sessions.id, c.req.param("id")), eq(sessions.userId, c.var.user.id)))
    return c.json({ ok: true })
  })

  .post("/switch/:orgId", async (c) => {
    const { db, user, sessionId } = c.var
    const orgId = c.req.param("orgId")
    const [row] = await db.select({ id: members.id }).from(members)
      .where(and(eq(members.userId, user.id), eq(members.orgId, orgId), eq(members.active, true)))
    if (!row) throw new ApiError(404, "You're not part of that workspace.")
    await db.update(sessions).set({ orgId }).where(eq(sessions.id, sessionId))
    return c.json({ ok: true })
  })

  .post("/workspaces", async (c) => {
    const input = await body(c, workspaceCreateSchema)
    const { db, user, sessionId } = c.var
    const [owned] = await db.select({ n: count() }).from(members).where(and(eq(members.userId, user.id), eq(members.role, "owner" satisfies Role)))
    if ((owned?.n ?? 0) >= 20) throw new ApiError(409, "You already own 20 workspaces, which is the limit.")
    const { orgId, statements } = createWorkspace(db, user, input)
    await batch(db, [...statements, db.update(sessions).set({ orgId }).where(eq(sessions.id, sessionId))])
    return c.json({ ok: true }, 201)
  })
