import type { EquipmentRow } from "@shared/types"
import { useQuery, useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute } from "@tanstack/react-router"
import { PrinterIcon, QrCodeIcon } from "lucide-react"
import { useMemo, useState } from "react"
import { toast } from "sonner"
import { BusyButton } from "@/components/busy-button"
import { EmptyState } from "@/components/empty-state"
import { Choice, Field, FieldGroup, FieldSeparator, Input, NumberInput, SwitchRow } from "@/components/form"
import { Page } from "@/components/page"
import { Picker } from "@/components/picker"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { ItemPicker } from "@/features/item-picker"
import { Sheet } from "@/features/label"
import { Preview, PrintRoot, printPages } from "@/features/print"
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
    return <Page title="Labels"><EmptyState className="py-24" icon={<QrCodeIcon />} title="Nothing to label yet" action={<Button variant="outline" onClick={() => setMode("blank")}>Print blank labels</Button>}>Add assets first, or print a sheet of blank labels now and scan each one once it's stuck on.</EmptyState></Page>
  }

  const everything = () => equipment.filter((e) => e.status !== "retired").sort((a, b) => a.assetTag.localeCompare(b.assetTag, undefined, { numeric: true })).map((e) => e.id)
  return (
    <Page title="Labels" tabs={<Choice label="What to print" value={mode} onChange={setMode} options={[{ value: "items", label: "For assets" }, { value: "blank", label: "Blank labels" }]} />}
      actions={<Button disabled={!labels.length} onClick={() => { store.set(`printed.${org.id}`, true); printPages(stock.page) }}><PrinterIcon data-icon="inline-start" />Print {labels.length > 0 && plural(labels.length, "label")}</Button>}>
      <div className="grid grid-cols-1 items-start gap-4 @4xl/page:grid-cols-[22rem_minmax(0,1fr)]">
        <Card>
          <CardContent>
            <FieldGroup>
              {mode === "items" ? (
                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between"><span className="font-medium">{chosen.length ? `${plural(chosen.length, "asset")} chosen` : "Choose assets"}</span>
                    <span className="flex"><Button variant="ghost" size="xs" onClick={() => setChosen(everything())}>All</Button>{chosen.length > 0 && <Button variant="ghost" size="xs" onClick={() => setChosen([])}>None</Button>}</span>
                  </div>
                  {chosen.length <= 12 && <ItemPicker value={chosen} onChange={setChosen} />}
                </div>
              ) : <>
                <p className="text-muted-foreground">Stick these on first and sort out the details later. When someone who manages assets scans one, they're asked what it's on.</p>
                <Field label="How many"><NumberInput value={blankCount} onChange={(n) => setBlankCount(Math.min(n ?? 0, 1000))} /></Field>
                {blankCount > blanks.length && <BusyButton variant="outline" busy={making} onClick={makeBlanks}>Make {plural(blankCount - blanks.length, "new label")}</BusyButton>}
                {blanks.length > 0 && <p className="text-muted-foreground">{plural(blanks.length, "blank label")} waiting to be used. Print these again only if the first ones were lost.</p>}
              </>}
              <FieldSeparator />
              <Field label="Label size"><Picker value={stock.id} onChange={(v) => v && set({ stock: v })} options={STOCK.map((s) => ({ value: s.id, label: s.name, keywords: s.group }))} /></Field>
              {(perPage > 1 || mode === "items") && <div className="grid grid-cols-2 gap-3">
                {mode === "items" && <Field label="Copies of each"><NumberInput value={copies} onChange={(n) => setCopies(n ?? 1)} /></Field>}
                {perPage > 1 && <Field label="Already used" hint="Gaps on the first sheet"><NumberInput value={skip} onChange={(n) => setSkip(Math.min(n ?? 0, perPage - 1))} /></Field>}
              </div>}
              <Field label="Bottom line" hint="Shown on labels tall enough for it"><Input maxLength={60} value={options.message} onChange={(e) => set({ message: e.target.value })} /></Field>
              {mode === "items" && <SwitchRow label="Asset name" checked={options.showName} onChange={(showName) => set({ showName })} />}
              <SwitchRow label="Company name" checked={options.showWorkspace} onChange={(showWorkspace) => set({ showWorkspace })} />
              <details><summary className="cursor-pointer text-muted-foreground hover:text-foreground max-md:py-2">Labels not lining up?</summary>
                <p className="my-3 text-muted-foreground">In the print window, set the scale to 100% and margins to none. If they're still off, nudge everything by a few millimetres.</p>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Right (mm)"><Input type="number" step="0.5" value={options.nudgeX} onChange={(e) => set({ nudgeX: Number(e.target.value) || 0 })} /></Field>
                  <Field label="Down (mm)"><Input type="number" step="0.5" value={options.nudgeY} onChange={(e) => set({ nudgeY: Number(e.target.value) || 0 })} /></Field>
                </div>
              </details>
            </FieldGroup>
          </CardContent>
        </Card>
        <div className="min-w-0 @4xl/page:sticky @4xl/page:top-18">
          {pages.length ? <Preview page={stock.page} label="Preview of the first sheet"><Sheet {...sheetProps} slots={pages[0]!} outlines={perPage > 1} /></Preview> : <EmptyState className="border py-24" icon={<QrCodeIcon />} title="Your labels will show up here">{mode === "items" ? "Choose some assets first." : "Choose how many you want, then make them."}</EmptyState>}
          {pages.length > 1 && <p className="mt-3 text-center text-muted-foreground">First of {perPage > 1 ? plural(pages.length, "sheet") : plural(pages.length, "label")}</p>}
        </div>
      </div>
      <PrintRoot>{pages.map((slots, i) => <Sheet key={i} {...sheetProps} slots={slots} />)}</PrintRoot>
    </Page>
  )
}
