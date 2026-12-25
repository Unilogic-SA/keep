import { bookValueCents, daysBetween, formatCode } from "@shared/domain"
import { useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router"
import { Archive, CalendarPlus, Copy, Ellipsis, ImagePlus, Pencil, Printer, RefreshCw, SearchX, ShoppingBag, Trash2, Undo2, Wrench } from "lucide-react"
import type { ReactNode } from "react"
import { AssetTag, ScanCode } from "@/components/brand"
import { fileUrl, Thumb } from "@/components/item-thumb"
import { Page } from "@/components/page"
import { Button } from "@/components/ui/button"
import { confirm, openDialog } from "@/components/ui/dialogs"
import { Avatar, Badge, Facts, Panel, PanelHeader } from "@/components/ui/display"
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from "@/components/ui/overlay"
import { ActivityList } from "@/features/activity"
import { openBooking } from "@/features/booking-form"
import { openCheckout, openReturn } from "@/features/custody"
import { EquipmentForm } from "@/features/equipment-form"
import { Documents, openPhoto, UploadButton } from "@/features/files"
import { openRepair } from "@/features/repair-form"
import { openRequest } from "@/features/request-form"
import { formatDate, formatRange, money, relativeDate, timeAgo } from "@/lib/format"
import { BookingStatusBadge, CONDITION, EquipmentStatusBadge, MaintenanceStatusBadge, RequestStatusBadge } from "@/lib/meta"
import { equipmentDetailQuery, useAct, useCatalog, useSession } from "@/lib/queries"
import { cn, plural } from "@/lib/utils"

export const Route = createFileRoute("/_app/equipment/$id")({
  loader: ({ context, params }) => context.queryClient.ensureQueryData(equipmentDetailQuery(params.id)),
  component: ItemPage,
})

function ItemPage() {
  const { id } = Route.useParams()
  const { data: item } = useSuspenseQuery(equipmentDetailQuery(id))
  const { org, member, today, can } = useSession()
  const catalog = useCatalog()
  const navigate = useNavigate()
  const { run } = useAct()
  const manage = can("equipment.manage")
  const category = catalog.category.get(item.categoryId ?? "")
  const holder = catalog.member.get(item.holderId ?? "")
  const kit = catalog.kit.get(item.kitId ?? "")
  const mine = item.holderId === member.id
  const overdue = item.dueOn !== null && item.dueOn < today
  const open = item.checkouts.find((c) => !c.returnedAt)
  const photos = item.files.filter((f) => f.role === "photo")
  const cover = photos.find((f) => f.id === item.photoFileId) ?? photos[0]
  const bookValue = bookValueCents(item.priceCents, item.purchasedOn, category?.usefulLifeMonths ?? null, today)
  const job = item.maintenance.find((m) => m.status === "in_progress")

  const mark = async (status: "available" | "lost" | "retired") => {
    const word = { available: "available", lost: "lost", retired: "retired" }[status]
    if (item.status === "out" && !(await confirm({ title: `Mark ${item.name} as ${word}?`, body: `It's checked out to ${holder?.name}. That will be closed off.`, action: `Mark as ${word}` }))) return
    await run({ method: "POST", path: "/equipment/bulk", body: { ids: [id], status } }, `${item.name} marked as ${word}`)
  }
  const remove = async () => {
    if (await confirm({ title: `Delete ${item.name}?`, body: "Its history, photos and label go too, and this can't be undone. To keep the history, mark it as retired instead.", action: "Delete", danger: true }) && await run({ method: "POST", path: "/equipment/delete", body: { ids: [id] } }, `${item.name} deleted`)) void navigate({ to: "/equipment" })
  }
  const relabel = async () => {
    if (await confirm({ title: "Make a new label?", body: "The label that's on it now will stop working. Do this if it was lost, or stuck on the wrong thing.", action: "Make a new label" }) && await run({ method: "POST", path: `/equipment/${id}/relabel` }, "New label ready to print")) void navigate({ to: "/labels", search: { ids: id } })
  }

  return (
    <Page title={item.name} back={{ to: "/equipment", label: "Equipment" }}
      heading={<div className="flex min-w-0 items-center gap-3.5">
        <button type="button" disabled={!cover} onClick={() => cover && openPhoto(cover, { canEdit: manage, isCover: true })} aria-label="View photo"><Thumb fileId={cover?.id} icon={category?.icon} className="size-14 rounded-lg" /></button>
        <div className="min-w-0"><h1 className="text-xl font-semibold tracking-tight">{item.name}</h1><div className="mt-1 flex flex-wrap items-center gap-2"><AssetTag>{item.assetTag}</AssetTag><EquipmentStatusBadge status={item.status} condition={item.condition} />{overdue && <Badge tone="danger">Overdue</Badge>}</div></div>
      </div>}
      actions={<>
        {item.status === "available" && (manage || org.settings.selfCheckout) && <Button onClick={() => openCheckout([item])}>{manage ? "Check out" : "Take it"}</Button>}
        {item.status === "out" && (manage || mine) && <Button onClick={() => openReturn([item])}><Undo2 />Return</Button>}
        {item.status === "repair" && manage && job && <Button onClick={() => openRepair({ job, finish: true })}>Finish repair</Button>}
        {(item.status === "lost" || item.status === "retired" || (item.status === "repair" && !job)) && manage && <Button onClick={() => mark("available")}>{item.status === "lost" ? "It's been found" : "Bring back into use"}</Button>}
        <Button variant="outline" onClick={() => openRequest({ equipmentId: id })}>Report a problem</Button>
        {manage && <Button variant="outline" size="icon" aria-label="Edit" onClick={() => openDialog((close) => <EquipmentForm item={item} close={close} />)}><Pencil /></Button>}
        <Menu><MenuTrigger asChild><Button variant="outline" size="icon" aria-label="More"><Ellipsis /></Button></MenuTrigger><MenuContent>
          <MenuItem onSelect={() => openBooking({ equipmentIds: [id] })}><CalendarPlus />Book it</MenuItem>
          {manage && <>
            <MenuItem onSelect={() => openRepair({ equipmentId: id })}><Wrench />Log a repair or service</MenuItem>
            <MenuItem onSelect={() => openDialog((close) => <EquipmentForm copyOf={item} close={close} />)}><Copy />Duplicate</MenuItem>
            <MenuSeparator />
            <MenuItem asChild><Link to="/labels" search={{ ids: id }}><Printer />Print label</Link></MenuItem>
            <MenuItem onSelect={relabel}><RefreshCw />Make a new label</MenuItem>
            <MenuSeparator />
            {item.status !== "lost" && <MenuItem onSelect={() => mark("lost")}><SearchX />Mark as lost</MenuItem>}
            {item.status !== "retired" && <MenuItem onSelect={() => mark("retired")}><Archive />Retire</MenuItem>}
            <MenuItem danger onSelect={remove}><Trash2 />Delete</MenuItem>
          </>}
        </MenuContent></Menu>
      </>}>
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_19rem]">
        <div className="grid min-w-0 grid-cols-1 gap-5">
          {item.status === "out" && holder && (
            <Panel className={cn("flex flex-wrap items-center gap-3 p-4", overdue && "border-danger/40 bg-danger-soft/40")}>
              <Avatar name={holder.name} />
              <div className="min-w-0 flex-1">
                <p className="font-medium">{mine ? "You have this" : `With ${holder.name}`}{open?.project && <span className="font-normal text-muted-foreground"> for {open.project}</span>}</p>
                <p className={cn("text-[13px] text-muted-foreground", overdue && "font-medium text-danger-text")}>
                  {item.dueOn ? (overdue ? `Was due ${formatDate(item.dueOn)}, ${plural(daysBetween(item.dueOn, today), "day")} ago` : `Due back ${formatDate(item.dueOn)}${daysBetween(today, item.dueOn) <= 31 ? `, ${relativeDate(item.dueOn, today)}` : ""}`) : "No return date"}{open && `, taken ${timeAgo(open.outAt)}`}
                </p>
                {open?.note && <p className="mt-1 text-[13px]">“{open.note}”</p>}
              </div>
            </Panel>
          )}
          <Panel className="p-4 sm:p-5">
            <Facts className="sm:grid-cols-[8rem_1fr]" items={[
              ["Brand", item.brand], ["Model", item.model], ["Serial number", item.serial && <span className="font-mono text-[13px]">{item.serial}</span>], ["Category", category?.name], ["Location", catalog.location.get(item.locationId ?? "")?.name],
              ["Kit", kit && (manage ? <Link to="/kits" className="hover:underline">{kit.name}</Link> : kit.name)], ["Condition", CONDITION[item.condition]],
              ["Bought", item.purchasedOn && <>{formatDate(item.purchasedOn)}{item.vendor && ` from ${item.vendor}`}</>], ["Price", item.priceCents !== null && <span className="tabular-nums">{money(item.priceCents, org.currency)}{bookValue !== null && bookValue !== item.priceCents && <span className="text-muted-foreground">, worth about {money(bookValue, org.currency, "round")} now</span>}</span>],
              ["Receipt", item.receiptUrl && <a href={item.receiptUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-brand-text hover:underline"><ShoppingBag className="size-3.5" />Open receipt</a>],
              ["Warranty", item.warrantyUntil && (item.warrantyUntil < today ? <span className="text-muted-foreground">Ended {formatDate(item.warrantyUntil)}</span> : `Until ${formatDate(item.warrantyUntil)}`)],
              ["Next service", item.nextServiceOn && <span className={cn(item.nextServiceOn < today && "font-medium text-danger-text")}>{formatDate(item.nextServiceOn)}{item.serviceIntervalMonths && <span className="font-normal text-muted-foreground">, every {plural(item.serviceIntervalMonths, "month")}</span>}</span>],
              ["Notes", item.notes && <span className="whitespace-pre-wrap">{item.notes}</span>], ["Last scanned", item.lastSeenAt && timeAgo(item.lastSeenAt)], ["Added", timeAgo(item.createdAt)],
            ] as [string, ReactNode][]} />
          </Panel>

          {item.requests.length > 0 && <Panel><PanelHeader title="Requests" count={item.requests.length} /><ul className="border-t">{item.requests.map((r) => (
            <li key={r.id} className="border-b last:border-0"><Link to="/requests/$id" params={{ id: r.id }} className="flex items-center gap-3 px-4 py-2.5 hover:bg-muted/60"><span className="text-xs tabular-nums text-muted-foreground">#{r.number}</span><span className="min-w-0 flex-1 truncate">{r.title}</span><span className="text-xs text-muted-foreground max-sm:hidden">{timeAgo(r.createdAt)}</span><RequestStatusBadge status={r.status} /></Link></li>
          ))}</ul></Panel>}

          {item.maintenance.length > 0 && <Panel><PanelHeader title="Repairs and services" count={item.maintenance.length} /><ul className="border-t">{item.maintenance.map((m) => (
            <li key={m.id} className="flex items-center gap-3 border-b px-4 py-2.5 last:border-0"><div className="min-w-0 flex-1"><p className="truncate">{m.title}</p><p className="truncate text-[13px] text-muted-foreground">{[m.vendor, m.costCents !== null && money(m.costCents, org.currency), m.completedAt ? `finished ${timeAgo(m.completedAt)}` : m.dueOn && `ready by ${formatDate(m.dueOn)}`].filter(Boolean).join(", ")}</p></div><MaintenanceStatusBadge status={m.status} /></li>
          ))}</ul></Panel>}

          {manage && item.checkouts.length > 0 && <Panel><PanelHeader title="Who's had it" count={item.checkouts.length} /><ul className="border-t">{item.checkouts.map((c) => (
            <li key={c.id} className="flex items-start gap-3 border-b px-4 py-2.5 last:border-0"><Avatar name={c.memberName} size="sm" className="mt-0.5" /><div className="min-w-0 flex-1"><p>{c.memberName}{c.project && <span className="text-muted-foreground"> for {c.project}</span>}</p><p className="text-[13px] text-muted-foreground">{new Date(c.outAt).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })} – {c.returnedAt ? new Date(c.returnedAt).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "now"}{c.returnNote && <>, “{c.returnNote}”</>}</p></div></li>
          ))}</ul></Panel>}

          {manage && item.activity.length > 0 && <Panel><PanelHeader title="History" /><div className="border-t p-4"><ActivityList entries={item.activity} withName={false} /></div></Panel>}
        </div>

        <aside aria-label="Label, photos and documents" className="grid gap-5">
          {item.code && <Panel className="flex items-center gap-4 p-4">
            <ScanCode code={item.code} className="size-26 shrink-0 border" />
            <div className="min-w-0"><p className="text-xs text-muted-foreground">Label</p><p className="font-mono text-[13px]">{formatCode(item.code)}</p>{manage && <Button asChild variant="outline" size="sm" className="mt-2.5"><Link to="/labels" search={{ ids: id }}><Printer />Print</Link></Button>}</div>
          </Panel>}

          {(photos.length > 0 || manage) && <Panel>
            <PanelHeader title="Photos" action={manage && <UploadButton variant="ghost" target={{ entityType: "equipment", entityId: id, role: "photo" }}><ImagePlus />Add</UploadButton>} />
            {photos.length > 0 && <div className="grid grid-cols-3 gap-1.5 px-4 pb-4">{photos.map((f) => <button key={f.id} type="button" aria-label={`View ${f.name}`} onClick={() => openPhoto(f, { canEdit: manage, isCover: f.id === item.photoFileId })} className="aspect-square overflow-hidden rounded-md bg-muted"><img src={fileUrl(f.id)} alt="" loading="lazy" className="size-full object-cover transition-transform hover:scale-103" /></button>)}</div>}
          </Panel>}

          {item.bookings.length > 0 && <Panel><PanelHeader title="Coming up" /><ul className="grid gap-3 border-t p-4">{item.bookings.map((b) => (
            <li key={b.id}><Link to="/bookings" search={{ id: b.id }} className="group block"><span className="flex items-start justify-between gap-2"><span className="font-medium group-hover:underline">{b.title}</span><BookingStatusBadge status={b.status} /></span><span className="text-[13px] text-muted-foreground">{formatRange(b.startsOn, b.endsOn)}{b.memberId && `, ${catalog.member.get(b.memberId)?.name}`}</span></Link></li>
          ))}</ul></Panel>}

          {manage && <Panel><PanelHeader title="Documents" /><div className="px-4 pb-4"><Documents canEdit files={item.files.filter((f) => f.role === "document")} target={{ entityType: "equipment", entityId: id, role: "document" }} empty="Receipts, manuals and warranty papers." /></div></Panel>}
        </aside>
      </div>
    </Page>
  )
}
