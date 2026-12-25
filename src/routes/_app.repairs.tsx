import type { MaintenanceInfo } from "@shared/types"
import { useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute, Link } from "@tanstack/react-router"
import { Ellipsis, Inbox, Pencil, Play, Plus, Trash2, Wrench } from "lucide-react"
import { useState } from "react"
import { AssetTag } from "@/components/brand"
import { Page } from "@/components/page"
import { Button } from "@/components/ui/button"
import { confirm } from "@/components/ui/dialogs"
import { Empty } from "@/components/ui/display"
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from "@/components/ui/overlay"
import { openRepair } from "@/features/repair-form"
import { ViewTabs } from "@/features/view-tabs"
import { formatDate, money, relativeDate, timeAgo } from "@/lib/format"
import { MaintenanceStatusBadge } from "@/lib/meta"
import { maintenanceQuery, useAct, useSession } from "@/lib/queries"
import { cn } from "@/lib/utils"

export const Route = createFileRoute("/_app/repairs")({
  loader: ({ context }) => context.queryClient.ensureQueryData(maintenanceQuery),
  component: Repairs,
})

function Repairs() {
  const { data } = useSuspenseQuery(maintenanceQuery)
  const { org, today } = useSession()
  const { run } = useAct()
  const [view, setView] = useState("active")
  const views = [
    { key: "active", label: "In repair", test: (m: MaintenanceInfo) => m.status === "in_progress", always: true },
    { key: "scheduled", label: "Scheduled", test: (m: MaintenanceInfo) => m.status === "scheduled", always: true },
    { key: "done", label: "Done", test: (m: MaintenanceInfo) => m.status === "done", always: true },
  ]
  const rows = data.filter(views.find((v) => v.key === view)!.test).sort((a, b) => (view === "done" ? (b.completedAt ?? 0) - (a.completedAt ?? 0) : (a.dueOn ?? "9").localeCompare(b.dueOn ?? "9")))
  const spent = data.filter((m) => m.status === "done" && m.completedAt && m.completedAt > Date.now() - 365 * 86_400_000).reduce((n, m) => n + (m.costCents ?? 0), 0)
  const remove = async (m: MaintenanceInfo) => { if (await confirm({ title: `Delete “${m.title}”?`, body: m.status === "in_progress" ? `${m.equipmentName} goes back to available.` : "It's removed from the item's history.", action: "Delete", danger: true })) await run({ method: "DELETE", path: `/maintenance/${m.id}` }, "Deleted") }

  return (
    <Page title="Repairs" wide actions={<Button onClick={() => openRepair()}><Plus />Log a repair or service</Button>}>
      {!data.length ? <Empty className="py-24" icon={<Wrench />} title="Nothing's been repaired yet" action={<Button variant="outline" onClick={() => openRepair()}>Log a repair or service</Button>}>Keep track of what's away being fixed, who has it, what it cost and when the next service is due.</Empty> : <>
        <ViewTabs views={views.map((v) => ({ ...v, count: data.filter(v.test).length }))} value={view} onChange={setView} />
        <ul>{rows.map((m) => {
          const late = m.status !== "done" && m.dueOn !== null && m.dueOn < today
          return (
            <li key={m.id} className="flex min-h-15 items-center gap-3 border-b px-2 py-2.5">
              <div className="min-w-0 flex-1"><p className="flex items-center gap-2"><Link to="/equipment/$id" params={{ id: m.equipmentId }} className="truncate font-medium hover:underline">{m.equipmentName}</Link><AssetTag className="max-sm:hidden">{m.assetTag}</AssetTag></p><p className="truncate text-[13px] text-muted-foreground">{[m.title, m.vendor].filter(Boolean).join(", ")}</p></div>
              {m.requestId && <Button asChild variant="ghost" size="icon-sm" aria-label="Open the request"><Link to="/requests/$id" params={{ id: m.requestId }}><Inbox /></Link></Button>}
              <div className="shrink-0 text-right text-[13px]">{m.costCents !== null && <p className="tabular-nums">{money(m.costCents, org.currency)}</p>}<p className={cn("text-muted-foreground", late && "font-medium text-danger-text")}>{m.completedAt ? timeAgo(m.completedAt) : m.dueOn && (late ? `Expected ${relativeDate(m.dueOn, today)}` : `Ready ${formatDate(m.dueOn)}`)}</p></div>
              {m.status === "in_progress" ? <Button size="sm" variant="outline" onClick={() => openRepair({ job: m, finish: true })}>Finish</Button> : m.status === "scheduled" ? <Button size="sm" variant="outline" onClick={() => run({ method: "PATCH", path: `/maintenance/${m.id}`, body: { status: "in_progress" } }, `${m.equipmentName} is in repair`)}><Play />Start</Button> : <MaintenanceStatusBadge status={m.status} />}
              <Menu><MenuTrigger asChild><Button variant="ghost" size="icon-sm" aria-label="More"><Ellipsis /></Button></MenuTrigger><MenuContent><MenuItem onSelect={() => openRepair({ job: m })}><Pencil />Edit</MenuItem><MenuSeparator /><MenuItem danger onSelect={() => remove(m)}><Trash2 />Delete</MenuItem></MenuContent></Menu>
            </li>
          )
        })}</ul>
        {!rows.length && <Empty icon={<Wrench />} title={view === "active" ? "Nothing's in repair" : view === "scheduled" ? "Nothing's scheduled" : "Nothing finished yet"} />}
        {spent > 0 && view === "done" && <p className="mt-4 px-2 text-[13px] text-muted-foreground">{money(spent, org.currency)} spent on repairs in the past year.</p>}
      </>}
    </Page>
  )
}
