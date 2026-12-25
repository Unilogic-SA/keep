import type { AuditItem, AuditScanResult } from "@shared/types"
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute, useNavigate } from "@tanstack/react-router"
import { Check, Download, Ellipsis, ScanLine, Trash2, Undo2, X } from "lucide-react"
import { useCallback, useRef, useState } from "react"
import { toast } from "sonner"
import { AssetTag } from "@/components/brand"
import { Page } from "@/components/page"
import { Button } from "@/components/ui/button"
import { CheckRow } from "@/components/ui/controls"
import { confirm, openDialog } from "@/components/ui/dialogs"
import { Empty, Panel } from "@/components/ui/display"
import { DialogContent, Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from "@/components/ui/overlay"
import { beep, Scanner } from "@/features/scanner"
import { useScanTarget } from "@/features/shell"
import { ViewTabs } from "@/features/view-tabs"
import { api, messageOf } from "@/lib/api"
import { downloadCsv } from "@/lib/csv"
import { formatDateTime, timeAgo } from "@/lib/format"
import { EquipmentStatusBadge } from "@/lib/meta"
import { auditQuery, useAct, useCatalog } from "@/lib/queries"
import { cn, plural } from "@/lib/utils"

export const Route = createFileRoute("/_app/stocktakes/$id")({
  loader: ({ context, params }) => context.queryClient.ensureQueryData(auditQuery(params.id)),
  component: Stocktake,
})

const TONE = { found: "bg-good text-white", already: "bg-white/90 text-black", extra: "bg-warn text-black", bad: "bg-danger text-white" }

function Stocktake() {
  const { id } = Route.useParams()
  const client = useQueryClient()
  const { data: audit } = useSuspenseQuery({ ...auditQuery(id), refetchInterval: (q) => (q.state.data?.completedAt ? false : 15_000) })
  const { member, location } = useCatalog()
  const navigate = useNavigate()
  const { run } = useAct()
  const [view, setView] = useState("missing")
  const [scanning, setScanning] = useState(false)
  const [last, setLast] = useState<{ text: string; tone: keyof typeof TONE } | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const done = audit.completedAt !== null

  const say = (text: string, tone: keyof typeof TONE) => {
    clearTimeout(timer.current)
    setLast({ text, tone })
    timer.current = setTimeout(() => setLast(null), 3000)
  }
  /** Only this page refetches: refreshing everything after each scan would be slow with a hundred to go. */
  const scan = useCallback(async (body: { code: string } | { equipmentId: string }) => {
    try {
      const r = await api<AuditScanResult>("POST", `/audits/${id}/scan`, body)
      beep()
      say(r.outcome === "found" ? r.name : r.outcome === "already" ? `${r.name}, already counted` : `${r.name} wasn't expected here`, r.outcome)
      void client.invalidateQueries({ queryKey: ["audits"] })
    } catch (error) {
      beep(false)
      say(messageOf(error), "bad")
      if (!("code" in body)) toast.error(messageOf(error))
    }
  }, [id, client])
  useScanTarget(done ? null : (code) => void scan({ code }))

  const views = [
    { key: "missing", label: done ? "Not found" : "Still to find", test: (i: AuditItem) => i.expected && !i.scannedAt, always: true },
    { key: "found", label: "Found", test: (i: AuditItem) => i.expected && i.scannedAt !== null, always: true },
    { key: "extra", label: "Not expected", test: (i: AuditItem) => !i.expected },
  ]
  const rows = audit.items.filter(views.find((v) => v.key === view)!.test)
  if (view === "found") rows.sort((a, b) => b.scannedAt! - a.scannedAt!)
  const share = audit.expected ? (audit.found / audit.expected) * 100 : 0

  const finish = () => openDialog((close) => <Finish items={audit.items} close={close} onDone={(markMissingLost) => run({ method: "POST", path: `/audits/${id}/complete`, body: { markMissingLost } }, "Stocktake finished")} />)
  const remove = async () => { if (await confirm({ title: `Delete ${audit.name}?`, body: "The equipment isn't affected.", action: "Delete", danger: true }) && await run({ method: "DELETE", path: `/audits/${id}` }, "Stocktake deleted")) void navigate({ to: "/stocktakes" }) }
  const exportAll = () => downloadCsv(audit.name, ["Item", "Asset tag", "Result", "Status", "With", "Location", "Scanned", "Scanned by"], audit.items.map((i) => [i.name, i.assetTag, i.expected ? (i.scannedAt ? "Found" : "Not found") : "Not expected", i.status, member.get(i.holderId ?? "")?.name, location.get(i.locationId ?? "")?.name, i.scannedAt ? formatDateTime(i.scannedAt) : "", i.scannedBy]))

  return (
    <Page title={audit.name} back={{ to: "/stocktakes", label: "Stocktakes" }} actions={<>
      {!done && <Button variant="brand" onClick={() => setScanning(!scanning)}><ScanLine />{scanning ? "Close camera" : "Scan with camera"}</Button>}
      {!done && <Button variant="outline" onClick={finish}>Finish</Button>}
      <Menu><MenuTrigger asChild><Button variant="outline" size="icon" aria-label="More"><Ellipsis /></Button></MenuTrigger><MenuContent><MenuItem onSelect={exportAll}><Download />Export</MenuItem><MenuSeparator /><MenuItem danger onSelect={remove}><Trash2 />Delete</MenuItem></MenuContent></Menu>
    </>}>
      <div className={cn("grid grid-cols-1 items-start gap-6", scanning && "md:grid-cols-[20rem_minmax(0,1fr)]")}>
        {scanning && !done && <Scanner className="md:sticky md:top-6" onCode={(code) => void scan({ code })}>{last && <p role="status" className={cn("absolute inset-x-3 bottom-3 rounded-lg px-3 py-2.5 text-center text-sm font-medium animate-in fade-in-0 slide-in-from-bottom-2", TONE[last.tone])}>{last.text}</p>}</Scanner>}
        <div className="min-w-0">
          <Panel className="mb-5 p-4">
            <div className="flex items-baseline justify-between gap-4"><p className="text-3xl font-semibold tracking-tight tabular-nums">{audit.found}<span className="ml-2 text-sm font-normal tracking-normal text-muted-foreground">of {plural(audit.expected, "item")} found</span></p><p className="text-[13px] text-muted-foreground">{done ? `Finished ${timeAgo(audit.completedAt!)}` : audit.scope}</p></div>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-foreground/8" role="progressbar" aria-label="Found" aria-valuenow={Math.round(share)} aria-valuemin={0} aria-valuemax={100}><div className="h-full rounded-full bg-chart transition-[width] duration-300" style={{ width: `${share}%` }} /></div>
            {!done && !scanning && <p className="mt-3 text-[13px] text-muted-foreground">{last ? last.text : "Scan labels with the camera, use a handheld scanner, or tick items off below."}</p>}
          </Panel>
          <ViewTabs views={views.map((v) => ({ ...v, count: audit.items.filter(v.test).length }))} value={view} onChange={setView} />
          <ul>{rows.map((i) => (
            <li key={i.equipmentId} className="flex min-h-14 items-center gap-3 border-b px-2 py-2">
              <div className="min-w-0 flex-1"><p className="truncate font-medium">{i.name}</p><p className="truncate text-[13px] text-muted-foreground">{i.scannedAt ? `${i.scannedBy}, ${timeAgo(i.scannedAt)}` : i.holderId ? `With ${member.get(i.holderId)?.name}` : location.get(i.locationId ?? "")?.name}</p></div>
              <AssetTag className="max-sm:hidden">{i.assetTag}</AssetTag>
              {i.status !== "available" && <EquipmentStatusBadge status={i.status} />}
              {!done && (i.scannedAt ? <Button variant="ghost" size="icon-sm" aria-label={`Undo ${i.name}`} onClick={() => run({ method: "POST", path: `/audits/${id}/unscan`, body: { equipmentId: i.equipmentId } })}>{i.expected ? <Undo2 /> : <X />}</Button> : <Button variant="outline" size="sm" onClick={() => scan({ equipmentId: i.equipmentId })}><Check />Found</Button>)}
            </li>
          ))}</ul>
          {!rows.length && <Empty icon={<Check />} title={view === "missing" ? "Everything's been found" : "Nothing here yet"} />}
        </div>
      </div>
    </Page>
  )
}

function Finish({ items, close, onDone }: { items: AuditItem[]; close: () => void; onDone: (lost: boolean) => Promise<boolean> }) {
  const [lost, setLost] = useState(false)
  const [busy, setBusy] = useState(false)
  const left = items.filter((i) => i.expected && !i.scannedAt)
  const unexplained = left.filter((i) => i.status === "available").length
  return (
    <DialogContent size="sm" title="Finish this stocktake?" footer={<><Button variant="outline" onClick={close}>Keep counting</Button><Button busy={busy} onClick={async () => { setBusy(true); if (await onDone(lost)) close(); setBusy(false) }}>Finish</Button></>}>
      <div className="grid gap-4 text-muted-foreground">
        {left.length === 0 ? <p>Everything was found.</p> : <p>{plural(left.length, "item")} {left.length === 1 ? "wasn't" : "weren't"} scanned.{left.length > unexplained && ` ${left.length - unexplained} of those ${left.length - unexplained === 1 ? "is" : "are"} checked out or in repair.`}</p>}
        {unexplained > 0 && <CheckRow className="text-foreground" checked={lost} onChange={setLost} label={`Mark ${plural(unexplained, "missing item")} as lost`} hint="Scanning one later brings it back." />}
      </div>
    </DialogContent>
  )
}
