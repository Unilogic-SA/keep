import { workspaceCreateSchema } from "@shared/schemas"
import { createFileRoute, redirect } from "@tanstack/react-router"
import { BusyButton } from "@/components/busy-button"
import { Field, FieldGroup, FormError, Input } from "@/components/form"
import { Picker } from "@/components/picker"
import { AuthLayout, textLink } from "@/features/auth-layout"
import { enter } from "@/features/session"
import { api } from "@/lib/api"
import { useForm } from "@/lib/form"
import { currencyOptions, guessCurrency, timezone } from "@/lib/locale"
import { meQuery } from "@/lib/queries"

/** Where someone lands when they have an account but no workspace, and where they add another one. */
export const Route = createFileRoute("/welcome")({
  beforeLoad: async ({ context }) => {
    if (!(await context.queryClient.ensureQueryData(meQuery))) throw redirect({ to: "/login" })
  },
  component: Welcome,
})

function Welcome() {
  const form = useForm(workspaceCreateSchema, { workspace: "", currency: guessCurrency(), timezone: timezone() }, async (data) => {
    await api("POST", "/me/workspaces", data)
    enter("/")
  })
  return (
    <AuthLayout title="New workspace" intro="Each workspace has its own people, assets and look." workspace={form.values.workspace}
      footer={<><button type="button" className={textLink} onClick={() => api("POST", "/auth/logout").then(() => enter("/login"))}>Sign out</button> or <a href="/" className={textLink}>go back</a></>}>
      <form onSubmit={form.submit} noValidate><FieldGroup>
        <div className="grid grid-cols-[1fr_6.5rem] gap-3">
          <Field label="Company name" error={form.errors.workspace}><Input autoFocus maxLength={60} {...form.text("workspace")} /></Field>
          <Field label="Currency"><Picker value={form.values.currency} onChange={(v) => v && form.set({ currency: v as typeof form.values.currency })} options={currencyOptions} /></Field>
        </div>
        <FormError>{form.error}</FormError>
        <BusyButton type="submit" size="lg" busy={form.busy}>Create workspace</BusyButton>
      </FieldGroup></form>
    </AuthLayout>
  )
}
