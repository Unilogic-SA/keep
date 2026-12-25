import type { AttentionItem, BookingInfo, Dashboard } from "@shared/types"
import { useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute, Link, type LinkProps } from "@tanstack/react-router"
import { CalendarClock, CalendarPlus, ChevronRight, CircleCheck, Clock, CreditCard, Inbox, type LucideIcon, MessageSquarePlus, PackagePlus, Plus, QrCode, ScanLine, ShieldAlert, Upload, UserPlus, Wrench, X } from "lucide-react"
import { type ReactNode, useState } from "react"
import { AssetTag } from "@/components/brand"
import { Thumb } from "@/components/item-thumb"
import { Page } from "@/components/page"
import { Button } from "@/components/ui/button"
import { Avatar, Badge, Empty, Panel, PanelHeader, type Tone } from "@/components/ui/display"
import { ActivityList } from "@/features/activity"
import { openBooking } from "@/features/booking-form"
import { BarList, SpendChart, StatusBar } from "@/features/charts"
import { openReturn } from "@/features/custody"
import { openImport } from "@/features/import-dialog"
import { openEquipmentForm } from "@/features/palette"
import { openPerson } from "@/features/person-form"
import { openRequest } from "@/features/request-form"
import { openSubscription } from "@/features/subscription-form"
import { formatRange, money, relativeDate } from "@/lib/format"
import { BookingStatusBadge, RequestStatusBadge } from "@/lib/meta"
import { dashboardQuery, useCatalog, useSession } from "@/lib/queries"
import { cn, plural, store } from "@/lib/utils"

export const Route = createFileRoute("/_app/")({
  loader: ({ context }) => context.queryClient.ensureQueryData(dashboardQuery),
  component: Home,
})

function Home() {
  const { data } = useSuspenseQuery(dashboardQuery)
  const { can } = useSession()
  const manage = can("equipment.manage")
  return (
    <Page title="Home" actions={<>
      <Button variant="outline" onClick={() => openRequest()}><MessageSquarePlus />New request</Button>
      {manage ? <Button onClick={openEquipmentForm}><Plus />Add equipment</Button> : <Button asChild><Link to="/scan"><ScanLine />Scan a label</Link></Button>}
    </>}>
      {manage ? <ManagerHome data={data} /> : <MemberHome data={data} />}
    </Page>
  )
}

