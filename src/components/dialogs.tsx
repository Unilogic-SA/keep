import { cn } from "cn"
import { type ComponentProps, type PointerEvent as ReactPointerEvent, type ReactNode, useState, useSyncExternalStore } from "react"
import { BusyButton } from "@/components/busy-button"
import { Field, Input } from "@/components/form"
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import * as ui from "@/components/ui/dialog"
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet"

const onPhone = matchMedia("(max-width: 639px)")

/** Opening a sheet on a phone shouldn't bring up the keyboard before anyone has read it. A field that asks for the cursor still gets it. */
const settle = (e: Event) => { if (onPhone.matches) { e.preventDefault(); (e.currentTarget as HTMLElement).focus() } }

/** On a phone, a sheet is put away by pulling it down from the top. */
function pull(e: ReactPointerEvent<HTMLElement>) {
  const bar = e.currentTarget
  const sheet = bar.closest<HTMLElement>("[role=dialog]")
  if (!sheet || !onPhone.matches || e.pointerType === "mouse" || (e.target as HTMLElement).closest("a,button")) return
  const from = e.clientY, began = e.timeStamp
  let by = 0
  const move = (m: PointerEvent) => { by = Math.max(0, m.clientY - from); sheet.style.transition = "none"; sheet.style.transform = by ? `translateY(${by}px)` : "" }
  const end = (u: PointerEvent) => {
    bar.removeEventListener("pointermove", move)
    for (const type of ["pointerup", "pointercancel"] as const) bar.removeEventListener(type, end)
    if (u.type === "pointerup" && (by > 120 || (by > 30 && by / (u.timeStamp - began) > 0.6))) return sheet.querySelector<HTMLElement>("[data-slot=dialog-close]")?.click()
    sheet.style.transition = "transform 200ms ease-out"
    sheet.style.transform = ""
  }
  bar.setPointerCapture(e.pointerId)
  bar.addEventListener("pointermove", move)
  for (const type of ["pointerup", "pointercancel"] as const) bar.addEventListener(type, end)
}

type PanelProps = { title: ReactNode; description?: ReactNode; footer?: ReactNode; children: ReactNode; className?: string }

/** A centred dialog on a desktop; a sheet that rises from the bottom on a phone, where thumbs are. The middle scrolls. With `flush`, what's inside does its own scrolling. */
export function DialogContent({ title, description, footer, children, className, size = "md", flush, ...props }: PanelProps & Omit<ComponentProps<typeof ui.DialogContent>, "title"> & { size?: "sm" | "md" | "lg" | "xl"; flush?: boolean }) {
  return (
    <ui.DialogContent aria-describedby={undefined} onOpenAutoFocus={settle} {...props}
      className={cn(
        "flex max-h-[min(88dvh,56rem)] flex-col gap-0 p-0",
        { sm: "sm:max-w-sm", md: "sm:max-w-lg", lg: "sm:max-w-2xl", xl: "sm:max-w-4xl" }[size],
        "max-sm:top-auto max-sm:bottom-[var(--kb,0px)] max-sm:left-0 max-sm:max-h-[min(92dvh,calc(var(--room,100dvh)-0.75rem))] max-sm:max-w-none max-sm:translate-0 max-sm:rounded-t-2xl max-sm:rounded-b-none max-sm:duration-200 max-sm:ease-out max-sm:data-open:slide-in-from-bottom max-sm:data-open:zoom-in-100 max-sm:data-closed:slide-out-to-bottom max-sm:data-closed:zoom-out-100 max-sm:*:data-[slot=dialog-close]:top-3.5",
        className,
      )}>
      <ui.DialogHeader onPointerDown={pull} className="p-4 pr-12 pb-0 max-sm:shrink-0 max-sm:touch-none max-sm:pt-6 max-sm:pr-14 max-sm:before:absolute max-sm:before:top-2 max-sm:before:left-1/2 max-sm:before:h-1 max-sm:before:w-9 max-sm:before:-translate-x-1/2 max-sm:before:rounded-full max-sm:before:bg-foreground/15">
        <ui.DialogTitle className="leading-snug max-sm:text-[17px] max-sm:font-semibold">{title}</ui.DialogTitle>
        {description && <ui.DialogDescription>{description}</ui.DialogDescription>}
      </ui.DialogHeader>
      {flush ? <div className={cn("flex min-h-0 flex-1 flex-col pt-2", !footer && "pb-safe")}>{children}</div>
        : <div className={cn("min-h-0 flex-1 scrollbar-thin overflow-y-auto overscroll-contain p-4", !footer && "pb-safe")}>{children}</div>}
      {footer && <ui.DialogFooter className="m-0 pb-safe max-sm:shrink-0 max-sm:flex-row max-sm:flex-wrap max-sm:rounded-none max-sm:pt-3 max-sm:*:h-11 max-sm:*:last:flex-1">{footer}</ui.DialogFooter>}
    </ui.DialogContent>
  )
}

