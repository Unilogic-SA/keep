import type { ReactNode } from "react"
import { MultiPicker, type Option } from "@/components/ui/picker"
import { cn } from "@/lib/utils"

/** A filter chip whose choice lives in the address bar as a comma-separated list. */
export function Filter({ icon, label, value, onChange, options }: { icon: ReactNode; label: string; value: string | undefined; onChange: (v: string | undefined) => void; options: Option[] }) {
  const values = value ? value.split(",") : []
  const first = options.find((o) => o.value === values[0])?.label
  return (
    <MultiPicker values={values} onChange={(v) => onChange(v.length ? v.join(",") : undefined)} options={options}>
      <button type="button" className={cn("inline-flex h-9 max-w-52 shrink-0 items-center gap-1.5 rounded-md border border-dashed border-input px-3 text-[13px] font-medium text-muted-foreground hover:border-muted-foreground hover:text-foreground [&_svg]:size-4 [&_svg]:shrink-0", values.length > 0 && "border-solid border-brand/40 bg-brand-soft text-brand-text hover:border-brand hover:text-brand-text")}>
        {icon}<span className="truncate">{values.length ? `${first ?? label}${values.length > 1 ? ` +${values.length - 1}` : ""}` : label}</span>
      </button>
    </MultiPicker>
  )
}
