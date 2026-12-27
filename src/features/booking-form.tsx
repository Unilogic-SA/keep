import type { BookingInfo } from "@shared/types"
import { bookingSchema } from "@shared/schemas"
import { useQuery } from "@tanstack/react-query"
import { useMemo } from "react"
import { BusyButton } from "@/components/busy-button"
import { DatePicker } from "@/components/date-picker"
import { DialogContent, openDialog } from "@/components/dialogs"
import { Field, FormError, Input, Textarea, formGrid, half } from "@/components/form"
import { Picker } from "@/components/picker"
import { Button } from "@/components/ui/button"
import { useForm } from "@/lib/form"
import { hasKeys } from "@/lib/keyboard"
import { act, conflictsQuery, useCatalog, useEquipment, useSession } from "@/lib/queries"
import { plural } from "@/lib/utils"
import { ItemPicker } from "./item-picker"
import { createPerson, memberOptions } from "./options"

const inCirculation = (e: { status: string }) => e.status !== "retired" && e.status !== "lost"

function BookingDialog({ booking, close, equipmentIds = [], startsOn }: { booking?: BookingInfo; close: () => void; equipmentIds?: string[]; startsOn?: string }) {
  const { member, today, can } = useSession()
  const { activeMembers } = useCatalog()
  const { data: equipment = [] } = useEquipment()
  const manage = can("bookings.manage")
  const start = booking?.startsOn ?? startsOn ?? today
  const form = useForm(bookingSchema, {
    title: booking?.title ?? "", memberId: booking?.memberId ?? member.id, startsOn: start, endsOn: booking?.endsOn ?? start, notes: booking?.notes ?? "",
    equipmentIds: booking?.equipmentIds ?? equipmentIds,
  }, async (data) => {
    await act(booking ? { method: "PUT", path: `/bookings/${booking.id}`, body: data } : { method: "POST", path: "/bookings", body: data }, booking ? "Booking updated" : `Booked ${plural(data.equipmentIds.length, "asset")}`)
    close()
  })
  const { values: v, errors: e, set, text } = form
  // Every item is checked for these dates, so what's taken is greyed out before anyone picks it.
  const ids = useMemo(() => equipment.filter(inCirculation).map((x) => x.id).slice(0, 500), [equipment])
  const { data: conflicts = [] } = useQuery({ ...conflictsQuery(ids, v.startsOn, v.endsOn, { ignore: booking?.id }), placeholderData: (old) => old })
  const blocked = useMemo(() => new Map(conflicts.map((c) => [c.equipmentId, c.reason])), [conflicts])
  const clashing = v.equipmentIds.filter((id) => blocked.has(id)).length
  return (
    <DialogContent size="lg" title={booking ? "Edit booking" : "New booking"} description={booking ? undefined : "For a shoot, an event or a few days. Anything longer is better assigned to someone."} onInteractOutside={(ev) => form.dirty && ev.preventDefault()}
      footer={<><Button variant="outline" onClick={close}>Cancel</Button><BusyButton type="submit" form="booking-form" busy={form.busy} disabled={clashing > 0}>{booking ? "Save changes" : v.equipmentIds.length ? `Book ${plural(v.equipmentIds.length, "asset")}` : "Book"}</BusyButton></>}>
      <form id="booking-form" onSubmit={form.submit} noValidate className={`${formGrid} gap-4`}>
        <Field label="What's it for?" error={e.title} className="sm:col-span-2"><Input autoFocus={hasKeys} placeholder="Product shoot" {...text("title")} /></Field>
        <Field className={half} label="From" error={e.startsOn}><DatePicker clearable={false} min={today} today={today} value={v.startsOn} onChange={(d) => d && set({ startsOn: d, ...(v.endsOn < d ? { endsOn: d } : {}) })} /></Field>
        <Field className={half} label="Until" error={e.endsOn}><DatePicker clearable={false} min={v.startsOn} today={today} value={v.endsOn} onChange={(d) => d && set({ endsOn: d })} /></Field>
        {manage && <Field label="Who for?" error={e.memberId} className="sm:col-span-2"><Picker value={v.memberId} onChange={(id) => id && set({ memberId: id })} options={memberOptions(activeMembers)} onCreate={can("people.manage") ? createPerson : undefined} /></Field>}
        <div className="grid gap-1.5 sm:col-span-2">
          <p className="text-sm font-medium">What do you need?</p>
          <ItemPicker value={v.equipmentIds} onChange={(x) => set({ equipmentIds: x })} only={inCirculation} blocked={blocked}
            error={e.equipmentIds ?? (clashing ? `${plural(clashing, "asset")} can't be booked for these dates. Remove ${clashing === 1 ? "it" : "them"} or change the dates.` : undefined)} />
        </div>
        <Field label="Notes" optional className="sm:col-span-2"><Textarea rows={2} {...text("notes")} /></Field>
        {form.error && <div className="sm:col-span-2"><FormError>{form.error}</FormError></div>}
      </form>
    </DialogContent>
  )
}
export const openBooking = (options: { booking?: BookingInfo; equipmentIds?: string[]; startsOn?: string } = {}) => openDialog((close) => <BookingDialog close={close} {...options} />)
