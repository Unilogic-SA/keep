import { daysBetween } from "@shared/domain"
import type { AttentionItem, BookingInfo, Dashboard, EquipmentRow } from "@shared/types"
import { useQuery, useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute, Link, type LinkProps } from "@tanstack/react-router"
import { cn } from "cn"
import {
  CalendarClockIcon, CalendarPlusIcon, ChevronRightIcon, CircleCheckIcon, ClockIcon, CreditCardIcon, InboxIcon, type LucideIcon, MessageSquarePlusIcon, PackageIcon, PackagePlusIcon, PaletteIcon, PlusIcon,
  QrCodeIcon, ScanLineIcon, SearchIcon, ShieldAlertIcon, SquareArrowOutUpRightIcon, Undo2Icon, UploadIcon, UserPlusIcon, WrenchIcon, XIcon,
} from "lucide-react"
import { type ReactNode, useMemo, useState } from "react"
import { Burst, useFirstVisit } from "@/components/delight"
import { EmptyState } from "@/components/empty-state"
import { Page } from "@/components/page"
import { PersonAvatar, personColours } from "@/components/person"
import { Quiet, Row, Rows, RowText, Section, SeeAll, wholeRow } from "@/components/section"
import { Tip } from "@/components/tip"
import { Button } from "@/components/ui/button"
import { Kbd, KbdGroup } from "@/components/ui/kbd"
import { openBooking } from "@/features/booking-form"
import { openAssignTo, openHandOut, openReturn, openTakeBack } from "@/features/custody"
import { HoldingRows } from "@/features/holding"
import { openImport } from "@/features/import-dialog"
import { openEquipmentForm, openPalette } from "@/features/palette"
import { openPerson, openStarter } from "@/features/person-form"
import { openRepair } from "@/features/repair-form"
import { openRequest } from "@/features/request-form"
import { isMac } from "@/features/shell"
import { openSubscription } from "@/features/subscription-form"
import { formatDate, formatRange, relativeDate } from "@/lib/format"
import { BookingStatusBadge, CategoryIcon, RequestStatusBadge } from "@/lib/meta"
import { dashboardQuery, equipmentQuery, maintenanceQuery, useCatalog, useSession } from "@/lib/queries"
import { plural, store } from "@/lib/utils"

export const Route = createFileRoute("/_app/")({
  loader: ({ context }) => Promise.all([context.queryClient.ensureQueryData(dashboardQuery), context.queryClient.ensureQueryData(equipmentQuery)]),
  component: Home,
})

const COLUMNS = "grid grid-cols-1 items-start gap-4 @4xl/page:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]"
const COLUMN = "flex min-w-0 flex-col gap-4"

