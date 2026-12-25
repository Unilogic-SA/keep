import type { QueryClient } from "@tanstack/react-query"
import { createRootRouteWithContext, Outlet } from "@tanstack/react-router"
import { Toaster } from "sonner"
import { DialogHost } from "@/components/ui/dialogs"
import { TooltipProvider } from "@/components/ui/overlay"
import { useTheme } from "@/lib/theme"

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({ component: Root })

/** On a phone the bottom of the screen is where the buttons are, so messages come in at the top. */
const phone = matchMedia("(max-width: 639px)").matches

function Root() {
  const theme = useTheme()
  return (
    <TooltipProvider delayDuration={400}>
      <Outlet />
      <DialogHost />
      <Toaster theme={theme} position={phone ? "top-center" : "bottom-center"} offset={{ bottom: 24 }} mobileOffset={{ top: 64 }}
        toastOptions={{ style: { background: "var(--raised)", color: "var(--foreground)", border: 0, boxShadow: "var(--shadow-pop)", borderRadius: 11, fontFamily: "inherit" } }} />
    </TooltipProvider>
  )
}
