import { orgUpdateSchema } from "@shared/schemas"
import { useQuery } from "@tanstack/react-query"
import { createFileRoute, redirect } from "@tanstack/react-router"
import { ImagePlus, Trash2, X } from "lucide-react"
import { toast } from "sonner"
import { fileUrl } from "@/components/item-thumb"
import { Mark } from "@/components/brand"
import { Button } from "@/components/ui/button"
import { SwitchRow } from "@/components/ui/controls"
import { ConfirmByTyping, openDialog } from "@/components/ui/dialogs"
import { Field, FormError, Input, NumberInput, Textarea } from "@/components/ui/field"
import { Picker } from "@/components/ui/picker"
import { UploadButton } from "@/features/files"
import { enter } from "@/features/session"
import { Section } from "@/features/settings-section"
import { api, messageOf } from "@/lib/api"
import { useForm } from "@/lib/form"
import { currencyOptions } from "@/lib/locale"
import { act, meQuery, subscriptionsQuery, useAct, useSession } from "@/lib/queries"
import { can } from "@shared/domain"

export const Route = createFileRoute("/_app/settings/workspace")({
  beforeLoad: async ({ context }) => { const me = await context.queryClient.ensureQueryData(meQuery); if (!me?.member || !can(me.member.role, "workspace.manage")) throw redirect({ to: "/settings/profile" }) },
  component: Workspace,
})

const zones = Intl.supportedValuesOf("timeZone").concat("UTC").map((z) => ({ value: z, label: z.replaceAll("_", " ") }))

function Workspace() {
  const { org, can } = useSession()
  const { run } = useAct()
  const form = useForm(orgUpdateSchema, { name: org.name, currency: org.currency as "ZAR", timezone: org.timezone, assetPrefix: org.assetPrefix, settings: org.settings }, (data) => act({ method: "PATCH", path: "/org", body: data }, "Saved"))
  const { values: v, errors: e, set, text } = form
  const setting = (patch: Partial<typeof v.settings>) => set({ settings: { ...v.settings, ...patch } })
  const save = <Button type="submit" form="org-form" busy={form.busy} disabled={!form.dirty && !form.busy}>Save</Button>
  return <>
    <Section title="Logo" hint="Shown to people who scan a label.">
      <div className="flex items-center gap-4"><span className="grid h-16 min-w-16 place-content-center overflow-hidden rounded-lg border bg-white p-2">{org.logoFileId ? <img src={fileUrl(org.logoFileId)} alt="Your logo" className="h-12 max-w-40 object-contain" /> : <Mark className="size-8 text-neutral-300" />}</span>
        <UploadButton multiple={false} target={{ entityType: "workspace", entityId: org.id, role: "logo" }}><ImagePlus />{org.logoFileId ? "Change" : "Upload"}</UploadButton>
        {org.logoFileId && <Button variant="ghost" size="sm" onClick={() => run({ method: "DELETE", path: `/files/${org.logoFileId}` }, "Logo removed")}><X />Remove</Button>}
      </div>
    </Section>
    <form id="org-form" onSubmit={form.submit} noValidate>
      <Section title="Workspace" footer={save}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Name" error={e.name}><Input {...text("name")} /></Field>
          <Field label="Asset tags start with" error={e.assetPrefix} hint={`New items are numbered ${v.assetPrefix || "KEEP"}-0001 and up. Existing tags don't change.`}><Input className="font-mono uppercase" maxLength={6} {...text("assetPrefix")} /></Field>
          <Field label="Currency" hint="Changing this doesn't convert prices already entered."><Picker value={v.currency} onChange={(c) => c && set({ currency: c as "ZAR" })} options={currencyOptions} /></Field>
          <Field label="Time zone" error={e.timezone} hint="Decides when something counts as overdue"><Picker value={v.timezone} onChange={(z) => z && set({ timezone: z })} options={zones} /></Field>
        </div>
      </Section>
      <Section title="Labels and lending" footer={save}>
        <div className="-mt-3 divide-y">
          <SwitchRow label="Take requests from anyone who scans a label" hint="No account needed. Freelancers and clients can report a problem on the spot." checked={v.settings.publicRequests} onChange={(publicRequests) => setting({ publicRequests })} />
          <SwitchRow label="Let members check things out themselves" hint="When off, only managers can hand equipment over." checked={v.settings.selfCheckout} onChange={(selfCheckout) => setting({ selfCheckout })} />
        </div>
        <Field className="mt-3" label="If someone finds it" optional error={e["settings.foundMessage"]} hint="Shown to anyone outside your team who scans a label"><Textarea rows={2} maxLength={200} placeholder="Found this? Call reception on 021 555 0100 and we'll come and get it." value={v.settings.foundMessage} onChange={(ev) => setting({ foundMessage: ev.target.value })} /></Field>
      </Section>
      <Section title="Subscriptions" footer={save}>
        <Field label="Remind admins before something renews" error={e["settings.renewalNoticeDays"]}><NumberInput suffix="days" className="max-w-40" value={v.settings.renewalNoticeDays} onChange={(n) => setting({ renewalNoticeDays: n ?? 14 })} /></Field>
        <Rates base={v.currency} value={v.settings.fxOverrides} onChange={(fxOverrides) => setting({ fxOverrides })} />
      </Section>
      <FormError>{form.error}</FormError>
    </form>
    {can("workspace.delete") && <Section danger title="Delete workspace" hint="Every item, request, photo and person in it goes, for everyone.">
      <Button variant="danger" onClick={() => openDialog((close) => <ConfirmByTyping word={org.name} title={`Delete ${org.name}?`} action="Delete workspace" body="This can't be undone, and we can't get it back for you. Export your equipment and subscriptions first if you might need them."
        onConfirm={() => api("DELETE", "/org", { name: org.name }).then(() => enter("/"), (error) => { close(); toast.error(messageOf(error)) })} />)}><Trash2 />Delete workspace</Button>
    </Section>}
  </>
}

/** Your own rate wins over the daily one, for people whose bank charges something else. */
function Rates({ base, value, onChange }: { base: string; value: Record<string, number>; onChange: (v: Record<string, number>) => void }) {
  const { data } = useQuery(subscriptionsQuery)
  const used = [...new Set([...(data?.subscriptions.map((s) => s.currency) ?? []), ...Object.keys(value)])].filter((c) => c !== base).sort()
  if (!used.length) return null
  const daily = (c: string) => { const r = data?.fx.rates; return r?.[base] && r[c] ? r[base] / r[c] : null }
  return (
    <div className="mt-5"><p className="text-[13px] font-medium">Exchange rates to {base}</p><p className="mb-3 text-[13px] text-muted-foreground">Leave empty to use the daily rate.</p>
      <div className="grid gap-2 sm:grid-cols-2">{used.map((c) => <label key={c} className="flex items-center gap-2 text-[13px]"><span className="w-16 shrink-0 tabular-nums">1 {c} =</span><Input type="number" step="any" min="0" inputMode="decimal" placeholder={daily(c)?.toFixed(4) ?? "No rate yet"} value={value[c] ?? ""} onChange={(e) => { const { [c]: _, ...rest } = value; const n = Number(e.target.value); onChange(n > 0 ? { ...rest, [c]: n } : rest) }} /></label>)}</div>
    </div>
  )
}
