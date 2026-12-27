import { annualCents, convertCents, daysBetween, monthlyCents, nextRenewal } from "@shared/domain"
import type { SubscriptionRow } from "@shared/types"
import { useQuery, useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute, useNavigate } from "@tanstack/react-router"
import { CreditCardIcon, DownloadIcon, ExternalLinkIcon, PencilIcon, PlusIcon, SearchIcon, Trash2Icon, UsersRoundIcon } from "lucide-react"
import { type ReactNode, useCallback, useMemo } from "react"
import { type Column, DataTable } from "@/components/data-table"
import { confirm, SidePanel } from "@/components/dialogs"
import { EmptyState } from "@/components/empty-state"
import { Facet, SearchBox, Views } from "@/components/filters"
import { Page } from "@/components/page"
import { PersonAvatar, PersonName } from "@/components/person"
import { Facts } from "@/components/section"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Separator } from "@/components/ui/separator"
import { ActivityList } from "@/features/activity"
import { Documents } from "@/features/files"
import { toWords } from "@/features/item-picker"
import { categoryOptions, memberOptions } from "@/features/options"
import { openSubscription } from "@/features/subscription-form"
import { downloadCsv } from "@/lib/csv"
import { formatDate, money, relativeDate, timeAgo } from "@/lib/format"
import { CYCLE, SUBSCRIPTION_STATUS, SubscriptionStatusBadge } from "@/lib/meta"
import { subscriptionQuery, subscriptionsQuery, useAct, useCatalog, useSession } from "@/lib/queries"
import { strings } from "@/lib/search"
import { plural } from "@/lib/utils"

export const Route = createFileRoute("/_app/subscriptions")({
  validateSearch: strings("id", "q", "view", "category"),
  loader: ({ context }) => context.queryClient.ensureQueryData(subscriptionsQuery),
  component: Subscriptions,
})

const VIEWS = [
  { value: "active", label: "In use", test: (s: SubscriptionRow) => s.status === "active" || s.status === "trial" },
  { value: "stopped", label: "Paused or cancelled", test: (s: SubscriptionRow) => s.status === "paused" || s.status === "cancelled" },
]

