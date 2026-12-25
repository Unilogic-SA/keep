import { Hono } from "hono"
import { runDaily } from "./jobs.ts"
import { connect, ensureMigrated, meta } from "./db/index.ts"
import { ApiError, type AppEnv, type Ctx } from "./lib/http.ts"
import { withSession } from "./lib/session.ts"
import { auditRoutes } from "./routes/audits.ts"
import { authRoutes, meRoutes } from "./routes/auth.ts"
import { bookingRoutes } from "./routes/bookings.ts"
import { equipmentRoutes } from "./routes/equipment.ts"
import { fileRoutes } from "./routes/files.ts"
import { activityRoutes, dashboardRoutes, notificationRoutes } from "./routes/insights.ts"
import { maintenanceRoutes } from "./routes/maintenance.ts"
import { catalogRoutes, kitRoutes, orgRoutes } from "./routes/org.ts"
import { peopleRoutes } from "./routes/people.ts"
import { publicRoutes } from "./routes/public.ts"
import { requestRoutes } from "./routes/requests.ts"
import { subscriptionRoutes } from "./routes/subscriptions.ts"
import { tagRoutes } from "./routes/tags.ts"

/** The daily job has no request to read an address from, so remember where Keep lives for the links in its emails. */
let savedOrigin = ""
function rememberOrigin(c: Ctx, origin: string) {
  if (savedOrigin === origin) return
  savedOrigin = origin
  c.executionCtx.waitUntil(
    c.var.db.insert(meta).values({ key: "origin", value: origin }).onConflictDoUpdate({ target: meta.key, set: { value: origin } }).run(),
  )
}

export const app = new Hono<AppEnv>().basePath("/api")

app.use(async (c, next) => {
  const { origin } = new URL(c.req.url)
  const sentFrom = c.req.header("origin")
  // Cookies are SameSite=Lax already. This also refuses writes sent from any other site.
  if (!["GET", "HEAD"].includes(c.req.method) && sentFrom && sentFrom !== origin) throw new ApiError(403, "That request came from another site.")
  await ensureMigrated(c.env)
  c.set("db", connect(c.env))
  rememberOrigin(c, origin)
  await next()
  if (!c.res.headers.has("Cache-Control")) c.res.headers.set("Cache-Control", "no-store")
  c.res.headers.set("X-Content-Type-Options", "nosniff")
})

app.route("/public", publicRoutes)
app.use(withSession)
app.route("/auth", authRoutes)
app.route("/me", meRoutes)
app.route("/catalog", catalogRoutes)
app.route("/dashboard", dashboardRoutes)
app.route("/equipment", equipmentRoutes)
app.route("/tags", tagRoutes)
app.route("/kits", kitRoutes)
app.route("/bookings", bookingRoutes)
app.route("/maintenance", maintenanceRoutes)
app.route("/requests", requestRoutes)
app.route("/subscriptions", subscriptionRoutes)
app.route("/audits", auditRoutes)
app.route("/people", peopleRoutes)
app.route("/org", orgRoutes)
app.route("/files", fileRoutes)
app.route("/activity", activityRoutes)
app.route("/notifications", notificationRoutes)

app.notFound((c) => c.json({ error: "There's nothing at this address." }, 404))
app.onError((error, c) => {
  if (error instanceof ApiError) return c.json({ error: error.message, fields: error.fields }, error.status)
  console.error(JSON.stringify({ message: "unhandled error", path: c.req.path, method: c.req.method, error: error.message, cause: String(error.cause ?? ""), stack: error.stack }))
  return c.json({ error: "Something went wrong on our side. Try again in a moment." }, 500)
})

export default {
  fetch: app.fetch,
  async scheduled(_controller, env) {
    const result = await runDaily(env)
    console.log(JSON.stringify({ message: "daily job finished", ...result }))
  },
} satisfies ExportedHandler<Env>
