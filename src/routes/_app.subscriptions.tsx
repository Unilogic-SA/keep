import { annualCents, convertCents, daysBetween, monthlyCents, nextRenewal } from "@shared/domain"
import type { SubscriptionRow } from "@shared/types"
import { useQuery, useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute, useNavigate } from "@tanstack/react-router"
import { CreditCard, Download, ExternalLink, Pencil, Plus, Search, Shapes, Trash2, UsersRound } from "lucide-react"
import { useMemo } from "react"
import { Page } from "@/components/page"
import { Button } from "@/components/ui/button"
import { confirm } from "@/components/ui/dialogs"
import { Avatar, Empty, Facts } from "@/components/ui/display"
import { Input } from "@/components/ui/field"
import { Dialog, DialogContent } from "@/components/ui/overlay"
import { MultiPicker } from "@/components/ui/picker"
import { ActivityList } from "@/features/activity"
import { Documents } from "@/features/files"
import { Filter } from "@/features/filter"
import { toWords } from "@/features/item-picker"
import { categoryOptions, memberOptions } from "@/features/options"
import { openSubscription } from "@/features/subscription-form"
import { ViewTabs } from "@/features/view-tabs"
import { downloadCsv } from "@/lib/csv"
import { formatDate, money, relativeDate, timeAgo } from "@/lib/format"
import { CYCLE, SUBSCRIPTION_STATUS, SubscriptionStatusBadge } from "@/lib/meta"
import { subscriptionQuery, subscriptionsQuery, useAct, useCatalog, useSession } from "@/lib/queries"
import { strings } from "@/lib/search"
import { cn, plural } from "@/lib/utils"

export const Route = createFileRoute("/_app/subscriptions")({
  validateSearch: strings("id", "q", "view", "category"),
  loader: ({ context }) => context.queryClient.ensureQueryData(subscriptionsQuery),
  component: Subscriptions,
})

const paying = (s: SubscriptionRow) => s.status === "active"