function Subscriptions() {
  const search = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  const { data: { subscriptions, fx } } = useSuspenseQuery(subscriptionsQuery)
  const { org, today } = useSession()
  const catalog = useCatalog()
  const set = useCallback((patch: Partial<typeof search>) => navigate({ search: (s) => ({ ...s, ...patch }), replace: true }), [navigate])
  const inHome = useCallback((s: SubscriptionRow, cents: number) => convertCents(cents, s.currency, org.currency, fx.rates), [org.currency, fx.rates])
  const renewal = useCallback((s: SubscriptionRow) => (s.status === "active" ? nextRenewal(s.renewsOn, s.cycle, today, s.autoRenew) : s.renewsOn), [today])

  const view = VIEWS.find((v) => v.value === search.view) ?? VIEWS[0]!
  const filtered = useMemo(() => {
    const words = toWords(search.q ?? ""), cats = search.category?.split(",")
    return subscriptions.filter((s) => (!cats || cats.includes(s.categoryId ?? "")) && words.every((w) => `${s.name} ${s.team ?? ""} ${catalog.member.get(s.ownerId ?? "")?.name ?? ""}`.toLowerCase().includes(w)))
  }, [subscriptions, search.q, search.category, catalog.member])
  const rows = useMemo(() => filtered.filter(view.test), [filtered, view])
  const active = subscriptions.filter((s) => s.status === "active")
  const monthly = active.reduce((n, s) => n + (inHome(s, monthlyCents(s.costCents, s.cycle)) ?? 0), 0)
  const wasted = active.flatMap((s) => (s.seats && s.seats > s.memberIds.length && s.memberIds.length ? [{ s, idle: s.seats - s.memberIds.length }] : []))
  const waste = wasted.reduce((n, { s, idle }) => n + (inHome(s, (annualCents(s.costCents, s.cycle) * idle) / s.seats!) ?? 0), 0)
  const upcoming = subscriptions.filter((s) => (s.status === "active" || s.status === "trial") && ((d) => d >= 0 && d <= 30)(daysBetween(today, renewal(s))))
  const foreign = subscriptions.some((s) => s.currency !== org.currency)
  const current = subscriptions.find((s) => s.id === search.id)

  const when = useCallback((s: SubscriptionRow) => {
    if (s.status === "cancelled" || s.status === "paused") return null
    const date = renewal(s)
    return <>{s.status === "trial" ? "Trial ends " : s.autoRenew ? "" : "Runs out "}{formatDate(date)}{daysBetween(today, date) <= 31 && <span className="text-muted-foreground">, {relativeDate(date, today)}</span>}</>
  }, [renewal, today])
  const cost = (s: SubscriptionRow) => <span className="tabular-nums">{money(s.costCents, s.currency)}<span className="text-muted-foreground"> / {CYCLE[s.cycle].per}</span></span>
  const columns = useMemo<Column<SubscriptionRow>[]>(() => [
    { id: "name", header: "Name", fixed: true, sort: (s) => s.name, cell: (s) => (
      <div className="min-w-0"><span className="flex items-center gap-2"><button type="button" onClick={() => set({ id: s.id })} className="truncate font-medium outline-none hover:underline focus-visible:underline">{s.name}</button>{s.status !== "active" && <SubscriptionStatusBadge status={s.status} />}</span>{s.team && <span className="block truncate text-muted-foreground">{s.team}</span>}</div>
    ) },
    { id: "category", header: "Category", sort: (s) => catalog.category.get(s.categoryId ?? "")?.name, cell: (s) => catalog.category.get(s.categoryId ?? "")?.name, className: "max-lg:hidden" },
    { id: "next", header: "Next payment", sort: renewal, cell: when },
    { id: "seats", header: "Seats", descFirst: true, sort: (s) => s.memberIds.length, cell: (s) => <span className="tabular-nums">{s.seats ? `${s.memberIds.length} of ${s.seats}` : s.memberIds.length || ""}</span>, className: "max-lg:hidden" },
    { id: "owner", header: "Looked after by", sort: (s) => catalog.member.get(s.ownerId ?? "")?.name, cell: (s) => { const o = catalog.member.get(s.ownerId ?? ""); return o && <PersonName name={o.name} /> }, className: "max-xl:hidden" },
    { id: "cost", header: "Cost", align: "right", descFirst: true, sort: (s) => inHome(s, monthlyCents(s.costCents, s.cycle)), cell: (s) => { const home = s.currency === org.currency ? null : inHome(s, s.costCents); return <>{cost(s)}{home !== null && <span className="block text-muted-foreground">about {money(home, org.currency, "round")}</span>}</> } },
  ], [catalog, renewal, when, inHome, org.currency, set])

  const exportAll = () => downloadCsv(`${org.name} subscriptions ${today}`, ["Name", "Category", "Cost", "Currency", "Paid", `Per month (${org.currency})`, "Next date", "Renews by itself", "Status", "Owner", "Team", "Seats", "Seats used", "Paid with"],
    rows.map((s) => [s.name, catalog.category.get(s.categoryId ?? "")?.name, s.costCents / 100, s.currency, CYCLE[s.cycle].label, ((v) => (v === null ? null : Math.round(v) / 100))(inHome(s, monthlyCents(s.costCents, s.cycle))), renewal(s), s.autoRenew ? "Yes" : "No", SUBSCRIPTION_STATUS[s.status].label, catalog.member.get(s.ownerId ?? "")?.name, s.team, s.seats, s.memberIds.length, s.paymentMethod]))

  if (!subscriptions.length) return <Page title="Subscriptions"><EmptyState className="py-24" icon={<CreditCardIcon />} title="Add the software you pay for" action={<Button onClick={() => openSubscription()}><PlusIcon data-icon="inline-start" />Add a subscription</Button>}>See what it all costs, who uses it, and get told before something renews.</EmptyState></Page>
  return (
    <Page title="Subscriptions" tabs={<Views value={view.value} onChange={(v) => set({ view: v === "active" ? undefined : v })} options={VIEWS.map((v) => ({ ...v, count: filtered.filter(v.test).length }))} />}
      actions={<><Button variant="outline" size="icon" aria-label="Export" className="max-sm:hidden" onClick={exportAll}><DownloadIcon /></Button><Button onClick={() => openSubscription()}><PlusIcon data-icon="inline-start" />Add<span className="max-sm:sr-only"> a subscription</span></Button></>}>
      <div className="grid grid-cols-2 gap-3 *:first:col-span-2 @xl/page:grid-cols-3 @xl/page:*:first:col-span-1 sm:gap-4">
        <Figure label="Per month" value={money(monthly, org.currency, "round")}>{money(monthly * 12, org.currency, "round")} a year</Figure>
        <Figure label="Next 30 days" value={plural(upcoming.length, "payment")}>{upcoming.length ? upcoming.slice(0, 3).map((s) => s.name).join(", ") : "Nothing's due"}</Figure>
        <Figure label="Unused seats" value={money(waste, org.currency, "round")}>{waste > 0 ? `a year on ${plural(wasted.reduce((n, w) => n + w.idle, 0), "seat")} nobody uses` : "Every seat you pay for is used"}</Figure>
      </div>
      <DataTable id="subscriptions" data={rows} columns={columns} noun="subscription" sort={{ id: "next" }} reset={JSON.stringify([search.q, search.view, search.category])} onOpen={(s) => set({ id: s.id })} label={(s) => s.name}
        search={<SearchBox value={search.q ?? ""} onChange={(q) => set({ q: q || undefined })} placeholder="Search subscriptions" />}
        filters={[{ label: "Category", values: search.category?.split(",") ?? [], onChange: (c) => set({ category: c.join(",") || undefined }), options: categoryOptions(catalog.subscriptionCategories) }]}
        actions={(s) => [{ label: "Edit", icon: <PencilIcon />, onSelect: () => openSubscription(s) }, s.url && { label: "Open its website", icon: <ExternalLinkIcon />, onSelect: () => window.open(s.url!, "_blank", "noreferrer") }]}
        mobile={(s) => (
          <button type="button" onClick={() => set({ id: s.id })} className="flex w-full items-center gap-3 text-left"><span className="min-w-0 flex-1"><span className="block truncate font-medium">{s.name}</span><span className="block truncate text-muted-foreground">{when(s) ?? SUBSCRIPTION_STATUS[s.status].label}</span></span>{cost(s)}</button>
        )}
        empty={<EmptyState icon={<SearchIcon />} title="Nothing matches" />} />
      {foreign && <p className="text-xs text-muted-foreground">Converted with {fx.updatedAt ? `rates from ${timeAgo(fx.updatedAt)}` : "your own rates"}. <a href="https://www.exchangerate-api.com" target="_blank" rel="noreferrer" className="underline underline-offset-2">Rates By Exchange Rate API</a></p>}
      {current && <Detail row={current} next={renewal(current)} close={() => set({ id: undefined })} />}
    </Page>
  )
}

