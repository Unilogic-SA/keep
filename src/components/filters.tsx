import { cn } from "cn"
import { CirclePlusIcon, SearchIcon, XIcon } from "lucide-react"
import type { ReactNode } from "react"
import { type Option, Options } from "@/components/picker"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@/components/ui/input-group"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useIsMobile } from "@/hooks/use-mobile"

export const SearchBox = ({ value, onChange, placeholder, className }: { value: string; onChange: (v: string) => void; placeholder: string; className?: string }) => (
  <InputGroup className={cn("w-full sm:w-64", className)}>
    <InputGroupInput value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder} type="search" className="[&::-webkit-search-cancel-button]:hidden" />
    <InputGroupAddon><SearchIcon /></InputGroupAddon>
    {value && <InputGroupAddon align="inline-end"><InputGroupButton size="icon-xs" aria-label="Clear search" onClick={() => onChange("")}><XIcon /></InputGroupButton></InputGroupAddon>}
  </InputGroup>
)

/** shadcn's faceted filter: a dashed button that fills up with what's chosen. */
export function Facet({ label, values, onChange, options, trigger, align = "start" }: { label: string; values: string[]; onChange: (v: string[]) => void; options: Option[]; trigger?: ReactNode; align?: "start" | "end" }) {
  const chosen = options.filter((o) => values.includes(o.value))
  if (!trigger && options.length < 2 && !chosen.length) return null
  return (
    <Popover>
      <PopoverTrigger asChild>
        {trigger ?? <Button variant="outline" className="border-dashed">
          <CirclePlusIcon data-icon="inline-start" />{label}
          {chosen.length > 0 && (
            <>
              <Separator orientation="vertical" className="mx-0.5 my-1.5" />
              {chosen.length > 2 ? <Badge variant="secondary">{chosen.length} selected</Badge> : chosen.map((o) => <Badge key={o.value} variant="secondary" className="max-w-32"><span className="truncate">{o.label}</span></Badge>)}
            </>
          )}
        </Button>}
      </PopoverTrigger>
      <PopoverContent align={align} className="w-60 gap-0 p-0">
        <Options options={options} isSelected={(v) => values.includes(v)} onPick={(v) => onChange(values.includes(v) ? values.filter((x) => x !== v) : [...values, v])} />
        {chosen.length > 0 && <div className="border-t p-1"><Button variant="ghost" size="sm" className="w-full" onClick={() => onChange([])}>Clear</Button></div>}
      </PopoverContent>
    </Popover>
  )
}

/** Ways to slice a list. Tabs where they fit, one menu where they don't. */
export function Views<T extends string>({ value, onChange, options, label = "View" }: { value: T; onChange: (v: T) => void; options: { value: T; label: string; count?: number }[]; label?: string }) {
  const isMobile = useIsMobile()
  if (isMobile && options.length > 3) {
    return (
      <Select value={value} onValueChange={(v) => onChange(v as T)}>
        <SelectTrigger aria-label={label}><SelectValue /></SelectTrigger>
        <SelectContent><SelectGroup>{options.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}{o.count ? ` (${o.count})` : ""}</SelectItem>)}</SelectGroup></SelectContent>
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