function Subscriptions() {
  const search = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  const { data: { subscriptions, fx } } = useSuspenseQuery(subscriptionsQuery)
  const { org, today } = useSession()
  const catalog = useCatalog()
  const set = (patch: Partial<typeof search>) => navigate({ search: (s) => ({ ...s, ...patch }), replace: true })
  const inHome = (s: SubscriptionRow, cents: number) => convertCents(cents, s.currency, org.currency, fx.rates)
  const renewal = (s: SubscriptionRow) => (s.status === "active" ? nextRenewal(s.renewsOn, s.cycle, today, s.autoRenew) : s.renewsOn)

  const views = [
    { key: "active", label: "In use", test: (s: SubscriptionRow) => s.status === "active" || s.status === "trial", always: true },
    { key: "stopped", label: "Paused or cancelled", test: (s: SubscriptionRow) => s.status === "paused" || s.status === "cancelled" },
  ]
  const view = views.find((v) => v.key === search.view) ?? views[0]!
  const filtered = useMemo(() => { const words = toWords(search.q ?? ""), cats = search.category?.split(","); return subscriptions.filter((s) => (!cats || cats.includes(s.categoryId ?? "")) && words.every((w) => `${s.name} ${s.team ?? ""} ${catalog.member.get(s.ownerId ?? "")?.name ?? ""}`.toLowerCase().includes(w))) }, [subscriptions, search.q, search.category, catalog.member])
  const rows = filtered.filter(view.test).sort((a, b) => renewal(a).localeCompare(renewal(b)))
  const active = subscriptions.filter(paying)
  const monthly = active.reduce((n, s) => n + (inHome(s, monthlyCents(s.costCents, s.cycle)) ?? 0), 0)
  const wasted = active.flatMap((s) => (s.seats && s.seats > s.memberIds.length && s.memberIds.length ? [{ s, idle: s.seats - s.memberIds.length }] : []))
  const waste = wasted.reduce((n, { s, idle }) => n + (inHome(s, (annualCents(s.costCents, s.cycle) * idle) / s.seats!) ?? 0), 0)
  const foreign = subscriptions.some((s) => s.currency !== org.currency)
  const current = subscriptions.find((s) => s.id === search.id)

  const exportAll = () => downloadCsv(`${org.name} subscriptions ${today}`, ["Name", "Category", "Cost", "Currency", "Paid", `Per month (${org.currency})`, "Next date", "Renews by itself", "Status", "Owner", "Team", "Seats", "Seats used", "Paid with"],
    rows.map((s) => [s.name, catalog.category.get(s.categoryId ?? "")?.name, s.costCents / 100, s.currency, CYCLE[s.cycle].label, ((v) => (v === null ? null : Math.round(v) / 100))(inHome(s, monthlyCents(s.costCents, s.cycle))), renewal(s), s.autoRenew ? "Yes" : "No", SUBSCRIPTION_STATUS[s.status].label, catalog.member.get(s.ownerId ?? "")?.name, s.team, s.seats, s.memberIds.length, s.paymentMethod]))

  if (!subscriptions.length) return <Page title="Subscriptions"><Empty className="py-24" icon={<CreditCard />} title="Add the software you pay for" action={<Button onClick={() => openSubscription()}><Plus />Add a subscription</Button>}>See what it all costs, who uses it, and get told before something renews.</Empty></Page>
  return (
    <Page title="Subscriptions" wide actions={<><Button variant="outline" size="icon" aria-label="Export" className="max-sm:hidden" onClick={exportAll}><Download /></Button><Button onClick={() => openSubscription()}><Plus />Add a subscription</Button></>}>
      <dl className="mb-5 flex flex-wrap gap-x-10 gap-y-4">
        <Figure label="Per month" value={money(monthly, org.currency, "round")} /><Figure label="Per year" value={money(monthly * 12, org.currency, "round")} />
        {waste > 0 && <Figure label={`${plural(wasted.reduce((n, w) => n + w.idle, 0), "unused seat")}, a year`} value={money(waste, org.currency, "round")} />}
      </dl>
      <ViewTabs views={views.map((v) => ({ ...v, count: filtered.filter(v.test).length }))} value={view.key} onChange={(key) => set({ view: key === "active" ? undefined : key })} />
      <div className="mb-2 flex flex-wrap gap-2">
        <div className="relative min-w-52 flex-1 sm:max-w-xs"><Search className="pointer-events-none absolute left-3 top-2.5 size-4 text-muted-foreground" /><Input type="search" aria-label="Search subscriptions" placeholder="Search subscriptions" className="pl-9" value={search.q ?? ""} onChange={(e) => set({ q: e.target.value || undefined })} /></div>
        <Filter icon={<Shapes />} label="Category" value={search.category} onChange={(category) => set({ category })} options={categoryOptions(catalog.subscriptionCategories)} />
      </div>
      <div role="table" aria-label="Subscriptions">
        <div role="row" className={cn("hidden h-9 items-center gap-4 border-b px-2 text-xs font-medium text-muted-foreground md:grid", COLUMNS)}>{["Name", "Category", "Cost", "Next payment", "Seats", "Looked after by"].map((h) => <span key={h} role="columnheader" className={cn(h === "Cost" && "text-right")}>{h}</span>)}</div>
        {rows.map((s) => {
          const date = renewal(s)
          const home = s.currency === org.currency ? null : inHome(s, s.costCents)
          const owner = catalog.member.get(s.ownerId ?? "")
          return (
            <div key={s.id} role="row" className={cn("relative grid min-h-15 w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 border-b px-2 py-2 text-left hover:bg-muted/60", COLUMNS)}>
              <span role="cell" className="min-w-0"><span className="flex items-center gap-2"><button type="button" onClick={() => set({ id: s.id })} className="truncate font-medium after:absolute after:inset-0">{s.name}</button>{s.status !== "active" && <SubscriptionStatusBadge status={s.status} />}</span>{s.team && <span className="block truncate text-[13px] text-muted-foreground">{s.team}</span>}</span>
              <span role="cell" className="truncate text-[13px] max-md:hidden">{catalog.category.get(s.categoryId ?? "")?.name}</span>
              <span role="cell" className="text-right tabular-nums"><span className="block">{money(s.costCents, s.currency)}<span className="text-[13px] text-muted-foreground"> / {CYCLE[s.cycle].per}</span></span>{home !== null && <span className="block text-[13px] text-muted-foreground">about {money(home, org.currency, "round")}</span>}</span>
              <span role="cell" className="text-[13px] text-muted-foreground max-md:col-span-2 md:text-foreground">{s.status === "cancelled" || s.status === "paused" ? "" : <>{s.status === "trial" ? "Trial ends " : s.autoRenew ? "" : "Runs out "}{formatDate(date)}{daysBetween(today, date) <= 31 && <span className="text-muted-foreground max-md:hidden"> {relativeDate(date, today)}</span>}</>}</span>
              <span role="cell" className="text-[13px] tabular-nums max-md:hidden">{s.seats ? `${s.memberIds.length} of ${s.seats}` : s.memberIds.length || ""}</span>
              <span role="cell" className="flex min-w-0 items-center gap-2 text-[13px] max-md:hidden">{owner && <><Avatar name={owner.name} size="xs" /><span className="truncate">{owner.name}</span></>}</span>
            </div>
          )
        })}
      </div>
      {!rows.length && <Empty icon={<Search />} title="Nothing matches" />}
      {foreign && <p className="mt-4 text-xs text-muted-foreground">Converted with {fx.updatedAt ? `rates from ${timeAgo(fx.updatedAt)}` : "your own rates"}. <a href="https://www.exchangerate-api.com" target="_blank" rel="noreferrer" className="underline underline-offset-2">Rates By Exchange Rate API</a></p>}
      <Dialog open={Boolean(current)} onOpenChange={(o) => !o && set({ id: undefined })}>{current && <Sheet row={current} next={renewal(current)} close={() => set({ id: undefined })} />}</Dialog>
    </Page>
  )
}
const COLUMNS = "md:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_9.5rem_minmax(0,1.2fr)_5rem_minmax(0,1fr)]"
const Figure = ({ label, value }: { label: string; value: string }) => <div className="flex flex-col-reverse"><dt className="text-[13px] text-muted-foreground">{label}</dt><dd className="text-2xl font-semibold tracking-tight">{value}</dd></div>

