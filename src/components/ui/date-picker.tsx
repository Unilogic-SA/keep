import { addDays } from "@shared/domain"
import { CalendarDays, ChevronLeft, ChevronRight, X } from "lucide-react"
import { useState } from "react"
import { DayPicker } from "react-day-picker"
import { formatDate } from "@/lib/format"
import { cn } from "@/lib/utils"
import { controlClass, useFieldProps } from "./field"
import { Popover, PopoverContent, PopoverTrigger } from "./overlay"

// The calendar works in local midnights, the app in plain `YYYY-MM-DD`. These two are the only bridge.
const toDate = (iso: string) => new Date(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8)))
const toIso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`

export function DatePicker({ value, onChange, min, max, placeholder = "Choose a date", clearable = true, today, presets, longRange }: {
  value: string | null | undefined; onChange: (iso: string | null) => void; min?: string; max?: string; placeholder?: string; clearable?: boolean; today?: string
  /** Shortcuts such as `{ "In a week": 7 }`, counted in days from today. */
  presets?: Record<string, number>
  /** Adds month and year menus, for dates that may be years away. */
  longRange?: boolean
}) {
  const [open, setOpen] = useState(false)
  const field = useFieldProps()
  const now = today ?? toIso(new Date())
  const year = Number(now.slice(0, 4))
  const pick = (iso: string) => { onChange(iso); setOpen(false) }
  return (
    <Popover open={open} onOpenChange={setOpen} modal>
      <div className="relative">
        <PopoverTrigger {...field} type="button" className={cn(controlClass, "flex h-9 items-center gap-2 px-3 text-left")}>
          <CalendarDays className="size-4 shrink-0 text-muted-foreground" />
          <span className={cn("truncate", !value && "text-muted-foreground/75")}>{value ? formatDate(value) : placeholder}</span>
        </PopoverTrigger>
        {clearable && value && <button type="button" aria-label="Clear date" onClick={() => onChange(null)} className="absolute inset-y-0 right-0 grid w-8 place-content-center text-muted-foreground hover:text-foreground"><X className="size-3.5" /></button>}
      </div>
      <PopoverContent className="p-3">
        {presets && (
          <div className="mb-2 flex flex-wrap gap-1.5 border-b pb-3">
            {Object.entries(presets).map(([label, days]) => (
              <button key={label} type="button" onClick={() => pick(addDays(now, days))} className="rounded-full border px-2.5 py-1 text-xs font-medium hover:bg-muted">{label}</button>
            ))}
          </div>
        )}
        <DayPicker mode="single" required={false} autoFocus selected={value ? toDate(value) : undefined} defaultMonth={toDate(value ?? min ?? now)} today={toDate(now)}
          onSelect={(d) => d && pick(toIso(d))} disabled={[...(min ? [{ before: toDate(min) }] : []), ...(max ? [{ after: toDate(max) }] : [])]}
          captionLayout={longRange ? "dropdown" : "label"} startMonth={longRange ? new Date(year - 15, 0) : undefined} endMonth={longRange ? new Date(year + 15, 11) : undefined}
          weekStartsOn={1} showOutsideDays
          components={{ Chevron: ({ orientation }) => (orientation === "left" ? <ChevronLeft className="size-4" /> : orientation === "right" ? <ChevronRight className="size-4" /> : <></>) }}
          classNames={{
            root: "relative w-61", months: "", month: "grid gap-2", month_caption: "flex h-8 items-center px-1 text-sm font-medium",
            dropdowns: "flex gap-1", dropdown_root: "relative rounded-md hover:bg-muted", dropdown: "absolute inset-0 cursor-pointer opacity-0", caption_label: "px-1.5 py-1",
            nav: "absolute right-0 top-0 z-10 flex gap-0.5", button_previous: "grid size-8 place-content-center rounded-md hover:bg-muted disabled:opacity-40", button_next: "grid size-8 place-content-center rounded-md hover:bg-muted disabled:opacity-40",
            month_grid: "border-collapse", weekday: "size-8.5 text-center text-xs font-normal text-muted-foreground", day: "p-0 text-center",
            day_button: "size-8.5 rounded-md text-[13px] tabular-nums hover:bg-muted disabled:pointer-events-none",
            selected: "[&>button]:bg-brand [&>button]:font-medium [&>button]:text-white [&>button]:hover:bg-brand", today: "[&>button]:font-semibold [&:not([data-selected])>button]:text-brand-text",
            outside: "text-muted-foreground/60", disabled: "opacity-35",
          }} />
      </PopoverContent>
    </Popover>
  )
}
