import { cn } from "cn"
import { type ReactNode, useEffect, useLayoutEffect, useSyncExternalStore } from "react"
import { setTitle } from "@/lib/brand"

export function useTitle(title: string | undefined) {
  useEffect(() => { setTitle(title) }, [title])
}

/** What the bar at the top says: where you are, and the page above it. */
type Place = { title: string; parent?: { to: string; label: string }; heads: boolean }
let place: Place = { title: "", heads: true }
const listeners = new Set<() => void>()
export const usePlace = () => useSyncExternalStore((l) => (listeners.add(l), () => listeners.delete(l)), () => place)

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
    <div className={cn("@container/page mx-auto flex w-full flex-1 flex-col gap-4 p-4 pb-8 lg:p-6 lg:pb-10", { wide: "max-w-[96rem]", medium: "max-w-6xl", narrow: "max-w-3xl" }[width], className)}>
      {heading}
      {(tabs || actions) && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          {tabs}
          {actions && <div className="flex flex-wrap items-center gap-2 sm:ml-auto">{actions}</div>}
        </div>
      )}
      {children}
    </div>
  )
}
