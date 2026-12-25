import type { EquipmentRow } from "@shared/types"
import { Search, X } from "lucide-react"
import { useMemo, useState } from "react"
import { AssetTag } from "@/components/brand"
import { Thumb } from "@/components/item-thumb"
import { Checkbox } from "@/components/ui/controls"
import { Input } from "@/components/ui/field"
import { EquipmentStatusBadge } from "@/lib/meta"
import { useCatalog, useEquipment } from "@/lib/queries"
import { cn } from "@/lib/utils"

export const matches = (e: EquipmentRow, words: string[], extra = "") => {
  const text = `${e.name} ${e.assetTag} ${e.brand ?? ""} ${e.model ?? ""} ${e.serial ?? ""} ${extra}`.toLowerCase()
  return words.every((w) => text.includes(w))
}
export const toWords = (q: string) => q.toLowerCase().split(/\s+/).filter(Boolean)

/** Choose equipment: search on top, what's chosen as chips, kits as one tap. */
export function ItemPicker({ value, onChange, only, blocked, single, error }: {
  value: string[]; onChange: (ids: string[]) => void; only?: (e: EquipmentRow) => boolean
  /** Items that can't be chosen, and why. */
  blocked?: Map<string, string>; single?: boolean; error?: string
}) {
  const { data = [], isPending } = useEquipment()
  const { category, kits } = useCatalog()
  const [query, setQuery] = useState("")
  const pool = useMemo(() => (only ? data.filter((e) => only(e) || value.includes(e.id)) : data), [data, only, value])
  const found = useMemo(() => { const words = toWords(query); return pool.filter((e) => matches(e, words, category.get(e.categoryId ?? "")?.name)) }, [pool, query, category])
  const chosen = value.map((id) => data.find((e) => e.id === id)).filter((e): e is EquipmentRow => Boolean(e))
  const toggle = (id: string) => onChange(value.includes(id) ? value.filter((x) => x !== id) : single ? [id] : [...value, id])
  const kitItems = (kitId: string) => pool.filter((e) => e.kitId === kitId && !blocked?.has(e.id))
  const usable = single ? [] : kits.filter((k) => kitItems(k.id).length)

  return (
    <div className="grid gap-2">
      {!single && chosen.length > 0 && (
        <ul className="flex flex-wrap gap-1.5">
          {chosen.map((e) => (
            <li key={e.id} className={cn("flex h-7 items-center gap-1 rounded-full bg-brand-soft pl-3 pr-1 text-[13px] font-medium text-brand-text", blocked?.has(e.id) && "bg-danger-soft text-danger-text")} title={blocked?.get(e.id)}>
              {e.name}<button type="button" aria-label={`Remove ${e.name}`} onClick={() => toggle(e.id)} className="grid size-5 place-content-center rounded-full hover:bg-foreground/10"><X className="size-3" /></button>
            </li>
          ))}
        </ul>
      )}
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-2.5 size-4 text-muted-foreground" />
        <Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find equipment" aria-label="Find equipment" className="pl-9" aria-invalid={error ? true : undefined}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); const first = found.find((x) => !blocked?.has(x.id) && !value.includes(x.id)); if (first && query) { toggle(first.id); setQuery("") } } }} />
      </div>
      {usable.length > 0 && !query && (
        <div className="flex flex-wrap gap-1.5">
          {usable.map((k) => <button key={k.id} type="button" onClick={() => onChange([...new Set([...value, ...kitItems(k.id).map((e) => e.id)])])} className="rounded-full border px-2.5 py-1 text-xs font-medium hover:bg-muted">+ {k.name} ({kitItems(k.id).length})</button>)}
        </div>
      )}
      <ul className="max-h-60 overflow-y-auto overscroll-contain rounded-md border scrollbar-thin" aria-label="Equipment">
        {found.slice(0, 100).map((e) => {
          const reason = blocked?.get(e.id)
          const on = value.includes(e.id)
          return (
            <li key={e.id} className="border-b last:border-0">
              <label className={cn("flex items-center gap-3 px-3 py-2 hover:bg-muted", reason && !on && "cursor-not-allowed opacity-55", on && "bg-brand-soft/50")}>
                <Checkbox checked={on} disabled={Boolean(reason) && !on} onCheckedChange={() => toggle(e.id)} />
                <Thumb fileId={e.photoFileId} icon={category.get(e.categoryId ?? "")?.icon} className="size-8" />
                <span className="min-w-0 flex-1"><span className="block truncate text-[13px] font-medium">{e.name}</span>{reason && <span className="block truncate text-xs text-danger-text">{reason}</span>}</span>
                <AssetTag className="max-sm:hidden">{e.assetTag}</AssetTag>
                {!reason && (e.status !== "available" || e.condition === "broken") && <EquipmentStatusBadge status={e.status} condition={e.condition} />}
              </label>
            </li>
          )
        })}
        {!found.length && <li className="px-3 py-6 text-center text-[13px] text-muted-foreground">{isPending ? "Loading equipment…" : query ? "Nothing matches that search." : "There's nothing to choose from yet."}</li>}
        {found.length > 100 && <li className="px-3 py-2 text-center text-xs text-muted-foreground">Showing the first 100 of {found.length}. Search to narrow it down.</li>}
      </ul>
      {error && <p role="alert" className="text-[13px] text-danger-text">{error}</p>}
    </div>
  )
}
