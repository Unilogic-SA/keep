import { cva, type VariantProps } from "class-variance-authority"
import { LoaderCircle } from "lucide-react"
import { Slot } from "radix-ui"
import type { ComponentProps } from "react"
import { cn } from "@/lib/utils"

export const buttonVariants = cva(
  "inline-flex shrink-0 select-none items-center justify-center gap-1.5 whitespace-nowrap rounded-md font-medium transition-[background-color,border-color,color,box-shadow,transform] duration-100 active:translate-y-px disabled:pointer-events-none disabled:opacity-50 [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        primary: "bg-primary text-primary-foreground shadow-xs hover:bg-primary/88",
        brand: "bg-brand text-brand-foreground shadow-xs hover:bg-brand/90",
        outline: "border border-input bg-background shadow-xs hover:bg-muted dark:bg-raised dark:hover:bg-muted",
        ghost: "hover:bg-foreground/6",
        danger: "bg-danger text-white shadow-xs hover:bg-danger/90",
        "danger-ghost": "text-danger-text hover:bg-danger-soft",
        link: "text-brand-text underline-offset-4 hover:underline",
      },
      size: {
        sm: "h-8 px-2.5 text-[13px]",
        md: "h-9 px-3.5 text-sm",
        lg: "h-11 px-5 text-[15px]",
        icon: "size-9",
        "icon-sm": "size-8",
        inline: "h-auto p-0",
      },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
)

export type ButtonProps = ComponentProps<"button"> & VariantProps<typeof buttonVariants> & { asChild?: boolean; busy?: boolean }

export function Button({ className, variant, size, asChild, busy, disabled, children, type = "button", ...props }: ButtonProps) {
  if (asChild) return <Slot.Root className={cn(buttonVariants({ variant, size }), className)} {...props}>{children}</Slot.Root>
  return (
    <button type={type} className={cn(buttonVariants({ variant, size }), "relative", className)} disabled={disabled || busy} aria-busy={busy || undefined} {...props}>
      {/* The label keeps its space while busy, so nothing around it moves. */}
      {busy && <LoaderCircle className="absolute animate-spin" aria-hidden />}
      <span className={cn("contents", busy && "[&>*]:invisible text-transparent")}>{children}</span>
    </button>
  )
}
