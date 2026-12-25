import type { EquipmentRow } from "@shared/types"
import { useQuery, useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute } from "@tanstack/react-router"
import { Printer, QrCode as QrIcon } from "lucide-react"
import { useEffect, useMemo, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { toast } from "sonner"
import { Page } from "@/components/page"
import { Button } from "@/components/ui/button"
import { Segmented, SwitchRow } from "@/components/ui/controls"
import { Empty, Panel } from "@/components/ui/display"
import { Field, Input, NumberInput } from "@/components/ui/field"
import { Picker } from "@/components/ui/picker"
import { ItemPicker } from "@/features/item-picker"
import { Sheet } from "@/features/label"
import { messageOf } from "@/lib/api"
import { type LabelData, STOCK } from "@/lib/labels"
import { act, blankTagsQuery, equipmentQuery, useSession } from "@/lib/queries"
import { strings } from "@/lib/search"
import { plural, store } from "@/lib/utils"

export const Route = createFileRoute("/_app/labels")({
  validateSearch: strings("ids"),
  loader: ({ context }) => context.queryClient.ensureQueryData(equipmentQuery),
  component: LabelsPage,
})

const DEFAULTS = { stock: Intl.DateTimeFormat().resolvedOptions().timeZone.startsWith("America/") ? "5160" : "l7159", showName: true, showWorkspace: true, message: "Scan to report a problem", nudgeX: 0, nudgeY: 0 }

function LabelsPage() {
  const { ids } = Route.useSearch()
  const { org } = useSession()
  const { data: equipment } = useSuspenseQuery(equipmentQuery)
  const [mode, setMode] = useState<"items" | "blank">("items")
  const [chosen, setChosen] = useState<string[]>(() => ids?.split(",") ?? [])
  const [options, setOptions] = useState(() => ({ ...DEFAULTS, ...store.get("labels", {}) }))
  const [copies, setCopies] = useState(1)
  const [skip, setSkip] = useState(0)
  const [blankCount, setBlankCount] = useState<number>(24)
  const [making, setMaking] = useState(false)
  const { data: blanks = [] } = useQuery({ ...blankTagsQuery, enabled: mode === "blank" })
  const set = (patch: Partial<typeof options>) => setOptions((o) => { const next = { ...o, ...patch }; store.set("labels", next); return next })
  const stock = STOCK.find((s) => s.id === options.stock) ?? STOCK[1]!
  const perPage = stock.cols * stock.rows

  const labels = useMemo<LabelData[]>(() => {
    if (mode === "blank") return blanks.slice(0, blankCount).map((b) => ({ key: b.code, code: b.code }))
    const byId = new Map(equipment.map((e) => [e.id, e]))
    return chosen.map((id) => byId.get(id)).filter((e): e is EquipmentRow => Boolean(e?.code))
      .flatMap((e) => Array.from({ length: Math.max(1, Math.min(copies, 50)) }, (_, i) => ({ key: `${e.id}-${i}`, code: e.code!, name: e.name, tag: e.assetTag })))
  }, [mode, blanks, blankCount, equipment, chosen, copies])

  const pages = useMemo(() => {
    const offset = perPage > 1 ? Math.min(skip, perPage - 1) : 0
    const slots: (LabelData | null)[] = [...Array<null>(offset).fill(null), ...labels]
    return Array.from({ length: Math.ceil(slots.length / perPage) }, (_, p) => Array.from({ length: perPage }, (_, i) => slots[p * perPage + i] ?? null))
  }, [labels, skip, perPage])

  const makeBlanks = async () => {
    const missing = blankCount - blanks.length
    setMaking(true)
    try {
      for (let left = missing; left > 0; left -= 200) await act({ method: "POST", path: "/tags/blank", body: { count: Math.min(left, 200) } })
    } catch (error) {
      toast.error(messageOf(error))
    } finally {
      setMaking(false)
    }
  }
  const sheetProps = { stock, workspace: org.name, style: options, nudge: [options.nudgeX, options.nudgeY] as [number, number] }

  if (!equipment.length && mode === "items") {
    return <Page title="Labels"><Empty className="py-24" icon={<QrIcon />} title="Nothing to label yet" action={<Button variant="outline" onClick={() => setMode("blank")}>Print blank labels</Button>}>Add equipment first, or print a sheet of blank labels now and scan each one once it's stuck on.</Empty></Page>
  }

  return (
    <Page title="Labels" wide actions={<Button disabled={!labels.length} onClick={() => { store.set(`printed.${org.id}`, true); print(stock.page) }}><Printer />Print {labels.length > 0 && plural(labels.length, "label")}</Button>}>
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[21rem_minmax(0,1fr)]">
        <div className="grid gap-5">
          <Segmented fill label="What to print" value={mode} onChange={setMode} options={[{ value: "items", label: "For equipment" }, { value: "blank", label: "Blank labels" }]} />
          {mode === "items" ? (
            <div className="grid gap-2">
              <div className="flex items-center justify-between text-[13px]"><span className="font-medium">{chosen.length ? `${plural(chosen.length, "item")} chosen` : "Choose items"}</span>
                <span className="flex gap-3"><Button variant="link" size="inline" className="text-[13px]" onClick={() => setChosen(equipment.filter((e) => e.status !== "retired").sort((a, b) => a.assetTag.localeCompare(b.assetTag, undefined, { numeric: true })).map((e) => e.id))}>All</Button>{chosen.length > 0 && <Button variant="link" size="inline" className="text-[13px]" onClick={() => setChosen([])}>None</Button>}</span>
              </div>
              {chosen.length <= 12 && <ItemPicker value={chosen} onChange={setChosen} />}
            </div>
          ) : (
            <div className="grid gap-3">
              <p className="text-[13px] text-muted-foreground">Stick these on first and sort out the details later. When someone who manages equipment scans one, Keep asks what it's on.</p>
              <Field label="How many"><NumberInput value={blankCount} onChange={(n) => setBlankCount(Math.min(n ?? 0, 1000))} /></Field>
              {blankCount > blanks.length && <Button variant="outline" busy={making} onClick={makeBlanks}>Make {plural(blankCount - blanks.length, "new label")}</Button>}
              {blanks.length > 0 && <p className="text-[13px] text-muted-foreground">{plural(blanks.length, "blank label")} waiting to be used. Print these again only if the first ones were lost.</p>}
            </div>
          )}
          <div className="grid gap-4 border-t pt-5">
            <Field label="Label size"><Picker value={stock.id} onChange={(v) => v && set({ stock: v })} options={STOCK.map((s) => ({ value: s.id, label: s.name, keywords: s.group }))} /></Field>
            {(perPage > 1 || mode === "items") && <div className="grid grid-cols-2 gap-3">
              {mode === "items" && <Field label="Copies of each"><NumberInput value={copies} onChange={(n) => setCopies(n ?? 1)} /></Field>}
              {perPage > 1 && <Field label="Already used" hint="Labels missing from the first sheet"><NumberInput value={skip} onChange={(n) => setSkip(Math.min(n ?? 0, perPage - 1))} /></Field>}
            </div>}
            <Field label="Bottom line" hint="Shown on labels tall enough for it"><Input maxLength={60} value={options.message} onChange={(e) => set({ message: e.target.value })} /></Field>
            <div className="divide-y">
              {mode === "items" && <SwitchRow label="Item name" checked={options.showName} onChange={(showName) => set({ showName })} />}
              <SwitchRow label="Workspace name" checked={options.showWorkspace} onChange={(showWorkspace) => set({ showWorkspace })} />
            </div>
            <details className="group text-[13px]"><summary className="cursor-pointer font-medium text-muted-foreground hover:text-foreground">Labels not lining up?</summary>
              <p className="my-2.5 text-muted-foreground">In the print window, set the scale to 100% and margins to none. If they're still off, nudge everything by a few millimetres.</p>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Right (mm)"><Input type="number" step="0.5" value={options.nudgeX} onChange={(e) => set({ nudgeX: Number(e.target.value) || 0 })} /></Field>
                <Field label="Down (mm)"><Input type="number" step="0.5" value={options.nudgeY} onChange={(e) => set({ nudgeY: Number(e.target.value) || 0 })} /></Field>
              </div>
            </details>
          </div>
        </div>
        <div className="min-w-0 lg:sticky lg:top-6">
          {pages.length ? <Preview page={stock.page}><Sheet {...sheetProps} slots={pages[0]!} outlines={perPage > 1} /></Preview> : <Panel className="border-dashed"><Empty icon={<QrIcon />} title="Your labels will show up here">{mode === "items" ? "Choose some items on the left." : "Choose how many you want, then make them."}</Empty></Panel>}
          {pages.length > 1 && <p className="mt-3 text-center text-[13px] text-muted-foreground">First of {perPage > 1 ? plural(pages.length, "sheet") : plural(pages.length, "label")}</p>}
        </div>
      </div>
      <PrintRoot>{pages.map((slots, i) => <Sheet key={i} {...sheetProps} slots={slots} />)}</PrintRoot>
    </Page>
  )
}

/** Shows real millimetres scaled to whatever width there is. */
function Preview({ page: [w, h], children }: { page: [number, number]; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(0)
  const pxPerMm = 96 / 25.4
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setScale(Math.min(entry!.contentRect.width / (w * pxPerMm), w < 110 ? 2.4 : 1)))
    observer.observe(ref.current!)
    return () => observer.disconnect()
  }, [w, pxPerMm])
  return (
    <div ref={ref} className="grid justify-center rounded-xl bg-muted p-3 sm:p-6" role="img" aria-label="Preview of the first sheet">
      <div className="overflow-hidden rounded-[3px] shadow-lg" style={{ width: w * pxPerMm * scale, height: h * pxPerMm * scale }}><div style={{ transform: `scale(${scale})`, transformOrigin: "0 0", width: `${w}mm` }}>{children}</div></div>
    </div>
  )
}

function PrintRoot({ children }: { children: React.ReactNode }) {
  const [node] = useState(() => Object.assign(document.createElement("div"), { id: "print-sheets" }))
  useEffect(() => { document.body.append(node); return () => node.remove() }, [node])
  return createPortal(children, node)
}

function print([w, h]: [number, number]) {
  // The page size has to match the stock exactly, and @page can't read CSS variables.
  const style = document.createElement("style")
  style.textContent = `@page { size: ${w}mm ${h}mm; margin: 0 } @media print { .label-sheet { break-after: page; break-inside: avoid } .label-sheet:last-child { break-after: auto } }`
  document.head.append(style)
  document.body.classList.add("printing-labels")
  const done = () => { document.body.classList.remove("printing-labels"); style.remove(); window.removeEventListener("afterprint", done) }
  window.addEventListener("afterprint", done)
  window.print()
}
