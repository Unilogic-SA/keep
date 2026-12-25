import { parseScan, ROLE_META } from "@shared/domain"
import { Link, type LinkProps, Outlet, useNavigate, useRouter, useRouterState } from "@tanstack/react-router"
import { cn } from "cn"
import { CheckIcon, ChevronRightIcon, ChevronsUpDownIcon, HouseIcon, InboxIcon, LogOutIcon, PackageIcon, PaletteIcon, PlusIcon, ScanLineIcon, SearchIcon, UserIcon, UsersRoundIcon, CalendarRangeIcon } from "lucide-react"
import { useEffect, useLayoutEffect, useState } from "react"
import { closeAllDialogs } from "@/components/dialogs"
import { usePlace } from "@/components/page"
import { PersonAvatar } from "@/components/person"
import { fileUrl } from "@/components/thumb"
import { Tip } from "@/components/tip"
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Kbd, KbdGroup } from "@/components/ui/kbd"
import { Separator } from "@/components/ui/separator"
import {
  Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupContent, SidebarHeader, SidebarInset, SidebarMenu, SidebarMenuButton,
  SidebarMenuItem, SidebarMenuSub, SidebarMenuSubButton, SidebarMenuSubItem, SidebarProvider, SidebarRail, SidebarTrigger, useSidebar,
} from "@/components/ui/sidebar"
import { api } from "@/lib/api"
import { applyBrand, orgBrand } from "@/lib/brand"
import { useSession } from "@/lib/queries"
import { isEditable, store } from "@/lib/utils"
import { NAV, type NavItem, type NavSection, SETTINGS } from "./nav"
import { Notifications } from "./notifications"
import { openPalette, Palette } from "./palette"
import { enter } from "./session"

export const isMac = /Mac|iPhone|iPad/.test(navigator.platform)

/** The company's logo, or its initial on its own colour. */
export function OrgLogo({ org, className }: { org: { name: string; logoFileId: string | null }; className?: string }) {
  return org.logoFileId
    ? <img src={fileUrl(org.logoFileId)} alt="" className={cn("size-8 shrink-0 rounded-lg bg-white object-contain", className)} />
    : <span aria-hidden className={cn("grid size-8 shrink-0 place-content-center rounded-lg bg-primary text-sm font-semibold text-primary-foreground", className)}>{[...org.name][0]?.toUpperCase()}</span>
}

export const signOut = () => api("POST", "/auth/logout").finally(() => enter("/login"))
export const switchTo = (id: string) => api("POST", `/me/switch/${id}`).then(() => enter("/"))

function WorkspaceMenu() {
  const { me, org, member } = useSession()
  const { isMobile } = useSidebar()
  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <SidebarMenuButton size="lg" className="data-[state=open]:bg-sidebar-accent">
              <OrgLogo org={org} />
              <span className="grid min-w-0 flex-1 text-left leading-tight"><span className="truncate font-medium">{org.name}</span><span className="truncate text-xs text-muted-foreground">{ROLE_META[member.role].label}</span></span>
              <ChevronsUpDownIcon className="ml-auto text-muted-foreground" />
            </SidebarMenuButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" side={isMobile ? "bottom" : "right"} sideOffset={isMobile ? 4 : 8} className="w-60">
            <DropdownMenuGroup>
              <DropdownMenuLabel>Workspaces</DropdownMenuLabel>
              {me.workspaces.map((w) => (
                <DropdownMenuItem key={w.id} onSelect={() => { if (w.id !== org.id) void switchTo(w.id) }}>
                  <OrgLogo org={w} className="size-6 rounded-md text-xs" /><span className="min-w-0 flex-1 truncate">{w.name}</span>{w.id === org.id && <CheckIcon />}
                </DropdownMenuItem>
              ))}
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuGroup><DropdownMenuItem asChild><Link to="/welcome"><PlusIcon />New workspace</Link></DropdownMenuItem></DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  )
}

function PersonMenu() {
  const { me } = useSession()
  const { isMobile } = useSidebar()
  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <SidebarMenuButton size="lg" className="data-[state=open]:bg-sidebar-accent">
              <PersonAvatar name={me.user.name} />
              <span className="grid min-w-0 flex-1 text-left leading-tight"><span className="truncate font-medium">{me.user.name}</span><span className="truncate text-xs text-muted-foreground">{me.user.email}</span></span>
              <ChevronsUpDownIcon className="ml-auto text-muted-foreground" />
            </SidebarMenuButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" side={isMobile ? "top" : "right"} sideOffset={isMobile ? 4 : 8} className="w-56">
            <DropdownMenuGroup>
              <DropdownMenuItem asChild><Link to="/settings/profile"><UserIcon />Your profile</Link></DropdownMenuItem>
              <DropdownMenuItem asChild><Link to="/settings/appearance"><PaletteIcon />Appearance</Link></DropdownMenuItem>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuGroup><DropdownMenuItem onSelect={() => void signOut()}><LogOutIcon />Sign out</DropdownMenuItem></DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  )
}

