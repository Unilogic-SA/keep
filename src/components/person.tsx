import { cn } from "cn"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { initials } from "@/lib/utils"

/** Initials on a quiet tint that always belongs to the same person. */
export function PersonAvatar({ name, size, className }: { name: string; size?: "sm" | "default" | "lg"; className?: string }) {
  let hash = 0
  for (const ch of name) hash = (hash * 31 + ch.codePointAt(0)!) | 0
  return (
    <Avatar size={size} className={className} aria-hidden>
      <AvatarFallback style={{ "--h": Math.abs(hash) % 360 } as React.CSSProperties}
        className="bg-[oklch(0.93_0.035_var(--h))] text-xs font-medium text-[oklch(0.4_0.08_var(--h))] group-data-[size=sm]/avatar:text-[10px] dark:bg-[oklch(0.33_0.045_var(--h))] dark:text-[oklch(0.88_0.06_var(--h))]">{initials(name)}</AvatarFallback>
    </Avatar>
  )
}

export const PersonName = ({ name, className }: { name: string; className?: string }) => (
  <span className={cn("inline-flex min-w-0 items-center gap-2", className)}><PersonAvatar name={name} size="sm" /><span className="truncate">{name}</span></span>
)
