import { formatCode, normalizeCode, SAMPLE_CODE } from "@shared/domain"
import type { RequestType } from "@shared/domain"
import { publicRequestSchema } from "@shared/schemas"
import type { Me, PublicTag, ScanResult } from "@shared/types"
import { useQuery, useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router"
import { cn } from "cn"
import { ArrowLeftIcon, ArrowRightLeftIcon, CircleCheckIcon, HandHelpingIcon, HouseIcon, InfoIcon, PackagePlusIcon, QrCodeIcon, ScanLineIcon, SearchXIcon, TagIcon, Undo2Icon, UserPlusIcon } from "lucide-react"
import { type ReactNode, useEffect, useState } from "react"
import { AssetTag } from "@/components/brand"
import { BusyButton } from "@/components/busy-button"
import { DialogContent, openDialog } from "@/components/dialogs"
import { EmptyState } from "@/components/empty-state"
import { Field, FieldGroup, FormError, Input, Textarea } from "@/components/form"
import { useTitle } from "@/components/page"
import { PersonAvatar } from "@/components/person"
import { Splash } from "@/components/states"
import { fileUrl, Thumb } from "@/components/thumb"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { openAssign, openReturn } from "@/features/custody"
import { EquipmentForm } from "@/features/equipment-form"
import { PhotoDrop } from "@/features/files"
import { ItemPicker } from "@/features/item-picker"
import { openRequest } from "@/features/request-form"
import { Contact, TapRow, VisitorPage } from "@/features/visitor"
import { ApiError, api, messageOf } from "@/lib/api"
import { applyBrand, orgBrand } from "@/lib/brand"
import { useForm } from "@/lib/form"
import { formatDate } from "@/lib/format"
import { shrinkImage } from "@/lib/image"
import { AssetStatusBadge, REQUEST_TYPE } from "@/lib/meta"
import { act, catalogQuery, equipmentDetailQuery, meQuery, useCatalog, useSession } from "@/lib/queries"
import { store } from "@/lib/utils"

/** Where every printed label leads. Teammates get the controls; anyone else gets a way to report something. */
export const Route = createFileRoute("/s/$code")({
  loader: async ({ params, context }) => {
    const code = normalizeCode(params.code)
    const me = await context.queryClient.ensureQueryData(meQuery).catch(() => null)
    if (code === SAMPLE_CODE) return { code, mine: null, tag: null, org: me?.org ?? null }
    if (me?.org) {
      try {
        const [mine] = await Promise.all([api<ScanResult>("GET", `/tags/${code}`), context.queryClient.ensureQueryData(catalogQuery)])
        return { code, mine, tag: null, org: null }
      } catch (error) {
        if (!(error instanceof ApiError && error.status === 404)) throw error
      }
    }
    return { code, mine: null, tag: await api<PublicTag>("GET", `/public/tag/${code}`), org: null }
  },
  pendingComponent: Splash,
  errorComponent: ({ error }) => <EmptyState className="min-h-dvh" icon={<SearchXIcon />} title="We can't open this label" action={<Button asChild variant="outline"><a href="/">Go to the start page</a></Button>}>{messageOf(error)}</EmptyState>,
  component: ScanPage,
})

function ScanPage() {
  const { code, mine, tag, org } = Route.useLoaderData()
  if (code === SAMPLE_CODE) return <SampleScan org={org} />
  if (!mine) return <PublicScan code={code} tag={tag!} />
  return mine.equipmentId ? <TeamScan id={mine.equipmentId} /> : <BlankLabel code={code} />
}

/** For the team: the asset on its own, with the few things you'd want while standing next to it. */
function TeamFrame({ children }: { children: ReactNode }) {
  const { org } = useSession()
  useEffect(() => { applyBrand(orgBrand(org)) }, [org])
  return (
    <div className="flex min-h-dvh flex-col bg-sidebar">
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-4 px-4 pt-3 pb-safe">
        <div className="flex items-center gap-1"><Button asChild variant="ghost" size="icon-lg" aria-label="Home"><Link to="/"><HouseIcon /></Link></Button><p className="flex-1 truncate text-center font-medium text-muted-foreground">{org.name}</p><Button asChild variant="ghost" size="icon-lg" aria-label="Scan another"><Link to="/scan"><ScanLineIcon /></Link></Button></div>
        {children}
      </main>
    </div>
  )
}

function TeamScan({ id }: { id: string }) {
  const { data: item } = useSuspenseQuery(equipmentDetailQuery(id))
  const { org, member, today, can } = useSession()
  const { category, location, member: people } = useCatalog()
  const navigate = useNavigate()
  useTitle(item.name)
  const manage = can("equipment.manage")
  const holder = people.get(item.holderId ?? "")
  const mine = item.holderId === member.id
  const borrow = item.status === "available" && !manage && org.settings.selfCheckout
  const late = item.dueOn !== null && item.dueOn < today
  const place = location.get(item.locationId ?? "")
  // Something on loan is most likely being brought back. Something that's theirs to keep isn't, so that sits lower down.
  const returning = item.status === "out" && item.dueOn !== null && (mine || manage)
  const giveBack = () => openReturn([item], mine ? undefined : holder?.name.split(" ")[0])
  return (
    <TeamFrame>
      <Card className="gap-0 py-0">
        <Thumb fileId={item.photoFileId} icon={category.get(item.categoryId ?? "")?.icon} className={cn("w-full rounded-none", item.photoFileId ? "h-52" : "h-24")} />
        <CardContent className="flex flex-col gap-4 py-4">
          <div><h1 className="text-xl font-semibold tracking-tight">{item.name}</h1><div className="mt-2 flex flex-wrap items-center gap-2"><AssetTag>{item.assetTag}</AssetTag><AssetStatusBadge status={item.status} condition={item.condition} dueOn={item.dueOn} today={today} />{!holder && place && <span className="text-muted-foreground">{place.name}</span>}</div></div>
          {holder && <div className="flex items-center gap-3 border-t pt-4"><PersonAvatar name={holder.name} size="lg" /><div className="min-w-0 flex-1"><p className="font-medium">{mine ? "You have this" : can("people.view") ? <Link to="/people/$id" params={{ id: holder.id }} className="hover:underline">{holder.name}</Link> : holder.name}</p><p className={cn("text-muted-foreground", late && "text-destructive")}>{item.dueOn ? `${late ? "Was due" : "Due back"} ${formatDate(item.dueOn)}` : mine ? "Yours to keep" : "Theirs to keep"}</p></div></div>}
          {item.status === "available" && manage && <Button size="lg" onClick={() => openAssign([item])}><UserPlusIcon data-icon="inline-start" />Assign or lend</Button>}
          {borrow && <Button size="lg" onClick={() => openAssign([item])}><HandHelpingIcon data-icon="inline-start" />Borrow it</Button>}
          {returning && <Button size="lg" onClick={giveBack}><Undo2Icon data-icon="inline-start" />{mine ? "Hand it back" : "Mark as returned"}</Button>}
        </CardContent>
      </Card>
      <Card className="gap-0 py-0">
        {(["issue", "service", ...(borrow || manage || mine ? [] : ["borrow"])] as RequestType[]).map((t) => { const { icon: Icon, ask, hint } = REQUEST_TYPE[t]; return <TapRow key={t} icon={<Icon />} title={ask} hint={hint} onClick={() => openRequest({ equipmentId: id, type: t })} /> })}
        {item.status === "out" && manage && <TapRow icon={<ArrowRightLeftIcon />} title="Move it to someone else" onClick={() => openAssign([item])} />}
        {item.status === "out" && (mine || manage) && !returning && <TapRow icon={<Undo2Icon />} title={mine ? "Hand it back" : "Mark as returned"} onClick={giveBack} />}
        <TapRow icon={<InfoIcon />} title="See everything about it" onClick={() => navigate({ to: "/assets/$id", params: { id } })} />
      </Card>
    </TeamFrame>
  )
}

function BlankLabel({ code }: { code: string }) {
  const { can } = useSession()
  const navigate = useNavigate()
  useTitle("New label")
  const claimed = (id: string) => void navigate({ to: "/assets/$id", params: { id } })
  if (!can("equipment.manage")) return <TeamFrame><EmptyState className="py-20" icon={<TagIcon />} title="This label isn't on anything yet">Whoever looks after the assets still needs to set it up.</EmptyState></TeamFrame>
  return (
    <TeamFrame>
      <div className="px-1 pt-4 pb-1"><p className="font-mono text-muted-foreground">{formatCode(code)}</p><h1 className="mt-1 text-2xl font-semibold tracking-tight">What's this label on?</h1></div>
      <Card className="gap-0 py-0">
        <TapRow icon={<PackagePlusIcon />} title="Something new" hint="Add it as an asset now" onClick={() => openDialog((close) => <EquipmentForm close={close} claim={code} onDone={claimed} />)} />
        <TapRow icon={<TagIcon />} title="Something you've already added" hint="Choose it from the list" onClick={() => openDialog((close) => <ClaimDialog code={code} close={close} onDone={claimed} />)} />
      </Card>
    </TeamFrame>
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
  return <DialogContent title="Link this label" footer={<BusyButton disabled={!value.length} busy={busy} onClick={save}>Link label</BusyButton>}><ItemPicker single value={value} onChange={setValue} error={error} /></DialogContent>
}

function PublicScan({ code, tag }: { code: string; tag: PublicTag }) {
  const [type, setType] = useState<RequestType | null>(null)
  const [sent, setSent] = useState<{ number: number; trackToken: string } | null>(null)
  const { data: me } = useQuery(meQuery)
  useTitle(tag.item?.name)
  const frame = (children: ReactNode) => <VisitorPage name={tag.workspace} accent={tag.accent} logo={tag.logo ? `/api/public/tag/${code}/logo` : null}>{children}</VisitorPage>
  const contact = <Contact {...tag.contact} />
  const signIn = !me && <p className="mt-auto pt-4 text-center text-muted-foreground">Work here? <Link to="/login" search={{ next: `/s/${code}` }} className="font-medium text-foreground underline underline-offset-4">Sign in</Link></p>

  if (sent) {
    return frame(
      <EmptyState className="py-16" icon={<CircleCheckIcon className="text-success" />} title="Sent, thank you" action={<><Button asChild><Link to="/r/$token" params={{ token: sent.trackToken }}>Follow request #{sent.number}</Link></Button><Button variant="outline" onClick={() => { setSent(null); setType(null) }}>Send another</Button></>}>
        {tag.workspace} has been told. You can follow the request to see where it stands.
      </EmptyState>,
    )
  }
  if (!tag.item) return frame(<><EmptyState className="py-16" icon={<TagIcon />} title="This label isn't on anything yet">It belongs to {tag.workspace}. {tag.foundMessage}</EmptyState>{contact}{signIn}</>)
  if (type) return frame(<PublicForm code={code} type={type} item={tag.item.name} onBack={() => setType(null)} onSent={setSent} />)
  return frame(
    <>
      <Card className="gap-0 py-0">
        {tag.item.hasPhoto ? <Thumb src={`/api/public/tag/${code}/photo`} className="h-52 w-full rounded-none" /> : <Thumb icon={tag.item.icon} className="h-24 w-full rounded-none" />}
        <CardContent className="py-4"><h1 className="text-xl font-semibold tracking-tight">{tag.item.name}</h1><div className="mt-2 flex flex-wrap items-center gap-2"><AssetTag>{tag.item.assetTag}</AssetTag>{tag.item.category && <span className="text-muted-foreground">{tag.item.category}</span>}</div></CardContent>
      </Card>
      {tag.foundMessage && <Alert><InfoIcon /><AlertDescription className="text-foreground">{tag.foundMessage}</AlertDescription></Alert>}
      {tag.acceptsRequests
        ? <Card className="gap-0 py-0">{(["issue", "return", "service", "borrow", "other"] as const).map((t) => { const { icon: Icon, ask, hint } = REQUEST_TYPE[t]; return <TapRow key={t} icon={<Icon />} title={ask} hint={hint} onClick={() => setType(t)} /> })}</Card>
        : !tag.foundMessage && <p className="text-center text-muted-foreground">This belongs to {tag.workspace}. Please get in touch if you've found it.</p>}
      {contact}
      {signIn}
    </>,
  )
}

/** Where the label drawn at sign-up and under Branding leads: what a stranger sees, with nothing behind it. */
function SampleScan({ org }: { org: Me["org"] }) {
  const [tapped, setTapped] = useState(false)
  useTitle("Sample label")
  return (
    <VisitorPage name={org?.name ?? "Your company"} accent={org?.settings.accent ?? ""} logo={org?.logoFileId ? fileUrl(org.logoFileId) : null}>
      <Alert><QrCodeIcon /><AlertTitle>This is a sample</AlertTitle><AlertDescription>It's what anyone sees when they scan one of your labels. No app and no account needed.</AlertDescription></Alert>
      <Card className="gap-0 py-0">
        <Thumb icon="laptop" className="h-24 w-full rounded-none" />
        <CardContent className="py-4"><h1 className="text-xl font-semibold tracking-tight">MacBook Pro 14</h1><div className="mt-2 flex flex-wrap items-center gap-2"><AssetTag>{`${org?.assetPrefix ?? "KEEP"}-0012`}</AssetTag><span className="text-muted-foreground">Computers</span></div></CardContent>
      </Card>
      <Card className="gap-0 py-0">{(["issue", "return", "service"] as const).map((t) => { const { icon: Icon, ask, hint } = REQUEST_TYPE[t]; return <TapRow key={t} icon={<Icon />} title={ask} hint={hint} onClick={() => setTapped(true)} /> })}</Card>
      <p role="status" className="min-h-10 text-center text-muted-foreground">{tapped && "On a real label, this opens a short form that goes to whoever looks after the assets."}</p>
      <Button asChild variant="outline" size="lg"><a href={org ? "/" : "/signup"}>{org ? "Back to Keep" : "Set up your own"}</a></Button>
    </VisitorPage>
  )
}

function PublicForm({ code, type, item, onBack, onSent }: { code: string; type: RequestType; item: string; onBack: () => void; onSent: (r: { number: number; trackToken: string }) => void }) {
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
    <form onSubmit={form.submit} noValidate className="flex flex-col gap-5">
      <Button variant="ghost" onClick={onBack} className="-ml-2 self-start text-muted-foreground"><ArrowLeftIcon data-icon="inline-start" />Back</Button>
      <div><h1 className="text-2xl font-semibold tracking-tight">{meta.ask}</h1><p className="mt-1 text-muted-foreground">{item}</p></div>
      <FieldGroup>
        <Field label={type === "issue" ? "What's wrong?" : "In a few words"} error={e.title}><Input autoFocus placeholder={meta.placeholder} {...text("title")} className="h-11 bg-background" /></Field>
        <Field label="Anything else we should know?" optional error={e.body}><Textarea className="bg-background" {...text("body")} /></Field>
        {(type === "issue" || type === "return" || type === "service") && <PhotoDrop files={photos} onChange={setPhotos} max={3} label="Add a photo" />}
        <Field label="Your name" error={e.name}><Input autoComplete="name" {...text("name")} className="h-11 bg-background" /></Field>
        <Field label="Email" optional error={e.email} hint="Only used to tell you when it moves along"><Input type="email" autoComplete="email" {...text("email")} className="h-11 bg-background" /></Field>
        <FormError>{form.error}</FormError>
        <BusyButton type="submit" size="lg" className="h-11" busy={form.busy}>Send</BusyButton>
      </FieldGroup>
    </form>
  )
}
