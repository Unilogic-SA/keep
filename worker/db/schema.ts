import { sql } from "drizzle-orm"
import { index, integer, primaryKey, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core"
import type {
  BookingStatus, Condition, Cycle, EquipmentStatus, MaintenanceStatus, Priority, RequestStatus, RequestType, Role, SubscriptionStatus,
} from "../../shared/domain.ts"
import type { OrgSettings } from "../../shared/schemas.ts"

// Conventions: ids are random strings, timestamps are epoch milliseconds, calendar
// dates are `YYYY-MM-DD` text and money is integer cents in the row's currency.
const pk = () => text("id").primaryKey()
const createdAt = () => integer("created_at").notNull()
const orgId = () => text("org_id").notNull().references(() => orgs.id, { onDelete: "cascade" })

export const meta = sqliteTable("app_meta", { key: text("key").primaryKey(), value: text("value").notNull() })

// --- Identity ---------------------------------------------------------------

export const users = sqliteTable("users", {
  id: pk(),
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  passwordHash: text("password_hash").notNull(),
  createdAt: createdAt(),
})

export const sessions = sqliteTable("sessions", {
  /** SHA-256 of the cookie value, so a leaked database can't be replayed as live sessions. */
  id: pk(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  orgId: text("org_id").references(() => orgs.id, { onDelete: "set null" }),
  userAgent: text("user_agent"),
  createdAt: createdAt(),
  lastSeenAt: integer("last_seen_at").notNull(),
  expiresAt: integer("expires_at").notNull(),
}, (t) => [index("sessions_user").on(t.userId), index("sessions_expiry").on(t.expiresAt)])

export const passwordResets = sqliteTable("password_resets", {
  id: pk(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  expiresAt: integer("expires_at").notNull(),
}, (t) => [index("password_resets_user").on(t.userId)])

// --- Workspace --------------------------------------------------------------

export const orgs = sqliteTable("orgs", {
  id: pk(),
  name: text("name").notNull(),
  logoFileId: text("logo_file_id"),
  currency: text("currency").notNull(),
  timezone: text("timezone").notNull(),
  assetPrefix: text("asset_prefix").notNull(),
  nextAssetNo: integer("next_asset_no").notNull().default(1),
  nextRequestNo: integer("next_request_no").notNull().default(1),
  settings: text("settings", { mode: "json" }).$type<Partial<OrgSettings>>().notNull(),
  createdAt: createdAt(),
})

/** Everyone the workspace deals with. `userId` is set once they can sign in; freelancers may never need to. */
export const members = sqliteTable("members", {
  id: pk(),
  orgId: orgId(),
  userId: text("user_id").references(() => users.id, { onDelete: "set null" }),
  name: text("name").notNull(),
  email: text("email"),
  title: text("title"),
  team: text("team"),
  phone: text("phone"),
  startedOn: text("started_on"),
  role: text("role").$type<Role>().notNull().default("member"),
  active: integer("active", { mode: "boolean" }).notNull().default(true),
  notifyEmail: integer("notify_email", { mode: "boolean" }).notNull().default(true),
  inviteHash: text("invite_hash"),
  inviteExpiresAt: integer("invite_expires_at"),
  createdAt: createdAt(),
}, (t) => [
  uniqueIndex("members_org_user").on(t.orgId, t.userId),
  uniqueIndex("members_org_email").on(t.orgId, t.email),
  uniqueIndex("members_invite").on(t.inviteHash),
  index("members_user").on(t.userId),
])

export const categories = sqliteTable("categories", {
  id: pk(),
  orgId: orgId(),
  kind: text("kind").$type<"equipment" | "subscription">().notNull(),
  name: text("name").notNull(),
  icon: text("icon").notNull().default("package"),
  usefulLifeMonths: integer("useful_life_months"),
  sort: integer("sort").notNull().default(0),
}, (t) => [uniqueIndex("categories_name").on(t.orgId, t.kind, sql`lower(${t.name})`)])

export const locations = sqliteTable("locations", {
  id: pk(),
  orgId: orgId(),
  name: text("name").notNull(),
  notes: text("notes"),
}, (t) => [uniqueIndex("locations_name").on(t.orgId, sql`lower(${t.name})`)])

// --- Equipment --------------------------------------------------------------

export const kits = sqliteTable("kits", {
  id: pk(),
  orgId: orgId(),
  name: text("name").notNull(),
  notes: text("notes"),
  createdAt: createdAt(),
}, (t) => [index("kits_org").on(t.orgId)])

export const equipment = sqliteTable("equipment", {
  id: pk(),
  orgId: orgId(),
  assetTag: text("asset_tag").notNull(),
  name: text("name").notNull(),
  brand: text("brand"),
  model: text("model"),
  serial: text("serial"),
  categoryId: text("category_id").references(() => categories.id, { onDelete: "set null" }),
  locationId: text("location_id").references(() => locations.id, { onDelete: "set null" }),
  kitId: text("kit_id").references(() => kits.id, { onDelete: "set null" }),
  status: text("status").$type<EquipmentStatus>().notNull().default("available"),
  condition: text("condition").$type<Condition>().notNull().default("good"),
  // Copied from the open checkout so the list never needs a join per row.
  holderId: text("holder_id").references(() => members.id, { onDelete: "set null" }),
  dueOn: text("due_on"),
  purchasedOn: text("purchased_on"),
  priceCents: integer("price_cents"),
  vendor: text("vendor"),
  receiptUrl: text("receipt_url"),
  warrantyUntil: text("warranty_until"),
  serviceIntervalMonths: integer("service_interval_months"),
  nextServiceOn: text("next_service_on"),
  photoFileId: text("photo_file_id"),
  notes: text("notes"),
  lastSeenAt: integer("last_seen_at"),
  createdAt: createdAt(),
  updatedAt: integer("updated_at").notNull(),
}, (t) => [
  uniqueIndex("equipment_tag").on(t.orgId, t.assetTag),
  index("equipment_org").on(t.orgId, t.createdAt),
  index("equipment_holder").on(t.holderId),
  index("equipment_kit").on(t.kitId),
  index("equipment_category").on(t.categoryId),
  index("equipment_location").on(t.locationId),
])

/** Printed labels. A label can exist before the item it ends up on, and an item can be relabelled. */
export const tags = sqliteTable("tags", {
  code: text("code").primaryKey(),
  orgId: orgId(),
  equipmentId: text("equipment_id").references(() => equipment.id, { onDelete: "cascade" }),
  createdAt: createdAt(),
}, (t) => [index("tags_org").on(t.orgId), index("tags_equipment").on(t.equipmentId)])

export const checkouts = sqliteTable("checkouts", {
  id: pk(),
  orgId: orgId(),
  equipmentId: text("equipment_id").notNull().references(() => equipment.id, { onDelete: "cascade" }),
  memberId: text("member_id").references(() => members.id, { onDelete: "set null" }),
  memberName: text("member_name").notNull(),
  bookingId: text("booking_id").references(() => bookings.id, { onDelete: "set null" }),
  project: text("project"),
  note: text("note"),
  outAt: integer("out_at").notNull(),
  dueOn: text("due_on"),
  returnedAt: integer("returned_at"),
  returnCondition: text("return_condition").$type<Condition>(),
  returnNote: text("return_note"),
}, (t) => [
  // The database itself guarantees an item is never out to two people at once.
  uniqueIndex("checkouts_open").on(t.equipmentId).where(sql`returned_at is null`),
  index("checkouts_equipment").on(t.equipmentId, t.outAt),
  index("checkouts_member").on(t.memberId),
  index("checkouts_booking").on(t.bookingId),
])

export const bookings = sqliteTable("bookings", {
  id: pk(),
  orgId: orgId(),
  title: text("title").notNull(),
  memberId: text("member_id").references(() => members.id, { onDelete: "set null" }),
  startsOn: text("starts_on").notNull(),
  endsOn: text("ends_on").notNull(),
  status: text("status").$type<BookingStatus>().notNull().default("booked"),
  notes: text("notes"),
  createdBy: text("created_by").references(() => members.id, { onDelete: "set null" }),
  createdAt: createdAt(),
}, (t) => [index("bookings_org").on(t.orgId, t.startsOn), index("bookings_member").on(t.memberId)])

export const bookingItems = sqliteTable("booking_items", {
  bookingId: text("booking_id").notNull().references(() => bookings.id, { onDelete: "cascade" }),
  equipmentId: text("equipment_id").notNull().references(() => equipment.id, { onDelete: "cascade" }),
}, (t) => [primaryKey({ columns: [t.bookingId, t.equipmentId] }), index("booking_items_equipment").on(t.equipmentId)])

export const maintenance = sqliteTable("maintenance", {
  id: pk(),
  orgId: orgId(),
  equipmentId: text("equipment_id").notNull().references(() => equipment.id, { onDelete: "cascade" }),
  requestId: text("request_id").references(() => requests.id, { onDelete: "set null" }),
  title: text("title").notNull(),
  status: text("status").$type<MaintenanceStatus>().notNull().default("scheduled"),
  dueOn: text("due_on"),
  vendor: text("vendor"),
  costCents: integer("cost_cents"),
  notes: text("notes"),
  startedAt: integer("started_at"),
  completedAt: integer("completed_at"),
  createdAt: createdAt(),
}, (t) => [index("maintenance_org").on(t.orgId, t.status), index("maintenance_equipment").on(t.equipmentId)])

// --- Requests ---------------------------------------------------------------

export const requests = sqliteTable("requests", {
  id: pk(),
  orgId: orgId(),
  number: integer("number").notNull(),
  type: text("type").$type<RequestType>().notNull(),
  status: text("status").$type<RequestStatus>().notNull().default("open"),
  priority: text("priority").$type<Priority>().notNull().default("normal"),
  title: text("title").notNull(),
  body: text("body").notNull().default(""),
  equipmentId: text("equipment_id").references(() => equipment.id, { onDelete: "set null" }),
  requesterId: text("requester_id").references(() => members.id, { onDelete: "set null" }),
  requesterName: text("requester_name").notNull(),
  requesterEmail: text("requester_email"),
  assigneeId: text("assignee_id").references(() => members.id, { onDelete: "set null" }),
  neededFrom: text("needed_from"),
  neededTo: text("needed_to"),
  /** Lets someone without an account follow their own request. Unguessable, and grants nothing else. */
  trackToken: text("track_token").notNull().unique(),
  viaLabel: integer("via_label", { mode: "boolean" }).notNull().default(false),
  closedAt: integer("closed_at"),
  createdAt: createdAt(),
  updatedAt: integer("updated_at").notNull(),
}, (t) => [
  uniqueIndex("requests_number").on(t.orgId, t.number),
  index("requests_org").on(t.orgId, t.status, t.updatedAt),
  index("requests_equipment").on(t.equipmentId),
  index("requests_requester").on(t.requesterId),
])

export const requestComments = sqliteTable("request_comments", {
  id: pk(),
  requestId: text("request_id").notNull().references(() => requests.id, { onDelete: "cascade" }),
  memberId: text("member_id").references(() => members.id, { onDelete: "set null" }),
  authorName: text("author_name").notNull(),
  body: text("body").notNull(),
  internal: integer("internal", { mode: "boolean" }).notNull().default(false),
  createdAt: createdAt(),
}, (t) => [index("request_comments_request").on(t.requestId, t.createdAt)])

// --- Subscriptions ----------------------------------------------------------

export const subscriptions = sqliteTable("subscriptions", {
  id: pk(),
  orgId: orgId(),
  name: text("name").notNull(),
  url: text("url"),
  categoryId: text("category_id").references(() => categories.id, { onDelete: "set null" }),
  costCents: integer("cost_cents").notNull(),
  currency: text("currency").notNull(),
  cycle: text("cycle").$type<Cycle>().notNull(),
  /** Any one billing date. Later renewals are worked out from it; see `nextRenewal`. */
  renewsOn: text("renews_on").notNull(),
  autoRenew: integer("auto_renew", { mode: "boolean" }).notNull().default(true),
  status: text("status").$type<SubscriptionStatus>().notNull().default("active"),
  ownerId: text("owner_id").references(() => members.id, { onDelete: "set null" }),
  team: text("team"),
  seats: integer("seats"),
  paymentMethod: text("payment_method"),
  notes: text("notes"),
  createdAt: createdAt(),
  updatedAt: integer("updated_at").notNull(),
}, (t) => [index("subscriptions_org").on(t.orgId)])

export const subscriptionSeats = sqliteTable("subscription_seats", {
  subscriptionId: text("subscription_id").notNull().references(() => subscriptions.id, { onDelete: "cascade" }),
  memberId: text("member_id").notNull().references(() => members.id, { onDelete: "cascade" }),
}, (t) => [primaryKey({ columns: [t.subscriptionId, t.memberId] }), index("subscription_seats_member").on(t.memberId)])

export const fxRates = sqliteTable("fx_rates", {
  currency: text("currency").primaryKey(),
  perUsd: text("per_usd").notNull(),
  updatedAt: integer("updated_at").notNull(),
})

// --- Stocktakes -------------------------------------------------------------

export const audits = sqliteTable("audits", {
  id: pk(),
  orgId: orgId(),
  name: text("name").notNull(),
  scope: text("scope").notNull(),
  startedBy: text("started_by").references(() => members.id, { onDelete: "set null" }),
  createdAt: createdAt(),
  completedAt: integer("completed_at"),
}, (t) => [index("audits_org").on(t.orgId, t.createdAt)])

export const auditItems = sqliteTable("audit_items", {
  auditId: text("audit_id").notNull().references(() => audits.id, { onDelete: "cascade" }),
  equipmentId: text("equipment_id").notNull().references(() => equipment.id, { onDelete: "cascade" }),
  /** False when an item was scanned that this stocktake didn't expect to find. */
  expected: integer("expected", { mode: "boolean" }).notNull().default(true),
  scannedAt: integer("scanned_at"),
  scannedBy: text("scanned_by"),
}, (t) => [primaryKey({ columns: [t.auditId, t.equipmentId] }), index("audit_items_equipment").on(t.equipmentId)])

// --- Cross-cutting ----------------------------------------------------------

export type EntityType = "equipment" | "subscription" | "request" | "person" | "booking" | "audit" | "workspace" | "kit"

export const files = sqliteTable("files", {
  id: pk(),
  orgId: orgId(),
  entityType: text("entity_type").$type<EntityType>().notNull(),
  entityId: text("entity_id").notNull(),
  role: text("role").$type<"photo" | "document" | "logo">().notNull(),
  name: text("name").notNull(),
  mime: text("mime").notNull(),
  size: integer("size").notNull(),
  uploadedBy: text("uploaded_by"),
  createdAt: createdAt(),
}, (t) => [index("files_entity").on(t.orgId, t.entityType, t.entityId)])

export const activity = sqliteTable("activity", {
  id: pk(),
  orgId: orgId(),
  actorName: text("actor_name").notNull(),
  entityType: text("entity_type").$type<EntityType>().notNull(),
  entityId: text("entity_id").notNull(),
  entityName: text("entity_name").notNull(),
  action: text("action").notNull(),
  data: text("data", { mode: "json" }).$type<Record<string, unknown>>(),
  createdAt: createdAt(),
}, (t) => [index("activity_org").on(t.orgId, t.createdAt), index("activity_entity").on(t.entityType, t.entityId, t.createdAt)])

export const notifications = sqliteTable("notifications", {
  id: pk(),
  orgId: orgId(),
  memberId: text("member_id").notNull().references(() => members.id, { onDelete: "cascade" }),
  kind: text("kind").notNull(),
  title: text("title").notNull(),
  body: text("body").notNull().default(""),
  link: text("link").notNull(),
  readAt: integer("read_at"),
  createdAt: createdAt(),
  /** Stops the daily reminder job from repeating itself. */
  dedupeKey: text("dedupe_key"),
}, (t) => [index("notifications_member").on(t.memberId, t.createdAt), uniqueIndex("notifications_dedupe").on(t.memberId, t.dedupeKey)])
