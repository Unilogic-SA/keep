/** Request bodies. The client validates forms with these; the Worker never trusts that it did. */
import * as z from "zod"
import {
  CATEGORY_ICONS, CONDITIONS, CURRENCIES, CYCLES, EQUIPMENT_STATUSES, PRIORITIES, REQUEST_STATUSES, REQUEST_TYPES, ROLES,
  SUBSCRIPTION_STATUSES,
} from "./domain.ts"

const text = (max: number, label = "This") => z.string().trim().min(1, `${label} is required`).max(max, `Keep it under ${max} characters`)
/** Optional text: blank and missing both become null. */
const optional = (max: number) => z.string().trim().max(max, `Keep it under ${max} characters`).nullish().transform((v) => v || null)
const id = z.string().min(1).max(40)
const optionalId = id.or(z.literal("")).nullish().transform((v) => v || null)
export const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Enter a valid date").refine((v) => {
  const d = new Date(`${v}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(v)
}, "Enter a valid date")
const optionalDate = isoDate.or(z.literal("")).nullish().transform((v) => v || null)
const cents = z.number({ error: "Enter an amount" }).int().min(0, "Can't be negative").max(100_000_000_000, "That amount is too large")
const optionalCents = cents.nullish().transform((v) => v ?? null)
const optionalUrl = z.string().trim().max(500).nullish().transform((v) => v || null)
  .refine((v) => v === null || /^https?:\/\/[^\s]+$/i.test(v), "Start with http:// or https://")
const email = z.string().trim().toLowerCase().max(200).pipe(z.email("Enter a valid email address"))
const optionalEmail = email.or(z.literal("")).nullish().transform((v) => v || null)
const password = z.string().min(10, "Use at least 10 characters").max(200, "Use fewer than 200 characters")
const ids = z.array(id).min(1, "Choose at least one asset").max(500, "Work on up to 500 assets at a time")
const currency = z.enum(CURRENCIES)

export const signupSchema = z.object({
  name: text(80, "Your name"), email, password, workspace: text(60, "Workspace name"),
  currency: currency.default("ZAR"), timezone: z.string().max(60).default("UTC"),
})
export const loginSchema = z.object({ email, password: z.string().min(1, "Enter your password").max(200) })
export const forgotSchema = z.object({ email })
export const resetSchema = z.object({ token: z.string().min(20).max(100), password })
export const acceptInviteSchema = z.object({ name: z.string().trim().max(80).optional(), password: z.string().max(200).optional() })
export const changePasswordSchema = z.object({ current: z.string().min(1, "Enter your current password").max(200), password })
/** What the browser sends in place of a password. See shared/password.ts. */
const stretched = z.string().regex(/^[0-9a-f]{64}$/, "Reload the page and try again")
export const signupRequest = signupSchema.extend({ password: stretched })
export const loginRequest = loginSchema.extend({ password: stretched })
export const resetRequest = resetSchema.extend({ password: stretched })
export const acceptInviteRequest = acceptInviteSchema.extend({ password: stretched.optional() })
export const changePasswordRequest = z.object({ current: stretched, password: stretched })
export const profileSchema = z.object({ name: text(80, "Your name"), notifyEmail: z.boolean() })
export const workspaceCreateSchema = signupSchema.pick({ workspace: true, currency: true, timezone: true })

/** `#rrggbb`, or empty for Keep's own look. */
const accent = z.string().trim().toLowerCase().regex(/^(#[0-9a-f]{6})?$/, "Use a colour like #2563eb")

export const orgSettingsSchema = z.object({
  /** The workspace's own colour, used wherever its people and visitors see Keep. */
  accent,
  /** Who the company is on paper. Heads the handover forms people sign. */
  legalName: z.string().trim().max(120), registration: z.string().trim().max(60), address: z.string().trim().max(400),
  /** Also offered to a stranger who scans a label, so they can get in touch. */
  phone: z.string().trim().max(40), email: email.or(z.literal("")),
  website: z.string().trim().max(200).refine((v) => !v || /^https?:\/\/[^\s]+$/i.test(v), "Start with http:// or https://"),
  /** Anyone who scans a label can file a request without signing in. */
  publicRequests: z.boolean(),
  /** Members can check available items out to themselves. */
  selfCheckout: z.boolean(),
  /** Shown to a stranger who scans a label, e.g. "If found, call reception on ...". */
  foundMessage: z.string().trim().max(200),
  /** Days before a renewal that admins are reminded. */
  renewalNoticeDays: z.number().int().min(1).max(90),
  /** Manual exchange rates to the workspace currency. They win over the daily feed. */
  fxOverrides: z.record(z.string().length(3), z.number().positive().max(1_000_000)),
})
export type OrgSettings = z.infer<typeof orgSettingsSchema>
export const DEFAULT_ORG_SETTINGS: OrgSettings = {
  accent: "", legalName: "", registration: "", address: "", phone: "", email: "", website: "",
  publicRequests: true, selfCheckout: true, foundMessage: "", renewalNoticeDays: 14, fxOverrides: {},
}
export const orgUpdateSchema = z.object({
  name: text(60, "Workspace name"), currency, timezone: z.string().min(1).max(60),
  assetPrefix: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{1,6}$/, "Use 1 to 6 letters or numbers"),
  /** Only the settings that are sent change, so two people can save different pages at once. */
  settings: orgSettingsSchema.partial(),
})

export const categorySchema = z.object({
  kind: z.enum(["equipment", "subscription"]), name: text(40, "Name"), icon: z.enum(CATEGORY_ICONS).default("package"),
  usefulLifeMonths: z.number().int().min(1).max(600).nullish().transform((v) => v ?? null),
})
export const locationSchema = z.object({ name: text(60, "Name"), notes: optional(200) })

const equipmentFields = {
  name: text(120, "Name"), brand: optional(80), model: optional(80), serial: optional(100), assetTag: optional(30),
  categoryId: optionalId, locationId: optionalId, condition: z.enum(CONDITIONS).default("good"),
  purchasedOn: optionalDate, priceCents: optionalCents, vendor: optional(100), receiptUrl: optionalUrl,
  warrantyUntil: optionalDate, serviceIntervalMonths: z.number().int().min(1).max(120).nullish().transform((v) => v ?? null),
  nextServiceOn: optionalDate, notes: optional(4000),
}
export const equipmentCreateSchema = z.object({ ...equipmentFields, /** Give it to someone straight away. */ holderId: optionalId, quantity: z.number().int().min(1).max(100).default(1) })
export const equipmentUpdateSchema = z.object(equipmentFields)
export const checkoutSchema = z.object({
  ids, memberId: id, dueOn: optionalDate, project: optional(100), note: optional(500),
  /** Go ahead even though somebody has booked one of the items. Managers only. */
  override: z.boolean().default(false),
  /** Move items that are with someone else directly to this person. Managers only. */
  move: z.boolean().default(false),
})
export const dueSchema = z.object({ ids, dueOn: optionalDate })
export const returnSchema = z.object({
  ids, condition: z.enum(CONDITIONS).nullish(), locationId: optionalId, note: optional(500),
})
export const equipmentBulkSchema = z.object({
  ids, status: z.enum(EQUIPMENT_STATUSES).exclude(["out"]).optional(), categoryId: id.optional(), locationId: id.optional(),
})
export const idsSchema = z.object({ ids })
export const importSchema = z.object({
  rows: z.array(z.object({
    name: text(120, "Name"), brand: optional(80), model: optional(80), serial: optional(100), assetTag: optional(30),
    category: optional(40), location: optional(60), condition: z.enum(CONDITIONS).default("good"), purchasedOn: optionalDate,
    priceCents: optionalCents, vendor: optional(100), warrantyUntil: optionalDate, notes: optional(4000),
    /** A name or an email address. */
    assignedTo: optional(200),
  })).min(1).max(500),
})

export const kitSchema = z.object({ name: text(80, "Name"), notes: optional(500), equipmentIds: z.array(id).max(200) })

export const bookingSchema = z.object({
  title: text(100, "A title"), memberId: id, startsOn: isoDate, endsOn: isoDate, notes: optional(1000),
  equipmentIds: z.array(id).min(1, "Add at least one asset").max(200),
}).refine((b) => b.endsOn >= b.startsOn, { path: ["endsOn"], message: "The end date is before the start date" })

export const requestCreateSchema = z.object({
  type: z.enum(REQUEST_TYPES), title: text(120, "A short summary"), body: z.string().trim().max(4000).default(""),
  priority: z.enum(PRIORITIES).default("normal"), equipmentId: optionalId, neededFrom: optionalDate, neededTo: optionalDate,
})
export const requestUpdateSchema = z.object({
  status: z.enum(REQUEST_STATUSES), priority: z.enum(PRIORITIES), assigneeId: id.nullable(),
})
export const commentSchema = z.object({ body: text(4000, "A message"), internal: z.boolean().default(false) })
export const publicRequestSchema = z.object({
  type: z.enum(REQUEST_TYPES).exclude(["purchase"]), title: text(120, "A short summary"), body: z.string().trim().max(4000).default(""),
  name: text(80, "Your name"), email: optionalEmail,
})
export const publicCommentSchema = z.object({ body: text(4000, "A message") })

export const maintenanceSchema = z.object({
  equipmentId: id, title: text(120, "A title"), vendor: optional(100), dueOn: optionalDate, costCents: optionalCents, notes: optional(2000),
  /** Start now: the item leaves circulation until the job is done. */
  start: z.boolean().default(false), requestId: optionalId,
})
export const maintenanceUpdateSchema = z.object({
  title: text(120, "A title"), vendor: optional(100), dueOn: optionalDate, costCents: optionalCents, notes: optional(2000),
  status: z.enum(["scheduled", "in_progress", "done"]),
})

export const subscriptionSchema = z.object({
  name: text(100, "Name"), url: optionalUrl, categoryId: optionalId, costCents: cents, currency, cycle: z.enum(CYCLES),
  renewsOn: isoDate, autoRenew: z.boolean().default(true), status: z.enum(SUBSCRIPTION_STATUSES).default("active"), ownerId: optionalId,
  team: optional(60), seats: z.number().int().min(1).max(100_000).nullish().transform((v) => v ?? null),
  paymentMethod: optional(60), notes: optional(4000),
})
export const seatsSchema = z.object({ memberIds: z.array(id).max(2000) })

export const auditSchema = z.object({ name: text(100, "Name"), categoryId: optionalId, locationId: optionalId })
export const auditScanSchema = z.object({ code: z.string().max(200).optional(), equipmentId: id.optional() })
  .refine((v) => v.code || v.equipmentId, "Nothing was scanned")
export const auditCompleteSchema = z.object({ markMissingLost: z.boolean() })

export const personSchema = z.object({
  name: text(80, "Name"), email: optionalEmail, title: optional(80), team: optional(60), phone: optional(40), startedOn: optionalDate, role: z.enum(ROLES).default("member"),
  active: z.boolean().default(true),
})
export const blankTagsSchema = z.object({ count: z.number().int().min(1).max(200) })
export const claimTagSchema = z.object({ equipmentId: id })

export type Parsed<T extends z.ZodType> = z.output<T>
export type Input<T extends z.ZodType> = z.input<T>
