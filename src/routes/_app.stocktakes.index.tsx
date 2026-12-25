import { auditSchema } from "@shared/schemas"
import { useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router"
import { ClipboardCheck, Plus } from "lucide-react"
import { Page } from "@/components/page"
import { Button } from "@/components/ui/button"
import { openDialog } from "@/components/ui/dialogs"
import { Badge, Empty } from "@/components/ui/display"
import { Field, FormError, Input } from "@/components/ui/field"
import { DialogContent } from "@/components/ui/overlay"
import { Picker } from "@/components/ui/picker"
import { categoryOptions, locationOptions } from "@/features/options"
import { useForm } from "@/lib/form"
import { formatMonth, timeAgo } from "@/lib/format"
import { act, auditsQuery, useCatalog, useEquipment, useSession } from "@/lib/queries"
import { plural } from "@/lib/utils"

export const Route = createFileRoute("/_app/stocktakes/")({
  loader: ({ context }) => context.queryClient.ensureQueryData(auditsQuery),
  component: Stocktakes,
})

function StartForm({ close }: { close: () => void }) {
  const { today } = useSession()
  const { equipmentCategories, locations } = useCatalog()
  const { data: equipment = [] } = useEquipment()
  const navigate = useNavigate()
  const form = useForm(auditSchema, { name: `${formatMonth(today.slice(0, 7), "long")} stocktake`, categoryId: null as string | null, locationId: null as string | null }, async (data) => {
    const { id } = await act<{ id: string }>({ method: "POST", path: "/audits", body: data })
    close()
    void navigate({ to: "/stocktakes/$id", params: { id } })
  })
  const { values: v, set } = form
  const n = equipment.filter((e) => e.status !== "lost" && e.status !== "retired" && (!v.categoryId || e.categoryId === v.categoryId) && (!v.locationId || e.locationId === v.locationId)).length
  return (
    <DialogContent title="Start a stocktake" footer={<><Button variant="outline" onClick={close}>Cancel</Button><Button type="submit" form="audit-form" busy={form.busy} disabled={!n}>Count {plural(n, "item")}</Button></>}>
      <form id="audit-form" onSubmit={form.submit} noValidate className="grid gap-4">
        <Field label="Name" error={form.errors.name}><Input {...form.text("name")} /></Field>
        <Field label="Category"><Picker clearable value={v.categoryId} onChange={(categoryId) => set({ categoryId })} placeholder="All categories" options={categoryOptions(equipmentCategories)} /></Field>
        {locations.length > 0 && <Field label="Location"><Picker clearable value={v.locationId} onChange={(locationId) => set({ locationId })} placeholder="Everywhere" options={locationOptions(locations)} /></Field>}
        <FormError>{form.error}</FormError>
      </form>
    </DialogContent>
  )
}

function Stocktakes() {
  const { data } = useSuspenseQuery(auditsQuery)
  const start = () => openDialog((close) => <StartForm close={close} />)
  return (
    <Page title="Stocktakes" actions={data.length > 0 && <Button onClick={start}><Plus />Start a stocktake</Button>}>
      {!data.length ? <Empty className="py-24" icon={<ClipboardCheck />} title="Check that everything's where it should be" action={<Button onClick={start}>Start a stocktake</Button>}>Walk around with your phone and scan each label. Keep shows what's found, what's missing and what turned up where it shouldn't.</Empty> : (
        <ul className="border-t">{data.map((a) => {
          const share = a.expected ? a.found / a.expected : 0
          return <li key={a.id} className="border-b"><Link to="/stocktakes/$id" params={{ id: a.id }} className="flex min-h-16 items-center gap-4 px-2 py-3 hover:bg-muted/60">
            <span className="min-w-0 flex-1"><span className="block truncate font-medium">{a.name}</span><span className="block truncate text-[13px] text-muted-foreground">{a.scope}, started {timeAgo(a.createdAt)}{a.startedBy && ` by ${a.startedBy}`}</span></span>
            <span className="w-28 shrink-0 text-right text-[13px] tabular-nums sm:w-44">{a.found} of {a.expected}<span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-foreground/8"><span className="block h-full rounded-full bg-chart" style={{ width: `${share * 100}%` }} /></span></span>
            <span className="flex w-24 justify-end max-sm:hidden">{a.completedAt ? <Badge tone="good">Finished</Badge> : <Badge tone="info">Counting</Badge>}</span>
          </Link></li>
        })}</ul>
      )}
    </Page>
  )
}
