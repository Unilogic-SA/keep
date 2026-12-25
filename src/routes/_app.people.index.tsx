import { ROLE_META } from "@shared/domain"
import type { PersonRow } from "@shared/types"
import { useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router"
import { Plus, Search, UsersRound } from "lucide-react"
import { useMemo } from "react"
import { Page } from "@/components/page"
import { Button } from "@/components/ui/button"
import { Avatar, Badge, Empty } from "@/components/ui/display"
import { Input } from "@/components/ui/field"
import { Filter } from "@/features/filter"
import { toWords } from "@/features/item-picker"
import { openPerson, sendInvite } from "@/features/person-form"
import { ViewTabs } from "@/features/view-tabs"
import { peopleQuery, useSession } from "@/lib/queries"
import { strings } from "@/lib/search"
import { cn, plural } from "@/lib/utils"

export const Route = createFileRoute("/_app/people/")({
  validateSearch: strings("q", "view", "team"),
  loader: ({ context }) => context.queryClient.ensureQueryData(peopleQuery),
  component: People,
})

const COLUMNS = "md:grid-cols-[minmax(0,1.8fr)_minmax(0,1fr)_6rem_8rem_8rem]"

function People() {
  const search = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  const { data } = useSuspenseQuery(peopleQuery)
  const { member, can } = useSession()
  const manage = can("people.manage")
  const set = (patch: Partial<typeof search>) => navigate({ search: (s) => ({ ...s, ...patch }), replace: true })
  const teams = [...new Set(data.map((p) => p.team).filter((t) => t !== null))].sort()
  const views = [
    { key: "active", label: "Everyone", test: (p: PersonRow) => p.active, always: true },
    { key: "overdue", label: "Overdue", test: (p: PersonRow) => p.overdue > 0, danger: true },
    { key: "invited", label: "Invited", test: (p: PersonRow) => p.active && p.access === "invited" },
    { key: "left", label: "Left", test: (p: PersonRow) => !p.active },
  ]
  const view = views.find((v) => v.key === search.view) ?? views[0]!
  const filtered = useMemo(() => { const words = toWords(search.q ?? ""), t = search.team?.split(","); return data.filter((p) => (!t || t.includes(p.team ?? "")) && words.every((w) => `${p.name} ${p.email ?? ""} ${p.title ?? ""} ${p.team ?? ""}`.toLowerCase().includes(w))) }, [data, search.q, search.team])
  const rows = filtered.filter(view.test)
  return (
    <Page title="People" wide actions={manage && <Button onClick={() => openPerson()}><Plus />Add a person</Button>}>
      <ViewTabs views={views.map((v) => ({ ...v, count: filtered.filter(v.test).length }))} value={view.key} onChange={(key) => set({ view: key === "active" ? undefined : key })} />
      <div className="mb-2 flex flex-wrap gap-2">
        <div className="relative min-w-52 flex-1 sm:max-w-xs"><Search className="pointer-events-none absolute left-3 top-2.5 size-4 text-muted-foreground" /><Input type="search" aria-label="Search people" placeholder="Search people" className="pl-9" value={search.q ?? ""} onChange={(e) => set({ q: e.target.value || undefined })} /></div>
        {teams.length > 0 && <Filter icon={<UsersRound />} label="Team" value={search.team} onChange={(team) => set({ team })} options={teams.map((t) => ({ value: t, label: t }))} />}
      </div>
      <div role="table" aria-label="People">
        <div role="row" className={cn("hidden h-9 items-center gap-4 border-b px-2 text-xs font-medium text-muted-foreground md:grid", COLUMNS)}>{["Name", "Team", "Role", "Has", "Sign-in"].map((h) => <span key={h} role="columnheader">{h}</span>)}</div>
        {rows.map((p) => (
          <div key={p.id} role="row" className={cn("relative grid min-h-15 grid-cols-[minmax(0,1fr)_auto] items-center gap-4 border-b px-2 py-2 hover:bg-muted/60", COLUMNS)}>
            <div role="cell" className="flex min-w-0 items-center gap-3"><Avatar name={p.name} /><div className="min-w-0"><Link to="/people/$id" params={{ id: p.id }} className="block truncate font-medium after:absolute after:inset-0">{p.name}{p.id === member.id && <span className="font-normal text-muted-foreground"> (you)</span>}</Link><p className="truncate text-[13px] text-muted-foreground">{p.title ?? p.email}</p></div></div>
            <div role="cell" className="truncate text-[13px] max-md:hidden">{p.team}</div>
            <div role="cell" className="text-[13px] max-md:hidden">{ROLE_META[p.role].label}</div>
            <div role="cell" className="text-right text-[13px] md:text-left">{p.holding > 0 && plural(p.holding, "item")}{p.overdue > 0 && <span className="block font-medium text-danger-text">{p.overdue} overdue</span>}</div>
            <div role="cell" className="relative z-1 max-md:hidden">{p.access === "active" ? <span className="text-[13px] text-muted-foreground">Can sign in</span> : p.access === "invited" ? <Badge tone="info">Invited</Badge> : p.email && p.active && manage ? <Button variant="outline" size="sm" onClick={() => sendInvite(p)}>Invite</Button> : <span className="text-[13px] text-muted-foreground">No account</span>}</div>
          </div>
        ))}
      </div>
      {!rows.length && <Empty icon={<Search />} title="Nobody matches" />}
    </Page>
  )
}
