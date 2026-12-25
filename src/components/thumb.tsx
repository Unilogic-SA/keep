import { cn } from "cn"
import { CategoryIcon } from "@/lib/meta"

export const fileUrl = (id: string) => `/api/files/${id}`

/** A photo of the asset, or its category's icon. */
export function Thumb({ fileId, icon, className, src }: { fileId?: string | null; icon?: string; className?: string; src?: string }) {
  const url = src ?? (fileId ? fileUrl(fileId) : null)
  return (
    <span className={cn("grid size-9 shrink-0 place-content-center overflow-hidden rounded-lg bg-muted text-muted-foreground", className)}>
      {url ? <img src={url} alt="" loading="lazy" decoding="async" className="col-start-1 row-start-1 size-full object-cover" /> : <CategoryIcon icon={icon} className="size-[45%] min-h-4 min-w-4 justify-self-center" />}
    </span>
  )
}
