import { cn } from "cn"
import { EyeIcon, EyeOffIcon } from "lucide-react"
import { type ComponentProps, createContext, type ReactNode, useContext, useId, useState } from "react"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Checkbox } from "@/components/ui/checkbox"
import * as ui from "@/components/ui/field"
import { Input as UiInput } from "@/components/ui/input"
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput, InputGroupText } from "@/components/ui/input-group"
import { Switch } from "@/components/ui/switch"
import { Textarea as UiTextarea } from "@/components/ui/textarea"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { hasKeys } from "@/lib/keyboard"

export { FieldGroup, FieldSeparator, FieldSet } from "@/components/ui/field"

/** Two columns, where on a phone everything takes both unless it's short enough to share the line. */
export const formGrid = "grid grid-cols-2 max-sm:*:col-span-2"
export const half = "max-sm:col-span-1!"

const FieldContext = createContext<{ id: string; label: ReactNode; describedBy?: string; invalid: boolean } | null>(null)

/** Wires a label, hint and error to whichever control is inside it. */
export function Field({ label, hint, error, optional, className, children, action }: {
  label: ReactNode; hint?: ReactNode; error?: string; optional?: boolean; className?: string; children: ReactNode; action?: ReactNode
}) {
  const id = useId()
  return (
    <ui.Field data-invalid={Boolean(error)} className={className}>
      <div className="flex items-center justify-between gap-2">
        <ui.FieldLabel htmlFor={id}>{label}{optional && <span className="-ml-1 font-normal text-muted-foreground">(optional)</span>}</ui.FieldLabel>
        {action}
      </div>
      <FieldContext value={{ id, label, describedBy: error || hint ? `${id}-note` : undefined, invalid: Boolean(error) }}>{children}</FieldContext>
      {error ? <ui.FieldError id={`${id}-note`}>{error}</ui.FieldError> : hint && <ui.FieldDescription id={`${id}-note`}>{hint}</ui.FieldDescription>}
    </ui.Field>
  )
}

export function useFieldProps() {
  const field = useContext(FieldContext)
  return field ? { id: field.id, "aria-describedby": field.describedBy, "aria-invalid": field.invalid || undefined } : {}
}

export const useFieldLabel = () => useContext(FieldContext)?.label

export const Input = (props: ComponentProps<"input">) => <UiInput {...useFieldProps()} {...props} />
export const Textarea = ({ rows = 3, className, ...props }: ComponentProps<"textarea">) => <UiTextarea {...useFieldProps()} rows={rows} className={cn("max-h-72", className)} {...props} />

export function PasswordInput(props: ComponentProps<"input">) {
  const [shown, setShown] = useState(false)
  return (
    <InputGroup>
      <InputGroupInput {...useFieldProps()} {...props} type={shown ? "text" : "password"} />
      <InputGroupAddon align="inline-end">
        <InputGroupButton size="icon-xs" onClick={() => setShown(!shown)} aria-pressed={shown} aria-label="Show password">{shown ? <EyeOffIcon /> : <EyeIcon />}</InputGroupButton>
      </InputGroupAddon>
    </InputGroup>
  )
}

/** Accepts "1 234,50", "1,234.50" and "R1234.5" alike. */
function parseAmount(raw: string): number | null {
  const s = raw.replace(/[^\d.,-]/g, "")
  if (!s) return null
  const separator = Math.max(s.lastIndexOf("."), s.lastIndexOf(","))
  const decimals = separator >= 0 && s.length - separator - 1 <= 2
  const whole = (decimals ? s.slice(0, separator) : s).replace(/[.,]/g, "")
  const n = Number(decimals ? `${whole || 0}.${s.slice(separator + 1) || 0}` : whole)
  return Number.isFinite(n) ? Math.round(n * 100) : null
}

