import { parseScan } from "@shared/domain"
import { useQuery } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { Command } from "cmdk"
import { CalendarPlus, CreditCard, MessageSquarePlus, PackagePlus, ScanLine, SunMoon, Upload, UserPlus, Wrench } from "lucide-react"
import { useEffect, useState } from "react"
import { AssetTag } from "@/components/brand"
import { Thumb } from "@/components/item-thumb"
import { openDialog } from "@/components/ui/dialogs"
import { Avatar } from "@/components/ui/display"
import { commandItem } from "@/components/ui/picker"
import { EquipmentStatusBadge, RequestStatusBadge } from "@/lib/meta"
import { equipmentQuery, requestsQuery, subscriptionsQuery, useCatalog, useSession } from "@/lib/queries"
import { setTheme } from "@/lib/theme"
import { cn } from "@/lib/utils"
import { openBooking } from "./booking-form"
import { EquipmentForm } from "./equipment-form"
import { openImport } from "./import-dialog"
import { matches, toWords } from "./item-picker"
import { NAV } from "./nav"
import { openPerson } from "./person-form"
import { openRepair } from "./repair-form"
import { openRequest } from "./request-form"
import { openSubscription } from "./subscription-form"

let show: (() => void) | null = null
export const openPalette = () => show?.()
export const openEquipmentForm = () => openDialog((close) => <EquipmentForm close={close} />)

const item = cn(commandItem, "min-h-10 text-sm")
const group = "[&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:pb-1 [&_[cmdk-group-heading]]:pt-3 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:text-muted-foreground"

