import { cn } from "@/lib/utils"

/** Saved cuts of a list, with how many are in each. Empty ones step aside unless they're `always` shown. */
export function ViewTabs({ views, value, onChange }: { views: { key: string; label: string; count: number; always?: boolean; danger?: boolean }[]; value: string; onChange: (key: string) => void }) {
  return (
    <div className="-mx-4 mb-3 flex shrink-0 gap-0.5 overflow-x-auto border-b px-4 scrollbar-none sm:-mx-6 sm:px-6" role="group" aria-label="Views">
      {views.filter((v) => v.always || v.count || v.key === value).map((v) => (
        <button key={v.key} type="button" aria-pressed={v.key === value} onClick={() => onChange(v.key)}
          className={cn("relative h-10 shrink-0 px-2.5 text-[13px] font-medium text-muted-foreground hover:text-foreground aria-pressed:text-foreground aria-pressed:after:absolute aria-pressed:after:inset-x-2 aria-pressed:after:bottom-0 aria-pressed:after:h-0.5 aria-pressed:after:rounded-full aria-pressed:after:bg-foreground -outline-offset-2", v.danger && "text-danger-text aria-pressed:text-danger-text")}>
          {v.label}<span className="ml-1.5 font-normal tabular-nums text-muted-foreground">{v.count}</span>
        </button>
      ))}
    </div>
  )
}
