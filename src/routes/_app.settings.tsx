import { createFileRoute, Link, Outlet, redirect, useRouterState } from "@tanstack/react-router"
import { cn } from "cn"
import { ChevronRightIcon } from "lucide-react"
import { Page } from "@/components/page"
import { Button } from "@/components/ui/button"
import { SETTINGS_PAGES } from "@/features/settings"
import { meQuery, useSession } from "@/lib/queries"
import { can } from "@shared/domain"

export const Route = createFileRoute("/_app/settings")({
  beforeLoad: async ({ context, location }) => {
    const me = await context.queryClient.ensureQueryData(meQuery)
    const page = SETTINGS_PAGES.flatMap((g) => g.items).find((p) => p.to === location.pathname)
    if (page?.needs && !(me?.member && can(me.member.role, page.needs))) throw redirect({ to: "/settings/profile", replace: true })
  },
  component: Settings,
})

/** A list beside the page where there's room. On a phone the list is a page of its own. */
function Settings() {
  const session = useSession()
  const path = useRouterState({ select: (s) => s.location.pathname }).replace(/\/$/, "")
  const groups = SETTINGS_PAGES.map((g) => ({ ...g, items: g.items.filter((i) => !i.needs || session.can(i.needs)) })).filter((g) => g.items.length)
  const current = groups.flatMap((g) => g.items).find((i) => i.to === path)
  return (
    <Page title={current?.label ?? "Settings"} parent={current && { to: "/settings", label: "Settings" }} width="medium">
      <div className="grid items-start gap-8 lg:grid-cols-[13rem_minmax(0,42rem)] lg:gap-10">
        <nav aria-label="Settings" className={cn("flex flex-col gap-5 lg:sticky lg:top-20", current && "max-lg:hidden")}>
          {groups.map((group) => (
            <div key={group.label} className="flex flex-col gap-0.5">
              <p className="px-2.5 pb-1 text-xs font-medium text-muted-foreground">{group.label}</p>
              {group.items.map((item) => (
                <Button key={item.to} asChild variant="ghost" className={cn("justify-start font-normal max-lg:h-11", item === current && "bg-muted font-medium")}>
                  <Link to={item.to} aria-current={item === current ? "page" : undefined}><item.icon data-icon="inline-start" className="text-muted-foreground" />{item.label}<ChevronRightIcon className="ml-auto text-muted-foreground lg:hidden" /></Link>
                </Button>
              ))}
            </div>
          ))}
        </nav>
        <div className={cn("flex min-w-0 flex-col gap-4", !current && "max-lg:hidden")}><Outlet /></div>
      </div>
    </Page>
  )
}
