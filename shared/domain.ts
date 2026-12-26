/** Vocabulary and pure business rules. Imported by both the Worker and the client. */

export const ROLES = ["owner", "admin", "manager", "member"] as const
export type Role = (typeof ROLES)[number]

export const ROLE_META: Record<Role, { label: string; description: string }> = {
  owner: { label: "Owner", description: "Everything, including deleting the workspace" },
  admin: { label: "Admin", description: "Runs the workspace: subscriptions, people and settings" },
  manager: { label: "Manager", description: "Looks after assets, requests and repairs" },
  member: { label: "Member", description: "Sees what's with them, borrows and books assets, and files requests" },
}

export type Permission =
  | "equipment.manage"
  | "equipment.costs"
  | "requests.manage"
  | "bookings.manage"
  | "people.view"
  | "people.manage"
  | "subscriptions.manage"
  | "workspace.manage"
  | "workspace.delete"

const RANK: Record<Role, number> = { member: 0, manager: 1, admin: 2, owner: 3 }

const REQUIRED: Record<Permission, Role> = {
  "equipment.manage": "manager",
  "equipment.costs": "manager",
  "requests.manage": "manager",
  "bookings.manage": "manager",
  "people.view": "manager",
  "people.manage": "admin",
  "subscriptions.manage": "admin",
  "workspace.manage": "admin",
  "workspace.delete": "owner",
}

export const can = (role: Role, permission: Permission) => RANK[role] >= RANK[REQUIRED[permission]]

/** You can manage someone only if you outrank them; owners can also manage other owners. */
export const canManageRole = (actor: Role, target: Role) => actor === "owner" || RANK[actor] > RANK[target]

export const EQUIPMENT_STATUSES = ["available", "out", "repair", "lost", "retired"] as const
export type EquipmentStatus = (typeof EQUIPMENT_STATUSES)[number]

export const CONDITIONS = ["new", "good", "fair", "poor", "broken"] as const
export type Condition = (typeof CONDITIONS)[number]

export const CYCLES = ["monthly", "quarterly", "annual"] as const
export type Cycle = (typeof CYCLES)[number]
export const CYCLE_MONTHS: Record<Cycle, number> = { monthly: 1, quarterly: 3, annual: 12 }

export const SUBSCRIPTION_STATUSES = ["active", "trial", "paused", "cancelled"] as const
export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUSES)[number]

export const REQUEST_TYPES = ["issue", "service", "borrow", "return", "purchase", "other"] as const
export type RequestType = (typeof REQUEST_TYPES)[number]

export const REQUEST_STATUSES = ["open", "in_progress", "resolved", "declined"] as const
export type RequestStatus = (typeof REQUEST_STATUSES)[number]

export const PRIORITIES = ["low", "normal", "high", "urgent"] as const
export type Priority = (typeof PRIORITIES)[number]

export const BOOKING_STATUSES = ["booked", "out", "returned", "cancelled"] as const
export type BookingStatus = (typeof BOOKING_STATUSES)[number]

export const MAINTENANCE_STATUSES = ["scheduled", "in_progress", "done"] as const
export type MaintenanceStatus = (typeof MAINTENANCE_STATUSES)[number]

export const CURRENCIES = [
  "ZAR", "USD", "EUR", "GBP", "AUD", "CAD", "NZD", "CHF", "SEK", "NOK", "DKK", "PLN", "INR", "SGD", "HKD",
  "JPY", "AED", "BRL", "MXN", "NGN", "KES", "GHS", "BWP", "NAD", "MUR", "EGP", "ILS", "TRY",
] as const

export const DEFAULT_EQUIPMENT_CATEGORIES = [
  { name: "Computers", icon: "laptop", usefulLifeMonths: 36 },
  { name: "Displays", icon: "monitor", usefulLifeMonths: 60 },
  { name: "Phones and tablets", icon: "tablet", usefulLifeMonths: 36 },
  { name: "Cameras", icon: "camera", usefulLifeMonths: 60 },
  { name: "Lenses", icon: "aperture", usefulLifeMonths: 84 },
  { name: "Lighting", icon: "lightbulb", usefulLifeMonths: 60 },
  { name: "Audio", icon: "mic", usefulLifeMonths: 60 },
  { name: "Storage", icon: "hard-drive", usefulLifeMonths: 48 },
  { name: "Networking", icon: "router", usefulLifeMonths: 48 },
  { name: "Furniture", icon: "armchair", usefulLifeMonths: 84 },
  { name: "Accessories", icon: "cable", usefulLifeMonths: 24 },
  { name: "Other", icon: "package", usefulLifeMonths: 48 },
] as const

export const DEFAULT_SUBSCRIPTION_CATEGORIES = [
  "Design", "Video and audio", "Stock and fonts", "Marketing", "Development", "Productivity", "Finance", "HR", "IT and security", "Other",
] as const

export const CATEGORY_ICONS = [
  "laptop", "monitor", "smartphone", "tablet", "camera", "video", "aperture", "lightbulb", "mic", "headphones",
  "speaker", "router", "hard-drive", "printer", "armchair", "cable", "car", "drone", "wrench", "package",
] as const

// ---------------------------------------------------------------------------
// Calendar dates. Always `YYYY-MM-DD` strings, never Date objects, so nothing
// shifts by a day when a browser and a Worker disagree about the time zone.
// ---------------------------------------------------------------------------

