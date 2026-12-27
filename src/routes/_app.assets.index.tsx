import { bookValueCents, type EquipmentStatus } from "@shared/domain"
import type { EquipmentRow } from "@shared/types"
import { useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router"
import {
  ArchiveIcon, ArrowRightLeftIcon, CalendarPlusIcon, DownloadIcon, EllipsisIcon, HandHelpingIcon, MapPinIcon, MessageSquareWarningIcon, PackageIcon, PlusIcon, QrCodeIcon, SearchIcon, ShapesIcon, Trash2Icon,
  Undo2Icon, UploadIcon, UserPlusIcon,
} from "lucide-react"
import { useDeferredValue, useMemo, useState } from "react"
import { AssetTag } from "@/components/brand"
import { type Column, DataTable, useOpen } from "@/components/data-table"
import { confirm, DialogContent, openDialog } from "@/components/dialogs"
import { EmptyState } from "@/components/empty-state"
import { SearchBox, Views } from "@/components/filters"
import { Page } from "@/components/page"
import { PersonName } from "@/components/person"
import { Picker } from "@/components/picker"
import { Thumb } from "@/components/thumb"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { openBooking } from "@/features/booking-form"
import { openAssign, openReturn } from "@/features/custody"
import { useHoldingActions } from "@/features/holding"
import { openImport } from "@/features/import-dialog"
import { matches, toWords } from "@/features/item-picker"
import { categoryOptions, createCategory, createLocation, locationOptions, memberOptions } from "@/features/options"
import { openEquipmentForm } from "@/features/palette"
import { openRequest } from "@/features/request-form"
import { downloadCsv } from "@/lib/csv"
import { formatDate, money } from "@/lib/format"
import { AssetStatusBadge, CONDITION, EQUIPMENT_STATUS } from "@/lib/meta"
import { equipmentQuery, useAct, useCatalog, useSession } from "@/lib/queries"
import { strings } from "@/lib/search"
import { plural } from "@/lib/utils"

export const Route = createFileRoute("/_app/assets/")({
  validateSearch: strings("q", "view", "category", "location", "holder", "kit"),
  loader: ({ context }) => context.queryClient.ensureQueryData(equipmentQuery),
  component: Assets,
})

const many = (value: string | undefined) => (value ? value.split(",") : [])

function Assets() {
  const search = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  const { data } = useSuspenseQuery(equipmentQuery)
  const { org, member, today, can } = useSession()
  const catalog = useCatalog()
  const { category, location, member: people } = catalog
  const manage = can("equipment.manage")
  const open = useOpen<EquipmentRow>("/assets/$id")
  const holdingActions = useHoldingActions()
  const [query, setQuery] = useState(search.q ?? "")
  const deferred = useDeferredValue(query)
  const set = (patch: Partial<typeof search>) => navigate({ search: (s) => ({ ...s, ...patch }), replace: true })

  const views = useMemo(() => [
    { value: "all", label: "All", test: (e: EquipmentRow) => e.status !== "retired", always: true },
    { value: "out", label: "Assigned", test: (e: EquipmentRow) => e.status === "out" && !e.dueOn, always: true },
    { value: "loan", label: "On loan", test: (e: EquipmentRow) => e.dueOn !== null },
    { value: "overdue", label: "Overdue", test: (e: EquipmentRow) => e.dueOn !== null && e.dueOn < today },
    { value: "available", label: "In stock", test: (e: EquipmentRow) => e.status === "available", always: true },
    { value: "repair", label: "In repair", test: (e: EquipmentRow) => e.status === "repair" },
    { value: "lost", label: "Lost", test: (e: EquipmentRow) => e.status === "lost" },
    { value: "retired", label: "Retired", test: (e: EquipmentRow) => e.status === "retired" },
  ], [today])
  const view = views.find((v) => v.value === search.view) ?? views[0]!

  const filtered = useMemo(() => {
    const words = toWords(deferred)
    const cats = many(search.category), locs = many(search.location), holders = many(search.holder), kits = many(search.kit)
    return data.filter((e) =>
      (!cats.length || cats.includes(e.categoryId ?? "")) && (!locs.length || locs.includes(e.locationId ?? "")) && (!holders.length || holders.includes(e.holderId ?? "")) && (!kits.length || kits.includes(e.kitId ?? "")) &&
      matches(e, words, `${category.get(e.categoryId ?? "")?.name ?? ""} ${people.get(e.holderId ?? "")?.name ?? ""} ${location.get(e.locationId ?? "")?.name ?? ""}`))
  }, [data, deferred, search.category, search.location, search.holder, search.kit, category, people, location])
  const rows = useMemo(() => filtered.filter(view.test), [filtered, view])
  const narrowed = [search.category, search.location, search.holder, search.kit, query].some(Boolean)
  const clear = () => { setQuery(""); void navigate({ search: { view: search.view }, replace: true }) }

  const columns = useMemo<Column<EquipmentRow>[]>(() => [
    { id: "name", header: "Asset", label: "Name", fixed: true, sort: (e) => e.name, cell: (e) => (
      <div className="flex items-center gap-3">
        <Thumb fileId={e.photoFileId} icon={category.get(e.categoryId ?? "")?.icon} />
        <div className="max-w-64 min-w-0"><Link to="/assets/$id" params={{ id: e.id }} className="block truncate font-medium hover:underline">{e.name}</Link><p className="truncate text-muted-foreground">{[e.brand, e.model].filter(Boolean).join(" ")}</p></div>
      </div>
    ) },
    { id: "holder", header: "With", sort: (e) => people.get(e.holderId ?? "")?.name, cell: (e) => { const p = people.get(e.holderId ?? ""); if (manage && e.status === "available" && e.condition !== "broken") return <Button variant="outline" size="xs" aria-label={`Assign ${e.name}`} onClick={() => openAssign([e])}><UserPlusIcon data-icon="inline-start" />Assign</Button>; return p && (can("people.view") ? <Link to="/people/$id" params={{ id: p.id }} className="hover:underline"><PersonName name={p.name} /></Link> : <PersonName name={p.name} />) } },
    { id: "status", header: "Status", sort: (e) => `${e.status}${e.dueOn ?? "~"}`, cell: (e) => <span className="flex items-center gap-2"><AssetStatusBadge status={e.status} condition={e.condition} dueOn={e.dueOn} today={today} />{e.dueOn && <span className="text-muted-foreground max-xl:hidden">{e.dueOn < today ? "since" : "until"} {formatDate(e.dueOn)}</span>}</span> },
    { id: "tag", header: "Tag", label: "Asset tag", sort: (e) => e.assetTag, cell: (e) => <AssetTag>{e.assetTag}</AssetTag>, className: "max-lg:hidden" },
    { id: "category", header: "Category", sort: (e) => category.get(e.categoryId ?? "")?.name, cell: (e) => category.get(e.categoryId ?? "")?.name, className: "max-lg:hidden" },
    { id: "location", header: "Location", sort: (e) => location.get(e.locationId ?? "")?.name, cell: (e) => location.get(e.locationId ?? "")?.name, hidden: true },
    { id: "serial", header: "Serial number", sort: (e) => e.serial, cell: (e) => <span className="font-mono text-xs">{e.serial}</span>, hidden: true },
    { id: "condition", header: "Condition", cell: (e) => CONDITION[e.condition], hidden: true },
    ...(manage ? [
      { id: "price", header: "Price", align: "right", descFirst: true, sort: (e) => e.priceCents, cell: (e) => e.priceCents !== null && money(e.priceCents, org.currency, "round"), className: "max-xl:hidden" },
      { id: "purchased", header: "Bought", sort: (e) => e.purchasedOn, descFirst: true, cell: (e) => e.purchasedOn && formatDate(e.purchasedOn), hidden: true },
      { id: "warranty", header: "Warranty", sort: (e) => e.warrantyUntil, cell: (e) => e.warrantyUntil && formatDate(e.warrantyUntil), hidden: true },
    ] satisfies Column<EquipmentRow>[] : []),
    { id: "added", header: "Added", sort: (e) => e.createdAt, descFirst: true, cell: (e) => formatDate(new Date(e.createdAt).toISOString().slice(0, 10)), hidden: true },
  ], [category, location, people, manage, org.currency, today, can])

  const exportRows = (list: EquipmentRow[]) => downloadCsv(`${org.name} assets ${today}`,
    ["Name", "Asset tag", "Brand", "Model", "Serial number", "Category", "Location", "Status", "Assigned to", "Due back", "Condition", ...(manage ? ["Bought on", `Price (${org.currency})`, `Book value (${org.currency})`, "Warranty until", "Next service"] : [])],
    list.map((e) => [
      e.name, e.assetTag, e.brand, e.model, e.serial, category.get(e.categoryId ?? "")?.name, location.get(e.locationId ?? "")?.name, e.dueOn ? "On loan" : EQUIPMENT_STATUS[e.status].label, people.get(e.holderId ?? "")?.name, e.dueOn, CONDITION[e.condition],
      ...(manage ? [e.purchasedOn, e.priceCents === null ? null : e.priceCents / 100, ((v) => (v === null ? null : v / 100))(bookValueCents(e.priceCents, e.purchasedOn, category.get(e.categoryId ?? "")?.usefulLifeMonths ?? null, today)), e.warrantyUntil, e.nextServiceOn] : []),
    ]))

  if (!data.length) {
    return (
      <Page title="Assets">
        <EmptyState icon={<PackageIcon />} title={manage ? "Add your first asset" : "No assets yet"} className="py-24"
          action={manage && <><Button onClick={openEquipmentForm}><PlusIcon data-icon="inline-start" />Add an asset</Button><Button variant="outline" onClick={openImport}><UploadIcon data-icon="inline-start" />Import a spreadsheet</Button></>}>
          {manage ? "Laptops, phones, cameras, chairs. Each one gets its own tag and a QR label you can print. Have a spreadsheet already? Bring it in, with who has what." : "Whoever looks after the assets hasn't added any."}
        </EmptyState>
      </Page>
    )
  }

  return (
    <Page title="Assets"
      tabs={<Views value={view.value} onChange={(v) => set({ view: v === "all" ? undefined : v })} options={views.map((v) => ({ ...v, count: filtered.filter(v.test).length })).filter((v) => v.count || v.always || v.value === view.value)} />}
      actions={<>
        {manage && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild><Button variant="outline" size="icon" aria-label="More"><EllipsisIcon /></Button></DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52">
              <DropdownMenuGroup>
                <DropdownMenuItem onSelect={openImport}><UploadIcon />Import a spreadsheet</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => exportRows(rows)}><DownloadIcon />Export {plural(rows.length, "asset")}</DropdownMenuItem>
                <DropdownMenuItem asChild><Link to="/labels"><QrCodeIcon />Print labels</Link></DropdownMenuItem>
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
        {manage ? <Button onClick={openEquipmentForm}><PlusIcon data-icon="inline-start" />Add<span className="max-sm:sr-only"> an asset</span></Button> : <Button onClick={() => openBooking()}><CalendarPlusIcon data-icon="inline-start" />Book something</Button>}
      </>}>
      <DataTable id="assets" data={rows} columns={columns} noun="asset" sort={{ id: "name" }} reset={JSON.stringify([search, deferred])} onOpen={open} label={(e) => e.name}
        search={<SearchBox value={query} onChange={(q) => { setQuery(q); void set({ q: q || undefined }) }} placeholder="Search assets or people" />}
        filters={[
          { label: "Category", values: many(search.category), onChange: (v) => set({ category: v.join(",") || undefined }), options: categoryOptions(catalog.equipmentCategories) },
          { label: "Person", values: many(search.holder), onChange: (v) => set({ holder: v.join(",") || undefined }), options: memberOptions(catalog.members.filter((m) => data.some((e) => e.holderId === m.id))) },
          { label: "Location", values: many(search.location), onChange: (v) => set({ location: v.join(",") || undefined }), options: locationOptions(catalog.locations) },
          search.kit && { label: "Kit", values: many(search.kit), onChange: (v) => set({ kit: v.join(",") || undefined }), options: catalog.kits.map((k) => ({ value: k.id, label: k.name })) },
        ]}
        onClear={narrowed ? clear : undefined}
        actions={(e) => e.status === "out" && (manage || e.holderId === member.id) ? holdingActions(e, e.holderId === member.id ? undefined : people.get(e.holderId ?? "")?.name.split(" ")[0]) : [
          e.status === "available" && manage && { label: "Assign to someone", icon: <UserPlusIcon />, onSelect: () => openAssign([e]) },
          e.status === "available" && !manage && org.settings.selfCheckout && { label: "Borrow it", icon: <HandHelpingIcon />, onSelect: () => openAssign([e]) },
          { label: "Book it", icon: <CalendarPlusIcon />, onSelect: () => openBooking({ equipmentIds: [e.id] }) },
          { label: "Report a problem", icon: <MessageSquareWarningIcon />, onSelect: () => openRequest({ equipmentId: e.id }) },
          manage && { label: "Print label", icon: <QrCodeIcon />, onSelect: () => navigate({ to: "/labels", search: { ids: e.id } }) },
        ]}
        bulk={manage ? (items, done) => <Bulk items={items} done={done} onExport={() => exportRows(items)} /> : undefined}
        mobile={(e) => { const p = people.get(e.holderId ?? ""); return (
          <Link to="/assets/$id" params={{ id: e.id }} className="flex items-center gap-3">
            <Thumb fileId={e.photoFileId} icon={category.get(e.categoryId ?? "")?.icon} />
            <span className="min-w-0 flex-1"><span className="block truncate font-medium">{e.name}</span><span className="block truncate text-muted-foreground">{p ? `With ${p.name}${e.dueOn && e.dueOn >= today ? `, back ${formatDate(e.dueOn)}` : ""}` : e.status === "available" && e.condition !== "broken" ? `In stock, ${e.assetTag}` : e.assetTag}</span></span>
            {((e.dueOn && e.dueOn < today) || !(e.status === "out" || (e.status === "available" && e.condition !== "broken"))) && <AssetStatusBadge status={e.status} condition={e.condition} dueOn={e.dueOn} today={today} />}
          </Link>
        ) }}
        empty={<EmptyState icon={<SearchIcon />} title="Nothing matches" action={narrowed && <Button variant="outline" onClick={clear}>Clear filters</Button>}>{narrowed ? "Try a different search, or clear the filters." : `There's nothing under ${view.label} right now.`}</EmptyState>} />
    </Page>
  )
}

function Bulk({ items, done, onExport }: { items: EquipmentRow[]; done: () => void; onExport: () => void }) {
  const { run } = useAct()
  const navigate = useNavigate()
  const ids = items.map((i) => i.id)
  const all = (...s: EquipmentStatus[]) => items.every((i) => s.includes(i.status))
  const what = plural(items.length, "asset")
  const change = (body: object, said: string) => run({ method: "POST", path: "/equipment/bulk", body: { ids, ...body } }, said).then((ok) => ok && done())
  const setStatus = async (status: "available" | "lost" | "retired" | "repair") => {
    const out = items.filter((i) => i.status === "out").length
    const label = EQUIPMENT_STATUS[status].label.toLowerCase()
    if (out && !(await confirm({ title: `Mark ${what} as ${label}?`, body: `${plural(out, "asset")} with someone right now will be closed off as returned.`, action: "Mark them" }))) return
    await change({ status }, `${what} marked as ${label}`)
  }
  const remove = async () => {
    if (await confirm({ title: `Delete ${what}?`, body: "Their history, photos and labels go too, and this can't be undone. To keep the history, mark them as retired instead.", action: `Delete ${what}`, danger: true }) && await run({ method: "POST", path: "/equipment/delete", body: { ids } }, `${what} deleted`)) done()
  }
  const field = (name: "categoryId" | "locationId") => openDialog((close) => <BulkField field={name} what={what} close={close} onSave={(id, to) => change({ [name]: id }, `${what} moved to ${to}`)} />)
  return (
    <>
      {all("available", "out") && <Button size="sm" onClick={() => openAssign(items)}>{all("out") ? <ArrowRightLeftIcon data-icon="inline-start" /> : <UserPlusIcon data-icon="inline-start" />}{all("out") ? "Move" : "Assign"}</Button>}
      <Button size="sm" variant="outline" onClick={() => navigate({ to: "/labels", search: { ids: ids.join(",") } })}><QrCodeIcon data-icon="inline-start" />Labels</Button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild><Button size="icon-sm" variant="outline" aria-label="More for the selected assets"><EllipsisIcon /></Button></DropdownMenuTrigger>
        <DropdownMenuContent side="top" align="end" className="w-52">
          <DropdownMenuGroup>
            <DropdownMenuItem onSelect={() => openBooking({ equipmentIds: ids })}><CalendarPlusIcon />Book</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => field("categoryId")}><ShapesIcon />Change category</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => field("locationId")}><MapPinIcon />Change location</DropdownMenuItem>
            <DropdownMenuItem onSelect={onExport}><DownloadIcon />Export</DropdownMenuItem>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuGroup>
            {all("out") && <DropdownMenuItem onSelect={() => openReturn(items)}><Undo2Icon />Mark as returned</DropdownMenuItem>}
            {(["available", "repair", "lost", "retired"] as const).filter((s) => !all(s) && !(s === "available" && all("out"))).map((s) => { const Icon = s === "retired" ? ArchiveIcon : EQUIPMENT_STATUS[s].icon; return <DropdownMenuItem key={s} onSelect={() => setStatus(s)}><Icon />Mark as {EQUIPMENT_STATUS[s].label.toLowerCase()}</DropdownMenuItem> })}
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuGroup><DropdownMenuItem variant="destructive" onSelect={remove}><Trash2Icon />Delete</DropdownMenuItem></DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  )
}

function BulkField({ field, what, close, onSave }: { field: "categoryId" | "locationId"; what: string; close: () => void; onSave: (id: string, name: string) => Promise<unknown> }) {
  const catalog = useCatalog()
  const [value, setValue] = useState<string | null>(null)
  const list = field === "categoryId" ? catalog.category : catalog.location
  return (
    <DialogContent size="sm" title={`Change ${field === "categoryId" ? "category" : "location"}`} description={what} footer={<Button disabled={!value} onClick={() => { void onSave(value!, list.get(value!)?.name ?? ""); close() }}>Move {what}</Button>}>
      <Picker value={value} onChange={setValue} label={field === "categoryId" ? "Category" : "Location"} options={field === "categoryId" ? categoryOptions(catalog.equipmentCategories) : locationOptions(catalog.locations)} onCreate={field === "categoryId" ? createCategory("equipment") : createLocation} />
    </DialogContent>
  )
}
