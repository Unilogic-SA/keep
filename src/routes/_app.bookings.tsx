import { addDays, daysBetween } from "@shared/domain"
import type { BookingInfo, EquipmentRow } from "@shared/types"
import { useQuery } from "@tanstack/react-query"
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router"
import { CalendarRange, ChevronLeft, ChevronRight, Plus } from "lucide-react"
import { useMemo, useState } from "react"
import { AssetTag } from "@/components/brand"
import { Thumb } from "@/components/item-thumb"
import { Page } from "@/components/page"
import { Button } from "@/components/ui/button"
import { Segmented } from "@/components/ui/controls"
import { confirm } from "@/components/ui/dialogs"
import { Avatar, Badge, Empty, Facts, Skeleton } from "@/components/ui/display"
import { Dialog, DialogContent } from "@/components/ui/overlay"
import { openBooking } from "@/features/booking-form"
import { formatDate, formatRange } from "@/lib/format"
import { BookingStatusBadge, EquipmentStatusBadge } from "@/lib/meta"
import { bookingsQuery, useAct, useCatalog, useEquipment, useSession } from "@/lib/queries"
import { strings } from "@/lib/search"
import { cn, plural, store } from "@/lib/utils"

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
  const [start, setStart] = useState(() => monday(today))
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
    <Page title="Bookings" wide actions={<Button onClick={() => openBooking()}><Plus />New booking</Button>}>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Segmented label="View" value={mode} onChange={(m) => { setMode(m); store.set("bookings", m) }} options={[{ value: "timeline", label: "Timeline" }, { value: "list", label: "List" }]} />
        {can("bookings.manage") && <Segmented label="Whose" value={mine ? "mine" : "all"} onChange={(v) => setMine(v === "mine")} options={[{ value: "all", label: "Everyone" }, { value: "mine", label: "Mine" }]} />}
        {mode === "timeline" && <div className="ml-auto flex items-center gap-1.5">
          <span className="mr-2 text-[13px] text-muted-foreground max-sm:hidden">{formatRange(start, to)}</span>
          <Button variant="outline" size="icon-sm" aria-label="Earlier" onClick={() => setStart(addDays(start, -7))}><ChevronLeft /></Button>
          <Button variant="outline" size="sm" onClick={() => setStart(monday(today))}>Today</Button>
          <Button variant="outline" size="icon-sm" aria-label="Later" onClick={() => setStart(addDays(start, 7))}><ChevronRight /></Button>
        </div>}
      </div>
      {isPending ? <div className="grid gap-2">{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-11" />)}</div>
        : mode === "timeline" ? <Timeline start={start} days={days} bookings={list.filter((b) => b.status !== "cancelled" && b.status !== "returned")} mine={mine} onOpen={open} />
        : <BookingList list={list} onOpen={open} />}
      <Dialog open={Boolean(current)} onOpenChange={(o) => !o && open(undefined)}>{current && <BookingSheet booking={current} close={() => open(undefined)} />}</Dialog>
    </Page>
  )
}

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

  if (!rows.length) return <Empty className="py-20" icon={<CalendarRange />} title="Nothing booked in these weeks" action={<Button variant="outline" onClick={() => openBooking()}>New booking</Button>}>Book equipment ahead and nobody else can take it on those days.</Empty>
  const grid = { gridTemplateColumns: `13rem repeat(${days}, minmax(2.5rem, 1fr))` }
  return (
    <div className="overflow-x-auto rounded-xl border bg-background scrollbar-thin">
      <div className="min-w-fit">
        <div className="grid border-b text-center text-xs text-muted-foreground" style={grid}>
          <div className="sticky left-0 z-3 border-r bg-background" />
          {columns.map((d) => <div key={d} className={cn("py-2", isWeekend(d) && "bg-muted/70", d === today && "font-semibold text-brand-text")}><span className="block">{weekday.format(utc(d))}</span><span className={cn("mx-auto mt-0.5 grid size-6 place-content-center rounded-full text-[13px] tabular-nums text-foreground", d === today && "bg-brand text-white")}>{Number(d.slice(8))}</span></div>)}
        </div>
        {rows.map(({ item, bars }) => (
          <div key={item.id} className="relative grid h-12 border-b last:border-0" style={grid}>
            <div className="sticky left-0 z-3 flex min-w-0 items-center gap-2.5 border-r bg-background px-3"><Thumb fileId={item.photoFileId} icon={category.get(item.categoryId ?? "")?.icon} className="size-7" /><span className="truncate text-[13px] font-medium" title={item.name}>{item.name}</span></div>
            {columns.map((d, i) => <button key={d} type="button" tabIndex={-1} aria-label={`Book ${item.name} from ${formatDate(d)}`} disabled={d < today} onClick={() => openBooking({ equipmentIds: [item.id], startsOn: d })} style={{ gridColumn: i + 2, gridRow: 1 }} className={cn("border-r border-border/50 last:border-0 enabled:hover:bg-brand-soft/70", isWeekend(d) && "bg-muted/70")} />)}
            {bars.map((b) => {
              const a = Math.max(0, daysBetween(start, b.from)), z = Math.min(days - 1, daysBetween(start, b.to))
              return (
                <button key={b.key} type="button" title={b.note} onClick={() => b.bookingId && onOpen(b.bookingId)} style={{ gridColumn: `${a + 2} / ${z + 3}`, gridRow: 1 }}
                  className={cn("z-1 mx-0.5 my-2 flex min-w-0 items-center rounded-md px-2 text-left text-xs font-medium",
                    { booked: "bg-brand-soft text-brand-text ring-1 ring-inset ring-brand/35 hover:ring-brand", out: "bg-brand text-white hover:bg-brand/90", late: "bg-danger text-white" }[b.tone], b.from < start && "ml-0 rounded-l-none", b.to > end && "mr-0 rounded-r-none", !b.bookingId && "cursor-default!")}>
                  <span className="truncate">{b.tone === "late" ? `Overdue: ${b.label}` : b.label}</span>
                </button>
              )
            })}
          </div>
        ))}
      </div>
      <div className="flex flex-wrap gap-4 border-t px-4 py-2.5 text-xs text-muted-foreground">
        <span className="flex items-center gap-1.5"><span className="size-3 rounded-[3px] bg-brand-soft ring-1 ring-inset ring-brand/35" />Booked</span><span className="flex items-center gap-1.5"><span className="size-3 rounded-[3px] bg-brand" />Out</span><span className="flex items-center gap-1.5"><span className="size-3 rounded-[3px] bg-danger" />Overdue</span>
      </div>
    </div>
  )
}

