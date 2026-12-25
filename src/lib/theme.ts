import { useSyncExternalStore } from "react"

export type Theme = "light" | "dark" | "system"
const listeners = new Set<() => void>()
const media = matchMedia("(prefers-color-scheme: dark)")

const read = (): Theme => {
  try {
    return (localStorage.getItem("keep.theme") as Theme | null) ?? "system"
  } catch {
    return "system"
  }
}

function apply() {
  const theme = read()
  const dark = theme === "dark" || (theme === "system" && media.matches)
  document.documentElement.classList.toggle("dark", dark)
  document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')!.content = dark ? "#101113" : "#f7f8fa"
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
