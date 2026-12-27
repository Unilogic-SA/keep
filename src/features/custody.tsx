import { daysBetween } from "@shared/domain"
import { checkoutSchema, dueSchema, returnSchema } from "@shared/schemas"
import type { EquipmentRow } from "@shared/types"
import { useQuery } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { ArrowRightIcon, PlusIcon, TriangleAlertIcon } from "lucide-react"
import { toast } from "sonner"
import { useMemo, useState } from "react"
import { BusyButton } from "@/components/busy-button"
import { DatePicker } from "@/components/date-picker"
import { DialogContent, openDialog } from "@/components/dialogs"
import { CheckRow, Choice, Field, FormError, Input, Textarea } from "@/components/form"
import { faceIcon } from "@/components/person"
import { Picker } from "@/components/picker"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { useForm } from "@/lib/form"
import { formatDate } from "@/lib/format"
import type { CONDITION } from "@/lib/meta"
import { act, conflictsQuery, useCatalog, useEquipment, useSession } from "@/lib/queries"
import { plural } from "@/lib/utils"
import { EquipmentForm } from "./equipment-form"
import { ItemPicker } from "./item-picker"
import { createPerson, locationOptions, memberOptions } from "./options"
import { openRepair } from "./repair-form"

type Item = Pick<EquipmentRow, "id" | "name">
const subject = (items: Item[]) => (items.length === 1 ? items[0]!.name : plural(items.length, "asset"))
const list = (items: Item[]) => (items.length > 1 ? items.map((i) => i.name).slice(0, 6).join(", ") + (items.length > 6 ? ` and ${items.length - 6} more` : "") : undefined)
const PRESETS = { Today: 0, Tomorrow: 1, "In a week": 7, "In 2 weeks": 14, "In a month": 30 }

type Length = "keep" | "loan"
const LENGTHS: { value: Length; label: string }[] = [{ value: "keep", label: "Theirs to keep" }, { value: "loan", label: "On loan" }]

/**
 * Putting assets with a person. It starts from either end: some assets that need a person,
 * or a person who needs some assets. Anything that's with somebody else moves straight over.
 */
