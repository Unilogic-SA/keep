import { orgSettingsSchema } from "@shared/schemas"
import { useQuery } from "@tanstack/react-query"
import { createFileRoute } from "@tanstack/react-router"
import { Field, NumberInput } from "@/components/form"
import { InputGroup, InputGroupAddon, InputGroupInput, InputGroupText } from "@/components/ui/input-group"
import { SettingsForm } from "@/features/settings"
import { useForm } from "@/lib/form"
import { act, subscriptionsQuery, useSession } from "@/lib/queries"

export const Route = createFileRoute("/_app/settings/subscriptions")({ component: SubscriptionRules })

const reminders = orgSettingsSchema.pick({ renewalNoticeDays: true })
const rates = orgSettingsSchema.pick({ fxOverrides: true })

function SubscriptionRules() {
  const { org } = useSession()
  const { data } = useQuery(subscriptionsQuery)
  const reminder = useForm(reminders, { renewalNoticeDays: org.settings.renewalNoticeDays }, (settings) => act({ method: "PATCH", path: "/org", body: { settings } }, "Saved"))
  const fx = useForm(rates, { fxOverrides: org.settings.fxOverrides }, (settings) => act({ method: "PATCH", path: "/org", body: { settings } }, "Saved"))
  const own = fx.values.fxOverrides
  const used = [...new Set([...(data?.subscriptions.map((s) => s.currency) ?? []), ...Object.keys(org.settings.fxOverrides)])].filter((c) => c !== org.currency).sort()
  const daily = (c: string) => { const r = data?.fx.rates; return r?.[org.currency] && r[c] ? r[org.currency]! / r[c]! : null }
  const change = (c: string, value: string) => { const { [c]: _, ...rest } = own; const n = Number(value); fx.set({ fxOverrides: n > 0 ? { ...rest, [c]: n } : rest }) }
  return (
    <>
      <SettingsForm form={reminder} title="Reminders" description="Admins are told before a subscription renews or runs out.">
        <Field label="How long before" error={reminder.errors.renewalNoticeDays}><NumberInput suffix="days" className="max-w-40" value={reminder.values.renewalNoticeDays} onChange={(n) => reminder.set({ renewalNoticeDays: n ?? 14 })} /></Field>
      </SettingsForm>
      {used.length > 0 && <SettingsForm form={fx} title={`Exchange rates to ${org.currency}`} description="Leave one empty to use the daily rate. Fill it in if your bank charges something else.">
        <div className="grid gap-3 sm:grid-cols-2">{used.map((c) => (
          <InputGroup key={c}><InputGroupAddon><InputGroupText className="tabular-nums">1 {c} =</InputGroupText></InputGroupAddon><InputGroupInput type="number" step="any" min="0" inputMode="decimal" aria-label={`${org.currency} for 1 ${c}`} placeholder={daily(c)?.toFixed(4) ?? "No rate yet"} value={own[c] ?? ""} onChange={(e) => change(c, e.target.value)} /><InputGroupAddon align="inline-end"><InputGroupText>{org.currency}</InputGroupText></InputGroupAddon></InputGroup>
        ))}</div>
      </SettingsForm>}
    </>
  )
}
