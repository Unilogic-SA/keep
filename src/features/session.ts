import { queryClient } from "@/lib/queries"

/** A full page load, so nothing from the previous person or workspace survives in memory. */
export function enter(next = "/") {
  queryClient.clear()
  location.assign(safeNext(next))
}
/** Only ever a path on this site. */
export const safeNext = (next: string | undefined) => (next && /^\/(?![/\\])/.test(next) ? next : "/")
