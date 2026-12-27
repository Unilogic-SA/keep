import { kitSchema } from "@shared/schemas"
import type { Kit } from "@shared/types"
import { useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router"
import { BoxesIcon, CalendarPlusIcon, HandHelpingIcon, PencilIcon, PlusIcon, QrCodeIcon, Trash2Icon, Undo2Icon } from "lucide-react"
import { BusyButton } from "@/components/busy-button"
import { RowMenu } from "@/components/data-table"
import { confirm, DialogContent, openDialog } from "@/components/dialogs"
import { EmptyState } from "@/components/empty-state"
import { Field, FieldGroup, FormError, Input, Textarea } from "@/components/form"
import { Page } from "@/components/page"
import { Quiet } from "@/components/section"
import { Thumb } from "@/components/thumb"
import { Button } from "@/components/ui/button"
import { Card, CardAction, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { openBooking } from "@/features/booking-form"
import { openAssign, openReturn } from "@/features/custody"
import { ItemPicker } from "@/features/item-picker"
import { useForm } from "@/lib/form"
import { hasKeys } from "@/lib/keyboard"
import { AssetStatusBadge } from "@/lib/meta"
import { act, equipmentQuery, useAct, useCatalog, useSession } from "@/lib/queries"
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
    <DialogContent size="lg" title={kit ? `Edit ${kit.name}` : "New kit"} footer={<><Button variant="outline" onClick={close}>Cancel</Button><BusyButton type="submit" form="kit-form" busy={form.busy}>{kit ? "Save changes" : "Create kit"}</BusyButton></>}>
      <form id="kit-form" onSubmit={form.submit} noValidate>
        <FieldGroup>
          <Field label="Name" error={form.errors.name}><Input autoFocus={hasKeys} placeholder="Interview kit" {...form.text("name")} /></Field>
          <div className="flex flex-col gap-2"><p className="font-medium">What's in it?</p><ItemPicker value={form.values.equipmentIds} onChange={(equipmentIds) => form.set({ equipmentIds })} only={(e) => e.status !== "retired" && (!e.kitId || e.kitId === kit?.id)} /></div>
          <Field label="Notes" optional><Textarea rows={2} placeholder="Pack list, where the case lives" {...form.text("notes")} /></Field>
          <FormError>{form.error}</FormError>
        </FieldGroup>
      </form>
    </DialogContent>
  )
}

function Kits() {
  const { data: equipment } = useSuspenseQuery(equipmentQuery)
  const { today } = useSession()
  const { kits, category } = useCatalog()
  const { run } = useAct()
  const navigate = useNavigate()
  const edit = (kit?: Kit, items: string[] = []) => openDialog((close) => <KitForm kit={kit} items={items} close={close} />)
  const remove = async (k: Kit) => { if (await confirm({ title: `Delete ${k.name}?`, body: "Only the grouping goes. The assets stay.", action: "Delete kit", danger: true })) await run({ method: "DELETE", path: `/kits/${k.id}` }, "Kit deleted") }
  if (!kits.length) {
    return <Page title="Kits"><EmptyState className="py-24" icon={<BoxesIcon />} title="Group what travels together" action={<Button onClick={() => edit()}><PlusIcon data-icon="inline-start" />New kit</Button>}>Put a camera, its lenses and batteries in one kit, then lend or book the whole lot at once.</EmptyState></Page>
  }
  return (
    <Page title="Kits" actions={<Button onClick={() => edit()}><PlusIcon data-icon="inline-start" />New kit</Button>}>
      <div className="grid gap-4 @2xl/page:grid-cols-2 @6xl/page:grid-cols-3">
        {kits.map((k) => {
          const items = equipment.filter((e) => e.kitId === k.id)
          const here = items.filter((e) => e.status === "available"), out = items.filter((e) => e.status === "out")
          return (
            <Card key={k.id}>
              <CardHeader>
                <CardTitle role="heading" aria-level={2}>{k.name}</CardTitle>
                <CardDescription>{plural(items.length, "asset")}{items.length > 0 && (here.length === items.length ? ", all here" : `, ${here.length} here`)}{k.notes && <span className="mt-1 block whitespace-pre-wrap">{k.notes}</span>}</CardDescription>
                <CardAction>
                  <RowMenu label={`More for ${k.name}`} actions={[
                    { label: "Edit", icon: <PencilIcon />, onSelect: () => edit(k, items.map((e) => e.id)) },
                    items.length > 0 && { label: "Print labels", icon: <QrCodeIcon />, onSelect: () => navigate({ to: "/labels", search: { ids: items.map((e) => e.id).join(",") } }) },
                    out.length > 0 && { label: `Mark ${plural(out.length, "asset")} as returned`, icon: <Undo2Icon />, onSelect: () => openReturn(out) },
                    { label: "Delete", icon: <Trash2Icon />, danger: true, onSelect: () => void remove(k) },
                  ]} />
                </CardAction>
              </CardHeader>
              {items.length ? (
                <ul className="flex flex-1 flex-col gap-2.5 px-(--card-spacing) max-md:gap-0 max-md:*:min-h-11">{items.map((e) => <li key={e.id} className="relative flex items-center gap-2.5"><Thumb fileId={e.photoFileId} icon={category.get(e.categoryId ?? "")?.icon} className="size-7" /><Link to="/assets/$id" params={{ id: e.id }} className="min-w-0 flex-1 truncate hover:underline max-md:after:absolute max-md:after:inset-0">{e.name}</Link>{e.status !== "available" && <AssetStatusBadge status={e.status} condition={e.condition} dueOn={e.dueOn} today={today} />}</li>)}</ul>
              ) : <Quiet>Nothing in it yet.</Quiet>}
              {items.length > 0 && <CardFooter className="gap-2">
                {here.length > 0 && <Button size="sm" onClick={() => openAssign(here)}><HandHelpingIcon data-icon="inline-start" />Lend{here.length < items.length ? ` ${here.length} of ${items.length}` : ""}</Button>}
                <Button size="sm" variant="outline" onClick={() => openBooking({ equipmentIds: items.map((e) => e.id) })}><CalendarPlusIcon data-icon="inline-start" />Book</Button>
              </CardFooter>}
            </Card>
          )
        })}
      </div>
    </Page>
  )
}
