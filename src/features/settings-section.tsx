import type { ReactNode } from "react"
import { Panel } from "@/components/ui/display"
import { cn } from "@/lib/utils"

export const Section = ({ title, hint, children, footer, danger }: { title: string; hint?: ReactNode; children?: ReactNode; footer?: ReactNode; danger?: boolean }) => (
  <Panel className={cn("mb-6", danger && "border-danger/35")}>
    <div className="px-5 pt-4"><h2 className="font-semibold">{title}</h2>{hint && <p className="mt-0.5 text-[13px] text-muted-foreground">{hint}</p>}</div>
    <div className="px-5 pb-5 pt-4">{children}</div>
    {footer && <div className="flex flex-wrap items-center justify-end gap-2 rounded-b-xl border-t bg-canvas/60 px-5 py-3">{footer}</div>}
  </Panel>
)