const pad = (n: number) => String(n).padStart(2, "0")
const daysInMonth = (year: number, month: number) => new Date(Date.UTC(year, month, 0)).getUTCDate()
const split = (iso: string) => iso.split("-").map(Number) as [number, number, number]

export function todayIn(timezone: string, now = new Date()): string {
  try {
    // en-CA formats as YYYY-MM-DD.
    return new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now)
  } catch {
    return now.toISOString().slice(0, 10)
  }
}

export function addDays(iso: string, days: number): string {
  const [y, m, d] = split(iso)
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10)
}

/** Adds months, clamping to the end of a shorter month (31 Jan + 1 = 28 Feb). */
export function addMonths(iso: string, months: number): string {
  const [y, m, d] = split(iso)
  const index = y * 12 + (m - 1) + months
  const year = Math.floor(index / 12)
  const month = (index % 12) + 1
  return `${year}-${pad(month)}-${pad(Math.min(d, daysInMonth(year, month)))}`
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
/** For text the Worker writes, which has no reader's locale to go by: `4 Mar`. */
export function shortDay(iso: string): string {
  const [, m, d] = split(iso)
  return `${d} ${MONTHS[m - 1]}`
}
export const shortRange = (from: string, to: string) => (from === to ? shortDay(from) : `${shortDay(from)} to ${shortDay(to)}`)

export function daysBetween(from: string, to: string): number {
  const [y1, m1, d1] = split(from)
  const [y2, m2, d2] = split(to)
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86_400_000)
}

function monthsBetween(from: string, to: string): number {
  const [y1, m1, d1] = split(from)
  const [y2, m2, d2] = split(to)
  return (y2 - y1) * 12 + (m2 - m1) - (d2 < d1 ? 1 : 0)
}

/**
 * The next date money leaves the account. Auto-renewing plans roll forward from
 * their anchor date on their own, so nobody has to edit them every month.
 * Counting from the anchor keeps a plan billed on the 31st from drifting.
 */
export function nextRenewal(anchor: string, cycle: Cycle, today: string, autoRenew = true): string {
  if (!autoRenew || anchor >= today) return anchor
  const step = CYCLE_MONTHS[cycle]
  let periods = Math.floor(Math.max(0, monthsBetween(anchor, today)) / step)
  let next = addMonths(anchor, periods * step)
  while (next < today) next = addMonths(anchor, ++periods * step)
  return next
}

export const monthlyCents = (cents: number, cycle: Cycle) => cents / CYCLE_MONTHS[cycle]
export const annualCents = (cents: number, cycle: Cycle) => (cents * 12) / CYCLE_MONTHS[cycle]

/** Straight-line depreciation to zero over the category's useful life. */
export function bookValueCents(
  priceCents: number | null, purchasedOn: string | null, usefulLifeMonths: number | null, today: string,
): number | null {
  if (priceCents == null) return null
  if (!purchasedOn || !usefulLifeMonths) return priceCents
  const age = Math.max(0, monthsBetween(purchasedOn, today))
  return Math.round(priceCents * Math.max(0, 1 - age / usefulLifeMonths))
}

/** `rates` maps a currency to units per 1 USD. Null means there is no rate to convert with. */
export function convertCents(cents: number, from: string, to: string, rates: Record<string, number>): number | null {
  if (from === to) return cents
  const a = rates[from]
  const b = rates[to]
  return a && b ? (cents / a) * b : null
}

/** Date-only ranges are inclusive at both ends. */
export const rangesOverlap = (aStart: string, aEnd: string, bStart: string, bEnd: string) => aStart <= bEnd && bStart <= aEnd

const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number]
/** WCAG relative luminance, from 0 for black to 1 for white. */
function luminance(hex: string): number {
  const [r, g, b] = channels(hex).map((c) => (c / 255 <= 0.04045 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4)) as [number, number, number]
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
/** Black or white text on this colour. White gets the benefit of the doubt, because that's what mid-tone brand colours are paired with. */
export const inkOn = (hex: string): "#ffffff" | "#0a0a0a" => (1.05 / (luminance(hex) + 0.05) >= 3.6 ? "#ffffff" : "#0a0a0a")
/** The same colour for a dark screen: navy or black would sink into the background, so those are lifted towards white. */
export function inTheDark(hex: string): string {
  let out = hex
  for (let mix = 0.1; luminance(out) < 0.13; mix += 0.1) out = `#${channels(hex).map((c) => Math.round(c + (255 - c) * mix).toString(16).padStart(2, "0")).join("")}`
  return out
}

/** Label codes: no vowels and no look-alikes, so they never spell words and can be typed by hand. */
export const CODE_ALPHABET = "23456789BCDFGHJKMNPQRSTVWXZ"
export const CODE_LENGTH = 9
export const normalizeCode = (raw: string) => raw.toUpperCase().replace(/[^A-Z0-9]/g, "")
/** On the drawings of a label at sign-up and under Branding. It's a character short, so no real label can ever have it. */
export const SAMPLE_CODE = "KEEP2026"
export const formatCode = (code: string) => code.replace(/(.{3})(?=.)/g, "$1-")

/** Pulls a label code out of whatever a scanner read: a Keep URL or the bare code. */
export function parseScan(text: string): string | null {
  const fromUrl = text.match(/\/s\/([a-z0-9-]+)/i)?.[1]
  const code = normalizeCode(fromUrl ?? text)
  return code === SAMPLE_CODE || (code.length === CODE_LENGTH && [...code].every((c) => CODE_ALPHABET.includes(c))) ? code : null
}
