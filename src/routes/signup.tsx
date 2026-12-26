import { stretchPassword } from "@shared/password"
import { signupSchema } from "@shared/schemas"
import { createFileRoute, Link } from "@tanstack/react-router"
import { BusyButton } from "@/components/busy-button"
import { Field, FieldGroup, FormError, Input, PasswordInput } from "@/components/form"
import { markFirstVisit } from "@/components/delight"
import { Picker } from "@/components/picker"
import { AuthLayout, textLink } from "@/features/auth-layout"
import { enter, useSkipIfSignedIn } from "@/features/session"
import { api } from "@/lib/api"
import { useForm } from "@/lib/form"
import { currencyOptions, guessCurrency, timezone } from "@/lib/locale"

export const Route = createFileRoute("/signup")({ component: Signup })

function Signup() {
  useSkipIfSignedIn()
  const form = useForm(signupSchema, { workspace: "", name: "", email: "", password: "", currency: guessCurrency(), timezone: timezone() }, async (data) => {
    await api("POST", "/auth/signup", { ...data, password: await stretchPassword(data.email, data.password) })
    markFirstVisit()
    enter("/")
  })
  return (
    <AuthLayout title="Set up your workspace" intro="Know what every person at your company has, from their laptop to the studio keys." workspace={form.values.workspace}
      footer={<>Already have an account? <Link to="/login" className={textLink}>Sign in</Link></>}>
      <form onSubmit={form.submit} noValidate><FieldGroup>
        <div className="grid grid-cols-[1fr_6.5rem] gap-3">
          <Field label="Company name" error={form.errors.workspace}><Input autoComplete="organization" autoFocus maxLength={60} {...form.text("workspace")} /></Field>
          <Field label="Currency" error={form.errors.currency}>
            <Picker value={form.values.currency} onChange={(v) => v && form.set({ currency: v as typeof form.values.currency })} options={currencyOptions} />
          </Field>
        </div>
        <Field label="Your name" error={form.errors.name}><Input autoComplete="name" {...form.text("name")} /></Field>
        <Field label="Work email" error={form.errors.email}><Input type="email" autoComplete="email" {...form.text("email")} /></Field>
        <Field label="Password" error={form.errors.password} hint="At least 10 characters"><PasswordInput autoComplete="new-password" {...form.text("password")} /></Field>
        <FormError>{form.error}</FormError>
        <BusyButton type="submit" size="lg" busy={form.busy}>Create workspace</BusyButton>
      </FieldGroup></form>
    </AuthLayout>
  )
}
