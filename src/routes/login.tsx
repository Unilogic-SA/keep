import { stretchPassword } from "@shared/password"
import { loginSchema } from "@shared/schemas"
import { createFileRoute, Link } from "@tanstack/react-router"
import { Button } from "@/components/ui/button"
import { Field, FormError, Input, PasswordInput } from "@/components/ui/field"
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
    <AuthLayout title="Sign in to Keep" footer={<>New here? <Link to="/signup" className={textLink}>Create a workspace</Link></>}>
      <form onSubmit={form.submit} noValidate className="grid gap-4">
        <Field label="Email" error={form.errors.email}><Input type="email" autoComplete="username" autoFocus {...form.text("email")} /></Field>
        <Field label="Password" error={form.errors.password} action={<Link to="/forgot" className="text-[13px] text-muted-foreground hover:text-foreground">Forgot it?</Link>}>
          <PasswordInput autoComplete="current-password" {...form.text("password")} />
        </Field>
        <FormError>{form.error}</FormError>
        <Button type="submit" size="lg" busy={form.busy}>Sign in</Button>
      </form>
    </AuthLayout>
  )
}
