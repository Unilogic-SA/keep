import { checkoutSchema, returnSchema } from "@shared/schemas"
import type { EquipmentRow } from "@shared/types"
import { useQuery } from "@tanstack/react-query"
import { TriangleAlert } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { CheckRow, Segmented } from "@/components/ui/controls"
import { openDialog } from "@/components/ui/dialogs"
import { DatePicker } from "@/components/ui/date-picker"
import { Field, FormError, Input, Textarea } from "@/components/ui/field"
import { DialogContent } from "@/components/ui/overlay"
import { Picker } from "@/components/ui/picker"
import { useForm } from "@/lib/form"
import { formatDate } from "@/lib/format"
import { CONDITION } from "@/lib/meta"
import { act, conflictsQuery, useCatalog, useSession } from "@/lib/queries"
import { plural } from "@/lib/utils"
import { createPerson, locationOptions, memberOptions } from "./options"

type Item = Pick<EquipmentRow, "id" | "name">
const subject = (items: Item[]) => (items.length === 1 ? items[0]!.name : plural(items.length, "item"))
const list = (items: Item[]) => (items.length > 1 ? items.map((i) => i.name).slice(0, 6).join(", ") + (items.length > 6 ? ` and ${items.length - 6} more` : "") : undefined)

function CheckoutDialog({ items, close }: { items: Item[]; close: () => void }) {
  const { member, today, can } = useSession()
  const { activeMembers } = useCatalog()
  const manage = can("equipment.manage")
  const ids = items.map((i) => i.id)
  const form = useForm(checkoutSchema, { ids, memberId: manage ? "" : member.id, dueOn: null as string | null, project: "", note: "", override: false }, async (data) => {
    await act({ method: "POST", path: "/equipment/checkout", body: data })
    const who = data.memberId === member.id ? "you" : activeMembers.find((m) => m.id === data.memberId)?.name
    toast.success(`${subject(items)} checked out to ${who}${data.dueOn ? ` until ${formatDate(data.dueOn)}` : ""}`)
    close()
  })
  const { values: v, errors: e, set, text } = form
  const { data: conflicts = [] } = useQuery(conflictsQuery(ids, today, v.dueOn ?? ""))
  const others = activeMembers.filter((m) => m.id !== member.id)
  const me = activeMembers.filter((m) => m.id === member.id)
  return (
    <DialogContent title={`Check out ${subject(items)}`} description={list(items)}
      footer={<><Button variant="outline" onClick={close}>Cancel</Button><Button type="submit" form="checkout-form" busy={form.busy} disabled={conflicts.length > 0 && !(manage && v.override)}>Check out</Button></>}>
      <form id="checkout-form" onSubmit={form.submit} noValidate className="grid gap-4">
        {manage && (
          <Field label="Who's taking it?" error={e.memberId && "Choose a person"}>
            <Picker value={v.memberId || null} onChange={(id) => set({ memberId: id ?? "" })} options={memberOptions([...me, ...others])} placeholder="Choose a person" onCreate={can("people.manage") ? createPerson : undefined} />
          </Field>
        )}
        <Field label="Due back" optional error={e.dueOn} hint={v.dueOn ? undefined : "Leave empty if it's theirs to keep using, like a laptop."}>
          <DatePicker value={v.dueOn} onChange={(dueOn) => set({ dueOn })} min={today} today={today} presets={{ Today: 0, Tomorrow: 1, "In a week": 7, "In 2 weeks": 14, "In a month": 30 }} placeholder="No return date" />
        </Field>
        <Field label="Project" optional error={e.project}><Input placeholder="Summer campaign" {...text("project")} /></Field>
        <Field label="Note" optional error={e.note}><Textarea rows={2} {...text("note")} /></Field>
        {conflicts.length > 0 && (
          <div className="grid gap-2 rounded-md bg-warn-soft px-3 py-2.5 text-[13px] text-warn-text">
            <p className="flex items-center gap-2 font-medium"><TriangleAlert className="size-4 shrink-0" />{v.dueOn ? "These dates clash with a booking" : "Somebody has booked this, so it needs a return date"}</p>
            <ul className="grid gap-0.5 pl-6">{conflicts.slice(0, 5).map((c, i) => <li key={i}>{c.equipmentName}: {c.reason}</li>)}</ul>
            {manage && <CheckRow label="Check out anyway" checked={v.override} onChange={(override) => set({ override })} className="pl-6 text-foreground" />}
          </div>
        )}
        <FormError>{form.error}</FormError>
      </form>
    </DialogContent>
  )
}

function ReturnDialog({ items, close }: { items: Item[]; close: () => void }) {
  const { can } = useSession()
  const { locations } = useCatalog()
  const form = useForm(returnSchema, { ids: items.map((i) => i.id), condition: null as keyof typeof CONDITION | null, locationId: null as string | null, note: "" }, async (data) => {
    await act({ method: "POST", path: "/equipment/return", body: data }, `${subject(items)} returned`)
    close()
  })
  const { values: v, set, text } = form
  return (
    <DialogContent title={`Return ${subject(items)}`} description={list(items)}
      footer={<><Button variant="outline" onClick={close}>Cancel</Button><Button type="submit" form="return-form" busy={form.busy}>Return</Button></>}>
      <form id="return-form" onSubmit={form.submit} noValidate className="grid gap-4">
        <Field label="Condition" hint={v.condition === "broken" ? "We'll let whoever looks after the equipment know." : undefined}>
          <Segmented fill label="Condition" value={v.condition ?? "same"} onChange={(c) => set({ condition: c === "same" ? null : c })}
            options={[{ value: "same", label: "As it was" }, { value: "fair", label: "Fair" }, { value: "poor", label: "Poor" }, { value: "broken", label: "Broken" }]} />
        </Field>
        {can("equipment.manage") && locations.length > 0 && <Field label="Put it in" optional><Picker clearable value={v.locationId} onChange={(locationId) => set({ locationId })} options={locationOptions(locations)} placeholder="Its usual place" /></Field>}
        <Field label="Note" optional><Textarea rows={2} placeholder="Anything the next person should know" {...text("note")} /></Field>
        <FormError>{form.error}</FormError>
      </form>
    </DialogContent>
  )
}

export const openCheckout = (items: Item[]) => openDialog((close) => <CheckoutDialog items={items} close={close} />)
export const openReturn = (items: Item[]) => openDialog((close) => <ReturnDialog items={items} close={close} />)
