import type { Permission } from "@shared/domain"
import type { LinkProps } from "@tanstack/react-router"
import {
  BoxesIcon, CalendarRangeIcon, ChartColumnIcon, ClipboardCheckIcon, CreditCardIcon, HistoryIcon, HouseIcon, InboxIcon, type LucideIcon, PackageCheckIcon, PackageIcon, QrCodeIcon, SettingsIcon, UsersRoundIcon, WrenchIcon,
} from "lucide-react"

export type NavItem = {
  to: LinkProps["to"]; label: string; icon: LucideIcon; needs?: Permission; keywords?: string
  /** A view of the same page, such as only what's in stock. */
  view?: string
}
/** A sidebar entry: either a page, or a heading with the pages that belong together under it. */
export type NavSection = NavItem & { items?: NavItem[] }

export const NAV: NavSection[] = [
  { to: "/", label: "Home", icon: HouseIcon, keywords: "dashboard overview" },
  { to: "/people", label: "People", icon: UsersRoundIcon, needs: "people.view", keywords: "team members employees staff users" },
  { to: "/assets", label: "Assets", icon: PackageIcon, keywords: "equipment inventory gear items", items: [
    { to: "/assets", label: "All assets", icon: PackageIcon },
    { to: "/assets", view: "available", label: "In stock", icon: PackageCheckIcon, keywords: "available free spare unused" },
    { to: "/kits", label: "Kits", icon: BoxesIcon, needs: "equipment.manage" },
    { to: "/labels", label: "Labels", icon: QrCodeIcon, needs: "equipment.manage", keywords: "qr print stickers" },
    { to: "/stocktakes", label: "Stocktakes", icon: ClipboardCheckIcon, needs: "audits.manage", keywords: "audit count" },
  ] },
  { to: "/bookings", label: "Bookings", icon: CalendarRangeIcon, keywords: "calendar schedule reserve borrow short term loan" },
  { to: "/repairs", label: "Upkeep", icon: WrenchIcon, items: [
    { to: "/requests", label: "Requests", icon: InboxIcon, keywords: "issues tickets problems faults" },
    { to: "/repairs", label: "Repairs", icon: WrenchIcon, needs: "equipment.manage", keywords: "maintenance service" },
  ] },
  { to: "/subscriptions", label: "Subscriptions", icon: CreditCardIcon, needs: "subscriptions.manage", keywords: "software saas spend" },
  { to: "/reports", label: "Reports", icon: ChartColumnIcon, needs: "equipment.manage", keywords: "value worth totals spend figures export", items: [
    { to: "/reports", label: "Build a report", icon: ChartColumnIcon, needs: "equipment.manage", keywords: "value worth totals spend" },
    { to: "/activity", label: "Activity log", icon: HistoryIcon, needs: "people.view", keywords: "history audit trail" },
  ] },
]
export const SETTINGS: NavItem = { to: "/settings", label: "Settings", icon: SettingsIcon, keywords: "profile password company logo theme dark categories locations" }

/** Every page in the sidebar, once, for search. */
export const PAGES: NavItem[] = NAV.flatMap((s) => s.items ?? [s])
