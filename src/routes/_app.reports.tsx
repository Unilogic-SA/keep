import { annualCents, bookValueCents, convertCents, type EquipmentStatus, monthlyCents } from "@shared/domain"
import { useSuspenseQueries } from "@tanstack/react-query"
import { createFileRoute, Link, type LinkProps, useNavigate } from "@tanstack/react-router"
import { ChartColumnIcon, DownloadIcon } from "lucide-react"
import { type ReactNode } from "react"
import { EmptyState } from "@/components/empty-state"
import { Chosen, Facet, type Filter, FilterSheet } from "@/components/filters"
import { Choice } from "@/components/form"
import { Page } from "@/components/page"
import { Section } from "@/components/section"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { SpendChart } from "@/features/charts"
import { categoryOptions, locationOptions } from "@/features/options"
import { downloadCsv } from "@/lib/csv"
import { money } from "@/lib/format"
import { CYCLE, EQUIPMENT_STATUS } from "@/lib/meta"
import { dashboardQuery, equipmentQuery, peopleQuery, subscriptionsQuery, useCatalog, useSession } from "@/lib/queries"
import { strings } from "@/lib/search"
import { useIsMobile } from "@/hooks/use-mobile"
import { plural } from "@/lib/utils"

export const Route = createFileRoute("/_app/reports")({
  validateSearch: strings("what", "by", "show", "category", "location", "status"),
  component: Reports,
})

/** One line of a report: a group, its figures, and where to go to see what's in it. */
type Line = { key: string; name: string; values: Record<string, number>; to?: LinkProps }
type Measure = { id: string; label: string; money?: boolean }
type Preset = { label: string; by: string; show: string }
const SHELF = "-"

const ASSET_GROUPS = { category: "Category", person: "Person", team: "Team", location: "Location", status: "Status", year: "Year bought" }
const ASSET_MEASURES: Measure[] = [{ id: "count", label: "Assets" }, { id: "paid", label: "Paid", money: true }, { id: "now", label: "Worth today", money: true }]
const ASSET_PRESETS: Preset[] = [
  { label: "What we own, by category", by: "category", show: "count" }, { label: "What it's worth", by: "category", show: "now" }, { label: "Who holds the most", by: "person", show: "paid" },
  { label: "What each team has", by: "team", show: "paid" }, { label: "Spend by year", by: "year", show: "paid" },
]
const PLAN_GROUPS = { category: "Category", team: "Team", owner: "Looked after by", cycle: "How often it's paid" }
const PLAN_MEASURES: Measure[] = [{ id: "count", label: "Subscriptions" }, { id: "month", label: "A month", money: true }, { id: "year", label: "A year", money: true }]
const PLAN_PRESETS: Preset[] = [{ label: "Cost by category", by: "category", show: "month" }, { label: "Cost by team", by: "team", show: "month" }, { label: "Who looks after what", by: "owner", show: "count" }]

function Reports() {
  const search = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  const { org, can } = useSession()
  const software = search.what === "software" && can("subscriptions.manage")
  const groups = software ? PLAN_GROUPS : ASSET_GROUPS
  const measures = software ? PLAN_MEASURES : ASSET_MEASURES
  const presets = software ? PLAN_PRESETS : ASSET_PRESETS
  const by = search.by && search.by in groups ? search.by : "category"
  const show = measures.find((m) => m.id === search.show) ?? measures[0]!
  const set = (patch: Partial<typeof search>) => navigate({ search: (s) => ({ ...s, ...patch }), replace: true })
  const what = can("subscriptions.manage") && <Choice label="What to report on" value={software ? "software" : "assets"} onChange={(v) => navigate({ search: v === "software" ? { what: v } : {}, replace: true })} options={[{ value: "assets", label: "Assets" }, { value: "software", label: "Software" }]} />

  if (!can("equipment.manage")) return <Page title="Reports"><EmptyState icon={<ChartColumnIcon />} title="Reports are for whoever looks after the assets" /></Page>

  const shared = { by, show, set, measures, groups, presets, currency: org.currency, what }
  return software ? <Software {...shared} /> : <Assets {...shared} search={search} />
}

type Shared = {
  by: string; show: Measure; set: (patch: Record<string, string | undefined>) => unknown; measures: Measure[]; groups: Record<string, string>; presets: Preset[]; currency: string; what: ReactNode
}

