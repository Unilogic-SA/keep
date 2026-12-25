import { orgSettingsSchema, orgUpdateSchema } from "@shared/schemas"
import { createFileRoute } from "@tanstack/react-router"
import { Trash2Icon } from "lucide-react"
import { toast } from "sonner"
import { ConfirmByTyping, openDialog } from "@/components/dialogs"
import { Field, Input, Textarea } from "@/components/form"
import { Picker } from "@/components/picker"
import { Section } from "@/components/section"
import { Button } from "@/components/ui/button"
import { enter } from "@/features/session"
import { SettingsForm } from "@/features/settings"
import { api, messageOf } from "@/lib/api"
import { useForm } from "@/lib/form"
import { currencyOptions } from "@/lib/locale"
import { act, useSession } from "@/lib/queries"

export const Route = createFileRoute("/_app/settings/company")({ component: Company })

const details = orgUpdateSchema.pick({ name: true }).extend(orgSettingsSchema.pick({ legalName: true, registration: true, website: true }).shape)
const contact = orgSettingsSchema.pick({ phone: true, email: true, address: true })
const region = orgUpdateSchema.pick({ currency: true, timezone: true })
const zones = Intl.supportedValuesOf("timeZone").concat("UTC").map((z) => ({ value: z, label: z.replaceAll("_", " ") }))

function Company() {
  const { can } = useSession()
  return <><Details /><Contact /><Region />{can("workspace.delete") && <Danger />}</>
}

function Details() {
  const { org } = useSession()
  const { legalName, registration, website } = org.settings
  const form = useForm(details, { name: org.name, legalName, registration, website }, ({ name, ...settings }) => act({ method: "PATCH", path: "/org", body: { name, settings } }, "Saved"))
  const { errors: e, text } = form
  return (
    <SettingsForm form={form} title="Company details" description="Who you are, on screen and on the handover forms people sign.">
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Company name" error={e.name} hint="What your team calls it"><Input autoComplete="organization" maxLength={60} {...text("name")} /></Field>
        <Field label="Registered name" optional error={e.legalName}><Input placeholder="Northlight Studio (Pty) Ltd" {...text("legalName")} /></Field>
        <Field label="Registration number" optional error={e.registration}><Input {...text("registration")} /></Field>
        <Field label="Website" optional error={e.website}><Input type="url" placeholder="https://" {...text("website")} /></Field>
      </div>
    </SettingsForm>
  )
}

function Contact() {
  const { org } = useSession()
  const { phone, email, address } = org.settings
  const form = useForm(contact, { phone, email, address }, (settings) => act({ method: "PATCH", path: "/org", body: { settings } }, "Saved"))
  const { errors: e, text } = form
  return (
    <SettingsForm form={form} title="Contact" description="Shown to anyone who scans one of your labels, so a lost asset can find its way back.">
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Phone" optional error={e.phone}><Input type="tel" autoComplete="tel" {...text("phone")} /></Field>
        <Field label="Email" optional error={e.email}><Input type="email" autoComplete="email" {...text("email")} /></Field>
        <Field label="Address" optional error={e.address} hint="Only printed on handover forms" className="sm:col-span-2"><Textarea rows={3} autoComplete="street-address" {...text("address")} /></Field>
      </div>
    </SettingsForm>
  )
}

function Region() {
  const { org } = useSession()
  const form = useForm(region, { currency: org.currency as "ZAR", timezone: org.timezone }, (data) => act({ method: "PATCH", path: "/org", body: data }, "Saved"))
  const { values: v, errors: e, set } = form
  return (
    <SettingsForm form={form} title="Region">
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Currency" error={e.currency} hint="Prices already entered aren't converted"><Picker value={v.currency} onChange={(c) => c && set({ currency: c as "ZAR" })} options={currencyOptions} /></Field>
        <Field label="Time zone" error={e.timezone} hint="Decides when something is overdue"><Picker value={v.timezone} onChange={(z) => z && set({ timezone: z })} options={zones} /></Field>
      </div>
    </SettingsForm>
  )
}

function Danger() {
  const { org } = useSession()
  return (
    <Section title="Delete workspace" description="Every asset, request, photo and person in it goes, for everyone.">
      <Button variant="destructive" onClick={() => openDialog((close) => <ConfirmByTyping word={org.name} title={`Delete ${org.name}?`} action="Delete workspace" body="This can't be undone, and we can't get it back for you. Export your assets and subscriptions first if you might need them."
        onConfirm={() => api("DELETE", "/org", { name: org.name }).then(() => enter("/"), (error) => { close(); toast.error(messageOf(error)) })} />, { alert: true })}><Trash2Icon data-icon="inline-start" />Delete workspace</Button>
    </Section>
  )
}
