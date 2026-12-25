import type { BookingStatus, Condition, Cycle, EquipmentStatus, MaintenanceStatus, Priority, RequestStatus, RequestType, SubscriptionStatus } from "@shared/domain"
import {
  Aperture, Archive, Armchair, ArrowUpRight, Ban, Cable, CalendarCheck, Camera, Car, Check, CircleCheck, CircleDot, CirclePause, Clock, Drone, HandHelping, HardDrive, Headphones,
  Laptop, Lightbulb, type LucideIcon, MessageSquare, Mic, Monitor, Package, Printer, Router, SearchX, ShoppingCart, Smartphone, Speaker, Tablet, TriangleAlert, Undo2, Video, Wrench,
} from "lucide-react"
import { Badge, type Tone } from "@/components/ui/display"
import { cn } from "./utils"

type Meta = { label: string; icon: LucideIcon; tone: Tone }

export const EQUIPMENT_STATUS: Record<EquipmentStatus, Meta> = {
  available: { label: "Available", icon: Check, tone: "good" },
  out: { label: "Out", icon: ArrowUpRight, tone: "info" },
  repair: { label: "In repair", icon: Wrench, tone: "warn" },
  lost: { label: "Lost", icon: SearchX, tone: "danger" },
  retired: { label: "Retired", icon: Archive, tone: "neutral" },
}
export const REQUEST_STATUS: Record<RequestStatus, Meta> = {
  open: { label: "Open", icon: CircleDot, tone: "info" },
  in_progress: { label: "In progress", icon: Clock, tone: "warn" },
  resolved: { label: "Resolved", icon: CircleCheck, tone: "good" },
  declined: { label: "Declined", icon: Ban, tone: "neutral" },
}
export const BOOKING_STATUS: Record<BookingStatus, Meta> = {
  booked: { label: "Booked", icon: CalendarCheck, tone: "info" },
  out: { label: "Out", icon: ArrowUpRight, tone: "warn" },
  returned: { label: "Returned", icon: Check, tone: "good" },
  cancelled: { label: "Cancelled", icon: Ban, tone: "neutral" },
}
export const MAINTENANCE_STATUS: Record<MaintenanceStatus, Meta> = {
  scheduled: { label: "Scheduled", icon: CalendarCheck, tone: "info" },
  in_progress: { label: "In repair", icon: Wrench, tone: "warn" },
  done: { label: "Done", icon: Check, tone: "good" },
}
export const SUBSCRIPTION_STATUS: Record<SubscriptionStatus, Meta> = {
  active: { label: "Active", icon: Check, tone: "good" },
  trial: { label: "Trial", icon: Clock, tone: "warn" },
  paused: { label: "Paused", icon: CirclePause, tone: "neutral" },
  cancelled: { label: "Cancelled", icon: Ban, tone: "neutral" },
}
/** `ask` is how the type reads as a button for the person filing it. */
export const REQUEST_TYPE: Record<RequestType, { label: string; ask: string; hint: string; icon: LucideIcon; placeholder: string }> = {
  issue: { label: "Problem", ask: "Report a problem", hint: "Broken, damaged or acting up", icon: TriangleAlert, placeholder: "Won't turn on" },
  service: { label: "Service", ask: "Ask for a service", hint: "Cleaning, updates or a check-up", icon: Wrench, placeholder: "Sensor needs a clean" },
  borrow: { label: "Borrow", ask: "Ask to borrow it", hint: "For a project or a few days", icon: HandHelping, placeholder: "Need it for Thursday's shoot" },
  return: { label: "Return", ask: "Hand it back", hint: "You're finished with it", icon: Undo2, placeholder: "Left it at reception" },
  purchase: { label: "Purchase", ask: "Ask to buy something", hint: "New equipment or a replacement", icon: ShoppingCart, placeholder: "Spare batteries for the FX3" },
  other: { label: "Other", ask: "Something else", hint: "A question or a note", icon: MessageSquare, placeholder: "Where does this live?" },
}
export const PRIORITY: Record<Priority, { label: string; className: string; bars: number }> = {
  low: { label: "Low", className: "text-muted-foreground", bars: 1 },
  normal: { label: "Normal", className: "text-muted-foreground", bars: 2 },
  high: { label: "High", className: "text-warn", bars: 3 },
  urgent: { label: "Urgent", className: "text-danger", bars: 4 },
}
export const CONDITION: Record<Condition, string> = { new: "New", good: "Good", fair: "Fair", poor: "Poor", broken: "Broken" }
export const CYCLE: Record<Cycle, { label: string; per: string }> = {
  monthly: { label: "Monthly", per: "month" }, quarterly: { label: "Quarterly", per: "quarter" }, annual: { label: "Yearly", per: "year" },
}

const StatusBadge = ({ meta, className }: { meta: Meta; className?: string }) => <Badge tone={meta.tone} icon={<meta.icon strokeWidth={2.5} />} className={className}>{meta.label}</Badge>
/** Something broken and back on the shelf is technically available, but nobody should pick it up thinking so. */
export const EquipmentStatusBadge = ({ status, condition, className }: { status: EquipmentStatus; condition?: Condition; className?: string }) =>
  <StatusBadge meta={status === "available" && condition === "broken" ? { label: "Broken", tone: "danger", icon: TriangleAlert } : EQUIPMENT_STATUS[status]} className={className} />
export const RequestStatusBadge = ({ status }: { status: RequestStatus }) => <StatusBadge meta={REQUEST_STATUS[status]} />
export const BookingStatusBadge = ({ status }: { status: BookingStatus }) => <StatusBadge meta={BOOKING_STATUS[status]} />
export const MaintenanceStatusBadge = ({ status }: { status: MaintenanceStatus }) => <StatusBadge meta={MAINTENANCE_STATUS[status]} />
export const SubscriptionStatusBadge = ({ status }: { status: SubscriptionStatus }) => <StatusBadge meta={SUBSCRIPTION_STATUS[status]} />

/** Signal bars: readable at a glance, and never by colour alone. */
export function PriorityIcon({ priority, className }: { priority: Priority; className?: string }) {
  const { label, bars, className: tone } = PRIORITY[priority]
  return (
    <svg viewBox="0 0 16 16" role="img" aria-label={`${label} priority`} className={cn("size-4 shrink-0", tone, className)}>
      <title>{label} priority</title>
      {[0, 1, 2, 3].map((i) => <rect key={i} x={1.5 + i * 3.5} y={11 - i * 3} width="2.5" height={3 + i * 3} rx="0.75" fill="currentColor" opacity={i < bars ? 1 : 0.25} />)}
    </svg>
  )
}

export const CATEGORY_ICON: Record<string, LucideIcon> = {
  laptop: Laptop, monitor: Monitor, smartphone: Smartphone, tablet: Tablet, camera: Camera, video: Video, aperture: Aperture, lightbulb: Lightbulb, mic: Mic,
  headphones: Headphones, speaker: Speaker, router: Router, "hard-drive": HardDrive, printer: Printer, armchair: Armchair, cable: Cable, car: Car, drone: Drone,
  wrench: Wrench, package: Package,
}
export function CategoryIcon({ icon, className }: { icon: string | undefined; className?: string }) {
  const Icon = CATEGORY_ICON[icon ?? "package"] ?? Package
  return <Icon className={className} aria-hidden />
}
