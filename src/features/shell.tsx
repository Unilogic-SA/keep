import { parseScan, ROLE_META } from "@shared/domain"
import { Link, type LinkProps, Outlet, useNavigate, useRouter, useRouterState } from "@tanstack/react-router"
import { cn } from "cn"
import { CheckIcon, ChevronLeftIcon, ChevronRightIcon, ChevronsUpDownIcon, HouseIcon, LogOutIcon, MenuIcon, PackageIcon, PaletteIcon, PlusIcon, ScanLineIcon, SearchIcon, UserIcon, UsersRoundIcon, CalendarRangeIcon } from "lucide-react"
import { type MouseEvent, useEffect, useLayoutEffect, useState } from "react"
import { calm } from "@/components/delight"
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
import { useIsMobile, useIsSideways } from "@/hooks/use-mobile"
import { api } from "@/lib/api"
import { applyBrand, orgBrand } from "@/lib/brand"
import { useSession } from "@/lib/queries"
import { isEditable, store } from "@/lib/utils"
import { openMenu } from "./menu"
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
          <DropdownMenuContent align="start" side="right" sideOffset={8} className="w-60">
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
          <DropdownMenuContent align="end" side="right" sideOffset={8} className="w-56">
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
  const { state } = useSidebar()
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
  if (state === "collapsed") {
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
    <Sidebar variant="inset" collapsible="icon" className="left-[env(safe-area-inset-left)]!">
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

/** Which page each step back leads to, so the arrow on a phone can go back to the list just as it was left. */
const trail = new Map<number, string>()

function SiteHeader() {
  const { me } = useSession()
  const { title, parent, heads } = usePlace()
  const isMobile = useIsMobile()
  const router = useRouter()
  const Title = heads ? "h1" : "span"
  const back = (e: MouseEvent, to: string) => {
    if (trail.get((router.state.location.state.__TSR_index ?? 0) - 1) !== to || e.metaKey || e.ctrlKey) return
    e.preventDefault()
    router.history.back()
  }
  return (
    <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-2 border-b bg-background px-3 max-md:gap-0.5 max-md:px-2 md:rounded-t-xl lg:px-5">
      {isMobile ? (
        <>
          {parent && <Button asChild variant="ghost" size={heads ? "icon" : "default"} className={cn(!heads && "gap-1 pr-3 pl-1.5!")}><Link to={parent.to} onClick={(e) => back(e, parent.to)} aria-label={`Back to ${parent.label}`}><ChevronLeftIcon className="size-5.5" />{!heads && parent.label}</Link></Button>}
          <Title className={cn("min-w-0 flex-1 truncate text-[17px] font-semibold tracking-tight", !parent && "pl-2", parent && !heads && "sr-only")}>{title}</Title>
          {parent && !heads && <span className="flex-1" />}
        </>
      ) : (
        <>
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
              <BreadcrumbItem className="min-w-0"><BreadcrumbPage role={undefined} className="min-w-0 font-medium"><Title className="block truncate">{title}</Title></BreadcrumbPage></BreadcrumbItem>
            </BreadcrumbList>
          </Breadcrumb>
        </>
      )}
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

const tab = "relative flex flex-1 flex-col items-center justify-center gap-1 text-[11px] font-medium text-muted-foreground active:text-foreground data-[status=active]:text-foreground [&_svg]:size-5.5"

function TabBar() {
  const { me, can } = useSession()
  const second = can("people.view") ? "/people" : "/bookings"
  const inBar = ["/", second, "/assets"]
  const path = useRouterState({ select: (s) => s.location.pathname })
  const elsewhere = path !== "/" && path !== "/scan" && !inBar.slice(1).some((to) => path === to || path.startsWith(`${to}/`))
  // Tapping the page you're on goes to the top of it, the way every other app does.
  const top = (e: MouseEvent<HTMLElement>) => { if ((e.target as HTMLElement).closest("a")?.pathname === path) document.getElementById("main")?.scrollTo({ top: 0, behavior: calm() ? "auto" : "smooth" }) }
  return (
    <nav aria-label="Main" onClick={top} className="flex h-[calc(3.75rem+env(safe-area-inset-bottom))] shrink-0 border-t bg-sidebar pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] md:hidden">
      <Link to="/" activeOptions={{ exact: true }} className={tab}><HouseIcon />Home</Link>
      {second === "/people" ? <Link to="/people" className={tab}><UsersRoundIcon />People</Link> : <Link to="/bookings" className={tab}><CalendarRangeIcon />Bookings</Link>}
      <Link to="/scan" className="flex flex-1 items-center justify-center" aria-label="Scan a label"><span className="grid size-12 place-content-center rounded-2xl bg-primary text-primary-foreground transition-transform active:scale-95"><ScanLineIcon className="size-5.5" /></span></Link>
      <Link to="/assets" className={tab}><PackageIcon />Assets</Link>
      <button type="button" onClick={() => openMenu(inBar)} aria-haspopup="dialog" data-status={elsewhere ? "active" : undefined} className={tab}><MenuIcon />Menu{me.openRequests > 0 && <span className="absolute top-2 left-1/2 ml-2 size-2.5 rounded-full border-2 border-sidebar bg-primary" role="img" aria-label={`${me.openRequests} open requests`} />}</button>
    </nav>
  )
}

/** Going somewhere else puts away whatever was open on top. */
function CloseOnNavigate() {
  const { path, index } = useRouterState({ select: (s) => ({ path: s.location.pathname, index: s.location.state.__TSR_index ?? 0 }), structuralSharing: true })
  useEffect(() => { trail.set(index, path) }, [index, path])
  useEffect(() => { closeAllDialogs() }, [path])
  return null
}

export function Shell() {
  const { org } = useSession()
  const isMobile = useIsMobile()
  const navigate = useNavigate()
  const router = useRouter()
  const [open, setOpen] = useState(() => store.get("sidebar", true))
  // A phone held sideways gets the desktop layout, but starts with the narrow sidebar: there's little enough room.
  const sideways = useIsSideways()
  const [wide, setWide] = useState(false)
  const [onScan] = useState(() => (code: string) => {
    const act = () => void navigate({ to: "/s/$code", params: { code } })
    if (router.state.status !== "pending") return act()
    // One that arrives while a page is loading waits its turn, or that page would replace it.
    const stop = router.subscribe("onResolved", () => { stop(); setTimeout(act) })
  })
  useKeyboard(onScan)
  useLayoutEffect(() => { applyBrand(orgBrand(org)) }, [org])
  useEffect(() => { store.set("accent", org.settings.accent) }, [org.settings.accent])

  return (
    <SidebarProvider open={sideways ? wide : open} onOpenChange={(o) => { if (sideways) return setWide(o); setOpen(o); store.set("sidebar", o) }} className="h-dvh min-h-0 max-md:flex-col md:pr-[env(safe-area-inset-right)] md:pl-[env(safe-area-inset-left)]">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-60 focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-primary-foreground">Skip to content</a>
      {!isMobile && <AppSidebar />}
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
