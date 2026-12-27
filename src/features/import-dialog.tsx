import type { Condition } from "@shared/domain"
import { useNavigate } from "@tanstack/react-router"
import { cn } from "cn"
import { FileSpreadsheetIcon, TriangleAlertIcon } from "lucide-react"
import { useMemo, useRef, useState } from "react"
import { toast } from "sonner"
import { BusyButton } from "@/components/busy-button"
import { DialogContent, openDialog } from "@/components/dialogs"
import { Picker } from "@/components/picker"
import { Button } from "@/components/ui/button"
import { messageOf } from "@/lib/api"
import { downloadCsv, parseCsv } from "@/lib/csv"
import { act } from "@/lib/queries"
import { plural } from "@/lib/utils"

/** What we can take, and the headings people tend to use for it. */
const FIELDS = [
  { key: "name", label: "Name", names: ["name", "item", "item name", "equipment", "equipment name", "asset", "asset name", "description", "product"] },
  { key: "brand", label: "Brand", names: ["brand", "make", "manufacturer"] },
  { key: "model", label: "Model", names: ["model", "model number", "model name"] },
  { key: "serial", label: "Serial number", names: ["serial", "serial number", "serial no", "s/n", "sn", "serial_number"] },
  { key: "assetTag", label: "Asset tag", names: ["asset tag", "tag", "asset id", "asset number", "id", "code"] },
  { key: "assignedTo", label: "Assigned to", names: ["assigned to", "assigned", "assignee", "employee", "user", "owner", "holder", "with", "person", "custodian", "staff member"] },
  { key: "category", label: "Category", names: ["category", "type", "group"] },
  { key: "location", label: "Location", names: ["location", "room", "office", "storage", "site"] },
  { key: "condition", label: "Condition", names: ["condition", "state"] },
  { key: "purchasedOn", label: "Bought on", names: ["purchase date", "purchased", "date purchased", "bought on", "purchased on", "date bought", "bought", "purchase_date", "date"] },
  { key: "priceCents", label: "Price", names: ["price", "cost", "value", "purchase price", "amount"] },
  { key: "vendor", label: "Bought from", names: ["vendor", "supplier", "bought from", "store"] },
  { key: "warrantyUntil", label: "Warranty until", names: ["warranty", "warranty until", "warranty expiry", "warranty end", "warranty expires"] },
  { key: "notes", label: "Notes", names: ["notes", "comments", "comment", "remarks"] },
] as const
type Key = (typeof FIELDS)[number]["key"]

const CONDITIONS: Record<string, Condition> = { new: "new", "like new": "new", excellent: "good", good: "good", ok: "fair", okay: "fair", fair: "fair", used: "fair", poor: "poor", bad: "poor", broken: "broken", damaged: "broken" }

const valid = (y: number, m: number, d: number) => {
  const date = new Date(Date.UTC(y, m - 1, d))
  return date.getUTCMonth() === m - 1 && y > 1900 && y < 2200 ? date.toISOString().slice(0, 10) : null
}
/** `dayFirst` settles 03/04/2025, which is April in Johannesburg and March in New York. */
function readDate(raw: string, dayFirst: boolean): string | null {
  const iso = raw.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/)
  if (iso) return valid(+iso[1]!, +iso[2]!, +iso[3]!)
  const other = raw.match(/^(\d{1,2})[-/. ](\d{1,2})[-/. ](\d{2,4})$/)
  if (other) {
    const year = +other[3]! < 100 ? 2000 + +other[3]! : +other[3]!
    const [a, b] = [+other[1]!, +other[2]!]
    return dayFirst || a > 12 ? valid(year, b, a) : valid(year, a, b)
  }
  const parsed = new Date(raw)
  return Number.isNaN(parsed.getTime()) ? null : valid(parsed.getFullYear(), parsed.getMonth() + 1, parsed.getDate())
}
function readAmount(raw: string): number | null {
  const s = raw.replace(/[^\d.,-]/g, "")
  const at = Math.max(s.lastIndexOf("."), s.lastIndexOf(","))
  const decimals = at >= 0 && s.length - at - 1 <= 2
  const n = Number(decimals ? `${s.slice(0, at).replace(/[.,]/g, "") || 0}.${s.slice(at + 1) || 0}` : s.replace(/[.,]/g, ""))
  return s && Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : null
}

