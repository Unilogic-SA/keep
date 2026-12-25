import { type ReactNode, useState, useSyncExternalStore } from "react"
import { Button } from "./button"
import { Dialog, DialogContent } from "./overlay"

/**
 * Dialogs opened from code: `openDialog((close) => <CheckoutDialog close={close} />)`.
 * Any button, shortcut or palette command can open one without owning its state.
 */
type Entry = { id: number; open: boolean; render: (close: () => void) => ReactNode; onClose?: () => void }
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

export function openDialog(render: Entry["render"], onClose?: () => void) {
  const id = nextId++
  emit([...entries, { id, open: true, render, onClose }])
  return () => closeDialog(id)
}
export const closeAllDialogs = () => entries.forEach((e) => closeDialog(e.id))

export function DialogHost() {
  const list = useSyncExternalStore((l) => (listeners.add(l), () => listeners.delete(l)), () => entries)
  return list.map((e) => (
    <Dialog key={e.id} open={e.open} onOpenChange={(open) => !open && closeDialog(e.id)}>{e.render(() => closeDialog(e.id))}</Dialog>
  ))
}

type Question = { title: string; body?: ReactNode; action: string; danger?: boolean }
/** Resolves to true only if they pressed the action button. */
export function confirm(question: Question): Promise<boolean> {
  return new Promise((resolve) => {
    openDialog((close) => (
      <DialogContent size="sm" role="alertdialog" title={question.title}
        footer={<>
          <Button variant="outline" onClick={close}>Cancel</Button>
          <Button variant={question.danger ? "danger" : "primary"} autoFocus onClick={() => { resolve(true); close() }}>{question.action}</Button>
        </>}>
        <div className="text-sm text-muted-foreground">{question.body}</div>
      </DialogContent>
    ), () => resolve(false))
  })
}

/** For things that can't be undone and take a lot with them. */
export function ConfirmByTyping({ word, title, body, action, onConfirm }: { word: string; title: string; body: ReactNode; action: string; onConfirm: () => Promise<unknown> }) {
  const [typed, setTyped] = useState("")
  const [busy, setBusy] = useState(false)
  return (
    <DialogContent size="sm" title={title} footer={<Button variant="danger" disabled={typed.trim() !== word} busy={busy} onClick={async () => { setBusy(true); await onConfirm(); setBusy(false) }}>{action}</Button>}>
      <div className="grid gap-4 text-sm text-muted-foreground">
        <div>{body}</div>
        <label className="grid gap-1.5 text-[13px]"><span>Type <strong className="font-medium text-foreground">{word}</strong> to confirm</span>
          <input value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" className="h-9 rounded-md border border-input bg-background px-3 text-foreground" />
        </label>
      </div>
    </DialogContent>
  )
}
