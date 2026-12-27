import type { RequestRow } from "@shared/types"
import { useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router"
import { InboxIcon, PlusIcon, QrCodeIcon } from "lucide-react"
import { useMemo } from "react"
import { type Column, DataTable, useOpen } from "@/components/data-table"
import { EmptyState } from "@/components/empty-state"
import { Facet, SearchBox, Views } from "@/components/filters"
import { Page } from "@/components/page"
import { PersonName } from "@/components/person"
import { Tip } from "@/components/tip"
import { Button } from "@/components/ui/button"
import { toWords } from "@/features/item-picker"
import { enumOptions } from "@/features/options"
import { openRequest } from "@/features/request-form"
import { timeAgo } from "@/lib/format"
import { PRIORITY, PriorityIcon, REQUEST_TYPE, RequestStatusBadge } from "@/lib/meta"
import { requestsQuery, useCatalog, useSession } from "@/lib/queries"
import { strings } from "@/lib/search"

export const Route = createFileRoute("/_app/requests/")({
  validateSearch: strings("q", "view", "type"),
  loader: ({ context }) => context.queryClient.ensureQueryData(requestsQuery),
  component: Requests,
})

const RANK = Object.keys(PRIORITY)
const closed = (r: RequestRow) => r.status === "resolved" || r.status === "declined"

function Requests() {
  const search = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  const { data } = useSuspenseQuery(requestsQuery)
  const { can } = useSession()
  const catalog = useCatalog()
  const open = useOpen<RequestRow>("/requests/$id")
  const manage = can("requests.manage")
  const set = (patch: Partial<typeof search>) => navigate({ search: (s) => ({ ...s, ...patch }), replace: true })
  const views = [
    { value: "active", label: "Open", test: (r: RequestRow) => !closed(r) },
    { value: "closed", label: "Closed", test: closed },
  ]
  const view = views.find((v) => v.value === search.view) ?? views[0]!
  const filtered = useMemo(() => {
    const words = toWords(search.q ?? "")
    const types = search.type?.split(",")
    return data.filter((r) => (!types || types.includes(r.type)) && words.every((w) => `#${r.number} ${r.title} ${r.requesterName} ${r.equipmentName ?? ""}`.toLowerCase().includes(w)))
  }, [data, search.q, search.type])
  // What's urgent comes first while it's open. Once closed, the latest matters more.
  const rows = useMemo(() => filtered.filter(view.test).sort((a, b) => (view.value === "closed" ? 0 : RANK.indexOf(b.priority) - RANK.indexOf(a.priority)) || b.createdAt - a.createdAt), [filtered, view.value])

  const about = (r: RequestRow) => {
    const type = REQUEST_TYPE[r.type]
    return <span className="flex min-w-0 items-center gap-1.5 text-muted-foreground"><type.icon className="size-3.5 shrink-0" /><span className="truncate">{r.equipmentName ?? type.label}</span>{r.viaLabel && <Tip label="Sent by scanning the label"><QrCodeIcon className="size-3.5 shrink-0" /></Tip>}</span>
  }
  const columns = useMemo<Column<RequestRow>[]>(() => [
    { id: "title", header: "Request", fixed: true, className: "w-1/2", cell: (r) => (
      <div className="flex items-center gap-3"><PriorityIcon priority={r.priority} /><div className="max-w-md min-w-0"><Link to="/requests/$id" params={{ id: r.id }} className="block truncate font-medium hover:underline">{r.title}</Link>{about(r)}</div></div>
    ) },
    { id: "number", header: "Number", sort: (r) => r.number, descFirst: true, cell: (r) => <span className="text-muted-foreground tabular-nums">#{r.number}</span>, className: "max-lg:hidden" },
    ...(manage ? [
      { id: "from", header: "From", sort: (r) => r.requesterName, cell: (r) => <PersonName name={r.requesterName} visitor={!r.requesterId} /> },
      { id: "assignee", header: "Assigned to", sort: (r) => catalog.member.get(r.assigneeId ?? "")?.name, cell: (r) => { const who = catalog.member.get(r.assigneeId ?? ""); return who && <PersonName name={who.name} /> }, hidden: true },
    ] satisfies Column<RequestRow>[] : []),
    { id: "status", header: "Status", sort: (r) => r.status, cell: (r) => <RequestStatusBadge status={r.status} /> },
    { id: "sent", header: "Sent", sort: (r) => r.createdAt, descFirst: true, align: "right", cell: (r) => <span className="text-muted-foreground">{timeAgo(r.createdAt)}</span> },
  ], [manage, catalog])

  if (!data.length) {
    return (
      <Page title="Requests"><EmptyState className="py-24" icon={<InboxIcon />} title={manage ? "No requests yet" : "You haven't asked for anything yet"} action={<Button onClick={() => openRequest()}><PlusIcon data-icon="inline-start" />{manage ? "Log a request" : "New request"}</Button>}>
        {manage ? "A fault someone tells you about, or one reported by scanning a label. It all lands here until it's sorted." : "Report a problem, ask for a service or borrow something. You can follow it from here."}
      </EmptyState></Page>
    )
  }
  return (
    <Page title="Requests" actions={<Button onClick={() => openRequest()}><PlusIcon data-icon="inline-start" />{manage ? "Log a request" : "New request"}</Button>}
      tabs={<Views value={view.value} onChange={(v) => set({ view: v === "active" ? undefined : v })} options={views.map((v) => ({ ...v, count: filtered.filter(v.test).length }))} />}>
      <DataTable id="requests" data={rows} columns={columns} noun="request" reset={JSON.stringify(search)} onOpen={open} label={(r) => r.title}
        toolbar={<>
          <SearchBox value={search.q ?? ""} onChange={(q) => set({ q: q || undefined })} placeholder="Search requests" />
          <Facet label="Type" values={search.type?.split(",") ?? []} onChange={(t) => set({ type: t.join(",") || undefined })} options={enumOptions(REQUEST_TYPE)} />
        </>}
        mobile={(r) => (
          <Link to="/requests/$id" params={{ id: r.id }} className="flex items-center gap-3"><PriorityIcon priority={r.priority} /><span className="min-w-0 flex-1"><span className="block truncate font-medium">{r.title}</span>{about(r)}</span><RequestStatusBadge status={r.status} /></Link>
        )}
        empty={<EmptyState icon={<InboxIcon />} title={search.q || search.type ? "Nothing matches" : view.value === "closed" ? "Nothing closed yet" : "All caught up"} />} />
    </Page>
  )
}
