import { CATEGORY_ICONS } from "@shared/domain"
import { categorySchema, locationSchema } from "@shared/schemas"
import type { Category, Location } from "@shared/types"
import { createFileRoute } from "@tanstack/react-router"
import { Pencil, Plus, Trash2 } from "lucide-react"
import type { ReactNode } from "react"
import { Button } from "@/components/ui/button"
import { confirm, openDialog } from "@/components/ui/dialogs"
import { Field, FormError, Input, NumberInput } from "@/components/ui/field"
import { DialogContent } from "@/components/ui/overlay"
import { Section } from "@/features/settings-section"
import { useForm } from "@/lib/form"
import { CategoryIcon } from "@/lib/meta"
import { act, useAct, useCatalog, useEquipment, useSession } from "@/lib/queries"
import { cn, plural } from "@/lib/utils"

export const Route = createFileRoute("/_app/settings/lists")({ component: Lists })

function CategoryForm({ category, kind, close }: { category?: Category; kind: Category["kind"]; close: () => void }) {
  const form = useForm(categorySchema, { kind, name: category?.name ?? "", icon: (category?.icon ?? "package") as (typeof CATEGORY_ICONS)[number], usefulLifeMonths: category?.usefulLifeMonths ?? null }, async (data) => {
    await act(category ? { method: "PATCH", path: `/org/categories/${category.id}`, body: { name: data.name, icon: data.icon, usefulLifeMonths: data.usefulLifeMonths } } : { method: "POST", path: "/org/categories", body: data }, category ? "Saved" : `${data.name} added`)
    close()
  })
  return (
    <DialogContent size="sm" title={category ? `Edit ${category.name}` : "New category"} footer={<Button type="submit" form="category-form" busy={form.busy}>Save</Button>}>
      <form id="category-form" onSubmit={form.submit} noValidate className="grid gap-4">
        <Field label="Name" error={form.errors.name}><Input autoFocus {...form.text("name")} /></Field>
        {kind === "equipment" && <>
          <div className="grid gap-1.5"><p className="text-[13px] font-medium">Icon</p><div role="radiogroup" aria-label="Icon" className="grid grid-cols-7 gap-1">{CATEGORY_ICONS.map((i) => <button key={i} type="button" role="radio" aria-checked={form.values.icon === i} aria-label={i.replace("-", " ")} onClick={() => form.set({ icon: i })} className={cn("grid aspect-square place-content-center rounded-md text-muted-foreground hover:bg-muted", form.values.icon === i && "bg-brand-soft text-brand-text ring-1 ring-brand")}><CategoryIcon icon={i} className="size-4.5" /></button>)}</div></div>
          <Field label="Useful life" optional error={form.errors.usefulLifeMonths} hint="How long until it's worth nothing on paper. Used for today's value."><NumberInput suffix="months" value={form.values.usefulLifeMonths} onChange={(usefulLifeMonths) => form.set({ usefulLifeMonths })} /></Field>
        </>}
        <FormError>{form.error}</FormError>
      </form>
    </DialogContent>
  )
}

function LocationForm({ location, close }: { location?: Location; close: () => void }) {
  const form = useForm(locationSchema, { name: location?.name ?? "", notes: location?.notes ?? "" }, async (data) => {
    await act(location ? { method: "PATCH", path: `/org/locations/${location.id}`, body: data } : { method: "POST", path: "/org/locations", body: data }, location ? "Saved" : `${data.name} added`)
    close()
  })
  return (
    <DialogContent size="sm" title={location ? `Edit ${location.name}` : "New location"} footer={<Button type="submit" form="location-form" busy={form.busy}>Save</Button>}>
      <form id="location-form" onSubmit={form.submit} noValidate className="grid gap-4"><Field label="Name" error={form.errors.name}><Input autoFocus placeholder="Studio cupboard" {...form.text("name")} /></Field><Field label="Notes" optional><Input placeholder="Second floor, key at reception" {...form.text("notes")} /></Field><FormError>{form.error}</FormError></form>
    </DialogContent>
  )
}

const Row = ({ icon, name, note, onEdit, onDelete }: { icon?: ReactNode; name: string; note?: ReactNode; onEdit?: () => void; onDelete?: () => void }) => (
  <li className="flex min-h-11 items-center gap-3 py-1">{icon}<span className="min-w-0 flex-1 truncate">{name}{note && <span className="ml-2 text-[13px] text-muted-foreground">{note}</span>}</span>
    {onEdit && <Button variant="ghost" size="icon-sm" aria-label={`Edit ${name}`} onClick={onEdit}><Pencil /></Button>}{onDelete && <Button variant="ghost" size="icon-sm" aria-label={`Delete ${name}`} onClick={onDelete}><Trash2 /></Button>}
  </li>
)

function Lists() {
  const { can } = useSession()
  const { equipmentCategories, subscriptionCategories, locations } = useCatalog()
  const { data: equipment = [] } = useEquipment()
  const { run } = useAct()
  const admin = can("workspace.manage")
  const remove = async (name: string, path: string, used: number) => {
    if (await confirm({ title: `Delete ${name}?`, body: used ? `${plural(used, "item")} will be left without one.` : "Nothing is using it.", action: "Delete", danger: true })) await run({ method: "DELETE", path }, `${name} deleted`)
  }
  const categories = (list: Category[], kind: Category["kind"]) => <ul className="-my-2 divide-y">{list.map((c) => {
    const used = equipment.filter((e) => e.categoryId === c.id).length
    return <Row key={c.id} icon={kind === "equipment" && <CategoryIcon icon={c.icon} className="size-4.5 text-muted-foreground" />} name={c.name} note={kind === "equipment" && used > 0 && used} onEdit={admin ? () => openDialog((close) => <CategoryForm category={c} kind={kind} close={close} />) : undefined} onDelete={admin ? () => remove(c.name, `/org/categories/${c.id}`, used) : undefined} />
  })}</ul>
  const add = (kind: Category["kind"]) => <Button variant="outline" size="sm" onClick={() => openDialog((close) => <CategoryForm kind={kind} close={close} />)}><Plus />Add a category</Button>
  return <>
    <Section title="Locations" hint="Rooms, cupboards, offices: wherever equipment lives." footer={<Button variant="outline" size="sm" onClick={() => openDialog((close) => <LocationForm close={close} />)}><Plus />Add a location</Button>}>
      {locations.length ? <ul className="-my-2 divide-y">{locations.map((l) => { const used = equipment.filter((e) => e.locationId === l.id).length; return <Row key={l.id} name={l.name} note={[l.notes, used || null].filter(Boolean).join(", ")} onEdit={() => openDialog((close) => <LocationForm location={l} close={close} />)} onDelete={() => remove(l.name, `/org/locations/${l.id}`, used)} /> })}</ul> : <p className="text-[13px] text-muted-foreground">None yet.</p>}
    </Section>
    <Section title="Equipment categories" footer={add("equipment")}>{categories(equipmentCategories, "equipment")}</Section>
    {can("subscriptions.manage") && <Section title="Subscription categories" footer={add("subscription")}>{categories(subscriptionCategories, "subscription")}</Section>}
  </>
}
