import { useQueryErrorResetBoundary } from "@tanstack/react-query"
import { type ErrorComponentProps, Link, useRouter } from "@tanstack/react-router"
import { Lock, SearchX, TriangleAlert } from "lucide-react"
import { useEffect, useState } from "react"
import { ApiError, messageOf } from "@/lib/api"
import { Mark } from "./brand"
import { Button } from "./ui/button"
import { Empty, Skeleton } from "./ui/display"

export const RoutePending = () => (
  <div className="mx-auto w-full max-w-6xl px-4 pt-6 sm:px-6" role="status" aria-label="Loading">
    <Skeleton className="mb-6 h-7 w-40" /><Skeleton className="mb-3 h-28" /><Skeleton className="h-72" />
  </div>
)

export const Splash = () => <div className="grid h-dvh place-content-center" role="status" aria-label="Loading"><Mark className="size-9 animate-pulse" /></div>

/** The code for a page didn't arrive, which happens around a release. See `__repair` in index.html. */
const isMissingCode = (error: unknown) => error instanceof Error && /dynamically imported module|importing a module script|preload CSS/i.test(error.message)

function Repair() {
  const [stuck, setStuck] = useState(false)
  useEffect(() => { if (!window.__repair()) setStuck(true) }, [])
  if (!stuck) return <p role="status" className="grid min-h-[60vh] place-content-center text-sm text-muted-foreground">Getting the latest version of Keep…</p>
  return (
    <Empty className="min-h-[60vh] justify-center" icon={<TriangleAlert />} title="This page didn't load" action={<Button onClick={() => location.reload()}>Reload</Button>}>
      Check your connection, then reload.
    </Empty>
  )
}

export function RouteError({ error }: ErrorComponentProps) {
  const router = useRouter()
  const boundary = useQueryErrorResetBoundary()
  useEffect(() => { boundary.reset() }, [boundary])
  if (isMissingCode(error)) return <Repair />
  if (error instanceof ApiError && error.status === 404) return <NotFound message={error.message} />
  if (error instanceof ApiError && error.status === 403) {
    return <Empty className="min-h-[60vh] justify-center" icon={<Lock />} title="This page isn't open to you" action={<Button asChild><Link to="/">Go home</Link></Button>}>If you need it, ask a workspace admin to change your role.</Empty>
  }
  return (
    <Empty className="min-h-[60vh] justify-center" icon={<TriangleAlert />} title="This page didn't load" action={<Button onClick={() => router.invalidate()}>Try again</Button>}>
      {messageOf(error)}
    </Empty>
  )
}

export function NotFound({ message }: { message?: string }) {
  return (
    <Empty className="min-h-[60vh] justify-center" icon={<SearchX />} title="Nothing here" action={<Button asChild><Link to="/">Go home</Link></Button>}>
      {message ?? "This page doesn't exist, or it was deleted."}
    </Empty>
  )
}
