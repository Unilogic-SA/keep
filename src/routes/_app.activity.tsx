import type { ActivityEntry } from "@shared/types"
import { useInfiniteQuery } from "@tanstack/react-query"
import { createFileRoute, useNavigate } from "@tanstack/react-router"
import { HistoryIcon } from "lucide-react"
import { BusyButton } from "@/components/busy-button"
import { EmptyState } from "@/components/empty-state"
import { Views } from "@/components/filters"
import { Page } from "@/components/page"
import { Section } from "@/components/section"
import { Skeleton } from "@/components/ui/skeleton"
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
    <Page title="Activity" width="narrow" tabs={<Views label="Show" value={type ?? "all"} onChange={(v) => navigate({ search: v === "all" ? {} : { type: v }, replace: true })}
      options={[{ value: "all", label: "Everything" }, { value: "equipment", label: "Assets" }, { value: "person", label: "People" }, { value: "request", label: "Requests" }, { value: "booking", label: "Bookings" }, ...(can("subscriptions.manage") ? [{ value: "subscription", label: "Subscriptions" }] : [])]} />}>
      {isPending ? <div className="flex flex-col gap-4">{Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="h-6" />)}</div> : !groups.size ? <EmptyState icon={<HistoryIcon />} title="Nothing here yet" />
        : [...groups].map(([title, entries]) => <Section key={title} title={title}><ActivityList entries={entries} /></Section>)}
      {hasNextPage && <BusyButton variant="outline" className="self-center" busy={isFetchingNextPage} onClick={() => fetchNextPage()}>Load older</BusyButton>}
    </Page>
  )
}
