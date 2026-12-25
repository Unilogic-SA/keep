import { kitSchema } from "@shared/schemas"
import type { Kit } from "@shared/types"
import { useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute, Link } from "@tanstack/react-router"
import { Boxes, CalendarPlus, Ellipsis, Pencil, Plus, QrCode, Trash2 } from "lucide-react"
import { Thumb } from "@/components/item-thumb"
import { Page } from "@/components/page"
import { Button } from "@/components/ui/button"
import { confirm, openDialog } from "@/components/ui/dialogs"
import { Empty, Panel } from "@/components/ui/display"
import { Field, FormError, Input, Textarea } from "@/components/ui/field"
import { DialogContent, Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from "@/components/ui/overlay"
import { openBooking } from "@/features/booking-form"
import { openCheckout, openReturn } from "@/features/custody"
import { ItemPicker } from "@/features/item-picker"
import { useForm } from "@/lib/form"
import { EquipmentStatusBadge } from "@/lib/meta"
import { act, equipmentQuery, useAct, useCatalog } from "@/lib/queries"
import { plural } from "@/lib/utils"

export const Route = createFileRoute("/_app/kits")({
  loader: ({ context }) => context.queryClient.ensureQueryData(equipmentQuery),
  component: Kits,
})

function KitForm({ kit, items, close }: { kit?: Kit; items: string[]; close: () => void }) {
  const form = useForm(kitSchema, { name: kit?.name ?? "", notes: kit?.notes ?? "", equipmentIds: items }, async (data) => {
    await act(kit ? { method: "PUT", path: `/kits/${kit.id}`, body: data } : { method: "POST", path: "/kits", body: data }, kit ? "Kit saved" : `${data.name} is ready`)
    close()
  })
  return (
    <DialogContent size="lg" title={kit ? `Edit ${kit.name}` : "New kit"} footer={<><Button variant="outline" onClick={close}>Cancel</Button><Button type="submit" form="kit-form" busy={form.busy}>{kit ? "Save changes" : "Create kit"}</Button></>}>
      <form id="kit-form" onSubmit={form.submit} noValidate className="grid gap-4">
        <Field label="Name" error={form.errors.name}><Input autoFocus placeholder="Interview kit" {...form.text("name")} /></Field>
        <div className="grid gap-1.5"><p className="text-[13px] font-medium">What's in it?</p><ItemPicker value={form.values.equipmentIds} onChange={(equipmentIds) => form.set({ equipmentIds })} only={(e) => e.status !== "retired" && (!e.kitId || e.kitId === kit?.id)} /></div>
        <Field label="Notes" optional><Textarea rows={2} placeholder="Pack list, where the case lives" {...form.text("notes")} /></Field>
        <FormError>{form.error}</FormError>
      </form>
    </DialogContent>
  )
}

function Kits() {
  const { data: equipment } = useSuspenseQuery(equipmentQuery)
  const { kits, category } = useCatalog()
  const { run } = useAct()
  const edit = (kit?: Kit, items: string[] = []) => openDialog((close) => <KitForm kit={kit} items={items} close={close} />)
  return (
    <Page title="Kits" actions={kits.length > 0 && <Button onClick={() => edit()}><Plus />New kit</Button>}>
      {!kits.length ? <Empty className="py-24" icon={<Boxes />} title="Group what travels together" action={<Button onClick={() => edit()}><Plus />New kit</Button>}>Put a camera, its lenses and batteries in one kit, then check out or book the whole lot at once.</Empty> : (
        <div className="grid gap-4 md:grid-cols-2">
          {kits.map((k) => {
            const items = equipment.filter((e) => e.kitId === k.id)
            const here = items.filter((e) => e.status === "available"), out = items.filter((e) => e.status === "out")
            return (
              <Panel key={k.id} className="flex flex-col">
                <header className="flex items-start gap-2 p-4 pb-3"><div className="min-w-0 flex-1"><h2 className="font-semibold">{k.name}</h2><p className="text-[13px] text-muted-foreground">{plural(items.length, "item")}{items.length > 0 && (here.length === items.length ? ", all here" : `, ${here.length} here`)}</p>{k.notes && <p className="mt-1.5 whitespace-pre-wrap text-[13px]">{k.notes}</p>}</div>
                  <Menu><MenuTrigger asChild><Button variant="ghost" size="icon-sm" aria-label={`More for ${k.name}`}><Ellipsis /></Button></MenuTrigger><MenuContent>
                    <MenuItem onSelect={() => edit(k, items.map((e) => e.id))}><Pencil />Edit</MenuItem>{items.length > 0 && <MenuItem asChild><Link to="/labels" search={{ ids: items.map((e) => e.id).join(",") }}><QrCode />Print labels</Link></MenuItem>}
                    <MenuSeparator /><MenuItem danger onSelect={async () => { if (await confirm({ title: `Delete ${k.name}?`, body: "Only the grouping goes. The equipment stays.", action: "Delete kit", danger: true })) await run({ method: "DELETE", path: `/kits/${k.id}` }, "Kit deleted") }}><Trash2 />Delete</MenuItem>
                  </MenuContent></Menu>
                </header>
                <ul className="flex-1 border-t">{items.map((e) => <li key={e.id} className="flex items-center gap-2.5 px-4 py-1.5 first:pt-3 last:pb-3"><Thumb fileId={e.photoFileId} icon={category.get(e.categoryId ?? "")?.icon} className="size-7" /><Link to="/equipment/$id" params={{ id: e.id }} className="min-w-0 flex-1 truncate text-[13px] hover:underline">{e.name}</Link>{e.status !== "available" && <EquipmentStatusBadge status={e.status} condition={e.condition} />}</li>)}{!items.length && <li className="px-4 py-5 text-[13px] text-muted-foreground">Nothing in it yet.</li>}</ul>
                {items.length > 0 && <footer className="flex gap-2 border-t p-3">
                  {here.length > 0 && <Button size="sm" onClick={() => openCheckout(here)}>Check out{here.length < items.length ? ` ${here.length} of ${items.length}` : ""}</Button>}
                  {out.length > 0 && <Button size="sm" variant="outline" onClick={() => openReturn(out)}>Return {plural(out.length, "item")}</Button>}
                  <Button size="sm" variant="outline" onClick={() => openBooking({ equipmentIds: items.map((e) => e.id) })}><CalendarPlus />Book</Button>
                </footer>}
              </Panel>
            )
          })}
        </div>
      )}
    </Page>
  )
}
