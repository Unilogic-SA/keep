import type { ReactNode } from "react"
import { Kbd } from "@/components/ui/kbd"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"

export const Tip = ({ label, keys, side, children }: { label: ReactNode; keys?: string; side?: "top" | "right" | "bottom" | "left"; children: ReactNode }) => (
  <Tooltip>
    <TooltipTrigger asChild>{children}</TooltipTrigger>
    <TooltipContent side={side}>{label}{keys && <Kbd>{keys}</Kbd>}</TooltipContent>
  </Tooltip>
)
