import type { RequestType } from "@shared/domain"
import { requestCreateSchema } from "@shared/schemas"
import { useNavigate } from "@tanstack/react-router"
import { cn } from "cn"
import { useState } from "react"
import { toast } from "sonner"
import { BusyButton } from "@/components/busy-button"
import { DatePicker } from "@/components/date-picker"
import { DialogContent, openDialog } from "@/components/dialogs"
import { Choice, Field, FormError, Input, Textarea } from "@/components/form"
import { Picker } from "@/components/picker"
import { Button } from "@/components/ui/button"
import { useForm } from "@/lib/form"
import { uploadFile } from "@/lib/image"
import { CategoryIcon, PRIORITY, PriorityIcon, REQUEST_TYPE } from "@/lib/meta"
import { act, refresh, useCatalog, useEquipment, useSession } from "@/lib/queries"
import { PhotoDrop } from "./files"

export function TypePicker({ value, onChange, types }: { value: RequestType; onChange: (t: RequestType) => void; types: RequestType[] }) {
  return (
    <div role="radiogroup" aria-label="What do you need?" className="grid grid-cols-3 gap-2">
      {types.map((t) => {
        const { icon: Icon, label } = REQUEST_TYPE[t]
        return (
          <button key={t} type="button" role="radio" aria-checked={value === t} onClick={() => onChange(t)}
            className={cn("flex flex-col items-start gap-2 rounded-lg border p-3 text-left text-sm font-medium hover:bg-muted", value === t && "border-primary bg-primary/5 text-foreground ring-1 ring-primary hover:bg-primary/5")}>
            <Icon className={cn("size-4.5", value !== t && "text-muted-foreground")} />{label}
          </button>
        )
      })}
    </div>
  )
}

function RequestDialog({ close, equipmentId = null, type = "issue" }: { close: () => void; equipmentId?: string | null; type?: RequestType }) {
  const { today, can } = useSession()
  const manage = can("requests.manage")
  const { category } = useCatalog()
  const { data: equipment = [] } = useEquipment()
  const navigate = useNavigate()
  const [photos, setPhotos] = useState<File[]>([])
  const form = useForm(requestCreateSchema, { type, title: "", body: "", priority: "normal" as keyof typeof PRIORITY, equipmentId, neededFrom: null as string | null, neededTo: null as string | null }, async (data) => {
    const { id, number } = await act<{ id: string; number: number }>({ method: "POST", path: "/requests", body: data })
    try {
      for (const p of photos) await uploadFile({ entityType: "request", entityId: id, role: "photo" }, p)
      if (photos.length) await refresh()
    } catch {
      toast.error("Your request was sent, but a photo didn't upload. You can add it from the request.")
    }
    close()
    toast.success(`Request #${number} ${manage ? "logged" : "sent"}`, { action: { label: "Open", onClick: () => navigate({ to: "/requests/$id", params: { id } }) } })
  })
  const { values: v, errors: e, set, text } = form
  return (
    <DialogContent title={manage ? "Log a request" : "New request"} onInteractOutside={(ev) => form.dirty && ev.preventDefault()}
      footer={<><Button variant="outline" onClick={close}>Cancel</Button><BusyButton type="submit" form="request-form" busy={form.busy}>{manage ? "Log it" : "Send request"}</BusyButton></>}>
      <form id="request-form" onSubmit={form.submit} noValidate className="grid gap-4">
        <TypePicker value={v.type} onChange={(t) => set({ type: t })} types={["issue", "service", "borrow", "return", "purchase", "other"]} />
        {v.type !== "purchase" && (
          <Field label="Which asset?" optional={v.type === "other" || v.type === "issue" || v.type === "service"} error={e.equipmentId}>
            <Picker clearable value={v.equipmentId} onChange={(id) => set({ equipmentId: id })} placeholder="Choose an asset"
              options={equipment.map((x) => ({ value: x.id, label: x.name, hint: x.assetTag, icon: <CategoryIcon icon={category.get(x.categoryId ?? "")?.icon} />, keywords: `${x.brand ?? ""} ${x.model ?? ""}` }))} />
          </Field>
        )}
        <Field label="In a few words" error={e.title}><Input placeholder={REQUEST_TYPE[v.type].placeholder} {...text("title")} /></Field>
        <Field label="Details" optional error={e.body}><Textarea {...text("body")} /></Field>
        {(v.type === "borrow" || v.type === "purchase") && (
          <div className="grid grid-cols-2 gap-3">
            <Field label={v.type === "borrow" ? "From" : "Needed by"} optional error={e.neededFrom}><DatePicker value={v.neededFrom} min={today} today={today} onChange={(neededFrom) => set({ neededFrom })} placeholder={v.type === "borrow" ? "Today" : "Choose a date"} /></Field>
            {v.type === "borrow" && <Field label="Until" optional error={e.neededTo}><DatePicker value={v.neededTo} min={v.neededFrom ?? today} today={today} onChange={(neededTo) => set({ neededTo })} /></Field>}
          </div>
        )}
        {(v.type === "issue" || v.type === "service") && <PhotoDrop files={photos} onChange={setPhotos} max={3} label="Add photos" />}
        <Field label="Priority"><Choice fill label="Priority" value={v.priority} onChange={(priority) => set({ priority })} options={(Object.keys(PRIORITY) as (keyof typeof PRIORITY)[]).map((p) => ({ value: p, label: PRIORITY[p].label, icon: <PriorityIcon priority={p} /> }))} /></Field>
        <FormError>{form.error}</FormError>
      </form>
    </DialogContent>
  )
}
export const openRequest = (options: { equipmentId?: string | null; type?: RequestType } = {}) => openDialog((close) => <RequestDialog close={close} {...options} />)
