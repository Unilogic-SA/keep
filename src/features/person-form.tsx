import { canManageRole, ROLE_META, ROLES, type Role } from "@shared/domain"
import { personSchema } from "@shared/schemas"
import type { PersonRow } from "@shared/types"
import { Check, Copy } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { CheckRow } from "@/components/ui/controls"
import { openDialog } from "@/components/ui/dialogs"
import { Field, FormError, Input } from "@/components/ui/field"
import { DialogContent } from "@/components/ui/overlay"
import { Picker } from "@/components/ui/picker"
import { messageOf } from "@/lib/api"
import { useForm } from "@/lib/form"
import { act, useSession } from "@/lib/queries"

/** A link worth passing on by hand, for when Keep can't send email or the email went missing. */
function LinkDialog({ title, body, url, close }: { title: string; body: string; url: string; close: () => void }) {
  const [copied, setCopied] = useState(false)
  return (
    <DialogContent title={title} footer={<Button variant="outline" onClick={close}>Done</Button>}>
      <p className="mb-3 text-sm text-muted-foreground">{body}</p>
      <div className="flex gap-2">
        <Input readOnly value={url} onFocus={(e) => e.target.select()} aria-label="Link" className="font-mono text-xs" />
        <Button onClick={() => navigator.clipboard.writeText(url).then(() => setCopied(true), () => toast.error("Select the link and copy it by hand."))}>{copied ? <Check /> : <Copy />}{copied ? "Copied" : "Copy"}</Button>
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

function PersonDialog({ person, close }: { person?: PersonRow; close: () => void }) {
  const { member } = useSession()
  const [invite, setInvite] = useState(!person)
  const form = useForm(personSchema, { name: person?.name ?? "", email: person?.email ?? "", title: person?.title ?? "", team: person?.team ?? "", role: person?.role ?? ("member" as Role), active: person?.active ?? true }, async (data) => {
    if (person) {
      await act({ method: "PATCH", path: `/people/${person.id}`, body: data }, "Changes saved")
      return close()
    }
    const { id } = await act<{ id: string }>({ method: "POST", path: "/people", body: data })
    close()
    if (data.email && invite) await sendInvite({ id, name: data.name })
    else toast.success(`${data.name} added`)
  })
  const { values: v, errors: e, set, text } = form
  const locked = person?.access === "active"
  return (
    <DialogContent title={person ? `Edit ${person.name}` : "Add a person"} onInteractOutside={(ev) => form.dirty && ev.preventDefault()}
      footer={<><Button variant="outline" onClick={close}>Cancel</Button><Button type="submit" form="person-form" busy={form.busy}>{person ? "Save changes" : v.email && invite ? "Add and invite" : "Add person"}</Button></>}>
      <form id="person-form" onSubmit={form.submit} noValidate className="grid gap-4 sm:grid-cols-2">
        <Field label="Name" error={e.name} className="sm:col-span-2"><Input autoFocus {...text("name")} /></Field>
        <Field label="Email" optional={!locked} error={e.email} className="sm:col-span-2" hint={locked ? "They sign in with this, so it can't be changed here." : "Only needed if they'll sign in. Freelancers can borrow without it."}><Input type="email" disabled={locked} {...text("email")} /></Field>
        <Field label="Job title" optional error={e.title}><Input {...text("title")} /></Field>
        <Field label="Team" optional error={e.team}><Input {...text("team")} /></Field>
        <Field label="Role" className="sm:col-span-2" hint={ROLE_META[v.role].description} error={e.role}>
          <Picker value={v.role} onChange={(r) => r && set({ role: r as Role })} options={ROLES.map((r) => ({ value: r, label: ROLE_META[r].label, disabled: !canManageRole(member.role, r) && r !== person?.role }))} />
        </Field>
        {!person && v.email && <CheckRow className="sm:col-span-2" label="Invite them to sign in" checked={invite} onChange={setInvite} />}
        {form.error && <div className="sm:col-span-2"><FormError>{form.error}</FormError></div>}
      </form>
    </DialogContent>
  )
}
export const openPerson = (person?: PersonRow) => openDialog((close) => <PersonDialog person={person} close={close} />)
