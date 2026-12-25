import type { RequestRow } from "@shared/types"
import { useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router"
import { Inbox, Plus, QrCode, Search, UserRound } from "lucide-react"
import { useMemo } from "react"
import { Page } from "@/components/page"
import { Button } from "@/components/ui/button"
import { Avatar, Empty } from "@/components/ui/display"
import { Input } from "@/components/ui/field"
import { Tooltip } from "@/components/ui/overlay"
import { enumOptions, memberOptions } from "@/features/options"
import { openRequest } from "@/features/request-form"
import { Filter } from "@/features/filter"
import { ViewTabs } from "@/features/view-tabs"
import { toWords } from "@/features/item-picker"
import { timeAgo } from "@/lib/format"
import { PRIORITY, PriorityIcon, REQUEST_TYPE, RequestStatusBadge } from "@/lib/meta"
import { requestsQuery, useCatalog, useSession } from "@/lib/queries"
import { strings } from "@/lib/search"

export const Route = createFileRoute("/_app/requests/")({
  validateSearch: strings("q", "view", "type", "assignee"),
  loader: ({ context }) => context.queryClient.ensureQueryData(requestsQuery),
  component: Requests,
})

const RANK = Object.keys(PRIORITY)

function Requests() {
  const search = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  const { data } = useSuspenseQuery(requestsQuery)
  const { member, can } = useSession()
  const catalog = useCatalog()
  const manage = can("requests.manage")
  const set = (patch: Partial<typeof search>) => navigate({ search: (s) => ({ ...s, ...patch }), replace: true })
  const closed = (r: RequestRow) => r.status === "resolved" || r.status === "declined"
  const views = [
    { key: "active", label: "Active", test: (r: RequestRow) => !closed(r), always: true },
    ...(manage ? [{ key: "mine", label: "Assigned to me", test: (r: RequestRow) => r.assigneeId === member.id && !closed(r) }, { key: "unassigned", label: "Unassigned", test: (r: RequestRow) => !r.assigneeId && !closed(r) }] : []),
    { key: "closed", label: "Closed", test: closed, always: true },
  ]
  const view = views.find((v) => v.key === search.view) ?? views[0]!
  const filtered = useMemo(() => {
    const words = toWords(search.q ?? "")
    const types = search.type?.split(","), people = search.assignee?.split(",")
    return data.filter((r) => (!types || types.includes(r.type)) && (!people || people.includes(r.assigneeId ?? "")) && words.every((w) => `#${r.number} ${r.title} ${r.requesterName} ${r.equipmentName ?? ""}`.toLowerCase().includes(w)))
  }, [data, search])
  const rows = filtered.filter(view.test)
  // What's urgent comes first while it's open. Once closed, the latest matters more.
  if (view.key !== "closed") rows.sort((a, b) => RANK.indexOf(b.priority) - RANK.indexOf(a.priority) || b.createdAt - a.createdAt)

  return (
    <Page title="Requests" wide actions={<Button onClick={() => openRequest()}><Plus />New request</Button>}>
      {!data.length ? <Empty className="py-24" icon={<Inbox />} title={manage ? "No requests yet" : "You haven't asked for anything yet"} action={<Button variant="outline" onClick={() => openRequest()}>New request</Button>}>{manage ? "When somebody reports a problem or asks to borrow something, here or by scanning a label, it arrives here." : "Report a problem, ask for a service or borrow something. You'll see the replies here."}</Empty> : <>
        <ViewTabs views={views.map((v) => ({ ...v, count: filtered.filter(v.test).length }))} value={view.key} onChange={(key) => set({ view: key === "active" ? undefined : key })} />
        <div className="mb-2 flex flex-wrap gap-2">
          <div className="relative min-w-52 flex-1 sm:max-w-xs"><Search className="pointer-events-none absolute left-3 top-2.5 size-4 text-muted-foreground" /><Input type="search" aria-label="Search requests" placeholder="Search requests" className="pl-9" value={search.q ?? ""} onChange={(e) => set({ q: e.target.value || undefined })} /></div>
          <Filter icon={<Inbox />} label="Type" value={search.type} onChange={(type) => set({ type })} options={enumOptions(REQUEST_TYPE)} />
          {manage && <Filter icon={<UserRound />} label="Assignee" value={search.assignee} onChange={(assignee) => set({ assignee })} options={memberOptions(catalog.members.filter((m) => data.some((r) => r.assigneeId === m.id)))} />}
        </div>
        <ul className="border-t">
          {rows.map((r) => {
            const type = REQUEST_TYPE[r.type]
            const assignee = catalog.member.get(r.assigneeId ?? "")
            return (
              <li key={r.id} className="border-b">
                <Link to="/requests/$id" params={{ id: r.id }} className="flex min-h-15 items-center gap-3 px-2 py-2.5 hover:bg-muted/60">
                  <PriorityIcon priority={r.priority} />
                  <span className="w-10 shrink-0 text-[13px] tabular-nums text-muted-foreground max-sm:hidden">#{r.number}</span>
                  <span className="min-w-0 flex-1"><span className="block truncate font-medium">{r.title}</span><span className="flex min-w-0 items-center gap-1.5 text-[13px] text-muted-foreground"><type.icon className="size-3.5 shrink-0" /><span className="truncate">{[r.equipmentName ?? type.label, manage && r.requesterName].filter(Boolean).join(", ")}</span>{r.viaLabel && <Tooltip label="Sent by scanning the label"><QrCode className="size-3.5 shrink-0" /></Tooltip>}</span></span>
                  <time className="shrink-0 text-[13px] text-muted-foreground max-md:hidden">{timeAgo(r.createdAt)}</time>
                  {manage && <span className="w-6 max-sm:hidden">{assignee && <Tooltip label={`Assigned to ${assignee.name}`}><span><Avatar name={assignee.name} size="sm" /></span></Tooltip>}</span>}
                  <span className="flex justify-end sm:w-24"><RequestStatusBadge status={r.status} /></span>
                </Link>
              </li>
            )
          })}
        </ul>
        {!rows.length && <Empty icon={<Inbox />} title={search.q || search.type || search.assignee ? "Nothing matches" : view.key === "closed" ? "Nothing closed yet" : "All caught up"} />}
      </>}
    </Page>
  )
}
