import { cn } from "cn"
import { ChevronRightIcon, GlobeIcon, MailIcon, PhoneIcon } from "lucide-react"
import { type ComponentProps, type ReactNode, useEffect } from "react"
import { Item, ItemContent, ItemDescription, ItemMedia, ItemTitle } from "@/components/ui/item"
import { applyBrand } from "@/lib/brand"

/** A narrow page for people who came from a label, dressed as the company they're dealing with. */
export function VisitorPage({ name, accent, logo, children }: { name: string; accent: string; logo: string | null; children: ReactNode }) {
  useEffect(() => { applyBrand({ name, accent, logo }) }, [name, accent, logo])
  return (
    <div className="flex min-h-dvh flex-col bg-sidebar">
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-4 px-4 py-5 pb-safe">
        <header className="flex min-h-10 items-center justify-center gap-2.5 text-base font-semibold tracking-tight">{logo && <img src={logo} alt="" className="h-9 max-w-32 rounded-md object-contain" />}{name}</header>
        {children}
      </main>
    </div>
  )
}

/** One thing to tap in a list of a few. */
export const TapRow = ({ icon, title, hint, className, ...props }: { icon: ReactNode; title: string; hint?: string } & Omit<ComponentProps<"button">, "title">) => (
  <Item asChild className={cn("min-h-15 cursor-pointer flex-nowrap gap-3.5 rounded-none border-0 border-b border-border px-4 text-left last:border-b-0 hover:bg-muted/50 focus-visible:ring-inset active:bg-muted", className)}>
    <button type="button" {...props}><ItemMedia variant="icon" className="translate-y-0! self-center! text-muted-foreground [&_svg]:size-5!">{icon}</ItemMedia><ItemContent className="gap-0.5"><ItemTitle className="text-[15px]">{title}</ItemTitle>{hint && <ItemDescription>{hint}</ItemDescription>}</ItemContent><ChevronRightIcon className="size-4 text-muted-foreground" /></button>
  </Item>
)

export function Contact({ phone, email, website }: { phone: string; email: string; website: string }) {
  const ways = [
    phone && { icon: PhoneIcon, href: `tel:${phone.replace(/[^\d+]/g, "")}`, label: phone }, email && { icon: MailIcon, href: `mailto:${email}`, label: email },
    website && { icon: GlobeIcon, href: website, label: website.replace(/^https?:\/\/(www\.)?|\/$/g, "") },
  ].filter((w) => typeof w !== "string")
  if (!ways.length) return null
  return <ul aria-label="How to reach them" className="flex flex-wrap justify-center gap-x-5 gap-y-1">{ways.map((w) => <li key={w.href}><a href={w.href} rel="noreferrer" className="flex min-h-10 items-center gap-1.5 text-sm font-medium hover:underline"><w.icon className="size-4 text-muted-foreground" />{w.label}</a></li>)}</ul>
}
