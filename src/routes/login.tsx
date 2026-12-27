import { stretchPassword } from "@shared/password"
import { loginSchema } from "@shared/schemas"
import { createFileRoute, Link } from "@tanstack/react-router"
import { BusyButton } from "@/components/busy-button"
import { Field, FieldGroup, FormError, Input, PasswordInput } from "@/components/form"
import { AuthLayout, textLink } from "@/features/auth-layout"
import { enter, useSkipIfSignedIn } from "@/features/session"
import { api } from "@/lib/api"
import { useForm } from "@/lib/form"

export const Route = createFileRoute("/login")({
  validateSearch: (s: Record<string, unknown>): { next?: string } => (typeof s.next === "string" ? { next: s.next } : {}),
  component: Login,
})

function Login() {
  const { next } = Route.useSearch()
  useSkipIfSignedIn(next)
  const form = useForm(loginSchema, { email: "", password: "" }, async (data) => {
    await api("POST", "/auth/login", { ...data, password: await stretchPassword(data.email, data.password) })
    enter(next)
  })
  return (
    <AuthLayout title="Sign in" intro="See who has what, and what's with you." footer={<>New here? <Link to="/signup" className={textLink}>Create a workspace</Link></>}>
      <form onSubmit={form.submit} noValidate><FieldGroup>
        <Field label="Email" error={form.errors.email}><Input type="email" autoComplete="username" autoFocus {...form.text("email")} /></Field>
        <Field label="Password" error={form.errors.password} action={<Link to="/forgot" className="-my-2.5 py-2.5 text-sm text-muted-foreground hover:text-foreground">Forgot it?</Link>}>
          <PasswordInput autoComplete="current-password" {...form.text("password")} />
        </Field>
        <FormError>{form.error}</FormError>
        <BusyButton type="submit" size="lg" busy={form.busy}>Sign in</BusyButton>
      </FieldGroup></form>
    </AuthLayout>
  )
}
