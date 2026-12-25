import type { AttentionItem, BookingInfo, Dashboard } from "@shared/types"
import { useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute, Link, type LinkProps } from "@tanstack/react-router"
import { cn } from "cn"
import {
  CalendarClockIcon, CalendarPlusIcon, ChevronRightIcon, CircleCheckIcon, ClockIcon, CreditCardIcon, InboxIcon, type LucideIcon, MessageSquarePlusIcon, PackageIcon, PackagePlusIcon, PaletteIcon, PlusIcon,
  QrCodeIcon, ScanLineIcon, ShieldAlertIcon, UploadIcon, UserPlusIcon, WrenchIcon, XIcon,
} from "lucide-react"
import { type ReactNode, useState } from "react"
import { EmptyState } from "@/components/empty-state"
import { Page } from "@/components/page"
import { PersonAvatar } from "@/components/person"
import { Quiet, Row, Rows, RowText, Section, SeeAll } from "@/components/section"
import { Tip } from "@/components/tip"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardAction, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Progress } from "@/components/ui/progress"
import { ActivityList } from "@/features/activity"
import { openBooking } from "@/features/booking-form"
import { BarList, SpendChart } from "@/features/charts"
import { HoldingRows } from "@/features/holding"
import { openImport } from "@/features/import-dialog"
import { openEquipmentForm } from "@/features/palette"
import { openPerson } from "@/features/person-form"
import { openRequest } from "@/features/request-form"
import { openSubscription } from "@/features/subscription-form"
import { formatRange, money } from "@/lib/format"
import { BookingStatusBadge, RequestStatusBadge } from "@/lib/meta"
import { dashboardQuery, useCatalog, useSession } from "@/lib/queries"
import { plural, store } from "@/lib/utils"

export const Route = createFileRoute("/_app/")({
  loader: ({ context }) => context.queryClient.ensureQueryData(dashboardQuery),
  component: Home,
})

const COLUMNS = "grid grid-cols-1 items-start gap-4 @4xl/page:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]"
const COLUMN = "flex min-w-0 flex-col gap-4"

function Home() {
  const { data } = useSuspenseQuery(dashboardQuery)
  const { me, can } = useSession()
  const hour = new Date().getHours()
  const hello = `Good ${hour < 12 ? "morning" : hour < 18 ? "afternoon" : "evening"}, ${me.user.name.split(" ")[0]}`
  const manage = can("equipment.manage")
  return (
    <Page title="Home" heading={
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold tracking-tight">{hello}</h1>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => openRequest()}><MessageSquarePlusIcon data-icon="inline-start" />New request</Button>
          {manage && <Button onClick={openEquipmentForm}><PlusIcon data-icon="inline-start" />Add an asset</Button>}
        </div>
      </div>
    }>
      {manage ? <ManagerHome data={data} /> : <MemberHome data={data} />}
    </Page>
  )
}

function Stat({ label, value, badge, children, to, search }: { label: string; value: string; badge?: ReactNode; children: ReactNode } & Pick<LinkProps, "to" | "search">) {
  return (
    <Card className="relative gap-3 transition-colors hover:bg-muted/40">
      <CardHeader>
        <CardDescription><Link to={to} search={search} className="outline-none after:absolute after:inset-0 after:rounded-xl focus-visible:after:ring-3 focus-visible:after:ring-ring/50">{label}</Link></CardDescription>
        <CardTitle className="text-2xl font-semibold tracking-tight tabular-nums">{value}</CardTitle>
        {badge && <CardAction>{badge}</CardAction>}
      </CardHeader>
      <CardFooter className="mt-auto border-0 bg-transparent pt-0 text-muted-foreground">{children}</CardFooter>
    </Card>
  )
}

