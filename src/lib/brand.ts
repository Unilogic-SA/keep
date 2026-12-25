import { inkOn, inTheDark } from "@shared/domain"
import { fileUrl } from "@/components/thumb"

const PRODUCT = "Keep"
let suffix = PRODUCT
let page: string | undefined

const paintTitle = () => { document.title = page ? `${page} · ${suffix}` : suffix }
export function setTitle(title: string | undefined) {
  page = title
  paintTitle()
}

/** Dresses the browser tab and the main colour as the company's own. Call it with null to go back to Keep's. */
export function applyBrand(brand: { name: string; accent: string; logo?: string | null } | null) {
  const root = document.documentElement
  const accent = brand?.accent
  root.classList.toggle("branded", Boolean(accent))
  if (accent) {
    const dark = inTheDark(accent)
    for (const [key, value] of Object.entries({ "--brand": accent, "--brand-ink": inkOn(accent), "--brand-dark": dark, "--brand-dark-ink": inkOn(dark) })) root.style.setProperty(key, value)
  }
  const icon = document.querySelector<HTMLLinkElement>('link[rel="icon"]')!
  icon.href = brand?.logo ?? "/icon.svg"
  icon.type = brand?.logo ? "" : "image/svg+xml"
  suffix = brand?.name ?? PRODUCT
  paintTitle()
}

export const orgBrand = (org: { name: string; logoFileId: string | null; settings: { accent: string } }) =>
  ({ name: org.name, accent: org.settings.accent, logo: org.logoFileId && fileUrl(org.logoFileId) })
