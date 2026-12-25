import { CURRENCIES } from "@shared/domain"

const BY_REGION: Record<string, (typeof CURRENCIES)[number]> = {
  ZA: "ZAR", US: "USD", GB: "GBP", AU: "AUD", CA: "CAD", NZ: "NZD", CH: "CHF", SE: "SEK", NO: "NOK", DK: "DKK", PL: "PLN", IN: "INR", SG: "SGD", HK: "HKD", JP: "JPY",
  AE: "AED", BR: "BRL", MX: "MXN", NG: "NGN", KE: "KES", GH: "GHS", BW: "BWP", NA: "NAD", MU: "MUR", EG: "EGP", IL: "ILS", TR: "TRY",
  IE: "EUR", DE: "EUR", FR: "EUR", ES: "EUR", IT: "EUR", NL: "EUR", BE: "EUR", PT: "EUR", AT: "EUR", FI: "EUR", GR: "EUR",
}
const BY_ZONE: Record<string, (typeof CURRENCIES)[number]> = {
  "Africa/Johannesburg": "ZAR", "Africa/Lagos": "NGN", "Africa/Nairobi": "KES", "Africa/Accra": "GHS", "Africa/Gaborone": "BWP", "Africa/Windhoek": "NAD",
  "Indian/Mauritius": "MUR", "Africa/Cairo": "EGP", "Europe/London": "GBP", "Asia/Dubai": "AED", "Asia/Kolkata": "INR", "Asia/Singapore": "SGD",
}

export const timezone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"
/** The time zone says where someone is; the browser language often just says en-US. */
export function guessCurrency(): (typeof CURRENCIES)[number] {
  const region = new Intl.Locale(navigator.language).maximize().region
  return BY_ZONE[timezone()] ?? BY_REGION[region ?? ""] ?? "USD"
}
const names = new Intl.DisplayNames(undefined, { type: "currency" })
export const currencyOptions = CURRENCIES.map((c) => ({ value: c as string, label: c as string, hint: names.of(c) }))
