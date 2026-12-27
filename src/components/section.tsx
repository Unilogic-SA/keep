import { Link, type LinkProps } from "@tanstack/react-router"
import { cn } from "cn"
import type { ComponentProps, ReactNode } from "react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Item } from "@/components/ui/item"

/** A titled card. With `flush`, its rows run edge to edge under the heading. */
export function Section({ title, count, description, action, children, flush, className }: {
  title: ReactNode; count?: number; description?: ReactNode; action?: ReactNode; children?: ReactNode; flush?: boolean; className?: string
}) {
  return (
    <Card className={cn(flush && "gap-0 pb-0", className)}>
      <CardHeader className={cn("items-center has-data-[slot=card-action]:grid-cols-[minmax(0,1fr)_auto]", !description && "grid-rows-1", flush && "min-h-11 border-b [.border-b]:pb-(--card-spacing)")}>
        <CardTitle role="heading" aria-level={2} className="flex items-center gap-2">{title}{count !== undefined && <Badge variant="secondary" className="tabular-nums">{count}</Badge>}</CardTitle>
        {description && <CardDescription className="max-sm:col-span-full">{description}</CardDescription>}
        {action && <CardAction className={cn("self-center max-sm:row-start-1 max-sm:row-end-2", !description && "row-span-1")}>{action}</CardAction>}
      </CardHeader>
      {flush ? children : <CardContent>{children}</CardContent>}
    </Card>
  )
}

export const SeeAll = ({ children = "See all", ...props }: LinkProps & { children?: ReactNode }) => <Button asChild variant="ghost" size="sm" className="-mr-1.5 text-muted-foreground"><Link {...props}>{children}</Link></Button>

export const Rows = ({ className, ...props }: ComponentProps<"ul">) => <ul className={cn("divide-y", className)} {...props} />
/** For the link in a row that isn't one itself: on a phone, the whole row opens it. */
export const wholeRow = "hover:underline max-md:after:absolute max-md:after:inset-0"
/** One line of a list inside a card. Give it `asChild` with a link to make the whole line one. */
export const Row = ({ className, ...props }: ComponentProps<typeof Item>) => <Item className={cn("flex-nowrap gap-3 rounded-none border-0 px-(--card-spacing) focus-visible:ring-inset [a]:hover:bg-muted/50 max-md:relative max-md:min-h-14 max-md:[a]:active:bg-muted max-md:has-[a:active]:bg-muted", className)} {...props} />
export const RowText = ({ title, children, className }: { title: ReactNode; children?: ReactNode; className?: string }) => (
  <span className={cn("flex min-w-0 flex-1 flex-col gap-0.5", className)}><span className="truncate leading-snug font-medium">{title}</span>{children && <span className="truncate text-muted-foreground">{children}</span>}</span>
)
export const Quiet = ({ children }: { children: ReactNode }) => <p className="px-(--card-spacing) py-5 text-muted-foreground">{children}</p>

/** Label and value pairs. The ones with nothing in them are left out. */
export function Facts({ items, className }: { items: [ReactNode, ReactNode][]; className?: string }) {
  const shown = items.filter(([, value]) => value !== null && value !== undefined && value !== false && value !== "")
  return (
    <dl className={cn("grid grid-cols-[minmax(6.5rem,auto)_minmax(0,1fr)] gap-x-6 gap-y-3", className)}>
      {shown.map(([label, value], i) => <div key={i} className="col-span-2 grid grid-cols-subgrid"><dt className="text-muted-foreground">{label}</dt><dd className="min-w-0 break-words">{value}</dd></div>)}
    </dl>
  )
}
