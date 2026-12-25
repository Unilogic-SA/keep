import { X } from "lucide-react"
import { Dialog as RadixDialog, DropdownMenu as RadixMenu, Popover as RadixPopover, Tooltip as RadixTooltip } from "radix-ui"
import type { ComponentProps, ReactNode } from "react"
import { cn } from "@/lib/utils"
import { Button } from "./button"

const fade = "data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0"
const pop = `z-50 origin-(--radix-popper-transform-origin) rounded-lg bg-raised text-foreground shadow-pop duration-100 ${fade} data-[state=open]:zoom-in-97 data-[state=closed]:zoom-out-97`

export const Dialog = RadixDialog.Root
export const DialogClose = RadixDialog.Close

/** A centred dialog on a desktop; a sheet that rises from the bottom on a phone, where thumbs are. */
export function DialogContent({ title, description, children, className, footer, size = "md", side, ...props }: Omit<ComponentProps<typeof RadixDialog.Content>, "title"> & {
  title: ReactNode; description?: ReactNode; footer?: ReactNode; size?: "sm" | "md" | "lg" | "xl"; side?: boolean
}) {
  return (
    <RadixDialog.Portal>
      <RadixDialog.Overlay className={cn("fixed inset-0 z-50 bg-black/40 duration-200 dark:bg-black/60", fade)} />
      <RadixDialog.Content aria-describedby={undefined} {...props}
        className={cn(
          "fixed z-50 flex flex-col bg-raised shadow-pop outline-none duration-200",
          "max-sm:inset-x-0 max-sm:bottom-0 max-sm:max-h-[92dvh] max-sm:rounded-t-2xl max-sm:data-[state=open]:animate-in max-sm:data-[state=open]:slide-in-from-bottom max-sm:data-[state=closed]:animate-out max-sm:data-[state=closed]:slide-out-to-bottom",
          side
            ? "sm:inset-y-2 sm:right-2 sm:w-[30rem] sm:rounded-xl sm:data-[state=open]:animate-in sm:data-[state=open]:slide-in-from-right-8 sm:data-[state=closed]:animate-out sm:data-[state=closed]:slide-out-to-right-8 sm:data-[state=open]:fade-in-0 sm:data-[state=closed]:fade-out-0"
            : cn("sm:left-1/2 sm:top-1/2 sm:max-h-[min(88dvh,56rem)] sm:w-[calc(100%-2rem)] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-xl", fade, "sm:data-[state=open]:zoom-in-97 sm:data-[state=closed]:zoom-out-97",
              { sm: "sm:max-w-sm", md: "sm:max-w-lg", lg: "sm:max-w-2xl", xl: "sm:max-w-4xl" }[size]),
          className,
        )}>
        <header className="flex items-start gap-4 px-5 pt-5 pb-1">
          <div className="min-w-0 flex-1">
            <RadixDialog.Title className="text-base font-semibold leading-6">{title}</RadixDialog.Title>
            {description && <RadixDialog.Description className="mt-0.5 text-[13px] text-muted-foreground">{description}</RadixDialog.Description>}
          </div>
          <RadixDialog.Close asChild><Button variant="ghost" size="icon-sm" className="-mr-2 -mt-1 text-muted-foreground" aria-label="Close"><X /></Button></RadixDialog.Close>
        </header>
        <div className={cn("min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4 scrollbar-thin", !footer && "pb-safe sm:pb-5")}>{children}</div>
        {footer && <footer className="flex flex-wrap items-center justify-end gap-2 border-t px-5 py-3.5 pb-safe sm:pb-3.5">{footer}</footer>}
      </RadixDialog.Content>
    </RadixDialog.Portal>
  )
}

export const Popover = RadixPopover.Root
export const PopoverTrigger = RadixPopover.Trigger
export const PopoverContent = ({ className, sideOffset = 6, align = "start", ...props }: ComponentProps<typeof RadixPopover.Content>) => (
  <RadixPopover.Portal>
    <RadixPopover.Content sideOffset={sideOffset} align={align} collisionPadding={8} className={cn(pop, "outline-none", className)} {...props} />
  </RadixPopover.Portal>
)

export const Menu = RadixMenu.Root
export const MenuTrigger = RadixMenu.Trigger
export const MenuContent = ({ className, sideOffset = 6, align = "end", ...props }: ComponentProps<typeof RadixMenu.Content>) => (
  <RadixMenu.Portal>
    <RadixMenu.Content sideOffset={sideOffset} align={align} collisionPadding={8} className={cn(pop, "max-h-(--radix-dropdown-menu-content-available-height) min-w-48 overflow-y-auto p-1", className)} {...props} />
  </RadixMenu.Portal>
)
const menuItem = "relative flex min-h-8 select-none items-center gap-2.5 rounded-[6px] px-2.5 py-1.5 text-[13px] outline-none data-[highlighted]:bg-foreground/6 data-[disabled]:pointer-events-none data-[disabled]:opacity-45 pointer-coarse:min-h-10 [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-muted-foreground"
export const MenuItem = ({ className, danger, ...props }: ComponentProps<typeof RadixMenu.Item> & { danger?: boolean }) =>
  <RadixMenu.Item className={cn(menuItem, danger && "text-danger-text data-[highlighted]:bg-danger-soft [&_svg]:text-current", className)} {...props} />
export const MenuLabel = ({ className, ...props }: ComponentProps<typeof RadixMenu.Label>) => <RadixMenu.Label className={cn("px-2.5 py-1.5 text-xs text-muted-foreground", className)} {...props} />
export const MenuSeparator = () => <RadixMenu.Separator className="-mx-1 my-1 h-px bg-border" />

export const TooltipProvider = RadixTooltip.Provider
export function Tooltip({ label, children, side = "top", shortcut }: { label: ReactNode; children: ReactNode; side?: "top" | "right" | "bottom" | "left"; shortcut?: string }) {
  return (
    <RadixTooltip.Root>
      <RadixTooltip.Trigger asChild>{children}</RadixTooltip.Trigger>
      <RadixTooltip.Portal>
        <RadixTooltip.Content side={side} sideOffset={6} collisionPadding={8} className={cn("z-60 max-w-64 rounded-md bg-primary px-2 py-1 text-xs text-primary-foreground", fade)}>
          {label}{shortcut && <kbd className="ml-2 font-sans opacity-60">{shortcut}</kbd>}
        </RadixTooltip.Content>
      </RadixTooltip.Portal>
    </RadixTooltip.Root>
  )
}
