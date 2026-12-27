import { SAMPLE_CODE } from "@shared/domain"
import { cn } from "cn"
import { type ReactNode, useDeferredValue, useEffect } from "react"
import { AssetTag, QrCode, Wordmark } from "@/components/brand"
import { useTitle } from "@/components/page"
import { PersonAvatar } from "@/components/person"
import { applyBrand } from "@/lib/brand"
import { CategoryIcon } from "@/lib/meta"
import { scanUrl } from "@/lib/qr"

const PEOPLE: { name: string; title: string; has: [icon: string, name: string][] }[] = [
  { name: "Amahle Dube", title: "Art director", has: [["laptop", "MacBook Pro 14"], ["monitor", "Studio Display"], ["tablet", "iPad Pro"]] },
  { name: "Jonas Weber", title: "Camera operator", has: [["camera", "Sony FX3"], ["aperture", "24-70mm lens"]] },
  { name: "Priya Naidoo", title: "Account manager", has: [["laptop", "MacBook Air 13"], ["smartphone", "iPhone 17"]] },
  { name: "Theo Laurent", title: "Editor", has: [["laptop", "Mac Studio"], ["monitor", "BenQ SW272U"], ["headphones", "HD 490 Pro"]] },
  { name: "Lindiwe Khumalo", title: "Studio manager", has: [["laptop", "ThinkPad X1"], ["smartphone", "Pixel 10"], ["car", "Studio van"]] },
  { name: "Marco Silva", title: "Sound engineer", has: [["mic", "Wireless Pro kit"], ["headphones", "MDR-7506"]] },
]

const PersonCard = ({ person: { name, title, has }, from }: { person: (typeof PEOPLE)[number]; from: number }) => (
  <div className="rounded-xl bg-card p-4 text-sm shadow-xs ring-1 ring-foreground/10">
    <div className="flex items-center gap-3"><PersonAvatar name={name} /><div className="min-w-0 leading-tight"><p className="truncate font-medium">{name}</p><p className="truncate text-muted-foreground">{title}</p></div></div>
    <ul className="mt-3 flex flex-col gap-2 border-t pt-3">{has.map(([icon, asset], i) => <li key={asset} className="flex items-center gap-2.5"><CategoryIcon icon={icon} className="size-4 shrink-0 text-muted-foreground" /><span className="min-w-0 flex-1 truncate">{asset}</span><AssetTag>{String(from + i * 7).padStart(4, "0")}</AssetTag></li>)}</ul>
  </div>
)

/** What it's all for: everyone, and what's with them. On sign-up the label takes the company's name as it's typed. */
function Cover({ workspace }: { workspace: string }) {
  const name = useDeferredValue(workspace.trim() || "Your company")
  const label = (
    <div className="mb-3 flex rotate-3 items-center gap-3.5 rounded-lg bg-white p-3 text-neutral-900 shadow-xl ring-1 ring-black/10">
      <QrCode text={scanUrl(SAMPLE_CODE)} className="size-20 shrink-0" />
      <div className="min-w-0 leading-tight"><p className="truncate text-xs text-neutral-600">{name}</p><p className="mt-1 text-[15px] font-semibold">MacBook Pro 14</p><p className="mt-1.5 font-mono text-xs">KEEP-0012</p></div>
    </div>
  )
  return (
    <div aria-hidden className="relative hidden overflow-hidden border-l bg-muted/60 select-none lg:block">
      <div className="absolute inset-0 grid place-content-center [mask-image:linear-gradient(transparent,black_12%,black_88%,transparent)]">
        <div className="grid w-[37rem] grid-cols-2 items-start gap-4">
          {[0, 1].map((column) => <div key={column} className={cn("flex flex-col gap-4", column && "pt-1")}>{column === 1 && label}{PEOPLE.filter((_, i) => i % 2 === column).map((p, i) => <PersonCard key={p.name} person={p} from={12 + (i * 2 + column) * 23} />)}</div>)}
        </div>
      </div>
    </div>
  )
}

/** shadcn's login-02 shape. An invitation wears the company's own logo and colour instead of Keep's. */
export function AuthLayout({ title, intro, children, footer, workspace = "", brand }: {
  title: string; intro?: ReactNode; children?: ReactNode; footer?: ReactNode; workspace?: string; brand?: { name: string; accent: string; logo: string | null }
}) {
  useTitle(title)
  const { name, accent, logo } = brand ?? {}
  useEffect(() => { applyBrand(name ? { name, accent: accent ?? "", logo } : null) }, [name, accent, logo])
  return (
    <div className="grid min-h-dvh bg-background lg:grid-cols-2">
      <main className="flex min-w-0 flex-col p-6 pl-[max(1.5rem,env(safe-area-inset-left))] md:p-10 md:pl-[max(2.5rem,env(safe-area-inset-left))]">
        {brand ? <span className="inline-flex items-center gap-2.5 text-base font-semibold tracking-tight">{logo && <img src={logo} alt="" className="h-8 max-w-28 rounded-md object-contain" />}{name}</span> : <Wordmark />}
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-7 py-10">
          <div className="flex flex-col gap-2"><h1 className="text-2xl font-semibold tracking-tight text-balance">{title}</h1>{intro && <p className="text-sm text-balance text-muted-foreground">{intro}</p>}</div>
          {children}
          {footer && <p className="text-sm text-muted-foreground">{footer}</p>}
        </div>
      </main>
      <Cover workspace={workspace} />
    </div>
  )
}
export const textLink = "py-2.5 font-medium text-foreground underline decoration-input underline-offset-4 hover:decoration-foreground"
