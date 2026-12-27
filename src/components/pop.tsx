import { cn } from "cn"
import type { ComponentProps, ReactNode } from "react"
import { DialogContent } from "@/components/dialogs"
import { Dialog, DialogTrigger } from "@/components/ui/dialog"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { useIsMobile } from "@/hooks/use-mobile"

/** Something small to choose from: beside its button on a desktop, a sheet at the bottom of a phone. */
export const Pop = (props: ComponentProps<typeof Popover>) => (useIsMobile() ? <Dialog {...props} /> : <Popover {...props} />)
export const PopTrigger = (props: ComponentProps<typeof PopoverTrigger>) => (useIsMobile() ? <DialogTrigger {...props} /> : <PopoverTrigger {...props} />)

/** `className` is for the desktop. `tall` keeps the sheet one height while a long list is being searched. */
export function PopContent({ title, tall, footer, className, children, align }: { title: ReactNode; tall?: boolean; footer?: ReactNode; className?: string; children: ReactNode; align?: "start" | "end" }) {
  return useIsMobile()
    ? <DialogContent flush title={title} footer={footer} className={cn(tall && "h-[80dvh]")}>{children}</DialogContent>
    : <PopoverContent align={align} className={className}>{children}</PopoverContent>
}
