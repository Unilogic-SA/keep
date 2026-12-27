import { bookValueCents, daysBetween, formatCode } from "@shared/domain"
import type { EquipmentDetail } from "@shared/types"
import { useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router"
import { cn } from "cn"
import {
  ArchiveIcon, ArrowRightLeftIcon, CalendarClockIcon, CalendarPlusIcon, CopyIcon, EllipsisIcon, ExternalLinkIcon, HandHelpingIcon, ImagePlusIcon, MessageSquareWarningIcon, PencilIcon, PrinterIcon, RefreshCwIcon,
  SearchXIcon, Trash2Icon, Undo2Icon, UserPlusIcon, WrenchIcon,
} from "lucide-react"
import type { ReactNode } from "react"
import { AssetTag, ScanCode } from "@/components/brand"
import { Copyable, useFirstAsset } from "@/components/delight"
import { confirm, openDialog } from "@/components/dialogs"
import { Count } from "@/components/filters"
import { Page } from "@/components/page"
import { PersonAvatar } from "@/components/person"
import { Facts, Quiet, Row, Rows, RowText, Section } from "@/components/section"
import { fileUrl, Thumb } from "@/components/thumb"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { ActivityList } from "@/features/activity"
import { openBooking } from "@/features/booking-form"
import { openAssign, openDue, openReturn } from "@/features/custody"
import { EquipmentForm } from "@/features/equipment-form"
import { Documents, openPhoto, UploadButton } from "@/features/files"
import { openRepair } from "@/features/repair-form"
import { openRequest } from "@/features/request-form"
import { formatDate, formatRange, money, relativeDate, timeAgo } from "@/lib/format"
import { AssetStatusBadge, BookingStatusBadge, CONDITION, MaintenanceStatusBadge, RequestStatusBadge } from "@/lib/meta"
import { equipmentDetailQuery, useAct, useCatalog, useSession } from "@/lib/queries"
import { strings } from "@/lib/search"
import { plural } from "@/lib/utils"

export const Route = createFileRoute("/_app/assets/$id")({
  validateSearch: strings("tab"),
  loader: ({ context, params }) => context.queryClient.ensureQueryData(equipmentDetailQuery(params.id)),
  component: AssetPage,
})

const day = (ms: number) => formatDate(new Date(ms).toISOString().slice(0, 10))

function AssetPage() {
  const { id } = Route.useParams()
  const { tab = "details" } = Route.useSearch()
  const { data: item } = useSuspenseQuery(equipmentDetailQuery(id))
  const { org, today, can } = useSession()
  const catalog = useCatalog()
  const navigate = useNavigate({ from: Route.fullPath })
  const firstAsset = useFirstAsset(id)
  const manage = can("equipment.manage")
  const category = catalog.category.get(item.categoryId ?? "")
  const kit = catalog.kit.get(item.kitId ?? "")
  const photos = item.files.filter((f) => f.role === "photo")
  const cover = photos.find((f) => f.id === item.photoFileId) ?? photos[0]
  const bookValue = bookValueCents(item.priceCents, item.purchasedOn, category?.usefulLifeMonths ?? null, today)
  const tabs = [
    { value: "details", label: "Details", count: 0 }, ...(manage ? [{ value: "people", label: "People", count: item.checkouts.length }] : []), { value: "requests", label: "Requests", count: item.requests.length },
    ...(manage || item.maintenance.length ? [{ value: "repairs", label: "Repairs", count: item.maintenance.length }] : []), ...(manage ? [{ value: "activity", label: "Activity", count: 0 }] : []),
  ]
  return (
    <Page title={item.name} width="medium" parent={{ to: "/assets", label: "Assets" }} heading={
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-4">
          <button type="button" disabled={!cover} onClick={() => cover && openPhoto(cover, { canEdit: manage, isCover: true })} aria-label="View photo" className="rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50"><Thumb fileId={cover?.id} icon={category?.icon} className="size-14 rounded-xl" /></button>
          <div className="min-w-0"><h1 className="text-xl font-semibold tracking-tight">{item.name}</h1><div className="mt-1.5 flex flex-wrap items-center gap-2"><Copyable text={item.assetTag} what="asset tag"><AssetTag>{item.assetTag}</AssetTag></Copyable><AssetStatusBadge status={item.status} condition={item.condition} dueOn={item.dueOn} today={today} /></div></div>
        </div>
        <Actions item={item} />
      </div>
    }>
      <div className="grid grid-cols-1 items-start gap-4 @4xl/page:grid-cols-[minmax(0,1fr)_18.5rem]">
        <div className="flex min-w-0 flex-col gap-4">
          <With item={item} />
          <Tabs value={tab} onValueChange={(t) => navigate({ search: { tab: t === "details" ? undefined : t }, replace: true })} className="gap-4">
            <div className="no-scrollbar -mx-4 overflow-x-auto px-4 pb-1"><TabsList variant="line" className="pointer-coarse:h-10!">{tabs.map((t) => <TabsTrigger key={t.value} value={t.value} className="px-2.5 first:pl-0">{t.label}<Count n={t.count} /></TabsTrigger>)}</TabsList></div>

            <TabsContent value="details">
              <Section title="Details">
                <Facts items={[
                  ["Brand", item.brand], ["Model", item.model], ["Serial number", item.serial && <Copyable text={item.serial} what="serial number"><span className="min-w-0 font-mono text-xs break-all">{item.serial}</span></Copyable>], ["Category", category?.name], ["Location", catalog.location.get(item.locationId ?? "")?.name],
                  ["Kit", kit && (manage ? <Link to="/kits" className="hover:underline">{kit.name}</Link> : kit.name)], ["Condition", CONDITION[item.condition]],
                  ["Bought", item.purchasedOn && <>{formatDate(item.purchasedOn)}{item.vendor && ` from ${item.vendor}`}</>],
                  ["Price", item.priceCents !== null && <span className="tabular-nums">{money(item.priceCents, org.currency)}{bookValue !== null && bookValue !== item.priceCents && <span className="text-muted-foreground">, worth about {money(bookValue, org.currency, "round")} now</span>}</span>],
                  ["Receipt", item.receiptUrl && <a href={item.receiptUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 underline underline-offset-4">Open receipt<ExternalLinkIcon className="size-3.5" /></a>],
                  ["Warranty", item.warrantyUntil && (item.warrantyUntil < today ? <span className="text-muted-foreground">Ended {formatDate(item.warrantyUntil)}</span> : `Until ${formatDate(item.warrantyUntil)}`)],
                  ["Next service", item.nextServiceOn && <span className={cn(item.nextServiceOn < today && "font-medium text-destructive")}>{formatDate(item.nextServiceOn)}{item.serviceIntervalMonths && <span className="font-normal text-muted-foreground">, every {plural(item.serviceIntervalMonths, "month")}</span>}</span>],
                  ["Notes", item.notes && <span className="whitespace-pre-wrap">{item.notes}</span>], ["Added", timeAgo(item.createdAt)],
                ] as [string, ReactNode][]} />
              </Section>
            </TabsContent>

            <TabsContent value="people">
              <Section flush title="Who's had it">
                {item.checkouts.length ? <Rows>{item.checkouts.map((c) => (
                  <li key={c.id}><Row className="items-start"><PersonAvatar name={c.memberName} />
                    <RowText title={c.memberId ? <Link to="/people/$id" params={{ id: c.memberId }} className="hover:underline">{c.memberName}</Link> : c.memberName}>{[c.project && `For ${c.project}`, c.returnNote && `“${c.returnNote}”`].filter(Boolean).join(", ") || (c.dueOn ? "On loan" : "Assigned")}</RowText>
                    <span className="shrink-0 text-muted-foreground">{day(c.outAt)} – {c.returnedAt ? day(c.returnedAt) : "now"}</span></Row></li>
                ))}</Rows> : <Quiet>Nobody's had it yet.</Quiet>}
              </Section>
            </TabsContent>

            <TabsContent value="requests">
              <Section flush title="Requests" action={<Button variant="ghost" size="sm" onClick={() => openRequest({ equipmentId: id })}>New request</Button>}>
                {item.requests.length ? <Rows>{item.requests.map((r) => (
                  <li key={r.id}><Row asChild><Link to="/requests/$id" params={{ id: r.id }}><span className="w-9 shrink-0 text-muted-foreground tabular-nums">#{r.number}</span><RowText title={r.title}>{r.requesterName}, {timeAgo(r.createdAt)}</RowText><RequestStatusBadge status={r.status} /></Link></Row></li>
                ))}</Rows> : <Quiet>No problems reported.</Quiet>}
              </Section>
            </TabsContent>

            <TabsContent value="repairs">
              <Section flush title="Repairs and services" action={manage && <Button variant="ghost" size="sm" onClick={() => openRepair({ equipmentId: id })}>Log one</Button>}>
                {item.maintenance.length ? <Rows>{item.maintenance.map((m) => (
                  <li key={m.id}><Row><RowText title={m.title}>{[m.vendor, m.costCents !== null && money(m.costCents, org.currency), m.completedAt ? `finished ${timeAgo(m.completedAt)}` : m.dueOn && `ready by ${formatDate(m.dueOn)}`].filter(Boolean).join(", ")}</RowText><MaintenanceStatusBadge status={m.status} /></Row></li>
                ))}</Rows> : <Quiet>Nothing's been fixed or serviced.</Quiet>}
              </Section>
            </TabsContent>

            <TabsContent value="activity"><Section title="Activity"><ActivityList entries={item.activity} withName={false} /></Section></TabsContent>
          </Tabs>
        </div>

        <aside aria-label="Label, photos and documents" className="flex flex-col gap-4">
          {item.code && (
            <Card className="flex-row items-center gap-4 px-(--card-spacing)">
              <ScanCode code={item.code} drawIn={firstAsset} className="size-24 shrink-0 ring-1 ring-foreground/10" />
              <div className="min-w-0"><p className="text-muted-foreground">Label</p><p className="font-mono text-xs">{formatCode(item.code)}</p>{manage && <Button asChild variant="outline" size="sm" className="mt-2.5"><Link to="/labels" search={{ ids: id }}><PrinterIcon data-icon="inline-start" />Print</Link></Button>}</div>
            </Card>
          )}
          {item.bookings.length > 0 && (
            <Section flush title="Coming up"><Rows>{item.bookings.map((b) => (
              <li key={b.id}><Row asChild><Link to="/bookings" search={{ id: b.id }}><RowText title={b.title}>{formatRange(b.startsOn, b.endsOn)}{b.memberId && `, ${catalog.member.get(b.memberId)?.name}`}</RowText><BookingStatusBadge status={b.status} /></Link></Row></li>
            ))}</Rows></Section>
          )}
          {(photos.length > 0 || manage) && (
            <Section title="Photos" action={manage && <UploadButton variant="ghost" target={{ entityType: "equipment", entityId: id, role: "photo" }}><ImagePlusIcon data-icon="inline-start" />Add</UploadButton>}>
              {photos.length ? <div className="grid grid-cols-3 gap-2">{photos.map((f) => <button key={f.id} type="button" aria-label={`View ${f.name}`} onClick={() => openPhoto(f, { canEdit: manage, isCover: f.id === item.photoFileId })} className="aspect-square overflow-hidden rounded-lg bg-muted outline-none focus-visible:ring-3 focus-visible:ring-ring/50"><img src={fileUrl(f.id)} alt="" loading="lazy" className="size-full object-cover" /></button>)}</div>
                : <p className="text-muted-foreground">A photo makes it easy to recognise.</p>}
            </Section>
          )}
          {manage && <Section title="Documents"><Documents canEdit files={item.files.filter((f) => f.role === "document")} target={{ entityType: "equipment", entityId: id, role: "document" }} empty="Receipts, manuals and warranty papers." /></Section>}
        </aside>
      </div>
    </Page>
  )
}

/** Whose it is, before anything else about it. */
function With({ item }: { item: EquipmentDetail }) {
  const { member, today, can } = useSession()
  const { member: people } = useCatalog()
  const holder = people.get(item.holderId ?? "")
  if (item.status !== "out" || !holder) return null
  const mine = holder.id === member.id
  const overdue = item.dueOn !== null && item.dueOn < today
  const open = item.checkouts.find((c) => !c.returnedAt)
  const name = <span className="truncate font-medium">{mine ? "You have this" : holder.name}{open?.project && <span className="font-normal text-muted-foreground"> for {open.project}</span>}</span>
  return (
    <Card>
      <div className="flex flex-wrap items-center gap-3 px-(--card-spacing)">
        <PersonAvatar name={holder.name} size="lg" />
        <div className="min-w-40 flex-1">
          {can("people.view") && !mine ? <Link to="/people/$id" params={{ id: holder.id }} className="flex hover:underline">{name}</Link> : name}
          <p className={cn("text-muted-foreground", overdue && "text-destructive")}>
            {!item.dueOn ? `${mine ? "Yours" : "Theirs"} to keep${open ? `, since ${day(open.outAt)}` : ""}` : overdue ? `Was due ${formatDate(item.dueOn)}, ${plural(daysBetween(item.dueOn, today), "day")} ago` : `Due back ${formatDate(item.dueOn)}${daysBetween(today, item.dueOn) <= 31 ? `, ${relativeDate(item.dueOn, today)}` : ""}`}
          </p>
          {open?.note && <p className="mt-1">“{open.note}”</p>}
        </div>
        {item.dueOn && (mine || can("equipment.manage")) && <Button variant="outline" onClick={() => openReturn([item], mine ? undefined : holder.name.split(" ")[0])}>Return</Button>}
      </div>
    </Card>
  )
}

function Actions({ item }: { item: EquipmentDetail }) {
  const { org, member, can } = useSession()
  const { member: people } = useCatalog()
  const navigate = useNavigate()
  const { run } = useAct()
  const manage = can("equipment.manage")
  const mine = item.holderId === member.id
  const holder = people.get(item.holderId ?? "")
  const job = item.maintenance.find((m) => m.status === "in_progress")

  const mark = async (status: "available" | "lost" | "retired") => {
    if (item.status === "out" && !(await confirm({ title: `Mark ${item.name} as ${status}?`, body: `It's with ${holder?.name ?? "someone"}. It comes off their list.`, action: `Mark as ${status}` }))) return
    await run({ method: "POST", path: "/equipment/bulk", body: { ids: [item.id], status } }, `${item.name} marked as ${status}`)
  }
  const remove = async () => {
    if (await confirm({ title: `Delete ${item.name}?`, body: "Its history, photos and label go too, and this can't be undone. To keep the history, mark it as retired instead.", action: "Delete", danger: true }) && await run({ method: "POST", path: "/equipment/delete", body: { ids: [item.id] } }, `${item.name} deleted`)) void navigate({ to: "/assets" })
  }
  const relabel = async () => {
    if (await confirm({ title: "Make a new label?", body: "The label that's on it now will stop working. Do this if it was lost, or stuck on the wrong thing.", action: "Make a new label" }) && await run({ method: "POST", path: `/equipment/${item.id}/relabel` }, "New label ready to print")) void navigate({ to: "/labels", search: { ids: item.id } })
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      {item.status === "available" && manage && <Button onClick={() => openAssign([item])}><UserPlusIcon data-icon="inline-start" />Assign</Button>}
      {item.status === "available" && !manage && org.settings.selfCheckout && <Button onClick={() => openAssign([item])}><HandHelpingIcon data-icon="inline-start" />Borrow</Button>}
      {item.status === "out" && manage && <Button variant="outline" onClick={() => openAssign([item])}><ArrowRightLeftIcon data-icon="inline-start" />Move</Button>}
      {item.status === "repair" && manage && job && <Button onClick={() => openRepair({ job, finish: true })}>Finish repair</Button>}
      {(item.status === "lost" || item.status === "retired" || (item.status === "repair" && !job)) && manage && <Button onClick={() => mark("available")}>{item.status === "lost" ? "It's been found" : "Bring back into use"}</Button>}
      {manage ? <Button variant="outline" onClick={() => openDialog((close) => <EquipmentForm item={item} close={close} />)}><PencilIcon data-icon="inline-start" />Edit</Button> : <Button variant="outline" onClick={() => openRequest({ equipmentId: item.id })}>Report a problem</Button>}
      <DropdownMenu>
        <DropdownMenuTrigger asChild><Button variant="outline" size="icon" aria-label="More"><EllipsisIcon /></Button></DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuGroup>
            {manage && <DropdownMenuItem onSelect={() => openRequest({ equipmentId: item.id })}><MessageSquareWarningIcon />Report a problem</DropdownMenuItem>}
            <DropdownMenuItem onSelect={() => openBooking({ equipmentIds: [item.id] })}><CalendarPlusIcon />Book it</DropdownMenuItem>
            {manage && item.status === "out" && <DropdownMenuItem onSelect={() => openDue([item], item.dueOn)}><CalendarClockIcon />{item.dueOn ? "Change the return date" : "Set a return date"}</DropdownMenuItem>}
            {manage && <DropdownMenuItem onSelect={() => openRepair({ equipmentId: item.id })}><WrenchIcon />Log a repair or service</DropdownMenuItem>}
            {manage && <DropdownMenuItem onSelect={() => openDialog((close) => <EquipmentForm copyOf={item} close={close} />)}><CopyIcon />Duplicate</DropdownMenuItem>}
          </DropdownMenuGroup>
          {manage && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuGroup>
                <DropdownMenuItem asChild><Link to="/labels" search={{ ids: item.id }}><PrinterIcon />Print label</Link></DropdownMenuItem>
                <DropdownMenuItem onSelect={relabel}><RefreshCwIcon />Make a new label</DropdownMenuItem>
              </DropdownMenuGroup>
            </>
          )}
          {(manage || mine) && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuGroup>
                {item.status === "out" && <DropdownMenuItem onSelect={() => openReturn([item], mine ? undefined : holder?.name.split(" ")[0])}><Undo2Icon />Mark as returned</DropdownMenuItem>}
                {manage && item.status !== "lost" && <DropdownMenuItem onSelect={() => mark("lost")}><SearchXIcon />Mark as lost</DropdownMenuItem>}
                {manage && item.status !== "retired" && <DropdownMenuItem onSelect={() => mark("retired")}><ArchiveIcon />Retire</DropdownMenuItem>}
                {manage && <DropdownMenuItem variant="destructive" onSelect={remove}><Trash2Icon />Delete</DropdownMenuItem>}
              </DropdownMenuGroup>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}