function Home() {
  const { data } = useSuspenseQuery(dashboardQuery)
  const { me, org, member, today, can } = useSession()
  const hour = new Date().getHours()
  const first = useFirstVisit()
  const you = me.user.name.split(" ")[0]
  // Whoever set the workspace up is new to Keep. Whoever was invited is joining a company they know.
  const hello = first ? `Welcome to ${member.role === "owner" ? "Keep" : org.name}, ${you}` : `Good ${hour < 12 ? "morning" : hour < 18 ? "afternoon" : "evening"}, ${you}`
  const colours = useMemo(() => ["var(--primary)", ...personColours(me.user.name)], [me.user.name])
  const manage = can("equipment.manage")
  return (
    <Page title="Home" heading={
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          {first && <span className="relative shrink-0"><Burst colours={colours} /><PersonAvatar name={me.user.name} size="lg" className="animate-in duration-300 zoom-in-50 fade-in-0" /></span>}
          <div className="min-w-0"><h1 className="text-xl font-semibold tracking-tight">{hello}</h1>
          <p className="text-muted-foreground">{new Intl.DateTimeFormat("en", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${today}T00:00:00Z`))}</p></div>
        </div>
        {/* "Who has the drone?" is the question asked most, so the answer starts here. */}
        <Button variant="outline" size="lg" onClick={openPalette} className="w-full justify-start pr-2 font-normal text-muted-foreground sm:w-80">
          <SearchIcon data-icon="inline-start" />Find a person or an asset<KbdGroup className="ml-auto max-sm:hidden"><Kbd>{isMac ? "⌘" : "Ctrl"}</Kbd><Kbd>K</Kbd></KbdGroup>
        </Button>
      </div>
    }>
      {manage ? <ManagerHome data={data} /> : <MemberHome data={data} />}
    </Page>
  )
}

function Action({ icon: Icon, title, children, onClick }: { icon: LucideIcon; title: string; children: ReactNode; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="group flex min-w-0 items-center gap-3 rounded-xl bg-card p-3 text-left sm:items-start sm:p-4 ring-1 ring-foreground/10 transition-[background-color,box-shadow] outline-none hover:bg-muted/50 hover:ring-foreground/20 focus-visible:ring-3 focus-visible:ring-ring/50">
      <span className="grid size-9 shrink-0 place-content-center rounded-lg bg-muted transition-colors group-hover:bg-primary group-hover:text-primary-foreground"><Icon className="size-4.5" /></span>
      <span className="min-w-0"><span className="block font-medium max-sm:text-[13px] max-sm:leading-snug">{title}</span><span className="block text-muted-foreground max-sm:hidden">{children}</span></span>
    </button>
  )
}

function ManagerHome({ data }: { data: Dashboard }) {
  const { can, today } = useSession()
  const { data: equipment = [] } = useQuery(equipmentQuery)
  const stock = equipment.filter((e) => e.status === "available" && e.condition !== "broken")
  const lent = equipment.filter((e) => e.status === "out" && e.dueOn).sort((a, b) => a.dueOn!.localeCompare(b.dueOn!))
  const held = equipment.filter((e) => e.status === "out").length
  // Nothing to hand out, take back or fix until there's something on the books.
  const empty = equipment.length === 0
  return (
    <>
      {empty && <Setup data={data} total={equipment.length} />}
      {!empty && (
        <section aria-label="Quick actions" className="grid grid-cols-2 gap-3 max-sm:auto-rows-fr @3xl/page:grid-cols-3">
          <Action icon={SquareArrowOutUpRightIcon} title="Hand something out" onClick={openHandOut}>{stock.length} in stock, ready to go</Action>
          {can("people.manage") && <Action icon={UserPlusIcon} title="Set up a new starter" onClick={() => openStarter(openAssignTo)}>Add them and give them their kit</Action>}
          <Action icon={PackagePlusIcon} title="Add something new" onClick={openEquipmentForm}>Just bought it? Record it and hand it over</Action>
          <Action icon={Undo2Icon} title="Take something back" onClick={openTakeBack}>{plural(held, "asset")} out with people</Action>
          <Action icon={WrenchIcon} title="Send for repair" onClick={() => openRepair()}>Something broken or due a service</Action>
          <Action icon={CalendarPlusIcon} title="Book for a shoot" onClick={() => openBooking()}>Reserve gear for a few days</Action>
        </section>
      )}
      {!empty && (
        <div className={COLUMNS}>
          <div className={COLUMN}>
            <ToDo items={data.attention} />
            <ComingBack lent={lent} today={today} />
          </div>
          <div className={COLUMN}>
            <InStock stock={stock} />
            <Section flush title="Coming up" description="Bookings in the next two weeks" action={<Tip label="New booking"><Button variant="ghost" size="icon-sm" aria-label="New booking" onClick={() => openBooking()}><CalendarPlusIcon /></Button></Tip>}>
              <Bookings list={data.upcomingBookings} />
            </Section>
            {/* Leftover setup sits out of the way once the day's work has something in it. */}
            <Setup data={data} total={equipment.length} />
          </div>
        </div>
      )}
    </>
  )
}

const KIND: Record<AttentionItem["kind"], { icon: LucideIcon; label: string; className: string }> = {
  overdue: { icon: ClockIcon, label: "Overdue", className: "text-destructive" }, starter: { icon: UserPlusIcon, label: "New starter", className: "text-info" },
  request: { icon: InboxIcon, label: "Request", className: "text-info" }, trial: { icon: CreditCardIcon, label: "Trial ending", className: "text-warning" },
  renewal: { icon: CreditCardIcon, label: "Renewal", className: "text-muted-foreground" }, service: { icon: WrenchIcon, label: "Service", className: "text-warning" }, warranty: { icon: ShieldAlertIcon, label: "Warranty", className: "text-muted-foreground" },
}

/** The one thing to do about it, where there is one, so it can be done from here. */
function step(a: AttentionItem): { label: string; run: () => void } | null {
  if (a.kind === "overdue") return { label: "Return", run: () => openReturn([{ id: a.id, name: a.title }]) }
  if (a.kind === "starter") return { label: "Choose kit", run: () => openAssignTo({ id: a.id, name: a.title }) }
  if (a.kind === "service") return { label: "Book it in", run: () => openRepair({ equipmentId: a.id }) }
  return null
}

function ToDo({ items }: { items: AttentionItem[] }) {
  const [all, setAll] = useState(false)
  const shown = all ? items : items.slice(0, 6)
  return (
    <Section flush title="To do" count={items.length || undefined}>
      {!items.length ? <Quiet><span className="flex items-center gap-2.5"><CircleCheckIcon className="size-4 text-success" />Nothing's overdue, waiting or about to run out.</span></Quiet> : (
        <Rows>
          {shown.map((a) => {
            const k = KIND[a.kind], next = step(a)
            return (
              <li key={a.kind + a.id} className="relative transition-colors hover:bg-muted/50">
                <Row>
                  <k.icon role="img" aria-label={k.label} className={cn("size-4 shrink-0", k.className)} />
                  {/* The whole line opens it; the button on the right does it. */}
                  <RowText title={<Link to={a.link as LinkProps["to"]} className="outline-none after:absolute after:inset-0 focus-visible:underline">{a.title}</Link>}>{a.detail}</RowText>
                  {next ? <Button variant="outline" size="sm" className="relative" onClick={next.run}>{next.label}</Button> : <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" />}
                </Row>
              </li>
            )
          })}
          {items.length > 6 && <li className="p-1.5"><Button variant="ghost" size="sm" className="w-full text-muted-foreground" onClick={() => setAll(!all)}>{all ? "Show fewer" : `Show ${items.length - 6} more`}</Button></li>}
        </Rows>
      )}
    </Section>
  )
}

/** Everything that's expected back: loans from people, and whatever is away being fixed. */
function ComingBack({ lent, today }: { lent: EquipmentRow[]; today: string }) {
  const { member } = useCatalog()
  const { data: jobs = [] } = useQuery(maintenanceQuery)
  const away = jobs.filter((j) => j.status === "in_progress")
  if (!lent.length && !away.length) return null
  return (
    <Section flush title="Coming back" count={lent.length + away.length} description="On loan, or away being fixed" action={<SeeAll to="/assets" search={{ view: "loan" }}>All loans</SeeAll>}>
      <Rows>
        {lent.slice(0, 6).map((e) => {
          const who = member.get(e.holderId ?? "")?.name ?? "Someone"
          const late = e.dueOn! < today
          return (
            <li key={e.id}><Row>
              <PersonAvatar name={who} />
              <RowText title={<Link to="/assets/$id" params={{ id: e.id }} className={wholeRow}>{e.name}</Link>}>{who}, <span className={cn(late && "text-destructive")}>{late ? "was due" : "due"} {daysBetween(today, e.dueOn!) > 31 ? formatDate(e.dueOn!) : relativeDate(e.dueOn!, today)}</span></RowText>
              <Button variant="outline" size="sm" onClick={() => openReturn([e], who.split(" ")[0])}>Return</Button>
            </Row></li>
          )
        })}
        {away.map((j) => (
          <li key={j.id}><Row>
            <span className="grid size-8 shrink-0 place-content-center rounded-full bg-muted"><WrenchIcon className="size-4 text-muted-foreground" /></span>
            <RowText title={<Link to="/assets/$id" params={{ id: j.equipmentId }} className={wholeRow}>{j.equipmentName}</Link>}>{[j.vendor ?? j.title, j.dueOn && `ready ${formatDate(j.dueOn)}`].filter(Boolean).join(", ")}</RowText>
            <Button variant="outline" size="sm" onClick={() => openRepair({ job: j, finish: true })}>Finish</Button>
          </Row></li>
        ))}
      </Rows>
    </Section>
  )
}

/** What could be handed to someone today. */
function InStock({ stock }: { stock: EquipmentRow[] }) {
  const { category } = useCatalog()
  const groups = new Map<string, number>()
  for (const e of stock) groups.set(e.categoryId ?? "", (groups.get(e.categoryId ?? "") ?? 0) + 1)
  const rows = [...groups].sort((a, b) => b[1] - a[1])
  return (
    <Section flush title="In stock" count={stock.length || undefined} action={<SeeAll to="/assets" search={{ view: "available" }} />}>
      {!rows.length ? <Quiet>Everything is with someone.</Quiet> : (
        <Rows>
          {rows.slice(0, 6).map(([id, n]) => {
            const c = category.get(id)
            return (
              <li key={id}><Row asChild>
                <Link to="/assets" search={{ view: "available", category: id || undefined }}>
                  <CategoryIcon icon={c?.icon} /><span className="min-w-0 flex-1 truncate">{c?.name ?? "No category"}</span>
                  <span className="text-muted-foreground tabular-nums">{n}</span><ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" />
                </Link>
              </Row></li>
            )
          })}
        </Rows>
      )}
    </Section>
  )
}

function Bookings({ list }: { list: BookingInfo[] }) {
  const { member } = useCatalog()
  const { member: me } = useSession()
  if (!list.length) return <Quiet>Nothing booked.</Quiet>
  return (
    <Rows>
      {list.slice(0, 5).map((b) => (
        <li key={b.id}>
          <Row asChild><Link to="/bookings" search={{ id: b.id }}>
            <PersonAvatar name={member.get(b.memberId ?? "")?.name ?? "?"} />
            <RowText title={b.title}>{b.memberId !== me.id && `${member.get(b.memberId ?? "")?.name.split(" ")[0] ?? "Someone who left"}, `}{formatRange(b.startsOn, b.endsOn)}, {plural(b.equipmentIds.length, "asset")}</RowText>{b.status === "out" && <BookingStatusBadge status="out" />}
          </Link></Row>
        </li>
      ))}
    </Rows>
  )
}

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
        <Section flush title="Your requests" action={<SeeAll to="/requests" />}>
          {data.mine.requests.length ? <Rows>{data.mine.requests.map((r) => <li key={r.id}><Row asChild><Link to="/requests/$id" params={{ id: r.id }}><span className="min-w-0 flex-1 truncate">{r.title}</span><RequestStatusBadge status={r.status} /></Link></Row></li>)}</Rows> : <Quiet>Nothing open.</Quiet>}
        </Section>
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
    ...(can("subscriptions.manage") ? [{ done: (data.spend?.active ?? 0) > 0, icon: CreditCardIcon, title: "Add the software you pay for", body: "Get told before it renews.", action: <Button size="sm" variant="outline" onClick={() => openSubscription()}>Add a subscription</Button> }] : []),
  ]
  const left = steps.filter((s) => !s.done)
  // Once there are assets and people, the everyday actions matter more than the leftovers.
  if (hidden || !left.length) return null
  return (
    <Section flush title="Set up your workspace" description={left.length < steps.length && `${steps.length - left.length} of ${steps.length} done`}
      action={total > 0 && <Button variant="ghost" size="icon-sm" aria-label="Hide setup" onClick={() => { store.set(key, true); setHidden(true) }}><XIcon /></Button>}>
      <Rows>
        {left.map((s) => (
          <li key={s.title}>
            <Row className="flex-wrap py-3">
              <span className="grid size-9 shrink-0 place-content-center rounded-lg bg-muted"><s.icon className="size-4" /></span>
              <span className="min-w-44 flex-1"><span className="block font-medium">{s.title}</span><span className="block text-muted-foreground">{s.body}</span></span>
              <span className="flex gap-2 max-sm:pl-12">{s.action}</span>
            </Row>
          </li>
        ))}
      </Rows>
    </Section>
  )
}
