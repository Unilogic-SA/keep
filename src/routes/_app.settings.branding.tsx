import { inkOn, inTheDark, SAMPLE_CODE } from "@shared/domain"
import { orgSettingsSchema } from "@shared/schemas"
import { createFileRoute } from "@tanstack/react-router"
import { cn } from "cn"
import { CheckIcon, ImagePlusIcon, PipetteIcon, Trash2Icon } from "lucide-react"
import type { CSSProperties } from "react"
import { AssetTag } from "@/components/brand"
import { Field, Input } from "@/components/form"
import { Section } from "@/components/section"
import { fileUrl } from "@/components/thumb"
import { Button } from "@/components/ui/button"
import { UploadButton } from "@/features/files"
import { Label } from "@/features/label"
import { SettingsForm } from "@/features/settings"
import { OrgLogo } from "@/features/shell"
import { useForm } from "@/lib/form"
import { act, useAct, useSession } from "@/lib/queries"
import { useTheme } from "@/lib/theme"

export const Route = createFileRoute("/_app/settings/branding")({ component: Branding })

const COLOURS = ["#1d4ed8", "#4f46e5", "#7c3aed", "#be185d", "#dc2626", "#c2410c", "#a16207", "#15803d", "#0f766e", "#0e7490"]
const schema = orgSettingsSchema.pick({ accent: true })

function Branding() {
  const { org } = useSession()
  const { run } = useAct()
  const form = useForm(schema, { accent: org.settings.accent }, (settings) => act({ method: "PATCH", path: "/org", body: { settings } }, "Saved. Everyone sees it from now on."))
  const accent = form.values.accent
  const valid = /^#[0-9a-f]{6}$/i.test(accent)
  const pick = (value: string) => form.set({ accent: value })
  const swatch = "grid size-9 cursor-pointer place-content-center rounded-full outline-none ring-offset-2 ring-offset-card focus-visible:ring-3 focus-visible:ring-ring"
  return (
    <>
      <Section title="Logo" description="In the sidebar, on invitations and forms, in emails, and for anyone who scans a label.">
        <div className="flex flex-wrap items-center gap-4">
          <span className="grid h-20 min-w-20 place-content-center overflow-hidden rounded-lg border bg-white p-2.5">{org.logoFileId ? <img src={fileUrl(org.logoFileId)} alt="Your logo" className="h-14 max-w-48 object-contain" /> : <OrgLogo org={org} className="size-12 text-xl" />}</span>
          <div className="flex flex-col gap-2">
            <div className="flex gap-2">
              <UploadButton multiple={false} target={{ entityType: "workspace", entityId: org.id, role: "logo" }}><ImagePlusIcon data-icon="inline-start" />{org.logoFileId ? "Change" : "Upload a logo"}</UploadButton>
              {org.logoFileId && <Button variant="ghost" size="sm" onClick={() => run({ method: "DELETE", path: `/files/${org.logoFileId}` }, "Logo removed")}><Trash2Icon data-icon="inline-start" />Remove</Button>}
            </div>
            <p className="text-muted-foreground">A square one on a see-through background looks best.</p>
          </div>
        </div>
      </Section>
      <SettingsForm form={form} title="Colour" description="Used for buttons and anything that's switched on.">
        <div role="radiogroup" aria-label="Colour" className="flex flex-wrap gap-3">
          <button type="button" role="radio" aria-checked={!accent} aria-label="Standard black" onClick={() => pick("")} className={cn(swatch, "bg-neutral-900 text-white dark:bg-neutral-200 dark:text-black", !accent && "ring-2 ring-foreground")}>{!accent && <CheckIcon className="size-4" />}</button>
          {COLOURS.map((c) => <button key={c} type="button" role="radio" aria-checked={accent === c} aria-label={c} onClick={() => pick(c)} style={{ background: c, color: inkOn(c) }} className={cn(swatch, accent === c && "ring-2 ring-foreground")}>{accent === c && <CheckIcon className="size-4" />}</button>)}
        </div>
        <Field label="Or your exact colour" error={form.errors.accent} className="max-w-56">
          <div className="flex gap-2">
            <label className="relative grid size-8 shrink-0 cursor-pointer place-content-center overflow-hidden rounded-lg border has-focus-visible:ring-3 has-focus-visible:ring-ring/50 pointer-coarse:size-10" style={valid ? { background: accent, color: inkOn(accent) } : undefined}><PipetteIcon className="size-4" /><input type="color" aria-label="Pick a colour" value={valid ? accent : "#171717"} onChange={(e) => pick(e.target.value)} className="absolute inset-0 cursor-pointer opacity-0" /></label>
            <Input placeholder="#1d4ed8" maxLength={7} className="font-mono" value={accent} onChange={(e) => pick(e.target.value.trim() && !e.target.value.startsWith("#") ? `#${e.target.value}` : e.target.value)} />
          </div>
        </Field>
        <Preview accent={valid ? accent.toLowerCase() : ""} />
      </SettingsForm>
    </>
  )
}

