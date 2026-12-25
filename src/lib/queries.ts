import { todayIn } from "@shared/domain"
import { can, type Permission } from "@shared/domain"
import type {
  ActivityEntry, AuditDetail, AuditRow, BookingInfo, Catalog, Conflict, Dashboard, EquipmentDetail, EquipmentRow, MaintenanceInfo, Me,
  NotificationInfo, PersonDetail, PersonRow, RequestDetail, RequestRow, SessionInfo, SubscriptionDetail, SubscriptionList,
} from "@shared/types"
import { infiniteQueryOptions, QueryCache, QueryClient, queryOptions, useMutation, useQuery, useSuspenseQuery } from "@tanstack/react-query"
import { useMemo } from "react"
import { toast } from "sonner"
import { ApiError, api, messageOf, read } from "./api"

/** Signed out elsewhere, or the session ran out: go to sign-in, and come back to this page after. */
const expired = (error: unknown) => {
  if (!(error instanceof ApiError && error.status === 401) || !queryClient.getQueryData(["me"])) return
  queryClient.setQueryData(["me"], null)
  location.assign(`/login?${new URLSearchParams({ next: location.pathname + location.search })}`)
}

export const queryClient: QueryClient = new QueryClient({
  queryCache: new QueryCache({ onError: expired }),
  defaultOptions: {
    queries: {
      staleTime: 20_000, gcTime: 30 * 60_000,
      retry: (count, error) => count < 2 && !(error instanceof ApiError && error.status >= 400 && error.status < 500),
    },
  },
})

const get = <T>(key: readonly unknown[], path: string) => queryOptions({ queryKey: key, queryFn: ({ signal }) => api<T>("GET", path, undefined, signal) })

export const meQuery = queryOptions({
  queryKey: ["me"],
  queryFn: async (): Promise<Me | null> => {
    // The first answer was already requested by the script in index.html.
    const early = window.__me
    window.__me = undefined
    const response = await early
    try {
      return response ? await read<Me>(response) : await api<Me>("GET", "/me")
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) return null
      throw error
    }
  },
  staleTime: 60_000,
})
export const catalogQuery = get<Catalog>(["catalog"], "/catalog")
export const dashboardQuery = get<Dashboard>(["dashboard"], "/dashboard")
export const equipmentQuery = get<EquipmentRow[]>(["equipment"], "/equipment")
export const equipmentDetailQuery = (id: string) => get<EquipmentDetail>(["equipment", id], `/equipment/${id}`)
export const requestsQuery = get<RequestRow[]>(["requests"], "/requests")
export const requestQuery = (id: string) => get<RequestDetail>(["requests", id], `/requests/${id}`)
export const bookingsQuery = (from: string, to: string) => get<BookingInfo[]>(["bookings", from, to], `/bookings?from=${from}&to=${to}`)
export const maintenanceQuery = get<MaintenanceInfo[]>(["maintenance"], "/maintenance")
export const subscriptionsQuery = get<SubscriptionList>(["subscriptions"], "/subscriptions")
export const subscriptionQuery = (id: string) => get<SubscriptionDetail>(["subscriptions", id], `/subscriptions/${id}`)
export const auditsQuery = get<AuditRow[]>(["audits"], "/audits")
export const auditQuery = (id: string) => get<AuditDetail>(["audits", id], `/audits/${id}`)
export const peopleQuery = get<PersonRow[]>(["people"], "/people")
export const personQuery = (id: string) => get<PersonDetail>(["people", id], `/people/${id}`)
export const notificationsQuery = get<NotificationInfo[]>(["notifications"], "/notifications")
export const sessionsQuery = get<SessionInfo[]>(["sessions"], "/me/sessions")
export const blankTagsQuery = get<{ code: string; createdAt: number }[]>(["tags", "blank"], "/tags/blank")
export const activityQuery = (type?: string) => infiniteQueryOptions({
  queryKey: ["activity", type ?? "all"],
  queryFn: ({ pageParam, signal }) => api<ActivityEntry[]>("GET", `/activity?${new URLSearchParams({ ...(pageParam ? { before: String(pageParam) } : {}), ...(type ? { type } : {}) })}`, undefined, signal),
  initialPageParam: 0,
  getNextPageParam: (last) => (last.length === 60 ? last.at(-1)!.createdAt : undefined),
})
export const conflictsQuery = (ids: string[], from: string, to: string, { ignore, moving }: { ignore?: string; moving?: boolean } = {}) => queryOptions({
  queryKey: ["conflicts", ids, from, to, ignore, moving],
  queryFn: () => api<Conflict[]>("POST", `/equipment/conflicts?${new URLSearchParams({ from, ...(to ? { to } : {}), ...(ignore ? { ignore } : {}), ...(moving ? { moving: "1" } : {}) })}`, { ids }),
  enabled: ids.length > 0 && Boolean(from), staleTime: 0,
})

/** The signed-in person inside a workspace. Only call it below the `_app` route, which guarantees both exist. */
export function useSession() {
  const { data } = useSuspenseQuery(meQuery)
  return useMemo(() => {
    const me = data!
    const org = me.org!
    const member = me.member!
    return { me, org, member, today: todayIn(org.timezone), can: (p: Permission) => can(member.role, p) }
  }, [data])
}

/** Lookups for turning ids into names. */
export function useCatalog() {
  const { data } = useSuspenseQuery(catalogQuery)
  return useMemo(() => {
    const index = <T extends { id: string }>(list: T[]) => new Map(list.map((x) => [x.id, x]))
    const category = index(data.categories)
    const location = index(data.locations)
    const member = index(data.members)
    const kit = index(data.kits)
    return {
      ...data, category, location, member, kit,
      equipmentCategories: data.categories.filter((c) => c.kind === "equipment"),
      subscriptionCategories: data.categories.filter((c) => c.kind === "subscription"),
      activeMembers: data.members.filter((m) => m.active),
    }
  }, [data])
}

export const useEquipment = () => useQuery(equipmentQuery)

export type Act = { method: "POST" | "PATCH" | "PUT" | "DELETE"; path: string; body?: unknown }

/** Everything on screen refetches after a change, so no page can be left showing old numbers. */
export const refresh = () => queryClient.invalidateQueries({ predicate: (q) => q.queryKey[0] !== "conflicts" })

export async function act<T = unknown>({ method, path, body }: Act, done?: string): Promise<T> {
  const result = await api<T>(method, path, body).catch((error) => { expired(error); throw error })
  await refresh()
  if (done) toast.success(done)
  return result
}

/** For buttons that act straight away. Errors appear as a toast; forms use `useForm` instead. */
export function useAct() {
  const { mutateAsync, isPending } = useMutation({ mutationFn: ({ done, ...input }: Act & { done?: string }) => act(input, done) })
  return {
    busy: isPending,
    run: async (input: Act, done?: string): Promise<boolean> => {
      try {
        await mutateAsync({ ...input, done })
        return true
      } catch (error) {
        toast.error(messageOf(error))
        return false
      }
    },
  }
}
