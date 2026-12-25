import { forgotSchema } from "@shared/schemas"
import { createFileRoute, Link } from "@tanstack/react-router"
import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Field, FormError, Input } from "@/components/ui/field"
import { AuthLayout, textLink } from "@/features/auth-layout"
import { api } from "@/lib/api"
import { useForm } from "@/lib/form"

export const Route = createFileRoute("/forgot")({ component: Forgot })

function Forgot() {
  const [sent, setSent] = useState<{ emailEnabled: boolean } | null>(null)
  const form = useForm(forgotSchema, { email: "" }, async (data) => { setSent(await api<{ emailEnabled: boolean }>("POST", "/auth/forgot", data)) })
  const back = <Link to="/login" className={textLink}>Back to sign in</Link>
  if (sent) {
    return sent.emailEnabled
      ? <AuthLayout title="Check your email" intro={`If ${form.values.email} has an account, a link to choose a new password is on its way. It works for one hour.`} footer={back}>{null}</AuthLayout>
      : <AuthLayout title="Ask your workspace admin" intro="This copy of Keep isn't set up to send email yet. An admin can open People, choose your name and copy a password reset link for you." footer={back}>{null}</AuthLayout>
  }
  return (
    <AuthLayout title="Reset your password" intro="Enter your email and we'll send you a link." footer={back}>
      <form onSubmit={form.submit} noValidate className="grid gap-4">
        <Field label="Email" error={form.errors.email}><Input type="email" autoComplete="username" autoFocus {...form.text("email")} /></Field>
        <FormError>{form.error}</FormError>
        <Button type="submit" size="lg" busy={form.busy}>Send link</Button>
      </form>
    </AuthLayout>
  )
}
