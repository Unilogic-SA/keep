import { type ComponentProps, createContext, type ReactNode, useContext, useId, useState } from "react"
import { cn } from "@/lib/utils"

const FieldContext = createContext<{ id: string; describedBy?: string; invalid: boolean } | null>(null)

/** Wires a label, hint and error to whichever control is inside it. */
export function Field({ label, hint, error, optional, className, children, action }: {
  label: ReactNode; hint?: ReactNode; error?: string; optional?: boolean; className?: string; children: ReactNode; action?: ReactNode
}) {
  const id = useId()
  const note = error ?? hint
  return (
    <div className={cn("grid content-start gap-1.5", className)}>
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={id} className="text-[13px] font-medium">
          {label}{optional && <span className="font-normal text-muted-foreground"> (optional)</span>}
        </label>
        {action}
      </div>
      <FieldContext value={{ id, describedBy: note ? `${id}-note` : undefined, invalid: Boolean(error) }}>{children}</FieldContext>
      {note && <p id={`${id}-note`} role={error ? "alert" : undefined} className={cn("text-[13px]", error ? "text-danger-text" : "text-muted-foreground")}>{note}</p>}
    </div>
  )
}

export function useFieldProps() {
  const field = useContext(FieldContext)
  return field ? { id: field.id, "aria-describedby": field.describedBy, "aria-invalid": field.invalid || undefined } : {}
}

export const controlClass =
  "w-full min-w-0 rounded-md border border-input bg-background text-sm shadow-xs transition-[border-color,box-shadow] placeholder:text-muted-foreground/75 hover:border-muted-foreground/50 focus-visible:border-ring focus-visible:outline-0 focus-visible:ring-3 focus-visible:ring-ring/20 disabled:cursor-not-allowed disabled:opacity-60 aria-invalid:border-danger aria-invalid:ring-3 aria-invalid:ring-danger/15 dark:bg-raised"

export const Input = ({ className, ...props }: ComponentProps<"input">) => <input {...useFieldProps()} className={cn(controlClass, "h-9 px-3", className)} {...props} />
export const Textarea = ({ className, rows = 3, ...props }: ComponentProps<"textarea">) =>
  <textarea {...useFieldProps()} rows={rows} className={cn(controlClass, "field-sizing-content max-h-72 min-h-16 px-3 py-2", className)} {...props} />

export function PasswordInput(props: ComponentProps<"input">) {
  const [shown, setShown] = useState(false)
  return (
    <div className="relative">
      <Input {...props} type={shown ? "text" : "password"} className="pr-15" />
      <button type="button" onClick={() => setShown(!shown)} aria-pressed={shown} aria-label="Show password" className="absolute inset-y-1 right-1 rounded-sm px-2.5 text-[13px] font-medium text-muted-foreground hover:text-foreground">
        {shown ? "Hide" : "Show"}
      </button>
    </div>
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
  const show = (cents: number | null | undefined) => (cents == null ? "" : String(cents / 100))
  const [draft, setDraft] = useState<string | null>(null)
  return (
    <div className="relative">
      {currency && <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-[13px] text-muted-foreground">{currency}</span>}
      <Input inputMode="decimal" placeholder="0" {...props} className={cn("tabular-nums", currency && "pl-12")} value={draft ?? show(value)}
        onChange={(e) => { setDraft(e.target.value); onChange(parseAmount(e.target.value)) }} onBlur={() => setDraft(null)} />
    </div>
  )
}

export function NumberInput({ value, onChange, suffix, ...props }: Omit<ComponentProps<"input">, "value" | "onChange"> & { value: number | null | undefined; onChange: (n: number | null) => void; suffix?: string }) {
  return (
    <div className="relative">
      <Input inputMode="numeric" {...props} className={cn("tabular-nums", suffix && "pr-16")} value={value ?? ""}
        onChange={(e) => { const n = e.target.value.replace(/\D/g, ""); onChange(n ? Number(n) : null) }} />
      {suffix && <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-[13px] text-muted-foreground">{suffix}</span>}
    </div>
  )
}

export const FormError = ({ children }: { children: ReactNode }) =>
  children ? <p role="alert" className="rounded-md bg-danger-soft px-3 py-2 text-[13px] text-danger-text">{children}</p> : null
