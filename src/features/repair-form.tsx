import type { MaintenanceInfo } from "@shared/types"
import { maintenanceSchema } from "@shared/schemas"
import { BusyButton } from "@/components/busy-button"
import { DatePicker } from "@/components/date-picker"
import { DialogContent, openDialog } from "@/components/dialogs"
import { CheckRow, Field, FormError, Input, MoneyInput, Textarea, formGrid, half } from "@/components/form"
import { Button } from "@/components/ui/button"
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
      footer={<><Button variant="outline" onClick={close}>Cancel</Button><BusyButton type="submit" form="repair-form" busy={form.busy}>{finish ? "Mark as done" : job ? "Save changes" : v.start ? "Send for repair" : "Schedule"}</BusyButton></>}>
      <form id="repair-form" onSubmit={form.submit} noValidate className={`${formGrid} gap-4`}>
        {!job && !equipmentId && <div className="grid gap-1.5 sm:col-span-2"><p className="text-sm font-medium">Asset</p><ItemPicker single value={v.equipmentId ? [v.equipmentId] : []} onChange={([id]) => set({ equipmentId: id ?? "" })} only={(x) => x.status !== "retired" && x.status !== "lost"} error={e.equipmentId && "Choose an item"} /></div>}
        <Field label="What needs doing?" error={e.title} className="sm:col-span-2"><Input placeholder="Replace the HDMI port" {...text("title")} /></Field>
        <Field label="Who's doing it?" optional error={e.vendor}><Input placeholder="Repair shop or person" {...text("vendor")} /></Field>
        <Field className={half} label={finish ? "Final cost" : "Cost"} optional error={e.costCents}><MoneyInput currency={org.currency} value={v.costCents} onChange={(costCents) => set({ costCents })} /></Field>
        {!finish && <Field className={half} label="Ready by" optional error={e.dueOn}><DatePicker today={today} value={v.dueOn} onChange={(dueOn) => set({ dueOn })} /></Field>}
        <Field label="Notes" optional className="sm:col-span-2"><Textarea rows={2} {...text("notes")} /></Field>
        {!job && <CheckRow className="sm:col-span-2" label="It's going in now" hint="Nobody can take it until it's done. If someone has it, it's marked as returned." checked={v.start} onChange={(start) => set({ start })} />}
        {form.error && <div className="sm:col-span-2"><FormError>{form.error}</FormError></div>}
      </form>
    </DialogContent>
  )
}
export const openRepair = (options: Options = {}) => openDialog((close) => <RepairDialog close={close} {...options} />)