function ImportDialog({ close }: { close: () => void }) {
  const navigate = useNavigate()
  const input = useRef<HTMLInputElement>(null)
  const [table, setTable] = useState<string[][] | null>(null)
  const [map, setMap] = useState<Partial<Record<Key, string>>>({})
  const [over, setOver] = useState(false)
  const [progress, setProgress] = useState<string | null>(null)

  const load = async (file: File | undefined) => {
    if (!file) return
    if (/\.xlsx?$/i.test(file.name)) return void toast.error("Save the spreadsheet as CSV first: in Excel or Google Sheets, choose File, then Download or Save as, then CSV.")
    const rows = parseCsv(await file.text())
    if (rows.length < 2) return void toast.error("That file needs a row of headings and at least one row under it.")
    const headings = rows[0]!.map((h) => h.toLowerCase().trim())
    const used = new Set<number>()
    const guess: Partial<Record<Key, string>> = {}
    for (const f of FIELDS) {
      const at = headings.findIndex((h, i) => !used.has(i) && (f.names as readonly string[]).includes(h))
      if (at >= 0) { guess[f.key] = String(at); used.add(at) }
    }
    if (!guess.name) guess.name = "0"
    setMap(guess)
    setTable(rows)
  }

  const { items, problems } = useMemo(() => {
    const problems: string[] = []
    if (!table) return { items: [], problems }
    const cell = (row: string[], key: Key) => (map[key] === undefined ? "" : (row[Number(map[key])] ?? "").trim())
    const dates = table.slice(1).flatMap((r) => [cell(r, "purchasedOn"), cell(r, "warrantyUntil")])
    // One date like 25/03 proves the whole column is day first. With no proof either way, go by the browser's own habit.
    const parts = dates.map((d) => d.match(/^(\d{1,2})[-/. ](\d{1,2})[-/. ]\d{2,4}$/)).filter((m) => m !== null)
    const dayFirst = parts.some((m) => +m[1]! > 12) || (!parts.some((m) => +m[2]! > 12) && !/^en-US|^en-PH/.test(navigator.language))
    const items = table.slice(1).flatMap((row, i) => {
      const name = cell(row, "name")
      if (!name) { problems.push(`Row ${i + 2} has no name, so it's skipped.`); return [] }
      const date = (key: "purchasedOn" | "warrantyUntil") => {
        const raw = cell(row, key)
        const value = raw ? readDate(raw, dayFirst) : null
        if (raw && !value) problems.push(`Row ${i + 2}: “${raw}” isn't a date we can read, so it's left empty.`)
        return value
      }
      const price = cell(row, "priceCents")
      return [{
        name: name.slice(0, 120), brand: cell(row, "brand").slice(0, 80), model: cell(row, "model").slice(0, 80), serial: cell(row, "serial").slice(0, 100), assetTag: cell(row, "assetTag").slice(0, 30),
        category: cell(row, "category").slice(0, 40), location: cell(row, "location").slice(0, 60), assignedTo: cell(row, "assignedTo").slice(0, 200), condition: CONDITIONS[cell(row, "condition").toLowerCase()] ?? "good",
        purchasedOn: date("purchasedOn"), priceCents: price ? readAmount(price) : null, vendor: cell(row, "vendor").slice(0, 100), warrantyUntil: date("warrantyUntil"), notes: cell(row, "notes").slice(0, 4000),
      }]
    })
    return { items, problems }
  }, [table, map])

  const run = async () => {
    let done = 0
    try {
      for (; done < items.length; done += 500) {
        setProgress(items.length > 500 ? `Importing ${done} of ${items.length}` : "Importing")
        await act({ method: "POST", path: "/equipment/import", body: { rows: items.slice(done, done + 500) } })
      }
      close()
      toast.success(`${plural(items.length, "asset")} imported`, { action: { label: "Print labels", onClick: () => navigate({ to: "/labels" }) } })
      void navigate({ to: "/assets" })
    } catch (error) {
      toast.error(done ? `${done} assets were imported, then it stopped: ${messageOf(error)}` : messageOf(error))
    } finally {
      setProgress(null)
    }
  }

  return (
    <DialogContent size="lg" title="Import assets" description="From any spreadsheet, saved as CSV"
      footer={table && <><Button variant="outline" onClick={() => setTable(null)}>Choose another file</Button><BusyButton busy={progress !== null} disabled={!items.length} onClick={run}>Import {plural(items.length, "asset")}</BusyButton></>}>
      {!table ? (
        <div className="grid gap-4">
          <button type="button" onClick={() => input.current?.click()} onDragOver={(e) => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); void load(e.dataTransfer.files[0]) }}
            className={cn("grid place-items-center gap-2 rounded-xl border border-dashed border-input px-6 py-14 text-center hover:border-muted-foreground", over && "border-primary bg-primary/5")}>
            <FileSpreadsheetIcon className="size-7 stroke-[1.5] text-muted-foreground" /><span className="font-medium">Choose a CSV file<span className="max-md:hidden">, or drop it here</span></span>
            <span className="max-w-sm text-sm text-muted-foreground">Only a name is required. You'll match up the columns next, and any new people, categories and locations are created for you.</span>
          </button>
          <input ref={input} type="file" accept=".csv,text/csv,text/plain,.tsv" hidden onChange={(e) => { void load(e.target.files?.[0]); e.target.value = "" }} />
          <Button variant="link"  className="justify-self-start text-sm" onClick={() => downloadCsv("keep-template", FIELDS.map((f) => f.label), [["Sony FX3", "Sony", "ILME-FX3", "S01-1234567", "", "Thandi Nkosi", "Cameras", "Studio", "Good", "2025-03-14", 74999, "Orms", "2027-03-14", "Two batteries in the case"]])}>Download a template</Button>
        </div>
      ) : (
        <div className="grid gap-5">
          <div className="grid gap-x-4 gap-y-2.5 sm:grid-cols-2">
            {FIELDS.map((f) => (
              <label key={f.key} className="grid grid-cols-[6.5rem_1fr] items-center gap-2 text-sm"><span className={cn(map[f.key] === undefined && "text-muted-foreground")}>{f.label}</span>
                <Picker clearable={f.key !== "name"} label={f.label} value={map[f.key] ?? null} onChange={(v) => setMap({ ...map, [f.key]: v ?? undefined })} placeholder="Not in this file" options={table[0]!.map((h, i) => ({ value: String(i), label: h || `Column ${i + 1}`, hint: table[1]?.[i]?.slice(0, 18) }))} />
              </label>
            ))}
          </div>
          {problems.length > 0 && <div className="rounded-md bg-warning/10 px-3 py-2.5 text-sm text-foreground"><p className="flex items-center gap-2 font-medium"><TriangleAlertIcon className="size-4" />{plural(problems.length, "thing")} to check</p><ul className="mt-1 max-h-28 overflow-y-auto pl-6">{problems.slice(0, 50).map((p) => <li key={p}>{p}</li>)}</ul></div>}
          <div className="overflow-x-auto rounded-md border">
            <table className="w-full text-left text-sm"><thead className="border-b bg-muted text-xs text-muted-foreground"><tr>{["Name", "Assigned to", "Category", "Location", "Price"].map((h) => <th key={h} className="px-3 py-2 font-medium">{h}</th>)}</tr></thead>
              <tbody>{items.slice(0, 5).map((r, i) => <tr key={i} className="border-b last:border-0"><td className="px-3 py-2 font-medium">{r.name}</td><td className="px-3 py-2">{r.assignedTo}</td><td className="px-3 py-2">{r.category}</td><td className="px-3 py-2">{r.location}</td><td className="px-3 py-2 tabular-nums">{r.priceCents !== null && (r.priceCents / 100).toLocaleString()}</td></tr>)}</tbody>
            </table>
          </div>
          {progress && <p role="status" className="text-sm text-muted-foreground">{progress}…</p>}
        </div>
      )}
    </DialogContent>
  )
}
export const openImport = () => openDialog((close) => <ImportDialog close={close} />)
