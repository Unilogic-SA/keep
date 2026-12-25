import { type ReactNode, useDeferredValue, useMemo } from "react"
import { QrCode, Wordmark } from "@/components/brand"
import { useTitle } from "@/components/page"
import { cn } from "@/lib/utils"

const GEAR = [
  "Sony FX3", "MacBook Pro 16", "Aputure 300d", "RØDE Wireless Pro", "DJI RS 4 gimbal", "Sachtler tripod", "Studio Display", "Canon 70-200mm", "Zoom H6 recorder",
  "Projector", "Wacom Intuos", "SmallHD monitor", "V-mount battery", "Meeting room TV", "iPad Pro", "Godox softbox", "Drone, Mavic 3", "Office router", "SanDisk 2TB SSD",
  "Teradek Bolt", "Green screen", "Label printer", "Sennheiser MKH", "Hasselblad X2D",
]

function Sticker({ item, index, workspace, lifted }: { item: string; index: number; workspace: string; lifted?: boolean }) {
  return (
    <div className={cn("flex h-26 items-center gap-3 rounded-[10px] bg-white p-3 text-[#15171c]", lifted && "z-10 -translate-y-2 translate-x-2 rotate-3 shadow-[0_18px_40px_-10px_rgb(0_0_0/0.55)]")}>
      <QrCode text={`${location.origin}/s/KEEP${index}`} className="size-20 shrink-0" />
      <div className="min-w-0 leading-tight">
        <p className="text-[13px] font-semibold">{item}</p>
        <p className="mt-1 font-mono text-[11px] text-[#5b616e]">KEEP-{String(index * 7 + 12).padStart(4, "0")}</p>
        <p className="mt-2 truncate text-[11px] font-medium text-[#2352e0]">{workspace}</p>
      </div>
    </div>
  )
}

/** A sheet of the labels you're about to print. On sign-up it takes your agency's name as you type it. */
function LabelSheet({ workspace }: { workspace: string }) {
  const name = useDeferredValue(workspace.trim() || "Your agency")
  const stickers = useMemo(() => GEAR.map((item, i) => <Sticker key={item} item={item} index={i} workspace={name} lifted={i === 10} />), [name])
  return (
    <div aria-hidden className="relative hidden overflow-hidden rounded-2xl bg-[#2352e0] lg:block">
      <div className="absolute left-1/2 top-1/2 grid w-[56rem] -translate-x-1/2 -translate-y-1/2 -rotate-9 grid-cols-3 gap-2.5">{stickers}</div>
      <div className="absolute inset-x-0 bottom-0 bg-linear-to-t from-[#1a3fb4] via-[#1a3fb4]/85 to-transparent px-10 pb-9 pt-28">
        <p className="max-w-md text-xl font-medium leading-snug tracking-tight text-white">Stick one on everything you own. Anyone can scan it to see what it is, borrow it or report a fault.</p>
      </div>
    </div>
  )
}

export function AuthLayout({ title, intro, children, footer, workspace = "" }: { title: string; intro?: ReactNode; children: ReactNode; footer?: ReactNode; workspace?: string }) {
  useTitle(title)
  return (
    <div className="grid min-h-dvh bg-background lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:p-3">
      <main className="flex min-w-0 flex-col px-6 py-7 sm:px-10">
        <Wordmark />
        <div className="mx-auto flex w-full max-w-[22.5rem] flex-1 flex-col justify-center py-10">
          <h1 className="text-[26px] font-semibold leading-tight tracking-tight">{title}</h1>
          {intro && <p className="mt-2 text-[15px] text-muted-foreground">{intro}</p>}
          <div className="mt-7">{children}</div>
          {footer && <p className="mt-6 text-sm text-muted-foreground">{footer}</p>}
        </div>
      </main>
      <LabelSheet workspace={workspace} />
    </div>
  )
}
export const textLink = "font-medium text-foreground underline decoration-input underline-offset-4 hover:decoration-foreground"
