import type { QueryClient } from "@tanstack/react-query"
import { createRootRouteWithContext, Outlet } from "@tanstack/react-router"
import { DialogHost } from "@/components/dialogs"
import { Toaster } from "@/components/ui/sonner"
import { TooltipProvider } from "@/components/ui/tooltip"

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({ component: Root })

/** On a phone the bottom of the screen is where the buttons are, so messages come in at the top. */
const phone = matchMedia("(max-width: 639px)").matches

function Root() {
  return (
    <TooltipProvider delayDuration={300}>
      <Outlet />
      <DialogHost />
      <Toaster position={phone ? "top-center" : "bottom-right"} mobileOffset={{ top: "calc(4rem + env(safe-area-inset-top))" }} />
    </TooltipProvider>
  )
}