function Assets({ search, ...shared }: Shared & { search: { category?: string; location?: string; status?: string } }) {
  const [{ data: equipment }, { data: people }] = useSuspenseQueries({ queries: [equipmentQuery, peopleQuery] })
  const { today } = useSession()
  const { category, location, equipmentCategories, locations } = useCatalog()
  const person = new Map(people.map((p) => [p.id, p]))
  const cats = search.category?.split(",") ?? [], locs = search.location?.split(",") ?? [], states = search.status?.split(",") ?? []
  // Lost and retired things aren't part of what the company has, unless they're asked for.
  const list = equipment.filter((e) => (!cats.length || cats.includes(e.categoryId ?? "")) && (!locs.length || locs.includes(e.locationId ?? "")) && (states.length ? states.includes(e.status) : e.status !== "lost" && e.status !== "retired"))

  const lines = new Map<string, Line>()
  for (const e of list) {
    const holder = person.get(e.holderId ?? "")
    const [key, name, to]: [string, string, LinkProps?] = {
      category: (): [string, string, LinkProps?] => [e.categoryId ?? "", category.get(e.categoryId ?? "")?.name ?? "No category", e.categoryId ? { to: "/assets", search: { category: e.categoryId } } : undefined],
      person: (): [string, string, LinkProps?] => [e.holderId ?? SHELF, holder?.name ?? "Not with anyone", holder ? { to: "/people/$id", params: { id: holder.id } } : { to: "/assets" }],
      team: (): [string, string, LinkProps?] => [holder ? (holder.team ?? "") : SHELF, holder ? (holder.team ?? "No team") : "Not with anyone"],
      location: (): [string, string, LinkProps?] => [e.locationId ?? "", location.get(e.locationId ?? "")?.name ?? "No location", e.locationId ? { to: "/assets", search: { location: e.locationId } } : undefined],
      status: (): [string, string, LinkProps?] => [e.status, EQUIPMENT_STATUS[e.status as EquipmentStatus].label, { to: "/assets", search: { view: e.status } }],
      year: (): [string, string, LinkProps?] => [e.purchasedOn?.slice(0, 4) ?? "", e.purchasedOn?.slice(0, 4) ?? "Date not recorded"],
    }[shared.by as keyof typeof ASSET_GROUPS]()
    const line = lines.get(key || name) ?? { key: key || name, name, to, values: { count: 0, paid: 0, now: 0 } }
    line.values.count! += 1
    line.values.paid! += e.priceCents ?? 0
    line.values.now! += bookValueCents(e.priceCents, e.purchasedOn, category.get(e.categoryId ?? "")?.usefulLifeMonths ?? null, today) ?? 0
    lines.set(line.key, line)
  }
  const unpriced = list.filter((e) => e.priceCents === null).length

  return (
    <Report {...shared} lines={[...lines.values()]} name="assets" sortByName={shared.by === "year"}
      note={shared.show.money && unpriced > 0 ? `${plural(unpriced, "asset")} without a price ${unpriced === 1 ? "isn't" : "aren't"} counted in the money.` : undefined}
      filters={[
        { label: "Category", values: cats, onChange: (v) => shared.set({ category: v.join(",") || undefined }), options: categoryOptions(equipmentCategories) },
        { label: "Location", values: locs, onChange: (v) => shared.set({ location: v.join(",") || undefined }), options: locationOptions(locations) },
        { label: "Status", values: states, onChange: (v) => shared.set({ status: v.join(",") || undefined }), options: Object.entries(EQUIPMENT_STATUS).map(([value, m]) => ({ value, label: m.label })) },
      ]} />
  )
}

function Software(shared: Shared) {
  const [{ data: { subscriptions, fx } }, { data: dashboard }] = useSuspenseQueries({ queries: [subscriptionsQuery, dashboardQuery] })
  const { category, member } = useCatalog()
  const active = subscriptions.filter((s) => s.status === "active")
  const lines = new Map<string, Line>()
  const unconverted = new Set<string>()
  for (const s of active) {
    const cost = convertCents(s.costCents, s.currency, shared.currency, fx.rates)
    if (cost === null) unconverted.add(s.currency)
    const name = { category: category.get(s.categoryId ?? "")?.name ?? "No category", team: s.team ?? "Whole company", owner: member.get(s.ownerId ?? "")?.name ?? "Nobody", cycle: CYCLE[s.cycle].label }[shared.by as keyof typeof PLAN_GROUPS]
    const line = lines.get(name) ?? { key: name, name, values: { count: 0, month: 0, year: 0 }, to: { to: "/subscriptions", search: shared.by === "category" && s.categoryId ? { category: s.categoryId } : {} } as LinkProps }
    line.values.count! += 1
    line.values.month! += Math.round(monthlyCents(cost ?? 0, s.cycle))
    line.values.year! += Math.round(annualCents(cost ?? 0, s.cycle))
    lines.set(name, line)
  }
  const months = dashboard.spend?.months ?? []
  return (
    <Report {...shared} lines={[...lines.values()]} name="software" note={unconverted.size ? `Leaves out costs in ${[...unconverted].join(", ")}: there's no exchange rate yet.` : "Active subscriptions only."}>
      {months.some((m) => m.cents > 0) && <Section title="When the money goes out" description="The next 12 months, by the month each payment falls in"><SpendChart months={months} currency={shared.currency} /></Section>}
    </Report>
  )
}

