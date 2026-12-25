import { canManageRole, ROLE_META } from "@shared/domain"
import { useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router"
import { Ellipsis, KeyRound, LogOut, Mail, Pencil, Trash2, Undo2, UserCheck, UserMinus } from "lucide-react"
import { AssetTag } from "@/components/brand"
import { Thumb } from "@/components/item-thumb"
import { Page } from "@/components/page"
import { Button } from "@/components/ui/button"
import { confirm } from "@/components/ui/dialogs"
import { Avatar, Badge, Facts, Panel, PanelHeader } from "@/components/ui/display"
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from "@/components/ui/overlay"
import { openReturn } from "@/features/custody"
import { openPerson, sendInvite, sendReset } from "@/features/person-form"
import { formatDate, timeAgo } from "@/lib/format"
import { SubscriptionStatusBadge } from "@/lib/meta"
import { personQuery, useAct, useCatalog, useSession } from "@/lib/queries"
import { cn, plural } from "@/lib/utils"

export const Route = createFileRoute("/_app/people/$id")({
  loader: ({ context, params }) => context.queryClient.ensureQueryData(personQuery(params.id)),
  component: Person,
})

function Person() {
  const { id } = Route.useParams()
  const { data: p } = useSuspenseQuery(personQuery(id))
  const { member, today, can } = useSession()
  const { category } = useCatalog()
  const navigate = useNavigate()
  const { run } = useAct()
  const self = p.id === member.id
  const manage = can("people.manage") && (self || canManageRole(member.role, p.role))
  const leave = async () => {
    if (await confirm({ title: `Has ${p.name} left?`, body: <>They're signed out and can't get back in, and their software seats are freed up. Their history stays.{p.holding > 0 && <strong className="mt-2 block font-medium text-danger-text">They still have {plural(p.holding, "item")}.</strong>}</>, action: "They've left", danger: true })) await run({ method: "PATCH", path: `/people/${id}`, body: { active: false } }, `${p.name} can't sign in any more`)
  }
  const remove = async () => { if (await confirm({ title: `Delete ${p.name}?`, body: "They disappear from your lists. Past check-outs keep their name.", action: "Delete", danger: true }) && await run({ method: "DELETE", path: `/people/${id}` }, `${p.name} deleted`)) void navigate({ to: "/people" }) }
  return (
    <Page title={p.name} back={{ to: "/people", label: "People" }}
      heading={<div className="flex items-center gap-4"><Avatar name={p.name} size="lg" /><div><h1 className="text-xl font-semibold tracking-tight">{p.name}</h1><p className="text-muted-foreground">{[p.title, p.team].filter(Boolean).join(", ") || ROLE_META[p.role].label}</p></div>{!p.active && <Badge>Left</Badge>}</div>}
      actions={manage && <>
        {p.active && p.access !== "active" && p.email && <Button onClick={() => sendInvite(p)}><Mail />{p.access === "invited" ? "Send another invitation" : "Invite"}</Button>}
        {!p.active && <Button onClick={() => run({ method: "PATCH", path: `/people/${id}`, body: { active: true } }, `${p.name} is back`)}><UserCheck />Bring back</Button>}
        <Button variant="outline" onClick={() => openPerson(p)}><Pencil />Edit</Button>
        {!self && <Menu><MenuTrigger asChild><Button variant="outline" size="icon" aria-label="More"><Ellipsis /></Button></MenuTrigger><MenuContent>
          {p.access === "active" && p.active && <><MenuItem onSelect={() => sendReset(p)}><KeyRound />Password reset link</MenuItem><MenuItem onSelect={() => run({ method: "POST", path: `/people/${id}/sign-out` }, `${p.name} is signed out`)}><LogOut />Sign out everywhere</MenuItem><MenuSeparator /></>}
          {p.active && <MenuItem onSelect={leave}><UserMinus />They've left</MenuItem>}<MenuItem danger onSelect={remove}><Trash2 />Delete</MenuItem>
        </MenuContent></Menu>}
      </>}>
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="grid min-w-0 grid-cols-1 gap-5">
          <Panel>
            <PanelHeader title={self ? "With you" : "Has now"} count={p.equipment.length} action={p.equipment.length > 1 && <Button size="sm" variant="ghost" onClick={() => openReturn(p.equipment)}><Undo2 />Return all</Button>} />
            {p.equipment.length ? <ul className="border-t">{p.equipment.map((e) => { const late = e.dueOn !== null && e.dueOn < today; return (
              <li key={e.id} className="flex items-center gap-3 border-b px-4 py-2.5 last:border-0"><Thumb fileId={e.photoFileId} icon={category.get(e.categoryId ?? "")?.icon} /><div className="min-w-0 flex-1"><Link to="/equipment/$id" params={{ id: e.id }} className="block truncate font-medium hover:underline">{e.name}</Link>{e.dueOn && <p className={cn("text-[13px] text-muted-foreground", late && "font-medium text-danger-text")}>{late ? "Was due" : "Due"} {formatDate(e.dueOn)}</p>}</div><AssetTag className="max-sm:hidden">{e.assetTag}</AssetTag><Button size="sm" variant="outline" onClick={() => openReturn([e])}>Return</Button></li>
            ) })}</ul> : <p className="border-t px-4 py-5 text-muted-foreground">Nothing checked out.</p>}
          </Panel>
          {p.history.some((h) => h.returnedAt) && <Panel><PanelHeader title="Returned" /><ul className="border-t">{p.history.filter((h) => h.returnedAt).map((h) => (
            <li key={h.id} className="flex items-center gap-3 border-b px-4 py-2.5 last:border-0"><div className="min-w-0 flex-1"><Link to="/equipment/$id" params={{ id: h.equipmentId }} className="truncate hover:underline">{h.equipmentName}</Link>{h.project && <span className="text-muted-foreground"> for {h.project}</span>}</div><span className="shrink-0 text-[13px] text-muted-foreground">{timeAgo(h.returnedAt!)}</span></li>
          ))}</ul></Panel>}
        </div>
        <div className="grid gap-5">
          <Panel className="p-4"><Facts items={[["Role", ROLE_META[p.role].label], ["Email", p.email && <a href={`mailto:${p.email}`} className="hover:underline">{p.email}</a>], ["Sign-in", p.access === "active" ? "Has an account" : p.access === "invited" ? "Invited" : "No account"], ["Added", timeAgo(p.createdAt)]]} /></Panel>
          {p.subscriptions.length > 0 && <Panel><PanelHeader title="Software" /><ul className="border-t">{p.subscriptions.map((s) => <li key={s.id} className="flex items-center justify-between gap-2 border-b px-4 py-2.5 last:border-0">{can("subscriptions.manage") ? <Link to="/subscriptions" search={{ id: s.id }} className="truncate hover:underline">{s.name}</Link> : s.name}{s.status !== "active" && <SubscriptionStatusBadge status={s.status} />}</li>)}</ul></Panel>}
        </div>
      </div>
    </Page>
  )
}
