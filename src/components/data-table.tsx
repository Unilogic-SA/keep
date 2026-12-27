import { useNavigate } from "@tanstack/react-router"
import {
  type ColumnVisibilityState, createColumnHelper, createPaginatedRowModel, createSortedRowModel, type DisplayColumnDef, FlexRender, metaHelper, type PaginationState,
  rowPaginationFeature, type RowSelectionState, rowSelectionFeature, rowSortingFeature, columnVisibilityFeature, type SortingState, tableFeatures, useTable,
} from "@tanstack/react-table"
import { cn } from "cn"
import { ArrowDownIcon, ArrowUpIcon, ChevronLeftIcon, ChevronRightIcon, ChevronsLeftIcon, ChevronsRightIcon, ChevronsUpDownIcon, EllipsisIcon, Settings2Icon, XIcon } from "lucide-react"
import { type ReactNode, useEffect, useMemo, useState } from "react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import {
  DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { useIsMobile } from "@/hooks/use-mobile"
import { plural, store } from "@/lib/utils"
import { Chosen, Facet, type Filter, FilterSheet } from "./filters"

type Meta = { label?: string; align?: "right"; className?: string }
const features = tableFeatures({
  columnVisibilityFeature, rowPaginationFeature, rowSelectionFeature, rowSortingFeature,
  paginatedRowModel: createPaginatedRowModel(), sortedRowModel: createSortedRowModel(), columnMeta: metaHelper<Meta>(),
})
type ColumnDef<T extends object> = DisplayColumnDef<typeof features, T, any>

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" })

/** One column. `sort` gives the value to order by; blanks always go last. */
export type Column<T> = Meta & { id: string; header: string; cell: (row: T) => ReactNode; sort?: (row: T) => string | number | null | undefined; descFirst?: boolean; fixed?: boolean; hidden?: boolean }

/** Coming back from a row puts you on the same page of the same order. Forgotten on reload. */
const memory = new Map<string, { sorting: SortingState; pageIndex: number; shown: number; reset: string }>()
const SIZES = [25, 50, 100]

/** The whole of a row on a phone is the link, right to its edges. */
const mobileRow = "min-w-0 flex-1 *:min-h-15 *:px-3 *:py-2.5"

