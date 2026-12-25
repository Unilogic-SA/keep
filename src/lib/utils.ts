export { cn } from "cn"

export const plural = (n: number, one: string, many = one === "person" ? "people" : `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`
export const initials = (name: string) => name.trim().split(/\s+/).filter((_, i, a) => i === 0 || i === a.length - 1).map((w) => [...w][0]?.toUpperCase()).join("")
export const isEditable = (el: EventTarget | null) => el instanceof HTMLElement && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))

/** localStorage that shrugs when storage is blocked. */
export const store = {
  get<T>(key: string, fallback: T): T {
    try {
      const raw = localStorage.getItem(`keep.${key}`)
      return raw === null ? fallback : (JSON.parse(raw) as T)
    } catch {
      return fallback
    }
  },
  set(key: string, value: unknown) {
    try {
      localStorage.setItem(`keep.${key}`, JSON.stringify(value))
    } catch {}
  },
}
