import { cn } from "cn"
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react"
import { CheckIcon, CopyIcon } from "lucide-react"
import { toast } from "sonner"

/** The stylesheet turns off CSS motion for people who asked for less. Anything run from code has to check for itself. */
export const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches

/** A handful of small squares, like the ones in a label's code, that pop once from the middle of whatever it sits in. */
export function Burst({ colours }: { colours: string[] }) {
  const ref = useRef<HTMLSpanElement>(null)
  const pieces = useMemo(() => Array.from({ length: 14 }, (_, i) => {
    const angle = (i / 14) * Math.PI * 2 + Math.random() * 0.3
    const reach = 26 + Math.random() * 26
    return { x: Math.cos(angle) * reach, y: Math.sin(angle) * reach, size: 4 + (i % 3), turn: 60 + Math.random() * 120, colour: colours[i % colours.length] }
  }), [colours])
  useEffect(() => {
    if (calm()) return
    const running = [...ref.current!.children].map((el, i) => {
      const p = pieces[i]!
      return el.animate([
        { transform: "translate(-50%, -50%) scale(0.2)", opacity: 0 }, { opacity: 1, offset: 0.15 }, { opacity: 1, offset: 0.88 },
        { transform: `translate(calc(-50% + ${p.x}px), calc(-50% + ${p.y}px)) rotate(${p.turn}deg) scale(1)`, opacity: 0 },
      ], { duration: 850, delay: 200, easing: "cubic-bezier(0.16, 1, 0.3, 1)" })
    })
    return () => running.forEach((a) => a.cancel())
  }, [pieces])
  return (
    <span ref={ref} aria-hidden className="pointer-events-none absolute inset-0">
      {pieces.map((p, i) => <span key={i} className="absolute top-1/2 left-1/2 rounded-[1px] opacity-0" style={{ width: p.size, height: p.size, background: p.colour }} />)}
    </span>
  )
}

const FIRST_VISIT = "keep.first-visit"
/** Left behind by sign-up or an invitation, because getting into Keep loads the page afresh. Home picks it up once. */
export const markFirstVisit = () => { try { sessionStorage.setItem(FIRST_VISIT, "1") } catch {} }
export function useFirstVisit(): boolean {
  const [first] = useState(() => { try { return sessionStorage.getItem(FIRST_VISIT) !== null } catch { return false } })
  useEffect(() => { try { sessionStorage.removeItem(FIRST_VISIT) } catch {} }, [])
  return first
}

let firstAsset: string | undefined
/** The very first asset a workspace adds gets its label drawn in front of you, once. */
export const markFirstAsset = (id: string) => { firstAsset = id }
export function useFirstAsset(id: string): boolean {
  const [first] = useState(() => id === firstAsset && !calm())
  useEffect(() => { firstAsset = undefined }, [])
  return first
}

/** Something people paste elsewhere, like a serial number into a warranty claim. */
export function Copyable({ text, what, children, className }: { text: string; what: string; children: ReactNode; className?: string }) {
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), 1500)
    return () => clearTimeout(timer)
  }, [copied])
  return (
    <button type="button" aria-label={`Copy the ${what}, ${text}`} title={`Copy the ${what}`} onClick={() => navigator.clipboard.writeText(text).then(() => setCopied(true), () => toast.error("That couldn't be copied. Select it and copy it by hand."))}
      className={cn("group/copy inline-flex max-w-full items-center gap-1.5 rounded-sm text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50 pointer-coarse:min-h-8", className)}>
      {children}
      {copied ? <CheckIcon aria-hidden className="size-3.5 shrink-0 text-success" /> : <CopyIcon aria-hidden className="size-3.5 shrink-0 text-muted-foreground opacity-40 transition-opacity group-hover/copy:opacity-100 group-focus-visible/copy:opacity-100 pointer-coarse:opacity-100" />}
      <span role="status" className="sr-only">{copied && "Copied"}</span>
    </button>
  )
}
