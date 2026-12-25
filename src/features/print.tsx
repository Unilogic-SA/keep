import { type ReactNode, useEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"

const PX_PER_MM = 96 / 25.4

/** Shows real millimetres scaled to whatever width there is. */
export function Preview({ page: [w, h], label, children }: { page: [number, number]; label: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(0)
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setScale(Math.min(entry!.contentRect.width / (w * PX_PER_MM), w < 110 ? 2.4 : 1)))
    observer.observe(ref.current!)
    return () => observer.disconnect()
  }, [w])
  return (
    <div ref={ref} className="grid justify-center rounded-xl bg-muted p-3 sm:p-6" role="img" aria-label={label}>
      <div className="overflow-hidden rounded-xs shadow-lg" style={{ width: w * PX_PER_MM * scale, height: h * PX_PER_MM * scale }}><div style={{ transform: `scale(${scale})`, transformOrigin: "0 0", width: `${w}mm` }}>{children}</div></div>
    </div>
  )
}

/** The pages themselves, outside the app, where only the printer sees them. */
export function PrintRoot({ children }: { children: ReactNode }) {
  const [node] = useState(() => Object.assign(document.createElement("div"), { id: "print-sheets" }))
  useEffect(() => { document.body.append(node); return () => node.remove() }, [node])
  return createPortal(children, node)
}

export function printPages([w, h]: [number, number]) {
  // The page size has to match the stock exactly, and @page can't read CSS variables.
  const style = document.createElement("style")
  style.textContent = `@page { size: ${w}mm ${h}mm; margin: 0 } @media print { .print-page { break-after: page; break-inside: avoid } .print-page:last-child { break-after: auto } }`
  document.head.append(style)
  document.body.classList.add("printing-labels")
  const done = () => { document.body.classList.remove("printing-labels"); style.remove(); window.removeEventListener("afterprint", done) }
  window.addEventListener("afterprint", done)
  window.print()
}