/** Shows the unsaved colour at work: in the app, on a label, and to a stranger who scans it. */
function Preview({ accent }: { accent: string }) {
  const { org } = useSession()
  useTheme()
  const colour = accent && document.documentElement.classList.contains("dark") ? inTheDark(accent) : accent
  // Without one, this shows the standard look even while the page still has the saved colour.
  const style = { "--primary": colour || "var(--foreground)", "--primary-foreground": colour ? inkOn(colour) : "var(--background)" } as CSSProperties
  return (
    <div inert aria-hidden style={style} className="grid gap-4 overflow-hidden rounded-lg border bg-muted/50 p-4 text-xs sm:grid-cols-[1fr_11rem]">
      <div className="flex flex-col gap-4">
        <div className="flex h-36 overflow-hidden rounded-lg bg-sidebar shadow-sm ring-1 ring-foreground/10">
          <div className="flex w-28 flex-col gap-2 p-2.5"><span className="flex items-center gap-1.5 font-medium"><OrgLogo org={org} className="size-5 rounded text-[10px]" /><span className="truncate">{org.name}</span></span>{["People", "Assets", "Requests"].map((l, i) => <span key={l} className={cn("rounded px-1.5 py-1 text-muted-foreground", i === 1 && "bg-sidebar-accent font-medium text-foreground")}>{l}</span>)}</div>
          <div className="mt-1.5 flex flex-1 flex-col gap-2.5 rounded-tl-lg bg-background p-3 ring-1 ring-foreground/10"><span className="flex items-center justify-between font-medium">Assets<span className="rounded-md bg-primary px-2 py-1 text-primary-foreground">Add an asset</span></span>{[60, 80, 50].map((w) => <span key={w} className="h-2 rounded-full bg-muted" style={{ width: `${w}%` }} />)}</div>
        </div>
        <div className="w-fit overflow-hidden rounded-sm shadow-sm ring-1 ring-black/10"><Label data={{ key: "p", code: SAMPLE_CODE, name: "MacBook Pro 14", tag: `${org.assetPrefix}-0042` }} size={[63.5, 24]} workspace={org.name} style={{ showName: true, showWorkspace: true, message: "" }} /></div>
      </div>
      <div className="flex flex-col items-center gap-2.5 self-start rounded-2xl bg-background p-3.5 shadow-sm ring-1 ring-foreground/10 max-sm:hidden">
        <OrgLogo org={org} className="size-8 rounded-md" /><span className="text-center text-muted-foreground">Belongs to {org.name}</span>
        <span className="text-sm font-medium">MacBook Pro 14</span><AssetTag>{`${org.assetPrefix}-0042`}</AssetTag>
        <span className="mt-2 w-full rounded-md bg-primary py-1.5 text-center font-medium text-primary-foreground">Report a problem</span><span className="w-full rounded-md border py-1.5 text-center font-medium">I found this</span>
      </div>
    </div>
  )
}
