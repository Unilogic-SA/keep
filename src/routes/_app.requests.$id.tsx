import type { ActivityEntry, RequestComment } from "@shared/types"
import { can as roleCan, daysBetween } from "@shared/domain"
import { commentSchema } from "@shared/schemas"
import { useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router"
import { Ellipsis, ImagePlus, Link2, Lock, QrCode, Trash2, Undo2, Wrench } from "lucide-react"
import type { ReactNode } from "react"
import { toast } from "sonner"
import { AssetTag } from "@/components/brand"
import { fileUrl, Thumb } from "@/components/item-thumb"
import { Page } from "@/components/page"
import { Button } from "@/components/ui/button"
import { Segmented } from "@/components/ui/controls"
import { confirm } from "@/components/ui/dialogs"
import { Avatar, Badge, Facts, Panel } from "@/components/ui/display"
import { FormError, Textarea } from "@/components/ui/field"
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from "@/components/ui/overlay"
import { Picker } from "@/components/ui/picker"
import { useDescribe } from "@/features/activity"
import { openPhoto, UploadButton } from "@/features/files"
import { enumOptions, memberOptions } from "@/features/options"
import { openRepair } from "@/features/repair-form"
import { useForm } from "@/lib/form"
import { formatDate, formatDateTime, formatRange, timeAgo } from "@/lib/format"
import { EquipmentStatusBadge, PRIORITY, PriorityIcon, REQUEST_STATUS, REQUEST_TYPE, RequestStatusBadge } from "@/lib/meta"
import { act, requestQuery, useAct, useCatalog, useEquipment, useSession } from "@/lib/queries"
import { cn } from "@/lib/utils"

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
  const later = r.neededFrom !== null && daysBetween(today, r.neededFrom) > 0

  const remove = async () => {
    if (await confirm({ title: `Delete request #${r.number}?`, body: "The conversation and photos go too. This can't be undone.", action: "Delete", danger: true }) && await run({ method: "POST", path: "/requests/delete", body: { ids: [id] } }, "Request deleted")) void navigate({ to: "/requests" })
  }
  const quick = manage && !closed && r.equipment && (
    r.type === "borrow" && r.requesterId && (r.equipment.status === "available" || later) ? <Button busy={busy} onClick={() => run({ method: "POST", path: `/requests/${id}/fulfil` }, later ? "Booked" : `Checked out to ${r.requesterName}`)}>{later ? `Book it for ${r.requesterName}` : `Check out to ${r.requesterName}`}</Button>
    : r.type === "return" && r.equipment.status === "out" ? <Button busy={busy} onClick={() => run({ method: "POST", path: `/requests/${id}/fulfil` }, "Returned")}><Undo2 />Take it back</Button>
    : (r.type === "issue" || r.type === "service") && r.equipment.status !== "repair" ? <Button variant="outline" onClick={() => openRepair({ equipmentId: r.equipment!.id, requestId: id, title: r.title })}><Wrench />Send for repair</Button> : null)

  return (
    <Page title={`#${r.number} ${r.title}`} back={{ to: "/requests", label: "Requests" }}
      heading={<div className="min-w-0 flex-1 basis-80"><p className="flex items-center gap-2 text-[13px] text-muted-foreground"><type.icon className="size-4" />{type.label} #{r.number}</p><h1 className="mt-1 text-xl font-semibold tracking-tight">{r.title}</h1></div>}
      actions={<>
        {quick}
        {manage && !closed && <Button variant={quick ? "outline" : "primary"} busy={busy} onClick={() => patch({ status: "resolved" }, "Marked as resolved")}>Resolve</Button>}
        {manage && closed && <Button variant="outline" busy={busy} onClick={() => patch({ status: "open" }, "Reopened")}>Reopen</Button>}
        {manage && <Menu><MenuTrigger asChild><Button variant="outline" size="icon" aria-label="More"><Ellipsis /></Button></MenuTrigger><MenuContent>
          <MenuItem onSelect={() => navigator.clipboard.writeText(`${location.origin}/r/${r.trackToken}`).then(() => toast.success("Link copied. Anyone with it can follow this request."), () => toast.error("The link couldn't be copied."))}><Link2 />Copy tracking link</MenuItem>
          <MenuSeparator /><MenuItem danger onSelect={remove}><Trash2 />Delete</MenuItem>
        </MenuContent></Menu>}
      </>}>
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="grid min-w-0 grid-cols-1 gap-6">
          <div className="flex gap-3">
            <Avatar name={r.requesterName} />
            <div className="min-w-0 flex-1"><p className="text-[13px]"><span className="font-medium">{r.requesterName}</span> <time title={formatDateTime(r.createdAt)} className="text-muted-foreground">{timeAgo(r.createdAt)}</time>{r.viaLabel && <Badge icon={<QrCode />} className="ml-2">Scanned the label</Badge>}</p>
              {r.body ? <p className="mt-1.5 whitespace-pre-wrap break-words">{r.body}</p> : <p className="mt-1.5 text-muted-foreground">No details given.</p>}
              {photos.length > 0 && <div className="mt-3 flex flex-wrap gap-2">{photos.map((f) => <button key={f.id} type="button" onClick={() => openPhoto(f)} aria-label={`View ${f.name}`} className="size-28 overflow-hidden rounded-lg border bg-muted"><img src={fileUrl(f.id)} alt="" className="size-full object-cover" /></button>)}</div>}
            </div>
          </div>
          <Thread comments={r.comments} activity={r.activity} />
          <Reply id={id} closed={closed} />
        </div>

        <Panel className="grid gap-4 p-4">
          {manage ? <>
            <Setting label="Status"><Picker label="Status" value={r.status} onChange={(v) => v && v !== r.status && patch({ status: v })} options={enumOptions(REQUEST_STATUS)} /></Setting>
            <Setting label="Priority"><Picker label="Priority" value={r.priority} onChange={(v) => v && v !== r.priority && patch({ priority: v })} options={(Object.keys(PRIORITY) as (keyof typeof PRIORITY)[]).map((p) => ({ value: p, label: PRIORITY[p].label, icon: <PriorityIcon priority={p} /> }))} /></Setting>
            <Setting label="Assigned to"><Picker clearable label="Assigned to" value={r.assigneeId} onChange={(v) => patch({ assigneeId: v })} placeholder="Nobody yet" options={memberOptions(activeMembers.filter((m) => m.hasAccount && roleCan(m.role, "requests.manage")))} /></Setting>
          </> : <Facts items={[["Status", <RequestStatusBadge status={r.status} />], ["Handled by", people.get(r.assigneeId ?? "")?.name]]} />}
          {(r.neededFrom || (manage && r.requesterEmail)) && <Facts className="border-t pt-4" items={[
            [r.type === "borrow" ? "Wanted" : "Needed by", r.neededFrom && (r.neededTo ? formatRange(r.neededFrom, r.neededTo) : formatDate(r.neededFrom))], ["Email", manage && r.requesterEmail && <a className="text-brand-text hover:underline" href={`mailto:${r.requesterEmail}`}>{r.requesterEmail}</a>],
          ] as [string, ReactNode][]} />}
          {r.equipment && <Link to="/equipment/$id" params={{ id: r.equipment.id }} className="-m-1 flex items-center gap-3 rounded-lg border-t p-1 pt-4 hover:underline">
            <Thumb fileId={r.equipment.photoFileId} icon={icon} className="size-11" /><span className="min-w-0"><span className="block truncate font-medium">{r.equipment.name}</span><span className="mt-1 flex items-center gap-1.5"><AssetTag>{r.equipment.assetTag}</AssetTag><EquipmentStatusBadge status={r.equipment.status} /></span></span>
          </Link>}
          <div className="border-t pt-3"><UploadButton variant="ghost" target={{ entityType: "request", entityId: id, role: "photo" }}><ImagePlus />Add a photo</UploadButton></div>
        </Panel>
      </div>
    </Page>
  )
}

const Setting = ({ label, children }: { label: string; children: ReactNode }) => <div className="grid gap-1.5"><span className="text-[13px] text-muted-foreground">{label}</span>{children}</div>

/** Messages and changes in the order they happened. */
function Thread({ comments, activity }: { comments: RequestComment[]; activity: ActivityEntry[] }) {
  const describe = useDescribe()
  const all = [...comments.map((c) => ({ at: c.createdAt, id: c.id, comment: c })), ...activity.filter((a) => a.action === "updated").map((a) => ({ at: a.createdAt, id: a.id, entry: a }))].sort((a, b) => a.at - b.at)
  if (!all.length) return null
  return (
    <ol className="grid gap-4 border-t pt-6">
      {all.map((x) => "comment" in x ? (
        <li key={x.id} className="flex gap-3"><Avatar name={x.comment.authorName} />
          <div className={cn("min-w-0 flex-1", x.comment.internal && "rounded-lg bg-warn-soft px-3 py-2")}><p className="text-[13px]"><span className="font-medium">{x.comment.authorName}</span> <time title={formatDateTime(x.at)} className="text-muted-foreground">{timeAgo(x.at)}</time>{x.comment.internal && <span className="ml-2 inline-flex items-center gap-1 text-warn-text"><Lock className="size-3" />Private note</span>}</p><p className="mt-1 whitespace-pre-wrap break-words">{x.comment.body}</p></div>
        </li>
      ) : <li key={x.id} className="pl-11 text-[13px] text-muted-foreground"><span className="font-medium text-foreground">{x.entry.actorName}</span> {describe(x.entry, false)} <time title={formatDateTime(x.at)}>{timeAgo(x.at)}</time></li>)}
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
    <form onSubmit={form.submit} className="flex gap-3 border-t pt-6">
      <Avatar name={member.name} className="max-sm:hidden" />
      <div className="grid min-w-0 flex-1 gap-2.5">
        <Textarea aria-label="Message" aria-invalid={form.errors.body ? true : undefined} placeholder={v.internal ? "Only people who handle requests see this" : closed && !manage ? "Not sorted? Write back to reopen it" : "Write a reply"} {...form.text("body")} className={cn(v.internal && "bg-warn-soft/60")}
          onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); e.currentTarget.form?.requestSubmit() } }} />
        <FormError>{form.error}</FormError>
        <div className="flex items-center justify-between gap-2">
          {manage ? <Segmented label="Who sees it" value={v.internal ? "note" : "reply"} onChange={(x) => set({ internal: x === "note" })} options={[{ value: "reply", label: "Reply" }, { value: "note", label: "Private note", icon: <Lock /> }]} /> : <span />}
          <Button type="submit" busy={form.busy} disabled={!v.body.trim()}>{v.internal ? "Add note" : "Send"}</Button>
        </div>
      </div>
    </form>
  )
}
