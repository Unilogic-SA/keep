import { daysBetween } from "@shared/domain"

const utc = (iso: string) => new Date(`${iso}T00:00:00Z`)
const dayMonth = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", timeZone: "UTC" })
const dayMonthYear = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })
const stamp = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" })
const relative = new Intl.RelativeTimeFormat(undefined, { numeric: "auto", style: "short" })

/** `2026-03-04` becomes `4 Mar`, with the year added once it's far enough away to need it. */
const near = (ms: number) => Math.abs(ms - Date.now()) < 200 * 86_400_000
export const formatDate = (iso: string) => (near(utc(iso).getTime()) ? dayMonth : dayMonthYear).format(utc(iso))
export const formatRange = (from: string, to: string) => (from === to ? formatDate(from) : `${formatDate(from)} – ${formatDate(to)}`)
export const formatDateTime = (ms: number) => stamp.format(ms)
export const formatMonth = (month: string, width: "short" | "long" = "short") => new Intl.DateTimeFormat(undefined, { month: width, ...(width === "long" ? { year: "numeric" } : {}), timeZone: "UTC" }).format(utc(`${month}-01`))

/** "in 3 days", "yesterday". Falls back to the date once it's over a month away. */
export function relativeDate(iso: string, today: string): string {
  const days = daysBetween(today, iso)
  return Math.abs(days) > 31 ? formatDate(iso) : relative.format(days, "day")
}

export function timeAgo(ms: number, now = Date.now()): string {
  const minutes = Math.round((ms - now) / 60_000)
  if (minutes > -1) return "just now"
  if (minutes > -60) return relative.format(minutes, "minute")
  if (minutes > -60 * 24) return relative.format(Math.round(minutes / 60), "hour")
  if (minutes > -60 * 24 * 30) return relative.format(Math.round(minutes / 1440), "day")
  return (near(ms) ? new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short" }) : new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", year: "numeric" })).format(ms)
}

const moneyFormats = new Map<string, Intl.NumberFormat>()
export function money(cents: number, currency: string, style: "exact" | "round" | "compact" = "exact"): string {
  const key = `${currency}:${style}`
  let format = moneyFormats.get(key)
  if (!format) {
    format = new Intl.NumberFormat(undefined, {
      style: "currency", currency, currencyDisplay: "narrowSymbol",
      ...(style === "exact" ? {} : style === "round" ? { maximumFractionDigits: 0 } : { notation: "compact", maximumFractionDigits: 1 }),
    })
    moneyFormats.set(key, format)
  }
  // Whole amounts don't need ",00" in the middle of a sentence or a table.
  return format.format(cents / 100).replace(/([.,]00)(?=\D*$)/, style === "exact" ? "" : "$1")
}

export const fileSize = (bytes: number) => (bytes < 1_000_000 ? `${Math.max(1, Math.round(bytes / 1000))} KB` : `${(bytes / 1_000_000).toFixed(1)} MB`)
