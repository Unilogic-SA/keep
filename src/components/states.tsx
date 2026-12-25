import { useQueryErrorResetBoundary } from "@tanstack/react-query"
import { type ErrorComponentProps, Link, useRouter } from "@tanstack/react-router"
import { LockIcon, SearchXIcon, TriangleAlertIcon } from "lucide-react"
import { useEffect, useState } from "react"
import { EmptyState } from "@/components/empty-state"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { ApiError, messageOf } from "@/lib/api"
import { Mark } from "./brand"

export const RoutePending = () => (
  <div className="flex w-full flex-col gap-4 p-4 lg:p-6" role="status" aria-label="Loading">
    <Skeleton className="h-8 w-64" /><Skeleton className="h-28 rounded-xl" /><Skeleton className="h-72 rounded-xl" />
  </div>
)

export const Splash = () => <div className="grid h-dvh place-content-center" role="status" aria-label="Loading"><Mark className="size-8 animate-pulse" /></div>

/** The code for a page didn't arrive, which happens around a release. See `__repair` in index.html. */
const isMissingCode = (error: unknown) => error instanceof Error && /dynamically imported module|importing a module script|preload CSS/i.test(error.message)

const home = <Button asChild><Link to="/">Go home</Link></Button>

function Repair() {
  const [stuck, setStuck] = useState(false)
  useEffect(() => { if (!window.__repair()) setStuck(true) }, [])
  if (!stuck) return <p role="status" className="grid min-h-[60vh] place-content-center text-sm text-muted-foreground">Getting the latest version of Keep…</p>
  return <EmptyState className="min-h-[60vh]" icon={<TriangleAlertIcon />} title="This page didn't load" action={<Button onClick={() => location.reload()}>Reload</Button>}>Check your connection, then reload.</EmptyState>
}

export function RouteError({ error }: ErrorComponentProps) {
  const router = useRouter()
  const boundary = useQueryErrorResetBoundary()
  useEffect(() => { boundary.reset() }, [boundary])
  if (isMissingCode(error)) return <Repair />
  if (error instanceof ApiError && error.status === 404) return <NotFound message={error.message} />
  if (error instanceof ApiError && error.status === 403) {
    return <EmptyState className="min-h-[60vh]" icon={<LockIcon />} title="This page isn't open to you" action={home}>If you need it, ask an admin to change your role.</EmptyState>
  }
  return <EmptyState className="min-h-[60vh]" icon={<TriangleAlertIcon />} title="This page didn't load" action={<Button onClick={() => router.invalidate()}>Try again</Button>}>{messageOf(error)}</EmptyState>
}

export const NotFound = ({ message }: { message?: string }) => (
  <EmptyState className="min-h-[60vh]" icon={<SearchXIcon />} title="Nothing here" action={home}>{message ?? "This page doesn't exist, or it was deleted."}</EmptyState>
)