function ManagerHome({ data }: { data: Dashboard }) {
  const { org, can } = useSession()
  const total = Object.values(data.counts).reduce((a, b) => a + b, 0)
  const { value, spend, mine } = data
  return (
    <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
      <Setup data={data} total={total} />
      <div className="grid min-w-0 grid-cols-1 gap-5">
        {total > 0 && <Panel className="p-5"><StatusBar counts={data.counts} broken={data.brokenOnShelf} /></Panel>}
        {total > 0 && <Attention items={data.attention} />}
        {spend && spend.active > 0 && (
          <Panel>
            <PanelHeader title="Software payments, next 12 months" action={<Link to="/subscriptions" className="text-[13px] text-muted-foreground hover:text-foreground">{money(spend.monthlyCents, org.currency, "round")} a month on average</Link>} />
            <div className="px-4 pb-4 pt-3"><SpendChart months={spend.months} currency={org.currency} />
              {spend.unconverted.length > 0 && <p className="mt-3 text-[13px] text-warn-text">Leaves out plans in {spend.unconverted.join(", ")}: there's no exchange rate for {spend.unconverted.length === 1 ? "it" : "them"} yet. <Link to="/settings/workspace" className="underline underline-offset-2">Set a rate</Link></p>}
            </div>
          </Panel>
        )}
        {data.activity.length > 0 && total > 0 && <Panel><PanelHeader title="Latest activity" action={can("people.view") && <Link to="/activity" className="text-[13px] text-muted-foreground hover:text-foreground">See all</Link>} /><div className="border-t p-4"><ActivityList entries={data.activity} /></div></Panel>}
      </div>
      <div className="grid min-w-0 grid-cols-1 gap-5">
        <MyEquipment data={data} compact />
        {total > 0 && <Panel>
          <PanelHeader title="Bookings, next two weeks" action={<Button variant="ghost" size="icon-sm" aria-label="New booking" onClick={() => openBooking()}><CalendarPlus /></Button>} />
          <Bookings list={data.upcomingBookings} empty="Nothing booked." />
        </Panel>}
        {mine.requests.length > 0 && <MyRequests data={data} />}
        {value && value.purchaseCents > 0 && (
          <Panel><PanelHeader title="Equipment value" /><div className="border-t p-4">
            <dl className="mb-5 grid grid-cols-2 gap-4"><div><dt className="text-[13px] text-muted-foreground">Paid</dt><dd className="mt-0.5 text-lg font-semibold tracking-tight">{money(value.purchaseCents, org.currency, "round")}</dd></div><div><dt className="text-[13px] text-muted-foreground" title="Straight-line, over each category's useful life">Worth now</dt><dd className="mt-0.5 text-lg font-semibold tracking-tight">{money(value.bookCents, org.currency, "round")}</dd></div></dl>
            <BarList rows={value.byCategory.filter((c) => c.cents > 0).map((c) => ({ name: c.name, value: c.cents, note: String(c.count) }))} format={(n) => money(n, org.currency, "round")} />
          </div></Panel>
        )}
        {spend && spend.byCategory.length > 1 && <Panel><PanelHeader title="Software by category, a year" /><div className="border-t p-4"><BarList rows={spend.byCategory.map((c) => ({ name: c.name, value: c.cents * 12 }))} format={(n) => money(n, org.currency, "round")} /></div></Panel>}
      </div>
    </div>
  )
}

const KIND: Record<AttentionItem["kind"], { icon: LucideIcon; label: string; tone: Tone }> = {
  overdue: { icon: Clock, label: "Overdue", tone: "danger" }, request: { icon: Inbox, label: "Request", tone: "info" }, trial: { icon: CreditCard, label: "Trial", tone: "warn" },
  renewal: { icon: CreditCard, label: "Renewal", tone: "neutral" }, service: { icon: Wrench, label: "Service", tone: "warn" }, warranty: { icon: ShieldAlert, label: "Warranty", tone: "neutral" },
}
function Attention({ items }: { items: AttentionItem[] }) {
  const [all, setAll] = useState(false)
  const shown = all ? items : items.slice(0, 7)
  return (
    <Panel>
      <PanelHeader title="Needs attention" count={items.length || undefined} />
      {!items.length ? <div className="flex items-center gap-2.5 border-t px-4 py-5 text-muted-foreground"><CircleCheck className="size-4.5 text-good" />Nothing's overdue, waiting or about to run out.</div> : (
        <ul className="border-t">
          {shown.map((a) => { const k = KIND[a.kind]; return (
            <li key={a.kind + a.id} className="border-b last:border-0">
              <Link to={a.link as LinkProps["to"]} className="flex items-center gap-3 px-4 py-2.5 hover:bg-muted/60">
                <Badge tone={k.tone} icon={<k.icon />} className="w-23 justify-start">{k.label}</Badge>
                <span className="min-w-0 flex-1 sm:flex sm:items-baseline sm:gap-3"><span className="block truncate font-medium">{a.title}</span><span className="block truncate text-[13px] text-muted-foreground">{a.detail}</span></span><ChevronRight className="size-4 shrink-0 text-muted-foreground" />
              </Link>
            </li>
          ) })}
          {items.length > 7 && <li><button type="button" onClick={() => setAll(!all)} className="w-full rounded-b-xl px-4 py-2.5 text-left text-[13px] font-medium text-muted-foreground hover:bg-muted/60 hover:text-foreground">{all ? "Show fewer" : `Show ${items.length - 7} more`}</button></li>}
        </ul>
      )}
    </Panel>
  )
}

function Bookings({ list, empty }: { list: BookingInfo[]; empty: string }) {
  const { member } = useCatalog()
  if (!list.length) return <p className="border-t px-4 py-5 text-muted-foreground">{empty}</p>
  return <ul className="border-t">{list.slice(0, 8).map((b) => (
    <li key={b.id} className="border-b last:border-0"><Link to="/bookings" search={{ id: b.id }} className="flex items-center gap-3 px-4 py-2.5 hover:bg-muted/60">
      <Avatar name={member.get(b.memberId ?? "")?.name ?? "?"} size="sm" /><span className="min-w-0 flex-1"><span className="block truncate font-medium">{b.title}</span><span className="block truncate text-[13px] text-muted-foreground">{formatRange(b.startsOn, b.endsOn)}, {plural(b.equipmentIds.length, "item")}</span></span>{b.status === "out" && <BookingStatusBadge status="out" />}
    </Link></li>
  ))}</ul>
}

