import type { ComponentProps, ReactNode } from "react"
import { cn, initials } from "@/lib/utils"

export type Tone = "good" | "info" | "warn" | "danger" | "neutral"
const TONES: Record<Tone, string> = {
  good: "bg-good-soft text-good-text", info: "bg-brand-soft text-brand-text", warn: "bg-warn-soft text-warn-text",
  danger: "bg-danger-soft text-danger-text", neutral: "bg-foreground/7 text-muted-foreground",
}

export const Badge = ({ tone = "neutral", icon, children, className }: { tone?: Tone; icon?: ReactNode; children: ReactNode; className?: string }) => (
  <span className={cn("inline-flex h-5.5 max-w-full shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2 text-xs font-medium [&_svg]:size-3 [&_svg]:shrink-0", TONES[tone], className)}>{icon}{children}</span>
)

/** Initials on a tint that always belongs to the same person. */
export function Avatar({ name, size = "md", className }: { name: string; size?: "xs" | "sm" | "md" | "lg"; className?: string }) {
  let hash = 0
  for (const ch of name) hash = (hash * 31 + ch.codePointAt(0)!) | 0
  const hue = Math.abs(hash) % 360
  return (
    <span aria-hidden style={{ "--h": hue } as React.CSSProperties}
      className={cn("inline-grid shrink-0 select-none place-content-center rounded-full bg-[oklch(0.91_0.055_var(--h))] font-medium text-[oklch(0.38_0.09_var(--h))] dark:bg-[oklch(0.36_0.06_var(--h))] dark:text-[oklch(0.88_0.07_var(--h))]",
        { xs: "size-5 text-[9px]", sm: "size-6 text-[10px]", md: "size-8 text-xs", lg: "size-14 text-lg" }[size], className)}>{initials(name)}</span>
  )
}

export const Skeleton = ({ className }: { className?: string }) => <div aria-hidden className={cn("animate-pulse rounded-md bg-foreground/7", className)} />
export const Kbd = ({ children }: { children: ReactNode }) => <kbd className="inline-grid h-5 min-w-5 place-content-center rounded-[5px] border bg-muted px-1 font-sans text-[11px] text-muted-foreground">{children}</kbd>

export const Panel = ({ className, ...props }: ComponentProps<"section">) => <section className={cn("rounded-xl border bg-background", className)} {...props} />
export const PanelHeader = ({ title, action, count }: { title: ReactNode; action?: ReactNode; count?: number }) => (
  <header className="flex min-h-12 items-center justify-between gap-3 px-4 py-2">
    <h2 className="text-sm font-semibold">{title}{count !== undefined && <span className="ml-2 font-normal tabular-nums text-muted-foreground">{count}</span>}</h2>
    {action}
  </header>
)

export function Empty({ icon, title, children, action, className }: { icon?: ReactNode; title: string; children?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn("mx-auto flex max-w-sm flex-col items-center px-6 py-14 text-center", className)}>
      {icon && <div className="mb-4 text-muted-foreground [&_svg]:size-7 [&_svg]:stroke-[1.5]">{icon}</div>}
      <h2 className="text-[15px] font-semibold">{title}</h2>
      {children && <p className="mt-1 text-sm text-muted-foreground">{children}</p>}
      {action && <div className="mt-5 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  )
}

/** Name and value pairs. Empty values are left out rather than shown as dashes. */
export function Facts({ items, className }: { items: [label: string, value: ReactNode][]; className?: string }) {
  return (
    <dl className={cn("grid grid-cols-[minmax(7rem,auto)_1fr] gap-x-4 gap-y-2.5 text-sm", className)}>
      {items.filter(([, v]) => v !== null && v !== undefined && v !== false && v !== "").map(([label, value]) => (
        <div key={label} className="contents"><dt className="text-muted-foreground">{label}</dt><dd className="min-w-0 break-words">{value}</dd></div>
      ))}
    </dl>
  )
}
