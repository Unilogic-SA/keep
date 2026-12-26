import "./check"
import "./styles.css"
import { QueryClientProvider } from "@tanstack/react-query"
import { createRouter, RouterProvider } from "@tanstack/react-router"
import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import { NotFound, RouteError, RoutePending } from "@/components/states"
import { applyBrand } from "@/lib/brand"
import { queryClient } from "@/lib/queries"
import { store } from "@/lib/utils"
import { routeTree } from "./routeTree.gen"

const router = createRouter({
  routeTree,
  context: { queryClient },
  defaultPreload: "intent",
  defaultPreloadStaleTime: 0,
  defaultPendingMs: 300,
  defaultPendingComponent: RoutePending,
  defaultErrorComponent: RouteError,
  defaultNotFoundComponent: () => <NotFound />,
  scrollRestoration: true,
  scrollToTopSelectors: ["#main"],
})

declare module "@tanstack/react-router" {
  interface Register { router: typeof router }
}

// Inside the app, start out in the company's colour instead of changing into it once the workspace has loaded.
if (!/^\/(login|signup|welcome|forgot|reset|invite|r|s)(\/|$)/i.test(location.pathname)) applyBrand({ name: "Keep", accent: store.get("accent", "") })

// Fetch the page's own code while the account loads, not after it.
for (const route of router.getMatchedRoutes(location.pathname)[0]) void router.loadRouteChunk(route)?.catch(() => {})

window.__started = true
const root = document.getElementById("root")!
root.className = ""
createRoot(root).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}><RouterProvider router={router} /></QueryClientProvider>
  </StrictMode>,
)
