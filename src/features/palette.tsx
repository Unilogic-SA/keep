import { parseScan } from "@shared/domain"
import { useQuery } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { CalendarPlusIcon, CreditCardIcon, MessageSquarePlusIcon, PackagePlusIcon, ScanLineIcon, SunMoonIcon, UploadIcon, UserPlusIcon, WrenchIcon } from "lucide-react"
import { useEffect, useState } from "react"
import { AssetTag } from "@/components/brand"
import { openDialog } from "@/components/dialogs"
import { PersonAvatar } from "@/components/person"
import { Thumb } from "@/components/thumb"
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandShortcut } from "@/components/ui/command"
import { Button } from "@/components/ui/button"
import { Dialog, DialogClose, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { AssetStatusBadge, RequestStatusBadge } from "@/lib/meta"
import { equipmentQuery, requestsQuery, subscriptionsQuery, useCatalog, useSession } from "@/lib/queries"
import { setTheme } from "@/lib/theme"
import { openBooking } from "./booking-form"
import { EquipmentForm } from "./equipment-form"
import { useIsMobile } from "@/hooks/use-mobile"
import { openImport } from "./import-dialog"
import { matches, toWords } from "./item-picker"
import { PAGES, SETTINGS } from "./nav"
import { openPerson } from "./person-form"
import { openRepair } from "./repair-form"
import { openRequest } from "./request-form"
import { SETTINGS_PAGES } from "./settings"
import { openSubscription } from "./subscription-form"

let show: (() => void) | null = null
export const openPalette = () => show?.()
export const openEquipmentForm = () => openDialog((close) => <EquipmentForm close={close} />)

export function Palette() {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState("")
  const navigate = useNavigate()
  const { can, today } = useSession()
  const { members, category } = useCatalog()
  const equipment = useQuery({ ...equipmentQuery, enabled: open }).data ?? []
  const requests = useQuery({ ...requestsQuery, enabled: open }).data ?? []
  const subscriptions = useQuery({ ...subscriptionsQuery, enabled: open && can("subscriptions.manage") }).data?.subscriptions ?? []
  useEffect(() => { show = () => { setQuery(""); setOpen(true) }; return () => { show = null } }, [])

  const isMobile = useIsMobile()
  const words = toWords(query)
  const hit = (...text: (string | null | undefined)[]) => { const t = text.join(" ").toLowerCase(); return words.every((w) => t.includes(w)) }
  const go = (run: () => void) => () => { setOpen(false); run() }

  const actions = [
    { label: "Scan a label", icon: ScanLineIcon, run: () => navigate({ to: "/scan" }) },
    { label: "New request", icon: MessageSquarePlusIcon, words: "report problem issue borrow", run: () => openRequest() },
    { label: "New booking", icon: CalendarPlusIcon, words: "reserve", run: () => openBooking() },
    ...(can("equipment.manage") ? [
      { label: "Add an asset", icon: PackagePlusIcon, words: "new equipment item create", run: openEquipmentForm },
      { label: "Import a spreadsheet", icon: UploadIcon, words: "csv excel", run: openImport },
      { label: "Log a repair or service", icon: WrenchIcon, words: "maintenance", run: () => openRepair() },
    ] : []),
    ...(can("subscriptions.manage") ? [{ label: "Add a subscription", icon: CreditCardIcon, words: "new software saas", run: () => openSubscription() }] : []),
    ...(can("people.manage") ? [{ label: "Add a person", icon: UserPlusIcon, words: "invite team member", run: () => openPerson() }] : []),
    { label: "Switch between light and dark", icon: SunMoonIcon, words: "theme", run: () => setTheme(document.documentElement.classList.contains("dark") ? "light" : "dark") },
  ].filter((a) => hit(a.label, "words" in a ? a.words : ""))
  const pages = [...PAGES, SETTINGS].filter((p) => (!p.needs || can(p.needs)) && hit(p.label, p.keywords))
  // Every settings page can be searched for, but listing them all up front would only get in the way.
  const settings = words.length ? SETTINGS_PAGES.flatMap((g) => g.items).filter((p) => (!p.needs || can(p.needs)) && hit(p.label, p.keywords, "settings")) : []
  const code = query ? parseScan(query) : null
  const items = words.length ? equipment.filter((e) => matches(e, words, category.get(e.categoryId ?? "")?.name)).slice(0, 8) : []
  const people = words.length && can("people.view") ? members.filter((m) => hit(m.name, m.team)).slice(0, 5) : []
  const plans = words.length ? subscriptions.filter((s) => hit(s.name, s.team)).slice(0, 5) : []
  const asks = words.length ? requests.filter((r) => hit(`#${r.number}`, r.title, r.requesterName, r.equipmentName)).slice(0, 5) : []

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent showCloseButton={false} aria-describedby={undefined} className="top-2 translate-y-0 max-md:max-w-[calc(100%-1rem)] overflow-hidden rounded-xl! p-0 sm:top-[14vh] sm:max-w-xl">
        <DialogTitle className="sr-only">Search</DialogTitle>
        <Command shouldFilter={false} loop className="**:[[cmdk-group-heading]]:pt-3 **:[[cmdk-item]]:min-h-9 pointer-coarse:**:[[cmdk-item]]:min-h-11">
          <div className="flex items-center *:first:flex-1"><CommandInput value={query} onValueChange={setQuery} autoCapitalize="none" autoCorrect="off" enterKeyHint="go" placeholder={isMobile ? "Search assets, people and more" : "Search assets and people, or type what you want to do"} />{isMobile && <DialogClose asChild><Button variant="ghost" className="mt-1 px-2.5">Cancel</Button></DialogClose>}</div>
          <CommandList className="max-h-[min(28rem,65dvh)] scrollbar-thin overscroll-contain max-md:max-h-[calc(var(--room,92dvh)-5.5rem)]">
            <CommandEmpty>Nothing matches “{query}”.</CommandEmpty>
            {code && <CommandGroup><CommandItem value={`code-${code}`} onSelect={go(() => navigate({ to: "/s/$code", params: { code } }))}><ScanLineIcon />Open label {code}</CommandItem></CommandGroup>}
            {people.length > 0 && <CommandGroup heading="People">{people.map((m) => (
              <CommandItem key={m.id} value={m.id} onSelect={go(() => navigate({ to: "/people/$id", params: { id: m.id } }))}><PersonAvatar name={m.name} size="sm" left={!m.active} />{m.name}{m.team && <CommandShortcut className="tracking-normal">{m.team}</CommandShortcut>}</CommandItem>
            ))}</CommandGroup>}
            {items.length > 0 && <CommandGroup heading="Assets">{items.map((e) => (
              <CommandItem key={e.id} value={e.id} onSelect={go(() => navigate({ to: "/assets/$id", params: { id: e.id } }))}>
                <Thumb fileId={e.photoFileId} icon={category.get(e.categoryId ?? "")?.icon} className="size-7" /><span className="min-w-0 flex-1 truncate">{e.name}</span><AssetTag className="max-sm:hidden">{e.assetTag}</AssetTag><AssetStatusBadge status={e.status} condition={e.condition} dueOn={e.dueOn} today={today} />
              </CommandItem>
            ))}</CommandGroup>}
            {asks.length > 0 && <CommandGroup heading="Requests">{asks.map((r) => (
              <CommandItem key={r.id} value={r.id} onSelect={go(() => navigate({ to: "/requests/$id", params: { id: r.id } }))}><span className="w-8 shrink-0 text-xs text-muted-foreground tabular-nums">#{r.number}</span><span className="min-w-0 flex-1 truncate">{r.title}</span><RequestStatusBadge status={r.status} /></CommandItem>
            ))}</CommandGroup>}
            {plans.length > 0 && <CommandGroup heading="Subscriptions">{plans.map((s) => <CommandItem key={s.id} value={s.id} onSelect={go(() => navigate({ to: "/subscriptions", search: { id: s.id } }))}><CreditCardIcon />{s.name}</CommandItem>)}</CommandGroup>}
            {actions.length > 0 && <CommandGroup heading="Do something">{actions.map((a) => <CommandItem key={a.label} value={a.label} onSelect={go(() => void a.run())}><a.icon />{a.label}</CommandItem>)}</CommandGroup>}
            {pages.length > 0 && <CommandGroup heading="Go to">{pages.map((p) => <CommandItem key={p.label} value={`page-${p.label}`} onSelect={go(() => navigate({ to: p.to as "/", search: p.view ? { view: p.view } : {} }))}><p.icon />{p.label}</CommandItem>)}</CommandGroup>}
            {settings.length > 0 && <CommandGroup heading="Settings">{settings.map((p) => <CommandItem key={p.label} value={`settings-${p.label}`} onSelect={go(() => navigate({ to: p.to as "/" }))}><p.icon />{p.label}</CommandItem>)}</CommandGroup>}
          </CommandList>
        </Command>
      </DialogContent>
    </Dialog>
  )
}