function BookingList({ list, onOpen }: { list: BookingInfo[]; onOpen: (id: string) => void }) {
  const { today } = useSession()
  const { member } = useCatalog()
  const groups = [
    { title: "Happening now", rows: list.filter((b) => b.status === "out" || (b.status === "booked" && b.startsOn <= today && b.endsOn >= today)) },
    { title: "Coming up", rows: list.filter((b) => b.status === "booked" && b.startsOn > today).sort((a, b) => a.startsOn.localeCompare(b.startsOn)) },
    { title: "Past 30 days", rows: list.filter((b) => b.status === "returned" || b.status === "cancelled" || (b.status === "booked" && b.endsOn < today)).sort((a, b) => b.startsOn.localeCompare(a.startsOn)) },
  ].filter((g) => g.rows.length)
  if (!groups.length) return <Empty className="py-20" icon={<CalendarRange />} title="No bookings yet" action={<Button variant="outline" onClick={() => openBooking()}>New booking</Button>}>Book equipment ahead and nobody else can take it on those days.</Empty>
  return <div className="grid gap-7">{groups.map((g) => (
    <section key={g.title}><h2 className="mb-1 text-[13px] font-medium text-muted-foreground">{g.title}</h2><ul className="border-t">{g.rows.map((b) => {
      const who = member.get(b.memberId ?? "")?.name ?? "Someone who left"
      return <li key={b.id} className="border-b"><button type="button" onClick={() => onOpen(b.id)} className="flex min-h-15 w-full items-center gap-3 px-2 py-2.5 text-left hover:bg-muted/60"><Avatar name={who} /><span className="min-w-0 flex-1"><span className="block truncate font-medium">{b.title}</span><span className="block truncate text-[13px] text-muted-foreground">{who}, {plural(b.equipmentIds.length, "item")}</span></span><span className="shrink-0 text-right text-[13px]"><span className="block">{formatRange(b.startsOn, b.endsOn)}</span>{b.status === "out" && b.endsOn < today && <span className="font-medium text-danger-text">Overdue</span>}</span><span className={cn("flex justify-end sm:w-24", b.status === "booked" && "max-sm:hidden")}><BookingStatusBadge status={b.status} /></span></button></li>
    })}</ul></section>
  ))}</div>
}