const Figure = ({ label, value, children }: { label: string; value: string; children: ReactNode }) => (
  <Card className="gap-3"><CardHeader><CardDescription>{label}</CardDescription><CardTitle className="text-2xl font-semibold tracking-tight tabular-nums">{value}</CardTitle></CardHeader><CardFooter className="mt-auto border-0 bg-transparent pt-0 text-muted-foreground"><span className="truncate">{children}</span></CardFooter></Card>
)

function Detail({ row: s, next, close }: { row: SubscriptionRow; next: string; close: () => void }) {
  const { today } = useSession()
  const catalog = useCatalog()
  const { data } = useQuery(subscriptionQuery(s.id))
  const { run } = useAct()
  const people = s.memberIds.map((id) => catalog.member.get(id)).filter((m) => m !== undefined)
  const remove = async () => { if (await confirm({ title: `Delete ${s.name}?`, body: "Its history and files go too. If you've stopped paying for it, mark it as cancelled instead.", action: "Delete", danger: true }) && await run({ method: "POST", path: "/subscriptions/delete", body: { ids: [s.id] } }, `${s.name} deleted`)) close() }
  return (
    <SidePanel open onClose={close} title={s.name} description={catalog.category.get(s.categoryId ?? "")?.name ?? "Subscription"}
      footer={<><Button variant="ghost" className="mr-auto" onClick={remove}><Trash2Icon data-icon="inline-start" />Delete</Button>{s.url && <Button asChild variant="outline"><a href={s.url} target="_blank" rel="noreferrer"><ExternalLinkIcon data-icon="inline-start" />Open</a></Button>}<Button onClick={() => openSubscription(s)}><PencilIcon data-icon="inline-start" />Edit</Button></>}>
      <div className="flex flex-col gap-6">
        <p className="text-2xl font-semibold tracking-tight">{money(s.costCents, s.currency)}<span className="text-sm font-normal tracking-normal text-muted-foreground"> every {CYCLE[s.cycle].per}</span></p>
        <Facts items={[["Status", <SubscriptionStatusBadge status={s.status} />], [s.status === "trial" ? "Trial ends" : s.autoRenew ? "Next payment" : "Runs out", s.status !== "cancelled" && s.status !== "paused" ? daysBetween(today, next) <= 31 ? `${formatDate(next)}, ${relativeDate(next, today)}` : formatDate(next) : ""], ["Looked after by", catalog.member.get(s.ownerId ?? "")?.name], ["Team", s.team], ["Paid with", s.paymentMethod], ["Notes", s.notes && <span className="whitespace-pre-wrap">{s.notes}</span>]]} />
        <Separator />
        <section className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3"><h3 className="font-medium">Who uses it{s.seats && <Badge variant={people.length > s.seats ? "destructive" : "secondary"} className="ml-2">{people.length} of {plural(s.seats, "seat")}</Badge>}</h3>
            <Facet label="Choose people" align="end" trigger={<Button variant="outline" size="sm"><UsersRoundIcon data-icon="inline-start" />Choose people</Button>} values={s.memberIds} onChange={(memberIds) => run({ method: "PUT", path: `/subscriptions/${s.id}/seats`, body: { memberIds } })} options={memberOptions(catalog.activeMembers)} />
          </div>
          {people.length ? <ul className="flex flex-wrap gap-1.5">{people.map((m) => <li key={m.id} className="flex h-8 items-center gap-1.5 rounded-full border pr-3 pl-1"><PersonAvatar name={m.name} size="sm" />{m.name}</li>)}</ul> : <p className="text-muted-foreground">Nobody yet. Add people to spot seats you're paying for and not using.</p>}
          {s.seats && people.length > 0 && people.length < s.seats && <p className="text-muted-foreground">{plural(s.seats - people.length, "seat")} unused, about {money((annualCents(s.costCents, s.cycle) * (s.seats - people.length)) / s.seats, s.currency, "round")} a year.</p>}
        </section>
        <Separator />
        <section className="flex flex-col gap-3"><h3 className="font-medium">Invoices and contracts</h3><Documents canEdit files={data?.files ?? []} target={{ entityType: "subscription", entityId: s.id, role: "document" }} empty="" /></section>
        {data && data.activity.length > 0 && <><Separator /><section className="flex flex-col gap-3"><h3 className="font-medium">Activity</h3><ActivityList entries={data.activity} withName={false} /></section></>}
      </div>
    </SidePanel>
  )
}
