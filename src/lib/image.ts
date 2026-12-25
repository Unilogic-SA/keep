/** Shrinks a photo before upload: phones produce 5 MB files and nobody needs that to see a scratch. */
export async function shrinkImage(file: File, max = 1600): Promise<File> {
  if (!file.type.startsWith("image/") || file.type === "image/gif") return file
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" })
    const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height))
    if (scale === 1 && file.size < 400_000 && file.type !== "image/heic") return file
    const canvas = Object.assign(document.createElement("canvas"), { width: Math.round(bitmap.width * scale), height: Math.round(bitmap.height * scale) })
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    bitmap.close()
    // Safari can't encode WebP and quietly returns PNG, so ask for it and check. PNG logos keep their transparency.
    const encode = (type: string) => new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.82))
    let blob = await encode("image/webp")
    if (blob?.type !== "image/webp") blob = await encode(file.type === "image/png" ? "image/png" : "image/jpeg")
    if (!blob || blob.size >= file.size) return file
    return new File([blob], file.name.replace(/\.\w+$/, `.${blob.type.split("/")[1]}`), { type: blob.type })
  } catch {
    return file
  }
}

export async function uploadFile(target: { entityType: "equipment" | "request" | "subscription" | "workspace"; entityId: string; role: "photo" | "document" | "logo" }, file: File) {
  const { api } = await import("./api")
  const form = new FormData()
  for (const [key, value] of Object.entries(target)) form.set(key, value)
  form.set("file", await shrinkImage(file, target.role === "logo" ? 512 : 1600))
  return api("POST", "/files", form)
}
