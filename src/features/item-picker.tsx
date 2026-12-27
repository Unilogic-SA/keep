import type { EquipmentRow } from "@shared/types"
import { cn } from "cn"
import { ChevronsUpDownIcon, PlusIcon, SearchIcon, XIcon } from "lucide-react"
import { useEffect, useMemo, useState } from "react"
import { AssetTag } from "@/components/brand"
import { DialogContent } from "@/components/dialogs"
import { Count } from "@/components/filters"
import { Thumb } from "@/components/thumb"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Dialog, DialogClose, DialogTrigger } from "@/components/ui/dialog"
import { FieldError } from "@/components/ui/field"
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useIsMobile } from "@/hooks/use-mobile"
import { hasKeys } from "@/lib/keyboard"
import { AssetStatusBadge } from "@/lib/meta"
import { useCatalog, useEquipment } from "@/lib/queries"
import { plural } from "@/lib/utils"

export const matches = (e: EquipmentRow, words: string[], extra = "") => {
  const text = `${e.name} ${e.assetTag} ${e.brand ?? ""} ${e.model ?? ""} ${e.serial ?? ""} ${extra}`.toLowerCase()
  return words.every((w) => text.includes(w))
}
export const toWords = (q: string) => q.toLowerCase().split(/\s+/).filter(Boolean)