function Sheet({ row: s, next, close }: { row: SubscriptionRow; next: string; close: () => void }) {
  const { today } = useSession()
  const catalog = useCatalog()
  const { data } = useQuery(subscriptionQuery(s.id))
  const { run } = useAct()
  const people = s.memberIds.map((id) => catalog.member.get(id)).filter((m) => m !== undefined)
  const remove = async () => { if (await confirm({ title: `Delete ${s.name}?`, body: "Its history and files go too. If you've stopped paying for it, mark it as cancelled instead.", action: "Delete", danger: true }) && await run({ method: "POST", path: "/subscriptions/delete", body: { ids: [s.id] } }, `${s.name} deleted`)) close() }
  return (
    <DialogContent side title={s.name} description={catalog.category.get(s.categoryId ?? "")?.name} footer={<><Button variant="danger-ghost" className="mr-auto" onClick={remove}><Trash2 />Delete</Button>{s.url && <Button asChild variant="outline"><a href={s.url} target="_blank" rel="noreferrer"><ExternalLink />Open</a></Button>}<Button onClick={() => openSubscription(s)}><Pencil />Edit</Button></>}>
      <div className="grid gap-6">
        <p className="text-2xl font-semibold tracking-tight">{money(s.costCents, s.currency)}<span className="text-sm font-normal tracking-normal text-muted-foreground"> every {CYCLE[s.cycle].per}</span></p>
        <Facts items={[["Status", <SubscriptionStatusBadge status={s.status} />], [s.status === "trial" ? "Trial ends" : s.autoRenew ? "Next payment" : "Runs out", s.status !== "cancelled" && s.status !== "paused" ? daysBetween(today, next) <= 31 ? `${formatDate(next)}, ${relativeDate(next, today)}` : formatDate(next) : ""], ["Looked after by", catalog.member.get(s.ownerId ?? "")?.name], ["Team", s.team], ["Paid with", s.paymentMethod], ["Notes", s.notes && <span className="whitespace-pre-wrap">{s.notes}</span>]]} />
        <section>
          <div className="mb-2 flex items-center justify-between"><h3 className="text-[13px] font-medium">Who uses it{s.seats && <span className={cn("ml-2 font-normal text-muted-foreground", people.length > s.seats && "text-danger-text")}>{people.length} of {plural(s.seats, "seat")}</span>}</h3>
            <MultiPicker values={s.memberIds} onChange={(memberIds) => run({ method: "PUT", path: `/subscriptions/${s.id}/seats`, body: { memberIds } })} options={memberOptions(catalog.activeMembers)}><Button variant="outline" size="sm"><UsersRound />Choose people</Button></MultiPicker>
          </div>
          {people.length ? <ul className="flex flex-wrap gap-1.5">{people.map((m) => <li key={m.id} className="flex h-7 items-center gap-1.5 rounded-full border pl-1 pr-2.5 text-[13px]"><Avatar name={m.name} size="xs" />{m.name}</li>)}</ul> : <p className="text-[13px] text-muted-foreground">Nobody yet. Add people to spot seats you're paying for and not using.</p>}
          {s.seats && people.length > 0 && people.length < s.seats && <p className="mt-2 text-[13px] text-warn-text">{plural(s.seats - people.length, "seat")} unused, about {money((annualCents(s.costCents, s.cycle) * (s.seats - people.length)) / s.seats, s.currency, "round")} a year.</p>}
        </section>
        <section><h3 className="mb-2 text-[13px] font-medium">Invoices and contracts</h3><Documents canEdit files={data?.files ?? []} target={{ entityType: "subscription", entityId: s.id, role: "document" }} empty="" /></section>
        {data && data.activity.length > 0 && <section className="border-t pt-5"><ActivityList entries={data.activity} withName={false} /></section>}
      </div>
    </DialogContent>
  )
}