export function MoneyInput({ value, onChange, currency, ...props }: Omit<ComponentProps<"input">, "value" | "onChange"> & { value: number | null | undefined; onChange: (cents: number | null) => void; currency?: string }) {
  const [draft, setDraft] = useState<string | null>(null)
  return (
    <InputGroup>
      {currency && <InputGroupAddon><InputGroupText>{currency}</InputGroupText></InputGroupAddon>}
      <InputGroupInput {...useFieldProps()} inputMode="decimal" placeholder="0" {...props} value={draft ?? (value == null ? "" : String(value / 100))}
        onChange={(e) => { setDraft(e.target.value); onChange(parseAmount(e.target.value)) }} onBlur={() => setDraft(null)} />
    </InputGroup>
  )
}

export function NumberInput({ value, onChange, suffix, className, ...props }: Omit<ComponentProps<"input">, "value" | "onChange"> & { value: number | null | undefined; onChange: (n: number | null) => void; suffix?: string }) {
  return (
    <InputGroup className={className}>
      <InputGroupInput {...useFieldProps()} inputMode="numeric" onFocus={hasKeys ? undefined : (e) => e.target.select()} {...props} value={value ?? ""} onChange={(e) => { const n = e.target.value.replace(/\D/g, ""); onChange(n ? Number(n) : null) }} />
      {suffix && <InputGroupAddon align="inline-end"><InputGroupText>{suffix}</InputGroupText></InputGroupAddon>}
    </InputGroup>
  )
}

export const FormError = ({ children }: { children: ReactNode }) => (children ? <Alert variant="destructive"><AlertDescription>{children}</AlertDescription></Alert> : null)

type RowProps = { label: ReactNode; hint?: ReactNode; checked: boolean; onChange: (v: boolean) => void; className?: string }
export function CheckRow({ label, hint, checked, onChange, className }: RowProps) {
  const id = useId()
  return (
    <ui.Field orientation="horizontal" className={className}>
      <Checkbox id={id} checked={checked} onCheckedChange={(v) => onChange(v === true)} />
      <ui.FieldContent><ui.FieldLabel htmlFor={id} className="font-normal">{label}</ui.FieldLabel>{hint && <ui.FieldDescription>{hint}</ui.FieldDescription>}</ui.FieldContent>
    </ui.Field>
  )
}

export function SwitchRow({ label, hint, checked, onChange, className, disabled }: RowProps & { disabled?: boolean }) {
  const id = useId()
  return (
    <ui.Field orientation="horizontal" data-disabled={disabled} className={className}>
      <ui.FieldContent><ui.FieldLabel htmlFor={id}>{label}</ui.FieldLabel>{hint && <ui.FieldDescription>{hint}</ui.FieldDescription>}</ui.FieldContent>
      <Switch id={id} checked={checked} onCheckedChange={onChange} disabled={disabled} />
    </ui.Field>
  )
}

/** One choice out of a few, all visible at once. */
export function Choice<T extends string>({ value, onChange, options, label, className, fill }: {
  value: T; onChange: (v: T) => void; options: { value: T; label?: ReactNode; icon?: ReactNode; title?: string }[]; label: string; className?: string; fill?: boolean
}) {
  return (
    <ToggleGroup type="single" spacing={0} value={value} onValueChange={(v) => v && onChange(v as T)} aria-label={label} className={cn("h-8 rounded-lg bg-muted p-[3px] pointer-coarse:h-11", fill && "w-full", className)}>
      {options.map((o) => <ToggleGroupItem key={o.value} value={o.value} aria-label={o.title} title={o.title} className={cn("h-full rounded-md! border border-transparent text-muted-foreground shadow-none hover:bg-transparent hover:text-foreground data-[state=on]:bg-background data-[state=on]:text-foreground data-[state=on]:shadow-sm dark:data-[state=on]:border-input dark:data-[state=on]:bg-input/30", fill && "flex-1")}>{o.icon}{o.label}</ToggleGroupItem>)}
    </ToggleGroup>
  )
}
