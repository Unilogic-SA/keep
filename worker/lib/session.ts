import { and, asc, eq, getTableColumns, gt, lt } from "drizzle-orm"
import type { MiddlewareHandler } from "hono"
import { deleteCookie, getCookie, setCookie } from "hono/cookie"
import { todayIn } from "../../shared/domain.ts"
import { DEFAULT_ORG_SETTINGS } from "../../shared/schemas.ts"
import { members, orgs, sessions, users } from "../db/index.ts"
import { newToken, sha256 } from "./crypto.ts"
import { ApiError, type AppEnv, type Ctx, type Org } from "./http.ts"

const DAY = 86_400_000
const LIFETIME = 30 * DAY

// `__Host-` pins the cookie to this exact host over HTTPS. Plain http only happens in local development.
const isHttps = (c: Ctx) => new URL(c.req.url).protocol === "https:"
const cookieName = (c: Ctx) => (isHttps(c) ? "__Host-keep_session" : "keep_session")

function writeCookie(c: Ctx, token: string) {
  setCookie(c, cookieName(c), token, { path: "/", httpOnly: true, secure: isHttps(c), sameSite: "Lax", maxAge: LIFETIME / 1000 })
}

export async function startSession(c: Ctx, userId: string, orgId: string | null): Promise<void> {
  const token = newToken()
  const now = Date.now()
  await c.var.db.batch([
    c.var.db.insert(sessions).values({
      id: await sha256(token), userId, orgId, userAgent: c.req.header("user-agent")?.slice(0, 300) ?? null,
      createdAt: now, lastSeenAt: now, expiresAt: now + LIFETIME,
    }),
    c.var.db.delete(sessions).where(and(eq(sessions.userId, userId), lt(sessions.expiresAt, now))),
  ])
  writeCookie(c, token)
}

export async function endSession(c: Ctx): Promise<void> {
  const token = getCookie(c, cookieName(c))
  if (token) await c.var.db.delete(sessions).where(eq(sessions.id, await sha256(token)))
  deleteCookie(c, cookieName(c), { path: "/", secure: isHttps(c) })
}

export const hydrateOrg = (row: typeof orgs.$inferSelect): Org => ({ ...row, settings: { ...DEFAULT_ORG_SETTINGS, ...row.settings } })

/** Finds the session and its workspace. Sets nothing when there's no valid session. */
async function resolve(c: Ctx): Promise<void> {
  const token = getCookie(c, cookieName(c))
  if (!token) return
  const id = await sha256(token)
  const now = Date.now()
  const { db } = c.var
  // The session, plus every workspace this person can open.
  const [found, memberships] = await Promise.all([
    db.select({
      session: getTableColumns(sessions),
      user: { id: users.id, name: users.name, email: users.email, createdAt: users.createdAt },
    }).from(sessions).innerJoin(users, eq(users.id, sessions.userId)).where(and(eq(sessions.id, id), gt(sessions.expiresAt, now))),
    db.select({ member: getTableColumns(members), org: getTableColumns(orgs) }).from(sessions)
      .innerJoin(members, and(eq(members.userId, sessions.userId), eq(members.active, true)))
      .innerJoin(orgs, eq(orgs.id, members.orgId))
      .where(and(eq(sessions.id, id), gt(sessions.expiresAt, now))).orderBy(asc(members.createdAt)),
  ])
  const row = found[0]
  if (!row) return
  c.set("user", row.user)
  c.set("sessionId", id)
  const current = memberships.find((m) => m.org.id === row.session.orgId) ?? memberships[0]
  if (current) {
    c.set("member", current.member)
    c.set("org", hydrateOrg(current.org))
    c.set("today", todayIn(current.org.timezone))
  }
  // Sliding expiry, written at most every few hours.
  if (now - row.session.lastSeenAt > DAY / 4) {
    c.executionCtx.waitUntil(db.update(sessions).set({ lastSeenAt: now, expiresAt: now + LIFETIME }).where(eq(sessions.id, id)).run())
    writeCookie(c, token)
  }
}

export const withSession: MiddlewareHandler<AppEnv> = async (c, next) => {
  await resolve(c)
  await next()
}

export const requireUser: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (!c.var.user) throw new ApiError(401, "Sign in to continue.")
  await next()
}

export const requireMember: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (!c.var.user) throw new ApiError(401, "Sign in to continue.")
  if (!c.var.member) throw new ApiError(403, "You're not part of a workspace yet.")
  await next()
}
