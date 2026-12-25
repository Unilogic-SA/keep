/** Set in the dashboard, never in wrangler.jsonc, so `wrangler types` can't know about them. */
interface Env {
  /** Resend API key. Without it Keep shows copyable links instead of sending email. */
  RESEND_API_KEY?: string
  /** e.g. `Keep <keep@youragency.com>`, on a domain verified in Resend. */
  EMAIL_FROM?: string
}
