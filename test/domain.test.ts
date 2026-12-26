import { describe, expect, it } from "vitest"
import { addMonths, bookValueCents, canManageRole, convertCents, formatCode, nextRenewal, parseScan, rangesOverlap, todayIn, inkOn, inTheDark } from "../shared/domain.ts"
import { renewalToFlag, summariseSpend } from "../worker/lib/insights.ts"

describe("dates", () => {
  it("clamps to the end of a shorter month", () => {
    expect(addMonths("2026-01-31", 1)).toBe("2026-02-28")
    expect(addMonths("2026-12-15", 1)).toBe("2027-01-15")
    expect(addMonths("2026-01-15", -1)).toBe("2025-12-15")
  })
  it("rolls renewals forward without drifting off the 31st", () => {
    expect(nextRenewal("2026-01-31", "monthly", "2026-02-10")).toBe("2026-02-28")
    expect(nextRenewal("2026-01-31", "monthly", "2026-03-01")).toBe("2026-03-31")
    expect(nextRenewal("2024-02-29", "annual", "2026-02-28")).toBe("2026-02-28")
    expect(nextRenewal("2026-05-01", "monthly", "2026-05-01")).toBe("2026-05-01")
    expect(nextRenewal("2025-05-01", "annual", "2026-06-01", false)).toBe("2025-05-01")
  })
  it("knows the day differs between time zones", () => {
    const instant = new Date("2026-06-01T23:30:00Z")
    expect(todayIn("Africa/Johannesburg", instant)).toBe("2026-06-02")
    expect(todayIn("America/New_York", instant)).toBe("2026-06-01")
  })
  it("treats ranges as inclusive", () => {
    expect(rangesOverlap("2026-01-01", "2026-01-05", "2026-01-05", "2026-01-09")).toBe(true)
    expect(rangesOverlap("2026-01-01", "2026-01-04", "2026-01-05", "2026-01-09")).toBe(false)
  })
})

describe("money", () => {
  it("depreciates in a straight line and stops at zero", () => {
    expect(bookValueCents(36000, "2026-01-01", 36, "2027-01-01")).toBe(24000)
    expect(bookValueCents(36000, "2020-01-01", 36, "2027-01-01")).toBe(0)
    expect(bookValueCents(36000, null, 36, "2027-01-01")).toBe(36000)
    expect(bookValueCents(null, null, null, "2027-01-01")).toBeNull()
  })
  it("converts through USD, and admits when it can't", () => {
    expect(convertCents(1000, "USD", "ZAR", { USD: 1, ZAR: 18 })).toBe(18000)
    expect(convertCents(1000, "EUR", "ZAR", { USD: 1, ZAR: 18 })).toBeNull()
  })
  const plan = { costCents: 1200, currency: "ZAR", cycle: "annual" as const, renewsOn: "2026-03-10", autoRenew: true, status: "active" as const, category: "Design", name: "Figma" }
  it("sums spend and puts annual invoices in the month they land", () => {
    const s = summariseSpend([plan, { ...plan, cycle: "monthly", costCents: 100 }, { ...plan, status: "paused" }, { ...plan, currency: "USD" }], "ZAR", {}, "2026-01-15")
    expect(s).toMatchObject({ monthlyCents: 200, annualCents: 2400, active: 3, unconverted: ["USD"] })
    expect(s.months).toHaveLength(12)
    expect(s.months.find((m) => m.month === "2026-03")!.cents).toBe(1300)
    expect(s.months.find((m) => m.month === "2026-04")!.cents).toBe(100)
  })
  it("only flags renewals worth acting on", () => {
    expect(renewalToFlag(plan, "2026-03-01", 14)).toBe("2026-03-10")
    expect(renewalToFlag({ ...plan, cycle: "monthly" }, "2026-03-01", 14)).toBeNull()
    expect(renewalToFlag({ ...plan, cycle: "monthly", status: "trial" }, "2026-03-05", 14)).toBe("2026-03-10")
    expect(renewalToFlag({ ...plan, status: "cancelled" }, "2026-03-05", 14)).toBeNull()
  })
})

it("reads label codes from URLs and from typing", () => {
  expect(parseScan("https://keep.example/s/234567BCD")).toBe("234567BCD")
  // What is printed: capitals make a smaller QR code.
  expect(parseScan("HTTPS://KEEP.EXAMPLE/S/234567BCD")).toBe("234567BCD")
  expect(parseScan("234-567-bcd")).toBe("234567BCD")
  expect(parseScan("https://example.com/")).toBeNull()
  // The label drawn at sign-up opens the sample page, and nothing real can have its code.
  expect(parseScan("https://keep.example/s/KEEP2026")).toBe("KEEP2026")
  expect(parseScan("KEEP2027")).toBeNull()
  expect(formatCode("234567BCD")).toBe("234-567-BCD")
})
it("picks readable text for any brand colour", () => {
  expect(["#2563eb", "#e11d48", "#000000"].map(inkOn)).toEqual(["#ffffff", "#ffffff", "#ffffff"])
  expect([inTheDark("#2563eb"), inTheDark("#0b1f3a") === "#0b1f3a"]).toEqual(["#2563eb", false])
  expect(["#facc15", "#ffffff", "#86efac"].map(inkOn)).toEqual(["#0a0a0a", "#0a0a0a", "#0a0a0a"])
})
it("stops admins managing each other", () => {
  expect(canManageRole("admin", "admin")).toBe(false)
  expect(canManageRole("admin", "manager")).toBe(true)
  expect(canManageRole("owner", "owner")).toBe(true)
})
