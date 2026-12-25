import { formatCode, normalizeCode } from "@shared/domain"
import type { RequestType } from "@shared/domain"
import { publicRequestSchema } from "@shared/schemas"
import type { PublicTag, ScanResult } from "@shared/types"
import { useQuery, useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router"
import { ArrowLeft, ChevronRight, CircleCheck, House, Info, PackagePlus, ScanLine, SearchX, Tag, Undo2 } from "lucide-react"
import { type ReactNode, useState } from "react"
import { AssetTag, Mark } from "@/components/brand"
import { Thumb } from "@/components/item-thumb"
import { useTitle } from "@/components/page"
import { Splash } from "@/components/states"
import { Button } from "@/components/ui/button"
import { openDialog } from "@/components/ui/dialogs"
import { Avatar, Empty } from "@/components/ui/display"
import { Field, FormError, Input, Textarea } from "@/components/ui/field"
import { DialogContent } from "@/components/ui/overlay"
import { openCheckout, openReturn } from "@/features/custody"
import { EquipmentForm } from "@/features/equipment-form"
import { PhotoDrop } from "@/features/files"
import { ItemPicker } from "@/features/item-picker"
import { openRequest } from "@/features/request-form"
import { ApiError, api, messageOf } from "@/lib/api"
import { useForm } from "@/lib/form"
import { formatDate } from "@/lib/format"
import { shrinkImage } from "@/lib/image"
import { EquipmentStatusBadge, REQUEST_TYPE } from "@/lib/meta"
import { act, catalogQuery, equipmentDetailQuery, meQuery, useCatalog, useSession } from "@/lib/queries"
import { cn, store } from "@/lib/utils"

/** Where every printed label leads. Teammates get the controls; anyone else gets a way to report something. */
export const Route = createFileRoute("/s/$code")({
  loader: async ({ params, context }) => {
    const code = normalizeCode(params.code)
    const me = await context.queryClient.ensureQueryData(meQuery).catch(() => null)
    if (me?.org) {
      try {
        const [mine] = await Promise.all([api<ScanResult>("GET", `/tags/${code}`), context.queryClient.ensureQueryData(catalogQuery)])
        return { code, mine, tag: null }
      } catch (error) {
        if (!(error instanceof ApiError && error.status === 404)) throw error
      }
    }
    return { code, mine: null, tag: await api<PublicTag>("GET", `/public/tag/${code}`) }
  },
  pendingComponent: Splash,
  errorComponent: ({ error }) => <ScanFrame><Empty className="py-20" icon={<SearchX />} title="We can't open this label" action={<Button asChild variant="outline"><a href="/">Go to Keep</a></Button>}>{messageOf(error)}</Empty></ScanFrame>,
  component: ScanPage,
})

const ScanFrame = ({ children, brand }: { children: ReactNode; brand?: ReactNode }) => (
  <div className="flex min-h-dvh flex-col bg-canvas">
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col px-4 pb-safe pt-4">{brand}{children}</main>
  </div>
)

function ScanPage() {
  const { code, mine, tag } = Route.useLoaderData()
  if (!mine) return <PublicScan code={code} tag={tag!} />
  return mine.equipmentId ? <TeamScan id={mine.equipmentId} /> : <BlankLabel code={code} />
}

const TeamBar = () => {
  const { org } = useSession()
  return <div className="mb-4 flex items-center gap-1"><Button asChild variant="ghost" size="icon" aria-label="Home"><Link to="/"><House /></Link></Button><p className="flex-1 truncate text-center text-[13px] font-medium text-muted-foreground">{org.name}</p><Button asChild variant="ghost" size="icon" aria-label="Scan another"><Link to="/scan"><ScanLine /></Link></Button></div>
}

const Row = ({ icon, title, hint, ...props }: { icon: ReactNode; title: string; hint?: string } & React.ComponentProps<"button">) => (
  <button type="button" className="flex min-h-15 w-full items-center gap-3.5 border-b px-4 py-3 text-left last:border-0 hover:bg-muted/60 active:bg-muted" {...props}>
    <span className="text-muted-foreground [&_svg]:size-5">{icon}</span><span className="min-w-0 flex-1"><span className="block text-[15px] font-medium">{title}</span>{hint && <span className="block text-[13px] text-muted-foreground">{hint}</span>}</span><ChevronRight className="size-4 text-muted-foreground" />
  </button>
)
const Card = ({ children, className }: { children: ReactNode; className?: string }) => <div className={cn("overflow-hidden rounded-2xl border bg-background", className)}>{children}</div>

function TeamScan({ id }: { id: string }) {
  const { data: item } = useSuspenseQuery(equipmentDetailQuery(id))
  const { org, member, today, can } = useSession()
  const { category, location, member: people } = useCatalog()
  useTitle(item.name)
  const manage = can("equipment.manage")
  const holder = people.get(item.holderId ?? "")
  const mine = item.holderId === member.id
  const canTake = item.status === "available" && (manage || org.settings.selfCheckout)
  const late = item.dueOn !== null && item.dueOn < today
  return (
    <ScanFrame brand={<TeamBar />}>
      <Card>
        <Thumb fileId={item.photoFileId} icon={category.get(item.categoryId ?? "")?.icon} className={cn("w-full rounded-none", item.photoFileId ? "h-52" : "h-24")} />
        <div className="p-4">
          <h1 className="text-xl font-semibold tracking-tight">{item.name}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-2"><AssetTag>{item.assetTag}</AssetTag><EquipmentStatusBadge status={item.status} condition={item.condition} />{location.get(item.locationId ?? "") && <span className="text-[13px] text-muted-foreground">{location.get(item.locationId!)!.name}</span>}</div>
          {holder && <div className="mt-4 flex items-center gap-3 border-t pt-4"><Avatar name={holder.name} /><div><p className="font-medium">{mine ? "You have this" : `With ${holder.name}`}</p><p className={cn("text-[13px] text-muted-foreground", late && "font-medium text-danger-text")}>{item.dueOn ? `${late ? "Was due" : "Due back"} ${formatDate(item.dueOn)}` : "No return date"}</p></div></div>}
          {canTake && <Button size="lg" variant="brand" className="mt-4 w-full" onClick={() => openCheckout([item])}>{manage ? "Check it out" : "Take it"}</Button>}
          {item.status === "out" && (mine || manage) && <Button size="lg" variant="brand" className="mt-4 w-full" onClick={() => openReturn([item])}><Undo2 />{mine ? "Hand it back" : "Take it back"}</Button>}
        </div>
      </Card>
      <Card className="mt-4">
        {(["issue", "service", ...(canTake || mine ? [] : ["borrow"])] as RequestType[]).map((t) => { const { icon: Icon, ask, hint } = REQUEST_TYPE[t]; return <Row key={t} icon={<Icon />} title={ask} hint={hint} onClick={() => openRequest({ equipmentId: id, type: t })} /> })}
        <Link to="/equipment/$id" params={{ id }} className="flex min-h-15 items-center gap-3.5 px-4 hover:bg-muted/60"><Info className="size-5 text-muted-foreground" /><span className="flex-1 text-[15px] font-medium">See everything about it</span><ChevronRight className="size-4 text-muted-foreground" /></Link>
      </Card>
    </ScanFrame>
  )
}

function BlankLabel({ code }: { code: string }) {
  const { can } = useSession()
  const navigate = useNavigate()
  useTitle("New label")
  const claimed = (id: string) => void navigate({ to: "/equipment/$id", params: { id } })
  if (!can("equipment.manage")) return <ScanFrame brand={<TeamBar />}><Empty className="py-20" icon={<Tag />} title="This label isn't on anything yet">Whoever looks after the equipment still needs to set it up.</Empty></ScanFrame>
  return (
    <ScanFrame brand={<TeamBar />}>
      <div className="px-1 pb-5 pt-4"><p className="font-mono text-[13px] text-muted-foreground">{formatCode(code)}</p><h1 className="mt-1 text-2xl font-semibold tracking-tight">What's this label on?</h1></div>
      <Card>
        <Row icon={<PackagePlus />} title="Something new" hint="Add it to Keep now" onClick={() => openDialog((close) => <EquipmentForm close={close} claim={code} onDone={claimed} />)} />
        <Row icon={<Tag />} title="Something that's already in Keep" hint="Choose it from the list" onClick={() => openDialog((close) => <ClaimDialog code={code} close={close} onDone={claimed} />)} />
      </Card>
    </ScanFrame>
  )
}

function ClaimDialog({ code, close, onDone }: { code: string; close: () => void; onDone: (id: string) => void }) {
  const [value, setValue] = useState<string[]>([])
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)
  const save = async () => {
    setBusy(true)
    try {
      await act({ method: "POST", path: `/tags/${code}/claim`, body: { equipmentId: value[0] } }, "Label linked")
      close()
      onDone(value[0]!)
    } catch (e) {
      setError(messageOf(e))
    } finally {
      setBusy(false)
    }
  }
  return <DialogContent title="Link this label" footer={<Button disabled={!value.length} busy={busy} onClick={save}>Link label</Button>}><ItemPicker single value={value} onChange={setValue} error={error} /></DialogContent>
}