/** Which entry the address belongs to. A view of a page wins over the page itself. */
function useActive() {
  const at = useRouterState({ select: (s) => `${s.location.pathname}|${(s.location.search as { view?: string }).view ?? ""}` })
  const [path = "", view] = at.split("|")
  return (item: NavItem, siblings: NavItem[] = []) => {
    if (item.to === "/") return path === "/"
    if (path !== item.to && !path.startsWith(`${item.to}/`)) return false
    if (item.view) return path === item.to && view === item.view
    return !siblings.some((o) => o.view && o.to === item.to && path === item.to && view === o.view)
  }
}

const linkTo = (item: NavItem) => ({ to: item.to, search: item.view ? { view: item.view } : {} }) as LinkProps

function RequestCount() {
  const { me } = useSession()
  if (!me.openRequests) return null
  return <span aria-label={`${me.openRequests} open`} className="ml-auto text-xs text-muted-foreground tabular-nums">{me.openRequests}</span>
}

function NavEntry({ item }: { item: NavSection }) {
  const { state, isMobile } = useSidebar()
  const { me } = useSession()
  const active = useActive()
  const children = item.items
  const here = children ? children.some((c) => active(c, children)) : active(item)
  const [wanted, setWanted] = useState<boolean | null>(() => store.get(`nav.${item.label}`, null))
  const open = here || (wanted ?? item.label === "Assets")
  const waiting = children?.some((c) => c.to === "/requests")

  if (!children) {
    return (
      <SidebarMenuItem>
        <SidebarMenuButton asChild isActive={here} tooltip={item.label} className="pointer-coarse:h-10">
          <Link {...linkTo(item)} aria-current={here ? "page" : undefined}><item.icon /><span>{item.label}</span></Link>
        </SidebarMenuButton>
      </SidebarMenuItem>
    )
  }
  // With the sidebar folded to icons there's no room underneath, so the pages open beside it.
  if (state === "collapsed" && !isMobile) {
    return (
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger asChild><SidebarMenuButton isActive={here} aria-label={item.label}><item.icon /><span>{item.label}</span></SidebarMenuButton></DropdownMenuTrigger>
          <DropdownMenuContent side="right" align="start" sideOffset={8} className="w-48">
            <DropdownMenuGroup>
              <DropdownMenuLabel>{item.label}</DropdownMenuLabel>
              {children.map((c) => <DropdownMenuItem key={c.label} asChild><Link {...linkTo(c)}><c.icon />{c.label}</Link></DropdownMenuItem>)}
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    )
  }
  const toggle = () => { store.set(`nav.${item.label}`, !open); setWanted(!open) }
  return (
    <SidebarMenuItem>
      <SidebarMenuButton onClick={toggle} aria-expanded={open} className="pointer-coarse:h-10">
        <item.icon /><span>{item.label}</span>
        {!open && waiting && <RequestCount />}
        <ChevronRightIcon className={cn("text-muted-foreground transition-transform", (open || !waiting || !me.openRequests) && "ml-auto", open && "rotate-90")} />
      </SidebarMenuButton>
      {open && (
        <SidebarMenuSub className="mr-0 pr-0">
          {children.map((c) => {
            const on = active(c, children)
            return (
              <SidebarMenuSubItem key={c.label}>
                <SidebarMenuSubButton asChild isActive={on} className="h-8 pointer-coarse:h-10">
                  <Link {...linkTo(c)} aria-current={on ? "page" : undefined}><span>{c.label}</span>{c.to === "/requests" && <RequestCount />}</Link>
                </SidebarMenuSubButton>
              </SidebarMenuSubItem>
            )
          })}
        </SidebarMenuSub>
      )}
    </SidebarMenuItem>
  )
}

function AppSidebar() {
  const { can } = useSession()
  const allowed = (i: NavItem) => !i.needs || can(i.needs)
  // A heading with one page left under it is just that page.
  const sections = NAV.flatMap((s): NavSection[] => {
    if (!s.items) return allowed(s) ? [s] : []
    const items = s.items.filter(allowed)
    return items.length > 1 ? [{ ...s, items }] : items
  })
  return (
    <Sidebar variant="inset" collapsible="icon">
      <SidebarHeader><WorkspaceMenu /></SidebarHeader>
      <SidebarContent className="gap-0" role="navigation" aria-label="Main">
        <SidebarGroup><SidebarGroupContent><SidebarMenu>{sections.map((s) => <NavEntry key={s.label} item={s} />)}</SidebarMenu></SidebarGroupContent></SidebarGroup>
        <SidebarGroup className="mt-auto"><SidebarGroupContent><SidebarMenu><NavEntry item={SETTINGS} /></SidebarMenu></SidebarGroupContent></SidebarGroup>
      </SidebarContent>
      <SidebarFooter><PersonMenu /></SidebarFooter>
      <SidebarRail />
    </Sidebar>
  )
}

