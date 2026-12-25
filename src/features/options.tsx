import type { Catalog } from "@shared/types"
import type { Option } from "@/components/picker"
import { toast } from "sonner"
import { PersonAvatar } from "@/components/person"
import { messageOf } from "@/lib/api"
import { CategoryIcon } from "@/lib/meta"
import { act } from "@/lib/queries"

export const categoryOptions = (list: Catalog["categories"]): Option[] => list.map((c) => ({ value: c.id, label: c.name, icon: c.kind === "equipment" ? <CategoryIcon icon={c.icon} /> : undefined }))
export const locationOptions = (list: Catalog["locations"]): Option[] => list.map((l) => ({ value: l.id, label: l.name }))
export const memberOptions = (list: Catalog["members"]): Option[] => list.map((m) => ({ value: m.id, label: m.name, hint: m.team ?? undefined, icon: <PersonAvatar name={m.name} size="sm" /> }))
export const enumOptions = <K extends string>(labels: Record<K, string | { label: string }>): Option[] =>
  Object.entries<string | { label: string }>(labels).map(([value, l]) => ({ value, label: typeof l === "string" ? l : l.label }))

/** Adds a category, location or person from inside a form, without leaving it. */
const create = (path: string, extra: object = {}) => async (name: string): Promise<string | null> => {
  try {
    return (await act<{ id: string }>({ method: "POST", path, body: { name, ...extra } })).id
  } catch (error) {
    toast.error(messageOf(error))
    return null
  }
}
export const createCategory = (kind: "equipment" | "subscription") => create("/org/categories", { kind })
export const createLocation = create("/org/locations")
export const createPerson = create("/people")
