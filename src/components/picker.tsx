import { cn } from "cn"
import { ChevronsUpDownIcon, PlusIcon, XIcon } from "lucide-react"
import { type ReactNode, useState } from "react"
import { useFieldProps } from "@/components/form"
import { Button } from "@/components/ui/button"
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"

export type Option = { value: string; label: string; icon?: ReactNode; hint?: string; keywords?: string; disabled?: boolean }

export function Options({ options, isSelected, onPick, onCreate, empty = "Nothing matches.", children }: {
  options: Option[]; isSelected: (v: string) => boolean; onPick: (v: string) => void; onCreate?: (name: string) => void; empty?: string; children?: ReactNode
}) {
  const [query, setQuery] = useState("")
  const name = query.trim()
  const exists = options.some((o) => o.label.toLowerCase() === name.toLowerCase())
  return (
    <Command loop filter={(value, q, keywords) => ([value, ...(keywords ?? [])].join(" ").toLowerCase().includes(q.toLowerCase()) ? 1 : 0)}>
      {/* Hidden rather than gone on a short list, so the arrow keys and typing still work. */}
      <div className={cn(options.length <= 7 && !onCreate && "sr-only")}>
        <CommandInput value={query} onValueChange={setQuery} autoFocus placeholder={onCreate ? "Search or add new" : "Search"} aria-label="Search" />
      </div>
      <CommandList className="scrollbar-thin">
        {!onCreate && <CommandEmpty>{empty}</CommandEmpty>}
        <CommandGroup>
          {options.map((o) => (
            <CommandItem key={o.value} value={`${o.label} ${o.value}`} keywords={[o.keywords ?? "", o.hint ?? ""]} disabled={o.disabled} onSelect={() => onPick(o.value)} data-checked={isSelected(o.value)}>
              {o.icon && <span className="text-muted-foreground">{o.icon}</span>}
              <span className="min-w-0 flex-1 truncate">{o.label}</span>
              {o.hint && <span className="ml-auto max-w-[45%] shrink-0 truncate text-xs text-muted-foreground">{o.hint}</span>}
            </CommandItem>
          ))}
          {onCreate && name && !exists && <CommandItem value={`create ${name}`} forceMount onSelect={() => onCreate(name)}><PlusIcon />Add “{name}”</CommandItem>}
          {onCreate && !name && !options.length && <p className="px-3 py-4 text-center text-sm text-muted-foreground">Type a name to add the first one.</p>}
        </CommandGroup>
        {children}
      </CommandList>
    </Command>
  )
}

/** Every "choose one" in the app. Search appears once a list is long enough to need it. */
export function Picker({ value, onChange, options, placeholder = "Choose", clearable, onCreate, className, empty, disabled, label }: {
  value: string | null | undefined; onChange: (v: string | null) => void; options: Option[]; placeholder?: string; clearable?: boolean
  onCreate?: (name: string) => Promise<string | null>; className?: string; empty?: string; disabled?: boolean; label?: string
}) {
  const [open, setOpen] = useState(false)
  const field = useFieldProps()
  const current = options.find((o) => o.value === value)
  const pick = (v: string | null) => { onChange(v); setOpen(false) }
  return (
    <Popover open={open} onOpenChange={setOpen} modal>
      <div className={cn("relative w-full min-w-0", className)}>
        <PopoverTrigger asChild>
          <Button {...field} variant="outline" role="combobox" aria-expanded={open} disabled={disabled} aria-label={label} className="w-full justify-start border-input bg-transparent pr-8 pl-2.5! font-normal">
            {current?.icon && <span className="text-muted-foreground">{current.icon}</span>}
            <span className={cn("min-w-0 truncate", !current && "text-muted-foreground")}>{current?.label ?? placeholder}</span>
          </Button>
        </PopoverTrigger>
        {clearable && current && !disabled
          ? <Button variant="ghost" size="icon-xs" aria-label="Clear" onClick={() => onChange(null)} className="absolute top-1/2 right-1 -translate-y-1/2 text-muted-foreground active:not-aria-[haspopup]:-translate-y-1/2"><XIcon /></Button>
          : <ChevronsUpDownIcon aria-hidden className="pointer-events-none absolute top-1/2 right-2 size-4 -translate-y-1/2 text-muted-foreground" />}
      </div>
      <PopoverContent align="start" className="w-(--radix-popover-trigger-width) min-w-56 p-0">
        <Options options={options} isSelected={(v) => v === value} empty={empty} onPick={pick} onCreate={onCreate && (async (name) => { const id = await onCreate(name); if (id) pick(id) })} />
      </PopoverContent>
    </Popover>
  )
}
