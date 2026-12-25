import { Link, type LinkProps } from "@tanstack/react-router"
import { ChevronLeft } from "lucide-react"
import { type ReactNode, useEffect } from "react"
import { cn } from "@/lib/utils"

export function useTitle(title: string | undefined) {
  useEffect(() => { document.title = title ? `${title} · Keep` : "Keep" }, [title])
}

export function Page({ title, heading, actions, children, back, className, wide }: {
  /** Names the browser tab, and heads the page unless `heading` is given. */
  title: string; heading?: ReactNode; actions?: ReactNode; children: ReactNode; back?: { to: LinkProps["to"]; label: string }; className?: string; wide?: boolean
}) {
  useTitle(title)
  return (
    <div className={cn("mx-auto flex w-full flex-1 flex-col px-4 pb-10 pt-4 sm:px-6 sm:pt-6", wide ? "max-w-none" : "max-w-6xl", className)}>
      {back && <Link to={back.to} className="-ml-1 mb-2 inline-flex w-fit items-center gap-0.5 rounded-sm text-[13px] text-muted-foreground hover:text-foreground"><ChevronLeft className="size-4" />{back.label}</Link>}
      <header className="mb-5 flex min-h-9 flex-wrap items-center justify-between gap-x-4 gap-y-3">
        {heading ?? <h1 className="text-xl font-semibold tracking-tight">{title}</h1>}
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </header>
      {children}
    </div>
  )
}
