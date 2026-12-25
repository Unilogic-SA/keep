import type { Permission } from "@shared/domain"
import type { LinkProps } from "@tanstack/react-router"
import {
  BoxesIcon, CalendarRangeIcon, ClipboardCheckIcon, CreditCardIcon, HistoryIcon, HouseIcon, InboxIcon, type LucideIcon, PackageIcon, QrCodeIcon, SettingsIcon, UsersRoundIcon, WrenchIcon,
} from "lucide-react"

export type NavItem = { to: LinkProps["to"]; label: string; icon: LucideIcon; needs?: Permission; keywords?: string }

export const NAV: { label?: string; items: NavItem[] }[] = [
  { items: [
    { to: "/", label: "Home", icon: HouseIcon, keywords: "dashboard overview" },
    { to: "/people", label: "People", icon: UsersRoundIcon, needs: "people.view", keywords: "team members employees staff users" },
    { to: "/assets", label: "Assets", icon: PackageIcon, keywords: "equipment inventory gear items" },
    { to: "/requests", label: "Requests", icon: InboxIcon, keywords: "issues tickets problems" },
  ] },
  { label: "Short-term", items: [
    { to: "/bookings", label: "Bookings", icon: CalendarRangeIcon, keywords: "calendar schedule reserve borrow" },
    { to: "/kits", label: "Kits", icon: BoxesIcon, needs: "equipment.manage" },
  ] },
  { label: "Upkeep", items: [
    { to: "/repairs", label: "Repairs", icon: WrenchIcon, needs: "equipment.manage", keywords: "maintenance service" },
    { to: "/stocktakes", label: "Stocktakes", icon: ClipboardCheckIcon, needs: "audits.manage", keywords: "audit count" },
    { to: "/labels", label: "Labels", icon: QrCodeIcon, needs: "equipment.manage", keywords: "qr print stickers" },
  ] },
  { label: "Company", items: [
    { to: "/subscriptions", label: "Subscriptions", icon: CreditCardIcon, needs: "subscriptions.manage", keywords: "software saas spend" },
    { to: "/activity", label: "Activity", icon: HistoryIcon, needs: "people.view", keywords: "history log audit trail" },
  ] },
]
export const SETTINGS: NavItem = { to: "/settings", label: "Settings", icon: SettingsIcon, keywords: "profile password company logo theme dark categories locations" }
