import type { FileInfo } from "@shared/types"
import { cn } from "cn"
import { CameraIcon, FileTextIcon, PaperclipIcon, StarIcon, Trash2Icon, XIcon } from "lucide-react"
import { type DragEvent, type ReactNode, useEffect, useRef, useState } from "react"
import { toast } from "sonner"
import { BusyButton } from "@/components/busy-button"
import { confirm, DialogContent, openDialog } from "@/components/dialogs"
import { fileUrl } from "@/components/thumb"
import { Button } from "@/components/ui/button"
import { messageOf } from "@/lib/api"
import { fileSize } from "@/lib/format"
import { uploadFile } from "@/lib/image"
import { act, refresh } from "@/lib/queries"

const IMAGES = "image/*"
const DOCUMENTS = "image/*,application/pdf,.doc,.docx,.xls,.xlsx,.csv,.txt"

/** Choosing photos before the thing they belong to has been saved. */
export function PhotoDrop({ files, onChange, max, className, label = "Add a photo" }: { files: File[]; onChange: (f: File[]) => void; max: number; className?: string; label?: string }) {
  const input = useRef<HTMLInputElement>(null)
  const [urls, setUrls] = useState<string[]>([])
  const [over, setOver] = useState(false)
  useEffect(() => {
    const next = files.map((f) => URL.createObjectURL(f))
    setUrls(next)
    return () => next.forEach((u) => URL.revokeObjectURL(u))
  }, [files])
  const add = (list: FileList | null) => list && onChange([...files, ...[...list].filter((f) => f.type.startsWith("image/"))].slice(0, max))
  const drop = { onDragOver: (e: DragEvent) => { e.preventDefault(); setOver(true) }, onDragLeave: () => setOver(false), onDrop: (e: DragEvent) => { e.preventDefault(); setOver(false); add(e.dataTransfer.files) } }
  return (
    <div className={cn("flex flex-wrap gap-2", className)} {...drop}>
      {urls.map((url, i) => (
        <span key={url} className="relative size-20 overflow-hidden rounded-lg border">
          <img src={url} alt="" className="size-full object-cover" />
          <button type="button" aria-label="Remove photo" onClick={() => onChange(files.filter((_, x) => x !== i))} className="absolute right-1 top-1 grid size-6 place-content-center rounded-full bg-black/65 text-white"><XIcon className="size-3.5" /></button>
        </span>
      ))}
      {files.length < max && (
        <button type="button" onClick={() => input.current?.click()} className={cn("flex h-20 min-w-20 items-center justify-center gap-2 rounded-lg border border-dashed border-input px-4 text-sm text-muted-foreground hover:border-muted-foreground hover:text-foreground", over && "border-primary bg-primary/5", !files.length && "flex-1")}>
          <CameraIcon className="size-4.5" />{!files.length && label}
        </button>
      )}
      <input ref={input} type="file" accept={IMAGES} multiple={max > 1} hidden onChange={(e) => { add(e.target.files); e.target.value = "" }} />
    </div>
  )
}

export function useUpload(target: Parameters<typeof uploadFile>[0]) {
  const [busy, setBusy] = useState(false)
  const upload = async (list: FileList | File[] | null) => {
    if (!list?.length) return
    setBusy(true)
    try {
      for (const file of list) await uploadFile(target, file)
      toast.success(list.length > 1 ? `${list.length} files uploaded` : "Uploaded")
    } catch (error) {
      toast.error(messageOf(error))
    } finally {
      await refresh()
      setBusy(false)
    }
  }
  return { busy, upload }
}

export function UploadButton({ target, children, multiple = true, variant = "outline", size = "sm" }: { target: Parameters<typeof uploadFile>[0]; children: ReactNode; multiple?: boolean; variant?: "outline" | "ghost"; size?: "sm" | "default" }) {
  const input = useRef<HTMLInputElement>(null)
  const { busy, upload } = useUpload(target)
  return <>
    <BusyButton variant={variant} size={size} busy={busy} onClick={() => input.current?.click()}>{children}</BusyButton>
    <input ref={input} type="file" accept={target.role === "document" ? DOCUMENTS : IMAGES} multiple={multiple} hidden onChange={(e) => { void upload(e.target.files ? [...e.target.files] : null); e.target.value = "" }} />
  </>
}

const remove = async (f: FileInfo, done?: () => void) => {
  if (!(await confirm({ title: `Delete ${f.role === "photo" ? "this photo" : f.name}?`, body: "It can't be recovered.", action: "Delete", danger: true }))) return
  try {
    await act({ method: "DELETE", path: `/files/${f.id}` }, "Deleted")
    done?.()
  } catch (error) {
    toast.error(messageOf(error))
  }
}

export const openPhoto = (f: FileInfo, options: { canEdit?: boolean; isCover?: boolean } = {}) => openDialog((close) => (
  <DialogContent size="xl" title={f.name} footer={options.canEdit && <>
    <Button variant="destructive" onClick={() => remove(f, close)}><Trash2Icon />Delete</Button>
    {!options.isCover && <Button variant="outline" onClick={() => act({ method: "POST", path: `/files/${f.id}/cover` }, "Cover photo changed").then(close, (e) => toast.error(messageOf(e)))}><StarIcon />Use as cover</Button>}
  </>}>
    <img src={fileUrl(f.id)} alt={f.name} className="mx-auto max-h-[70dvh] rounded-md object-contain" />
  </DialogContent>
))

export function Documents({ files, target, canEdit, empty }: { files: FileInfo[]; target: Parameters<typeof uploadFile>[0]; canEdit: boolean; empty: string }) {
  return (
    <div className="grid grid-cols-1 gap-1">
      {files.length === 0 && <p className="text-sm text-muted-foreground">{empty}</p>}
      {files.map((f) => (
        <div key={f.id} className="group flex items-center gap-2.5 rounded-md py-1">
          <FileTextIcon className="size-4 shrink-0 text-muted-foreground" />
          <a href={fileUrl(f.id)} target="_blank" rel="noreferrer" className="min-w-0 flex-1 truncate text-sm hover:underline max-md:py-2">{f.name}</a>
          <span className="text-xs tabular-nums text-muted-foreground">{fileSize(f.size)}</span>
          {canEdit && <Button variant="ghost" size="icon-sm" aria-label={`Delete ${f.name}`} onClick={() => remove(f)} className="text-muted-foreground"><Trash2Icon /></Button>}
        </div>
      ))}
      {canEdit && <div className="mt-1.5"><UploadButton target={target}><PaperclipIcon />Attach a file</UploadButton></div>}
    </div>
  )
}
