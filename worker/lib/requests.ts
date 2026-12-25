import { and, eq, sql } from "drizzle-orm"
import type { Parsed, requestCreateSchema } from "../../shared/schemas.ts"
import { batch, equipment, orgs, requests, type Statement } from "../db/index.ts"
import { newId, newToken } from "./crypto.ts"
import { emailEnabled, sendEmail } from "./email.ts"
import type { Ctx } from "./http.ts"
import { logActivity, notifyLater } from "./log.ts"

/** The columns of a `RequestRow`. Needs `equipment` left-joined. */
export const requestColumns = {
  id: requests.id, number: requests.number, type: requests.type, status: requests.status, priority: requests.priority, title: requests.title,
  equipmentId: requests.equipmentId, equipmentName: equipment.name, requesterId: requests.requesterId, requesterName: requests.requesterName,
  assigneeId: requests.assigneeId, viaLabel: requests.viaLabel, createdAt: requests.createdAt, updatedAt: requests.updatedAt,
}

type NewRequest = Partial<Parsed<typeof requestCreateSchema>> & Pick<Parsed<typeof requestCreateSchema>, "type" | "title" | "body"> & {
  requesterId: string | null; requesterName: string; requesterEmail: string | null; viaLabel: boolean
}

export async function createRequest(c: Ctx, input: NewRequest) {
  const { db, org } = c.var
  const id = newId()
  const trackToken = newToken()
  const now = Date.now()
  // Both statements share a transaction, so two requests can never end up with the same number.
  await batch(db, [
    db.update(orgs).set({ nextRequestNo: sql`${orgs.nextRequestNo} + 1` }).where(eq(orgs.id, org.id)),
    db.insert(requests).values({
      ...input, id, orgId: org.id, number: sql`(select next_request_no - 1 from orgs where id = ${org.id})`, trackToken, createdAt: now, updatedAt: now,
    }),
    logActivity(c, { type: "request", id, name: input.title }, "created", { type: input.type }, input.requesterName),
  ])
  const [row] = await db.select({ number: requests.number, item: equipment.name }).from(requests)
    .leftJoin(equipment, eq(equipment.id, requests.equipmentId)).where(eq(requests.id, id))
  notifyLater(c, "requests.manage", {
    kind: "request", title: `#${row!.number} ${input.title}`, link: `/requests/${id}`,
    body: [`From ${input.requesterName}${row!.item ? ` about ${row!.item}` : ""}${input.viaLabel ? ", by scanning its label" : ""}.`, input.body].filter(Boolean).join("\n\n"),
  })
  return { id, trackToken, number: row!.number }
}

type Followed = Pick<typeof requests.$inferSelect, "id" | "number" | "title" | "requesterId" | "requesterEmail" | "trackToken">

/** Lets whoever filed a request know something happened: in Keep if they're a member, otherwise by email. */
export function tellRequester(c: Ctx, request: Followed, title: string, detail = ""): void {
  if (request.requesterId) {
    notifyLater(c, [request.requesterId], { kind: "request", title, body: detail, link: `/requests/${request.id}` })
  } else if (request.requesterEmail && emailEnabled(c.env)) {
    c.executionCtx.waitUntil(sendEmail(c.env, {
      to: request.requesterEmail, subject: title, heading: title, body: detail || `There's an update on your request to ${c.var.org.name}.`,
      action: { label: "See your request", url: `${new URL(c.req.url).origin}/r/${request.trackToken}` },
      footer: `You asked ${c.var.org.name} for this and left your email address.`,
    }))
  }
}

/** Closes a request as a side effect of finishing the work it asked for. */
export const resolveStatements = (c: Ctx, request: { id: string; title: string }): Statement[] => [
  c.var.db.update(requests).set({ status: "resolved", closedAt: Date.now(), updatedAt: Date.now() })
    .where(and(eq(requests.id, request.id), eq(requests.orgId, c.var.org.id))),
  logActivity(c, { type: "request", id: request.id, name: request.title }, "updated", { changes: { status: ["open", "resolved"] } }),
]
