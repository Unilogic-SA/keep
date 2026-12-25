import { and, eq } from "drizzle-orm"
import { categories, equipment, inList, kits, locations, members, requests } from "../db/index.ts"
import { ApiError, type Ctx } from "./http.ts"

const TABLES = { category: categories, location: locations, member: members, equipment, kit: kits, request: requests }

/**
 * Checks that ids sent by the client belong to this workspace. Foreign keys only
 * prove a row exists somewhere, so without this one tenant could point at another's data.
 */
export async function assertOwned(c: Ctx, refs: Partial<Record<keyof typeof TABLES, (string | null | undefined) | string[]>>): Promise<void> {
  for (const [kind, value] of Object.entries(refs) as [keyof typeof TABLES, string | string[] | null | undefined][]) {
    const ids = [...new Set([value].flat().filter((v): v is string => Boolean(v)))]
    if (!ids.length) continue
    const table = TABLES[kind]
    const rows = await c.var.db.select({ id: table.id }).from(table).where(and(eq(table.orgId, c.var.org.id), inList(table.id, ids)))
    if (rows.length !== ids.length) throw new ApiError(422, `That ${kind === "member" ? "person" : kind} no longer exists. Refresh and try again.`)
  }
}

export async function getMember(c: Ctx, id: string) {
  const [row] = await c.var.db.select().from(members).where(and(eq(members.id, id), eq(members.orgId, c.var.org.id)))
  if (!row) throw new ApiError(422, "That person no longer exists. Refresh and try again.")
  return row
}
