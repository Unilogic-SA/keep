import { maintenanceSchema } from "@shared/schemas"
import type { MaintenanceInfo } from "@shared/types"
import { Button } from "@/components/ui/button"
import { CheckRow } from "@/components/ui/controls"
import { openDialog } from "@/components/ui/dialogs"
import { DatePicker } from "@/components/ui/date-picker"
import { Field, FormError, Input, MoneyInput, Textarea } from "@/components/ui/field"
import { DialogContent } from "@/components/ui/overlay"
import { useForm } from "@/lib/form"
import { act, useSession } from "@/lib/queries"
import { ItemPicker } from "./item-picker"

type Options = { equipmentId?: string; requestId?: string; title?: string; job?: MaintenanceInfo; finish?: boolean }

function RepairDialog({ close, equipmentId, requestId, title, job, finish }: Options & { close: () => void }) {
  const { org, today } = useSession()
  const form = useForm(maintenanceSchema, {
    equipmentId: job?.equipmentId ?? equipmentId ?? "", title: job?.title ?? title ?? "", vendor: job?.vendor ?? "", dueOn: job?.dueOn ?? null, costCents: job?.costCents ?? null,
    notes: job?.notes ?? "", start: !job, requestId: requestId ?? null,
  }, async ({ equipmentId: _e, start: _s, requestId: _r, ...fields }) => {
    if (job) await act({ method: "PATCH", path: `/maintenance/${job.id}`, body: { ...fields, ...(finish ? { status: "done" } : {}) } }, finish ? `${job.equipmentName} is back in use` : "Changes saved")
    else await act({ method: "POST", path: "/maintenance", body: form.values }, form.values.start ? "Sent for repair" : "Service scheduled")
    close()
  })
  const { values: v, errors: e, set, text } = form
  return (
    <DialogContent title={finish ? `Finish repair on ${job!.equipmentName}` : job ? "Edit repair" : "Log a repair or service"}
      footer={<><Button variant="outline" onClick={close}>Cancel</Button><Button type="submit" form="repair-form" busy={form.busy}>{finish ? "Mark as done" : job ? "Save changes" : v.start ? "Send for repair" : "Schedule"}</Button></>}>
      <form id="repair-form" onSubmit={form.submit} noValidate className="grid gap-4 sm:grid-cols-2">
        {!job && !equipmentId && <div className="grid gap-1.5 sm:col-span-2"><p className="text-[13px] font-medium">Item</p><ItemPicker single value={v.equipmentId ? [v.equipmentId] : []} onChange={([id]) => set({ equipmentId: id ?? "" })} only={(x) => x.status !== "retired" && x.status !== "lost"} error={e.equipmentId && "Choose an item"} /></div>}
        <Field label="What needs doing?" error={e.title} className="sm:col-span-2"><Input placeholder="Replace the HDMI port" {...text("title")} /></Field>
        <Field label="Who's doing it?" optional error={e.vendor}><Input placeholder="Repair shop or person" {...text("vendor")} /></Field>
        <Field label={finish ? "Final cost" : "Cost"} optional error={e.costCents}><MoneyInput currency={org.currency} value={v.costCents} onChange={(costCents) => set({ costCents })} /></Field>
        {!finish && <Field label="Ready by" optional error={e.dueOn}><DatePicker today={today} value={v.dueOn} onChange={(dueOn) => set({ dueOn })} /></Field>}
        <Field label="Notes" optional className="sm:col-span-2"><Textarea rows={2} {...text("notes")} /></Field>
        {!job && <CheckRow className="sm:col-span-2" label="It's going in now" hint="Takes the item out of circulation, and returns it if someone has it." checked={v.start} onChange={(start) => set({ start })} />}
        {form.error && <div className="sm:col-span-2"><FormError>{form.error}</FormError></div>}
      </form>
    </DialogContent>
  )
}
export const openRepair = (options: Options = {}) => openDialog((close) => <RepairDialog close={close} {...options} />)
