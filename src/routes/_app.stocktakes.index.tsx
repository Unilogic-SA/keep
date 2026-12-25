import { auditSchema } from "@shared/schemas"
import type { AuditRow } from "@shared/types"
import { useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router"
import { CircleCheckIcon, ClipboardCheckIcon, PlusIcon, ScanLineIcon } from "lucide-react"
import { BusyButton } from "@/components/busy-button"
import { type Column, DataTable, useOpen } from "@/components/data-table"
import { DialogContent, openDialog } from "@/components/dialogs"
import { EmptyState } from "@/components/empty-state"
import { Field, FieldGroup, FormError, Input } from "@/components/form"
import { Page } from "@/components/page"
import { Picker } from "@/components/picker"
import { Button } from "@/components/ui/button"
import { Progress } from "@/components/ui/progress"
import { categoryOptions, locationOptions } from "@/features/options"
import { useForm } from "@/lib/form"
import { formatMonth, timeAgo } from "@/lib/format"
import { StatusBadge } from "@/lib/meta"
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
    <DialogContent title="Start a stocktake" description="Choose what you're going to count." footer={<><Button variant="outline" onClick={close}>Cancel</Button><BusyButton type="submit" form="audit-form" busy={form.busy} disabled={!n}>Count {plural(n, "asset")}</BusyButton></>}>
      <form id="audit-form" onSubmit={form.submit} noValidate>
        <FieldGroup>
          <Field label="Name" error={form.errors.name}><Input {...form.text("name")} /></Field>
          <Field label="Category"><Picker clearable value={v.categoryId} onChange={(categoryId) => set({ categoryId })} placeholder="All categories" options={categoryOptions(equipmentCategories)} /></Field>
          {locations.length > 0 && <Field label="Location"><Picker clearable value={v.locationId} onChange={(locationId) => set({ locationId })} placeholder="Everywhere" options={locationOptions(locations)} /></Field>}
          <FormError>{form.error}</FormError>
        </FieldGroup>
      </form>
    </DialogContent>
  )
}

const COUNTING = { label: "Counting", icon: ScanLineIcon, tone: "info" } as const, FINISHED = { label: "Finished", icon: CircleCheckIcon, tone: "good" } as const
const columns: Column<AuditRow>[] = [
  { id: "name", header: "Stocktake", fixed: true, sort: (a) => a.name, cell: (a) => <div className="min-w-0"><Link to="/stocktakes/$id" params={{ id: a.id }} className="block truncate font-medium hover:underline">{a.name}</Link><span className="block truncate text-muted-foreground">{a.scope}</span></div> },
  { id: "found", header: "Found", className: "w-1/4", sort: (a) => (a.expected ? a.found / a.expected : 0), cell: (a) => <div className="flex max-w-56 items-center gap-3"><Progress aria-label={`${a.name}, found`} value={a.expected ? (a.found / a.expected) * 100 : 0} /><span className="whitespace-nowrap tabular-nums">{a.found} of {a.expected}</span></div> },
  { id: "started", header: "Started", descFirst: true, sort: (a) => a.createdAt, cell: (a) => <span className="text-muted-foreground">{timeAgo(a.createdAt)}{a.startedBy && ` by ${a.startedBy}`}</span> },
  { id: "status", header: "Status", sort: (a) => a.completedAt ?? 0, cell: (a) => <StatusBadge meta={a.completedAt ? FINISHED : COUNTING} /> },
]

function Stocktakes() {
  const { data } = useSuspenseQuery(auditsQuery)
  const open = useOpen<AuditRow>("/stocktakes/$id")
  const button = <Button onClick={() => openDialog((close) => <StartForm close={close} />)}><PlusIcon data-icon="inline-start" />Start a stocktake</Button>
  if (!data.length) return <Page title="Stocktakes"><EmptyState className="py-24" icon={<ClipboardCheckIcon />} title="Check that everything's where it should be" action={button}>Walk around with your phone and scan each label. You'll see what's found, what's missing and what turned up where it shouldn't.</EmptyState></Page>
  return (
    <Page title="Stocktakes" actions={button}>
      <DataTable id="stocktakes" data={data} columns={columns} noun="stocktake" sort={{ id: "started", desc: true }} onOpen={open} label={(a) => a.name}
        mobile={(a) => <Link to="/stocktakes/$id" params={{ id: a.id }} className="flex items-center gap-3"><span className="min-w-0 flex-1"><span className="block truncate font-medium">{a.name}</span><span className="block truncate text-muted-foreground">{a.found} of {a.expected} found, {timeAgo(a.createdAt)}</span></span><StatusBadge meta={a.completedAt ? FINISHED : COUNTING} /></Link>} />
    </Page>
  )
}