function AssignDialog({ items, to, close }: { items?: Item[]; to?: { id: string; name: string }; close: () => void }) {
  const { member, today, can } = useSession()
  const { activeMembers, member: people } = useCatalog()
  const { data: equipment = [] } = useEquipment()
  const manage = can("equipment.manage")
  const navigate = useNavigate()
  const [length, setLength] = useState<Length>(manage ? "keep" : "loan")
  const byId = useMemo(() => new Map(equipment.map((e) => [e.id, e])), [equipment])
  const form = useForm(checkoutSchema, { ids: items?.map((i) => i.id) ?? [], memberId: to?.id ?? (manage ? "" : member.id), dueOn: null as string | null, project: "", note: "", override: false, move: manage }, async (data): Promise<void> => {
    if (length === "loan" && !data.dueOn) return form.fail({ dueOn: "Choose when it's coming back" })
    await act({ method: "POST", path: "/equipment/checkout", body: length === "keep" ? { ...data, dueOn: null, project: null } : data })
    const who = data.memberId === member.id ? "you" : (to?.name ?? people.get(data.memberId)?.name)
    const what = subject(data.ids.map((id) => ({ id, name: byId.get(id)?.name ?? "It" })))
    // The next thing is often a signature, so the form is one tap from here.
    toast.success(length === "keep" ? `${what} assigned to ${who}` : `${what} lent to ${who} until ${formatDate(data.dueOn!)}`, {
      icon: faceIcon(people.get(data.memberId)?.name ?? to?.name ?? member.name),
      action: can("people.view") ? { label: "Handover form", onClick: () => void navigate({ to: "/people/$id/handover", params: { id: data.memberId } }) } : undefined,
    })
    close()
  })
  const { values: v, errors: e, set, text } = form
  const loan = length === "loan"
  const { data: conflicts = [] } = useQuery(conflictsQuery(v.ids, today, loan ? (v.dueOn ?? today) : "", { moving: manage }))
  const holders = [...new Set(v.ids.map((id) => byId.get(id)).filter((x) => x?.status === "out" && x.holderId !== v.memberId).map((x) => people.get(x?.holderId ?? "")?.name ?? "someone else"))]
  const moving = manage && holders.length > 0
  const me = activeMembers.filter((m) => m.id === member.id)
  const others = activeMembers.filter((m) => m.id !== member.id)
  const action = !manage ? "Borrow" : loan ? "Lend" : moving && items ? "Move" : "Assign"
  return (
    <DialogContent size={items ? "md" : "lg"} onInteractOutside={(ev) => form.dirty && ev.preventDefault()}
      title={items ? `${manage ? (moving ? "Move" : "Assign") : "Borrow"} ${subject(items)}` : to ? `Assign assets to ${to.name}` : "Hand out assets"} description={items && list(items)}
      footer={<><Button variant="outline" onClick={close}>Cancel</Button><BusyButton type="submit" form="assign-form" busy={form.busy} disabled={!v.ids.length || (conflicts.length > 0 && !(manage && v.override))}>{action}{!items && v.ids.length > 0 && ` ${plural(v.ids.length, "asset")}`}</BusyButton></>}>
      <form id="assign-form" onSubmit={form.submit} noValidate className="flex flex-col gap-5">
        {manage && !to && (
          <Field label={moving ? "Who's getting it?" : "Who's it for?"} error={e.memberId && "Choose a person"}>
            <Picker value={v.memberId || null} onChange={(id) => set({ memberId: id ?? "" })} options={memberOptions([...others, ...me])} placeholder="Choose a person" onCreate={can("people.manage") ? createPerson : undefined} />
          </Field>
        )}
        {!items && (
          <ItemPicker split startOpen={Boolean(to)} value={v.ids} onChange={(ids) => set({ ids })} only={(x) => (x.status === "available" || x.status === "out") && (!v.memberId || x.holderId !== v.memberId)}
            hint={(x) => (x.status === "out" ? `With ${people.get(x.holderId ?? "")?.name ?? "someone"}` : undefined)} />
        )}
        {!items && manage && (
          // Bought for them and not recorded yet: add it here rather than going off to Assets and coming back.
          <Button variant="link" className="-mt-3 h-auto self-start p-0 text-muted-foreground" onClick={() => { close(); openDialog((done) => <EquipmentForm holderId={v.memberId || undefined} close={done} />) }}>
            <PlusIcon data-icon="inline-start" />It's new and not listed yet
          </Button>
        )}
        {conflicts.length > 0 && (
          <Alert>
            <TriangleAlertIcon className="text-warning!" />
            <AlertTitle>{loan ? "These dates clash with a booking" : "Somebody has booked this"}</AlertTitle>
            <AlertDescription className="flex flex-col gap-2">
              <ul>{conflicts.slice(0, 5).map((c, i) => <li key={i}>{c.equipmentName}: {c.reason}</li>)}</ul>
              {manage && <CheckRow label="Go ahead anyway" checked={v.override} onChange={(override) => set({ override })} className="text-foreground" />}
            </AlertDescription>
          </Alert>
        )}
        {moving && <Alert><ArrowRightIcon /><AlertDescription>{holders.length === 1 ? `${v.ids.length === 1 || !items ? "This moves" : "Some of these move"} straight over from ${holders[0]}.` : `These move straight over from ${AND.format(holders.length > 3 ? [...holders.slice(0, 2), `${holders.length - 2} others`] : holders)}.`}</AlertDescription></Alert>}
        {manage && <Field label="For how long?" hint={loan ? undefined : "Part of their everyday kit, like a laptop. Nobody gets chased for it."}><Choice fill label="For how long?" value={length} onChange={setLength} options={LENGTHS} /></Field>}
        {loan && (
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Back by" error={e.dueOn}><DatePicker value={v.dueOn} onChange={(dueOn) => set({ dueOn })} min={today} today={today} presets={PRESETS} /></Field>
            <Field label="Project" optional error={e.project}><Input placeholder="Summer campaign" {...text("project")} /></Field>
          </div>
        )}
        <Field label="Note" optional error={e.note}><Textarea rows={2} placeholder={moving ? "Why it's moving, or what's in the bag" : "What's in the bag, or anything to know"} {...text("note")} /></Field>
        <FormError>{form.error}</FormError>
      </form>
    </DialogContent>
  )
}

const AND = new Intl.ListFormat("en", { type: "conjunction" })

function DueDialog({ items, dueOn, close }: { items: Item[]; dueOn: string | null; close: () => void }) {
  const { today } = useSession()
  const [length, setLength] = useState<Length>("loan")
  const form = useForm(dueSchema, { ids: items.map((i) => i.id), dueOn }, async (data): Promise<void> => {
    if (length === "loan" && !data.dueOn) return form.fail({ dueOn: "Choose when it's coming back" })
    await act({ method: "POST", path: "/equipment/due", body: { ids: data.ids, dueOn: length === "keep" ? null : data.dueOn } }, length === "keep" ? `${subject(items)} is now theirs to keep` : `${subject(items)} is due back ${formatDate(data.dueOn!)}`)
    close()
  })
  return (
    <DialogContent size="sm" title={dueOn ? "Change the return date" : "Set a return date"} description={items.length === 1 ? items[0]!.name : list(items)}
      footer={<><Button variant="outline" onClick={close}>Cancel</Button><BusyButton type="submit" form="due-form" busy={form.busy}>Save</BusyButton></>}>
      <form id="due-form" onSubmit={form.submit} noValidate className="flex flex-col gap-5">
        <Field label="For how long?"><Choice fill label="For how long?" value={length} onChange={setLength} options={LENGTHS} /></Field>
        {length === "loan" && <Field label="Back by" error={form.errors.dueOn}><DatePicker value={form.values.dueOn} onChange={(d) => form.set({ dueOn: d })} min={today} today={today} presets={PRESETS} /></Field>}
        <FormError>{form.error}</FormError>
      </form>
    </DialogContent>
  )
}