function PublicScan({ code, tag }: { code: string; tag: PublicTag }) {
  const [type, setType] = useState<RequestType | null>(null)
  const [sent, setSent] = useState<{ number: number; trackToken: string } | null>(null)
  const { data: me } = useQuery(meQuery)
  useTitle(tag.item?.name ?? tag.workspace)
  const brand = (
    <div className="mb-4 flex h-9 items-center justify-center gap-2 text-[15px] font-semibold">
      {tag.logo ? <img src={`/api/public/tag/${code}/logo`} alt="" className="h-7 max-w-24 object-contain" /> : <Mark className="size-5" />}{tag.workspace}
    </div>
  )
  const signIn = !me && <p className="mt-6 text-center text-[13px] text-muted-foreground">Work here? <Link to="/login" search={{ next: `/s/${code}` }} className="font-medium text-foreground underline underline-offset-4">Sign in</Link> to check it out.</p>

  if (sent) {
    return (
      <ScanFrame brand={brand}>
        <Empty className="py-16" icon={<CircleCheck className="text-good" />} title="Sent, thank you" action={<><Button asChild><Link to="/r/$token" params={{ token: sent.trackToken }}>Follow request #{sent.number}</Link></Button><Button variant="outline" onClick={() => { setSent(null); setType(null) }}>Send another</Button></>}>
          {tag.workspace} has been told. Keep the link below if you want to see their reply.
        </Empty>
      </ScanFrame>
    )
  }
  if (!tag.item) return <ScanFrame brand={brand}><Empty className="py-16" icon={<Tag />} title="This label isn't on anything yet">It belongs to {tag.workspace}. {tag.foundMessage}</Empty>{signIn}</ScanFrame>
  if (type) return <ScanFrame brand={brand}><PublicForm code={code} type={type} item={tag.item.name} onBack={() => setType(null)} onSent={setSent} /></ScanFrame>
  return (
    <ScanFrame brand={brand}>
      <Card>
        {tag.item.hasPhoto ? <Thumb src={`/api/public/tag/${code}/photo`} className="h-52 w-full rounded-none" /> : <Thumb icon={tag.item.icon} className="h-24 w-full rounded-none" />}
        <div className="p-4"><h1 className="text-xl font-semibold tracking-tight">{tag.item.name}</h1><div className="mt-2 flex flex-wrap items-center gap-2"><AssetTag>{tag.item.assetTag}</AssetTag><EquipmentStatusBadge status={tag.item.status} />{tag.item.category && <span className="text-[13px] text-muted-foreground">{tag.item.category}</span>}</div></div>
      </Card>
      {tag.foundMessage && <p className="mt-4 rounded-xl bg-brand-soft px-4 py-3 text-sm text-brand-text">{tag.foundMessage}</p>}
      {tag.acceptsRequests
        ? <Card className="mt-4">{(["issue", "service", "borrow", "return", "other"] as const).map((t) => { const { icon: Icon, ask, hint } = REQUEST_TYPE[t]; return <Row key={t} icon={<Icon />} title={ask} hint={hint} onClick={() => setType(t)} /> })}</Card>
        : !tag.foundMessage && <p className="mt-4 text-center text-sm text-muted-foreground">This belongs to {tag.workspace}. Please hand it back if you've found it.</p>}
      {signIn}
    </ScanFrame>
  )
}

function PublicForm({ code, type, item, onBack, onSent }: { code: string; type: Exclude<RequestType, "purchase"> | RequestType; item: string; onBack: () => void; onSent: (r: { number: number; trackToken: string }) => void }) {
  const [photos, setPhotos] = useState<File[]>([])
  const saved = store.get<{ name: string; email: string }>("reporter", { name: "", email: "" })
  const form = useForm(publicRequestSchema, { type: type as "issue", title: "", body: "", name: saved.name, email: saved.email }, async (data) => {
    const payload = new FormData()
    payload.set("request", JSON.stringify(data))
    for (const p of photos) payload.append("photos", await shrinkImage(p))
    const result = await api<{ number: number; trackToken: string }>("POST", `/public/tag/${code}/requests`, payload)
    store.set("reporter", { name: data.name, email: data.email ?? "" })
    onSent(result)
  })
  const { errors: e, text } = form
  const meta = REQUEST_TYPE[type]
  return (
    <form onSubmit={form.submit} noValidate className="grid gap-4">
      <Button variant="ghost" size="sm" onClick={onBack} className="-ml-2 justify-self-start text-muted-foreground"><ArrowLeft />Back</Button>
      <div><h1 className="text-2xl font-semibold tracking-tight">{meta.ask}</h1><p className="mt-1 text-muted-foreground">{item}</p></div>
      <Field label={type === "issue" ? "What's wrong?" : "In a few words"} error={e.title}><Input autoFocus placeholder={meta.placeholder} {...text("title")} className="h-11" /></Field>
      <Field label="Anything else we should know?" optional error={e.body}><Textarea {...text("body")} /></Field>
      {(type === "issue" || type === "return" || type === "service") && <PhotoDrop files={photos} onChange={setPhotos} max={3} label="Add a photo" />}
      <Field label="Your name" error={e.name}><Input autoComplete="name" {...text("name")} className="h-11" /></Field>
      <Field label="Email" optional error={e.email} hint="Only used to reply to you"><Input type="email" autoComplete="email" {...text("email")} className="h-11" /></Field>
      <FormError>{form.error}</FormError>
      <Button type="submit" size="lg" variant="brand" busy={form.busy}>Send</Button>
    </form>
  )
}