/** Details of one thing, beside the list it came from. */
export function SidePanel({ title, description, footer, children, open, onClose }: PanelProps & { open: boolean; onClose: () => void }) {
  return (
    <Sheet open={open} onOpenChange={(o) => !o && onClose()}>
      <SheetContent aria-describedby={undefined} onOpenAutoFocus={settle} className="gap-0 data-[side=right]:w-full data-[side=right]:sm:max-w-lg">
        <SheetHeader className="border-b pr-12">
          <SheetTitle className="text-base">{title}</SheetTitle>
          {description && <SheetDescription asChild><div>{description}</div></SheetDescription>}
        </SheetHeader>
        <div className="min-h-0 flex-1 scrollbar-thin overflow-y-auto overscroll-contain p-4">{children}</div>
        {footer && <SheetFooter className="flex-row flex-wrap border-t pb-safe">{footer}</SheetFooter>}
      </SheetContent>
    </Sheet>
  )
}

/**
 * Dialogs opened from code: `openDialog((close) => <AssignDialog close={close} />)`.
 * Any button, shortcut or palette command can open one without owning its state.
 */
type Entry = { id: number; open: boolean; alert?: boolean; render: (close: () => void) => ReactNode; onClose?: () => void }
let entries: Entry[] = []
let nextId = 0
const listeners = new Set<() => void>()
const emit = (next: Entry[]) => { entries = next; listeners.forEach((l) => l()) }

function closeDialog(id: number) {
  const entry = entries.find((e) => e.id === id)
  if (!entry?.open) return
  entry.onClose?.()
  emit(entries.map((e) => (e.id === id ? { ...e, open: false } : e)))
  // Stays mounted long enough to animate out.
  setTimeout(() => emit(entries.filter((e) => e.id !== id)), 220)
}

export function openDialog(render: Entry["render"], { onClose, alert }: Pick<Entry, "onClose" | "alert"> = {}) {
  const id = nextId++
  emit([...entries, { id, open: true, render, onClose, alert }])
  return () => closeDialog(id)
}
export const closeAllDialogs = () => entries.forEach((e) => closeDialog(e.id))

export function DialogHost() {
  const list = useSyncExternalStore((l) => (listeners.add(l), () => listeners.delete(l)), () => entries)
  return list.map(({ id, open, alert, render }) => {
    const Root = alert ? AlertDialog : ui.Dialog
    return <Root key={id} open={open} onOpenChange={(o) => !o && closeDialog(id)}>{render(() => closeDialog(id))}</Root>
  })
}

type Question = { title: string; body?: ReactNode; action: string; danger?: boolean }
/** Resolves to true only if they pressed the action button. */
export const confirm = ({ title, body, action, danger }: Question): Promise<boolean> =>
  new Promise((resolve) => {
    openDialog(() => (
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription asChild><div>{body}</div></AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="max-sm:flex-row max-sm:*:h-11 max-sm:*:flex-1">
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction variant={danger ? "destructive" : "default"} onClick={() => resolve(true)}>{action}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    ), { alert: true, onClose: () => resolve(false) })
  })

/** For things that can't be undone and take a lot with them. */
export function ConfirmByTyping({ word, title, body, action, onConfirm }: { word: string; title: string; body: ReactNode; action: string; onConfirm: () => Promise<unknown> }) {
  const [typed, setTyped] = useState("")
  const [busy, setBusy] = useState(false)
  return (
    <DialogContent size="sm" title={title}
      footer={<BusyButton variant="destructive" disabled={typed.trim() !== word} busy={busy} onClick={async () => { setBusy(true); await onConfirm(); setBusy(false) }}>{action}</BusyButton>}>
      <div className="flex flex-col gap-4 text-muted-foreground">
        <div>{body}</div>
        <Field label={<span>Type <strong className="font-semibold">{word}</strong> to confirm</span>} className="text-foreground"><Input value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" /></Field>
      </div>
    </DialogContent>
  )
}
