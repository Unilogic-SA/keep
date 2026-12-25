/** Shapes the API returns. Handlers check themselves against these with `satisfies`. */
import type {
  BookingStatus, Condition, Cycle, EquipmentStatus, MaintenanceStatus, Priority, RequestStatus, RequestType, Role, SubscriptionStatus,
} from "./domain.ts"
import type { OrgSettings } from "./schemas.ts"

export type Me = {
  user: { id: string; name: string; email: string; createdAt: number }
  member: { id: string; name: string; role: Role; title: string | null; team: string | null; notifyEmail: boolean } | null
  org: {
    id: string; name: string; logoFileId: string | null; currency: string; timezone: string; assetPrefix: string
    settings: OrgSettings; createdAt: number
  } | null
  workspaces: { id: string; name: string; logoFileId: string | null; role: Role }[]
  unread: number
  openRequests: number
  emailEnabled: boolean
}
export type SessionInfo = { id: string; userAgent: string | null; createdAt: number; lastSeenAt: number; current: boolean }
export type InviteInfo = { workspace: string; name: string; email: string; role: Role; hasAccount: boolean; signedInAs: string | null; logo: boolean; accent: string }

export type Category = {
  id: string; kind: "equipment" | "subscription"; name: string; icon: string; usefulLifeMonths: number | null; sort: number
}
export type Location = { id: string; name: string; notes: string | null }
export type MemberRef = { id: string; name: string; team: string | null; active: boolean; role: Role; hasAccount: boolean }
export type Kit = { id: string; name: string; notes: string | null; createdAt: number }
/** Small lookup lists that nearly every screen needs. */
export type Catalog = { categories: Category[]; locations: Location[]; members: MemberRef[]; kits: Kit[] }

export type EquipmentRow = {
  id: string; assetTag: string; name: string; brand: string | null; model: string | null; serial: string | null
  categoryId: string | null; locationId: string | null; kitId: string | null
  status: EquipmentStatus; condition: Condition; holderId: string | null; dueOn: string | null
  /** Money and paperwork fields are null for people who can't see costs. */
  purchasedOn: string | null; priceCents: number | null; warrantyUntil: string | null; nextServiceOn: string | null
  photoFileId: string | null; code: string | null; createdAt: number; updatedAt: number; lastSeenAt: number | null
}
export type FileInfo = { id: string; name: string; mime: string; size: number; role: "photo" | "document" | "logo"; createdAt: number }
export type ActivityEntry = {
  id: string; actorName: string; entityType: string; entityId: string; entityName: string; action: string
  data: Record<string, unknown> | null; createdAt: number
}
export type CheckoutInfo = {
  id: string; equipmentId: string; equipmentName: string; memberId: string | null; memberName: string; project: string | null
  note: string | null; outAt: number; dueOn: string | null; returnedAt: number | null; returnCondition: Condition | null; returnNote: string | null
}
export type EquipmentDetail = EquipmentRow & {
  vendor: string | null; receiptUrl: string | null; serviceIntervalMonths: number | null; notes: string | null
  checkouts: CheckoutInfo[]; maintenance: MaintenanceInfo[]; requests: RequestRow[]; bookings: BookingInfo[]
  files: FileInfo[]; activity: ActivityEntry[]
}
/** Why an item can't be used across a date range. */
export type Conflict = { equipmentId: string; equipmentName: string; reason: string; bookingId: string | null }

export type BookingInfo = {
  id: string; title: string; memberId: string | null; startsOn: string; endsOn: string; status: BookingStatus; notes: string | null
  createdAt: number; equipmentIds: string[]
}

export type MaintenanceInfo = {
  id: string; equipmentId: string; equipmentName: string; assetTag: string; requestId: string | null; title: string
  status: MaintenanceStatus; dueOn: string | null; vendor: string | null; costCents: number | null; notes: string | null
  startedAt: number | null; completedAt: number | null; createdAt: number
}

export type RequestRow = {
  id: string; number: number; type: RequestType; status: RequestStatus; priority: Priority; title: string
  equipmentId: string | null; equipmentName: string | null; requesterId: string | null; requesterName: string
  assigneeId: string | null; viaLabel: boolean; createdAt: number; updatedAt: number
}
export type RequestComment = { id: string; memberId: string | null; authorName: string; body: string; internal: boolean; createdAt: number }
export type RequestDetail = RequestRow & {
  body: string; requesterEmail: string | null; neededFrom: string | null; neededTo: string | null; trackToken: string; closedAt: number | null
  equipment: { id: string; name: string; assetTag: string; status: EquipmentStatus; photoFileId: string | null; holderId: string | null } | null
  comments: RequestComment[]; files: FileInfo[]; activity: ActivityEntry[]
}

