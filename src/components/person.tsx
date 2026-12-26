import { cn } from "cn"
import BoringAvatar from "boring-avatars"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { initials } from "@/lib/utils"

/** Three neighbouring colours each, mid-toned so they hold their own on white and on near-black. */
const PALETTES = [
  ["#F9B48F", "#EC7F7A", "#FFD9A0"], ["#7CC4D8", "#4A86C5", "#B5E3DD"], ["#A99BEA", "#7B7FDB", "#E3B9EC"], ["#7FC29B", "#3F9A94", "#CDE59A"],
  ["#F6C55F", "#EE9152", "#FBE29A"], ["#EE9DBE", "#B477C6", "#FBC4B4"], ["#8FA6D8", "#5A6FB5", "#BFD3F2"], ["#F2A08F", "#A983CC", "#FFD0A6"],
  ["#8AD0C0", "#5B9FD6", "#D8EDA8"], ["#D9A5D8", "#8390E0", "#F7BFC6"], ["#9CCB74", "#4FAE86", "#F3E08A"], ["#EB8FA0", "#E0776A", "#FBC98F"],
]

/** Spreads similar names far apart, so Tom Bell and Tim Bell don't end up looking alike. */
function seedOf(name: string): number {
  let h = 2166136261
  for (const ch of name.trim().toLowerCase()) h = Math.imul(h ^ ch.codePointAt(0)!, 16777619)
  h = Math.imul(h ^ (h >>> 15), 2246822507)
  h = Math.imul(h ^ (h >>> 13), 3266489909)
  return (h ^ (h >>> 16)) >>> 0
}
export const personColours = (name: string) => PALETTES[seedOf(name) % PALETTES.length]!

/**
 * A soft gradient that always belongs to the same name. Activity and past loans only keep the name, so
 * that's what it's made from. Someone who has left goes grey. A visitor who isn't on the books gets initials.
 */
export function PersonAvatar({ name, size, className, left, visitor }: { name: string; size?: "sm" | "default" | "lg"; className?: string; left?: boolean; visitor?: boolean }) {
  return (
    <Avatar size={size} className={cn(left && "opacity-70 grayscale", className)} aria-hidden>
      {visitor || !/\p{L}|\p{N}/u.test(name)
        ? <AvatarFallback className="text-xs font-medium group-data-[size=sm]/avatar:text-[10px]">{initials(name)}</AvatarFallback>
        : <BoringAvatar variant="marble" name={String(seedOf(name))} colors={personColours(name)} size="100%" className="m-0! block size-full! rounded-full" />}
    </Avatar>
  )
}

/** In a message about someone, their avatar says who faster than a tick does. */
export const faceIcon = (name: string) => <PersonAvatar name={name} className="size-5" />

export const PersonName = ({ name, className, visitor }: { name: string; className?: string; visitor?: boolean }) => (
  <span className={cn("inline-flex min-w-0 items-center gap-2", className)}><PersonAvatar name={name} size="sm" visitor={visitor} /><span className="truncate">{name}</span></span>
)
