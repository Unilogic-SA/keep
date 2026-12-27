import { cn } from "cn"
import { ArrowDownIcon, ArrowUpIcon, CirclePlusIcon, PlusIcon, SearchIcon, SlidersHorizontalIcon, XIcon } from "lucide-react"
import { type ComponentProps, type ReactNode, useState } from "react"
import { DialogContent } from "@/components/dialogs"
import { type Option, Options, searchable } from "@/components/picker"
import { Pop, PopContent, PopTrigger } from "@/components/pop"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Dialog, DialogClose, DialogTrigger } from "@/components/ui/dialog"
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@/components/ui/input-group"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useIsMobile } from "@/hooks/use-mobile"
import { plural } from "@/lib/utils"

export const SearchBox = ({ value, onChange, placeholder, className }: { value: string; onChange: (v: string) => void; placeholder: string; className?: string }) => (
  <InputGroup className={cn("w-full sm:w-64", className)}>
    <InputGroupInput value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder} type="search" enterKeyHint="search" autoCapitalize="none" autoCorrect="off" onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur() }} className="[&::-webkit-search-cancel-button]:hidden" />
    <InputGroupAddon><SearchIcon /></InputGroupAddon>
    {value && <InputGroupAddon align="inline-end"><InputGroupButton size="icon-xs" aria-label="Clear search" onClick={() => onChange("")}><XIcon /></InputGroupButton></InputGroupAddon>}
  </InputGroup>
)

export type Filter = { label: string; values: string[]; onChange: (v: string[]) => void; options: Option[] }
const flip = (values: string[], v: string) => (values.includes(v) ? values.filter((x) => x !== v) : [...values, v])
const worthShowing = (f: Filter) => f.options.length > 1 || f.values.length > 0

/** shadcn's faceted filter: a dashed button that fills up with what's chosen. */
export function Facet({ label, values, onChange, options, trigger, align = "start" }: Filter & { trigger?: ReactNode; align?: "start" | "end" }) {
  const [open, setOpen] = useState(false)
  const isMobile = useIsMobile()
  const chosen = options.filter((o) => values.includes(o.value))
  if (!trigger && !worthShowing({ label, values, onChange, options })) return null
  return (
    <Pop open={open} onOpenChange={setOpen}>
      <PopTrigger asChild>
        {trigger ?? <Button variant="outline" className="border-dashed">
          <CirclePlusIcon data-icon="inline-start" />{label}
          {chosen.length > 0 && (
            <>
              <Separator orientation="vertical" className="mx-0.5 my-1.5" />
              {chosen.length > 2 ? <Badge variant="secondary">{chosen.length} selected</Badge> : chosen.map((o) => <Badge key={o.value} variant="secondary" className="max-w-32"><span className="truncate">{o.label}</span></Badge>)}
            </>
          )}
        </Button>}
      </PopTrigger>
      <PopContent title={label} tall={searchable(options)} align={align} className="w-60 gap-0 p-0"
        footer={<>{chosen.length > 0 && <Button variant="outline" onClick={() => onChange([])}>Clear</Button>}<Button onClick={() => setOpen(false)}>Done</Button></>}>
        <Options options={options} isSelected={(v) => values.includes(v)} onPick={(v) => onChange(flip(values, v))} />
        {!isMobile && chosen.length > 0 && <div className="border-t p-1"><Button variant="ghost" size="sm" className="w-full" onClick={() => onChange([])}>Clear</Button></div>}
      </PopContent>
    </Pop>
  )
}

const Chip = ({ on, ...props }: ComponentProps<typeof Button> & { on: boolean }) => <Button size="sm" variant={on ? "default" : "outline"} aria-pressed={on} className="max-w-full rounded-full font-normal" {...props} />
/** More than this and chips are harder to read than a list with a search on top. */
const FEW = 12