export type SubscriptionRow = {
  id: string; name: string; url: string | null; categoryId: string | null; costCents: number; currency: string; cycle: Cycle
  renewsOn: string; autoRenew: boolean; status: SubscriptionStatus; ownerId: string | null; team: string | null; seats: number | null
  paymentMethod: string | null; notes: string | null; memberIds: string[]; createdAt: number; updatedAt: number
}
/** `rates` is units per 1 USD, with the workspace's manual overrides already applied. */
export type Fx = { rates: Record<string, number>; updatedAt: number | null }
export type SubscriptionList = { subscriptions: SubscriptionRow[]; fx: Fx }
export type SubscriptionDetail = { files: FileInfo[]; activity: ActivityEntry[] }

export type AuditRow = {
  id: string; name: string; scope: string; startedBy: string | null; createdAt: number; completedAt: number | null
  expected: number; found: number; extra: number
}
export type AuditItem = {
  equipmentId: string; name: string; assetTag: string; status: EquipmentStatus; holderId: string | null; locationId: string | null
  expected: boolean; scannedAt: number | null; scannedBy: string | null
}
export type AuditDetail = AuditRow & { items: AuditItem[] }
export type AuditScanResult = { equipmentId: string; name: string; assetTag: string; outcome: "found" | "already" | "extra" }

export type PersonRow = {
  id: string; name: string; email: string | null; title: string | null; team: string | null; role: Role; active: boolean
  access: "active" | "invited" | "none"; phone: string | null; startedOn: string | null; createdAt: number
  /** Everything with them, of which `lent` has a return date. The rest is theirs to keep. */
  holding: number; lent: number; overdue: number; seats: number; valueCents: number
  /** Their most valuable few items, by name. */
  preview: string[]
}
export type PersonDetail = PersonRow & {
  equipment: EquipmentRow[]; subscriptions: { id: string; name: string; status: SubscriptionStatus }[]; history: CheckoutInfo[]; requests: RequestRow[]; bookings: BookingInfo[]
}

export type NotificationInfo = {
  id: string; kind: string; title: string; body: string; link: string; readAt: number | null; createdAt: number
}

export type AttentionItem = {
  kind: "overdue" | "starter" | "renewal" | "warranty" | "service" | "request" | "trial"
  id: string; title: string; detail: string; date: string | null; link: string
}
export type Holder = { id: string; name: string; title: string | null; team: string | null; holding: number; overdue: number; valueCents: number; preview: string[] }
export type Dashboard = {
  counts: Record<EquipmentStatus, number>
  /** Of the available items, how many are marked broken. */
  brokenOnShelf: number
  /** Of the items out, how many must come back. The others belong with their person. */
  lent: number
  /** Managers and up: who the equipment is with. */
  people: { total: number; equipped: number; holders: Holder[] } | null
  mine: { equipment: EquipmentRow[]; requests: RequestRow[]; bookings: BookingInfo[] }
  attention: AttentionItem[]
  upcomingBookings: BookingInfo[]
  activity: ActivityEntry[]
  /** Managers and up. */
  value: { purchaseCents: number; bookCents: number; byCategory: { name: string; cents: number; count: number }[] } | null
  /** Admins and up. */
  spend: {
    monthlyCents: number; annualCents: number; active: number; unconverted: string[]
    byCategory: { name: string; cents: number }[]; months: { month: string; cents: number }[]
  } | null
}

export type ScanResult = { code: string; equipmentId: string | null }
export type PublicTag = {
  workspace: string; logo: boolean; foundMessage: string; acceptsRequests: boolean; accent: string
  contact: { phone: string; email: string; website: string }
  /** Null when the label hasn't been put on anything yet. */
  item: { name: string; assetTag: string; icon: string; category: string | null; status: EquipmentStatus; hasPhoto: boolean } | null
}
export type PublicRequest = {
  workspace: string; logo: boolean; accent: string; number: number; title: string; body: string; status: RequestStatus; type: RequestType; item: string | null
  createdAt: number; comments: { authorName: string; body: string; createdAt: number; mine: boolean }[]
}