function ManagerHome({ data }: { data: Dashboard }) {
  const { org, can } = useSession()
  const { counts, value, spend, mine, people } = data
  const total = Object.values(counts).reduce((a, b) => a + b, 0)
  const overdue = data.attention.filter((a) => a.kind === "overdue").length
  const ready = counts.available - data.brokenOnShelf
  return (
    <>
      <Setup data={data} total={total} />
      {total > 0 && people && (
        <div className="grid grid-cols-2 gap-3 @5xl/page:grid-cols-4 sm:gap-4">
          <Stat label="With people" value={counts.out.toLocaleString()} to="/people" search={{}}>
            <span className="flex w-full flex-col gap-2"><Progress value={people.total ? (people.equipped / people.total) * 100 : 0} aria-label="People with assets" /><span>{people.equipped} of {plural(people.total, "person", "people")} {people.equipped === 1 ? "has" : "have"} assets</span></span>
          </Stat>
          <Stat label="Ready to hand out" value={ready.toLocaleString()} to="/assets" search={{ view: "available" }}>
            {counts.repair + data.brokenOnShelf > 0 ? `${counts.repair + data.brokenOnShelf} more broken or in repair` : "Everything in stock works"}
          </Stat>
          <Stat label="On loan" value={data.lent.toLocaleString()} to="/assets" search={{ view: overdue ? "overdue" : "loan" }} badge={overdue > 0 && <Badge variant="destructive"><ClockIcon />{overdue} overdue</Badge>}>
            {data.lent ? (overdue ? "Some should be back by now" : "All on time") : "Nothing has to come back"}
          </Stat>
          {value && <Stat label="Worth today" value={money(value.bookCents, org.currency, "compact")} to="/assets" search={{}}>Bought for {money(value.purchaseCents, org.currency, "compact")}</Stat>}
        </div>
      )}
      <div className={COLUMNS}>
        <div className={COLUMN}>
          {people && total > 0 && <Holders people={people} />}
          {spend && spend.active > 0 && (
            <Section title="Software payments" description={`Next 12 months, ${money(spend.monthlyCents, org.currency, "round")} a month on average`} action={<SeeAll to="/subscriptions" />}>
              <SpendChart months={spend.months} currency={org.currency} />
              {spend.unconverted.length > 0 && <p className="mt-3 text-muted-foreground">Leaves out plans in {spend.unconverted.join(", ")}: there's no exchange rate for {spend.unconverted.length === 1 ? "it" : "them"} yet. <Link to="/settings/subscriptions" className="text-foreground underline underline-offset-4">Set a rate</Link></p>}
            </Section>
          )}
          {data.activity.length > 0 && total > 0 && <Section title="Latest activity" action={can("people.view") && <SeeAll to="/activity" />}><ActivityList entries={data.activity.slice(0, 8)} /></Section>}
        </div>
        <div className={COLUMN}>
          {total > 0 && <Attention items={data.attention} />}
          {mine.equipment.length > 0 && <Section flush title="With you" count={mine.equipment.length}><div className="max-h-96 scrollbar-thin overflow-y-auto"><HoldingRows items={mine.equipment} /></div></Section>}
          {mine.requests.length > 0 && <MyRequests data={data} />}
          {total > 0 && (
            <Section flush title="Bookings" description="Next two weeks" action={<Tip label="New booking"><Button variant="ghost" size="icon-sm" aria-label="New booking" onClick={() => openBooking()}><CalendarPlusIcon /></Button></Tip>}>
              <Bookings list={data.upcomingBookings} />
            </Section>
          )}
          {value && value.purchaseCents > 0 && (
            <Section title="Value by category" description="What you paid">
              <BarList rows={value.byCategory.filter((c) => c.cents > 0).map((c) => ({ name: c.name, value: c.cents, note: String(c.count) }))} format={(n) => money(n, org.currency, "round")} />
            </Section>
          )}
        </div>
      </div>
    </>
  )
}

function Holders({ people }: { people: NonNullable<Dashboard["people"]> }) {
  const { org } = useSession()
  if (!people.holders.length) {
    return <Section title="People and their assets"><EmptyState className="py-6" icon={<UserPlusIcon />} title="Nobody has anything yet" action={<Button asChild variant="outline"><Link to="/people">Go to people</Link></Button>}>Open someone's page and assign the laptop, phone and anything else that's with them.</EmptyState></Section>
  }
  return (
    <Section flush title="People and their assets" action={<SeeAll to="/people" />}>
      <Rows>
        {people.holders.map((p) => (
          <li key={p.id}>
            <Row asChild>
              <Link to="/people/$id" params={{ id: p.id }}>
                <PersonAvatar name={p.name} />
                <RowText title={p.name}>{p.preview.join(", ")}{p.holding > p.preview.length && ` and ${p.holding - p.preview.length} more`}</RowText>
                {p.overdue > 0 && <Badge variant="destructive" className="max-sm:hidden"><ClockIcon />{p.overdue} overdue</Badge>}
                <span className="shrink-0 text-right tabular-nums"><span className="block font-medium">{plural(p.holding, "asset")}</span>{p.valueCents > 0 && <span className="block text-muted-foreground">{money(p.valueCents, org.currency, "round")}</span>}</span>
                <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" />
              </Link>
            </Row>
          </li>
        ))}
      </Rows>
    </Section>
  )
}

const KIND: Record<AttentionItem["kind"], { icon: LucideIcon; label: string; className: string }> = {
  overdue: { icon: ClockIcon, label: "Overdue", className: "text-destructive" }, request: { icon: InboxIcon, label: "Request", className: "text-info" }, trial: { icon: CreditCardIcon, label: "Trial ending", className: "text-warning" },
  renewal: { icon: CreditCardIcon, label: "Renewal", className: "text-muted-foreground" }, service: { icon: WrenchIcon, label: "Service", className: "text-warning" }, warranty: { icon: ShieldAlertIcon, label: "Warranty", className: "text-muted-foreground" },
}
function Attention({ items }: { items: AttentionItem[] }) {
  const [all, setAll] = useState(false)
  const shown = all ? items : items.slice(0, 6)
  return (
    <Section flush title="Needs attention" count={items.length || undefined}>
      {!items.length ? <Quiet><span className="flex items-center gap-2.5"><CircleCheckIcon className="size-4 text-success" />Nothing's overdue, waiting or about to run out.</span></Quiet> : (
        <Rows>
          {shown.map((a) => { const k = KIND[a.kind]; return (
            <li key={a.kind + a.id}>
              <Row asChild>
                <Link to={a.link as LinkProps["to"]}>
                  <k.icon role="img" aria-label={k.label} className={cn("size-4 shrink-0", k.className)} />
                  <RowText title={a.title}>{a.detail}</RowText><ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" />
                </Link>
              </Row>
            </li>
          ) })}
          {items.length > 6 && <li className="p-1.5"><Button variant="ghost" size="sm" className="w-full text-muted-foreground" onClick={() => setAll(!all)}>{all ? "Show fewer" : `Show ${items.length - 6} more`}</Button></li>}
        </Rows>
      )}
    </Section>
  )
}

