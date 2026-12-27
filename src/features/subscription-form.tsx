import type { SubscriptionRow } from "@shared/types"
import { subscriptionSchema } from "@shared/schemas"
import { BusyButton } from "@/components/busy-button"
import { DatePicker } from "@/components/date-picker"
import { DialogContent, openDialog } from "@/components/dialogs"
import { CheckRow, Choice, Field, FormError, Input, MoneyInput, NumberInput, Textarea, formGrid, half } from "@/components/form"
import { Picker } from "@/components/picker"
import { Button } from "@/components/ui/button"
import { useForm } from "@/lib/form"
import { hasKeys } from "@/lib/keyboard"
import { currencyOptions } from "@/lib/locale"
import { CYCLE, SUBSCRIPTION_STATUS } from "@/lib/meta"
import { act, useCatalog, useSession } from "@/lib/queries"
import { categoryOptions, createCategory, enumOptions, memberOptions } from "./options"

function SubscriptionDialog({ row, close }: { row?: SubscriptionRow; close: () => void }) {
  const { org, member, today } = useSession()
  const { subscriptionCategories, activeMembers } = useCatalog()
  const form = useForm(subscriptionSchema, {
    name: row?.name ?? "", url: row?.url ?? "", categoryId: row?.categoryId ?? null, costCents: row?.costCents as number, currency: (row?.currency ?? org.currency) as "ZAR", cycle: row?.cycle ?? "monthly",
    renewsOn: row?.renewsOn ?? today, autoRenew: row?.autoRenew ?? true, status: row?.status ?? "active", ownerId: row ? row.ownerId : member.id, team: row?.team ?? "", seats: row?.seats ?? null,
    paymentMethod: row?.paymentMethod ?? "", notes: row?.notes ?? "",
  }, async (data) => {
    await act(row ? { method: "PATCH", path: `/subscriptions/${row.id}`, body: data } : { method: "POST", path: "/subscriptions", body: data }, row ? "Changes saved" : `${data.name} added`)
    close()
  })
  const { values: v, errors: e, set, text } = form
  const url = text("url")
  return (
    <DialogContent size="lg" title={row ? `Edit ${row.name}` : "Add a subscription"} onInteractOutside={(ev) => form.dirty && ev.preventDefault()}
      footer={<><Button variant="outline" onClick={close}>Cancel</Button><BusyButton type="submit" form="subscription-form" busy={form.busy}>{row ? "Save changes" : "Add subscription"}</BusyButton></>}>
      <form id="subscription-form" onSubmit={form.submit} noValidate className={`${formGrid} gap-4`}>
        <Field label="Name" error={e.name}><Input autoFocus={hasKeys} placeholder="Figma" {...text("name")} /></Field>
        {/* Typing "figma.com" is enough. */}
        <Field label="Website" optional error={e.url}><Input placeholder="figma.com" inputMode="url" autoCapitalize="none" autoCorrect="off" {...url} onBlur={() => v.url && !/^https?:/i.test(v.url) && set({ url: `https://${v.url}` })} /></Field>
        <Field label="Cost per payment" error={e.costCents}>
          <div className="grid grid-cols-[1fr_5.75rem] gap-2"><MoneyInput value={v.costCents} onChange={(c) => set({ costCents: c as number })} /><Picker label="Currency" value={v.currency} onChange={(c) => c && set({ currency: c as "ZAR" })} options={currencyOptions} /></div>
        </Field>
        <Field label="Paid"><Choice fill label="Paid" value={v.cycle} onChange={(cycle) => set({ cycle })} options={(Object.keys(CYCLE) as (keyof typeof CYCLE)[]).map((c) => ({ value: c, label: CYCLE[c].label }))} /></Field>
        <Field className={half} label={v.status === "trial" ? "Trial ends" : v.autoRenew ? "Next payment" : "Runs out"} error={e.renewsOn}><DatePicker longRange clearable={false} today={today} value={v.renewsOn} onChange={(d) => d && set({ renewsOn: d })} /></Field>
        <Field className={half} label="Status"><Picker value={v.status} onChange={(s) => s && set({ status: s as typeof v.status })} options={enumOptions(SUBSCRIPTION_STATUS)} /></Field>
        <CheckRow className="sm:col-span-2" label="Renews by itself" hint="Keep moves the next payment date along for you." checked={v.autoRenew} onChange={(autoRenew) => set({ autoRenew })} />
        <Field label="Category" optional><Picker clearable value={v.categoryId} onChange={(categoryId) => set({ categoryId })} options={categoryOptions(subscriptionCategories)} onCreate={createCategory("subscription")} /></Field>
        <Field label="Who looks after it?" optional hint="They get the renewal reminders too"><Picker clearable value={v.ownerId} onChange={(ownerId) => set({ ownerId })} options={memberOptions(activeMembers)} /></Field>
        <Field className={half} label="Seats paid for" optional error={e.seats}><NumberInput value={v.seats} onChange={(seats) => set({ seats })} /></Field>
        <Field className={half} label="Team" optional error={e.team}><Input {...text("team")} /></Field>
        <Field label="Paid with" optional error={e.paymentMethod} className="sm:col-span-2"><Input placeholder="Company card ending 4021" {...text("paymentMethod")} /></Field>
        <Field label="Notes" optional error={e.notes} className="sm:col-span-2"><Textarea rows={2} {...text("notes")} /></Field>
        {form.error && <div className="sm:col-span-2"><FormError>{form.error}</FormError></div>}
      </form>
    </DialogContent>
  )
}
export const openSubscription = (row?: SubscriptionRow) => openDialog((close) => <SubscriptionDialog row={row} close={close} />)
