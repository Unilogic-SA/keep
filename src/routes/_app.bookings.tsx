import { addDays, daysBetween } from "@shared/domain"
import type { BookingInfo, EquipmentRow } from "@shared/types"
import { useQuery } from "@tanstack/react-query"
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router"
import { cn } from "cn"
import { CalendarRangeIcon, ChevronLeftIcon, ChevronRightIcon, ClockIcon, GanttChartIcon, ListIcon, PlusIcon } from "lucide-react"
import { useMemo, useState } from "react"
import { BusyButton } from "@/components/busy-button"
import { confirm, SidePanel } from "@/components/dialogs"
import { EmptyState } from "@/components/empty-state"
import { Choice } from "@/components/form"
import { Page } from "@/components/page"
import { PersonAvatar } from "@/components/person"
import { Facts, Row, Rows, RowText, Section, wholeRow } from "@/components/section"
import { Thumb } from "@/components/thumb"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { ButtonGroup } from "@/components/ui/button-group"
import { Card } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { openBooking } from "@/features/booking-form"
import { formatDate, formatRange } from "@/lib/format"
import { AssetStatusBadge, BookingStatusBadge } from "@/lib/meta"
import { useIsMobile } from "@/hooks/use-mobile"
import { bookingsQuery, useAct, useCatalog, useEquipment, useSession } from "@/lib/queries"
import { strings } from "@/lib/search"
import { plural, store } from "@/lib/utils"

export const Route = createFileRoute("/_app/bookings")({ validateSearch: strings("id"), component: Bookings })

const weekday = new Intl.DateTimeFormat(undefined, { weekday: "short", timeZone: "UTC" })
const utc = (iso: string) => new Date(`${iso}T00:00:00Z`)
const isWeekend = (iso: string) => [0, 6].includes(utc(iso).getUTCDay())
const monday = (iso: string) => addDays(iso, -((utc(iso).getUTCDay() + 6) % 7))

