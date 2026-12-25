import { locationSchema } from "@shared/schemas"
import type { Location } from "@shared/types"
import { createFileRoute } from "@tanstack/react-router"
import { MapPinIcon, PencilIcon, PlusIcon, Trash2Icon } from "lucide-react"
import { BusyButton } from "@/components/busy-button"
import { RowMenu } from "@/components/data-table"
import { confirm, DialogContent, openDialog } from "@/components/dialogs"
import { EmptyState } from "@/components/empty-state"
import { Field, FieldGroup, FormError, Input } from "@/components/form"
import { Row, Rows, RowText, Section } from "@/components/section"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { useForm } from "@/lib/form"
import { act, useAct, useCatalog, useEquipment } from "@/lib/queries"
import { plural } from "@/lib/utils"

export const Route = createFileRoute("/_app/settings/locations")({ component: Locations })

function LocationForm({ location, close }: { location?: Location; close: () => void }) {
  const form = useForm(locationSchema, { name: location?.name ?? "", notes: location?.notes ?? "" }, async (data) => {
    await act(location ? { method: "PATCH", path: `/org/locations/${location.id}`, body: data } : { method: "POST", path: "/org/locations", body: data }, location ? "Saved" : `${data.name} added`)
    close()
  })
  return (
    <DialogContent size="sm" title={location ? `Edit ${location.name}` : "New location"} footer={<BusyButton type="submit" form="location-form" busy={form.busy}>Save</BusyButton>}>
      <form id="location-form" onSubmit={form.submit} noValidate>
        <FieldGroup><Field label="Name" error={form.errors.name}><Input autoFocus placeholder="Studio cupboard" {...form.text("name")} /></Field><Field label="Notes" optional><Input placeholder="Second floor, key at reception" {...form.text("notes")} /></Field><FormError>{form.error}</FormError></FieldGroup>
      </form>
    </DialogContent>
  )
}

function Locations() {
  const { locations } = useCatalog()
  const { data: equipment = [] } = useEquipment()
  const { run } = useAct()
  const edit = (location?: Location) => openDialog((close) => <LocationForm location={location} close={close} />)
  const remove = async (l: Location, used: number) => {
    if (await confirm({ title: `Delete ${l.name}?`, body: used ? `${plural(used, "asset")} will be left without a location.` : "Nothing is kept there.", action: "Delete", danger: true })) await run({ method: "DELETE", path: `/org/locations/${l.id}` }, `${l.name} deleted`)
  }
  return (
    <Section flush title="Locations" description="Offices, rooms and cupboards: where assets live when nobody has them." action={<Button variant="outline" size="sm" onClick={() => edit()}><PlusIcon data-icon="inline-start" />Add</Button>}>
      {locations.length ? <Rows>{locations.map((l) => {
        const used = equipment.filter((e) => e.locationId === l.id).length
        return <li key={l.id}><Row className="min-h-12 py-1.5"><RowText title={l.name}>{l.notes}</RowText>{used > 0 && <Badge variant="secondary" aria-label={plural(used, "asset")}>{used}</Badge>}<RowMenu label={`More for ${l.name}`} actions={[{ label: "Edit", icon: <PencilIcon />, onSelect: () => edit(l) }, { label: "Delete", icon: <Trash2Icon />, danger: true, onSelect: () => void remove(l, used) }]} /></Row></li>
      })}</Rows> : <EmptyState icon={<MapPinIcon />} title="No locations yet">Add the places you keep things, and you'll know where to look.</EmptyState>}
    </Section>
  )
}
