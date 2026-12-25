import { sql } from "drizzle-orm"
import type { Fx } from "../../shared/types.ts"
import { batch, type Db, fxRates, insertMany } from "../db/index.ts"
import type { Org } from "./http.ts"

/** Free daily reference rates. Two independent sources, because neither promises uptime. */
const SOURCES: [url: string, read: (json: Record<string, unknown>) => unknown][] = [
  ["https://open.er-api.com/v6/latest/USD", (json) => json.rates],
  ["https://api.frankfurter.dev/v1/latest?base=USD", (json) => ({ USD: 1, ...(json.rates as object) })],
]

export async function refreshRates(db: Db, timeout = 8000): Promise<boolean> {
  for (const [url, read] of SOURCES) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(timeout) })
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      const rates = Object.entries((read(await response.json()) ?? {}) as Record<string, unknown>)
        .filter((e): e is [string, number] => /^[A-Z]{3}$/.test(e[0]) && typeof e[1] === "number" && e[1] > 0)
      if (rates.length < 10) throw new Error("no usable rates in the response")
      const now = Date.now()
      await batch(db, insertMany(db, fxRates, rates.map(([currency, rate]) => ({ currency, perUsd: String(rate), updatedAt: now })),
        "on conflict (currency) do update set per_usd = excluded.per_usd, updated_at = excluded.updated_at"))
      return true
    } catch (error) {
      console.warn(JSON.stringify({ message: "exchange rates unavailable", url, error: String(error) }))
    }
  }
  return false
}

/** The feed's rates with the workspace's own rates on top. */
export function withOverrides(org: Org, feed: Record<string, number>): Record<string, number> {
  const rates = { ...feed }
  const base = (rates[org.currency] ??= 1)
  // An override reads "1 USD costs 18.50 of our currency"; the table holds units per dollar.
  for (const [currency, value] of Object.entries(org.settings.fxOverrides)) if (currency !== org.currency) rates[currency] = base / value
  return rates
}

export async function loadFx(db: Db, org: Org): Promise<Fx> {
  const read = () => db.select({ currency: fxRates.currency, perUsd: fxRates.perUsd, updatedAt: sql<number>`${fxRates.updatedAt}` }).from(fxRates)
  let rows = await read()
  // Nothing yet means the daily job hasn't run since this workspace was set up.
  if (!rows.length && (await refreshRates(db, 2500))) rows = await read()
  return {
    rates: withOverrides(org, Object.fromEntries(rows.map((r) => [r.currency, Number(r.perUsd)]))),
    updatedAt: rows.length ? Math.max(...rows.map((r) => r.updatedAt)) : null,
  }
}
