import type { EquipmentRow } from "@shared/types"
import { useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute } from "@tanstack/react-router"
import { PackageIcon, PrinterIcon } from "lucide-react"
import { useState } from "react"
import { EmptyState } from "@/components/empty-state"
import { Field, SwitchRow, Textarea } from "@/components/form"
import { Page } from "@/components/page"
import { Section } from "@/components/section"
import { fileUrl } from "@/components/thumb"
import { Button } from "@/components/ui/button"
import { Preview, PrintRoot, printPages } from "@/features/print"
import { formatDate } from "@/lib/format"
import { CONDITION } from "@/lib/meta"
import { personQuery, useSession } from "@/lib/queries"
import { store } from "@/lib/utils"

export const Route = createFileRoute("/_app/people/$id_/handover")({
  loader: ({ context, params }) => context.queryClient.ensureQueryData(personQuery(params.id)),
  component: Handover,
})

const TERMS = "These assets belong to the company. I'll look after them, use them for work, report any loss or damage straight away, and hand them back when I'm asked to or when I leave."
const LETTER = /^(America\/|Pacific\/Honolulu)/.test(Intl.DateTimeFormat().resolvedOptions().timeZone)
const PAGE: [number, number] = LETTER ? [215.9, 279.4] : [210, 297]

/** Something to sign when a new starter gets their things. It prints on the company's own letterhead. */
function Handover() {
  const { id } = Route.useParams()
  const { org } = useSession()
  const { data: p } = useSuspenseQuery(personQuery(id))
  const [options, setOptions] = useState(() => ({ terms: TERMS, value: false, loans: true, ...store.get(`handover.${org.id}`, {}) }))
  const set = (patch: Partial<typeof options>) => setOptions((o) => { const next = { ...o, ...patch }; store.set(`handover.${org.id}`, next); return next })
  const items = p.equipment.filter((e) => options.loans || !e.dueOn)
  // The first page has the letterhead and the last the signatures, so both hold fewer rows.
  const pages: EquipmentRow[][] = [items.slice(0, 15)]
  for (let i = 15; i < items.length; i += 26) pages.push(items.slice(i, i + 26))
  if (pages.at(-1)!.length > (pages.length === 1 ? 11 : 18)) pages.push([])
  const sheets = pages.map((rows, i) => <Sheet key={i} p={p} rows={rows} first={i === 0} last={i === pages.length - 1} number={pages.length > 1 ? `${i + 1} of ${pages.length}` : ""} terms={options.terms} value={options.value} />)
  return (
    <Page title="Handover form" parent={{ to: `/people/${id}`, label: p.name }} actions={<Button disabled={!items.length} onClick={() => printPages(PAGE)}><PrinterIcon data-icon="inline-start" />Print</Button>}>
      {!p.equipment.length ? <EmptyState icon={<PackageIcon />} title="Nothing to hand over">Assign something to {p.name} first.</EmptyState> : (
        <div className="grid grid-cols-1 items-start gap-4 @4xl/page:grid-cols-[20rem_minmax(0,1fr)]">
          <Section title="What it says">
            <div className="flex flex-col gap-5">
              <Field label="What they agree to"><Textarea rows={7} maxLength={1200} value={options.terms} onChange={(e) => set({ terms: e.target.value })} /></Field>
              <SwitchRow label="Show what each one cost" checked={options.value} onChange={(value) => set({ value })} />
              <SwitchRow label="Include things on loan" checked={options.loans} onChange={(loans) => set({ loans })} />
              <p className="text-muted-foreground">The heading comes from your company details in Settings.</p>
            </div>
          </Section>
          <Preview page={PAGE} label="Preview of the first page">{sheets[0]}</Preview>
        </div>
      )}
      <PrintRoot>{sheets}</PrintRoot>
    </Page>
  )
}

const cell = { padding: "1.7mm 2mm 1.7mm 0", borderBottom: "0.2mm solid #ddd", textAlign: "left", verticalAlign: "top" } as const
const grey = { color: "#666" }