export function Palette() {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState("")
  const navigate = useNavigate()
  const { can } = useSession()
  const { members, category } = useCatalog()
  const equipment = useQuery({ ...equipmentQuery, enabled: open }).data ?? []
  const requests = useQuery({ ...requestsQuery, enabled: open }).data ?? []
  const subscriptions = useQuery({ ...subscriptionsQuery, enabled: open && can("subscriptions.manage") }).data?.subscriptions ?? []
  useEffect(() => { show = () => { setQuery(""); setOpen(true) }; return () => { show = null } }, [])

  const words = toWords(query)
  const hit = (...text: (string | null | undefined)[]) => { const t = text.join(" ").toLowerCase(); return words.every((w) => t.includes(w)) }
  const go = (run: () => void) => () => { setOpen(false); run() }

  const actions = [
    { label: "Scan a label", icon: ScanLine, run: () => navigate({ to: "/scan" }) },
    { label: "New request", icon: MessageSquarePlus, words: "report problem issue borrow", run: () => openRequest() },
    { label: "New booking", icon: CalendarPlus, words: "reserve", run: () => openBooking() },
    ...(can("equipment.manage") ? [
      { label: "Add equipment", icon: PackagePlus, words: "new item create", run: openEquipmentForm },
      { label: "Import a spreadsheet", icon: Upload, words: "csv excel", run: openImport },
      { label: "Log a repair or service", icon: Wrench, words: "maintenance", run: () => openRepair() },
    ] : []),
    ...(can("subscriptions.manage") ? [{ label: "Add a subscription", icon: CreditCard, words: "new software saas", run: () => openSubscription() }] : []),
    ...(can("people.manage") ? [{ label: "Add a person", icon: UserPlus, words: "invite team member", run: () => openPerson() }] : []),
    { label: "Switch between light and dark", icon: SunMoon, words: "theme", run: () => setTheme(document.documentElement.classList.contains("dark") ? "light" : "dark") },
  ].filter((a) => hit(a.label, "words" in a ? a.words : ""))
  const pages = NAV.flatMap((g) => g.items).filter((p) => (!p.needs || can(p.needs)) && hit(p.label, p.keywords))
  const code = query ? parseScan(query) : null
  const items = words.length ? equipment.filter((e) => matches(e, words, category.get(e.categoryId ?? "")?.name)).slice(0, 8) : []
  const people = words.length && can("people.view") ? members.filter((m) => hit(m.name, m.team)).slice(0, 5) : []
  const plans = words.length ? subscriptions.filter((s) => hit(s.name, s.team)).slice(0, 5) : []
  const asks = words.length ? requests.filter((r) => hit(`#${r.number}`, r.title, r.requesterName, r.equipmentName)).slice(0, 5) : []

  return (
    <Command.Dialog open={open} onOpenChange={setOpen} shouldFilter={false} loop label="Search Keep"
      overlayClassName="fixed inset-0 z-50 bg-black/40 data-[state=open]:animate-in data-[state=open]:fade-in-0"
      contentClassName="fixed inset-x-2 top-2 z-50 overflow-hidden rounded-xl bg-raised shadow-pop outline-none duration-100 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-98 sm:inset-x-auto sm:left-1/2 sm:top-[14vh] sm:w-[38rem] sm:-translate-x-1/2">
      <Command.Input value={query} onValueChange={setQuery} placeholder="Search equipment, people and requests, or type what you want to do" className="h-13 w-full border-b bg-transparent px-4.5 text-[15px] outline-none placeholder:text-muted-foreground/75" />
      <Command.List className="max-h-[min(26rem,65dvh)] overflow-y-auto overscroll-contain p-1.5 scrollbar-thin">
        <Command.Empty className="px-4 py-10 text-center text-sm text-muted-foreground">Nothing matches “{query}”.</Command.Empty>
        {code && <Command.Item value={`code-${code}`} className={item} onSelect={go(() => navigate({ to: "/s/$code", params: { code } }))}><ScanLine className="text-muted-foreground" />Open label {code}</Command.Item>}
        {items.length > 0 && <Command.Group heading="Equipment" className={group}>{items.map((e) => (
          <Command.Item key={e.id} value={e.id} className={item} onSelect={go(() => navigate({ to: "/equipment/$id", params: { id: e.id } }))}>
            <Thumb fileId={e.photoFileId} icon={category.get(e.categoryId ?? "")?.icon} className="size-7" /><span className="min-w-0 flex-1 truncate">{e.name}</span><AssetTag className="max-sm:hidden">{e.assetTag}</AssetTag><EquipmentStatusBadge status={e.status} condition={e.condition} />
          </Command.Item>
        ))}</Command.Group>}
        {people.length > 0 && <Command.Group heading="People" className={group}>{people.map((m) => (
          <Command.Item key={m.id} value={m.id} className={item} onSelect={go(() => navigate({ to: "/people/$id", params: { id: m.id } }))}><Avatar name={m.name} size="sm" /><span className="flex-1">{m.name}</span><span className="text-xs text-muted-foreground">{m.team}</span></Command.Item>
        ))}</Command.Group>}
        {asks.length > 0 && <Command.Group heading="Requests" className={group}>{asks.map((r) => (
          <Command.Item key={r.id} value={r.id} className={item} onSelect={go(() => navigate({ to: "/requests/$id", params: { id: r.id } }))}><span className="w-8 shrink-0 text-xs tabular-nums text-muted-foreground">#{r.number}</span><span className="min-w-0 flex-1 truncate">{r.title}</span><RequestStatusBadge status={r.status} /></Command.Item>
        ))}</Command.Group>}
        {plans.length > 0 && <Command.Group heading="Subscriptions" className={group}>{plans.map((s) => (
          <Command.Item key={s.id} value={s.id} className={item} onSelect={go(() => navigate({ to: "/subscriptions", search: { id: s.id } }))}><CreditCard className="text-muted-foreground" />{s.name}</Command.Item>
        ))}</Command.Group>}
        {actions.length > 0 && <Command.Group heading="Do something" className={group}>{actions.map((a) => (
          <Command.Item key={a.label} value={a.label} className={item} onSelect={go(() => void a.run())}><a.icon className="text-muted-foreground" />{a.label}</Command.Item>
        ))}</Command.Group>}
        {pages.length > 0 && <Command.Group heading="Go to" className={group}>{pages.map((p) => (
          <Command.Item key={p.label} value={`page-${p.label}`} className={item} onSelect={go(() => navigate({ to: p.to as "/" }))}><p.icon className="text-muted-foreground" />{p.label}</Command.Item>
        ))}</Command.Group>}
      </Command.List>
    </Command.Dialog>
  )
}