function Bookings() {
  const { id } = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  const { today, member, can } = useSession()
  const [mode, setMode] = useState<"timeline" | "list">(() => store.get("bookings", innerWidth < 768 ? "list" : "timeline"))
  // Three weeks fit side by side on a desktop, about a week on a phone, so there it starts from today.
  const now = useIsMobile() ? today : monday(today)
  const [start, setStart] = useState(now)
  const [mine, setMine] = useState(false)
  const days = 21
  const listFrom = addDays(today, -30)
  const from = mode === "timeline" ? start : listFrom
  const to = mode === "timeline" ? addDays(start, days - 1) : addDays(today, 365)
  const { data, isPending } = useQuery({ ...bookingsQuery(from, to), placeholderData: (old) => old })
  const { data: linked } = useQuery({ ...bookingsQuery("2020-01-01", "2100-01-01"), enabled: Boolean(id) && Boolean(data) && !data?.some((b) => b.id === id) })
  const list = useMemo(() => (data ?? []).filter((b) => !mine || b.memberId === member.id), [data, mine, member.id])
  const open = (bookingId: string | undefined) => navigate({ search: { id: bookingId }, replace: true })
  const current = [...(data ?? []), ...(linked ?? [])].find((b) => b.id === id)

  return (
    <Page title="Bookings"
      tabs={<div className="flex flex-wrap items-center gap-2 max-md:contents max-md:*:nth-[n+2]:order-2">
        <Choice label="View" value={mode} onChange={(m) => { setMode(m); store.set("bookings", m) }} options={[{ value: "timeline", label: "Timeline", icon: <GanttChartIcon /> }, { value: "list", label: "List", icon: <ListIcon /> }]} />
        {can("bookings.manage") && <Choice label="Whose" value={mine ? "mine" : "all"} onChange={(v) => setMine(v === "mine")} options={[{ value: "all", label: "Everyone" }, { value: "mine", label: "Mine" }]} />}
        {mode === "timeline" && <>
          <ButtonGroup>
            <Button variant="outline" size="icon" aria-label="Earlier" onClick={() => setStart(addDays(start, -7))}><ChevronLeftIcon /></Button>
            <Button variant="outline" onClick={() => setStart(now)}>Today</Button>
            <Button variant="outline" size="icon" aria-label="Later" onClick={() => setStart(addDays(start, 7))}><ChevronRightIcon /></Button>
          </ButtonGroup>
          <span className="text-muted-foreground max-sm:hidden">{formatRange(start, to)}</span>
        </>}
      </div>}
      actions={<Button onClick={() => openBooking()}><PlusIcon data-icon="inline-start" />New booking</Button>}>
      {isPending ? <div className="flex flex-col gap-2">{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-11" />)}</div>
        : mode === "timeline" ? <Timeline start={start} days={days} bookings={list.filter((b) => b.status !== "cancelled" && b.status !== "returned")} mine={mine} onOpen={open} />
        : <BookingList list={list} onOpen={open} />}
      {current && <BookingDetail booking={current} close={() => open(undefined)} />}
    </Page>
  )
}

const NOTHING = "For a shoot, a pitch or a trip. Book something ahead and nobody else can take it on those days."

type Bar = { key: string; from: string; to: string; label: string; tone: "booked" | "out" | "late"; bookingId?: string; note: string }

/** One row per item, one column per day. Shows what's booked, and what's already out with someone. */
function Timeline({ start, days, bookings, mine, onOpen }: { start: string; days: number; bookings: BookingInfo[]; mine: boolean; onOpen: (id: string) => void }) {
  const { today, member } = useSession()
  const { category, member: people } = useCatalog()
  const { data: equipment = [] } = useEquipment()
  const end = addDays(start, days - 1)
  const columns = Array.from({ length: days }, (_, i) => addDays(start, i))

  const rows = useMemo(() => {
    const byItem = new Map<string, Bar[]>()
    const add = (id: string, bar: Bar) => bar.from <= end && bar.to >= start && byItem.set(id, [...(byItem.get(id) ?? []), bar])
    const covered = new Set<string>()
    for (const b of bookings) {
      const late = b.status === "out" && b.endsOn < today
      const who = people.get(b.memberId ?? "")?.name ?? "Someone who left"
      for (const id of b.equipmentIds) {
        if (b.status === "out") covered.add(id)
        add(id, { key: b.id, bookingId: b.id, from: b.startsOn, to: late ? today : b.endsOn, label: b.title, tone: late ? "late" : b.status === "out" ? "out" : "booked", note: `${b.title}, ${who}, ${formatRange(b.startsOn, b.endsOn)}${late ? ", overdue" : ""}` })
      }
    }
    for (const e of equipment) {
      if (e.status !== "out" || covered.has(e.id) || !e.dueOn || (mine && e.holderId !== member.id)) continue
      const late = e.dueOn < today
      const who = people.get(e.holderId ?? "")?.name ?? "Someone"
      add(e.id, { key: `out-${e.id}`, from: late ? e.dueOn : today, to: late ? today : e.dueOn, label: who, tone: late ? "late" : "out", note: `With ${who}, ${late ? "was due" : "due"} ${formatDate(e.dueOn)}` })
    }
    return equipment.filter((e) => byItem.has(e.id)).map((e) => ({ item: e, bars: byItem.get(e.id)! })).sort((a, b) => a.bars[0]!.from.localeCompare(b.bars[0]!.from) || a.item.name.localeCompare(b.item.name))
  }, [equipment, bookings, start, end, today, people, mine, member.id])

  if (!rows.length) return <EmptyState className="py-20" icon={<CalendarRangeIcon />} title="Nothing booked in these weeks" action={<Button variant="outline" onClick={() => openBooking()}>New booking</Button>}>{NOTHING}</EmptyState>
  const grid = { gridTemplateColumns: `var(--who) repeat(${days}, minmax(2.5rem, 1fr))` }
  return (
    <Card className="gap-0 py-0">
      <div className="scrollbar-thin overflow-x-auto overscroll-x-contain [--who:13rem] max-md:[--who:8rem]"><div className="min-w-fit">
        <div className="grid border-b text-center text-xs text-muted-foreground" style={grid}>
          <div className="sticky left-0 z-3 border-r bg-card" />
          {columns.map((d) => <div key={d} className={cn("py-2", isWeekend(d) && "bg-muted/60", d === today && "text-foreground")}><span className="block">{weekday.format(utc(d))}</span><span className={cn("mx-auto mt-0.5 grid size-6 place-content-center rounded-full text-sm tabular-nums text-foreground", d === today && "bg-primary font-medium text-primary-foreground")}>{Number(d.slice(8))}</span></div>)}
        </div>
        {rows.map(({ item, bars }) => (
          <div key={item.id} className="relative grid h-12 border-b last:border-0" style={grid}>
            <div className="sticky left-0 z-3 flex min-w-0 items-center gap-2.5 border-r bg-card px-3"><Thumb fileId={item.photoFileId} icon={category.get(item.categoryId ?? "")?.icon} className="size-7 max-md:hidden" /><span className="truncate font-medium max-md:line-clamp-2 max-md:text-[13px] max-md:leading-tight max-md:whitespace-normal" title={item.name}>{item.name}</span></div>
            {columns.map((d, i) => <button key={d} type="button" tabIndex={-1} aria-label={`Book ${item.name} from ${formatDate(d)}`} disabled={d < today} onClick={() => openBooking({ equipmentIds: [item.id], startsOn: d })} style={{ gridColumn: i + 2, gridRow: 1 }} className={cn("border-r border-border/50 last:border-0 enabled:hover:bg-accent", isWeekend(d) && "bg-muted/60")} />)}
            {bars.map((b) => {
              const a = Math.max(0, daysBetween(start, b.from)), z = Math.min(days - 1, daysBetween(start, b.to))
              return (
                <button key={b.key} type="button" title={b.note} onClick={() => b.bookingId && onOpen(b.bookingId)} style={{ gridColumn: `${a + 2} / ${z + 3}`, gridRow: 1 }}
                  className={cn("z-1 mx-0.5 my-2 flex min-w-0 items-center rounded-md px-2 text-left text-xs font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                    TONE[b.tone], b.from < start && "ml-0 rounded-l-none", b.to > end && "mr-0 rounded-r-none", !b.bookingId && "cursor-default!")}>
                  <span className="truncate">{b.tone === "late" ? `Overdue: ${b.label}` : b.label}</span>
                </button>
              )
            })}
          </div>
        ))}
      </div></div>
      <div className="flex flex-wrap gap-4 border-t bg-muted/50 px-4 py-2.5 text-xs text-muted-foreground">
        {([["booked", "Booked"], ["out", "Out now"], ["late", "Overdue"]] as const).map(([tone, label]) => <span key={tone} className="flex items-center gap-1.5"><span className={cn("size-3 rounded-sm", TONE[tone])} />{label}</span>)}
      </div>
    </Card>
  )
}
const TONE = { booked: "bg-primary/12 text-foreground ring-1 ring-inset ring-primary/30", out: "bg-primary text-primary-foreground", late: "bg-destructive text-white" }

function BookingList({ list, onOpen }: { list: BookingInfo[]; onOpen: (id: string) => void }) {
  const { today } = useSession()
  const { member } = useCatalog()
  const groups = [
    { title: "Happening now", rows: list.filter((b) => b.status === "out" || (b.status === "booked" && b.startsOn <= today && b.endsOn >= today)) },
    { title: "Coming up", rows: list.filter((b) => b.status === "booked" && b.startsOn > today).sort((a, b) => a.startsOn.localeCompare(b.startsOn)) },
    { title: "Past 30 days", rows: list.filter((b) => b.status === "returned" || b.status === "cancelled" || (b.status === "booked" && b.endsOn < today)).sort((a, b) => b.startsOn.localeCompare(a.startsOn)) },
  ].filter((g) => g.rows.length)
  if (!groups.length) return <EmptyState className="py-20" icon={<CalendarRangeIcon />} title="No bookings yet" action={<Button variant="outline" onClick={() => openBooking()}>New booking</Button>}>{NOTHING}</EmptyState>
  return groups.map((g) => (
    <Section key={g.title} flush title={g.title} count={g.rows.length}>
      <Rows>{g.rows.map((b) => {
        const who = member.get(b.memberId ?? "")?.name ?? "Someone who left"
        return (
          <li key={b.id}><Row asChild><button type="button" onClick={() => onOpen(b.id)} className="cursor-pointer text-left hover:bg-muted/50">
            <PersonAvatar name={who} /><RowText title={b.title}><span className="md:hidden">{formatRange(b.startsOn, b.endsOn)}, {who}</span><span className="max-md:hidden">{who}, {plural(b.equipmentIds.length, "asset")}</span></RowText>
            <span className="shrink-0 text-muted-foreground max-md:hidden">{formatRange(b.startsOn, b.endsOn)}</span>
            <span className={cn("flex justify-end md:w-24", b.status === "booked" && "max-md:hidden")}>{b.status === "out" && b.endsOn < today ? <Overdue /> : <BookingStatusBadge status={b.status} />}</span>
          </button></Row></li>
        )
      })}</Rows>
    </Section>
  ))
}
const Overdue = () => <Badge variant="destructive"><ClockIcon />Overdue</Badge>

function BookingDetail({ booking: b, close }: { booking: BookingInfo; close: () => void }) {
  const { member, today, can } = useSession()
  const { member: people, category } = useCatalog()
  const { data: equipment = [] } = useEquipment()
  const { run, busy } = useAct()
  const manage = can("bookings.manage")
  const mine = b.memberId === member.id
  const items = b.equipmentIds.map((id) => equipment.find((e) => e.id === id)).filter((e): e is EquipmentRow => Boolean(e))
  const elsewhere = items.filter((i) => i.status !== "available")
  const cancel = async () => { if (await confirm({ title: `Cancel ${b.title}?`, body: "The assets become free for other people on those days.", action: "Cancel booking", danger: true }) && await run({ method: "POST", path: `/bookings/${b.id}/cancel` }, "Booking cancelled")) close() }
  return (
    <SidePanel open onClose={close} title={b.title} description={formatRange(b.startsOn, b.endsOn)} footer={(manage || mine) && (b.status === "booked" || (b.status === "out" && manage)) && <>
      {b.status === "booked" && <><Button variant="ghost" className="mr-auto" onClick={cancel}>Cancel booking</Button><Button variant="outline" onClick={() => { close(); openBooking({ booking: b }) }}>Edit</Button></>}
      {b.status === "booked" && manage && b.startsOn <= addDays(today, 1) && b.endsOn >= today && <BusyButton busy={busy} disabled={elsewhere.length > 0} onClick={() => run({ method: "POST", path: `/bookings/${b.id}/checkout` }, `${plural(items.length, "asset")} handed out`)}>Hand out</BusyButton>}
      {b.status === "out" && manage && <BusyButton busy={busy} onClick={() => run({ method: "POST", path: `/bookings/${b.id}/return` }, "Everything's back")}>Return everything</BusyButton>}
    </>}>
      <div className="flex flex-col gap-6">
        <Facts items={[["Status", b.status === "out" && b.endsOn < today ? <Overdue /> : <BookingStatusBadge status={b.status} />], ["For", people.get(b.memberId ?? "")?.name ?? "Someone who left"], ["Notes", b.notes && <span className="whitespace-pre-wrap">{b.notes}</span>]]} />
        {b.status === "booked" && b.startsOn <= today && elsewhere.length > 0 && <Alert><ClockIcon /><AlertDescription>{elsewhere.map((e) => e.name).join(", ")} {elsewhere.length === 1 ? "isn't" : "aren't"} here yet, so this can't be handed out.</AlertDescription></Alert>}
        <Section flush title="Assets" count={items.length}>
          <Rows>{items.map((e) => <li key={e.id}><Row><Thumb fileId={e.photoFileId} icon={category.get(e.categoryId ?? "")?.icon} /><RowText title={<Link to="/assets/$id" params={{ id: e.id }} className={wholeRow}>{e.name}</Link>}>{e.assetTag}</RowText><AssetStatusBadge status={e.status} condition={e.condition} dueOn={e.dueOn} today={today} /></Row></li>)}</Rows>
        </Section>
      </div>
    </SidePanel>
  )
}
