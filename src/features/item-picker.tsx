import type { EquipmentRow } from "@shared/types"
import { cn } from "cn"
import { PlusIcon, SearchIcon, XIcon } from "lucide-react"
import { useMemo, useState } from "react"
import { AssetTag } from "@/components/brand"
import { Thumb } from "@/components/thumb"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { FieldError } from "@/components/ui/field"
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group"
import { AssetStatusBadge } from "@/lib/meta"
import { useCatalog, useEquipment } from "@/lib/queries"

export const matches = (e: EquipmentRow, words: string[], extra = "") => {
  const text = `${e.name} ${e.assetTag} ${e.brand ?? ""} ${e.model ?? ""} ${e.serial ?? ""} ${extra}`.toLowerCase()
  return words.every((w) => text.includes(w))
}
export const toWords = (q: string) => q.toLowerCase().split(/\s+/).filter(Boolean)

/** Choose assets: search on top, what's chosen as chips, kits as one tap. */
export function ItemPicker({ value, onChange, only, blocked, hint, single, error }: {
  value: string[]; onChange: (ids: string[]) => void; only?: (e: EquipmentRow) => boolean
  /** Items that can't be chosen, and why. */
  blocked?: Map<string, string>
  /** Worth knowing before choosing it. */
  hint?: (e: EquipmentRow) => string | undefined; single?: boolean; error?: string
}) {
  const { data = [], isPending } = useEquipment()
  const { category, kits } = useCatalog()
  const [query, setQuery] = useState("")
  const pool = useMemo(() => (only ? data.filter((e) => only(e) || value.includes(e.id)) : data), [data, only, value])
  const found = useMemo(() => { const words = toWords(query); const list = pool.filter((e) => matches(e, words, category.get(e.categoryId ?? "")?.name)); return [...list.filter((e) => !e.holderId), ...list.filter((e) => e.holderId)] }, [pool, query, category])
  const chosen = value.map((id) => data.find((e) => e.id === id)).filter((e): e is EquipmentRow => Boolean(e))
  const toggle = (id: string) => onChange(value.includes(id) ? value.filter((x) => x !== id) : single ? [id] : [...value, id])
  const kitItems = (kitId: string) => pool.filter((e) => e.kitId === kitId && !blocked?.has(e.id))
  const usable = single ? [] : kits.filter((k) => kitItems(k.id).length)

  return (
    <div className="flex min-w-0 flex-col gap-2">
      {!single && chosen.length > 0 && (
        <ul className="flex flex-wrap gap-1.5">
          {chosen.map((e) => (
            <li key={e.id} title={blocked?.get(e.id)}>
              <Badge variant={blocked?.has(e.id) ? "destructive" : "secondary"} className="h-6 pr-0.5">
                {e.name}<button type="button" aria-label={`Remove ${e.name}`} onClick={() => toggle(e.id)} className="grid size-5 place-content-center rounded-full hover:bg-foreground/10"><XIcon className="size-3" /></button>
              </Badge>
            </li>
          ))}
        </ul>
      )}
      <InputGroup>
        <InputGroupInput type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find an asset" aria-label="Find an asset" aria-invalid={error ? true : undefined}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); const first = found.find((x) => !blocked?.has(x.id) && !value.includes(x.id)); if (first && query) { toggle(first.id); setQuery("") } } }} />
        <InputGroupAddon><SearchIcon /></InputGroupAddon>
      </InputGroup>
      {usable.length > 0 && !query && (
        <div className="flex flex-wrap gap-1.5">
          {usable.map((k) => <Button key={k.id} variant="outline" size="xs" onClick={() => onChange([...new Set([...value, ...kitItems(k.id).map((e) => e.id)])])}><PlusIcon data-icon="inline-start" />{k.name} ({kitItems(k.id).length})</Button>)}
        </div>
      )}
      <ul className="max-h-64 scrollbar-thin divide-y overflow-y-auto overscroll-contain rounded-lg border" aria-label="Assets">
        {found.slice(0, 100).map((e) => {
          const reason = blocked?.get(e.id)
          const note = hint?.(e)
          const on = value.includes(e.id)
          return (
            <li key={e.id}>
              <label className={cn("flex cursor-pointer items-center gap-3 px-3 py-2 hover:bg-muted/60", reason && !on && "cursor-not-allowed opacity-55", on && "bg-muted hover:bg-muted")}>
                <Checkbox checked={on} disabled={Boolean(reason) && !on} onCheckedChange={() => toggle(e.id)} />
                <Thumb fileId={e.photoFileId} icon={category.get(e.categoryId ?? "")?.icon} className="size-8" />
                <span className="min-w-0 flex-1"><span className="block truncate font-medium">{e.name}</span>{(reason ?? note) && <span className={cn("block truncate text-xs text-muted-foreground", reason && "text-destructive")}>{reason ?? note}</span>}</span>
                <AssetTag className="max-sm:hidden">{e.assetTag}</AssetTag>
                {!reason && !note && (e.status !== "available" || e.condition === "broken") && <AssetStatusBadge status={e.status} condition={e.condition} dueOn={e.dueOn} />}
              </label>
            </li>
          )
        })}
        {!found.length && <li className="px-3 py-6 text-center text-muted-foreground">{isPending ? "Loading…" : query ? "Nothing matches that search." : "There's nothing to choose from yet."}</li>}
        {found.length > 100 && <li className="px-3 py-2 text-center text-xs text-muted-foreground">Showing the first 100 of {found.length}. Search to narrow it down.</li>}
      </ul>
      {error && <FieldError>{error}</FieldError>}
    </div>
  )
}
