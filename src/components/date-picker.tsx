import { addDays } from "@shared/domain"
import { CalendarIcon, XIcon } from "lucide-react"
import { useState } from "react"
import { cn } from "cn"
import { useFieldLabel, useFieldProps } from "@/components/form"
import { Pop, PopContent, PopTrigger } from "@/components/pop"
import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import { formatDate } from "@/lib/format"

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
  const fieldLabel = useFieldLabel()
  const now = today ?? toIso(new Date())
  const year = Number(now.slice(0, 4))
  const pick = (iso: string) => { onChange(iso); setOpen(false) }
  return (
    <Pop open={open} onOpenChange={setOpen} modal>
      <div className="relative w-full">
        <PopTrigger asChild>
          <Button {...field} variant="outline" className="w-full justify-start border-input bg-transparent pl-2.5! font-normal">
            <CalendarIcon data-icon="inline-start" className="text-muted-foreground" />
            <span className={cn("truncate", !value && "text-muted-foreground")}>{value ? formatDate(value) : placeholder}</span>
          </Button>
        </PopTrigger>
        {clearable && value && <Button variant="ghost" size="icon-xs" aria-label="Clear date" onClick={() => onChange(null)} className="absolute top-1/2 right-1 -translate-y-1/2 text-muted-foreground active:not-aria-[haspopup]:-translate-y-1/2"><XIcon /></Button>}
      </div>
      <PopContent title={fieldLabel ?? placeholder} align="start" className="w-auto gap-0 p-0">
        {presets && (
          <div className="flex max-w-64 flex-wrap gap-1.5 border-b p-2.5 max-md:max-w-none max-md:border-0 max-md:px-4 max-md:pb-1">
            {Object.entries(presets).map(([label, days]) => <Button key={label} variant="outline" size="xs" className="pointer-coarse:h-9" onClick={() => pick(addDays(now, days))}>{label}</Button>)}
          </div>
        )}
        <Calendar mode="single" required={false} autoFocus selected={value ? toDate(value) : undefined} defaultMonth={toDate(value ?? min ?? now)} today={toDate(now)} className="[--cell-size:--spacing(8)] max-md:mx-auto max-md:w-full max-md:max-w-96 max-md:px-3 max-md:text-base max-md:[--cell-size:--spacing(10)] max-md:[&_.rdp-week]:mt-1 max-md:[&_[data-day]]:size-full!"
          onSelect={(d: Date | undefined) => d && pick(toIso(d))} disabled={[...(min ? [{ before: toDate(min) }] : []), ...(max ? [{ after: toDate(max) }] : [])]}
          captionLayout={longRange ? "dropdown" : "label"} startMonth={longRange ? new Date(year - 40, 0) : undefined} endMonth={longRange ? new Date(year + 15, 11) : undefined} weekStartsOn={1} />
      </PopContent>
    </Pop>
  )
}
