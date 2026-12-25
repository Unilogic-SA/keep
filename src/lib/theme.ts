import { useSyncExternalStore } from "react"

/** Light unless someone chooses otherwise, whatever their device is set to. */
export type Theme = "light" | "dark" | "system"
const listeners = new Set<() => void>()
const media = matchMedia("(prefers-color-scheme: dark)")

const read = (): Theme => {
  try {
    return (localStorage.getItem("keep.theme") as Theme | null) ?? "light"
  } catch {
    return "light"
  }
}

function apply() {
  const theme = read()
  const dark = theme === "dark" || (theme === "system" && media.matches)
  document.documentElement.classList.toggle("dark", dark)
  document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')!.content = dark ? "#0a0a0a" : "#fafafa"
}
media.addEventListener("change", apply)

export function setTheme(theme: Theme) {
  try {
    localStorage.setItem("keep.theme", theme)
  } catch {}
  apply()
  listeners.forEach((l) => l())
}

export const useTheme = () => useSyncExternalStore((l) => (listeners.add(l), () => listeners.delete(l)), read)
