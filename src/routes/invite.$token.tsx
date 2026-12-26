import { stretchPassword } from "@shared/password"
import { acceptInviteSchema } from "@shared/schemas"
import { ROLE_META } from "@shared/domain"
import type { InviteInfo } from "@shared/types"
import { createFileRoute, Link } from "@tanstack/react-router"
import { Splash } from "@/components/states"
import { BusyButton } from "@/components/busy-button"
import { markFirstVisit } from "@/components/delight"
import { Field, FieldGroup, FormError, Input, PasswordInput } from "@/components/form"
import { AuthLayout, textLink } from "@/features/auth-layout"
import { enter } from "@/features/session"
import { api, messageOf } from "@/lib/api"
import { useForm } from "@/lib/form"

export const Route = createFileRoute("/invite/$token")({
  loader: ({ params }) => api<InviteInfo>("GET", `/auth/invite/${params.token}`),
  component: Invite,
  pendingComponent: Splash,
  errorComponent: ({ error }) => (
    <AuthLayout title="This invitation doesn't work" intro={messageOf(error)} footer={<Link to="/login" className={textLink}>Go to sign in</Link>} />
  ),
})

function Invite() {
  const invite = Route.useLoaderData()
  const { token } = Route.useParams()
  const ready = invite.signedInAs === invite.email
  const form = useForm(acceptInviteSchema.superRefine((v, ctx) => {
    if (ready || (v.password?.length ?? 0) >= (invite.hasAccount ? 1 : 10)) return
    ctx.addIssue({ code: "custom", path: ["password"], message: invite.hasAccount ? "Enter your password" : "Use at least 10 characters" })
  }), { name: invite.name, password: "" }, async (data) => {
    await api("POST", `/auth/invite/${token}`, { ...data, password: data.password ? await stretchPassword(invite.email, data.password) : undefined })
    markFirstVisit()
    enter("/")
  })
  return (
    <AuthLayout title={`Join ${invite.workspace}`} workspace={invite.workspace} brand={{ name: invite.workspace, accent: invite.accent, logo: invite.logo ? `/api/auth/invite/${token}/logo` : null }}
      intro={<>You've been invited as {/^[aeiou]/i.test(ROLE_META[invite.role].label) ? "an" : "a"} {ROLE_META[invite.role].label.toLowerCase()}. {ROLE_META[invite.role].description}.</>}>
      <form onSubmit={form.submit} noValidate><FieldGroup>
        <Field label="Email"><Input type="email" autoComplete="username" value={invite.email} readOnly className="bg-muted" /></Field>
        {!invite.hasAccount && <Field label="Your name" error={form.errors.name}><Input autoComplete="name" {...form.text("name")} /></Field>}
        {!ready && (
          <Field label={invite.hasAccount ? "Your password" : "Choose a password"} error={form.errors.password} hint={invite.hasAccount ? "You already have an account with this email." : "At least 10 characters"}>
            <PasswordInput autoFocus autoComplete={invite.hasAccount ? "current-password" : "new-password"} {...form.text("password")} />
          </Field>
        )}
        <FormError>{form.error}</FormError>
        <BusyButton type="submit" size="lg" busy={form.busy}>Join {invite.workspace}</BusyButton>
      </FieldGroup></form>
    </AuthLayout>
  )
}