/** Ink on paper, so sizes are in millimetres and colours don't follow the theme. */
function Sheet({ p, rows, first, last, number, terms, value }: { p: { name: string; title: string | null; team: string | null }; rows: EquipmentRow[]; first: boolean; last: boolean; number: string; terms: string; value: boolean }) {
  const { org, today } = useSession()
  const s = org.settings
  const cost = new Intl.NumberFormat(undefined, { style: "currency", currency: org.currency, maximumFractionDigits: 0 })
  return (
    <div className="print-page" style={{ position: "relative", width: `${PAGE[0]}mm`, height: `${PAGE[1]}mm`, padding: "18mm 18mm 14mm", background: "#fff", color: "#111", fontFamily: "'Geist Variable', sans-serif", fontSize: "3.4mm", lineHeight: 1.45, overflow: "hidden" }}>
      {first && <>
        <div style={{ display: "flex", justifyContent: "space-between", gap: "10mm", paddingBottom: "6mm", borderBottom: `0.6mm solid ${s.accent || "#111"}` }}>
          <div>{org.logoFileId ? <img src={fileUrl(org.logoFileId)} alt="" style={{ maxHeight: "16mm", maxWidth: "60mm", objectFit: "contain" }} /> : <strong style={{ fontSize: "6mm", fontWeight: 650 }}>{org.name}</strong>}</div>
          <div style={{ textAlign: "right", fontSize: "2.9mm", ...grey }}>
            <div style={{ color: "#111", fontWeight: 600 }}>{s.legalName || org.name}</div>
            {s.registration && <div>{s.registration}</div>}<div style={{ whiteSpace: "pre-line" }}>{s.address}</div><div>{[s.phone, s.email].filter(Boolean).join(", ")}</div>
          </div>
        </div>
        <h2 style={{ fontSize: "6.4mm", fontWeight: 650, letterSpacing: "-0.02em", margin: "9mm 0 1.5mm" }}>Asset handover</h2>
        <p style={{ margin: "0 0 7mm" }}>To <strong style={{ fontWeight: 600 }}>{p.name}</strong>{(p.title || p.team) && `, ${[p.title, p.team].filter(Boolean).join(", ")}`}<span style={grey}> on {formatDate(today)} {today.slice(0, 4)}</span></p>
      </>}
      {rows.length > 0 && (
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead><tr>{["Asset", "Tag", "Serial number", "Condition", ...(value ? ["Cost"] : [])].map((h) => <th key={h} style={{ ...cell, ...grey, fontSize: "2.8mm", fontWeight: 500, ...(h === "Cost" ? { textAlign: "right", paddingRight: 0 } : {}) }}>{h}</th>)}</tr></thead>
          <tbody>{rows.map((e) => (
            <tr key={e.id}>
              <td style={{ ...cell, fontWeight: 550 }}>{e.name}{e.dueOn && <span style={{ ...grey, fontWeight: 400 }}>, until {formatDate(e.dueOn)}</span>}</td><td style={{ ...cell, fontFamily: "'Geist Mono Variable', monospace", fontSize: "3mm" }}>{e.assetTag}</td>
              <td style={{ ...cell, fontFamily: "'Geist Mono Variable', monospace", fontSize: "3mm" }}>{e.serial}</td><td style={cell}>{CONDITION[e.condition]}</td>
              {value && <td style={{ ...cell, textAlign: "right", paddingRight: 0 }}>{e.priceCents !== null && cost.format(e.priceCents / 100)}</td>}
            </tr>
          ))}</tbody>
        </table>
      )}
      {last && (
        <div style={{ position: "absolute", left: "18mm", right: "18mm", bottom: "20mm" }}>
          <p style={{ margin: "0 0 14mm", whiteSpace: "pre-line" }}>{terms}</p>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12mm" }}>
            {[p.name, `For ${s.legalName || org.name}`].map((who) => <div key={who} style={{ borderTop: "0.2mm solid #111", paddingTop: "1.5mm", display: "flex", justifyContent: "space-between" }}><span>{who}</span><span style={grey}>Date</span></div>)}
          </div>
        </div>
      )}
      {number && <span style={{ position: "absolute", right: "18mm", bottom: "9mm", fontSize: "2.7mm", ...grey }}>{number}</span>}
    </div>
  )
}
