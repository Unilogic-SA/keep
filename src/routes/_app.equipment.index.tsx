import { bookValueCents, daysBetween, type EquipmentStatus } from "@shared/domain"
import type { EquipmentRow } from "@shared/types"
import { useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router"
import { useVirtualizer } from "@tanstack/react-virtual"
import { Archive, ArrowDown, ArrowUp, Boxes, Download, Ellipsis, FolderPen, MapPin, Package, Plus, QrCode, Search, Shapes, Trash2, Undo2, Upload, UserRound, X } from "lucide-react"
import { useDeferredValue, useMemo, useRef, useState } from "react"
import { AssetTag } from "@/components/brand"
import { Thumb } from "@/components/item-thumb"
import { Page } from "@/components/page"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/controls"
import { confirm, openDialog } from "@/components/ui/dialogs"
import { Empty } from "@/components/ui/display"
import { Input } from "@/components/ui/field"
import { DialogContent, Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from "@/components/ui/overlay"
import { Picker } from "@/components/ui/picker"
import { openBooking } from "@/features/booking-form"
import { openCheckout, openReturn } from "@/features/custody"
import { Filter } from "@/features/filter"
import { openImport } from "@/features/import-dialog"
import { matches, toWords } from "@/features/item-picker"
import { categoryOptions, createCategory, createLocation, locationOptions, memberOptions } from "@/features/options"
import { openEquipmentForm } from "@/features/palette"
import { ViewTabs } from "@/features/view-tabs"
import { downloadCsv } from "@/lib/csv"
import { formatDate, money } from "@/lib/format"
import { CONDITION, EQUIPMENT_STATUS, EquipmentStatusBadge } from "@/lib/meta"
import { equipmentQuery, useAct, useCatalog, useSession } from "@/lib/queries"
import { strings } from "@/lib/search"
import { cn, plural } from "@/lib/utils"

export const Route = createFileRoute("/_app/equipment/")({
  validateSearch: strings("q", "view", "category", "location", "holder", "kit", "sort"),
  loader: ({ context }) => context.queryClient.ensureQueryData(equipmentQuery),
  component: EquipmentPage,
})

type SortKey = "name" | "assetTag" | "status" | "category" | "location" | "value" | "added"
const many = (value: string | undefined) => (value ? value.split(",") : [])

function EquipmentPage() {
  const search = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  const { data } = useSuspenseQuery(equipmentQuery)
  const { org, member, today, can } = useSession()
  const catalog = useCatalog()
  const { category, location, member: people } = catalog
  const manage = can("equipment.manage")
  const [query, setQuery] = useState(search.q ?? "")
  const deferred = useDeferredValue(query)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const lastClicked = useRef<number | null>(null)
  const set = (patch: Partial<typeof search>) => navigate({ search: (s) => ({ ...s, ...patch }), replace: true })
  const view = search.view ?? "all"
  const sort = search.sort ?? "name"
  const [sortKey, descending] = [sort.replace("-", "") as SortKey, sort.startsWith("-")]

  const isOverdue = (e: EquipmentRow) => e.dueOn !== null && e.dueOn < today
  const views: { key: string; label: string; test: (e: EquipmentRow) => boolean; always?: boolean }[] = [
    { key: "all", label: "All", test: (e) => e.status !== "retired", always: true },
    { key: "available", label: "Available", test: (e) => e.status === "available", always: true },
    { key: "out", label: "Out", test: (e) => e.status === "out", always: true },
    { key: "overdue", label: "Overdue", test: isOverdue },
    { key: "mine", label: "With me", test: (e) => e.holderId === member.id },
    { key: "repair", label: "In repair", test: (e) => e.status === "repair" },
    { key: "lost", label: "Lost", test: (e) => e.status === "lost" },
    { key: "retired", label: "Retired", test: (e) => e.status === "retired" },
  ]

  const filtered = useMemo(() => {
    const words = toWords(deferred)
    const cats = many(search.category), locs = many(search.location), holders = many(search.holder), kits = many(search.kit)
    return data.filter((e) =>
      (!cats.length || cats.includes(e.categoryId ?? "")) && (!locs.length || locs.includes(e.locationId ?? "")) && (!holders.length || holders.includes(e.holderId ?? "")) && (!kits.length || kits.includes(e.kitId ?? "")) &&
      matches(e, words, `${category.get(e.categoryId ?? "")?.name ?? ""} ${people.get(e.holderId ?? "")?.name ?? ""} ${location.get(e.locationId ?? "")?.name ?? ""}`))
  }, [data, deferred, search.category, search.location, search.holder, search.kit, category, people, location])

  const active = views.find((v) => v.key === view) ?? views[0]!
  const rows = useMemo(() => {
    const keyOf: Record<SortKey, (e: EquipmentRow) => string | number> = {
      name: (e) => e.name.toLowerCase(), assetTag: (e) => e.assetTag, status: (e) => `${e.status}${e.dueOn ?? "~"}`, category: (e) => category.get(e.categoryId ?? "")?.name.toLowerCase() ?? "~",
      location: (e) => location.get(e.locationId ?? "")?.name.toLowerCase() ?? "~", value: (e) => e.priceCents ?? -1, added: (e) => e.createdAt,
    }
    const key = keyOf[sortKey] ?? keyOf.name
    const compare = new Intl.Collator(undefined, { numeric: true }).compare
    return filtered.filter(active.test).map((e) => [key(e), e] as const)
      .sort(([a, x], [b, y]) => (typeof a === "number" && typeof b === "number" ? a - b : compare(String(a), String(b))) * (descending ? -1 : 1) || compare(x.name, y.name) || compare(x.assetTag, y.assetTag)).map(([, e]) => e)
    // `active` is rebuilt every render; `view` is what identifies it.
  }, [filtered, view, sortKey, descending, category, location, today])

  const listRef = useRef<HTMLDivElement>(null)
  const virtualizer = useVirtualizer({
    count: rows.length, getScrollElement: () => document.getElementById("main"), estimateSize: () => 60, overscan: 12, scrollMargin: listRef.current?.offsetTop ?? 0, getItemKey: (i) => rows[i]!.id,
  })

  const chosen = rows.filter((e) => selected.has(e.id))
  const toggle = (index: number, shift: boolean) => {
    const next = new Set(selected)
    const turnOn = !next.has(rows[index]!.id)
    const [a, b] = shift && lastClicked.current !== null ? [Math.min(lastClicked.current, index), Math.max(lastClicked.current, index)] : [index, index]
    for (let i = a; i <= b; i++) { const id = rows[i]?.id; if (id) { if (turnOn) next.add(id); else next.delete(id) } }
    lastClicked.current = index
    setSelected(next)
  }
  const filters = [search.category, search.location, search.holder, search.kit].some(Boolean) || Boolean(query)
  const clear = () => { setQuery(""); void navigate({ search: { view: search.view, sort: search.sort }, replace: true }) }

  const exportRows = (list: EquipmentRow[]) => downloadCsv(`${org.name} equipment ${today}`,
    ["Name", "Asset tag", "Brand", "Model", "Serial number", "Category", "Location", "Status", "With", "Due back", "Condition", ...(manage ? ["Bought on", `Price (${org.currency})`, `Book value (${org.currency})`, "Warranty until", "Next service"] : [])],
    list.map((e) => [
      e.name, e.assetTag, e.brand, e.model, e.serial, category.get(e.categoryId ?? "")?.name, location.get(e.locationId ?? "")?.name, EQUIPMENT_STATUS[e.status].label, people.get(e.holderId ?? "")?.name, e.dueOn, CONDITION[e.condition],
      ...(manage ? [e.purchasedOn, e.priceCents === null ? null : e.priceCents / 100, ((v) => (v === null ? null : v / 100))(bookValueCents(e.priceCents, e.purchasedOn, category.get(e.categoryId ?? "")?.usefulLifeMonths ?? null, today)), e.warrantyUntil, e.nextServiceOn] : []),
    ]))

  if (!data.length) {
    return (
      <Page title="Equipment">
        <Empty icon={<Package />} title={manage ? "Add your first piece of equipment" : "No equipment yet"} className="py-24"
          action={manage && <><Button onClick={openEquipmentForm}><Plus />Add equipment</Button><Button variant="outline" onClick={openImport}><Upload />Import a spreadsheet</Button></>}>
          {manage ? "Each item gets its own asset tag and a QR label you can print. Have a spreadsheet already? Bring it in." : "Whoever looks after the equipment hasn't added any."}
        </Empty>
      </Page>
    )
  }

  const columns = cn("md:grid-cols-[minmax(0,2.4fr)_7rem_minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1fr)_6.5rem]", manage && "md:grid-cols-[1.25rem_minmax(0,2.4fr)_7rem_minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1fr)_6rem_6.5rem]")
  const head = (key: SortKey, label: string, className?: string) => (
    <span role="columnheader" aria-sort={sortKey === key ? (descending ? "descending" : "ascending") : "none"} className={className}>
      <button type="button" className="inline-flex items-center gap-1 hover:text-foreground" onClick={() => set({ sort: sortKey === key && !descending ? `-${key}` : key === "name" ? undefined : key })}>
        {label}{sortKey === key && (descending ? <ArrowDown className="size-3" /> : <ArrowUp className="size-3" />)}
      </button>
    </span>
  )

  return (
    <Page wide title="Equipment" className="pb-24"
      actions={<>
        {manage && <Menu><MenuTrigger asChild><Button variant="outline" size="icon" aria-label="More"><Ellipsis /></Button></MenuTrigger><MenuContent>
          <MenuItem onSelect={openImport}><Upload />Import a spreadsheet</MenuItem><MenuItem onSelect={() => exportRows(rows)}><Download />Export {plural(rows.length, "item")}</MenuItem>
          <MenuSeparator /><MenuItem asChild><Link to="/labels"><QrCode />Print labels</Link></MenuItem>
        </MenuContent></Menu>}
        {manage ? <Button onClick={openEquipmentForm}><Plus />Add equipment</Button> : <Button onClick={() => openBooking()}>Book equipment</Button>}
      </>}>
      <ViewTabs views={views.map((v) => ({ ...v, count: filtered.filter(v.test).length, danger: v.key === "overdue" }))} value={active.key} onChange={(key) => { setSelected(new Set()); void set({ view: key === "all" ? undefined : key }) }} />

      <div className="mb-2 flex flex-wrap items-center gap-2">
        <div className="relative min-w-52 flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-2.5 size-4 text-muted-foreground" />
          <Input type="search" value={query} placeholder="Search equipment" aria-label="Search equipment" className="pl-9" onChange={(e) => { setQuery(e.target.value); void set({ q: e.target.value || undefined }) }} />
        </div>
        <div className="flex gap-2 max-sm:-mx-4 max-sm:w-screen max-sm:overflow-x-auto max-sm:px-4 max-sm:scrollbar-none">
        <Filter icon={<Shapes />} label="Category" value={search.category} onChange={(v) => set({ category: v })} options={categoryOptions(catalog.equipmentCategories)} />
        {catalog.locations.length > 0 && <Filter icon={<MapPin />} label="Location" value={search.location} onChange={(v) => set({ location: v })} options={locationOptions(catalog.locations)} />}
        <Filter icon={<UserRound />} label="Person" value={search.holder} onChange={(v) => set({ holder: v })} options={memberOptions(catalog.members.filter((m) => data.some((e) => e.holderId === m.id)))} />
        {catalog.kits.length > 0 && <Filter icon={<Boxes />} label="Kit" value={search.kit} onChange={(v) => set({ kit: v })} options={catalog.kits.map((k) => ({ value: k.id, label: k.name }))} />}
        {filters && <Button variant="ghost" size="sm" onClick={clear}><X />Clear</Button>}
        </div>
      </div>

      <div role="table" aria-label="Equipment" aria-rowcount={rows.length}>
        <div role="row" className={cn("hidden h-9 items-center gap-4 border-b px-2 text-xs font-medium text-muted-foreground md:grid", columns)}>
          {manage && <span role="columnheader" className="flex"><Checkbox aria-label="Select all" checked={rows.length > 0 && chosen.length === rows.length ? true : chosen.length ? "indeterminate" : false} onCheckedChange={(on) => setSelected(on === true ? new Set(rows.map((r) => r.id)) : new Set())} /></span>}
          {head("name", "Item")}{head("assetTag", "Asset tag")}{head("status", "Status")}{head("category", "Category")}{head("location", "Location")}{manage && head("value", "Price", "text-right")}<span role="columnheader"><span className="sr-only">Actions</span></span>
        </div>
        <div ref={listRef} className="relative" style={{ height: virtualizer.getTotalSize() }}>
          {virtualizer.getVirtualItems().map((row) => {
            const e = rows[row.index]!
            const holder = people.get(e.holderId ?? "")
            const late = isOverdue(e)
            const checked = selected.has(e.id)
            return (
              <div key={row.key} role="row" data-selected={checked || undefined} style={{ transform: `translateY(${row.start - virtualizer.options.scrollMargin}px)` }}
                className={cn("group absolute inset-x-0 top-0 grid h-15 grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-b px-2 hover:bg-muted/60 data-selected:bg-brand-soft/60 md:gap-4", manage && "grid-cols-[1.25rem_minmax(0,1fr)_auto]", columns)}>
                {manage && <span role="cell" className="flex"><Checkbox aria-label={`Select ${e.name}`} checked={checked} onClick={(ev) => { ev.preventDefault(); toggle(row.index, ev.shiftKey) }} /></span>}
                <div role="cell" className="flex min-w-0 items-center gap-3">
                  <Thumb fileId={e.photoFileId} icon={category.get(e.categoryId ?? "")?.icon} />
                  <div className="min-w-0">
                    <Link to="/equipment/$id" params={{ id: e.id }} className="block truncate font-medium after:absolute after:inset-0">{e.name}</Link>
                    <p className="truncate text-[13px] text-muted-foreground"><span className="md:hidden">{e.assetTag}{holder && ` · ${holder.name}`}</span><span className="max-md:hidden">{[e.brand, e.model].filter(Boolean).join(" ")}</span></p>
                  </div>
                </div>
                <div role="cell" className="max-md:hidden"><AssetTag>{e.assetTag}</AssetTag></div>
                <div role="cell" className="flex min-w-0 flex-col items-end gap-0.5 md:items-start">
                  <span className="flex max-w-full items-center gap-2"><EquipmentStatusBadge status={e.status} condition={e.condition} />{holder && <span className="truncate text-[13px] max-md:hidden">{holder.name}</span>}</span>
                  {e.dueOn && <span className={cn("text-xs text-muted-foreground", late && "font-medium text-danger-text")}>{late ? `${plural(daysBetween(e.dueOn, today), "day")} overdue` : `Due ${formatDate(e.dueOn)}`}</span>}
                </div>
                <div role="cell" className="truncate text-[13px] max-md:hidden">{category.get(e.categoryId ?? "")?.name}</div>
                <div role="cell" className="truncate text-[13px] max-md:hidden">{location.get(e.locationId ?? "")?.name}</div>
                {manage && <div role="cell" className="truncate text-right text-[13px] tabular-nums max-md:hidden">{e.priceCents !== null && money(e.priceCents, org.currency, "round")}</div>}
                <div role="cell" className="relative z-1 text-right max-md:hidden">
                  {e.status === "available" && (manage || org.settings.selfCheckout) && <Button size="sm" variant="outline" className="opacity-0 focus-visible:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-100" onClick={() => openCheckout([e])}>Check out</Button>}
                  {e.status === "out" && (manage || e.holderId === member.id) && <Button size="sm" variant="outline" className="opacity-0 focus-visible:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-100" onClick={() => openReturn([e])}>Return</Button>}
                </div>
              </div>
            )
          })}
        </div>
      </div>
      {!rows.length && <Empty icon={<Search />} title="Nothing matches" action={filters ? <Button variant="outline" onClick={clear}>Clear filters</Button> : undefined}>{filters ? "Try a different search, or clear the filters." : `There's nothing under ${active.label} right now.`}</Empty>}
      {chosen.length > 0 && <BulkBar items={chosen} onClear={() => setSelected(new Set())} onExport={() => exportRows(chosen)} />}
    </Page>
  )
}

function BulkBar({ items, onClear, onExport }: { items: EquipmentRow[]; onClear: () => void; onExport: () => void }) {
  const { run } = useAct()
  const navigate = useNavigate()
  const ids = items.map((i) => i.id)
  const all = (s: EquipmentStatus) => items.every((i) => i.status === s)
  const what = plural(items.length, "item")
  const change = (body: object, done: string) => run({ method: "POST", path: "/equipment/bulk", body: { ids, ...body } }, done).then((ok) => ok && onClear())
  const setStatus = async (status: "available" | "lost" | "retired" | "repair") => {
    const out = items.filter((i) => i.status === "out").length
    if (out && !(await confirm({ title: `Mark ${what} as ${EQUIPMENT_STATUS[status].label.toLowerCase()}?`, body: `${plural(out, "item")} checked out right now will be closed off as returned.`, action: "Mark them" }))) return
    await change({ status }, `${what} marked as ${EQUIPMENT_STATUS[status].label.toLowerCase()}`)
  }
  const remove = async () => {
    if (await confirm({ title: `Delete ${what}?`, body: "Their history, photos and labels go too, and this can't be undone. To keep the history, mark them as retired instead.", action: `Delete ${what}`, danger: true }) && await run({ method: "POST", path: "/equipment/delete", body: { ids } }, `${what} deleted`)) onClear()
  }
  return (
    <div role="toolbar" aria-label="Selected equipment" className="fixed inset-x-2 bottom-[calc(4.25rem+env(safe-area-inset-bottom))] z-20 mx-auto flex w-fit max-w-[calc(100vw-1rem)] items-center gap-1 overflow-x-auto rounded-xl bg-primary p-1.5 pl-4 text-primary-foreground shadow-pop scrollbar-none animate-in slide-in-from-bottom-4 fade-in-0 md:bottom-6 md:left-58">
      <span className="mr-2 whitespace-nowrap text-[13px] font-medium tabular-nums">{items.length} selected</span>
      {all("available") && <BarButton onClick={() => openCheckout(items)}>Check out</BarButton>}
      {all("out") && <BarButton onClick={() => openReturn(items)}><Undo2 />Return</BarButton>}
      <BarButton onClick={() => navigate({ to: "/labels", search: { ids: ids.join(",") } })}><QrCode />Labels</BarButton>
      <BarButton onClick={() => openBooking({ equipmentIds: ids })}>Book</BarButton>
      <Menu><MenuTrigger asChild><BarButton><FolderPen />Change</BarButton></MenuTrigger><MenuContent side="top" align="center">
        <MenuItem onSelect={() => openDialog((close) => <BulkField field="categoryId" what={what} close={close} onSave={(id, name) => change({ categoryId: id }, `${what} moved to ${name}`)} />)}><Shapes />Category</MenuItem>
        <MenuItem onSelect={() => openDialog((close) => <BulkField field="locationId" what={what} close={close} onSave={(id, name) => change({ locationId: id }, `${what} moved to ${name}`)} />)}><MapPin />Location</MenuItem>
        <MenuSeparator />
        {(["available", "repair", "lost", "retired"] as const).map((s) => { const Icon = s === "retired" ? Archive : EQUIPMENT_STATUS[s].icon; return <MenuItem key={s} onSelect={() => setStatus(s)}><Icon />Mark as {EQUIPMENT_STATUS[s].label.toLowerCase()}</MenuItem> })}
      </MenuContent></Menu>
      <Menu><MenuTrigger asChild><BarButton aria-label="More"><Ellipsis /></BarButton></MenuTrigger><MenuContent side="top">
        <MenuItem onSelect={onExport}><Download />Export</MenuItem><MenuItem danger onSelect={remove}><Trash2 />Delete</MenuItem>
      </MenuContent></Menu>
      <BarButton aria-label="Clear selection" onClick={onClear}><X /></BarButton>
    </div>
  )
}
const BarButton = ({ className, ...props }: React.ComponentProps<"button">) =>
  <button type="button" className={cn("inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-[13px] font-medium hover:bg-primary-foreground/14 focus-visible:outline-primary-foreground focus-visible:-outline-offset-2 [&_svg]:size-4", className)} {...props} />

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
