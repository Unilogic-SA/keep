import type { Permission } from "@shared/domain"
import type { LinkProps } from "@tanstack/react-router"
import { Boxes, CalendarRange, ClipboardCheck, CreditCard, History, House, Inbox, type LucideIcon, Package, QrCode, Settings, UsersRound, Wrench } from "lucide-react"

export type NavItem = { to: LinkProps["to"]; label: string; icon: LucideIcon; needs?: Permission; keywords?: string }

export const NAV: { label?: string; items: NavItem[] }[] = [
  { items: [
    { to: "/", label: "Home", icon: House, keywords: "dashboard overview" },
    { to: "/requests", label: "Requests", icon: Inbox, keywords: "issues tickets problems" },
  ] },
  { label: "Equipment", items: [
    { to: "/equipment", label: "All items", icon: Package, keywords: "assets inventory gear equipment" },
    { to: "/bookings", label: "Bookings", icon: CalendarRange, keywords: "calendar schedule reserve" },
    { to: "/kits", label: "Kits", icon: Boxes, needs: "equipment.manage" },
    { to: "/repairs", label: "Repairs", icon: Wrench, needs: "equipment.manage", keywords: "maintenance service" },
    { to: "/stocktakes", label: "Stocktakes", icon: ClipboardCheck, needs: "audits.manage", keywords: "audit count" },
    { to: "/labels", label: "Labels", icon: QrCode, needs: "equipment.manage", keywords: "qr print stickers" },
  ] },
  { label: "Workspace", items: [
    { to: "/subscriptions", label: "Subscriptions", icon: CreditCard, needs: "subscriptions.manage", keywords: "software saas spend" },
    { to: "/people", label: "People", icon: UsersRound, needs: "people.view", keywords: "team members users" },
    { to: "/activity", label: "Activity", icon: History, needs: "people.view", keywords: "history log audit trail" },
    { to: "/settings", label: "Settings", icon: Settings, keywords: "profile password categories locations" },
  ] },
]