/** A phone has no room for a row of filters, so they share one sheet with the order of the list. */
export function FilterSheet({ filters, sorts = [], result, onClear }: { filters: Filter[]; sorts?: { label: string; direction?: "asc" | "desc"; onPick: () => void }[]; result: string; onClear?: () => void }) {
  const shown = filters.filter(worthShowing)
  const count = shown.reduce((n, f) => n + f.values.length, 0)
  const title = sorts.length ? "Sort and filter" : "Filter"
  const clear = onClear ?? (() => shown.forEach((f) => f.onChange([])))
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline" size="icon" className="relative" aria-label={count ? `${title}, ${plural(count, "filter")} on` : title}>
          <SlidersHorizontalIcon />
          {count > 0 && <span aria-hidden className="absolute -top-1.5 -right-1.5 grid h-4.5 min-w-4.5 place-content-center rounded-full bg-primary px-1 text-[11px] text-primary-foreground tabular-nums">{count}</span>}
        </Button>
      </DialogTrigger>
      <DialogContent title={title} footer={<>{count > 0 && <Button variant="outline" onClick={clear}>Clear</Button>}<DialogClose asChild><Button>Show {result}</Button></DialogClose></>}>
        <div className="flex flex-col gap-6">
          {sorts.length > 0 && <Group label="Sort by">{sorts.map((s) => <Chip key={s.label} on={Boolean(s.direction)} onClick={s.onPick}>{s.label}{s.direction && (s.direction === "desc" ? <ArrowDownIcon aria-label="descending" /> : <ArrowUpIcon aria-label="ascending" />)}</Chip>)}</Group>}
          {shown.map((f) => (
            <Group key={f.label} label={f.label}>
              {(f.options.length > FEW ? f.options.filter((o) => f.values.includes(o.value)) : f.options).map((o) => <Chip key={o.value} on={f.values.includes(o.value)} onClick={() => f.onChange(flip(f.values, o.value))}><span className="truncate">{o.label}</span></Chip>)}
              {f.options.length > FEW && <Facet {...f} trigger={<Button size="sm" variant="outline" className="rounded-full border-dashed font-normal"><PlusIcon data-icon="inline-start" />Choose from {f.options.length}</Button>} />}
            </Group>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  )
}
const Group = ({ label, children }: { label: string; children: ReactNode }) => <div role="group" aria-label={label}><p className="mb-2.5 font-medium">{label}</p><div className="flex flex-wrap gap-2">{children}</div></div>

/** What a list on a phone is narrowed to, each one tap away from going. */
export function Chosen({ filters }: { filters: Filter[] }) {
  const on = filters.flatMap((f) => f.options.filter((o) => f.values.includes(o.value)).map((o) => ({ ...o, drop: () => f.onChange(flip(f.values, o.value)) })))
  if (!on.length) return null
  return <ul aria-label="Filters" className="no-scrollbar fade-x -mx-4 -my-1 flex gap-2 overflow-x-auto px-4">{on.map((o) => <li key={o.value} className="shrink-0"><Button variant="secondary" size="sm" className="max-w-60 rounded-full font-normal" aria-label={`Remove ${o.label}`} onClick={o.drop}><span className="truncate">{o.label}</span><XIcon data-icon="inline-end" /></Button></li>)}</ul>
}

/** Ways to slice a list. Tabs where they fit, one menu where they don't. */
export function Views<T extends string>({ value, onChange, options, label = "View" }: { value: T; onChange: (v: T) => void; options: { value: T; label: string; count?: number }[]; label?: string }) {
  const isMobile = useIsMobile()
  if (isMobile && options.length > 2) {
    return (
      <Select value={value} onValueChange={(v) => onChange(v as T)}>
        <SelectTrigger aria-label={label} className="min-w-0 font-medium"><SelectValue /></SelectTrigger>
        <SelectContent position="popper"><SelectGroup>{options.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}{o.count ? ` (${o.count.toLocaleString()})` : ""}</SelectItem>)}</SelectGroup></SelectContent>
      </Select>
    )
  }
  return (
    <Tabs value={value} onValueChange={(v) => onChange(v as T)}>
      <TabsList aria-label={label} className="pointer-coarse:h-10!">
        {options.map((o) => <TabsTrigger aria-controls={undefined} key={o.value} value={o.value} className="px-2.5">{o.label}<Count n={o.count} /></TabsTrigger>)}
      </TabsList>
    </Tabs>
  )
}
export const Count = ({ n }: { n: number | undefined }): ReactNode => (n ? <Badge variant="secondary" className="h-4.5 min-w-4.5 bg-foreground/8 px-1.5 text-[11px] tabular-nums">{n.toLocaleString()}</Badge> : null)
