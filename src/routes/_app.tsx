import { createFileRoute, redirect } from "@tanstack/react-router"
import { Splash } from "@/components/states"
import { Shell } from "@/features/shell"
import { catalogQuery, meQuery } from "@/lib/queries"

/** Everything behind sign-in. Pages below can count on a person, a workspace and the catalog. */
export const Route = createFileRoute("/_app")({
  beforeLoad: async ({ context, location }) => {
    const me = await context.queryClient.ensureQueryData(meQuery)
    if (!me) throw redirect({ to: "/login", search: location.href === "/" ? {} : { next: location.href } })
    if (!me.org) throw redirect({ to: "/welcome" })
    await context.queryClient.ensureQueryData(catalogQuery)
  },
  component: Shell,
  pendingComponent: Splash,
})
