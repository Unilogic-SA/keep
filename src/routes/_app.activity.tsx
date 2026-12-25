import type { ActivityEntry } from "@shared/types"
import { useInfiniteQuery } from "@tanstack/react-query"
import { createFileRoute, useNavigate } from "@tanstack/react-router"
import { History } from "lucide-react"
import { Page } from "@/components/page"
import { Button } from "@/components/ui/button"
import { Segmented } from "@/components/ui/controls"
import { Empty, Skeleton } from "@/components/ui/display"
import { ActivityList } from "@/features/activity"
import { activityQuery, useSession } from "@/lib/queries"
import { strings } from "@/lib/search"

export const Route = createFileRoute("/_app/activity")({ validateSearch: strings("type"), component: Activity })

const day = new Intl.DateTimeFormat(undefined, { weekday: "long", day: "numeric", month: "long" })

function Activity() {
  const { type } = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  const { can } = useSession()
  const { data, isPending, hasNextPage, fetchNextPage, isFetchingNextPage } = useInfiniteQuery(activityQuery(type))
  const groups = new Map<string, ActivityEntry[]>()
  for (const a of data?.pages.flat() ?? []) { const key = day.format(a.createdAt); groups.set(key, [...(groups.get(key) ?? []), a]) }
  return (
    <Page title="Activity" className="max-w-3xl">
      <Segmented className="mb-6 self-start" label="Show" value={type ?? "all"} onChange={(v) => navigate({ search: v === "all" ? {} : { type: v }, replace: true })}
        options={[{ value: "all", label: "Everything" }, { value: "equipment", label: "Equipment" }, { value: "request", label: "Requests" }, { value: "booking", label: "Bookings" }, ...(can("subscriptions.manage") ? [{ value: "subscription", label: "Subscriptions" }] : []), { value: "person", label: "People" }]} />
      {isPending ? <div className="grid gap-4">{Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="h-5" />)}</div> : !groups.size ? <Empty icon={<History />} title="Nothing here yet" /> : (
        <div className="grid gap-8">{[...groups].map(([title, entries]) => <section key={title}><h2 className="mb-3 border-b pb-2 text-[13px] font-medium">{title}</h2><ActivityList entries={entries} /></section>)}</div>
      )}
      {hasNextPage && <Button variant="outline" className="mt-8 self-center" busy={isFetchingNextPage} onClick={() => fetchNextPage()}>Load older</Button>}
    </Page>
  )
}
