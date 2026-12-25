import type { AuditItem, AuditScanResult } from "@shared/types"
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute, useNavigate } from "@tanstack/react-router"
import { cn } from "cn"
import { CheckIcon, DownloadIcon, EllipsisIcon, ScanLineIcon, Trash2Icon, Undo2Icon, XIcon } from "lucide-react"
import { useCallback, useRef, useState } from "react"
import { toast } from "sonner"
import { AssetTag } from "@/components/brand"
import { BusyButton } from "@/components/busy-button"
import { confirm, DialogContent, openDialog } from "@/components/dialogs"
import { EmptyState } from "@/components/empty-state"
import { Views } from "@/components/filters"
import { CheckRow } from "@/components/form"
import { Page } from "@/components/page"
import { Row, Rows, RowText } from "@/components/section"
import { Button } from "@/components/ui/button"
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Progress } from "@/components/ui/progress"
import { beep, Scanner } from "@/features/scanner"
import { useScanTarget } from "@/features/shell"
import { api, messageOf } from "@/lib/api"
import { downloadCsv } from "@/lib/csv"
import { formatDateTime, timeAgo } from "@/lib/format"
import { AssetStatusBadge } from "@/lib/meta"
import { auditQuery, useAct, useCatalog } from "@/lib/queries"
import { plural } from "@/lib/utils"

export const Route = createFileRoute("/_app/stocktakes/$id")({
  loader: ({ context, params }) => context.queryClient.ensureQueryData(auditQuery(params.id)),
  component: Stocktake,
})

