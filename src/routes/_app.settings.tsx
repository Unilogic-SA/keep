import { createFileRoute, Link, Outlet } from "@tanstack/react-router"
import { Page } from "@/components/page"
import { useSession } from "@/lib/queries"

export const Route = createFileRoute("/_app/settings")({ component: Settings })

function Settings() {
  const { can } = useSession()
  const tab = "relative h-10 shrink-0 content-center px-2.5 text-[13px] font-medium text-muted-foreground hover:text-foreground data-[status=active]:text-foreground data-[status=active]:after:absolute data-[status=active]:after:inset-x-2 data-[status=active]:after:bottom-0 data-[status=active]:after:h-0.5 data-[status=active]:after:rounded-full data-[status=active]:after:bg-foreground"
  return (
    <Page title="Settings" className="max-w-3xl">
      <nav aria-label="Settings" className="-mx-2.5 mb-7 flex border-b">
        <Link to="/settings/profile" className={tab}>You</Link>
        {can("workspace.manage") && <Link to="/settings/workspace" className={tab}>Workspace</Link>}
        {can("equipment.manage") && <Link to="/settings/lists" className={tab}>Categories and locations</Link>}
      </nav>
      <Outlet />
    </Page>
  )
}

