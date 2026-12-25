import { stretchPassword } from "@shared/password"
import { resetSchema } from "@shared/schemas"
import { createFileRoute, Link } from "@tanstack/react-router"
import { Splash } from "@/components/states"
import { BusyButton } from "@/components/busy-button"
import { Field, FieldGroup, FormError, Input, PasswordInput } from "@/components/form"
import { AuthLayout, textLink } from "@/features/auth-layout"
import { enter } from "@/features/session"
import { api, messageOf } from "@/lib/api"
import { useForm } from "@/lib/form"

export const Route = createFileRoute("/reset")({
  validateSearch: (s: Record<string, unknown>) => ({ token: typeof s.token === "string" ? s.token : "" }),
  loaderDeps: ({ search }) => search,
  loader: ({ deps }) => api<{ email: string }>("GET", `/auth/reset/${encodeURIComponent(deps.token || "missing")}`),
  component: Reset,
  pendingComponent: Splash,
  errorComponent: ({ error }) => (
    <AuthLayout title="This link doesn't work" intro={messageOf(error)} footer={<Link to="/forgot" className={textLink}>Get a new link</Link>} />
  ),
})

function Reset() {
  const { token } = Route.useSearch()
  const { email } = Route.useLoaderData()
  const form = useForm(resetSchema, { token, password: "" }, async (data) => {
    await api("POST", "/auth/reset", { ...data, password: await stretchPassword(email, data.password) })
    enter("/")
  })
  return (
    <AuthLayout title="Choose a new password" intro="You'll be signed out everywhere else.">
      <form onSubmit={form.submit} noValidate><FieldGroup>
        <Field label="Email"><Input type="email" autoComplete="username" value={email} readOnly className="bg-muted" /></Field>
        <Field label="New password" error={form.errors.password} hint="At least 10 characters"><PasswordInput autoComplete="new-password" autoFocus {...form.text("password")} /></Field>
        <FormError>{form.error ?? form.errors.token}</FormError>
        <BusyButton type="submit" size="lg" busy={form.busy}>Save and sign in</BusyButton>
      </FieldGroup></form>
    </AuthLayout>
  )
}
