import { equipmentCreateSchema, equipmentUpdateSchema } from "@shared/schemas"
import type { EquipmentDetail } from "@shared/types"
import { useNavigate } from "@tanstack/react-router"
import { ChevronDown } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { DatePicker } from "@/components/ui/date-picker"
import { Field, FormError, Input, MoneyInput, NumberInput, Textarea } from "@/components/ui/field"
import { DialogContent } from "@/components/ui/overlay"
import { Picker } from "@/components/ui/picker"
import { uploadFile } from "@/lib/image"
import { useForm } from "@/lib/form"
import { CONDITION } from "@/lib/meta"
import { act, refresh, useCatalog, useSession } from "@/lib/queries"
import { cn, plural } from "@/lib/utils"
import { PhotoDrop } from "./files"
import { categoryOptions, createCategory, createLocation, enumOptions, locationOptions } from "./options"

export function EquipmentForm({ item, copyOf, claim, close, onDone }: {
  item?: EquipmentDetail; copyOf?: EquipmentDetail; close: () => void
  /** A blank label that should end up on the new item. */
  claim?: string; onDone?: (id: string) => void
}) {
  const { org, today } = useSession()
  const catalog = useCatalog()
  const navigate = useNavigate()
  const from = item ?? copyOf
  const [photos, setPhotos] = useState<File[]>([])
  const [more, setMore] = useState(Boolean(from))
  const form = useForm(item ? equipmentUpdateSchema.extend({ quantity: equipmentCreateSchema.shape.quantity }) : equipmentCreateSchema, {
    name: from?.name ?? "", brand: from?.brand ?? "", model: from?.model ?? "", serial: item?.serial ?? "", assetTag: item?.assetTag ?? "",
    categoryId: from?.categoryId ?? null, locationId: from?.locationId ?? null, condition: item?.condition ?? "good",
    purchasedOn: from?.purchasedOn ?? null, priceCents: from?.priceCents ?? null, vendor: from?.vendor ?? "", receiptUrl: item?.receiptUrl ?? "",
    warrantyUntil: from?.warrantyUntil ?? null, serviceIntervalMonths: from?.serviceIntervalMonths ?? null, nextServiceOn: item?.nextServiceOn ?? null,
    notes: from?.notes ?? "", quantity: 1 as number,
  }, async ({ quantity, ...data }) => {
    if (item) {
      await act({ method: "PATCH", path: `/equipment/${item.id}`, body: data }, "Changes saved")
      return close()
    }
    const { ids } = await act<{ ids: string[] }>({ method: "POST", path: "/equipment", body: { ...data, quantity } })
    // The item exists by now, so a failed photo or label shouldn't look like a failed save.
    try {
      if (claim) await act({ method: "POST", path: `/tags/${claim}/claim`, body: { equipmentId: ids[0] } })
      for (const photo of photos) await uploadFile({ entityType: "equipment", entityId: ids[0]!, role: "photo" }, photo)
      if (photos.length) await refresh()
    } catch {
      toast.error("The item was added, but its photo or label didn't save. Add it again from the item's page.")
    }
    close()
    if (onDone) return onDone(ids[0]!)
    if (ids.length > 1) {
      toast.success(`${plural(ids.length, "item")} added`, { action: { label: "Print labels", onClick: () => navigate({ to: "/labels", search: { ids: ids.join(",") } }) } })
    } else {
      toast.success(`${data.name} added`, { action: { label: "Print label", onClick: () => navigate({ to: "/labels", search: { ids: ids[0]! } }) } })
      void navigate({ to: "/equipment/$id", params: { id: ids[0]! } })
    }
  })
  const { values: v, errors: e, set, text } = form
  const quantity = v.quantity ?? 1
  const hidden = ["model", "serial", "assetTag", "purchasedOn", "priceCents", "vendor", "receiptUrl", "warrantyUntil", "serviceIntervalMonths", "nextServiceOn", "notes"].some((k) => e[k])

  return (
    <DialogContent size="lg" title={item ? `Edit ${item.name}` : copyOf ? `Duplicate ${copyOf.name}` : "Add equipment"} onInteractOutside={(ev) => form.dirty && ev.preventDefault()}
      footer={<><Button variant="outline" onClick={close}>Cancel</Button><Button type="submit" form="equipment-form" busy={form.busy}>{item ? "Save changes" : quantity > 1 ? `Add ${quantity} items` : "Add item"}</Button></>}>
      <form id="equipment-form" onSubmit={form.submit} noValidate className="grid gap-4 sm:grid-cols-2">
        {!item && quantity === 1 && <PhotoDrop files={photos} onChange={setPhotos} max={4} className="sm:col-span-2" />}
        <Field label="Name" error={e.name} className="sm:col-span-2"><Input autoFocus placeholder="Sony FX3" {...text("name")} /></Field>
        <Field label="Category" error={e.categoryId}><Picker clearable value={v.categoryId} onChange={(categoryId) => set({ categoryId })} options={categoryOptions(catalog.equipmentCategories)} onCreate={createCategory("equipment")} /></Field>
        <Field label="Location" error={e.locationId}><Picker clearable value={v.locationId} onChange={(locationId) => set({ locationId })} options={locationOptions(catalog.locations)} onCreate={createLocation} placeholder="Where does it live?" /></Field>
        {!item && <Field label="How many" error={e.quantity} hint={quantity > 1 ? "Each one gets its own tag and label." : undefined}><NumberInput value={quantity} onChange={(n) => set({ quantity: n ?? 1 })} /></Field>}
        <Field label="Condition"><Picker value={v.condition} onChange={(c) => c && set({ condition: c as typeof v.condition })} options={enumOptions(CONDITION)} /></Field>
        <div className="sm:col-span-2">
          <button type="button" onClick={() => setMore(!more)} aria-expanded={more || hidden} className="flex items-center gap-1.5 text-[13px] font-medium text-brand-text">
            <ChevronDown className={cn("size-4 transition-transform", !(more || hidden) && "-rotate-90")} />Serial number, purchase and service details
          </button>
        </div>
        {(more || hidden) && <>
          <Field label="Brand" error={e.brand}><Input {...text("brand")} /></Field>
          <Field label="Model" error={e.model}><Input {...text("model")} /></Field>
          {quantity === 1 && <Field label="Serial number" error={e.serial}><Input {...text("serial")} className="font-mono" autoCapitalize="characters" /></Field>}
          {quantity === 1 && <Field label="Asset tag" error={e.assetTag} hint={item ? undefined : `Leave empty for the next ${org.assetPrefix} number`}><Input {...text("assetTag")} className="font-mono" /></Field>}
          <Field label="Price" error={e.priceCents}><MoneyInput currency={org.currency} value={v.priceCents} onChange={(priceCents) => set({ priceCents })} /></Field>
          <Field label="Bought on" error={e.purchasedOn}><DatePicker longRange today={today} value={v.purchasedOn} onChange={(purchasedOn) => set({ purchasedOn })} /></Field>
          <Field label="Bought from" error={e.vendor}><Input {...text("vendor")} /></Field>
          <Field label="Receipt link" error={e.receiptUrl}><Input type="url" placeholder="https://" {...text("receiptUrl")} /></Field>
          <Field label="Warranty until" error={e.warrantyUntil}><DatePicker longRange today={today} value={v.warrantyUntil} onChange={(warrantyUntil) => set({ warrantyUntil })} /></Field>
          <Field label="Next service" error={e.nextServiceOn}><DatePicker longRange today={today} value={v.nextServiceOn} onChange={(nextServiceOn) => set({ nextServiceOn })} /></Field>
          <Field label="Service every" error={e.serviceIntervalMonths} hint="Sets the next date when a repair is finished"><NumberInput suffix="months" value={v.serviceIntervalMonths} onChange={(serviceIntervalMonths) => set({ serviceIntervalMonths })} /></Field>
          <Field label="Notes" error={e.notes} className="sm:col-span-2"><Textarea {...text("notes")} placeholder="What’s in the case, known quirks" /></Field>
        </>}
        {form.error && <div className="sm:col-span-2"><FormError>{form.error}</FormError></div>}
      </form>
    </DialogContent>
  )
}
