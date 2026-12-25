import { addDays, addMonths, annualCents, convertCents, type Cycle, CYCLE_MONTHS, daysBetween, monthlyCents, nextRenewal, type SubscriptionStatus } from "../../shared/domain.ts"

type Plan = { costCents: number; currency: string; cycle: Cycle; renewsOn: string; autoRenew: boolean; status: SubscriptionStatus; category: string | null; name: string }

/** What subscriptions cost, in the workspace currency. Trials and paused plans aren't billing, so they don't count. */
export function summariseSpend(plans: Plan[], currency: string, rates: Record<string, number>, today: string) {
  const active = plans.filter((p) => p.status === "active")
  const unconverted = new Set<string>()
  const byCategory = new Map<string, number>()
  const months = new Map(Array.from({ length: 12 }, (_, i) => [addMonths(`${today.slice(0, 7)}-01`, i).slice(0, 7), 0]))
  let monthly = 0
  let annual = 0
  for (const plan of active) {
    const cost = convertCents(plan.costCents, plan.currency, currency, rates)
    if (cost === null) {
      unconverted.add(plan.currency)
      continue
    }
    monthly += monthlyCents(cost, plan.cycle)
    annual += annualCents(cost, plan.cycle)
    byCategory.set(plan.category ?? "Uncategorised", (byCategory.get(plan.category ?? "Uncategorised") ?? 0) + monthlyCents(cost, plan.cycle))
    // Real billing dates rather than an average, so an annual invoice shows up in the month it lands.
    const first = nextRenewal(plan.renewsOn, plan.cycle, today, plan.autoRenew)
    for (let i = 0; i < 12; i++) {
      const month = addMonths(first, i * CYCLE_MONTHS[plan.cycle]).slice(0, 7)
      if (first >= today && months.has(month)) months.set(month, months.get(month)! + cost)
      if (!plan.autoRenew) break
    }
  }
  return {
    monthlyCents: Math.round(monthly), annualCents: Math.round(annual), active: active.length, unconverted: [...unconverted],
    byCategory: [...byCategory].map(([name, cents]) => ({ name, cents: Math.round(cents) })).sort((a, b) => b.cents - a.cents),
    months: [...months].map(([month, cents]) => ({ month, cents: Math.round(cents) })),
  }
}

/**
 * The date worth warning about, or null. A plan that quietly renews every month
 * isn't news; an annual invoice, a plan that will lapse, or a trial about to start charging is.
 */
export function renewalToFlag(plan: Pick<Plan, "renewsOn" | "cycle" | "autoRenew" | "status">, today: string, noticeDays: number): string | null {
  if (plan.status === "trial") return plan.renewsOn >= today && plan.renewsOn <= addDays(today, Math.min(noticeDays, 7)) ? plan.renewsOn : null
  if (plan.status !== "active" || (plan.autoRenew && plan.cycle === "monthly")) return null
  const date = nextRenewal(plan.renewsOn, plan.cycle, today, plan.autoRenew)
  return date >= today && date <= addDays(today, noticeDays) ? date : null
}

export function relativeDay(today: string, date: string): string {
  const days = daysBetween(today, date)
  if (days === 0) return "today"
  if (days === 1) return "tomorrow"
  if (days === -1) return "yesterday"
  return days > 0 ? `in ${days} days` : `${-days} days ago`
}
