import { createFileRoute } from "@tanstack/react-router"
import { cn } from "cn"
import { CheckIcon } from "lucide-react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { setTheme, type Theme, useTheme } from "@/lib/theme"

export const Route = createFileRoute("/_app/settings/appearance")({ component: Appearance })

const THEMES: { value: Theme; label: string; hint: string }[] = [
  { value: "light", label: "Light", hint: "The standard look" }, { value: "dark", label: "Dark", hint: "Easier at night" }, { value: "system", label: "Match my device", hint: "Follows its setting" },
]

/** A tiny drawing of the app. The colours are the real ones for each theme, so they don't follow the current one. */
function Sketch({ dark, className }: { dark: boolean; className?: string }) {
  const c = dark ? { page: "#0a0a0a", panel: "#171717", line: "#2e2e2e", text: "#8a8a8a", strong: "#ededed" } : { page: "#f7f7f7", panel: "#ffffff", line: "#e4e4e4", text: "#b9b9b9", strong: "#262626" }
  return (
    <svg viewBox="0 0 160 100" preserveAspectRatio="xMinYMin slice" aria-hidden className={cn("block size-full", className)}>
      <rect width="160" height="100" fill={c.page} />
      {[12, 26, 34, 42, 50].map((y, i) => <rect key={y} x="8" y={y} width={i ? 22 : 14} height="3" rx="1.5" fill={i ? c.text : c.strong} />)}
      <rect x="40" y="6" width="114" height="100" rx="5" fill={c.panel} stroke={c.line} />
      <rect x="48" y="14" width="26" height="4" rx="2" fill={c.strong} /><rect x="130" y="13" width="17" height="6" rx="2" fill={c.strong} />
      {[28, 44, 60, 76, 92].map((y) => <g key={y}><circle cx="53" cy={y + 4} r="4" fill={c.line} /><rect x="62" y={y + 1} width="38" height="2.500" rx="1.250" fill={c.strong} /><rect x="62" y={y + 5.500} width="24" height="2" rx="1" fill={c.text} /><rect x="128" y={y + 2} width="19" height="4" rx="2" fill={c.line} /></g>)}
    </svg>
  )
}

function Appearance() {
  const theme = useTheme()
  return (
    <Card>
      <CardHeader><CardTitle role="heading" aria-level={2}>Theme</CardTitle><CardDescription>Only changes what you see, on this device.</CardDescription></CardHeader>
      <CardContent>
        <div role="radiogroup" aria-label="Theme" className="grid grid-cols-3 gap-3 sm:gap-4">
          {THEMES.map((t) => (
            <label key={t.value} className="group flex cursor-pointer flex-col gap-2.5">
              <input type="radio" name="theme" value={t.value} checked={theme === t.value} onChange={() => setTheme(t.value)} className="peer sr-only" />
              <span className="relative block aspect-[16/10] overflow-hidden rounded-lg ring-1 ring-foreground/15 transition-shadow group-hover:ring-foreground/30 peer-checked:ring-2 peer-checked:ring-primary peer-focus-visible:ring-3 peer-focus-visible:ring-ring">
                <Sketch dark={t.value === "dark"} />
                {t.value === "system" && <Sketch dark className="absolute inset-0 [clip-path:polygon(100%_0,0_100%,100%_100%)]" />}
                {theme === t.value && <span className="absolute right-2 bottom-2 grid size-5 place-content-center rounded-full bg-primary text-primary-foreground"><CheckIcon className="size-3" /></span>}
              </span>
              <span><span className="block font-medium">{t.label}</span><span className="block text-muted-foreground max-sm:hidden">{t.hint}</span></span>
            </label>
          ))}
        </div>
      </CardContent>
    </Card>
  )
}
