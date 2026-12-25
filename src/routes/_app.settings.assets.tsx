import { orgSettingsSchema, orgUpdateSchema } from "@shared/schemas"
import { createFileRoute, Link } from "@tanstack/react-router"
import { Field, Input, SwitchRow, Textarea } from "@/components/form"
import { SettingsForm } from "@/features/settings"
import { useForm } from "@/lib/form"
import { act, useSession } from "@/lib/queries"

export const Route = createFileRoute("/_app/settings/assets")({ component: AssetRules })

const tags = orgUpdateSchema.pick({ assetPrefix: true })
const rules = orgSettingsSchema.pick({ selfCheckout: true })
const labels = orgSettingsSchema.pick({ publicRequests: true, foundMessage: true })

function AssetRules() {
  const { org } = useSession()
  const tag = useForm(tags, { assetPrefix: org.assetPrefix }, (data) => act({ method: "PATCH", path: "/org", body: data }, "Saved"))
  const lending = useForm(rules, { selfCheckout: org.settings.selfCheckout }, (settings) => act({ method: "PATCH", path: "/org", body: { settings } }, "Saved"))
  const label = useForm(labels, { publicRequests: org.settings.publicRequests, foundMessage: org.settings.foundMessage }, (settings) => act({ method: "PATCH", path: "/org", body: { settings } }, "Saved"))
  return (
    <>
      <SettingsForm form={tag} title="Asset tags" description="Every asset gets a number of its own when it's added.">
        <Field label="Tags start with" error={tag.errors.assetPrefix} hint={`New ones are numbered ${(tag.values.assetPrefix || "KEEP").toUpperCase()}-0001 and up. Tags you already have don't change.`}><Input className="max-w-32 font-mono uppercase" maxLength={6} {...tag.text("assetPrefix")} /></Field>
      </SettingsForm>
      <SettingsForm form={lending} title="Borrowing" description="For short spells. Assigning something to a person for good is always up to a manager.">
        <SwitchRow label="People can borrow things themselves" hint="They pick a return date and take it. When this is off, only managers can lend." checked={lending.values.selfCheckout} onChange={(selfCheckout) => lending.set({ selfCheckout })} />
      </SettingsForm>
      <SettingsForm form={label} title="When a stranger scans a label" description={<>They see your logo, the asset's name and <Link to="/settings/company" className="underline underline-offset-4">your contact details</Link>.</>}>
        <SwitchRow label="Take reports from anyone" hint="No account needed, so freelancers and clients can report a problem on the spot." checked={label.values.publicRequests} onChange={(publicRequests) => label.set({ publicRequests })} />
        <Field label="A message for whoever finds it" optional error={label.errors.foundMessage}><Textarea rows={2} maxLength={200} placeholder="Found this? Thank you! Drop it at reception, or call and we'll come and get it." {...label.text("foundMessage")} /></Field>
      </SettingsForm>
    </>
  )
}
