import { canManageRole, ROLE_META } from "@shared/domain"
import type { PersonDetail } from "@shared/types"
import { useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router"
import {
  EllipsisIcon, FileSignatureIcon, KeyRoundIcon, LogOutIcon, MailIcon, PackageIcon, PackagePlusIcon, PencilIcon, PlusIcon, Trash2Icon, Undo2Icon, UserCheckIcon, UserMinusIcon,
} from "lucide-react"
import type { ReactNode } from "react"
import { confirm, openDialog } from "@/components/dialogs"
import { EmptyState } from "@/components/empty-state"
import { Count } from "@/components/filters"
import { Page } from "@/components/page"
import { PersonAvatar } from "@/components/person"
import { Facts, Quiet, Row, Rows, RowText, Section } from "@/components/section"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { openAssignTo, openReturn } from "@/features/custody"
import { EquipmentForm } from "@/features/equipment-form"
import { HoldingRows } from "@/features/holding"
import { openPerson, sendInvite, sendReset } from "@/features/person-form"
import { formatDate, formatRange, timeAgo } from "@/lib/format"
import { BookingStatusBadge, RequestStatusBadge, SubscriptionStatusBadge } from "@/lib/meta"
import { personQuery, useAct, useSession } from "@/lib/queries"
import { strings } from "@/lib/search"
import { plural } from "@/lib/utils"

export const Route = createFileRoute("/_app/people/$id")({
  validateSearch: strings("tab"),
  loader: ({ context, params }) => context.queryClient.ensureQueryData(personQuery(params.id)),
  component: Person,
})

function Person() {
  const { id } = Route.useParams()
  const { tab = "assets" } = Route.useSearch()
  const { data: p } = useSuspenseQuery(personQuery(id))
  const { member, can } = useSession()
  const navigate = useNavigate({ from: Route.fullPath })
  const kept = p.equipment.filter((e) => !e.dueOn)
  const lent = p.equipment.filter((e) => e.dueOn)
  const first = p.name.split(" ")[0]!
  const self = p.id === member.id
  const back = p.history.filter((h) => h.returnedAt)
  const tabs = [
    { value: "assets", label: "Assets", count: p.equipment.length }, { value: "history", label: "History", count: 0 }, ...(p.requests.length ? [{ value: "requests", label: "Requests", count: p.requests.length }] : []),
    ...(p.bookings.length ? [{ value: "bookings", label: "Bookings", count: p.bookings.length }] : []), ...(p.subscriptions.length ? [{ value: "software", label: "Software", count: p.subscriptions.length }] : []),
  ]
  return (
    <Page title={p.name} width="medium" parent={{ to: "/people", label: "People" }} heading={
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-4">
          <PersonAvatar name={p.name} className="size-14 [&_[data-slot=avatar-fallback]]:text-lg" />
          <div className="min-w-0">
            <h1 className="flex items-center gap-2 text-xl font-semibold tracking-tight">{p.name}{!p.active && <Badge variant="secondary">Left</Badge>}</h1>
            <p className="text-muted-foreground">{[p.title, p.team].filter(Boolean).join(", ") || ROLE_META[p.role].label}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {p.active && can("equipment.manage") && <Button onClick={() => openAssignTo(p)}><PackagePlusIcon data-icon="inline-start" />Assign assets</Button>}
          <PersonMenu p={p} />
        </div>
      </div>
    }>
      <div className="grid grid-cols-1 items-start gap-4 @4xl/page:grid-cols-[minmax(0,1fr)_18.5rem]">
        <Tabs value={tab} onValueChange={(t) => navigate({ search: { tab: t === "assets" ? undefined : t }, replace: true })} className="min-w-0 gap-4">
          <div className="no-scrollbar -mx-4 overflow-x-auto px-4 pb-1"><TabsList variant="line" className="pointer-coarse:h-10!">{tabs.map((t) => <TabsTrigger key={t.value} value={t.value} className="px-2.5 first:pl-0">{t.label}<Count n={t.count} /></TabsTrigger>)}</TabsList></div>

          <TabsContent value="assets" className="flex flex-col gap-4">
            {!p.equipment.length ? (
              <Section title="Assets">
                <EmptyState className="py-10" icon={<PackageIcon />} title={p.active ? `Nothing's with ${self ? "you" : first} yet` : `Nothing's left with ${first}`} action={p.active && can("equipment.manage") && <><Button onClick={() => openAssignTo(p)}><PackagePlusIcon data-icon="inline-start" />Assign from what we have</Button><Button variant="outline" onClick={() => openDialog((close) => <EquipmentForm holderId={p.id} close={close} />)}><PlusIcon data-icon="inline-start" />Add something new</Button></>}>
                  {p.active && "Their laptop, phone, screen, keys: whatever they use every day."}
                </EmptyState>
              </Section>
            ) : <>
              {kept.length > 0 && <Section flush title={self ? "Yours to keep" : "Theirs to keep"} count={kept.length} ><HoldingRows items={kept} from={self ? undefined : first} /></Section>}
              {lent.length > 0 && <Section flush title="On loan" count={lent.length} description="These have a return date"><HoldingRows items={lent} from={self ? undefined : first} /></Section>}
            </>}
          </TabsContent>

          <TabsContent value="history">
            <Section flush title="Past assets" description={`What ${self ? "you" : first} had before`}>
              {back.length ? <Rows>{back.map((h) => (
                <li key={h.id}><Row>
                  <RowText title={<Link to="/assets/$id" params={{ id: h.equipmentId }} className="hover:underline">{h.equipmentName}</Link>}>{[h.project && `For ${h.project}`, h.returnNote && `“${h.returnNote}”`].filter(Boolean).join(", ") || null}</RowText>
                  <span className="shrink-0 text-right text-muted-foreground">{formatDate(new Date(h.outAt).toISOString().slice(0, 10))} – {formatDate(new Date(h.returnedAt!).toISOString().slice(0, 10))}</span>
                </Row></li>
              ))}</Rows> : <Quiet>Nothing's come back or moved on yet.</Quiet>}
            </Section>
          </TabsContent>

          <TabsContent value="requests">
            <Section flush title="Requests">
              {p.requests.length ? <Rows>{p.requests.map((r) => (
                <li key={r.id}><Row asChild><Link to="/requests/$id" params={{ id: r.id }}><span className="w-9 shrink-0 text-muted-foreground tabular-nums">#{r.number}</span><RowText title={r.title}>{[r.equipmentName, timeAgo(r.createdAt)].filter(Boolean).join(", ")}</RowText><RequestStatusBadge status={r.status} /></Link></Row></li>
              ))}</Rows> : <Quiet>{self ? "You haven't" : `${first} hasn't`} asked for anything.</Quiet>}
            </Section>
          </TabsContent>

          <TabsContent value="bookings">
            <Section flush title="Bookings"><Rows>{p.bookings.map((b) => <li key={b.id}><Row asChild><Link to="/bookings" search={{ id: b.id }}><RowText title={b.title}>{formatRange(b.startsOn, b.endsOn)}, {plural(b.equipmentIds.length, "asset")}</RowText><BookingStatusBadge status={b.status} /></Link></Row></li>)}</Rows></Section>
          </TabsContent>

          <TabsContent value="software"><Software p={p} /></TabsContent>
        </Tabs>

        <Section title="Details">
          <Facts className="grid-cols-[5.5rem_minmax(0,1fr)]" items={[
            ["Email", p.email && <a href={`mailto:${p.email}`} className="hover:underline">{p.email}</a>], ["Phone", p.phone && <a href={`tel:${p.phone.replace(/[^\d+]/g, "")}`} className="hover:underline">{p.phone}</a>],
            ["Started", p.startedOn && formatDate(p.startedOn)], ["Role", ROLE_META[p.role].label], ["Sign-in", p.access === "active" ? "Has an account" : p.access === "invited" ? "Invited" : "No account"],
          ] as [string, ReactNode][]} />
        </Section>
      </div>
    </Page>
  )
}

function Software({ p }: { p: PersonDetail }) {
  const { can } = useSession()
  return (
    <Section flush title="Software" description="Seats they use">
      <Rows>{p.subscriptions.map((s) => <li key={s.id}><Row><span className="min-w-0 flex-1 truncate font-medium">{can("subscriptions.manage") ? <Link to="/subscriptions" search={{ id: s.id }} className="hover:underline">{s.name}</Link> : s.name}</span><SubscriptionStatusBadge status={s.status} /></Row></li>)}</Rows>
    </Section>
  )
}

function PersonMenu({ p }: { p: PersonDetail }) {
  const { member, can } = useSession()
  const navigate = useNavigate()
  const { run } = useAct()
  const self = p.id === member.id
  const manage = can("people.manage") && (self || canManageRole(member.role, p.role))
  const path = `/people/${p.id}`
  const leave = async () => {
    if (await confirm({ title: `Has ${p.name} left?`, body: <>They're signed out and can't get back in, and their software seats are freed up. Their history stays.{p.holding > 0 && <strong className="mt-2 block font-medium text-foreground">They still have {plural(p.holding, "asset")}. You can take those back or move them afterwards.</strong>}</>, action: "They've left", danger: true })) await run({ method: "PATCH", path, body: { active: false } }, `${p.name} can't sign in any more`)
  }
  const remove = async () => {
    if (await confirm({ title: `Delete ${p.name}?`, body: "They disappear from your lists. The history of what they had keeps their name.", action: "Delete", danger: true }) && await run({ method: "DELETE", path }, `${p.name} deleted`)) void navigate({ to: "/people" })
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild><Button variant="outline" size="icon" aria-label="More"><EllipsisIcon /></Button></DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuGroup>
          {manage && <DropdownMenuItem onSelect={() => openPerson(p)}><PencilIcon />Edit details</DropdownMenuItem>}
          {p.equipment.length > 0 && <DropdownMenuItem asChild><Link to="/people/$id/handover" params={{ id: p.id }}><FileSignatureIcon />Handover form</Link></DropdownMenuItem>}
          {manage && p.active && p.access !== "active" && p.email && <DropdownMenuItem onSelect={() => void sendInvite(p)}><MailIcon />{p.access === "invited" ? "Send another invitation" : "Invite to sign in"}</DropdownMenuItem>}
          {manage && !self && p.access === "active" && p.active && <><DropdownMenuItem onSelect={() => void sendReset(p)}><KeyRoundIcon />Password reset link</DropdownMenuItem><DropdownMenuItem onSelect={() => run({ method: "POST", path: `${path}/sign-out` }, `${p.name} is signed out`)}><LogOutIcon />Sign out everywhere</DropdownMenuItem></>}
          {manage && !p.active && <DropdownMenuItem onSelect={() => run({ method: "PATCH", path, body: { active: true } }, `${p.name} is back`)}><UserCheckIcon />Bring back</DropdownMenuItem>}
        </DropdownMenuGroup>
        {(p.equipment.length > 0 || (manage && !self)) && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              {p.equipment.length > 0 && <DropdownMenuItem onSelect={() => openReturn(p.equipment, p.name.split(" ")[0])}><Undo2Icon />Take everything back</DropdownMenuItem>}
              {manage && !self && p.active && <DropdownMenuItem onSelect={leave}><UserMinusIcon />They've left</DropdownMenuItem>}
              {manage && !self && <DropdownMenuItem variant="destructive" onSelect={remove}><Trash2Icon />Delete</DropdownMenuItem>}
            </DropdownMenuGroup>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