function SiteHeader() {
  const { me } = useSession()
  const { title, parent, heads } = usePlace()
  const Title = heads ? "h1" : "span"
  return (
    <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-2 border-b bg-background px-3 md:rounded-t-xl lg:px-5">
      <Tip label="Toggle sidebar" keys={isMac ? "⌘B" : "Ctrl B"} side="bottom"><SidebarTrigger className="-ml-1" /></Tip>
      <Separator orientation="vertical" className="mr-1 h-4 data-vertical:self-center" />
      <Breadcrumb className="min-w-0 flex-1">
        <BreadcrumbList className="flex-nowrap text-[15px]">
          {parent && (
            <>
              <BreadcrumbItem className="shrink-0"><BreadcrumbLink asChild><Link to={parent.to}>{parent.label}</Link></BreadcrumbLink></BreadcrumbItem>
              <BreadcrumbSeparator />
            </>
          )}
          <BreadcrumbItem className="min-w-0"><BreadcrumbPage role={undefined} className="min-w-0 font-medium"><Title className="truncate">{title}</Title></BreadcrumbPage></BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>
      <Button variant="outline" onClick={openPalette} className="w-52 justify-start pr-1.5 font-normal text-muted-foreground max-lg:hidden">
        <SearchIcon data-icon="inline-start" />Search<KbdGroup className="ml-auto"><Kbd>{isMac ? "⌘" : "Ctrl"}</Kbd><Kbd>K</Kbd></KbdGroup>
      </Button>
      <Button variant="ghost" size="icon" aria-label="Search" onClick={openPalette} className="lg:hidden"><SearchIcon /></Button>
      <Tip label="Scan a label" side="bottom"><Button asChild variant="ghost" size="icon" className="max-md:hidden"><Link to="/scan" aria-label="Scan a label"><ScanLineIcon /></Link></Button></Tip>
      <Notifications unread={me.unread} />
    </header>
  )
}

/** Handheld USB and Bluetooth scanners type a label's address very fast and press Enter. Catch that anywhere. */
function useKeyboard(onScan: (code: string) => void) {
  useEffect(() => {
    let buffer = ""
    let last = 0
    let slash: ReturnType<typeof setTimeout> | undefined
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); return openPalette() }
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

const tab = "relative flex flex-1 flex-col items-center justify-center gap-1 text-[11px] font-medium text-muted-foreground data-[status=active]:text-foreground [&_svg]:size-5"

function TabBar() {
  const { me, can } = useSession()
  return (
    <nav aria-label="Quick links" className="flex h-[calc(3.75rem+env(safe-area-inset-bottom))] shrink-0 border-t bg-sidebar pb-[env(safe-area-inset-bottom)] md:hidden">
      <Link to="/" activeOptions={{ exact: true }} className={tab}><HouseIcon />Home</Link>
      {can("people.view") ? <Link to="/people" className={tab}><UsersRoundIcon />People</Link> : <Link to="/bookings" className={tab}><CalendarRangeIcon />Bookings</Link>}
      <Link to="/scan" className="flex flex-1 items-center justify-center" aria-label="Scan a label"><span className="grid size-12 place-content-center rounded-2xl bg-primary text-primary-foreground"><ScanLineIcon className="size-5.5" /></span></Link>
      <Link to="/assets" className={tab}><PackageIcon />Assets</Link>
      <Link to="/requests" className={tab}><InboxIcon />Requests{me.openRequests > 0 && <span className="absolute top-2.5 left-1/2 ml-2 size-2.5 rounded-full border-2 border-sidebar bg-primary" role="img" aria-label={`${me.openRequests} open`} />}</Link>
    </nav>
  )
}

/** Following a link in the menu on a phone should also put the menu away. */
function CloseOnNavigate() {
  const { setOpenMobile } = useSidebar()
  const path = useRouterState({ select: (s) => s.location.pathname })
  useEffect(() => { closeAllDialogs(); setOpenMobile(false) }, [path, setOpenMobile])
  return null
}

export function Shell() {
  const { org } = useSession()
  const navigate = useNavigate()
  const router = useRouter()
  const [open, setOpen] = useState(() => store.get("sidebar", true))
  const [onScan] = useState(() => (code: string) => {
    const act = () => (wedgeHandler ? wedgeHandler(code) : void navigate({ to: "/s/$code", params: { code } }))
    if (router.state.status !== "pending") return act()
    // The next page decides what a scan means, so one that arrives while it's loading waits for it.
    const stop = router.subscribe("onResolved", () => { stop(); setTimeout(act) })
  })
  useKeyboard(onScan)
  useLayoutEffect(() => { applyBrand(orgBrand(org)) }, [org])
  useEffect(() => { store.set("accent", org.settings.accent) }, [org.settings.accent])

  return (
    <SidebarProvider open={open} onOpenChange={(o) => { setOpen(o); store.set("sidebar", o) }} className="h-dvh min-h-0 max-md:flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-60 focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-primary-foreground">Skip to content</a>
      <AppSidebar />
      <SidebarInset id="main" tabIndex={-1} className="min-h-0 min-w-0 scrollbar-thin overflow-y-auto overscroll-contain outline-none md:peer-data-[variant=inset]:shadow-none md:peer-data-[variant=inset]:ring-1 md:peer-data-[variant=inset]:ring-border">
        <SiteHeader />
        <Outlet />
      </SidebarInset>
      <TabBar />
      <CloseOnNavigate />
      <Palette />
    </SidebarProvider>
  )
}
