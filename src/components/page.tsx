import { cn } from "cn"
import { type ReactNode, useEffect, useLayoutEffect, useSyncExternalStore } from "react"
import { calm } from "@/components/delight"
import { Count } from "@/components/filters"
import { TabsList, TabsTrigger } from "@/components/ui/tabs"
import { setTitle } from "@/lib/brand"

export function useTitle(title: string | undefined) {
  useEffect(() => { setTitle(title) }, [title])
}

/** What the bar at the top says: where you are, and the page above it. */
type Place = { title: string; parent?: { to: string; label: string }; heads: boolean }
let place: Place = { title: "", heads: true }
const listeners = new Set<() => void>()
export const usePlace = () => useSyncExternalStore((l) => (listeners.add(l), () => listeners.delete(l)), () => place)

/** The tabs of a page about one thing. On a phone they scroll sideways, and the one that's open moves into view. */
export function TabStrip({ tabs }: { tabs: { value: string; label: string; count: number }[] }) {
  return (
    <div onClick={(e) => (e.target as HTMLElement).closest("[role=tab]")?.scrollIntoView({ inline: "center", block: "nearest", behavior: calm() ? "auto" : "smooth" })} className="no-scrollbar -mx-4 overflow-x-auto px-4 pb-1 max-md:fade-x">
      <TabsList variant="line" className="pointer-coarse:h-11!">{tabs.map((t) => <TabsTrigger key={t.value} value={t.value} className="px-2.5 first:pl-0">{t.label}<Count n={t.count} /></TabsTrigger>)}</TabsList>
    </div>
  )
}

/** `heading` is for pages about one thing. Everything else is headed by its title in the top bar. */
export function Page({ title, heading, parent, tabs, actions, children, className, width = "wide" }: {
  title: string; heading?: ReactNode; parent?: Place["parent"]; tabs?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; width?: "wide" | "medium" | "narrow"
}) {
  useTitle(title)
  const heads = !heading
  const { to, label } = parent ?? {}
  useLayoutEffect(() => {
    place = { title, heads, parent: to && label ? { to, label } : undefined }
    listeners.forEach((l) => l())
  }, [title, heads, to, label])
  return (
    <div className={cn("@container/page mx-auto flex w-full flex-1 flex-col gap-4 p-4 pb-8 max-md:gap-3.5 lg:p-6 lg:pb-10", { wide: "max-w-[96rem]", medium: "max-w-6xl", narrow: "max-w-3xl" }[width], className)}>
      {heading}
      {(tabs || actions) && (
        <div className="flex flex-wrap items-center justify-between gap-3 max-md:gap-2">
          {tabs}
          {actions && <div className="flex flex-wrap items-center gap-2 sm:ml-auto">{actions}</div>}
        </div>
      )}
      {children}
    </div>
  )
}
