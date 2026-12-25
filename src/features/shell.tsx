import type { Me } from "@shared/types"
import { parseScan } from "@shared/domain"
import { Link, Outlet, useNavigate, useRouter, useRouterState } from "@tanstack/react-router"
import { Check, ChevronsUpDown, House, Inbox, LogOut, Menu as MenuIcon, Monitor, Moon, Package, Plus, ScanLine, Search, Sun } from "lucide-react"
import { Fragment, useEffect, useState } from "react"
import { Mark, Wordmark } from "@/components/brand"
import { fileUrl } from "@/components/item-thumb"
import { Avatar, Kbd } from "@/components/ui/display"
import { Button } from "@/components/ui/button"
import { Segmented } from "@/components/ui/controls"
import { closeAllDialogs } from "@/components/ui/dialogs"
import { Dialog, DialogContent, Menu, MenuContent, MenuItem, MenuLabel, MenuSeparator, MenuTrigger } from "@/components/ui/overlay"
import { api } from "@/lib/api"
import { useSession } from "@/lib/queries"
import { setTheme, type Theme, useTheme } from "@/lib/theme"
import { cn, isEditable } from "@/lib/utils"
import { NAV } from "./nav"
import { Notifications } from "./notifications"
import { openPalette, Palette } from "./palette"
import { enter } from "./session"

const isMac = /Mac|iPhone|iPad/.test(navigator.platform)

function OrgLogo({ org, className }: { org: { name: string; logoFileId: string | null }; className?: string }) {
  return org.logoFileId
    ? <img src={fileUrl(org.logoFileId)} alt="" className={cn("size-7 shrink-0 rounded-md bg-white object-contain", className)} />
    : <span aria-hidden className={cn("grid size-7 shrink-0 place-content-center rounded-md bg-brand text-[13px] font-semibold text-white", className)}>{[...org.name][0]?.toUpperCase()}</span>
}

const signOut = () => api("POST", "/auth/logout").finally(() => enter("/login"))
const switchTo = (id: string) => api("POST", `/me/switch/${id}`).then(() => enter("/"))

function WorkspaceMenu({ me }: { me: Me }) {
  return (
    <Menu>
      <MenuTrigger className="flex h-11 w-full min-w-0 items-center gap-2.5 rounded-lg px-2 text-left hover:bg-foreground/5 data-[state=open]:bg-foreground/5">
        <OrgLogo org={me.org!} /><span className="min-w-0 flex-1 truncate font-semibold">{me.org!.name}</span><ChevronsUpDown className="size-3.5 shrink-0 text-muted-foreground" />
      </MenuTrigger>
      <MenuContent align="start" className="w-60">
        <MenuLabel>Workspaces</MenuLabel>
        {me.workspaces.map((w) => (
          <MenuItem key={w.id} onSelect={() => w.id !== me.org!.id && switchTo(w.id)}>
            <OrgLogo org={w} className="size-5 rounded-[5px] text-[10px]" /><span className="min-w-0 flex-1 truncate">{w.name}</span>{w.id === me.org!.id && <Check />}
          </MenuItem>
        ))}
        <MenuSeparator />
        <MenuItem asChild><Link to="/welcome"><Plus />New workspace</Link></MenuItem>
      </MenuContent>
    </Menu>
  )
}

export function ThemeSwitch({ className }: { className?: string }) {
  const theme = useTheme()
  return <Segmented<Theme> label="Theme" fill value={theme} onChange={setTheme} className={className}
    options={[{ value: "light", label: null, icon: <Sun />, title: "Light" }, { value: "dark", label: null, icon: <Moon />, title: "Dark" }, { value: "system", label: null, icon: <Monitor />, title: "Match this device" }]} />
}

function PersonMenu({ me }: { me: Me }) {
  return (
    <Menu>
      <MenuTrigger className="flex h-11 min-w-0 flex-1 items-center gap-2.5 rounded-lg px-2 text-left hover:bg-foreground/5 data-[state=open]:bg-foreground/5">
        <Avatar name={me.user.name} size="sm" /><span className="min-w-0 flex-1 truncate text-[13px] font-medium">{me.user.name}</span>
      </MenuTrigger>
      <MenuContent align="start" side="top" className="w-60">
        <MenuLabel className="truncate">{me.user.email}</MenuLabel>
        <MenuItem asChild><Link to="/settings/profile">Your profile</Link></MenuItem>
        <MenuSeparator /><div className="p-1"><ThemeSwitch /></div><MenuSeparator />
        <MenuItem onSelect={signOut}><LogOut />Sign out</MenuItem>
      </MenuContent>
    </Menu>
  )
}

