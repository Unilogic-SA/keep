import { createExecutionContext, waitOnExecutionContext } from "cloudflare:test"
import { env } from "cloudflare:workers"
import worker from "../worker/index.ts"
import { sha256 } from "../worker/lib/crypto.ts"

const ORIGIN = "https://keep.test"
let ip = 0
type Json = Record<string, any>

const withKeys = async (body: Json) => {
  const out = { ...body }
  for (const field of ["password", "current"]) if (out[field]) out[field] = await sha256(out[field])
  return out
}

/** A browser with its own cookie jar. Each request gets its own IP so rate limits don't leak between tests. */
export class Client {
  cookie = ""
  ip?: string
  async request(method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
    const isForm = body instanceof FormData
    // Browsers send a stretched password. Any 64 hex digits will do here, and the real 600,000 rounds would only be slow.
    if (body && !isForm && /^\/(auth|me\/password)/.test(path)) body = await withKeys(body as Json)
    const request = new Request(`${ORIGIN}/api${path}`, {
      method, body: body instanceof FormData ? body : body === undefined ? undefined : JSON.stringify(body),
      headers: { origin: ORIGIN, "cf-connecting-ip": this.ip ?? `10.0.${++ip >> 8}.${ip & 255}`, ...(this.cookie ? { cookie: this.cookie } : {}), ...(isForm || body === undefined ? {} : { "content-type": "application/json" }), ...headers },
    })
    const ctx = createExecutionContext()
    const response = await worker.fetch(request, env as Env, ctx)
    await waitOnExecutionContext(ctx)
    const set = response.headers.get("set-cookie")
    if (set) this.cookie = set.split(";")[0]!
    return response
  }
  /** Sends and expects success, returning the JSON. */
  async ok<T = Json>(method: string, path: string, body?: unknown): Promise<T> {
    const response = await this.request(method, path, body)
    const text = await response.text()
    if (!response.ok) throw new Error(`${method} ${path} -> ${response.status}: ${text}`)
    return JSON.parse(text) as T
  }
  /** Sends and expects a failure with this status, returning the message. */
  async fails(status: number, method: string, path: string, body?: unknown): Promise<string> {
    const response = await this.request(method, path, body)
    const text = await response.text()
    if (response.status !== status) throw new Error(`${method} ${path} -> ${response.status}, expected ${status}: ${text}`)
    return (JSON.parse(text) as { error: string }).error
  }
}

let n = 0
export async function workspace(name = "Studio") {
  const client = new Client()
  const email = `owner${++n}-${crypto.randomUUID().slice(0, 8)}@example.com`
  await client.ok("POST", "/auth/signup", { name: "Olive Owner", email, password: "correct horse", workspace: name, currency: "ZAR", timezone: "UTC" })
  const me = await client.ok("GET", "/me")
  return { client, email, me, memberId: me.member.id as string, orgId: me.org.id as string }
}

/** Adds someone to a workspace and signs them in through a real invitation. */
export async function join(owner: Client, role: string, name = `${role} person`) {
  const email = `${role}${++n}-${crypto.randomUUID().slice(0, 8)}@example.com`
  const { id } = await owner.ok("POST", "/people", { name, email, role })
  const { url } = await owner.ok("POST", `/people/${id}/invite`)
  const client = new Client()
  await client.ok("POST", `/auth/invite/${url.split("/invite/")[1]}`, { password: "correct horse" })
  return { client, id: id as string, email }
}

export const addItem = async (client: Client, input: Json = {}): Promise<string> =>
  (await client.ok("POST", "/equipment", { name: "Camera", ...input })).ids[0]