function MyEquipment({ data, compact }: { data: Dashboard; compact?: boolean }) {
  const { today } = useSession()
  const { category } = useCatalog()
  const list = data.mine.equipment
  if (!list.length) return compact ? null : <Panel><Empty icon={<QrCode />} title="You don't have anything out" action={<Button asChild variant="outline"><Link to="/equipment" search={{ view: "available" }}>See what's available</Link></Button>}>Scan the label on something to take it with you.</Empty></Panel>
  return (
    <Panel>
      <PanelHeader title="With you" count={list.length} action={list.length > 1 && <Button variant="ghost" size="sm" onClick={() => openReturn(list)}>Return all</Button>} />
      <ul className="max-h-104 overflow-y-auto border-t scrollbar-thin">{list.map((e) => { const late = e.dueOn !== null && e.dueOn < today; return (
        <li key={e.id} className="relative flex items-center gap-3 border-b px-4 py-2.5 last:border-0 hover:bg-muted/60">
          <Thumb fileId={e.photoFileId} icon={category.get(e.categoryId ?? "")?.icon} />
          <div className="min-w-0 flex-1"><Link to="/equipment/$id" params={{ id: e.id }} className="block truncate font-medium after:absolute after:inset-0">{e.name}</Link><p className={cn("text-[13px] text-muted-foreground", late && "font-medium text-danger-text")}>{e.dueOn ? `${late ? "Was due" : "Due"} ${relativeDate(e.dueOn, today)}` : <AssetTag>{e.assetTag}</AssetTag>}</p></div>
          <Button variant="outline" size="sm" className="relative z-1" onClick={() => openReturn([e])}>Return</Button>
        </li>
      ) })}</ul>
    </Panel>
  )
}

const MyRequests = ({ data }: { data: Dashboard }) => (
  <Panel><PanelHeader title="Your requests" action={<Link to="/requests" className="text-[13px] text-muted-foreground hover:text-foreground">See all</Link>} />
    {data.mine.requests.length ? <ul className="border-t">{data.mine.requests.map((r) => <li key={r.id} className="border-b last:border-0"><Link to="/requests/$id" params={{ id: r.id }} className="flex items-center gap-3 px-4 py-2.5 hover:bg-muted/60"><span className="min-w-0 flex-1 truncate">{r.title}</span><RequestStatusBadge status={r.status} /></Link></li>)}</ul>
      : <p className="border-t px-4 py-5 text-muted-foreground">Nothing open.</p>}
  </Panel>
)

function MemberHome({ data }: { data: Dashboard }) {
  const tile = "flex flex-col gap-3 rounded-xl border bg-background p-4 text-left font-medium transition-colors hover:border-input hover:bg-muted/60 [&_svg]:size-5 [&_svg]:text-brand-text"
  return (
    <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
      <div className="grid min-w-0 grid-cols-1 gap-5">
        <div className="grid grid-cols-3 gap-3">
          <Link to="/scan" className={tile}><ScanLine />Scan a label</Link>
          <button type="button" className={tile} onClick={() => openBooking()}><CalendarClock />Book ahead</button>
          <button type="button" className={tile} onClick={() => openRequest()}><MessageSquarePlus />Report something</button>
        </div>
        <MyEquipment data={data} />
      </div>
      <div className="grid min-w-0 grid-cols-1 gap-5">
        <Panel><PanelHeader title="Your bookings" /><Bookings list={data.mine.bookings} empty="Nothing booked." /></Panel>
        <MyRequests data={data} />
      </div>
    </div>
  )
}

/** The first few things worth doing. It goes away once they're done, or when told to. */
function Setup({ data, total }: { data: Dashboard; total: number }) {
  const { org, can } = useSession()
  const { members } = useCatalog()
  const key = `setup.${org.id}`
  const [hidden, setHidden] = useState(() => store.get(key, false))
  const steps: { done: boolean; icon: LucideIcon; title: string; body: string; action: ReactNode }[] = [
    { done: total > 0, icon: PackagePlus, title: "Add your equipment", body: "One at a time, or all at once from a spreadsheet.", action: <><Button size="sm" onClick={openEquipmentForm}><Plus />Add an item</Button><Button size="sm" variant="outline" onClick={openImport}><Upload />Import</Button></> },
    { done: store.get(`printed.${org.id}`, false), icon: QrCode, title: "Print labels and stick them on", body: "Anyone who scans one can check the item out or report a problem.", action: <Button asChild size="sm" variant="outline"><Link to="/labels">Print labels</Link></Button> },
    ...(can("people.manage") ? [{ done: members.length > 1, icon: UserPlus, title: "Bring in your team", body: "Send an invitation, or a link you can paste in chat.", action: <Button size="sm" variant="outline" onClick={() => openPerson()}>Add a person</Button> }] : []),
    ...(can("subscriptions.manage") ? [{ done: (data.spend?.active ?? 0) > 0, icon: CreditCard, title: "Add the software you pay for", body: "See what it costs, and get told before it renews.", action: <Button size="sm" variant="outline" onClick={() => openSubscription()}>Add a subscription</Button> }] : []),
  ]
  const left = steps.filter((s) => !s.done)
  if (hidden || !left.length) return null
  return (
    <Panel className="lg:col-span-2">
      <PanelHeader title={<>Set up your workspace<span className="ml-2 font-normal text-muted-foreground">{left.length < steps.length && `${steps.length - left.length} of ${steps.length} done`}</span></>}
        action={total > 0 && <Button variant="ghost" size="icon-sm" aria-label="Hide setup" onClick={() => { store.set(key, true); setHidden(true) }}><X /></Button>} />
      <ol className="border-t">{left.map((s, i) => (
        <li key={s.title} className="flex flex-wrap items-center gap-x-4 gap-y-3 border-b px-4 py-3.5 last:border-0">
          <span className={cn("grid size-9 place-content-center rounded-full bg-foreground/5 text-muted-foreground", i === 0 && "bg-brand-soft text-brand-text")}><s.icon className="size-4.5" /></span>
          <div className="min-w-48 flex-1"><p className="font-medium">{s.title}</p><p className="text-[13px] text-muted-foreground">{s.body}</p></div>
          <div className="flex gap-2 max-sm:w-full max-sm:pl-13">{s.action}</div>
        </li>
      ))}</ol>
    </Panel>
  )
}
