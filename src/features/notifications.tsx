import { useQuery } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { cn } from "cn"
import { BellIcon, CalendarRangeIcon, ClockIcon, CreditCardIcon, InboxIcon, type LucideIcon, PackageIcon, ShieldCheckIcon, Undo2Icon, WrenchIcon } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { Pop, PopContent, PopTrigger } from "@/components/pop"
import { EmptyState } from "@/components/empty-state"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { timeAgo } from "@/lib/format"
import { meQuery, notificationsQuery, queryClient, useAct } from "@/lib/queries"

const ICONS: Record<string, LucideIcon> = {
  request: InboxIcon, checkout: PackageIcon, return: Undo2Icon, due: ClockIcon, overdue: ClockIcon, warranty: ShieldCheckIcon, service: WrenchIcon, renewal: CreditCardIcon, booking: CalendarRangeIcon,
}

export function Notifications({ unread }: { unread: number }) {
  const [open, setOpen] = useState(false)
  const navigate = useNavigate()
  const { run } = useAct()
  const { data } = useQuery({ ...notificationsQuery, enabled: open })
  const shown = useRef(unread)
  // Check now and then, and whenever the tab comes back into view.
  useQuery({ ...meQuery, refetchInterval: 90_000, refetchOnWindowFocus: "always" })
  useEffect(() => {
    if (unread !== shown.current) { shown.current = unread; void queryClient.invalidateQueries({ queryKey: ["notifications"] }) }
  }, [unread])

  return (
    <Pop open={open} onOpenChange={setOpen}>
      <PopTrigger asChild>
        <Button variant="ghost" size="icon" className="relative shrink-0" aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}>
          <BellIcon />{unread > 0 && <span className="absolute top-1 right-1 size-2.5 rounded-full border-2 border-background bg-primary pointer-coarse:top-2 pointer-coarse:right-2" />}
        </Button>
      </PopTrigger>
      <PopContent title="Notifications" align="end" className="max-h-[min(32rem,75dvh)] w-[min(23rem,calc(100vw-1rem))] gap-0 p-0" footer={unread > 0 && <Button variant="outline" onClick={() => run({ method: "POST", path: "/notifications/read" })}>Mark all read</Button>}>
        <div className="flex h-11 max-md:hidden shrink-0 items-center justify-between border-b pr-1.5 pl-3.5">
          <h2 className="font-medium">Notifications</h2>
          {unread > 0 && <Button variant="ghost" size="sm" onClick={() => run({ method: "POST", path: "/notifications/read" })}>Mark all read</Button>}
        </div>
        <div className="min-h-0 scrollbar-thin overflow-y-auto overscroll-contain p-1 max-md:px-2">
          {!data && <div className="flex flex-col gap-2 p-2"><Skeleton className="h-10" /><Skeleton className="h-10" /><Skeleton className="h-10" /></div>}
          {data?.length === 0 && <EmptyState className="py-8" icon={<BellIcon />} title="You're all caught up">Requests, due dates and renewals will show up here.</EmptyState>}
          {data?.map((n) => {
            const Icon = ICONS[n.kind] ?? BellIcon
            return (
              <button key={n.id} type="button" className="flex w-full gap-3 rounded-md px-2.5 py-2 text-left max-md:py-3 max-md:active:bg-muted outline-none hover:bg-muted focus-visible:bg-muted"
                onClick={() => { setOpen(false); if (!n.readAt) void run({ method: "POST", path: `/notifications/read?id=${n.id}` }); void navigate({ href: n.link }) }}>
                <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                <span className="min-w-0 flex-1">
                  <span className={cn("block", !n.readAt && "font-medium")}>{n.title}</span>
                  {n.body && <span className="line-clamp-2 text-muted-foreground">{n.body}</span>}
                  <span className="text-xs text-muted-foreground">{timeAgo(n.createdAt)}</span>
                </span>
                {!n.readAt && <span className="mt-1.5 size-2 shrink-0 rounded-full bg-primary" role="img" aria-label="Unread" />}
              </button>
            )
          })}
        </div>
      </PopContent>
    </Pop>
  )
}
