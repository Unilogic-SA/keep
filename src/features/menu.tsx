import { ROLE_META } from "@shared/domain"
import { Link } from "@tanstack/react-router"
import { cn } from "cn"
import { CheckIcon, ChevronsUpDownIcon, LogOutIcon, PlusIcon } from "lucide-react"
import { useState } from "react"
import { DialogContent, openDialog } from "@/components/dialogs"
import { PersonAvatar } from "@/components/person"
import { Button } from "@/components/ui/button"
import { useSession } from "@/lib/queries"
import { PAGES, SETTINGS } from "./nav"
import { OrgLogo, signOut, switchTo } from "./shell"

const row = "flex min-h-14 w-full items-center gap-3 rounded-xl px-3 text-left active:bg-muted"

/** Everything the bar at the bottom of a phone has no room for, within reach of a thumb. */
function Menu({ close, inBar }: { close: () => void; inBar: string[] }) {
  const { me, org, member, can } = useSession()
  const [choosing, setChoosing] = useState(false)
  const pages = [...PAGES.filter((p) => !p.view && !inBar.includes(p.to!) && (!p.needs || can(p.needs))), SETTINGS]
    .sort((a, b) => Number(b.to === "/requests") - Number(a.to === "/requests"))
  return (
    <DialogContent title="Menu">
      <div className="flex flex-col gap-4">
        <ul className={cn("grid gap-2", pages.length > 4 ? "grid-cols-3" : "grid-cols-2")}>
          {pages.map((p) => (
            <li key={p.label}>
              <Link to={p.to} onClick={close} className="relative flex h-21 flex-col items-center justify-center gap-2 rounded-xl bg-muted/70 text-center font-medium active:bg-muted data-[status=active]:ring-2 data-[status=active]:ring-foreground/80 data-[status=active]:ring-inset">
                <p.icon className="size-5.5" />{p.to === "/reports" ? "Reports" : p.to === "/activity" ? "Activity" : p.label}
                {p.to === "/requests" && me.openRequests > 0 && <span className="absolute top-2 right-2 grid h-5 min-w-5 place-content-center rounded-full bg-primary px-1.5 text-xs text-primary-foreground tabular-nums" aria-label={`${me.openRequests} open`}>{me.openRequests}</span>}
              </Link>
            </li>
          ))}
        </ul>
        <div className="divide-y rounded-xl border">
          <div className="p-1">
            <button type="button" className={row} aria-expanded={choosing} onClick={() => setChoosing(!choosing)}>
              <OrgLogo org={org} /><span className="grid min-w-0 flex-1 leading-tight"><span className="truncate font-medium">{org.name}</span><span className="truncate text-xs text-muted-foreground">{ROLE_META[member.role].label}</span></span><ChevronsUpDownIcon className="size-4 text-muted-foreground" />
            </button>
            {choosing && (
              <>
                {me.workspaces.map((w) => <button key={w.id} type="button" className={row} onClick={() => (w.id === org.id ? close() : void switchTo(w.id))}><OrgLogo org={w} className="size-7 rounded-md text-xs" /><span className="min-w-0 flex-1 truncate">{w.name}</span>{w.id === org.id && <CheckIcon className="size-4" aria-label="This one" />}</button>)}
                <Link to="/welcome" className={row}><span className="grid size-7 place-content-center rounded-md border border-dashed"><PlusIcon className="size-4" /></span>New workspace</Link>
              </>
            )}
          </div>
          <div className="flex items-center p-1">
            <Link to="/settings/profile" onClick={close} className={cn(row, "min-w-0 flex-1")}><PersonAvatar name={me.user.name} /><span className="grid min-w-0 flex-1 leading-tight"><span className="truncate font-medium">{me.user.name}</span><span className="truncate text-xs text-muted-foreground">{me.user.email}</span></span></Link>
            <Button variant="ghost" className="text-muted-foreground" onClick={() => void signOut()}><LogOutIcon data-icon="inline-start" />Sign out</Button>
          </div>
        </div>
      </div>
    </DialogContent>
  )
}

export const openMenu = (inBar: string[]) => openDialog((close) => <Menu close={close} inBar={inBar} />)
