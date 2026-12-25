import type { Context, MiddlewareHandler } from "hono"
import type * as z from "zod"
import { can, type Permission } from "../../shared/domain.ts"
import type { OrgSettings } from "../../shared/schemas.ts"
import type { Db, members, orgs, users } from "../db/index.ts"

export type User = Pick<typeof users.$inferSelect, "id" | "name" | "email" | "createdAt">
export type Member = typeof members.$inferSelect
export type Org = Omit<typeof orgs.$inferSelect, "settings"> & { settings: OrgSettings }

export type Vars = { db: Db; user: User; sessionId: string; member: Member; org: Org; today: string }
export type AppEnv = { Bindings: Env; Variables: Vars }
export type Ctx = Context<AppEnv>

/** An error whose message is written for the person using the app. */
export class ApiError extends Error {
  readonly status: 400 | 401 | 403 | 404 | 409 | 413 | 415 | 422 | 429
  readonly fields?: Record<string, string>
  constructor(status: ApiError["status"], message: string, fields?: Record<string, string>) {
    super(message)
    this.status = status
    this.fields = fields
  }
}

export const notFound = (what = "That") => new ApiError(404, `${what} doesn't exist, or it was deleted.`)

function check<T extends z.ZodType>(schema: T, raw: unknown): z.output<T> {
  const result = schema.safeParse(raw)
  if (result.success) return result.data
  const fields: Record<string, string> = {}
  for (const issue of result.error.issues) fields[issue.path.join(".")] ??= issue.message
  throw new ApiError(422, result.error.issues[0]?.message ?? "Check the form and try again.", fields)
}

async function json(c: Ctx): Promise<unknown> {
  try {
    return await c.req.json()
  } catch {
    throw new ApiError(400, "That request wasn't valid JSON.")
  }
}

export const parse = check
export const body = async <T extends z.ZodType>(c: Ctx, schema: T) => check(schema, await json(c))

/**
 * For PATCH: every field is optional. Zod fills defaults in for keys that were never
 * sent, which would silently reset those columns, so keep only the keys in the request.
 */
export async function patchBody<T extends z.ZodObject>(c: Ctx, schema: T): Promise<Partial<z.output<T>>> {
  const raw = await json(c)
  const parsed = check(schema.partial(), raw) as Record<string, unknown>
  const sent = new Set(Object.keys(raw as object))
  const patch = Object.fromEntries(Object.entries(parsed).filter(([key]) => sent.has(key)))
  if (!Object.keys(patch).length) throw new ApiError(400, "There was nothing to change.")
  return patch as Partial<z.output<T>>
}

export const allow = (c: Ctx, permission: Permission) => can(c.var.member.role, permission)

/** Route guard: `app.post("/", need("equipment.manage"), handler)`. */
export const need = (permission: Permission): MiddlewareHandler<AppEnv> => async (c, next) => {
  if (!allow(c, permission)) throw new ApiError(403, "You don't have permission to do that. Ask a workspace admin.")
  await next()
}

export const clientIp = (c: Ctx) => c.req.header("cf-connecting-ip") ?? "local"

export async function rateLimit(limiter: RateLimit, key: string): Promise<void> {
  const { success } = await limiter.limit({ key })
  if (!success) throw new ApiError(429, "Too many attempts. Wait a minute, then try again.")
}

/** True when a write failed on a unique index whose column list mentions `column`. */
export function isUniqueViolation(error: unknown, column: string): boolean {
  for (let e = error as Error | undefined; e; e = e.cause as Error | undefined) {
    if (/UNIQUE constraint failed/i.test(e.message) && e.message.includes(column)) return true
  }
  return false
}