function NavLinks({ onNavigate, large }: { onNavigate?: () => void; large?: boolean }) {
  const { me, can } = useSession()
  return NAV.map((group, i) => {
    const items = group.items.filter((item) => !item.needs || can(item.needs))
    return (
      <div key={group.label ?? i} className="grid gap-px">
        {group.label && <p className="px-2.5 pb-1 pt-4 text-xs text-muted-foreground">{group.label}</p>}
        {items.map((item) => (
          <Link key={item.to} to={item.to} onClick={onNavigate} activeOptions={{ exact: item.to === "/" }}
            className={cn("flex items-center gap-2.5 rounded-md px-2.5 text-[13px] font-medium text-foreground/75 hover:bg-foreground/5 hover:text-foreground data-[status=active]:bg-foreground/7 data-[status=active]:text-foreground [&_svg]:size-4 [&_svg]:text-muted-foreground data-[status=active]:[&_svg]:text-brand-text", large ? "h-11 text-[15px]" : "h-8")}>
            <item.icon /><span className="flex-1">{item.label}</span>
            {item.to === "/requests" && me.openRequests > 0 && <span className="rounded-full bg-brand px-1.5 text-[11px] font-semibold leading-4.5 tabular-nums text-white" aria-label={`${me.openRequests} open`}>{me.openRequests}</span>}
          </Link>
        ))}
      </div>
    )
  })
}

/** Handheld USB and Bluetooth scanners type a label's address very fast and press Enter. Catch that anywhere. */
function useKeyboard(onScan: (code: string) => void) {
  useEffect(() => {
    let buffer = ""
    let last = 0
    let slash: ReturnType<typeof setTimeout> | undefined
    const onKey = (e: KeyboardEvent) => {
      if (isEditable(e.target) || e.ctrlKey || e.metaKey || e.altKey) return
      // Generous enough for a slow Bluetooth scanner. Only a real label address gets past parseScan anyway.
      clearTimeout(slash)
      if (e.timeStamp - last > 120) buffer = ""
      last = e.timeStamp
      if (e.key === "Enter") {
        const code = buffer.length >= 9 ? parseScan(buffer) : null
        buffer = ""
        if (code) { e.preventDefault(); e.stopPropagation(); onScan(code) }
      } else if (e.key.length === 1) {
        buffer += e.key
        // A lone "/" jumps to search. One inside a scanned address is followed by more within a few milliseconds.
        const search = e.key === "/" && document.querySelector<HTMLInputElement>("#main input[type=search]")
        if (search) { e.preventDefault(); slash = setTimeout(() => search.focus(), 130) }
      }
    }
    window.addEventListener("keydown", onKey, true)
    return () => { clearTimeout(slash); window.removeEventListener("keydown", onKey, true) }
  }, [onScan])
}

let wedgeHandler: ((code: string) => void) | null = null
/** A page such as a stocktake can take over what a scan does while it's open. */
export function useScanTarget(handler: ((code: string) => void) | null) {
  useEffect(() => { wedgeHandler = handler; return () => { if (wedgeHandler === handler) wedgeHandler = null } }, [handler])
}

const tab = "relative flex flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-muted-foreground data-[status=active]:text-foreground [&_svg]:size-5.5"

