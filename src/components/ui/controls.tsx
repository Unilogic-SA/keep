import { Check, Minus } from "lucide-react"
import { Checkbox as RadixCheckbox, Switch as RadixSwitch, ToggleGroup } from "radix-ui"
import { type ComponentProps, type ReactNode, useId } from "react"
import { cn } from "@/lib/utils"
import { useFieldProps } from "./field"

export function Checkbox({ className, ...props }: ComponentProps<typeof RadixCheckbox.Root>) {
  return (
    <RadixCheckbox.Root className={cn("group grid size-4 shrink-0 place-content-center rounded-[4px] border border-input bg-background transition-colors after:absolute after:-inset-2.5 hover:border-muted-foreground data-[state=checked]:border-brand data-[state=checked]:bg-brand data-[state=indeterminate]:border-brand data-[state=indeterminate]:bg-brand relative z-1 dark:bg-raised", className)} {...props}>
      <RadixCheckbox.Indicator className="text-white">
        <Check className="size-3 group-data-[state=indeterminate]:hidden" strokeWidth={3.5} />
        <Minus className="hidden size-3 group-data-[state=indeterminate]:block" strokeWidth={3.5} />
      </RadixCheckbox.Indicator>
    </RadixCheckbox.Root>
  )
}

export function CheckRow({ label, hint, checked, onChange, className }: { label: ReactNode; hint?: ReactNode; checked: boolean; onChange: (v: boolean) => void; className?: string }) {
  const id = useId()
  return (
    <div className={cn("flex items-start gap-2.5", className)}>
      <Checkbox id={id} checked={checked} onCheckedChange={(v) => onChange(v === true)} className="mt-0.5" />
      <label htmlFor={id} className="text-sm leading-5">{label}{hint && <span className="block text-[13px] text-muted-foreground">{hint}</span>}</label>
    </div>
  )
}

export const Switch = ({ className, ...props }: ComponentProps<typeof RadixSwitch.Root>) => (
  <RadixSwitch.Root {...useFieldProps()} className={cn("relative inline-flex h-5 w-9 shrink-0 items-center rounded-full bg-input p-0.5 transition-colors data-[state=checked]:bg-brand", className)} {...props}>
    <RadixSwitch.Thumb className="size-4 rounded-full bg-white shadow-sm transition-transform data-[state=checked]:translate-x-4" />
  </RadixSwitch.Root>
)

export function SwitchRow({ label, hint, checked, onChange, disabled }: { label: string; hint?: ReactNode; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  const id = useId()
  return (
    <div className="flex items-start justify-between gap-6 py-3.5">
      <div>
        <label htmlFor={id} className="text-sm font-medium">{label}</label>
        {hint && <p className="mt-0.5 max-w-prose text-[13px] text-muted-foreground">{hint}</p>}
      </div>
      <Switch id={id} checked={checked} onCheckedChange={onChange} disabled={disabled} />
    </div>
  )
}

/** One choice out of a few, all visible at once. */
export function Segmented<T extends string>({ value, onChange, options, label, className, fill }: {
  value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode; icon?: ReactNode; title?: string }[]; label: string; className?: string; fill?: boolean
}) {
  return (
    <ToggleGroup.Root type="single" value={value} onValueChange={(v) => v && onChange(v as T)} aria-label={label}
      className={cn("inline-flex max-w-full overflow-x-auto rounded-lg bg-foreground/6 p-0.5 scrollbar-none", fill && "flex w-full", className)}>
      {options.map((o) => (
        <ToggleGroup.Item key={o.value} value={o.value} aria-label={o.title} title={o.title}
          className={cn("inline-flex h-8 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-[7px] px-3 text-[13px] font-medium text-muted-foreground transition-colors hover:text-foreground data-[state=on]:bg-background data-[state=on]:text-foreground data-[state=on]:shadow-xs dark:data-[state=on]:bg-input/70 [&_svg]:size-4", fill && "flex-1")}>
          {o.icon}{o.label}
        </ToggleGroup.Item>
      ))}
    </ToggleGroup.Root>
  )
}
