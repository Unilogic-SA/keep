import type { PersonRow } from "@shared/types"
import { canManageRole, type Role, ROLE_META, ROLES } from "@shared/domain"
import { personSchema } from "@shared/schemas"
import { CheckIcon, CopyIcon } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import { BusyButton } from "@/components/busy-button"
import { DatePicker } from "@/components/date-picker"
import { DialogContent, openDialog } from "@/components/dialogs"
import { CheckRow, Field, FormError, Input, formGrid, half } from "@/components/form"
import { Picker } from "@/components/picker"
import { Button } from "@/components/ui/button"
import { messageOf } from "@/lib/api"
import { useForm } from "@/lib/form"
import { hasKeys } from "@/lib/keyboard"
import { act, useSession } from "@/lib/queries"

/** A link worth passing on by hand, for when Keep can't send email or the email went missing. */
function LinkDialog({ title, body, url, close }: { title: string; body: string; url: string; close: () => void }) {
  const [copied, setCopied] = useState(false)
  return (
    <DialogContent title={title} footer={<Button variant="outline" onClick={close}>Done</Button>}>
      <p className="mb-3 text-sm text-muted-foreground">{body}</p>
      <div className="flex gap-2">
        <Input readOnly value={url} onFocus={(e) => e.target.select()} aria-label="Link" className="font-mono text-xs" />
        <Button onClick={() => navigator.clipboard.writeText(url).then(() => setCopied(true), () => toast.error("Select the link and copy it by hand."))}>{copied ? <CheckIcon /> : <CopyIcon />}{copied ? "Copied" : "Copy"}</Button>
      </div>
    </DialogContent>
  )
}

export async function sendInvite(person: { id: string; name: string }) {
  try {
    const { url, emailed } = await act<{ url: string; emailed: boolean }>({ method: "POST", path: `/people/${person.id}/invite` })
    openDialog((close) => <LinkDialog close={close} url={url} title={emailed ? `Invitation sent to ${person.name}` : `Invite ${person.name}`} body={emailed ? "It's on its way by email. You can also share this link with them. It works for 14 days." : "Send them this link. It lets them choose a password and sign in, and it works for 14 days."} />)
  } catch (error) {
    toast.error(messageOf(error))
  }
}
export async function sendReset(person: { id: string; name: string }) {
  try {
    const { url } = await act<{ url: string }>({ method: "POST", path: `/people/${person.id}/reset-link` })
    openDialog((close) => <LinkDialog close={close} url={url} title={`Reset ${person.name}'s password`} body={`Send this to ${person.name} and nobody else. It opens their account, works once, and stops working after an hour.`} />)
  } catch (error) {
    toast.error(messageOf(error))
  }
}

function PersonDialog({ person, close, onAdded }: { person?: PersonRow; close: () => void; onAdded?: (p: { id: string; name: string }) => void }) {
  const { member, today } = useSession()
  // Most people never sign in. They're recorded so their things can be.
  const [invite, setInvite] = useState(false)
  const form = useForm(personSchema, { name: person?.name ?? "", email: person?.email ?? "", phone: person?.phone ?? "", startedOn: person?.startedOn ?? null, title: person?.title ?? "", team: person?.team ?? "", role: person?.role ?? ("member" as Role), active: person?.active ?? true }, async (data) => {
    if (person) {
      await act({ method: "PATCH", path: `/people/${person.id}`, body: data }, "Changes saved")
      return close()
    }
    const { id } = await act<{ id: string }>({ method: "POST", path: "/people", body: data })
    close()
    if (data.email && invite) await sendInvite({ id, name: data.name })
    else if (!onAdded) toast.success(`${data.name} added`)
    onAdded?.({ id, name: data.name })
  })
  const { values: v, errors: e, set, text } = form
  const locked = person?.access === "active"
  return (
    <DialogContent title={person ? `Edit ${person.name}` : onAdded ? "New starter" : "Add a person"} description={onAdded ? "First their details, then what they're getting." : undefined} onInteractOutside={(ev) => form.dirty && ev.preventDefault()}
      footer={<><Button variant="outline" onClick={close}>Cancel</Button><BusyButton type="submit" form="person-form" busy={form.busy}>{person ? "Save changes" : onAdded ? "Add and choose their kit" : v.email && invite ? "Add and invite" : "Add person"}</BusyButton></>}>
      <form id="person-form" onSubmit={form.submit} noValidate className={`${formGrid} gap-5`}>
        <Field label="Name" error={e.name} className="sm:col-span-2"><Input autoFocus={hasKeys} autoCapitalize="words" autoCorrect="off" autoComplete="off" {...text("name")} /></Field>
        <Field className={half} label="Job title" optional error={e.title}><Input placeholder="Senior designer" {...text("title")} /></Field>
        <Field className={half} label="Team" optional error={e.team}><Input placeholder="Creative" {...text("team")} /></Field>
        <Field label="Email" optional={!locked} error={e.email} className="sm:col-span-2" hint={locked ? "They sign in with this, so it can't be changed here." : "Only needed if they'll sign in."}><Input type="email" disabled={locked} {...text("email")} /></Field>
        <Field className={half} label="Phone" optional error={e.phone}><Input type="tel" {...text("phone")} /></Field>
        <Field className={half} label="Started on" optional error={e.startedOn}><DatePicker longRange today={today} value={v.startedOn} onChange={(startedOn) => set({ startedOn })} /></Field>
        {!person && v.email && <CheckRow className="sm:col-span-2" label="Let them sign in to Keep" hint="For leadership and whoever looks after the assets." checked={invite} onChange={setInvite} />}
        {/* A role only means something once somebody can sign in. */}
        {(invite || (person && (person.access !== "none" || person.role !== "member"))) && (
          <Field label="Role" className="sm:col-span-2" hint={ROLE_META[v.role].description} error={e.role}>
            <Picker value={v.role} onChange={(r) => r && set({ role: r as Role })} options={ROLES.map((r) => ({ value: r, label: ROLE_META[r].label, disabled: !canManageRole(member.role, r) && r !== person?.role }))} />
          </Field>
        )}
        {form.error && <div className="sm:col-span-2"><FormError>{form.error}</FormError></div>}
      </form>
    </DialogContent>
  )
}
export const openPerson = (person?: PersonRow) => openDialog((close) => <PersonDialog person={person} close={close} />)
export const openStarter = (onAdded: (p: { id: string; name: string }) => void) => openDialog((close) => <PersonDialog close={close} onAdded={onAdded} />)
