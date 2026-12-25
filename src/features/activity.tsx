import type { ActivityEntry } from "@shared/types"
import { Link } from "@tanstack/react-router"
import type { ReactNode } from "react"
import { PersonAvatar } from "@/components/person"
import { formatDate, formatDateTime, money, timeAgo } from "@/lib/format"
import { BOOKING_STATUS, CONDITION, CYCLE, EQUIPMENT_STATUS, PRIORITY, REQUEST_STATUS, SUBSCRIPTION_STATUS } from "@/lib/meta"
import { useCatalog, useSession } from "@/lib/queries"

const FIELD: Record<string, string> = {
  assetTag: "asset tag", categoryId: "category", locationId: "location", purchasedOn: "purchase date", priceCents: "price", receiptUrl: "receipt link", warrantyUntil: "warranty",
  serviceIntervalMonths: "service interval", nextServiceOn: "next service", serial: "serial number", costCents: "cost", renewsOn: "renewal date", autoRenew: "auto-renewal", ownerId: "owner",
  assigneeId: "assignee", paymentMethod: "payment method", active: "access", url: "website", assetPrefix: "asset tag prefix", publicRequests: "requests from labels", selfCheckout: "borrowing",
  foundMessage: "found message", renewalNoticeDays: "renewal reminder", timezone: "time zone", logoFileId: "logo",
  phone: "phone number", startedOn: "start date", accent: "colour", legalName: "registered name", registration: "registration number", website: "website", address: "address", email: "email address", title: "job title", dueOn: "return date", name: "name",
}
const LINKS = { equipment: "/assets/$id", request: "/requests/$id", person: "/people/$id", audit: "/stocktakes/$id" } as const

export function useDescribe() {
  const { org, can } = useSession()
  const { category, location, member } = useCatalog()

  const show = (field: string, value: unknown): string => {
    if (value === null || value === undefined || value === "") return "nothing"
    if (field === "categoryId") return category.get(String(value))?.name ?? "a deleted category"
    if (field === "locationId") return location.get(String(value))?.name ?? "a deleted location"
    if (field === "ownerId" || field === "assigneeId") return member.get(String(value))?.name ?? "someone"
    if (field === "priceCents" || field === "costCents") return money(Number(value), org.currency)
    if (typeof value === "boolean") return value ? "on" : "off"
    if (/^\d{4}-\d{2}-\d{2}$/.test(String(value))) return formatDate(String(value))
    if (field === "status") return ({ ...EQUIPMENT_STATUS, ...REQUEST_STATUS, ...SUBSCRIPTION_STATUS, ...BOOKING_STATUS } as Record<string, { label: string }>)[String(value)]?.label ?? String(value)
    if (field === "condition") return CONDITION[value as keyof typeof CONDITION] ?? String(value)
    if (field === "priority") return PRIORITY[value as keyof typeof PRIORITY]?.label ?? String(value)
    if (field === "cycle") return CYCLE[value as keyof typeof CYCLE]?.label ?? String(value)
    return String(value)
  }

  return (a: ActivityEntry, withName = true): ReactNode => {
    const d = (a.data ?? {}) as Record<string, any>
    const to = a.entityType === "request" ? true : a.entityType === "equipment" ? true : can("people.view")
    const link = LINKS[a.entityType as keyof typeof LINKS]
    const name = !withName ? null : link && to && a.action !== "deleted"
      ? <Link to={link} params={{ id: a.entityId }} className="font-medium text-foreground hover:underline">{a.entityName}</Link>
      : <span className="font-medium text-foreground">{a.entityName}</span>
    const it = name ?? "this"
    switch (a.action) {
      case "created": return a.entityType === "request" ? <>filed {it}</> : a.entityType === "booking" ? <>booked {it}</> : a.entityType === "audit" ? <>started the stocktake {it}</> : <>added {it}</>
      case "deleted": return <>deleted {it}</>
      case "cancelled": return <>cancelled {it}</>
      case "completed": return <>finished the stocktake {it}, with {d.found} of {d.expected} found</>
      case "checked_out": return d.dueOn ? <>lent {it} to {d.to}{d.project && ` for ${d.project}`}, back by {formatDate(d.dueOn)}</> : <>assigned {it} to {d.to}</>
      case "moved": return <>moved {it} from {d.from} to {d.to}{d.dueOn && `, back by ${formatDate(d.dueOn)}`}</>
      case "due_changed": return d.dueOn ? <>changed the return date of {it} to {formatDate(d.dueOn)}</> : <>made {it} theirs to keep</>
      case "returned": return <>returned {it}{d.condition && `, condition ${CONDITION[d.condition as keyof typeof CONDITION]?.toLowerCase()}`}{d.note && <>: “{d.note}”</>}</>
      case "relabelled": return <>printed a new label for {it}</>
      case "labelled": return <>put a label on {it}</>
      case "found": return <>found {it} again</>
      case "imported": return <>imported {d.count} assets</>
      case "repair_started": return <>sent {it} for repair{d.title && `: ${d.title}`}</>
      case "repair_scheduled": return <>scheduled a service for {it}{d.title && `: ${d.title}`}</>
      case "repair_done": return <>got {it} back from repair{d.costCents ? ` for ${money(d.costCents, org.currency)}` : ""}</>
      case "seats": return <>set {d.count} people on {it}</>
      case "invited": return <>invited {it}</>
      case "joined": return <>joined the workspace</>
      case "reset_link": return <>made a password reset link for {it}</>
      case "updated": {
        const changes = Object.entries((d.changes ?? {}) as Record<string, [unknown, unknown]>)
        if (changes.length === 1) {
          const [field, [, after]] = changes[0]!
          if (field === "status" && a.entityType === "equipment") return <>marked {it} as {show(field, after).toLowerCase()}</>
          if (field === "notes" || field === "body") return <>edited the notes on {it}</>
          const value = show(field, after)
          return value.length > 40 ? <>changed the {FIELD[field] ?? field} of {it}</> : <>changed the {FIELD[field] ?? field} of {it} to {value}</>
        }
        return changes.length ? <>changed the {changes.map(([f]) => FIELD[f] ?? f).slice(0, 3).join(", ")}{changes.length > 3 ? ` and ${changes.length - 3} more details` : ""} of {it}</> : <>updated {it}</>
      }
      default: return <>{a.action.replaceAll("_", " ")} {it}</>
    }
  }
}

export function ActivityList({ entries, withName = true }: { entries: ActivityEntry[]; withName?: boolean }) {
  const describe = useDescribe()
  return (
    <ol className="flex flex-col gap-4">
      {entries.map((a) => (
        <li key={a.id} className="flex gap-2.5">
          <PersonAvatar name={a.actorName} size="sm" className="-mt-0.5" />
          <p className="min-w-0 flex-1 break-words text-muted-foreground"><span className="font-medium text-foreground">{a.actorName}</span> {describe(a, withName)}</p>
          <time dateTime={new Date(a.createdAt).toISOString()} title={formatDateTime(a.createdAt)} className="shrink-0 text-xs leading-5 whitespace-nowrap text-muted-foreground">{timeAgo(a.createdAt)}</time>
        </li>
      ))}
    </ol>
  )
}