export function Shell() {
  const { me } = useSession()
  const navigate = useNavigate()
  const [menuOpen, setMenuOpen] = useState(false)
  const path = useRouterState({ select: (s) => s.location.pathname })
  const router = useRouter()
  const [onScan] = useState(() => (code: string) => {
    const act = () => (wedgeHandler ? wedgeHandler(code) : void navigate({ to: "/s/$code", params: { code } }))
    if (router.state.status !== "pending") return act()
    // The next page decides what a scan means, so one that arrives while it's loading waits for it.
    const stop = router.subscribe("onResolved", () => { stop(); setTimeout(act) })
  })
  useKeyboard(onScan)

  useEffect(() => { closeAllDialogs(); setMenuOpen(false) }, [path])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); openPalette() }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])

  return (
    <div className="flex h-dvh flex-col md:flex-row">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-60 focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-primary-foreground">Skip to content</a>

      <aside aria-label="Main menu" className="hidden w-58 shrink-0 flex-col p-2 md:flex">
        <WorkspaceMenu me={me} />
        <div className="mt-2 grid gap-1.5 px-0.5">
          <button type="button" onClick={openPalette} className="flex h-8.5 items-center gap-2 rounded-md border border-input bg-background px-2.5 text-[13px] text-muted-foreground shadow-xs hover:border-muted-foreground/50 dark:bg-raised">
            <Search className="size-4" /><span className="flex-1 text-left">Search</span><Kbd>{isMac ? "⌘" : "Ctrl"} K</Kbd>
          </button>
        </div>
        <nav aria-label="Main" className="mt-3 min-h-0 flex-1 overflow-y-auto px-0.5 scrollbar-none"><NavLinks /></nav>
        <Button asChild variant="outline" className="mx-0.5 mb-2"><Link to="/scan"><ScanLine />Scan a label</Link></Button>
        <div className="flex items-center gap-1"><PersonMenu me={me} /><Notifications unread={me.unread} /></div>
      </aside>

      <header className="flex h-13 shrink-0 items-center gap-1 border-b bg-canvas px-3 md:hidden">
        <Link to="/" aria-label="Home" className="flex min-w-0 flex-1 items-center gap-2 font-semibold">{me.org!.logoFileId ? <OrgLogo org={me.org!} /> : <Mark className="size-6" />}<span className="truncate">{me.org!.name}</span></Link>
        <Button variant="ghost" size="icon" aria-label="Search" onClick={openPalette}><Search className="size-5" /></Button>
        <Notifications unread={me.unread} />
      </header>

      <main id="main" tabIndex={-1} className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto overscroll-contain bg-background outline-none scrollbar-thin md:my-2 md:mr-2 md:rounded-xl md:border">
        <Outlet />
      </main>

      <nav aria-label="Main" className="flex h-[calc(3.75rem+env(safe-area-inset-bottom))] shrink-0 border-t bg-canvas pb-[env(safe-area-inset-bottom)] md:hidden">
        <Link to="/" activeOptions={{ exact: true }} className={tab}><House />Home</Link>
        <Link to="/equipment" className={tab}><Package />Items</Link>
        <Link to="/scan" className="flex flex-1 items-center justify-center" aria-label="Scan a label"><span className="grid size-12 place-content-center rounded-2xl bg-brand text-white shadow-sm"><ScanLine className="size-6" /></span></Link>
        <Link to="/requests" className={tab}><Inbox />Requests{me.openRequests > 0 && <span className="absolute left-1/2 top-2 ml-2 size-2.5 rounded-full border-2 border-canvas bg-brand" aria-label={`${me.openRequests} open`} />}</Link>
        <button type="button" className={tab} onClick={() => setMenuOpen(true)}><MenuIcon />More</button>
      </nav>
      <Dialog open={menuOpen} onOpenChange={setMenuOpen}>
        <DialogContent title={<Wordmark />}>
          <nav aria-label="All pages" className="-mx-2 -mt-2">{<NavLinks large onNavigate={() => setMenuOpen(false)} />}</nav>
          <div className="mt-5 grid gap-4 border-t pt-4">
            {me.workspaces.length > 1 && <div className="grid gap-1">{me.workspaces.map((w) => (
              <Fragment key={w.id}>{w.id !== me.org!.id && <button type="button" onClick={() => switchTo(w.id)} className="flex h-10 items-center gap-2.5 text-sm"><OrgLogo org={w} className="size-6" />Switch to {w.name}</button>}</Fragment>
            ))}</div>}
            <ThemeSwitch />
            <Button variant="outline" onClick={signOut}><LogOut />Sign out</Button>
          </div>
        </DialogContent>
      </Dialog>
      <Palette />
    </div>
  )
}
