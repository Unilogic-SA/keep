import { BuildingIcon, CreditCardIcon, LayersIcon, MapPinIcon, PackageIcon, PaletteIcon, ShapesIcon, ShieldCheckIcon, SunMoonIcon, UserIcon } from "lucide-react"
import type { FormEvent, ReactNode } from "react"
import { BusyButton } from "@/components/busy-button"
import { FormError } from "@/components/form"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import type { NavItem } from "./nav"

export const SETTINGS_PAGES: { label: string; items: NavItem[] }[] = [
  { label: "You", items: [
    { to: "/settings/profile", label: "Profile", icon: UserIcon, keywords: "name email notifications reminders" },
    { to: "/settings/appearance", label: "Appearance", icon: SunMoonIcon, keywords: "theme light dark mode" },
    { to: "/settings/security", label: "Password and devices", icon: ShieldCheckIcon, keywords: "security sessions sign out" },
    { to: "/settings/workspaces", label: "Workspaces", icon: LayersIcon, keywords: "switch new" },
  ] },
  { label: "Company", items: [
    { to: "/settings/company", label: "Company details", icon: BuildingIcon, needs: "workspace.manage", keywords: "name address phone registration currency time zone delete" },
    { to: "/settings/branding", label: "Branding", icon: PaletteIcon, needs: "workspace.manage", keywords: "logo colour color white label" },
    { to: "/settings/assets", label: "Assets and lending", icon: PackageIcon, needs: "workspace.manage", keywords: "tags borrow labels found public requests" },
    { to: "/settings/categories", label: "Categories", icon: ShapesIcon, needs: "equipment.manage", keywords: "types useful life" },
    { to: "/settings/locations", label: "Locations", icon: MapPinIcon, needs: "equipment.manage", keywords: "rooms offices" },
    { to: "/settings/subscriptions", label: "Subscriptions", icon: CreditCardIcon, needs: "workspace.manage", keywords: "exchange rates renewal reminders" },
  ] },
]

/** One card, one form, one button that wakes up when there's something to save. */
export function SettingsForm({ form, title, description, children, action = "Save changes" }: {
  form: { submit: (e: FormEvent<HTMLFormElement>) => unknown; busy: boolean; dirty: boolean; error: ReactNode }; title: string; description?: ReactNode; children: ReactNode; action?: string
}) {
  return (
    <form onSubmit={form.submit} noValidate>
      <Card>
        <CardHeader><CardTitle role="heading" aria-level={2}>{title}</CardTitle>{description && <CardDescription>{description}</CardDescription>}</CardHeader>
        <CardContent className="flex flex-col gap-5">{children}<FormError>{form.error}</FormError></CardContent>
        <CardFooter className="justify-end"><BusyButton type="submit" busy={form.busy} disabled={!form.dirty}>{action}</BusyButton></CardFooter>
      </Card>
    </form>
  )
}