/** Choose assets: search on top, what's chosen as chips, kits as one tap. */
export function ItemPicker({ value, onChange, only, blocked, hint, single, split, error, startOpen = false }: {
  value: string[]; onChange: (ids: string[]) => void; only?: (e: EquipmentRow) => boolean
  /** Offer what's in stock apart from what someone already has. */
  split?: boolean
  /** Items that can't be chosen, and why. */
  blocked?: Map<string, string>
  /** Worth knowing before choosing it. */
  hint?: (e: EquipmentRow) => string | undefined; single?: boolean; error?: string
  /** On a phone, go straight to the list. */
  startOpen?: boolean
}) {
  const { data = [], isPending } = useEquipment()
  const { category, kits } = useCatalog()
  const isMobile = useIsMobile()
  const [open, setOpen] = useState(false)
  // Once the sheet it belongs to has come up, so one follows the other.
  useEffect(() => { if (!startOpen) return; const t = setTimeout(() => setOpen(true), 220); return () => clearTimeout(t) }, [startOpen])
  const [query, setQuery] = useState("")
  const [from, setFrom] = useState<"all" | "stock" | "people">("all")
  const pool = useMemo(() => (only ? data.filter((e) => only(e) || value.includes(e.id)) : data), [data, only, value])
  const stock = useMemo(() => pool.filter((e) => !e.holderId).length, [pool])
  const both = split && stock > 0 && stock < pool.length
  const found = useMemo(() => {
    const words = toWords(query)
    const list = pool.filter((e) => matches(e, words, category.get(e.categoryId ?? "")?.name))
    const free = list.filter((e) => !e.holderId), held = list.filter((e) => e.holderId)
    return both && from === "stock" ? free : both && from === "people" ? held : [...free, ...held]
  }, [pool, query, category, both, from])
  const chosen = value.map((id) => data.find((e) => e.id === id)).filter((e): e is EquipmentRow => Boolean(e))
  const toggle = (id: string) => { if (single) setOpen(false); onChange(value.includes(id) ? value.filter((x) => x !== id) : single ? [id] : [...value, id]) }
  const kitItems = (kitId: string) => pool.filter((e) => e.kitId === kitId && !blocked?.has(e.id))
  const usable = single ? [] : kits.filter((k) => kitItems(k.id).length)

  const find = (
    <>
      {both && (
        <Tabs value={from} onValueChange={(v) => setFrom(v as typeof from)} className="keys:hidden">
          <TabsList aria-label="Where from" className="w-full max-md:h-10!">
            {([["all", isMobile ? "All" : "Everything", pool.length], ["stock", "In stock", stock], ["people", isMobile ? "With people" : "With someone", pool.length - stock]] as const).map(([v, label, n]) => <TabsTrigger aria-controls={undefined} key={v} value={v} className="flex-1">{label}<Count n={n} /></TabsTrigger>)}
          </TabsList>
        </Tabs>
      )}
      <InputGroup>
        <InputGroupInput type="search" enterKeyHint="search" autoCapitalize="none" autoCorrect="off" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find an asset" aria-label="Find an asset" aria-invalid={error ? true : undefined}
          onKeyDown={(e) => {
            if (e.key !== "Enter") return
            e.preventDefault()
            if (!hasKeys) return e.currentTarget.blur()
            const first = found.find((x) => !blocked?.has(x.id) && !value.includes(x.id))
            if (first && query) { toggle(first.id); setQuery("") }
          }} />
        <InputGroupAddon><SearchIcon /></InputGroupAddon>
      </InputGroup>
      {usable.length > 0 && !query && (
        <div className="flex flex-wrap gap-1.5 max-md:no-scrollbar max-md:fade-x max-md:-mx-4 max-md:flex-nowrap max-md:overflow-x-auto max-md:px-4 keys:hidden">
          {usable.map((k) => <Button key={k.id} variant="outline" size="xs" onClick={() => onChange([...new Set([...value, ...kitItems(k.id).map((e) => e.id)])])}><PlusIcon data-icon="inline-start" />{k.name} ({kitItems(k.id).length})</Button>)}
        </div>
      )}
      <ul className="max-h-64 scrollbar-thin divide-y overflow-y-auto overscroll-contain rounded-lg border max-md:-mx-4 max-md:max-h-none max-md:min-h-0 max-md:flex-1 max-md:rounded-none max-md:border-x-0 max-md:border-b-0" aria-label="Assets">
        {found.slice(0, 100).map((e) => {
          const reason = blocked?.get(e.id)
          const note = hint?.(e)
          const on = value.includes(e.id)
          return (
            <li key={e.id}>
              <label className={cn("flex cursor-pointer items-center gap-3 px-3 py-2 hover:bg-muted/60 max-md:min-h-14 max-md:px-4", reason && !on && "cursor-not-allowed opacity-55", on && "bg-muted hover:bg-muted")}>
                <Checkbox checked={on} disabled={Boolean(reason) && !on} onCheckedChange={() => toggle(e.id)} />
                <Thumb fileId={e.photoFileId} icon={category.get(e.categoryId ?? "")?.icon} className="size-8" />
                <span className="min-w-0 flex-1"><span className="block truncate font-medium">{e.name}</span>{(reason ?? note) ? <span className={cn("block truncate text-xs text-muted-foreground", reason && "text-destructive")}>{reason ?? note}</span> : <span className="block truncate text-xs text-muted-foreground md:hidden">{e.assetTag}</span>}</span>
                <AssetTag className="max-md:hidden">{e.assetTag}</AssetTag>
                {!reason && !note && (e.status !== "available" || e.condition === "broken") && <AssetStatusBadge status={e.status} condition={e.condition} dueOn={e.dueOn} />}
              </label>
            </li>
          )
        })}
        {!found.length && <li className="px-3 py-6 text-center text-muted-foreground">{isPending ? "Loading…" : query ? "Nothing matches that search." : "There's nothing to choose from yet."}</li>}
        {found.length > 100 && <li className="px-3 py-2 text-center text-xs text-muted-foreground">Showing the first 100 of {found.length}. Search to narrow it down.</li>}
      </ul>
    </>
  )
  const only1 = single ? chosen[0] : undefined

  return (
    <div className="flex min-w-0 flex-col gap-2">
      {!single && chosen.length > 0 && (
        <ul className="flex flex-wrap gap-1.5">
          {chosen.map((e) => (
            <li key={e.id} title={blocked?.get(e.id)} className="max-w-full">
              <Badge variant={blocked?.has(e.id) ? "destructive" : "secondary"} className="h-6 max-w-full pr-0.5 pointer-coarse:h-9 pointer-coarse:pl-3">
                <span className="truncate">{e.name}</span><button type="button" aria-label={`Remove ${e.name}`} onClick={() => toggle(e.id)} className="grid size-5 shrink-0 place-content-center rounded-full hover:bg-foreground/10 pointer-coarse:size-8"><XIcon className="size-3 pointer-coarse:size-3.5" /></button>
              </Badge>
            </li>
          ))}
        </ul>
      )}
      {isMobile ? (
        // On a phone the list gets a sheet of its own, so the form behind it stays short.
        <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) setQuery("") }}>
          <DialogTrigger asChild>
            <Button variant="outline" size="lg" aria-invalid={error ? true : undefined} className="w-full justify-start px-3! font-normal">
              {only1 ? <><Thumb fileId={only1.photoFileId} icon={category.get(only1.categoryId ?? "")?.icon} className="size-7" /><span className="min-w-0 flex-1 truncate text-left">{only1.name}</span><ChevronsUpDownIcon className="text-muted-foreground" /></>
                : <><PlusIcon className="text-muted-foreground" />{single ? "Choose an asset" : chosen.length ? "Choose more" : "Choose assets"}</>}
            </Button>
          </DialogTrigger>
          <DialogContent flush title={single ? "Choose an asset" : "Choose assets"} className="h-[88dvh] keys:[&>[data-slot=dialog-footer]]:hidden" footer={!single && <DialogClose asChild><Button>{chosen.length ? `Done, ${plural(chosen.length, "asset")} chosen` : "Done"}</Button></DialogClose>}>
            <div className="flex min-h-0 flex-1 flex-col gap-2.5 px-4 pt-1">{find}</div>
          </DialogContent>
        </Dialog>
      ) : find}
      {error && <FieldError>{error}</FieldError>}
    </div>
  )
}
