import { can as roleCan, daysBetween } from "@shared/domain"
import { commentSchema } from "@shared/schemas"
import type { ActivityEntry, RequestComment } from "@shared/types"
import { useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router"
import { cn } from "cn"
import { CheckIcon, EllipsisIcon, ImagePlusIcon, Link2Icon, LockIcon, QrCodeIcon, Trash2Icon, Undo2Icon, WrenchIcon } from "lucide-react"
import type { ReactNode } from "react"
import { toast } from "sonner"
import { BusyButton } from "@/components/busy-button"
import { confirm } from "@/components/dialogs"
import { Choice, Field, FormError } from "@/components/form"
import { Page } from "@/components/page"
import { PersonAvatar } from "@/components/person"
import { Picker } from "@/components/picker"
import { Facts, Section } from "@/components/section"
import { fileUrl, Thumb } from "@/components/thumb"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { InputGroup, InputGroupAddon, InputGroupTextarea } from "@/components/ui/input-group"
import { useDescribe } from "@/features/activity"
import { openPhoto, UploadButton } from "@/features/files"
import { enumOptions, memberOptions } from "@/features/options"
import { openRepair } from "@/features/repair-form"
import { useForm } from "@/lib/form"
import { formatDate, formatDateTime, formatRange, timeAgo } from "@/lib/format"
import { AssetStatusBadge, PRIORITY, PriorityIcon, REQUEST_STATUS, REQUEST_TYPE, RequestStatusBadge } from "@/lib/meta"
import { act, requestQuery, useAct, useCatalog, useEquipment, useSession } from "@/lib/queries"

export const Route = createFileRoute("/_app/requests/$id")({
  loader: ({ context, params }) => context.queryClient.ensureQueryData(requestQuery(params.id)),
  component: RequestPage,
})

function RequestPage() {
  const { id } = Route.useParams()
  const { data: r } = useSuspenseQuery({ ...requestQuery(id), refetchInterval: 45_000 })
  const { today, can } = useSession()
  const { activeMembers, category, member: people } = useCatalog()
  const { data: equipment } = useEquipment()
  const icon = category.get(equipment?.find((e) => e.id === r.equipmentId)?.categoryId ?? "")?.icon
  const navigate = useNavigate()
  const { run, busy } = useAct()
  const manage = can("requests.manage")
  const type = REQUEST_TYPE[r.type]
  const closed = r.closedAt !== null
  const photos = r.files.filter((f) => f.role === "photo")
  const patch = (body: object, done?: string) => run({ method: "PATCH", path: `/requests/${id}`, body }, done)
  const fulfil = (done: string) => run({ method: "POST", path: `/requests/${id}/fulfil` }, done)
  const later = r.neededFrom !== null && daysBetween(today, r.neededFrom) > 0
  const first = r.requesterName.split(" ")[0]!

  const remove = async () => {
    if (await confirm({ title: `Delete request #${r.number}?`, body: "The conversation and photos go too. This can't be undone.", action: "Delete", danger: true }) && await run({ method: "POST", path: "/requests/delete", body: { ids: [id] } }, "Request deleted")) void navigate({ to: "/requests" })
  }
  const quick = manage && !closed && r.equipment && (
    r.type === "borrow" && r.requesterId && (r.equipment.status === "available" || later) ? <BusyButton busy={busy} onClick={() => fulfil(later ? "Booked" : `${r.equipment!.name} is with ${r.requesterName}`)}>{later ? `Book it for ${first}` : `Lend it to ${first}`}</BusyButton>
    : r.type === "return" && r.equipment.status === "out" ? <BusyButton busy={busy} onClick={() => fulfil("Returned")}><Undo2Icon data-icon="inline-start" />Mark as returned</BusyButton>
    : (r.type === "issue" || r.type === "service") && r.equipment.status !== "repair" ? <Button variant="outline" onClick={() => openRepair({ equipmentId: r.equipment!.id, requestId: id, title: r.title })}><WrenchIcon data-icon="inline-start" />Send for repair</Button> : null)

  return (
    <Page title={`#${r.number} ${r.title}`} width="medium" parent={{ to: "/requests", label: "Requests" }} heading={
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 flex-1 basis-80"><h1 className="text-xl font-semibold tracking-tight text-balance">{r.title}</h1><p className="mt-1.5 flex flex-wrap items-center gap-2 text-muted-foreground"><RequestStatusBadge status={r.status} /><span className="flex items-center gap-1.5"><type.icon className="size-4" />{type.label} #{r.number}</span></p></div>
        <div className="flex flex-wrap items-center gap-2">
          {quick}
          {manage && !closed && <BusyButton variant={quick ? "outline" : "default"} busy={busy} onClick={() => patch({ status: "resolved" }, "Marked as resolved")}><CheckIcon data-icon="inline-start" />Resolve</BusyButton>}
          {manage && closed && <BusyButton variant="outline" busy={busy} onClick={() => patch({ status: "open" }, "Reopened")}>Reopen</BusyButton>}
          {manage && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild><Button variant="outline" size="icon" aria-label="More"><EllipsisIcon /></Button></DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-52">
                <DropdownMenuGroup><DropdownMenuItem onSelect={() => navigator.clipboard.writeText(`${location.origin}/r/${r.trackToken}`).then(() => toast.success("Link copied. Anyone with it can follow this request."), () => toast.error("The link couldn't be copied."))}><Link2Icon />Copy tracking link</DropdownMenuItem></DropdownMenuGroup>
                <DropdownMenuSeparator />
                <DropdownMenuGroup><DropdownMenuItem variant="destructive" onSelect={remove}><Trash2Icon />Delete</DropdownMenuItem></DropdownMenuGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </div>
    }>
      <div className="grid grid-cols-1 items-start gap-4 @4xl/page:grid-cols-[minmax(0,1fr)_18.5rem]">
        <Card className="gap-6">
          <CardContent className="flex gap-3">
            <PersonAvatar name={r.requesterName} />
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-center gap-x-2 gap-y-1"><span className="font-medium">{r.requesterName}</span><time title={formatDateTime(r.createdAt)} className="text-muted-foreground">{timeAgo(r.createdAt)}</time>{r.viaLabel && <Badge variant="secondary"><QrCodeIcon />Scanned the label</Badge>}</p>
              {r.body ? <p className="mt-1.5 break-words whitespace-pre-wrap">{r.body}</p> : <p className="mt-1.5 text-muted-foreground">No details given.</p>}
              {photos.length > 0 && <div className="mt-3 flex flex-wrap gap-2">{photos.map((f) => <button key={f.id} type="button" onClick={() => openPhoto(f)} aria-label={`View ${f.name}`} className="size-28 overflow-hidden rounded-lg border bg-muted outline-none focus-visible:ring-3 focus-visible:ring-ring/50"><img src={fileUrl(f.id)} alt="" className="size-full object-cover" /></button>)}</div>}
            </div>
          </CardContent>
          <Thread comments={r.comments} activity={r.activity} />
          <Reply id={id} closed={closed} />
        </Card>

        <div className="flex flex-col gap-4">
          <Section title="Details" action={<UploadButton variant="ghost" target={{ entityType: "request", entityId: id, role: "photo" }}><ImagePlusIcon data-icon="inline-start" />Photo</UploadButton>}>
            <div className="flex flex-col gap-4">
              {manage ? <>
                <Field label="Status"><Picker value={r.status} onChange={(v) => v && v !== r.status && patch({ status: v })} options={enumOptions(REQUEST_STATUS)} /></Field>
                <Field label="Priority"><Picker value={r.priority} onChange={(v) => v && v !== r.priority && patch({ priority: v })} options={(Object.keys(PRIORITY) as (keyof typeof PRIORITY)[]).map((p) => ({ value: p, label: PRIORITY[p].label, icon: <PriorityIcon priority={p} /> }))} /></Field>
                <Field label="Assigned to"><Picker clearable value={r.assigneeId} onChange={(v) => patch({ assigneeId: v })} placeholder="Nobody yet" options={memberOptions(activeMembers.filter((m) => m.hasAccount && roleCan(m.role, "requests.manage")))} /></Field>
              </> : <Facts items={[["Handled by", people.get(r.assigneeId ?? "")?.name ?? "Nobody yet"]]} />}
              {(r.neededFrom || (manage && r.requesterEmail)) && <Facts items={[
                [r.type === "borrow" ? "Wanted" : "Needed by", r.neededFrom && (r.neededTo ? formatRange(r.neededFrom, r.neededTo) : formatDate(r.neededFrom))], ["Email", manage && r.requesterEmail && <a className="hover:underline" href={`mailto:${r.requesterEmail}`}>{r.requesterEmail}</a>],
              ] as [string, ReactNode][]} className="grid-cols-[5.5rem_minmax(0,1fr)]" />}
            </div>
          </Section>
          {r.equipment && (
            <Card className="py-3 transition-colors hover:bg-muted/40">
              <Link to="/assets/$id" params={{ id: r.equipment.id }} className="flex items-center gap-3 px-(--card-spacing) outline-none focus-visible:underline">
                <Thumb fileId={r.equipment.photoFileId} icon={icon} className="size-11" /><span className="min-w-0 flex-1"><span className="block truncate font-medium">{r.equipment.name}</span><span className="block text-muted-foreground">{r.equipment.assetTag}</span></span><AssetStatusBadge status={r.equipment.status} />
              </Link>
            </Card>
          )}
        </div>
      </div>
    </Page>
  )
}

/** Messages and changes in the order they happened. */
function Thread({ comments, activity }: { comments: RequestComment[]; activity: ActivityEntry[] }) {
  const describe = useDescribe()
  const all = [...comments.map((c) => ({ at: c.createdAt, id: c.id, comment: c })), ...activity.filter((a) => a.action === "updated").map((a) => ({ at: a.createdAt, id: a.id, entry: a }))].sort((a, b) => a.at - b.at)
  if (!all.length) return null
  return (
    <ol className="flex flex-col gap-5 border-t px-(--card-spacing) pt-6">
      {all.map((x) => "comment" in x ? (
        <li key={x.id} className="flex gap-3"><PersonAvatar name={x.comment.authorName} />
          <div className={cn("min-w-0 flex-1", x.comment.internal && "rounded-lg bg-warning/10 px-3 py-2")}><p className="flex flex-wrap items-center gap-x-2"><span className="font-medium">{x.comment.authorName}</span><time title={formatDateTime(x.at)} className="text-muted-foreground">{timeAgo(x.at)}</time>{x.comment.internal && <span className="inline-flex items-center gap-1 text-muted-foreground"><LockIcon className="size-3" />Private note</span>}</p><p className="mt-1 break-words whitespace-pre-wrap">{x.comment.body}</p></div>
        </li>
      ) : <li key={x.id} className="pl-11 text-muted-foreground"><span className="font-medium text-foreground">{x.entry.actorName}</span> {describe(x.entry, false)} <time title={formatDateTime(x.at)}>{timeAgo(x.at)}</time></li>)}
    </ol>
  )
}

function Reply({ id, closed }: { id: string; closed: boolean }) {
  const { member, can } = useSession()
  const manage = can("requests.manage")
  const form = useForm(commentSchema, { body: "", internal: false }, async (data) => {
    await act({ method: "POST", path: `/requests/${id}/comments`, body: data })
    form.set({ body: "" })
  })
  const { values: v, set } = form
  return (
    <form onSubmit={form.submit} className="flex gap-3 border-t px-(--card-spacing) pt-6">
      <PersonAvatar name={member.name} className="max-sm:hidden" />
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <InputGroup className={cn("has-disabled:bg-transparent has-disabled:opacity-100 dark:has-disabled:bg-input/30", v.internal && "bg-warning/10 has-disabled:bg-warning/10")}>
          <InputGroupTextarea rows={3} aria-label="Message" aria-invalid={form.errors.body ? true : undefined} placeholder={v.internal ? "Only people who handle requests see this" : closed && !manage ? "Not sorted? Write back to reopen it" : "Write a reply"} {...form.text("body")}
            onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); e.currentTarget.form?.requestSubmit() } }} />
          <InputGroupAddon align="block-end">
            {manage && <Choice label="Who sees it" value={v.internal ? "note" : "reply"} onChange={(x) => set({ internal: x === "note" })} options={[{ value: "reply", label: "Reply" }, { value: "note", label: "Private note", icon: <LockIcon /> }]} />}
            <BusyButton type="submit" size="sm" className="ml-auto" busy={form.busy} disabled={!v.body.trim()}>{v.internal ? "Add note" : "Send"}</BusyButton>
          </InputGroupAddon>
        </InputGroup>
        <FormError>{form.error}</FormError>
      </div>
    </form>
  )
}
