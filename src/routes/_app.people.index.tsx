import { canManageRole, ROLE_META } from "@shared/domain"
import type { PersonRow } from "@shared/types"
import { useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router"
import { ClockIcon, MailIcon, PackagePlusIcon, PencilIcon, PlusIcon, SearchIcon } from "lucide-react"
import { useMemo } from "react"
import { type Column, DataTable, useOpen } from "@/components/data-table"
import { EmptyState } from "@/components/empty-state"
import { SearchBox, Views } from "@/components/filters"
import { Page } from "@/components/page"
import { PersonAvatar } from "@/components/person"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { openAssignTo } from "@/features/custody"
import { toWords } from "@/features/item-picker"
import { openPerson, sendInvite } from "@/features/person-form"
import { formatDate, money } from "@/lib/format"
import { peopleQuery, useSession } from "@/lib/queries"
import { strings } from "@/lib/search"
import { plural } from "@/lib/utils"

export const Route = createFileRoute("/_app/people/")({
  validateSearch: strings("q", "view", "team"),
  loader: ({ context }) => context.queryClient.ensureQueryData(peopleQuery),
  component: People,
})

const VIEWS = [
  { value: "active", label: "Everyone", test: (p: PersonRow) => p.active },
  { value: "with", label: "With assets", test: (p: PersonRow) => p.active && p.holding > 0 },
  { value: "without", label: "Without", test: (p: PersonRow) => p.active && p.holding === 0 },
  { value: "overdue", label: "Overdue", test: (p: PersonRow) => p.overdue > 0 },
  { value: "left", label: "Left", test: (p: PersonRow) => !p.active },
]
const ACCESS = { active: "Can sign in", invited: "Invited", none: "No account" }

function People() {
  const search = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  const { data } = useSuspenseQuery(peopleQuery)
  const { org, member, can } = useSession()
  const open = useOpen<PersonRow>("/people/$id")
  const manage = can("people.manage")
  const set = (patch: Partial<typeof search>) => navigate({ search: (s) => ({ ...s, ...patch }), replace: true })
  const teams = useMemo(() => [...new Set(data.map((p) => p.team).filter((t) => t !== null))].sort(), [data])
  const view = VIEWS.find((v) => v.value === search.view) ?? VIEWS[0]!
  const filtered = useMemo(() => {
    const words = toWords(search.q ?? ""), t = search.team?.split(",")
    return data.filter((p) => (!t || t.includes(p.team ?? "")) && words.every((w) => `${p.name} ${p.email ?? ""} ${p.title ?? ""} ${p.team ?? ""} ${p.preview.join(" ")}`.toLowerCase().includes(w)))
  }, [data, search.q, search.team])
  const rows = useMemo(() => filtered.filter(view.test), [filtered, view])

  const columns = useMemo<Column<PersonRow>[]>(() => [
    { id: "name", header: "Name", fixed: true, sort: (p) => p.name, cell: (p) => (
      <div className="flex items-center gap-3"><PersonAvatar name={p.name} left={!p.active} />
        <div className="min-w-0"><Link to="/people/$id" params={{ id: p.id }} className="block truncate font-medium hover:underline">{p.name}{p.id === member.id && <span className="font-normal text-muted-foreground"> (you)</span>}</Link><p className="truncate text-muted-foreground">{p.title ?? p.email}</p></div>
      </div>
    ) },
    { id: "team", header: "Team", sort: (p) => p.team, cell: (p) => p.team, className: "max-lg:hidden" },
    { id: "assets", header: "Assets", sort: (p) => p.holding, descFirst: true, className: "w-2/5", cell: (p) => p.holding ? (
      <div className="flex items-center gap-2.5">
        <Badge variant="secondary" className="min-w-6 tabular-nums">{p.holding}</Badge>
        <span className="max-w-72 min-w-0 truncate text-muted-foreground">{p.preview.join(", ")}{p.holding > p.preview.length && ` and ${p.holding - p.preview.length} more`}</span>
        {p.overdue > 0 && <Badge variant="destructive"><ClockIcon />{p.overdue} overdue</Badge>}
      </div>
    ) : <span className="text-muted-foreground">None</span> },
    { id: "value", header: "Value", align: "right", hidden: true, descFirst: true, sort: (p) => p.valueCents, cell: (p) => p.valueCents > 0 && money(p.valueCents, org.currency, "round") },
    { id: "seats", header: "Software", align: "right", descFirst: true, sort: (p) => p.seats, cell: (p) => p.seats || null, hidden: !can("subscriptions.manage"), className: "max-xl:hidden" },
    { id: "role", header: "Role", sort: (p) => ROLE_META[p.role].label, cell: (p) => ROLE_META[p.role].label, hidden: true },
    { id: "access", header: "Sign-in", sort: (p) => ACCESS[p.access], cell: (p) => <span className="text-muted-foreground">{ACCESS[p.access]}</span>, hidden: true },
    { id: "phone", header: "Phone", cell: (p) => p.phone, hidden: true },
    { id: "started", header: "Started", sort: (p) => p.startedOn, cell: (p) => p.startedOn && formatDate(p.startedOn), hidden: true },
  ], [member.id, org.currency, can])

  return (
    <Page title="People" tabs={<Views value={view.value} onChange={(v) => set({ view: v === "active" ? undefined : v })} options={VIEWS.map((v) => ({ ...v, count: filtered.filter(v.test).length })).filter((v) => v.count || v.value === "active" || v.value === view.value)} />}
      actions={manage && <Button onClick={() => openPerson()}><PlusIcon data-icon="inline-start" />Add<span className="max-sm:sr-only"> a person</span></Button>}>
      <DataTable id="people" data={rows} columns={columns} noun="person" sort={{ id: "name" }} reset={JSON.stringify(search)} onOpen={open} label={(p) => p.name}
        search={<SearchBox value={search.q ?? ""} onChange={(q) => set({ q: q || undefined })} placeholder="Search people or what they have" className="sm:w-72" />}
        filters={[{ label: "Team", values: search.team?.split(",") ?? [], onChange: (t) => set({ team: t.join(",") || undefined }), options: teams.map((t) => ({ value: t, label: t })) }]}
        actions={(p) => [
          p.active && { label: "Assign assets", icon: <PackagePlusIcon />, onSelect: () => openAssignTo(p) },
          manage && canManageRole(member.role, p.role) && { label: "Edit", icon: <PencilIcon />, onSelect: () => openPerson(p) },
          manage && p.active && p.email && p.access !== "active" && { label: p.access === "invited" ? "Send another invitation" : "Invite to sign in", icon: <MailIcon />, onSelect: () => void sendInvite(p) },
        ]}
        mobile={(p) => (
          <Link to="/people/$id" params={{ id: p.id }} className="flex items-center gap-3"><PersonAvatar name={p.name} left={!p.active} />
            <span className="min-w-0 flex-1"><span className="block truncate font-medium">{p.name}</span><span className="block truncate text-muted-foreground">{p.holding ? p.preview.join(", ") : (p.title ?? "Nothing assigned")}</span></span>
            {p.overdue > 0 ? <Badge variant="destructive">{p.overdue} overdue</Badge> : p.holding > 0 && <Badge variant="secondary" aria-label={plural(p.holding, "asset")}>{p.holding}</Badge>}
          </Link>
        )}
        empty={<EmptyState icon={<SearchIcon />} title={view.value === "without" && !search.q ? "Everyone has something" : "Nobody matches"} />} />
    </Page>
  )
}
