import { cn } from "cn"
import { useState } from "react"
import { formatMonth, money } from "@/lib/format"

/** Round axis numbers: 0, 5k, 10k rather than 0, 4 713, 9 426. */
function ticks(max: number): number[] {
  if (max <= 0) return [0]
  const rough = max / 3
  const unit = 10 ** Math.floor(Math.log10(rough))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * unit).find((s) => s >= rough)!
  return Array.from({ length: Math.ceil(max / step) + 1 }, (_, i) => i * step)
}

/** What's due to be paid each month. One series, so the card title names it and there's no legend. */
export function SpendChart({ months, currency }: { months: { month: string; cents: number }[]; currency: string }) {
  const [active, setActive] = useState<number | null>(null)
  const marks = ticks(Math.max(...months.map((m) => m.cents)) / 100).map((t) => t * 100)
  const top = marks.at(-1) || 1
  const shown = active === null ? null : months[active]
  return (
    <figure className="m-0">
      <div className="grid grid-cols-[auto_1fr] gap-x-2" onPointerLeave={() => setActive(null)}>
        <div className="relative h-44 min-w-10 text-right text-[11px] tabular-nums text-muted-foreground" aria-hidden>
          <span className="invisible">{money(top, currency, "compact")}</span>
          {marks.map((t) => <span key={t} className="absolute right-0 -translate-y-1/2" style={{ top: `${100 - (t / top) * 100}%` }}>{money(t, currency, "compact")}</span>)}
        </div>
        <div className="relative h-44">
          {marks.map((t) => <div key={t} aria-hidden className={cn("absolute inset-x-0 border-t", t === 0 && "border-input")} style={{ top: `${100 - (t / top) * 100}%` }} />)}
          <div className="absolute inset-0 flex items-end">
            {months.map((m, i) => (
              // The whole column is the target, not just the bar, so short months are easy to hit.
              <button key={m.month} type="button" aria-label={`${formatMonth(m.month, "long")}: ${money(m.cents, currency)}`} onPointerEnter={() => setActive(i)} onFocus={() => setActive(i)} onBlur={() => setActive(null)} onClick={() => setActive(i)}
                className="flex h-full flex-1 cursor-default items-end justify-center rounded-sm outline-ring/50">
                <span className={cn("w-3/5 max-w-6 rounded-t-[4px] bg-chart-1 transition-opacity", active !== null && active !== i && "opacity-45")} style={{ height: m.cents ? `max(2px, ${(m.cents / top) * 100}%)` : 0 }} />
              </button>
            ))}
          </div>
          {shown && active !== null && (
            <div role="status" className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-md bg-popover px-2.5 py-1.5 text-xs shadow-md ring-1 ring-foreground/10"
              style={{ left: `clamp(3.5rem, ${((active + 0.5) / months.length) * 100}%, calc(100% - 3.5rem))`, top: `max(2.75rem, calc(${100 - (shown.cents / top) * 100}% - 6px))` }}>
              <span className="block font-medium tabular-nums">{money(shown.cents, currency)}</span><span className="text-muted-foreground">{formatMonth(shown.month, "long")}</span>
            </div>
          )}
        </div>
        <span />
        <div className="mt-1.5 flex text-[11px] text-muted-foreground" aria-hidden>{months.map((m, i) => <span key={m.month} className={cn("flex-1 text-center", i % 2 && "max-sm:invisible")}>{formatMonth(m.month)}</span>)}</div>
      </div>
      <table className="sr-only"><caption>Payments due by month</caption><tbody>{months.map((m) => <tr key={m.month}><th scope="row">{formatMonth(m.month, "long")}</th><td>{money(m.cents, currency)}</td></tr>)}</tbody></table>
    </figure>
  )
}

/** Ranked horizontal bars with the value written next to each, so it needs no axis. */
export function BarList({ rows, limit = 6, format }: { rows: { name: string; value: number; note?: string }[]; limit?: number; format: (n: number) => string }) {
  const sum = (list: typeof rows) => list.reduce((n, r) => n + r.value, 0)
  const shown = rows.length > limit ? [...rows.slice(0, limit - 1), { name: `${rows.length - limit + 1} others`, value: sum(rows.slice(limit - 1)) }] : rows
  const max = Math.max(...shown.map((r) => r.value), 1)
  return (
    <ul className="grid gap-3">
      {shown.map((r) => (
        <li key={r.name} className="text-sm">
          <div className="mb-1 flex justify-between gap-3"><span className="truncate">{r.name}{"note" in r && r.note && <span className="text-muted-foreground"> {r.note}</span>}</span><span className="shrink-0 tabular-nums">{format(r.value)}</span></div>
          <div className="h-1.5 rounded-r-[4px] bg-chart" style={{ width: `max(2px, ${(r.value / max) * 100}%)` }} />
        </li>
      ))}
    </ul>
  )
}
