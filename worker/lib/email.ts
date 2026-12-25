import { inkOn } from "../../shared/domain.ts"
import type { Org } from "./http.ts"

export const emailEnabled = (env: Env) => Boolean(env.RESEND_API_KEY && env.EMAIL_FROM)

/** Whose email it is. Mail about a workspace carries its name and colour rather than Keep's. */
export type Brand = { name: string; accent: string }
export const brandOf = (org: Org): Brand => ({ name: org.name, accent: org.settings.accent })

export type Email = {
  brand?: Brand
  to: string
  subject: string
  heading: string
  body: string
  action?: { label: string; url: string }
  footer?: string
}

const escape = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

function render({ heading, body, action, footer, brand }: Email): string {
  const accent = brand?.accent || "#18181b"
  const paragraphs = body.split(/\n{2,}/).map((p) =>
    `<p style="margin:0 0 16px;font-size:15px;line-height:24px;color:#3f3f46">${escape(p).replaceAll("\n", "<br>")}</p>`).join("")
  const button = action
    ? `<a href="${escape(action.url)}" style="display:inline-block;background:${accent};color:${inkOn(accent)};text-decoration:none;font-size:14px;font-weight:600;padding:11px 18px;border-radius:8px;margin:4px 0 20px">${escape(action.label)}</a>
       <p style="margin:0;font-size:12px;line-height:18px;color:#71717a">Button not working? Paste this into your browser:<br><span style="word-break:break-all">${escape(action.url)}</span></p>`
    : ""
  return `<!doctype html><html lang="en"><body style="margin:0;background:#f4f4f5;padding:32px 16px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">
<table role="presentation" width="100%" style="max-width:520px;background:#fff;border:1px solid #e4e4e7;border-radius:14px"><tr><td style="padding:32px">
<p style="margin:0 0 24px;font-size:15px;font-weight:700;color:#18181b">${escape(brand?.name ?? "Keep")}</p>
<h1 style="margin:0 0 12px;font-size:20px;line-height:28px;color:#18181b">${escape(heading)}</h1>${paragraphs}${button}
</td></tr></table>
<p style="max-width:520px;margin:16px auto 0;font-size:12px;line-height:18px;color:#71717a">${escape(footer ?? "You're getting this because you use Keep at work.")}</p>
</td></tr></table></body></html>`
}

/** Never throws: a mail outage must not fail the action that caused the mail. Returns whether all were accepted. */
export async function sendEmails(env: Env, emails: Email[]): Promise<boolean> {
  if (!emailEnabled(env)) return false
  let accepted = true
  // The batch endpoint takes 100 messages per call, which also keeps us clear of Resend's request rate limit.
  for (let i = 0; i < emails.length; i += 100) {
    try {
      const response = await fetch("https://api.resend.com/emails/batch", {
        method: "POST",
        headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify(emails.slice(i, i + 100).map((email) => ({
          from: env.EMAIL_FROM,
          to: [email.to],
          subject: email.subject,
          html: render(email),
          text: [email.heading, email.body, email.action && `${email.action.label}: ${email.action.url}`].filter(Boolean).join("\n\n"),
        }))),
      })
      if (!response.ok) {
        accepted = false
        console.error(JSON.stringify({ message: "email rejected", status: response.status, detail: (await response.text()).slice(0, 300) }))
      }
    } catch (error) {
      accepted = false
      console.error(JSON.stringify({ message: "email failed", error: String(error) }))
    }
  }
  return accepted
}

export const sendEmail = (env: Env, email: Email) => sendEmails(env, [email])
