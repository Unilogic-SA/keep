import { useQuery } from "@tanstack/react-query"
import { useEffect } from "react"
import { meQuery, queryClient } from "@/lib/queries"

let leaving = false
/** A full page load, so nothing from the previous person or workspace survives in memory. */
export function enter(next = "/") {
  leaving = true
  queryClient.clear()
  location.assign(safeNext(next))
}
/** Only ever a path on this site. */
export const safeNext = (next: string | undefined) => (next && /^\/(?![/\\])/.test(next) ? next : "/")

/** Someone already signed in has no use for the sign-in page. The form shows meanwhile, so nobody else waits for the check. */
export function useSkipIfSignedIn(next?: string) {
  const signedIn = Boolean(useQuery(meQuery).data)
  useEffect(() => { if (signedIn && !leaving) location.replace(safeNext(next)) }, [signedIn, next])
}