function BookingSheet({ booking: b, close }: { booking: BookingInfo; close: () => void }) {
  const { member, today, can } = useSession()
  const { member: people, category } = useCatalog()
  const { data: equipment = [] } = useEquipment()
  const { run, busy } = useAct()
  const manage = can("bookings.manage")
  const mine = b.memberId === member.id
  const items = b.equipmentIds.map((id) => equipment.find((e) => e.id === id)).filter((e): e is EquipmentRow => Boolean(e))
  const elsewhere = items.filter((i) => i.status !== "available")
  const cancel = async () => { if (await confirm({ title: `Cancel ${b.title}?`, body: "The equipment becomes free for other people on those days.", action: "Cancel booking", danger: true }) && await run({ method: "POST", path: `/bookings/${b.id}/cancel` }, "Booking cancelled")) close() }
  return (
    <DialogContent side title={b.title} footer={(manage || mine) && (b.status === "booked" || (b.status === "out" && manage)) && <>
      {b.status === "booked" && <><Button variant="danger-ghost" className="mr-auto" onClick={cancel}>Cancel booking</Button><Button variant="outline" onClick={() => { close(); openBooking({ booking: b }) }}>Edit</Button></>}
      {b.status === "booked" && manage && b.startsOn <= addDays(today, 1) && b.endsOn >= today && <Button busy={busy} disabled={elsewhere.length > 0} onClick={() => run({ method: "POST", path: `/bookings/${b.id}/checkout` }, `${plural(items.length, "item")} checked out`)}>Check out</Button>}
      {b.status === "out" && manage && <Button busy={busy} onClick={() => run({ method: "POST", path: `/bookings/${b.id}/return` }, "Everything's back")}>Return everything</Button>}
    </>}>
      <Facts items={[["Status", <span className="flex gap-1.5"><BookingStatusBadge status={b.status} />{b.status === "out" && b.endsOn < today && <Badge tone="danger">Overdue</Badge>}</span>], ["Dates", formatRange(b.startsOn, b.endsOn)], ["For", people.get(b.memberId ?? "")?.name ?? "Someone who left"], ["Notes", b.notes && <span className="whitespace-pre-wrap">{b.notes}</span>]]} />
      <h3 className="mb-1 mt-6 text-[13px] font-medium">{plural(items.length, "item")}</h3>
      <ul className="border-t">{items.map((e) => <li key={e.id} className="flex items-center gap-3 border-b py-2.5"><Thumb fileId={e.photoFileId} icon={category.get(e.categoryId ?? "")?.icon} /><Link to="/equipment/$id" params={{ id: e.id }} className="min-w-0 flex-1 truncate font-medium hover:underline">{e.name}</Link><AssetTag className="max-sm:hidden">{e.assetTag}</AssetTag><EquipmentStatusBadge status={e.status} condition={e.condition} /></li>)}</ul>
      {b.status === "booked" && b.startsOn <= today && elsewhere.length > 0 && <p className="mt-3 text-[13px] text-warn-text">{elsewhere.map((e) => e.name).join(", ")} {elsewhere.length === 1 ? "isn't" : "aren't"} here yet, so this can't be checked out.</p>}
    </DialogContent>
  )
}