function Report({ lines, by, show, set, measures, groups, presets, currency, what, filters = [], note, name, sortByName, children }: Shared & { lines: Line[]; filters?: Filter[]; note?: string; name: string; sortByName?: boolean; children?: ReactNode }) {
  const { org, today } = useSession()
  const isMobile = useIsMobile()
  // What's on the shelf isn't anybody's, so it goes under the people however much it comes to.
  const rows = [...lines].sort((a, b) => Number(a.key === SHELF) - Number(b.key === SHELF) || (sortByName ? b.name.localeCompare(a.name) : b.values[show.id]! - a.values[show.id]! || a.name.localeCompare(b.name)))
  const total = (id: string) => rows.reduce((n, r) => n + r.values[id]!, 0)
  const max = Math.max(1, ...rows.map((r) => r.values[show.id]!))
  const format = (m: Measure, n: number) => (m.money ? money(n, currency, "round") : n.toLocaleString())
  const exportRows = () => downloadCsv(`${org.name} ${name} by ${groups[by]!.toLowerCase()} ${today}`, [groups[by]!, ...measures.map((m) => (m.money ? `${m.label} (${currency})` : m.label))],
    rows.map((r) => [r.name, ...measures.map((m) => (m.money ? r.values[m.id]! / 100 : r.values[m.id]))]))

  const compare = <Choice fill={isMobile} label="Compare" value={show.id} onChange={(v) => set({ show: v })} options={measures.map((m) => ({ value: m.id, label: m.label }))} />

  return (
    <Page title="Reports" width="medium" tabs={what || undefined} actions={<Button variant="outline" onClick={exportRows} disabled={!rows.length}><DownloadIcon data-icon="inline-start" />Export</Button>}>
      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 max-lg:fade-x lg:mx-0 lg:flex-wrap lg:px-0" role="group" aria-label="Ready-made reports">
        {presets.map((p) => {
          const on = p.by === by && p.show === show.id
          return <Button key={p.label} size="sm" variant={on ? "default" : "outline"} aria-pressed={on} onClick={() => set({ by: p.by, show: p.show })}>{p.label}</Button>
        })}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Select value={by} onValueChange={(v) => set({ by: v })}>
          <SelectTrigger aria-label="Group by" className="min-w-44 max-md:flex-1 max-md:justify-start max-md:*:last:ml-auto"><span className="text-muted-foreground">By</span><SelectValue /></SelectTrigger>
          <SelectContent><SelectGroup>{Object.entries(groups).map(([value, label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}</SelectGroup></SelectContent>
        </Select>
        {!isMobile && compare}
        {isMobile ? filters.length > 0 && <FilterSheet filters={filters} result={plural(total("count"), "asset")} /> : filters.map((f) => <Facet key={f.label} {...f} />)}
        {isMobile && compare}
      </div>
      {isMobile && <Chosen filters={filters} />}
      {!rows.length ? <EmptyState className="py-16" icon={<ChartColumnIcon />} title="Nothing to report on yet" /> : (
        <Card className="gap-0 py-0">
          <div className="flex flex-wrap items-baseline gap-x-3 px-(--card-spacing) py-4">
            <p className="text-2xl font-semibold tracking-tight tabular-nums">{format(show, total(show.id))}</p>
            <p className="text-muted-foreground">{show.money ? `${show.label.toLowerCase()}, across ${total("count").toLocaleString()} ${name === "assets" ? "assets" : "subscriptions"}` : show.label.toLowerCase()}</p>
          </div>
          <Table className="border-t">
            <TableHeader>
              <TableRow>
                <TableHead className="pl-(--card-spacing)">{groups[by]}</TableHead>
                <TableHead className="w-2/5 max-md:hidden"><span className="sr-only">Share</span></TableHead>
                {measures.map((m) => <TableHead key={m.id} className={m.id === show.id ? "text-right text-foreground last:pr-(--card-spacing)" : "text-right last:pr-(--card-spacing) max-sm:hidden"}>{m.label}</TableHead>)}
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.key}>
                  <TableCell className="max-w-56 truncate pl-(--card-spacing) font-medium">{r.to ? <Link {...r.to} className="hover:underline max-md:-my-2 max-md:block max-md:truncate max-md:py-3">{r.name}</Link> : r.name}</TableCell>
                  <TableCell className="max-md:hidden"><div aria-hidden className="h-1.5 rounded-r-[4px] bg-chart-1" style={{ width: r.values[show.id] ? `max(2px, ${(r.values[show.id]! / max) * 100}%)` : 0 }} /></TableCell>
                  {measures.map((m) => <TableCell key={m.id} className={m.id === show.id ? "text-right font-medium tabular-nums last:pr-(--card-spacing)" : "text-right text-muted-foreground tabular-nums last:pr-(--card-spacing) max-sm:hidden"}>{format(m, r.values[m.id]!)}</TableCell>)}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}
      {note && <p className="text-muted-foreground">{note}</p>}
      {children}
    </Page>
  )
}