const TONE = { found: "bg-success text-white", already: "bg-white/90 text-black", extra: "bg-warning text-black", bad: "bg-destructive text-white" }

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
    { value: "missing", label: done ? "Not found" : "Still to find", test: (i: AuditItem) => i.expected && !i.scannedAt },
    { value: "found", label: "Found", test: (i: AuditItem) => i.expected && i.scannedAt !== null },
    { value: "extra", label: "Not expected", test: (i: AuditItem) => !i.expected },
  ]
  const rows = audit.items.filter(views.find((v) => v.value === view)!.test)
  if (view === "found") rows.sort((a, b) => b.scannedAt! - a.scannedAt!)
  const share = audit.expected ? (audit.found / audit.expected) * 100 : 0

  const finish = () => openDialog((close) => <Finish items={audit.items} close={close} onDone={(markMissingLost) => run({ method: "POST", path: `/audits/${id}/complete`, body: { markMissingLost } }, "Stocktake finished")} />)
  const remove = async () => { if (await confirm({ title: `Delete ${audit.name}?`, body: "The assets aren't affected.", action: "Delete", danger: true }) && await run({ method: "DELETE", path: `/audits/${id}` }, "Stocktake deleted")) void navigate({ to: "/stocktakes" }) }
  const exportAll = () => downloadCsv(audit.name, ["Asset", "Asset tag", "Result", "Status", "With", "Location", "Scanned", "Scanned by"], audit.items.map((i) => [i.name, i.assetTag, i.expected ? (i.scannedAt ? "Found" : "Not found") : "Not expected", i.status, member.get(i.holderId ?? "")?.name, location.get(i.locationId ?? "")?.name, i.scannedAt ? formatDateTime(i.scannedAt) : "", i.scannedBy]))

  return (
    <Page title={audit.name} width="medium" parent={{ to: "/stocktakes", label: "Stocktakes" }}
      tabs={<Views value={view} onChange={setView} options={views.map((v) => ({ ...v, count: audit.items.filter(v.test).length }))} />}
      actions={<>
        {!done && <Button onClick={() => setScanning(!scanning)}><ScanLineIcon data-icon="inline-start" />{scanning ? "Close camera" : "Scan with camera"}</Button>}
        {!done && <Button variant="outline" onClick={finish}>Finish</Button>}
        <DropdownMenu>
          <DropdownMenuTrigger asChild><Button variant="outline" size="icon" aria-label="More"><EllipsisIcon /></Button></DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuGroup><DropdownMenuItem onSelect={exportAll}><DownloadIcon />Export</DropdownMenuItem></DropdownMenuGroup><DropdownMenuSeparator />
            <DropdownMenuGroup><DropdownMenuItem variant="destructive" onSelect={remove}><Trash2Icon />Delete</DropdownMenuItem></DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      </>}>
      <div className={cn("grid grid-cols-1 items-start gap-4", scanning && !done && "@3xl/page:grid-cols-[20rem_minmax(0,1fr)]")}>
        {scanning && !done && <Scanner className="@3xl/page:sticky @3xl/page:top-18" onCode={(code) => void scan({ code })}>{last && <p role="status" className={cn("absolute inset-x-3 bottom-3 animate-in rounded-lg px-3 py-2.5 text-center text-sm font-medium fade-in-0 slide-in-from-bottom-2", TONE[last.tone])}>{last.text}</p>}</Scanner>}
        <div className="flex min-w-0 flex-col gap-4">
          <Card>
            <CardHeader><CardTitle className="text-2xl font-semibold tracking-tight tabular-nums">{audit.found}<span className="ml-2 text-sm font-normal tracking-normal text-muted-foreground">of {plural(audit.expected, "asset")} found</span></CardTitle><CardAction className="text-muted-foreground">{done ? `Finished ${timeAgo(audit.completedAt!)}` : audit.scope}</CardAction></CardHeader>
            <CardContent className="flex flex-col gap-3"><Progress value={share} aria-label="Found" />{!done && !scanning && <CardDescription>{last ? last.text : "Scan labels with the camera, use a handheld scanner, or tick assets off below."}</CardDescription>}</CardContent>
          </Card>
          <Card className="py-0">
            {rows.length ? <Rows>{rows.map((i) => (
              <li key={i.equipmentId}><Row>
                <RowText title={i.name}>{i.scannedAt ? `${i.scannedBy}, ${timeAgo(i.scannedAt)}` : i.holderId ? `With ${member.get(i.holderId)?.name}` : location.get(i.locationId ?? "")?.name}</RowText>
                <AssetTag className="max-sm:hidden">{i.assetTag}</AssetTag>
                {i.status !== "available" && <AssetStatusBadge status={i.status} />}
                {!done && (i.scannedAt ? <Button variant="ghost" size="icon-sm" aria-label={`Undo ${i.name}`} onClick={() => run({ method: "POST", path: `/audits/${id}/unscan`, body: { equipmentId: i.equipmentId } })}>{i.expected ? <Undo2Icon /> : <XIcon />}</Button> : <Button variant="outline" size="sm" onClick={() => scan({ equipmentId: i.equipmentId })}><CheckIcon data-icon="inline-start" />Found</Button>)}
              </Row></li>
            ))}</Rows> : <EmptyState icon={<CheckIcon />} title={view === "missing" ? "Everything's been found" : "Nothing here yet"} />}
          </Card>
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
    <DialogContent size="sm" title="Finish this stocktake?" footer={<><Button variant="outline" onClick={close}>Keep counting</Button><BusyButton busy={busy} onClick={async () => { setBusy(true); if (await onDone(lost)) close(); setBusy(false) }}>Finish</BusyButton></>}>
      <div className="flex flex-col gap-4 text-muted-foreground">
        {left.length === 0 ? <p>Everything was found.</p> : <p>{plural(left.length, "asset")} {left.length === 1 ? "wasn't" : "weren't"} scanned.{left.length > unexplained && ` ${left.length - unexplained} of those ${left.length - unexplained === 1 ? "is" : "are"} with someone or in repair.`}</p>}
        {unexplained > 0 && <CheckRow className="text-foreground" checked={lost} onChange={setLost} label={`Mark ${plural(unexplained, "missing asset")} as lost`} hint="Scanning one later brings it back." />}
      </div>
    </DialogContent>
  )
}