function Bookings({ list }: { list: BookingInfo[] }) {
  const { member } = useCatalog()
  if (!list.length) return <Quiet>Nothing booked.</Quiet>
  return (
    <Rows>
      {list.slice(0, 6).map((b) => (
        <li key={b.id}>
          <Row asChild><Link to="/bookings" search={{ id: b.id }}>
            <PersonAvatar name={member.get(b.memberId ?? "")?.name ?? "?"} />
            <RowText title={b.title}>{formatRange(b.startsOn, b.endsOn)}, {plural(b.equipmentIds.length, "asset")}</RowText>{b.status === "out" && <BookingStatusBadge status="out" />}
          </Link></Row>
        </li>
      ))}
    </Rows>
  )
}

const MyRequests = ({ data }: { data: Dashboard }) => (
  <Section flush title="Your requests" action={<SeeAll to="/requests" />}>
    {data.mine.requests.length ? <Rows>{data.mine.requests.map((r) => <li key={r.id}><Row asChild><Link to="/requests/$id" params={{ id: r.id }}><span className="min-w-0 flex-1 truncate">{r.title}</span><RequestStatusBadge status={r.status} /></Link></Row></li>)}</Rows> : <Quiet>Nothing open.</Quiet>}
  </Section>
)

function MemberHome({ data }: { data: Dashboard }) {
  const list = data.mine.equipment
  return (
    <div className={COLUMNS}>
      <div className={COLUMN}>
        <Section flush title="Your assets" count={list.length || undefined}>
          {list.length ? <HoldingRows items={list} /> : <EmptyState className="py-10" icon={<PackageIcon />} title="Nothing's with you yet" action={<Button asChild variant="outline"><Link to="/assets" search={{ view: "available" }}>See what you can borrow</Link></Button>}>Your laptop, phone and anything else you're given shows up here.</EmptyState>}
        </Section>
        <div className="grid gap-3 @xl/page:grid-cols-3">
          <Button asChild variant="outline" size="lg"><Link to="/scan"><ScanLineIcon data-icon="inline-start" />Scan a label</Link></Button>
          <Button variant="outline" size="lg" onClick={() => openBooking()}><CalendarClockIcon data-icon="inline-start" />Book something</Button>
          <Button variant="outline" size="lg" onClick={() => openRequest()}><MessageSquarePlusIcon data-icon="inline-start" />Report a problem</Button>
        </div>
      </div>
      <div className={COLUMN}>
        <Section flush title="Your bookings"><Bookings list={data.mine.bookings} /></Section>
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
    { done: total > 0, icon: PackagePlusIcon, title: "Add your assets", body: "One at a time, or all at once from a spreadsheet.", action: <><Button size="sm" onClick={openEquipmentForm}><PlusIcon data-icon="inline-start" />Add an asset</Button><Button size="sm" variant="outline" onClick={openImport}><UploadIcon data-icon="inline-start" />Import</Button></> },
    ...(can("people.manage") ? [{ done: members.length > 1, icon: UserPlusIcon, title: "Bring in your team", body: "Add everyone who has something of yours. They don't need to sign in.", action: <Button size="sm" variant="outline" onClick={() => openPerson()}>Add a person</Button> }] : []),
    { done: store.get(`printed.${org.id}`, false), icon: QrCodeIcon, title: "Print labels and stick them on", body: "Anyone who scans one can see whose it is or report a problem.", action: <Button asChild size="sm" variant="outline"><Link to="/labels">Print labels</Link></Button> },
    ...(can("workspace.manage") ? [{ done: Boolean(org.logoFileId || org.settings.accent), icon: PaletteIcon, title: "Make it yours", body: "Your logo and colour, everywhere your team looks.", action: <Button asChild size="sm" variant="outline"><Link to="/settings/branding">Add your logo</Link></Button> }] : []),
    ...(can("subscriptions.manage") ? [{ done: (data.spend?.active ?? 0) > 0, icon: CreditCardIcon, title: "Add the software you pay for", body: "See what it costs, and get told before it renews.", action: <Button size="sm" variant="outline" onClick={() => openSubscription()}>Add a subscription</Button> }] : []),
  ]
  const left = steps.filter((s) => !s.done)
  if (hidden || !left.length) return null
  return (
    <Section flush title="Set up your workspace" description={left.length < steps.length && `${steps.length - left.length} of ${steps.length} done`}
      action={total > 0 && <Button variant="ghost" size="icon-sm" aria-label="Hide setup" onClick={() => { store.set(key, true); setHidden(true) }}><XIcon /></Button>}>
      <Rows>
        {left.map((s) => (
          <li key={s.title}>
            <Row className="flex-wrap py-3">
              <span className="grid size-9 shrink-0 place-content-center rounded-lg bg-muted"><s.icon className="size-4" /></span>
              <span className="min-w-52 flex-1"><span className="block font-medium">{s.title}</span><span className="block text-muted-foreground">{s.body}</span></span>
              <span className="flex gap-2 max-sm:pl-12">{s.action}</span>
            </Row>
          </li>
        ))}
      </Rows>
    </Section>
  )
}
