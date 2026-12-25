import { resetSchema } from "@shared/schemas"
import { createFileRoute, Link } from "@tanstack/react-router"
import { Button } from "@/components/ui/button"
import { Field, FormError, PasswordInput } from "@/components/ui/field"
import { AuthLayout, textLink } from "@/features/auth-layout"
import { enter } from "@/features/session"
import { api } from "@/lib/api"
import { useForm } from "@/lib/form"

export const Route = createFileRoute("/reset")({
  validateSearch: (s: Record<string, unknown>) => ({ token: typeof s.token === "string" ? s.token : "" }),
  component: Reset,
})

function Reset() {
  const { token } = Route.useSearch()
  const form = useForm(resetSchema, { token, password: "" }, async (data) => {
    await api("POST", "/auth/reset", data)
    enter("/")
  })
  return (
    <AuthLayout title="Choose a new password" intro="You'll be signed out everywhere else." footer={<>Link expired? <Link to="/forgot" className={textLink}>Get a new one</Link></>}>
      <form onSubmit={form.submit} noValidate className="grid gap-4">
        <Field label="New password" error={form.errors.password} hint="At least 10 characters"><PasswordInput autoComplete="new-password" autoFocus {...form.text("password")} /></Field>
        <FormError>{form.error ?? form.errors.token}</FormError>
        <Button type="submit" size="lg" busy={form.busy}>Save and sign in</Button>
      </form>
    </AuthLayout>
  )
}
