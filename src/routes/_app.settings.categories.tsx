import { CATEGORY_ICONS } from "@shared/domain"
import { categorySchema } from "@shared/schemas"
import type { Category } from "@shared/types"
import { createFileRoute } from "@tanstack/react-router"
import { cn } from "cn"
import { PencilIcon, PlusIcon, Trash2Icon } from "lucide-react"
import { BusyButton } from "@/components/busy-button"
import { RowMenu } from "@/components/data-table"
import { confirm, DialogContent, openDialog } from "@/components/dialogs"
import { Field, FieldGroup, FormError, Input, NumberInput } from "@/components/form"
import { Row, Rows, RowText, Section } from "@/components/section"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { useForm } from "@/lib/form"
import { CategoryIcon } from "@/lib/meta"
import { act, useAct, useCatalog, useEquipment, useSession } from "@/lib/queries"
import { plural } from "@/lib/utils"

export const Route = createFileRoute("/_app/settings/categories")({ component: Categories })

function CategoryForm({ category, kind, close }: { category?: Category; kind: Category["kind"]; close: () => void }) {
  const form = useForm(categorySchema, { kind, name: category?.name ?? "", icon: (category?.icon ?? "package") as (typeof CATEGORY_ICONS)[number], usefulLifeMonths: category?.usefulLifeMonths ?? null }, async (data) => {
    await act(category ? { method: "PATCH", path: `/org/categories/${category.id}`, body: { name: data.name, icon: data.icon, usefulLifeMonths: data.usefulLifeMonths } } : { method: "POST", path: "/org/categories", body: data }, category ? "Saved" : `${data.name} added`)
    close()
  })
  return (
    <DialogContent size="sm" title={category ? `Edit ${category.name}` : "New category"} footer={<BusyButton type="submit" form="category-form" busy={form.busy}>Save</BusyButton>}>
      <form id="category-form" onSubmit={form.submit} noValidate>
        <FieldGroup>
          <Field label="Name" error={form.errors.name}><Input autoFocus {...form.text("name")} /></Field>
          {kind === "equipment" && <>
            <div className="flex flex-col gap-2"><p className="font-medium">Icon</p><div role="radiogroup" aria-label="Icon" className="grid grid-cols-7 gap-1">{CATEGORY_ICONS.map((i) => <button key={i} type="button" role="radio" aria-checked={form.values.icon === i} aria-label={i.replace("-", " ")} onClick={() => form.set({ icon: i })} className={cn("grid aspect-square place-content-center rounded-md text-muted-foreground outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50", form.values.icon === i && "bg-primary text-primary-foreground hover:bg-primary")}><CategoryIcon icon={i} className="size-4.5" /></button>)}</div></div>
            <Field label="Useful life" optional error={form.errors.usefulLifeMonths} hint="How long until it's worth nothing on paper. Used to work out today's value."><NumberInput suffix="months" value={form.values.usefulLifeMonths} onChange={(usefulLifeMonths) => form.set({ usefulLifeMonths })} /></Field>
          </>}
          <FormError>{form.error}</FormError>
        </FieldGroup>
      </form>
    </DialogContent>
  )
}

function List({ title, description, list, kind }: { title: string; description: string; list: Category[]; kind: Category["kind"] }) {
  const { can } = useSession()
  const { data: equipment = [] } = useEquipment()
  const { run } = useAct()
  const edit = (category?: Category) => openDialog((close) => <CategoryForm category={category} kind={kind} close={close} />)
  const remove = async (c: Category, used: number) => {
    if (await confirm({ title: `Delete ${c.name}?`, body: used ? `${plural(used, "asset")} will be left without a category.` : "Nothing is lost except the name.", action: "Delete", danger: true })) await run({ method: "DELETE", path: `/org/categories/${c.id}` }, `${c.name} deleted`)
  }
  return (
    <Section flush title={title} description={description} action={<Button variant="outline" size="sm" onClick={() => edit()}><PlusIcon data-icon="inline-start" />Add</Button>}>
      <Rows>{list.map((c) => {
        const used = equipment.filter((e) => e.categoryId === c.id).length
        return (
          <li key={c.id}><Row className="min-h-12 py-1.5">{kind === "equipment" && <CategoryIcon icon={c.icon} className="size-4 text-muted-foreground" />}<RowText title={c.name} />
            {c.usefulLifeMonths !== null && <span className="text-muted-foreground max-sm:hidden">Lasts {c.usefulLifeMonths % 12 ? plural(c.usefulLifeMonths, "month") : plural(c.usefulLifeMonths / 12, "year")}</span>}
            {used > 0 && <Badge variant="secondary" aria-label={plural(used, "asset")}>{used}</Badge>}
            {can("workspace.manage") && <RowMenu label={`More for ${c.name}`} actions={[{ label: "Edit", icon: <PencilIcon />, onSelect: () => edit(c) }, { label: "Delete", icon: <Trash2Icon />, danger: true, onSelect: () => void remove(c, used) }]} />}</Row></li>
        )
      })}</Rows>
    </Section>
  )
}

function Categories() {
  const { can } = useSession()
  const { equipmentCategories, subscriptionCategories } = useCatalog()
  return (
    <>
      <List title="Assets" description="What kind of thing it is, and how long that kind lasts." list={equipmentCategories} kind="equipment" />
      {can("subscriptions.manage") && <List title="Subscriptions" description="For sorting the software you pay for." list={subscriptionCategories} kind="subscription" />}
    </>
  )
}
