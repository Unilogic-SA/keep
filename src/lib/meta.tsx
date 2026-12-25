import type { BookingStatus, Condition, Cycle, EquipmentStatus, MaintenanceStatus, Priority, RequestStatus, RequestType, SubscriptionStatus } from "@shared/domain"
import {
  ApertureIcon, ArchiveIcon, ArmchairIcon, ArrowUpRightIcon, BanIcon, CableIcon, CalendarCheckIcon, CameraIcon, CarIcon, CheckIcon, CircleCheckIcon, CircleDotIcon, CirclePauseIcon,
  ClockIcon, DroneIcon, HandHelpingIcon, HardDriveIcon, HeadphonesIcon, LaptopIcon, LightbulbIcon, type LucideIcon, MessageSquareIcon, MicIcon, MonitorIcon, PackageIcon,
  PrinterIcon, RouterIcon, SearchXIcon, ShoppingCartIcon, SmartphoneIcon, SpeakerIcon, TabletIcon, TriangleAlertIcon, Undo2Icon, VideoIcon, WrenchIcon, UserCheckIcon,
} from "lucide-react"
import { cn } from "cn"
import { Badge } from "@/components/ui/badge"

type Tone = "good" | "info" | "warn" | "danger" | "neutral"

type Meta = { label: string; icon: LucideIcon; tone: Tone }

export const EQUIPMENT_STATUS: Record<EquipmentStatus, Meta> = {
  available: { label: "Available", icon: CheckIcon, tone: "good" },
  out: { label: "Assigned", icon: UserCheckIcon, tone: "info" },
  repair: { label: "In repair", icon: WrenchIcon, tone: "warn" },
  lost: { label: "Lost", icon: SearchXIcon, tone: "danger" },
  retired: { label: "Retired", icon: ArchiveIcon, tone: "neutral" },
}
export const REQUEST_STATUS: Record<RequestStatus, Meta> = {
  open: { label: "Open", icon: CircleDotIcon, tone: "info" },
  in_progress: { label: "In progress", icon: ClockIcon, tone: "warn" },
  resolved: { label: "Resolved", icon: CircleCheckIcon, tone: "good" },
  declined: { label: "Declined", icon: BanIcon, tone: "neutral" },
}
export const BOOKING_STATUS: Record<BookingStatus, Meta> = {
  booked: { label: "Booked", icon: CalendarCheckIcon, tone: "info" },
  out: { label: "Out", icon: ArrowUpRightIcon, tone: "warn" },
  returned: { label: "Returned", icon: CheckIcon, tone: "good" },
  cancelled: { label: "Cancelled", icon: BanIcon, tone: "neutral" },
}
export const MAINTENANCE_STATUS: Record<MaintenanceStatus, Meta> = {
  scheduled: { label: "Scheduled", icon: CalendarCheckIcon, tone: "info" },
  in_progress: { label: "In repair", icon: WrenchIcon, tone: "warn" },
  done: { label: "Done", icon: CheckIcon, tone: "good" },
}
export const SUBSCRIPTION_STATUS: Record<SubscriptionStatus, Meta> = {
  active: { label: "Active", icon: CheckIcon, tone: "good" },
  trial: { label: "Trial", icon: ClockIcon, tone: "warn" },
  paused: { label: "Paused", icon: CirclePauseIcon, tone: "neutral" },
  cancelled: { label: "Cancelled", icon: BanIcon, tone: "neutral" },
}
/** `ask` is how the type reads as a button for the person filing it. */
export const REQUEST_TYPE: Record<RequestType, { label: string; ask: string; hint: string; icon: LucideIcon; placeholder: string }> = {
  issue: { label: "Problem", ask: "Report a problem", hint: "Broken, damaged or acting up", icon: TriangleAlertIcon, placeholder: "Won't turn on" },
  service: { label: "Service", ask: "Ask for a service", hint: "Cleaning, updates or a check-up", icon: WrenchIcon, placeholder: "Sensor needs a clean" },
  borrow: { label: "Borrow", ask: "Ask to borrow it", hint: "For a project or a few days", icon: HandHelpingIcon, placeholder: "Need it for Thursday's shoot" },
  return: { label: "Return", ask: "Hand it back", hint: "You're finished with it", icon: Undo2Icon, placeholder: "Left it at reception" },
  purchase: { label: "Purchase", ask: "Ask to buy something", hint: "Something new or a replacement", icon: ShoppingCartIcon, placeholder: "Spare batteries for the FX3" },
  other: { label: "Other", ask: "Something else", hint: "A question or a note", icon: MessageSquareIcon, placeholder: "Where does this live?" },
}
export const PRIORITY: Record<Priority, { label: string; className: string; bars: number }> = {
  low: { label: "Low", className: "text-muted-foreground", bars: 1 },
  normal: { label: "Normal", className: "text-muted-foreground", bars: 2 },
  high: { label: "High", className: "text-warning", bars: 3 },
  urgent: { label: "Urgent", className: "text-destructive", bars: 4 },
}
export const CONDITION: Record<Condition, string> = { new: "New", good: "Good", fair: "Fair", poor: "Poor", broken: "Broken" }
export const CYCLE: Record<Cycle, { label: string; per: string }> = {
  monthly: { label: "Monthly", per: "month" }, quarterly: { label: "Quarterly", per: "quarter" }, annual: { label: "Yearly", per: "year" },
}

const TONE: Record<Tone, string> = { good: "text-success", info: "text-info", warn: "text-warning", danger: "text-destructive", neutral: "text-muted-foreground" }
/** Quiet by design: the icon carries the colour, and only something wrong fills the whole badge. */
export const StatusBadge = ({ meta: { icon: Icon, label, tone }, className }: { meta: Meta; className?: string }) => (
  <Badge variant={tone === "danger" ? "destructive" : "outline"} className={cn("px-1.5", tone !== "danger" && "text-muted-foreground", className)}><Icon className={TONE[tone]} />{label}</Badge>
)
/** With someone for good, with someone for a while, or late: three different things that are all "out". */
export function AssetStatusBadge({ status, condition, dueOn, today, className }: { status: EquipmentStatus; condition?: Condition; dueOn?: string | null; today?: string; className?: string }) {
  // Something broken and back on the shelf is technically available, but nobody should pick it up thinking so.
  const meta: Meta = status === "available" && condition === "broken" ? { label: "Broken", tone: "danger", icon: TriangleAlertIcon }
    : status !== "out" || !dueOn ? EQUIPMENT_STATUS[status]
    : today && dueOn < today ? { label: "Overdue", tone: "danger", icon: ClockIcon } : { label: "On loan", tone: "warn", icon: ClockIcon }
  return <StatusBadge meta={meta} className={className} />
}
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
  laptop: LaptopIcon, monitor: MonitorIcon, smartphone: SmartphoneIcon, tablet: TabletIcon, camera: CameraIcon, video: VideoIcon, aperture: ApertureIcon, lightbulb: LightbulbIcon, mic: MicIcon,
  headphones: HeadphonesIcon, speaker: SpeakerIcon, router: RouterIcon, "hard-drive": HardDriveIcon, printer: PrinterIcon, armchair: ArmchairIcon, cable: CableIcon, car: CarIcon, drone: DroneIcon,
  wrench: WrenchIcon, package: PackageIcon,
}
export function CategoryIcon({ icon, className }: { icon: string | undefined; className?: string }) {
  const Icon = CATEGORY_ICON[icon ?? "package"] ?? PackageIcon
  return <Icon className={className} aria-hidden />
}
