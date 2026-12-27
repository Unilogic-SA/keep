import type { MaintenanceInfo } from "@shared/types"
import { useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router"
import { cn } from "cn"
import { CheckIcon, InboxIcon, PencilIcon, PlayIcon, PlusIcon, Trash2Icon, WrenchIcon } from "lucide-react"
import { useMemo, useState } from "react"
import { type Column, DataTable } from "@/components/data-table"
import { confirm } from "@/components/dialogs"
import { EmptyState } from "@/components/empty-state"
import { Views } from "@/components/filters"
import { Page } from "@/components/page"
import { Button } from "@/components/ui/button"
import { openRepair } from "@/features/repair-form"
import { formatDate, money, relativeDate, timeAgo } from "@/lib/format"
import { MaintenanceStatusBadge } from "@/lib/meta"
import { maintenanceQuery, useAct, useSession } from "@/lib/queries"

export const Route = createFileRoute("/_app/repairs")({
  loader: ({ context }) => context.queryClient.ensureQueryData(maintenanceQuery),
  component: Repairs,
})

const VIEWS = [
  { value: "in_progress", label: "In repair", none: "Nothing's in repair" }, { value: "scheduled", label: "Scheduled", none: "Nothing's scheduled" }, { value: "done", label: "Done", none: "Nothing finished yet" },
]

function Repairs() {
  const { data } = useSuspenseQuery(maintenanceQuery)
  const { org, today } = useSession()
  const { run } = useAct()
  const navigate = useNavigate()
  const [view, setView] = useState("in_progress")
  const rows = useMemo(() => data.filter((m) => m.status === view), [data, view])
  const spent = data.filter((m) => m.status === "done" && m.completedAt && m.completedAt > Date.now() - 365 * 86_400_000).reduce((n, m) => n + (m.costCents ?? 0), 0)
  const remove = async (m: MaintenanceInfo) => { if (await confirm({ title: `Delete “${m.title}”?`, body: m.status === "in_progress" ? `${m.equipmentName} goes back to available.` : "It's removed from the asset's history.", action: "Delete", danger: true })) await run({ method: "DELETE", path: `/maintenance/${m.id}` }, "Deleted") }
  const when = (m: MaintenanceInfo) => {
    if (m.completedAt) return timeAgo(m.completedAt)
    if (!m.dueOn) return null
    const late = m.dueOn < today
    return <span className={cn(late && "font-medium text-destructive")}>{late ? `Expected ${relativeDate(m.dueOn, today)}` : formatDate(m.dueOn)}</span>
  }
  const columns = useMemo<Column<MaintenanceInfo>[]>(() => [
    { id: "asset", header: "Asset", fixed: true, sort: (m) => m.equipmentName, cell: (m) => <div className="min-w-0"><Link to="/assets/$id" params={{ id: m.equipmentId }} className="block truncate font-medium hover:underline">{m.equipmentName}</Link><span className="block truncate text-muted-foreground">{m.title}</span></div> },
    { id: "vendor", header: "With", sort: (m) => m.vendor, cell: (m) => m.vendor },
    { id: "when", header: view === "done" ? "Finished" : view === "scheduled" ? "Planned for" : "Ready by", descFirst: view === "done", sort: (m) => m.completedAt ?? m.dueOn, cell: when },
    { id: "cost", header: "Cost", align: "right", descFirst: true, sort: (m) => m.costCents, cell: (m) => m.costCents !== null && money(m.costCents, org.currency) },
    { id: "next", header: "Next step", label: "Next step", align: "right", cell: (m) => (m.status === "in_progress" ? <Button size="sm" variant="outline" onClick={() => openRepair({ job: m, finish: true })}><CheckIcon data-icon="inline-start" />Finish</Button>
      : m.status === "scheduled" ? <Button size="sm" variant="outline" onClick={() => run({ method: "PATCH", path: `/maintenance/${m.id}`, body: { status: "in_progress" } }, `${m.equipmentName} is in repair`)}><PlayIcon data-icon="inline-start" />Start</Button> : <MaintenanceStatusBadge status={m.status} />) },
  ], [view, org.currency, today, run])

  if (!data.length) return <Page title="Repairs"><EmptyState className="py-24" icon={<WrenchIcon />} title="Nothing's been repaired yet" action={<Button onClick={() => openRepair()}><PlusIcon data-icon="inline-start" />Log a repair or service</Button>}>Keep track of what's away being fixed, who has it, what it cost and when the next service is due.</EmptyState></Page>
  return (
    <Page title="Repairs" tabs={<Views value={view} onChange={setView} options={VIEWS.map((v) => ({ ...v, count: data.filter((m) => m.status === v.value).length }))} />} actions={<Button onClick={() => openRepair()}><PlusIcon data-icon="inline-start" />Log a repair<span className="max-sm:sr-only"> or service</span></Button>}>
      <DataTable key={view} id="repairs" data={rows} columns={columns} noun="repair" sort={{ id: "when", desc: view === "done" }} reset={view} label={(m) => m.title} onOpen={(m) => openRepair({ job: m })}
        actions={(m) => [
          m.status === "in_progress" && { label: "Finish", icon: <CheckIcon />, onSelect: () => openRepair({ job: m, finish: true }) },
          { label: "Edit", icon: <PencilIcon />, onSelect: () => openRepair({ job: m }) },
          m.requestId !== null && { label: "Open the request", icon: <InboxIcon />, onSelect: () => navigate({ to: "/requests/$id", params: { id: m.requestId! } }) },
          { label: "Delete", icon: <Trash2Icon />, danger: true, onSelect: () => void remove(m) },
        ]}
        mobile={(m) => <button type="button" onClick={() => openRepair({ job: m })} className="flex w-full items-center gap-3 text-left"><span className="min-w-0 flex-1"><span className="block truncate font-medium">{m.equipmentName}</span><span className="block truncate text-muted-foreground">{[m.title, m.vendor].filter(Boolean).join(", ")}</span></span><span className="shrink-0 text-right text-muted-foreground">{when(m)}</span></button>}
        empty={<EmptyState icon={<WrenchIcon />} title={VIEWS.find((v) => v.value === view)!.none} />} />
      {spent > 0 && view === "done" && <p className="text-muted-foreground">{money(spent, org.currency)} spent on repairs in the past year.</p>}
    </Page>
  )
}
