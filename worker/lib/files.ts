import { and, eq } from "drizzle-orm"
import { type EntityType, files, inList } from "../db/index.ts"
import { newId } from "./crypto.ts"
import { ApiError, type Ctx } from "./http.ts"

const IMAGES = ["image/jpeg", "image/png", "image/webp", "image/gif", "image/avif", "image/heic", "image/heif"]
const DOCUMENTS = [
  "application/pdf", "text/plain", "text/csv", "application/msword", "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
]
/** Safe to show in the browser. Everything else is only ever sent as a download. SVG is left out because it can run scripts. */
const INLINE = new Set([...IMAGES, "application/pdf"])
export const MAX_FILE = 15 * 1024 * 1024

export type NewFile = { entityType: EntityType; entityId: string; role: "photo" | "document" | "logo"; name: string; mime: string; bytes: ArrayBuffer; uploadedBy: string | null }

export function assertFile(role: NewFile["role"], mime: string, size: number): void {
  if (size === 0) throw new ApiError(400, "That file is empty.")
  if (size > MAX_FILE) throw new ApiError(413, "Files can be up to 15 MB.")
  const allowed = role === "document" ? [...IMAGES, ...DOCUMENTS] : IMAGES
  if (!allowed.includes(mime)) {
    throw new ApiError(415, role === "document" ? "Upload a PDF, image, Word, Excel, CSV or text file." : "Upload a JPEG, PNG or WebP image.")
  }
}

/** Stores the bytes first, so a row never points at a file that isn't there. Call within a workspace. */
export async function storeFile(c: Ctx, orgId: string, file: NewFile) {
  assertFile(file.role, file.mime, file.bytes.byteLength)
  const row = {
    id: newId(), orgId, entityType: file.entityType, entityId: file.entityId, role: file.role, name: file.name.slice(0, 200) || "file",
    mime: file.mime, size: file.bytes.byteLength, uploadedBy: file.uploadedBy, createdAt: Date.now(),
  }
  await c.env.FILES.put(`${orgId}/${row.id}`, file.bytes, { httpMetadata: { contentType: file.mime } })
  await c.var.db.insert(files).values(row)
  return row
}

export async function serveFile(c: Ctx, orgId: string, id: string, cache = "private, max-age=31536000, immutable"): Promise<Response> {
  const [row] = await c.var.db.select().from(files).where(and(eq(files.id, id), eq(files.orgId, orgId)))
  const object = row && (await c.env.FILES.get(`${orgId}/${id}`, { onlyIf: c.req.raw.headers }))
  if (!row || !object) throw new ApiError(404, "That file was deleted.")
  const headers = new Headers({
    "Content-Type": row.mime,
    "Content-Disposition": `${INLINE.has(row.mime) ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(row.name)}`,
    "Cache-Control": cache,
    ETag: object.httpEtag,
    // Uploaded content never gets to act as a page on our origin.
    "Content-Security-Policy": "default-src 'none'; sandbox",
    "X-Content-Type-Options": "nosniff",
  })
  if (!("body" in object)) return new Response(null, { status: 304, headers })
  // Browsers refuse to open a sandboxed PDF, and their viewers already isolate it.
  if (row.mime === "application/pdf") headers.delete("Content-Security-Policy")
  return new Response(object.body, { headers })
}

/** Deletes the files attached to some records. The bytes go in the background. */
export async function deleteFilesFor(c: Ctx, entityType: EntityType, entityIds: string[]): Promise<void> {
  const removed = await c.var.db.delete(files)
    .where(and(eq(files.orgId, c.var.org.id), eq(files.entityType, entityType), inList(files.entityId, entityIds))).returning({ id: files.id })
  await purge(c, removed.map((f) => `${c.var.org.id}/${f.id}`))
}

export async function purge(c: Ctx, keys: string[]): Promise<void> {
  c.executionCtx.waitUntil((async () => {
    for (let i = 0; i < keys.length; i += 1000) await c.env.FILES.delete(keys.slice(i, i + 1000))
  })())
}
