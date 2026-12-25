import { Command } from "cmdk"
import { Check, ChevronsUpDown, Plus, X } from "lucide-react"
import { type ReactNode, useState } from "react"
import { cn } from "@/lib/utils"
import { controlClass, useFieldProps } from "./field"
import { Popover, PopoverContent, PopoverTrigger } from "./overlay"

export type Option = { value: string; label: string; icon?: ReactNode; hint?: string; keywords?: string; disabled?: boolean }

export const commandItem = "flex min-h-8 select-none items-center gap-2.5 rounded-[6px] px-2.5 py-1.5 text-[13px] outline-none data-[selected=true]:bg-foreground/6 data-[disabled=true]:opacity-45 pointer-coarse:min-h-10 [&_svg]:size-4 [&_svg]:shrink-0"

function Options({ options, isSelected, onPick, onCreate, search, empty }: {
  options: Option[]; isSelected: (v: string) => boolean; onPick: (v: string) => void; onCreate?: (name: string) => void; search: boolean; empty: string
}) {
  const [query, setQuery] = useState("")
  const name = query.trim()
  const exists = options.some((o) => o.label.toLowerCase() === name.toLowerCase())
  return (
    <Command loop className="outline-none" filter={(value, q, keywords) => ([value, ...(keywords ?? [])].join(" ").toLowerCase().includes(q.toLowerCase()) ? 1 : 0)}>
      <Command.Input value={query} onValueChange={setQuery} autoFocus placeholder={onCreate ? "Search or add new" : "Search"}
        className={cn("h-10 w-full border-b bg-transparent px-3.5 text-[13px] outline-none placeholder:text-muted-foreground/75", !search && "sr-only")} />
      <Command.List className="max-h-72 overflow-y-auto overscroll-contain p-1 scrollbar-thin">
        {!onCreate && <Command.Empty className="px-3 py-6 text-center text-[13px] text-muted-foreground">{empty}</Command.Empty>}
        {options.map((o) => (
          <Command.Item key={o.value} value={`${o.label} ${o.value}`} keywords={[o.keywords ?? "", o.hint ?? ""]} disabled={o.disabled} onSelect={() => onPick(o.value)} className={commandItem}>
            {o.icon && <span className="text-muted-foreground">{o.icon}</span>}
            <span className="min-w-0 flex-1 truncate">{o.label}</span>
            {o.hint && <span className="shrink-0 text-xs text-muted-foreground">{o.hint}</span>}
            <Check className={cn("text-brand-text", !isSelected(o.value) && "invisible")} />
          </Command.Item>
        ))}
        {onCreate && name && !exists && (
          <Command.Item value={`create ${name}`} forceMount onSelect={() => onCreate(name)} className={commandItem}><Plus className="text-muted-foreground" />Add “{name}”</Command.Item>
        )}
        {onCreate && !name && !options.length && <p className="px-3 py-4 text-center text-[13px] text-muted-foreground">Type a name to add the first one.</p>}
      </Command.List>
    </Command>
  )
}

/** Every "choose one" in the app. Search appears once a list is long enough to need it. */
export function Picker({ value, onChange, options, placeholder = "Choose", clearable, onCreate, className, empty = "Nothing matches.", disabled, label }: {
  value: string | null | undefined; onChange: (v: string | null) => void; options: Option[]; placeholder?: string; clearable?: boolean
  onCreate?: (name: string) => Promise<string | null>; className?: string; empty?: string; disabled?: boolean; label?: string
}) {
  const [open, setOpen] = useState(false)
  const field = useFieldProps()
  const current = options.find((o) => o.value === value)
  const pick = (v: string | null) => { onChange(v); setOpen(false) }
  return (
    <Popover open={open} onOpenChange={setOpen} modal>
      <div className="relative min-w-0">
        <PopoverTrigger {...field} type="button" disabled={disabled} aria-label={label} className={cn(controlClass, "flex h-9 items-center gap-2 pl-3 pr-8 text-left [&_svg]:size-4 [&_svg]:shrink-0", className)}>
          {current?.icon && <span className="text-muted-foreground">{current.icon}</span>}
          <span className={cn("min-w-0 flex-1 truncate", !current && "text-muted-foreground/75")}>{current?.label ?? placeholder}</span>
        </PopoverTrigger>
        {clearable && current && !disabled
          ? <button type="button" aria-label="Clear" onClick={() => onChange(null)} className="absolute inset-y-0 right-0 grid w-8 place-content-center text-muted-foreground hover:text-foreground"><X className="size-3.5" /></button>
          : <ChevronsUpDown aria-hidden className="pointer-events-none absolute right-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />}
      </div>
      <PopoverContent className="w-(--radix-popover-trigger-width) min-w-56">
        <Options options={options} isSelected={(v) => v === value} search={options.length > 7 || Boolean(onCreate)} empty={empty}
          onPick={(v) => pick(v)} onCreate={onCreate && (async (name) => { const id = await onCreate(name); if (id) pick(id) })} />
      </PopoverContent>
    </Popover>
  )
}

/** Choose any number, for list filters. */
export function MultiPicker({ values, onChange, options, children, empty = "Nothing matches." }: {
  values: string[]; onChange: (v: string[]) => void; options: Option[]; children: ReactNode; empty?: string
}) {
  return (
    <Popover>
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent className="w-60">
        <Options options={options} isSelected={(v) => values.includes(v)} search={options.length > 7} empty={empty}
          onPick={(v) => onChange(values.includes(v) ? values.filter((x) => x !== v) : [...values, v])} />
      </PopoverContent>
    </Popover>
  )
}
