import { formatCode } from "@shared/domain"
import { useMemo } from "react"
import { qrPath, scanUrl } from "@/lib/qr"
import { cn } from "@/lib/utils"

/** The mark is a QR finder eye, the corner square a scanner looks for first. From above, it's also a castle keep. */
export const Mark = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 24 24" aria-hidden className={cn("size-6 text-brand", className)}>
    <path fill="currentColor" fillRule="evenodd" d="M5.5 1h13A4.5 4.5 0 0 1 23 5.5v13a4.5 4.5 0 0 1-4.5 4.5h-13A4.5 4.5 0 0 1 1 18.5v-13A4.5 4.5 0 0 1 5.5 1Zm.500 3.5A1.5 1.5 0 0 0 4.5 6v12A1.5 1.5 0 0 0 6 19.5h12a1.5 1.5 0 0 0 1.5-1.5V6A1.5 1.5 0 0 0 18 4.5H6Z" />
    <rect x="8" y="8" width="8" height="8" rx="2" fill="currentColor" />
  </svg>
)
export const Wordmark = ({ className }: { className?: string }) => (
  <span className={cn("inline-flex items-center gap-2 text-[17px] font-semibold tracking-tight", className)}><Mark className="size-5.5" />Keep</span>
)

export function QrCode({ text, className, ecc }: { text: string; className?: string; ecc?: "L" | "M" | "Q" }) {
  const { size, path } = useMemo(() => qrPath(text, ecc), [text, ecc])
  return <svg viewBox={`0 0 ${size} ${size}`} shapeRendering="crispEdges" aria-hidden className={cn("block", className)}><path d={path} fill="currentColor" /></svg>
}

/** Always dark on white, in either theme, because that's what cameras read. */
export const ScanCode = ({ code, className }: { code: string; className?: string }) => (
  <span role="img" aria-label={`QR code for label ${formatCode(code)}`} className={cn("block rounded-lg bg-white p-[7%] text-[#111]", className)}><QrCode text={scanUrl(code)} className="size-full" /></span>
)

/** An asset tag drawn as the little sticker it is. */
export const AssetTag = ({ children, className }: { children: string; className?: string }) => (
  <span className={cn("inline-flex h-5 shrink-0 items-center gap-1 rounded-[4px] border bg-background px-1.5 font-mono text-[11px] leading-none text-muted-foreground dark:bg-raised", className)}>
    <svg viewBox="0 0 8 8" className="size-1.5!" aria-hidden><path fill="currentColor" fillRule="evenodd" d="M0 0h8v8H0Zm1.5 1.5v5h5v-5Z" /></svg>{children}
  </span>
)
