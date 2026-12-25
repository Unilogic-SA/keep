import { useQuery } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { Bell, CalendarRange, Clock, CreditCard, Inbox, type LucideIcon, Package, ShieldCheck, Undo2, Wrench } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { Empty, Skeleton } from "@/components/ui/display"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/overlay"
import { timeAgo } from "@/lib/format"
import { meQuery, notificationsQuery, queryClient, useAct } from "@/lib/queries"
import { cn } from "@/lib/utils"

const ICONS: Record<string, LucideIcon> = { request: Inbox, checkout: Package, return: Undo2, due: Clock, overdue: Clock, warranty: ShieldCheck, service: Wrench, renewal: CreditCard, booking: CalendarRange }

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
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative shrink-0" aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}>
          <Bell className="size-4.5" />{unread > 0 && <span className="absolute right-2 top-1.5 size-2.5 rounded-full border-2 border-canvas bg-brand" />}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="flex max-h-[min(32rem,75dvh)] w-[min(23rem,calc(100vw-1rem))] flex-col">
        <div className="flex h-12 shrink-0 items-center justify-between border-b px-4">
          <h2 className="font-semibold">Notifications</h2>
          {unread > 0 && <button type="button" className="text-[13px] font-medium text-brand-text hover:underline" onClick={() => run({ method: "POST", path: "/notifications/read" })}>Mark all read</button>}
        </div>
        <div className="min-h-0 overflow-y-auto p-1 scrollbar-thin">
          {!data && <div className="grid gap-2 p-3"><Skeleton className="h-10" /><Skeleton className="h-10" /><Skeleton className="h-10" /></div>}
          {data?.length === 0 && <Empty className="py-10" icon={<Bell />} title="You're all caught up">Requests, due dates and renewals will show up here.</Empty>}
          {data?.map((n) => {
            const Icon = ICONS[n.kind] ?? Bell
            return (
              <button key={n.id} type="button" className="flex w-full gap-3 rounded-md px-3 py-2.5 text-left hover:bg-foreground/5"
                onClick={() => { setOpen(false); if (!n.readAt) void run({ method: "POST", path: `/notifications/read?id=${n.id}` }); void navigate({ href: n.link }) }}>
                <Icon className={cn("mt-0.5 size-4 shrink-0", n.readAt ? "text-muted-foreground" : "text-brand-text")} />
                <span className="min-w-0 flex-1">
                  <span className={cn("block text-[13px] leading-5", !n.readAt && "font-medium")}>{n.title}</span>
                  {n.body && <span className="line-clamp-2 text-[13px] leading-5 text-muted-foreground">{n.body}</span>}
                  <span className="text-xs text-muted-foreground">{timeAgo(n.createdAt)}</span>
                </span>
                {!n.readAt && <span className="mt-1.5 size-2 shrink-0 rounded-full bg-brand" role="img" aria-label="Unread" />}
              </button>
            )
          })}
        </div>
      </PopoverContent>
    </Popover>
  )
}