export type RowAction = { label: string; icon?: ReactNode; onSelect: () => void; danger?: boolean } | null | false | "" | undefined
export const RowMenu = ({ label, actions, children }: { label: string; actions?: RowAction[]; children?: ReactNode }) => {
  const list = (actions ?? []).filter((a): a is Exclude<RowAction, null | false | "" | undefined> => Boolean(a))
  const safe = list.filter((a) => !a.danger)
  const risky = list.filter((a) => a.danger)
  const item = (a: (typeof list)[number]) => <DropdownMenuItem key={a.label} variant={a.danger ? "destructive" : "default"} onSelect={a.onSelect}>{a.icon}{a.label}</DropdownMenuItem>
  if (!list.length && !children) return null
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild><Button variant="ghost" size="icon-sm" className="relative text-muted-foreground" aria-label={label}><EllipsisIcon /></Button></DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-auto min-w-44">
        {children}
        {safe.length > 0 && <DropdownMenuGroup>{safe.map(item)}</DropdownMenuGroup>}
        {safe.length > 0 && risky.length > 0 && <DropdownMenuSeparator />}
        {risky.length > 0 && <DropdownMenuGroup>{risky.map(item)}</DropdownMenuGroup>}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export function DataTable<T extends { id: string }>({ id, data, columns, noun, search, filters: given, onClear, empty, sort, reset = "", onOpen, label, mobile, actions, bulk, className }: {
  /** Names this table, so the columns people hide and the page they're on are remembered. */
  id: string; data: T[]; columns: Column<T>[]; noun: string; search?: ReactNode; filters?: (Filter | false | "" | undefined)[]; onClear?: () => void; empty?: ReactNode
  sort?: { id: string; desc?: boolean }
  /** Changes whenever the filters do, which goes back to the first page. */
  reset?: string
  /** Where a click anywhere on the row goes. The name should also be a real link, for keyboards and new tabs. */
  onOpen?: (row: T) => void; label: (row: T) => string
  /** What a row becomes on a phone, where a table wouldn't fit. */
  mobile: (row: T) => ReactNode
  actions?: (row: T) => RowAction[]
  bulk?: (rows: T[], clear: () => void) => ReactNode
  className?: string
}) {
  const isMobile = useIsMobile()
  const saved = memory.get(id)
  const [sorting, setSorting] = useState<SortingState>(saved?.sorting ?? (sort ? [{ id: sort.id, desc: Boolean(sort.desc) }] : []))
  const [pagination, setPagination] = useState<PaginationState>({ pageIndex: saved?.reset === reset ? saved.pageIndex : 0, pageSize: store.get("page-size", SIZES[0]!) })
  const [columnVisibility, setColumnVisibility] = useState<ColumnVisibilityState>(() => ({ ...Object.fromEntries(columns.filter((c) => c.hidden).map((c) => [c.id, false])), ...store.get<ColumnVisibilityState>(`columns.${id}`, {}) }))
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({})
  // A phone adds to the end of the list instead of turning pages, and only shows tick boxes when asked.
  const [shown, setShown] = useState(saved?.reset === reset ? saved.shown : SIZES[0]!)
  const [picking, setPicking] = useState(false)

  const [seenReset, setSeenReset] = useState(reset)
  if (seenReset !== reset) { setSeenReset(reset); setPagination((p) => ({ ...p, pageIndex: 0 })); setShown(SIZES[0]!) }
  const pageCount = Math.max(1, Math.ceil(data.length / pagination.pageSize))
  const pageIndex = Math.min(pagination.pageIndex, pageCount - 1)
  useEffect(() => { memory.set(id, { sorting, pageIndex, shown, reset }) }, [id, sorting, pageIndex, shown, reset])
  useEffect(() => { store.set(`columns.${id}`, columnVisibility) }, [id, columnVisibility])
  useEffect(() => { store.set("page-size", pagination.pageSize) }, [pagination.pageSize])

  const defs = useMemo(() => {
    const helper = createColumnHelper<typeof features, T>()
    return columns.map(({ id: columnId, header, cell, sort: by, descFirst, fixed, label: name, align, className: cellClass }) => {
      const common = { id: columnId, header, cell: ({ row }: { row: { original: T } }) => cell(row.original), enableHiding: !fixed, meta: { label: name ?? header, align, className: cellClass } }
      return (by
        ? helper.accessor((row: T) => by(row) ?? undefined, {
          ...common, sortUndefined: "last" as const, sortDescFirst: Boolean(descFirst),
          sortFn: (a, b, key) => { const [x, y] = [a.getValue(key), b.getValue(key)] as [string | number, string | number]; return typeof x === "number" && typeof y === "number" ? x - y : collator.compare(String(x), String(y)) },
        })
        : helper.display({ ...common, enableSorting: false })) as ColumnDef<T>
    })
  }, [columns])

  const table = useTable({
    features, data, columns: defs, getRowId: (row: T) => row.id, autoResetPageIndex: false, enableRowSelection: Boolean(bulk), enableSortingRemoval: false,
    state: { sorting, pagination: isMobile ? { pageIndex: 0, pageSize: shown } : { ...pagination, pageIndex }, columnVisibility, rowSelection },
    onSortingChange: setSorting, onPaginationChange: setPagination, onColumnVisibilityChange: setColumnVisibility, onRowSelectionChange: setRowSelection,
  })

  const rows = table.getRowModel().rows
  const selected = useMemo(() => data.filter((r) => rowSelection[r.id]), [data, rowSelection])
  const clear = () => { setRowSelection({}); setPicking(false) }
  const filters = (given ?? []).filter((f): f is Filter => Boolean(f))
  const allOnPage = rows.length > 0 && rows.every((r) => rowSelection[r.id])
  const togglePage = (on: boolean) => setRowSelection((s) => { const next = { ...s }; for (const r of rows) on ? (next[r.id] = true) : delete next[r.id]; return next })
  const hideable = table.getAllLeafColumns().filter((c) => c.getCanHide())
  const nameOf = (columnId: string) => columns.find((c) => c.id === columnId)?.label ?? columns.find((c) => c.id === columnId)?.header ?? ""
  const current = sorting[0]
  const sortBy = (c: Column<T>) => setSorting([{ id: c.id, desc: current?.id === c.id ? !current.desc : Boolean(c.descFirst) }])

  return (
    <div className={cn("flex min-w-0 flex-col gap-4", className)}>
      {search && isMobile && (
        <>
          <div className="flex items-center gap-2">
            {search}
            <FilterSheet filters={filters} onClear={onClear} result={plural(data.length, noun)}
              sorts={columns.filter((c) => c.sort).map((c) => ({ label: nameOf(c.id), direction: current?.id === c.id ? (current.desc ? "desc" : "asc") : undefined, onPick: () => sortBy(c) }))} />
          </div>
          <Chosen filters={filters} />
        </>
      )}
      {search && !isMobile && <div className="flex flex-wrap items-center gap-2">
        {search}
        {filters.map((f) => <Facet key={f.label} {...f} />)}
        {onClear && <Button variant="ghost" onClick={onClear}>Clear<XIcon data-icon="inline-end" /></Button>}
        <DropdownMenu>
          <DropdownMenuTrigger asChild><Button variant="outline" className="ml-auto" aria-label="View options"><Settings2Icon data-icon="inline-start" />View</Button></DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48">
            <DropdownMenuGroup>
              <DropdownMenuLabel>Sort by</DropdownMenuLabel>
              {columns.filter((c) => c.sort).map((c) => (
                <DropdownMenuItem key={c.id} onSelect={(e) => { e.preventDefault(); sortBy(c) }}>
                  {nameOf(c.id)}{current?.id === c.id && (current.desc ? <ArrowDownIcon className="ml-auto" /> : <ArrowUpIcon className="ml-auto" />)}
                </DropdownMenuItem>
              ))}
            </DropdownMenuGroup>
            {hideable.length > 0 && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuGroup>
                  <DropdownMenuLabel>Columns</DropdownMenuLabel>
                  {hideable.map((c) => <DropdownMenuCheckboxItem key={c.id} checked={c.getIsVisible()} onSelect={(e) => e.preventDefault()} onCheckedChange={(v) => c.toggleVisibility(Boolean(v))}>{nameOf(c.id)}</DropdownMenuCheckboxItem>)}
                </DropdownMenuGroup>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>}

      {isMobile && bulk && data.length > 0 && (
        <div className={cn("-my-2 flex min-h-10 items-center gap-1 text-muted-foreground tabular-nums", picking && "sticky top-14 z-20 -mx-4 bg-background px-4 text-foreground")}>
          <span className="mr-auto" aria-live="polite">{picking ? `${selected.length.toLocaleString()} selected` : plural(data.length, noun)}</span>
          {picking && selected.length < data.length && <Button variant="ghost" size="sm" onClick={() => setRowSelection(Object.fromEntries(data.map((r) => [r.id, true])))}>Select all {data.length.toLocaleString()}</Button>}
          <Button variant="ghost" size="sm" className="-mr-3 text-foreground" onClick={() => (picking ? clear() : setPicking(true))}>{picking ? "Cancel" : "Select"}</Button>
        </div>
      )}

      {!data.length ? <Card className="py-6">{empty}</Card> : isMobile ? (
        <Card className="gap-0 divide-y py-0">
          {rows.map((row) => (picking ? (
            <label key={row.id} data-state={row.getIsSelected() ? "selected" : undefined} className="flex items-center pl-3 data-[state=selected]:bg-muted">
              <Checkbox checked={row.getIsSelected()} onCheckedChange={(v) => row.toggleSelected(Boolean(v))} aria-label={`Select ${label(row.original)}`} />
              <div inert className={mobileRow}>{mobile(row.original)}</div>
            </label>
          ) : (
            <div key={row.id} className="flex items-center">
              <div className={cn(mobileRow, "*:active:bg-muted", actions && "*:pr-1")}>{mobile(row.original)}</div>
              {actions && <span className="pr-1.5"><RowMenu label={`More for ${label(row.original)}`} actions={actions(row.original)} /></span>}
            </div>
          )))}
        </Card>
      ) : (
        <Card className="py-0">
          <Table>
            <TableHeader className="bg-muted/50">
              {table.getHeaderGroups().map((group) => (
                <TableRow key={group.id} className="hover:bg-transparent">
                  {bulk && <TableHead className="w-9 pl-3"><Checkbox checked={allOnPage || (rows.some((r) => rowSelection[r.id]) && "indeterminate")} onCheckedChange={(v) => togglePage(v === true)} aria-label="Select this page" className="align-middle" /></TableHead>}
                  {group.headers.map((header) => {
                    const { align, className: cellClass } = header.column.columnDef.meta ?? {}
                    const direction = header.column.getIsSorted()
                    return (
                      <TableHead key={header.id} aria-sort={direction ? (direction === "asc" ? "ascending" : "descending") : undefined} className={cn("first:pl-3 last:pr-3", align === "right" && "text-right", cellClass)}>
                        {header.column.getCanSort() ? (
                          <Button variant="ghost" size="sm" onClick={header.column.getToggleSortingHandler()} className={cn("-ml-2.5 text-sm text-muted-foreground data-[sorted=true]:text-foreground", align === "right" && "-mr-2.5 ml-auto flex-row-reverse")} data-sorted={Boolean(direction)}>
                            <FlexRender header={header} />
                            {direction === "asc" ? <ArrowUpIcon /> : direction === "desc" ? <ArrowDownIcon /> : <ChevronsUpDownIcon className="opacity-50" />}
                          </Button>
                        ) : <span className="text-muted-foreground"><FlexRender header={header} /></span>}
                      </TableHead>
                    )
                  })}
                  {actions && <TableHead className="w-11"><span className="sr-only">Actions</span></TableHead>}
                </TableRow>
              ))}
            </TableHeader>
            <TableBody>
              {rows.map((row) => (
                <TableRow key={row.id} data-state={row.getIsSelected() ? "selected" : undefined} className={cn(onOpen && "cursor-pointer")}
                  onClick={(e) => {
                    // Anything interactive in the row handles its own clicks, and selecting text isn't a click.
                    if (!onOpen || (e.target as HTMLElement).closest("a,button,input,[role=menuitem],[role=checkbox]") || !e.currentTarget.contains(e.target as Node) || getSelection()?.toString()) return
                    onOpen(row.original)
                  }}>
                  {bulk && <TableCell className="pl-3"><Checkbox checked={row.getIsSelected()} onCheckedChange={(v) => row.toggleSelected(Boolean(v))} aria-label={`Select ${label(row.original)}`} className="align-middle" /></TableCell>}
                  {row.getVisibleCells().map((cell) => {
                    const { align, className: cellClass } = cell.column.columnDef.meta ?? {}
                    return <TableCell key={cell.id} className={cn("h-12 first:pl-3 last:pr-3", align === "right" && "text-right tabular-nums", cellClass)}><FlexRender cell={cell} /></TableCell>
                  })}
                  {actions && <TableCell className="py-0 pr-2 text-right"><RowMenu label={`More for ${label(row.original)}`} actions={actions(row.original)} /></TableCell>}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}

      {isMobile && data.length > shown && <Button variant="outline" size="lg" onClick={() => setShown(shown + SIZES[0]!)}>Show {Math.min(SIZES[0]!, data.length - shown)} more</Button>}
      {isMobile && data.length > 0 && !bulk && <p className="-mt-1 text-center text-muted-foreground tabular-nums">{plural(data.length, noun)}</p>}

      {!isMobile && data.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 text-sm">
          <p className="text-muted-foreground tabular-nums">{plural(data.length, noun)}</p>
          {data.length > SIZES[0]! && (
            <div className="flex items-center gap-4">
              <label className="flex items-center gap-2"><span className="text-muted-foreground">Rows per page</span>
                <Select value={String(pagination.pageSize)} onValueChange={(v) => setPagination({ pageIndex: 0, pageSize: Number(v) })}>
                  <SelectTrigger size="sm" aria-label="Rows per page"><SelectValue /></SelectTrigger>
                  <SelectContent side="top"><SelectGroup>{SIZES.map((n) => <SelectItem key={n} value={String(n)}>{n}</SelectItem>)}</SelectGroup></SelectContent>
                </Select>
              </label>
              <span className="tabular-nums">Page {pageIndex + 1} of {pageCount}</span>
              <div className="flex items-center gap-1">
                <Button variant="outline" size="icon-sm" aria-label="First page" disabled={pageIndex === 0} onClick={() => table.setPageIndex(0)}><ChevronsLeftIcon /></Button>
                <Button variant="outline" size="icon-sm" aria-label="Previous page" disabled={pageIndex === 0} onClick={() => table.setPageIndex(pageIndex - 1)}><ChevronLeftIcon /></Button>
                <Button variant="outline" size="icon-sm" aria-label="Next page" disabled={pageIndex >= pageCount - 1} onClick={() => table.setPageIndex(pageIndex + 1)}><ChevronRightIcon /></Button>
                <Button variant="outline" size="icon-sm" aria-label="Last page" disabled={pageIndex >= pageCount - 1} onClick={() => table.setPageIndex(pageCount - 1)}><ChevronsRightIcon /></Button>
              </div>
            </div>
          )}
        </div>
      )}

      {bulk && selected.length > 0 && (
        <div role="region" aria-label="Selected" className="sticky bottom-3 z-20 mx-auto flex max-w-full flex-wrap items-center gap-2 rounded-xl bg-popover p-2 pl-4 text-sm max-md:pl-2 shadow-lg ring-1 ring-foreground/10 animate-in fade-in-0 slide-in-from-bottom-2">
          <span className="mr-1 font-medium tabular-nums max-md:hidden">{selected.length} selected</span>
          {!isMobile && allOnPage && selected.length < data.length && <Button variant="link" size="sm" className="px-1" onClick={() => setRowSelection(Object.fromEntries(data.map((r) => [r.id, true])))}>Select all {data.length.toLocaleString()}</Button>}
          {bulk(selected, clear)}
          <Button variant="ghost" size="icon-sm" className="max-md:hidden" aria-label="Clear selection" onClick={clear}><XIcon /></Button>
        </div>
      )}
    </div>
  )
}

/** `onOpen` for tables whose rows have a page of their own. */
export function useOpen<T extends { id: string }>(to: "/assets/$id" | "/people/$id" | "/requests/$id") {
  const navigate = useNavigate()
  return (row: T) => void navigate({ to, params: { id: row.id } })
}
