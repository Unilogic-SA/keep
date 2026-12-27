import type { EquipmentDetail } from "@shared/types"
import { equipmentCreateSchema, equipmentUpdateSchema } from "@shared/schemas"
import type * as z from "zod"
import { useNavigate } from "@tanstack/react-router"
import { cn } from "cn"
import { ChevronDownIcon } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import { BusyButton } from "@/components/busy-button"
import { DatePicker } from "@/components/date-picker"
import { markFirstAsset } from "@/components/delight"
import { DialogContent } from "@/components/dialogs"
import { Field, FormError, Input, MoneyInput, NumberInput, Textarea, formGrid, half } from "@/components/form"
import { faceIcon } from "@/components/person"
import { Picker } from "@/components/picker"
import { Button } from "@/components/ui/button"
import { useForm } from "@/lib/form"
import { hasKeys } from "@/lib/keyboard"
import { uploadFile } from "@/lib/image"
import { CONDITION } from "@/lib/meta"
import { act, equipmentQuery, queryClient, refresh, useCatalog, useSession } from "@/lib/queries"
import { plural } from "@/lib/utils"
import { PhotoDrop } from "./files"
import { categoryOptions, createCategory, createLocation, createPerson, enumOptions, locationOptions, memberOptions } from "./options"

export function EquipmentForm({ item, copyOf, claim, holderId: forPerson, close, onDone }: {
  item?: EquipmentDetail; copyOf?: EquipmentDetail; close: () => void
  /** Who a new one is for, when it was bought for somebody. */
  holderId?: string
  /** A blank label that should end up on the new item. */
  claim?: string; onDone?: (id: string) => void
}) {
  const { org, today, can } = useSession()
  const catalog = useCatalog()
  const navigate = useNavigate()
  const from = item ?? copyOf
  const [photos, setPhotos] = useState<File[]>([])
  const [more, setMore] = useState(Boolean(from))
  const form = useForm(item ? equipmentUpdateSchema.extend({ quantity: equipmentCreateSchema.shape.quantity, holderId: equipmentCreateSchema.shape.holderId }) : equipmentCreateSchema, {
    name: from?.name ?? "", brand: from?.brand ?? "", model: from?.model ?? "", serial: item?.serial ?? "", assetTag: item?.assetTag ?? "",
    categoryId: from?.categoryId ?? null, locationId: from?.locationId ?? null, condition: item?.condition ?? "good",
    purchasedOn: from?.purchasedOn ?? null, priceCents: from?.priceCents ?? null, vendor: from?.vendor ?? "", receiptUrl: item?.receiptUrl ?? "",
    warrantyUntil: from?.warrantyUntil ?? null, serviceIntervalMonths: from?.serviceIntervalMonths ?? null, nextServiceOn: item?.nextServiceOn ?? null,
    notes: from?.notes ?? "", holderId: (forPerson ?? null) as string | null, quantity: 1 as number,
  }, async ({ quantity, holderId, ...data }: z.output<typeof equipmentCreateSchema>) => {
    if (item) {
      await act({ method: "PATCH", path: `/equipment/${item.id}`, body: data }, "Changes saved")
      return close()
    }
    const first = queryClient.getQueryData(equipmentQuery.queryKey)?.length === 0
    const { ids } = await act<{ ids: string[] }>({ method: "POST", path: "/equipment", body: { ...data, holderId, quantity } })
    if (first) markFirstAsset(ids[0]!)
    // The item exists by now, so a failed photo or label shouldn't look like a failed save.
    try {
      if (claim) await act({ method: "POST", path: `/tags/${claim}/claim`, body: { equipmentId: ids[0] } })
      for (const photo of photos) await uploadFile({ entityType: "equipment", entityId: ids[0]!, role: "photo" }, photo)
      if (photos.length) await refresh()
    } catch {
      toast.error("The asset was added, but its photo or label didn't save. Add it again from its page.")
    }
    close()
    if (onDone) return onDone(ids[0]!)
    if (ids.length > 1) {
      toast.success(`${plural(ids.length, "asset")} added`, { action: { label: "Print labels", onClick: () => navigate({ to: "/labels", search: { ids: ids.join(",") } }) } })
    } else {
      const who = holderId ? catalog.member.get(holderId)?.name : undefined
      toast.success(who ? `${data.name} added and given to ${who}` : `${data.name} added`, { icon: who ? faceIcon(who) : undefined, action: { label: "Print label", onClick: () => navigate({ to: "/labels", search: { ids: ids[0]! } }) } })
      // Added for someone, you were in the middle of kitting them out: stay where you are.
      if (!forPerson) void navigate({ to: "/assets/$id", params: { id: ids[0]! } })
    }
  })
  const { values: v, errors: e, set, text } = form
  const quantity = v.quantity ?? 1
  const hidden = ["model", "serial", "assetTag", "purchasedOn", "priceCents", "vendor", "receiptUrl", "warrantyUntil", "serviceIntervalMonths", "nextServiceOn", "notes"].some((k) => e[k])

  return (
    <DialogContent size="lg" title={item ? `Edit ${item.name}` : copyOf ? `Duplicate ${copyOf.name}` : "Add an asset"} onInteractOutside={(ev) => form.dirty && ev.preventDefault()}
      footer={<><Button variant="outline" onClick={close}>Cancel</Button><BusyButton type="submit" form="equipment-form" busy={form.busy}>{item ? "Save changes" : quantity > 1 ? `Add ${quantity} assets` : "Add asset"}</BusyButton></>}>
      <form id="equipment-form" onSubmit={form.submit} noValidate className={`${formGrid} gap-5`}>
        {!item && quantity === 1 && <PhotoDrop files={photos} onChange={setPhotos} max={4} className="sm:col-span-2" />}
        <Field label="Name" error={e.name} className="sm:col-span-2"><Input autoFocus={hasKeys} placeholder="MacBook Pro 14" {...text("name")} /></Field>
        <Field label="Category" error={e.categoryId}><Picker clearable value={v.categoryId} onChange={(categoryId) => set({ categoryId })} options={categoryOptions(catalog.equipmentCategories)} onCreate={createCategory("equipment")} /></Field>
        <Field label="Location" error={e.locationId}><Picker clearable value={v.locationId} onChange={(locationId) => set({ locationId })} options={locationOptions(catalog.locations)} onCreate={createLocation} placeholder="Where does it live?" /></Field>
        {!item && <Field label="Assign to" optional error={e.holderId}><Picker clearable value={v.holderId} onChange={(holderId) => set({ holderId })} options={memberOptions(catalog.activeMembers)} placeholder="Nobody yet" onCreate={can("people.manage") ? createPerson : undefined} /></Field>}
        {!item && <Field className={half} label="How many" error={e.quantity} hint={quantity > 1 ? "Each one gets its own tag and label." : undefined}><NumberInput value={quantity} onChange={(n) => set({ quantity: n ?? 1 })} /></Field>}
        <Field className={half} label="Condition"><Picker value={v.condition} onChange={(c) => c && set({ condition: c as typeof v.condition })} options={enumOptions(CONDITION)} /></Field>
        <div className="sm:col-span-2">
          <Button variant="ghost" size="sm" className="-ml-2.5 text-muted-foreground" onClick={() => setMore(!more)} aria-expanded={more || hidden}>
            <ChevronDownIcon data-icon="inline-start" className={cn("transition-transform", !(more || hidden) && "-rotate-90")} />Serial number, purchase and service details
          </Button>
        </div>
        {(more || hidden) && <>
          <Field className={half} label="Brand" error={e.brand}><Input {...text("brand")} /></Field>
          <Field className={half} label="Model" error={e.model}><Input autoCorrect="off" {...text("model")} /></Field>
          {quantity === 1 && <Field label="Serial number" error={e.serial}><Input {...text("serial")} className="font-mono" autoCapitalize="characters" autoCorrect="off" spellCheck={false} /></Field>}
          {quantity === 1 && <Field label="Asset tag" error={e.assetTag} hint={item ? undefined : `Leave empty for the next ${org.assetPrefix} number`}><Input {...text("assetTag")} className="font-mono" autoCapitalize="characters" autoCorrect="off" spellCheck={false} /></Field>}
          <Field className={half} label="Price" error={e.priceCents}><MoneyInput currency={org.currency} value={v.priceCents} onChange={(priceCents) => set({ priceCents })} /></Field>
          <Field className={half} label="Bought on" error={e.purchasedOn}><DatePicker longRange today={today} value={v.purchasedOn} onChange={(purchasedOn) => set({ purchasedOn })} /></Field>
          <Field label="Bought from" error={e.vendor}><Input {...text("vendor")} /></Field>
          <Field label="Receipt link" error={e.receiptUrl}><Input type="url" placeholder="https://" {...text("receiptUrl")} /></Field>
          <Field className={half} label="Warranty until" error={e.warrantyUntil}><DatePicker longRange today={today} value={v.warrantyUntil} onChange={(warrantyUntil) => set({ warrantyUntil })} /></Field>
          <Field className={half} label="Next service" error={e.nextServiceOn}><DatePicker longRange today={today} value={v.nextServiceOn} onChange={(nextServiceOn) => set({ nextServiceOn })} /></Field>
          <Field label="Service every" error={e.serviceIntervalMonths} hint="Sets the next date when a repair is finished"><NumberInput suffix="months" value={v.serviceIntervalMonths} onChange={(serviceIntervalMonths) => set({ serviceIntervalMonths })} /></Field>
          <Field label="Notes" error={e.notes} className="sm:col-span-2"><Textarea {...text("notes")} placeholder="What’s in the case, known quirks" /></Field>
        </>}
        {form.error && <div className="sm:col-span-2"><FormError>{form.error}</FormError></div>}
      </form>
    </DialogContent>
  )
}