/** Taking things back. Start it from the assets themselves, or with nothing and choose them here. */
function ReturnDialog({ items, from, close }: { items?: Item[]; from?: string; close: () => void }) {
  const { can, today } = useSession()
  const { locations, member: people } = useCatalog()
  const { data: equipment = [] } = useEquipment()
  const form = useForm(returnSchema, { ids: items?.map((i) => i.id) ?? [], condition: null as keyof typeof CONDITION | null, locationId: null as string | null, note: "" }, async (data): Promise<void> => {
    const back = data.ids.map((id) => items?.find((i) => i.id === id) ?? { id, name: equipment.find((e) => e.id === id)?.name ?? "It" })
    // Worked out before they're returned, because after that nobody has them.
    const rows = data.ids.flatMap((id) => equipment.find((e) => e.id === id) ?? [])
    const holders = new Set(rows.map((e) => e.holderId)), due = new Set(rows.map((e) => e.dueOn))
    const holder = holders.size === 1 ? people.get(rows[0]?.holderId ?? "")?.name : undefined
    const spare = due.size === 1 && rows[0]?.dueOn ? daysBetween(today, rows[0].dueOn) : -1
    await act({ method: "POST", path: "/equipment/return", body: data })
    // Something handed back broken usually goes straight out to be fixed.
    const fix = data.condition === "broken" && back.length === 1 && can("equipment.manage") ? back[0] : undefined
    toast.success(spare < 0 ? `${subject(back)} returned` : `${subject(back)} returned, ${spare ? `${plural(spare, "day")} early` : "right on time"}`, {
      icon: holder ? faceIcon(holder) : undefined,
      action: fix ? { label: "Send for repair", onClick: () => openRepair({ equipmentId: fix.id }) } : undefined,
    })
    close()
  })
  const { values: v, set, text } = form
  return (
    <DialogContent size={items ? undefined : "lg"} title={!items ? "Take something back" : from ? `Take back ${subject(items)} from ${from}` : `Return ${subject(items)}`} description={items && list(items)}
      footer={<><Button variant="outline" onClick={close}>Cancel</Button><BusyButton type="submit" form="return-form" busy={form.busy} disabled={!v.ids.length}>Mark as returned</BusyButton></>}>
      <form id="return-form" onSubmit={form.submit} noValidate className="flex flex-col gap-5">
        {!items && <ItemPicker startOpen value={v.ids} onChange={(ids) => set({ ids })} only={(x) => x.status === "out"} hint={(x) => `With ${people.get(x.holderId ?? "")?.name ?? "someone"}`} />}
        <Field label="Condition" hint={v.condition === "broken" ? "We'll let whoever looks after the assets know." : undefined}>
          <Choice fill label="Condition" value={v.condition ?? "same"} onChange={(c) => set({ condition: c === "same" ? null : c })}
            options={[{ value: "same", label: "As it was" }, { value: "fair", label: "Fair" }, { value: "poor", label: "Poor" }, { value: "broken", label: "Broken" }]} />
        </Field>
        {can("equipment.manage") && locations.length > 0 && <Field label="Put it in" optional><Picker clearable value={v.locationId} onChange={(locationId) => set({ locationId })} options={locationOptions(locations)} placeholder="Its usual place" /></Field>}
        <Field label="Note" optional><Textarea rows={2} placeholder="Anything the next person should know" {...text("note")} /></Field>
        <FormError>{form.error}</FormError>
      </form>
    </DialogContent>
  )
}

export const openAssign = (items: Item[]) => openDialog((close) => <AssignDialog items={items} close={close} />)
export const openAssignTo = (to: { id: string; name: string }) => openDialog((close) => <AssignDialog to={to} close={close} />)
export const openDue = (items: Item[], dueOn: string | null) => openDialog((close) => <DueDialog items={items} dueOn={dueOn} close={close} />)
export const openReturn = (items: Item[], from?: string) => openDialog((close) => <ReturnDialog items={items} from={from} close={close} />)
export const openHandOut = () => openDialog((close) => <AssignDialog close={close} />)
export const openTakeBack = () => openDialog((close) => <ReturnDialog close={close} />)
