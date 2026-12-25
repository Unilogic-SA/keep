import { env } from "cloudflare:workers"
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import { addDays, todayIn } from "../shared/domain.ts"
import { runDaily } from "../worker/jobs.ts"
import { addItem, Client, join, workspace } from "./helpers.ts"

const today = todayIn("UTC")
const day = (n: number) => addDays(today, n)

// Nothing here may reach the real internet. A test that cares about outbound calls installs its own fetch.
const online = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>()
beforeEach(() => {
  online.mockReset().mockRejectedValue(new Error("offline"))
  vi.stubGlobal("fetch", (url: string, init?: RequestInit) => online(url, init))
})
afterEach(() => { vi.unstubAllGlobals() })

describe("accounts", () => {
  it("signs up, signs out and signs back in", async () => {
    const { client, email, me } = await workspace("Northwind")
    expect(me).toMatchObject({ org: { name: "Northwind", currency: "ZAR" }, member: { role: "owner" }, unread: 0 })
    await client.ok("POST", "/auth/logout")
    await client.fails(401, "GET", "/me")
    await client.fails(401, "POST", "/auth/login", { email, password: "wrong password" })
    await client.ok("POST", "/auth/login", { email: email.toUpperCase(), password: "correct horse" })
    await client.ok("GET", "/me")
  })
  it("refuses a second account for the same email", async () => {
    const { email } = await workspace()
    await new Client().fails(409, "POST", "/auth/signup", { name: "X", email, password: "correct horse", workspace: "Y" })
  })
  it("never says whether an email has an account", async () => {
    const { email } = await workspace()
    const known = await new Client().ok("POST", "/auth/forgot", { email })
    const unknown = await new Client().ok("POST", "/auth/forgot", { email: "nobody@example.com" })
    expect(known).toEqual(unknown)
  })
  it("limits sign-in attempts from one address", async () => {
    const client = new Client()
    client.ip = "203.0.113.9"
    const statuses: number[] = []
    for (let i = 0; i < 16; i++) statuses.push((await client.request("POST", "/auth/login", { email: "nobody@example.com", password: "guess" })).status)
    expect(statuses[0]).toBe(401)
    expect(statuses.at(-1)).toBe(429)
  })
  it("refuses writes sent from another site", async () => {
    const { client } = await workspace()
    const response = await client.request("POST", "/equipment", { name: "Nope" }, { origin: "https://evil.example" })
    expect(response.status).toBe(403)
  })
  it("resets a password once, and signs every device out", async () => {
    const { client: owner } = await workspace()
    const person = await join(owner, "member")
    const { url } = await owner.ok("POST", `/people/${person.id}/reset-link`)
    const token = new URL(url).searchParams.get("token")
    await new Client().ok("POST", "/auth/reset", { token, password: "a brand new one" })
    await person.client.fails(401, "GET", "/me")
    const again = await new Client().request("POST", "/auth/reset", { token, password: "a brand new one" })
    expect(again.ok).toBe(false)
    await new Client().ok("POST", "/auth/login", { email: person.email, password: "a brand new one" })
  })
  it("won't hand out a reset link for someone who also belongs elsewhere", async () => {
    const other = await workspace("Elsewhere")
    const { client: owner } = await workspace("Here")
    const { id } = await owner.ok("POST", "/people", { name: "Both", email: other.email, role: "member" })
    const { url } = await owner.ok("POST", `/people/${id}/invite`)
    await other.client.ok("POST", `/auth/invite/${url.split("/invite/")[1]}`, {})
    expect((await other.client.ok("GET", "/me")).workspaces).toHaveLength(2)
    await owner.fails(409, "POST", `/people/${id}/reset-link`)
  })
  it("uses an invitation only once", async () => {
    const { client: owner } = await workspace()
    const { id } = await owner.ok("POST", "/people", { name: "New", email: `new-${crypto.randomUUID()}@example.com` })
    const { url } = await owner.ok("POST", `/people/${id}/invite`)
    const token = url.split("/invite/")[1]
    await new Client().ok("POST", `/auth/invite/${token}`, { password: "correct horse" })
    expect((await new Client().request("GET", `/auth/invite/${token}`)).ok).toBe(false)
  })
})

describe("one workspace can't touch another", () => {
  it("hides and protects every kind of record", async () => {
    const a = await workspace("A")
    const b = await workspace("B")
    const item = await addItem(a.client)
    const code = (await a.client.ok("GET", `/equipment/${item}`)).code
    const { id: request } = await a.client.ok("POST", "/requests", { type: "issue", title: "Broken", equipmentId: item })
    const { id: booking } = await a.client.ok("POST", "/bookings", { title: "Shoot", memberId: a.memberId, startsOn: day(3), endsOn: day(4), equipmentIds: [item] })
    const { id: sub } = await a.client.ok("POST", "/subscriptions", { name: "Figma", costCents: 100, currency: "ZAR", cycle: "monthly", renewsOn: today })
    const { id: audit } = await a.client.ok("POST", "/audits", { name: "Count" })
    const { categories } = await a.client.ok("GET", "/catalog")
    const form = new FormData()
    form.set("entityType", "equipment"); form.set("entityId", item); form.set("role", "photo")
    form.set("file", new File([new Uint8Array([1, 2, 3])], "a.png", { type: "image/png" }))
    const file = await a.client.ok("POST", "/files", form)
    await a.client.ok("GET", "/dashboard")

    for (const path of [`/equipment/${item}`, `/requests/${request}`, `/subscriptions/${sub}`, `/audits/${audit}`, `/people/${a.memberId}`, `/tags/${code}`, `/files/${file.id}`]) {
      await b.client.fails(404, "GET", path)
    }
    expect(await b.client.ok("GET", "/equipment")).toEqual([])
    await b.client.fails(404, "PATCH", `/equipment/${item}`, { name: "Mine now" })
    await b.client.fails(404, "POST", "/equipment/delete", { ids: [item] })
    await b.client.fails(404, "POST", "/equipment/checkout", { ids: [item], memberId: b.memberId })
    await b.client.fails(404, "POST", `/bookings/${booking}/cancel`)
    await b.client.fails(422, "POST", "/requests", { type: "issue", title: "Peek", equipmentId: item })
    await b.client.fails(422, "POST", "/equipment", { name: "X", categoryId: categories[0].id })
    await b.client.fails(404, "POST", "/auth/../me/switch/" + a.orgId)
    await b.client.fails(404, "PATCH", `/people/${a.memberId}`, { role: "member" })
    const own = await addItem(b.client)
    await b.client.fails(422, "POST", "/equipment/checkout", { ids: [own], memberId: a.memberId })
    await b.client.ok("DELETE", `/files/${file.id}`)
    expect((await a.client.request("GET", `/files/${file.id}`)).status).toBe(200)
  })
})

describe("roles", () => {
  it("keeps members to their own business and away from costs", async () => {
    const { client: owner, memberId } = await workspace()
    const item = await addItem(owner, { priceCents: 500000, notes: "x" })
    const { client: member, id } = await join(owner, "member")
    expect((await member.ok<any[]>("GET", "/equipment"))[0].priceCents).toBeNull()
    expect((await member.ok("GET", `/equipment/${item}`)).activity).toEqual([])
    const dash = await member.ok("GET", "/dashboard")
    expect(dash).toMatchObject({ value: null, spend: null, attention: [], activity: [] })
    for (const [method, path] of [["GET", "/subscriptions"], ["GET", "/people"], ["GET", "/audits"], ["GET", "/activity"], ["GET", "/maintenance"]] as const) await member.fails(403, method, path)
    await member.fails(403, "POST", "/equipment", { name: "X" })
    await member.fails(403, "PATCH", "/org", { name: "X" })
    await member.fails(403, "POST", "/equipment/checkout", { ids: [item], memberId })
    await member.ok("POST", "/equipment/checkout", { ids: [item], memberId: id })
    await member.ok("POST", "/equipment/return", { ids: [item] })
    await owner.ok("PATCH", "/org", { settings: { publicRequests: true, selfCheckout: false, foundMessage: "", renewalNoticeDays: 14, fxOverrides: {} } })
    await member.fails(403, "POST", "/equipment/checkout", { ids: [item], memberId: id })
  })
  it("stops people promoting themselves or managing their equals", async () => {
    const { client: owner, memberId } = await workspace()
    const admin = await join(owner, "admin")
    const second = await join(owner, "admin", "Second Admin")
    await admin.client.fails(403, "PATCH", `/people/${admin.id}`, { role: "owner" })
    await admin.client.fails(403, "PATCH", `/people/${second.id}`, { role: "member" })
    await admin.client.fails(403, "DELETE", `/people/${memberId}`)
    await admin.client.fails(403, "POST", `/people/${second.id}/reset-link`)
    await owner.fails(409, "PATCH", `/people/${memberId}`, { role: "member" })
    await admin.client.fails(403, "DELETE", "/org", { name: "Studio" })
  })
  it("locks out someone who has been deactivated", async () => {
    const { client: owner } = await workspace()
    const person = await join(owner, "manager")
    await owner.ok("PATCH", `/people/${person.id}`, { active: false })
    await person.client.fails(403, "GET", "/equipment")
  })
})

describe("equipment", () => {
  let owner: Client, memberId: string
  beforeAll(async () => { ({ client: owner, memberId } = await workspace("Gear")) })

  it("numbers items, labels each one and skips tags already taken by hand", async () => {
    await addItem(owner, { name: "Hand", assetTag: "GEAR-0002" }).catch(() => {})
    const { org } = await owner.ok("GET", "/me")
    await addItem(owner, { name: "Typed", assetTag: `${org.assetPrefix}-0003` })
    const { ids } = await owner.ok("POST", "/equipment", { name: "Stand", quantity: 4 })
    const rows = (await owner.ok<any[]>("GET", "/equipment")).filter((r) => ids.includes(r.id))
    expect(new Set(rows.map((r) => r.assetTag)).size).toBe(4)
    expect(new Set(rows.map((r) => r.code)).size).toBe(4)
    await owner.fails(409, "POST", "/equipment", { name: "Clash", assetTag: `${org.assetPrefix}-0003` })
  })
  it("imports 500 rows at once and creates the categories they name", async () => {
    const { client } = await workspace("Import")
    const rows = Array.from({ length: 500 }, (_, i) => ({ name: `Item ${i}`, category: i % 2 ? "Drones" : "cameras", location: "Studio B", priceCents: 1000 }))
    expect((await client.ok("POST", "/equipment/import", { rows })).ids).toHaveLength(500)
    const catalog = await client.ok("GET", "/catalog")
    expect(catalog.categories.filter((c: any) => c.name.toLowerCase() === "cameras")).toHaveLength(1)
    expect(catalog.locations).toHaveLength(1)
    const list = await client.ok<any[]>("GET", "/equipment")
    expect(list).toHaveLength(500)
    expect(list[0]).toMatchObject({ status: "available", priceCents: 1000, condition: "good" })
    await client.ok("POST", "/equipment/bulk", { ids: list.map((r) => r.id), status: "retired" })
    await client.ok("POST", "/equipment/delete", { ids: list.map((r) => r.id) })
  })
  it("checks out and returns, keeping the history", async () => {
    const id = await addItem(owner)
    await owner.fails(422, "POST", "/equipment/checkout", { ids: [id], memberId, dueOn: day(-1) })
    await owner.ok("POST", "/equipment/checkout", { ids: [id], memberId, dueOn: day(2), project: "Launch film" })
    await owner.fails(409, "POST", "/equipment/checkout", { ids: [id], memberId })
    expect(await owner.ok("GET", `/equipment/${id}`)).toMatchObject({ status: "out", holderId: memberId, dueOn: day(2) })
    await owner.ok("POST", "/equipment/return", { ids: [id], condition: "fair", note: "Scratch on the lens" })
    const after = await owner.ok("GET", `/equipment/${id}`)
    expect(after).toMatchObject({ status: "available", holderId: null, condition: "fair" })
    expect(after.checkouts[0]).toMatchObject({ project: "Launch film", returnNote: "Scratch on the lens" })
    expect(after.activity.map((a: any) => a.action)).toEqual(expect.arrayContaining(["created", "checked_out", "returned"]))
  })
  it("gives an item to only one of two people who grab it together", async () => {
    const id = await addItem(owner)
    const results = await Promise.all([1, 2, 3].map(() => owner.request("POST", "/equipment/checkout", { ids: [id], memberId })))
    expect(results.map((r) => r.status).sort()).toEqual([200, 409, 409])
  })
  it("changes only the fields that were sent", async () => {
    const id = await addItem(owner, { condition: "poor", brand: "Sony" })
    await owner.ok("PATCH", `/equipment/${id}`, { name: "Renamed" })
    expect(await owner.ok("GET", `/equipment/${id}`)).toMatchObject({ name: "Renamed", condition: "poor", brand: "Sony" })
  })
  it("replaces a label and moves a pre-printed one onto an item", async () => {
    const id = await addItem(owner)
    const old = (await owner.ok("GET", `/equipment/${id}`)).code
    const { code } = await owner.ok("POST", `/equipment/${id}/relabel`)
    expect(code).not.toBe(old)
    await owner.fails(404, "GET", `/tags/${old}`)
    const { codes } = await owner.ok("POST", "/tags/blank", { count: 3 })
    expect(await owner.ok("GET", `/tags/${codes[0]}`)).toEqual({ code: codes[0], equipmentId: null })
    await owner.ok("POST", `/tags/${codes[0]}/claim`, { equipmentId: id })
    await owner.fails(409, "POST", `/tags/${codes[0]}/claim`, { equipmentId: id })
    expect((await owner.ok("GET", `/tags/${codes[0]}`)).equipmentId).toBe(id)
  })
  it("sends an item to repair and brings it back with the next service date set", async () => {
    const id = await addItem(owner, { serviceIntervalMonths: 6, condition: "broken" })
    const { id: request } = await owner.ok("POST", "/requests", { type: "issue", title: "Dead sensor", equipmentId: id })
    const { id: job } = await owner.ok("POST", "/maintenance", { equipmentId: id, title: "Replace sensor", start: true, requestId: request })
    expect((await owner.ok("GET", `/equipment/${id}`)).status).toBe("repair")
    expect((await owner.ok("GET", `/requests/${request}`)).status).toBe("in_progress")
    await owner.ok("PATCH", `/maintenance/${job}`, { status: "done", costCents: 45000 })
    const after = await owner.ok("GET", `/equipment/${id}`)
    expect(after).toMatchObject({ status: "available", condition: "good" })
    expect(after.nextServiceOn > today).toBe(true)
    expect(after.maintenance[0]).toMatchObject({ status: "done", costCents: 45000 })
    expect((await owner.ok("GET", `/requests/${request}`)).status).toBe("resolved")
  })
  it("groups items into kits", async () => {
    const [a, b] = [await addItem(owner), await addItem(owner)]
    const { id } = await owner.ok("POST", "/kits", { name: "Interview", equipmentIds: [a] })
    await owner.ok("PUT", `/kits/${id}`, { name: "Interview kit", equipmentIds: [b] })
    expect((await owner.ok("GET", `/equipment/${a}`)).kitId).toBeNull()
    expect((await owner.ok("GET", `/equipment/${b}`)).kitId).toBe(id)
  })
})

describe("bookings", () => {
  it("stops double booking, and hands over and takes back in one step", async () => {
    const { client, memberId } = await workspace()
    const [a, b] = [await addItem(client), await addItem(client)]
    const make = (startsOn: string, endsOn: string, equipmentIds: string[]) => client.request("POST", "/bookings", { title: "Shoot", memberId, startsOn, endsOn, equipmentIds })
    expect((await make(day(0), day(3), [a, b])).status).toBe(201)
    expect((await make(day(3), day(5), [a])).status).toBe(409)
    expect((await make(day(4), day(5), [a])).status).toBe(201)
    const race = await Promise.all([make(day(20), day(21), [b]), make(day(21), day(22), [b]), make(day(20), day(22), [b])])
    expect(race.filter((r) => r.status === 201)).toHaveLength(1)

    const list = await client.ok<any[]>("GET", `/bookings?from=${day(0)}&to=${day(1)}`)
    expect(list).toHaveLength(1)
    // An open-ended checkout would run into the booking.
    await client.fails(409, "POST", "/equipment/checkout", { ids: [a], memberId })
    await client.ok("POST", `/bookings/${list[0].id}/checkout`)
    expect(await client.ok("GET", `/equipment/${a}`)).toMatchObject({ status: "out", dueOn: day(3) })
    await client.ok("POST", "/equipment/return", { ids: [a] })
    expect((await client.ok<any[]>("GET", `/bookings?from=${day(0)}&to=${day(1)}`))[0].status).toBe("out")
    await client.ok("POST", `/bookings/${list[0].id}/return`)
    expect((await client.ok<any[]>("GET", `/bookings?from=${day(0)}&to=${day(1)}`))[0].status).toBe("returned")
  })
  it("lets members book only for themselves", async () => {
    const { client: owner, memberId } = await workspace()
    const { client: member, id } = await join(owner, "member")
    const item = await addItem(owner)
    const booking = { title: "Mine", startsOn: day(1), endsOn: day(2), equipmentIds: [item] }
    await member.fails(403, "POST", "/bookings", { ...booking, memberId })
    const { id: made } = await member.ok("POST", "/bookings", { ...booking, memberId: id })
    await member.fails(403, "POST", `/bookings/${made}/checkout`)
    await member.ok("POST", `/bookings/${made}/cancel`)
  })
})

describe("requests", () => {
  it("lets a stranger with a label report a fault and follow it", async () => {
    const { client: owner } = await workspace("Label Co")
    const item = await addItem(owner, { name: "Sony FX3", serial: "SECRET-1", priceCents: 900 })
    const code = (await owner.ok("GET", `/equipment/${item}`)).code
    const stranger = new Client()
    const tag = await stranger.ok("GET", `/public/tag/${code}`)
    expect(tag).toMatchObject({ workspace: "Label Co", item: { name: "Sony FX3" }, acceptsRequests: true })
    expect(JSON.stringify(tag)).not.toContain("SECRET-1")
    const form = new FormData()
    form.set("request", JSON.stringify({ type: "issue", title: "Won't turn on", body: "Since this morning", name: "Sam" }))
    form.append("photos", new File([new Uint8Array(2000)], "p.jpg", { type: "image/jpeg" }))
    const { trackToken, number } = await stranger.ok("POST", `/public/tag/${code}/requests`, form)
    expect(number).toBe(1)

    const [row] = await owner.ok<any[]>("GET", "/requests")
    expect(row).toMatchObject({ title: "Won't turn on", equipmentName: "Sony FX3", requesterName: "Sam", viaLabel: true })
    expect((await owner.ok("GET", `/requests/${row.id}`)).files).toHaveLength(1)
    expect((await owner.ok("GET", "/me"))).toMatchObject({ unread: 1, openRequests: 1 })
    await owner.ok("POST", `/requests/${row.id}/comments`, { body: "Looks like the battery", internal: true })
    await owner.ok("POST", `/requests/${row.id}/comments`, { body: "Could you try another battery?" })
    await owner.ok("PATCH", `/requests/${row.id}`, { status: "resolved" })
    const seen = await stranger.ok("GET", `/public/requests/${trackToken}`)
    expect(seen.comments.map((c: any) => c.body)).toEqual(["Could you try another battery?"])
    await stranger.ok("POST", `/public/requests/${trackToken}/comments`, { body: "Still dead" })
    expect((await owner.ok("GET", `/requests/${row.id}`)).status).toBe("open")
  })
  it("turns label requests off when the workspace asks", async () => {
    const { client: owner } = await workspace()
    const item = await addItem(owner)
    const code = (await owner.ok("GET", `/equipment/${item}`)).code
    await owner.ok("PATCH", "/org", { settings: { publicRequests: false, selfCheckout: true, foundMessage: "Call 555", renewalNoticeDays: 14, fxOverrides: {} } })
    const stranger = new Client()
    expect(await stranger.ok("GET", `/public/tag/${code}`)).toMatchObject({ acceptsRequests: false, foundMessage: "Call 555" })
    const form = new FormData()
    form.set("request", JSON.stringify({ type: "issue", title: "x", name: "Sam" }))
    await stranger.fails(403, "POST", `/public/tag/${code}/requests`, form)
  })
  it("numbers simultaneous requests without clashing", async () => {
    const { client } = await workspace()
    const made = await Promise.all(Array.from({ length: 6 }, (_, i) => client.ok("POST", "/requests", { type: "other", title: `R${i}` })))
    expect(made.map((r) => r.number).sort()).toEqual([1, 2, 3, 4, 5, 6])
  })
  it("fulfils a borrow request now or as a booking, and keeps members out of each other's", async () => {
    const { client: owner } = await workspace()
    const a = await join(owner, "member", "Ann")
    const b = await join(owner, "member", "Ben")
    const item = await addItem(owner)
    const { id } = await a.client.ok("POST", "/requests", { type: "borrow", title: "For a shoot", equipmentId: item, neededFrom: today, neededTo: day(2) })
    await b.client.fails(404, "GET", `/requests/${id}`)
    expect(await b.client.ok("GET", "/requests")).toEqual([])
    await a.client.fails(403, "POST", `/requests/${id}/fulfil`)
    await owner.ok("POST", `/requests/${id}/fulfil`)
    expect(await owner.ok("GET", `/equipment/${item}`)).toMatchObject({ holderId: a.id, dueOn: day(2) })
    expect((await a.client.ok("GET", `/requests/${id}`)).status).toBe("resolved")
    const { id: later } = await b.client.ok("POST", "/requests", { type: "borrow", title: "Next week", equipmentId: item, neededFrom: day(7), neededTo: day(8) })
    await owner.ok("POST", `/requests/${later}/fulfil`)
    expect(await owner.ok("GET", `/bookings?from=${day(7)}&to=${day(8)}`)).toMatchObject([{ memberId: b.id, status: "booked" }])
  })
})

describe("stocktakes", () => {
  it("counts scans, notices strays and marks what's missing", async () => {
    const { client } = await workspace()
    const { id: location } = await client.ok("POST", "/org/locations", { name: "Studio" })
    const [a, b] = [await addItem(client, { locationId: location }), await addItem(client, { locationId: location })]
    const stray = await addItem(client)
    const { id } = await client.ok("POST", "/audits", { name: "Q1", locationId: location })
    const code = async (item: string) => (await client.ok("GET", `/equipment/${item}`)).code
    expect(await client.ok("POST", `/audits/${id}/scan`, { code: `https://keep.test/s/${await code(a)}` })).toMatchObject({ outcome: "found" })
    expect(await client.ok("POST", `/audits/${id}/scan`, { code: await code(a) })).toMatchObject({ outcome: "already" })
    expect(await client.ok("POST", `/audits/${id}/scan`, { equipmentId: stray })).toMatchObject({ outcome: "extra" })
    expect(await client.ok("GET", `/audits/${id}`)).toMatchObject({ expected: 2, found: 1, extra: 1 })
    await client.ok("POST", `/audits/${id}/complete`, { markMissingLost: true })
    expect((await client.ok("GET", `/equipment/${b}`)).status).toBe("lost")
    expect((await client.ok("GET", `/equipment/${a}`)).status).toBe("available")
    await client.fails(409, "POST", `/audits/${id}/scan`, { equipmentId: b })
    const { id: second } = await client.ok("POST", "/audits", { name: "Q2" })
    await client.ok("POST", `/audits/${second}/scan`, { equipmentId: b })
    expect((await client.ok("GET", `/equipment/${b}`)).status).toBe("available")
  })
})

describe("subscriptions and the dashboard", () => {
  it("adds up spend with the workspace's own exchange rate", async () => {
    const { client, memberId } = await workspace()
    await client.ok("PATCH", "/org", { settings: { publicRequests: true, selfCheckout: true, foundMessage: "", renewalNoticeDays: 14, fxOverrides: { USD: 20 } } })
    const { id } = await client.ok("POST", "/subscriptions", { name: "Figma", costCents: 1000, currency: "USD", cycle: "monthly", renewsOn: day(-40), seats: 5 })
    await client.ok("POST", "/subscriptions", { name: "Hosting", costCents: 120000, currency: "ZAR", cycle: "annual", renewsOn: day(5) })
    await client.ok("PUT", `/subscriptions/${id}/seats`, { memberIds: [memberId] })
    const { spend, attention } = await client.ok("GET", "/dashboard")
    expect(spend).toMatchObject({ monthlyCents: 30000, annualCents: 360000, unconverted: [] })
    expect(attention).toMatchObject([{ kind: "renewal", title: "Hosting" }])
    expect((await client.ok("GET", "/subscriptions")).subscriptions[0].memberIds).toEqual([memberId])
  })
})

describe("the daily job", () => {
  it("reminds the right people, once", async () => {
    const { client: owner } = await workspace()
    const person = await join(owner, "member")
    const item = await addItem(owner, { warrantyUntil: day(10) })
    await owner.ok("POST", "/equipment/checkout", { ids: [item], memberId: person.id, dueOn: day(1) })
    await person.client.ok("POST", "/notifications/read")
    await runDaily(env as Env)
    await runDaily(env as Env)
    const forMember = await person.client.ok<any[]>("GET", "/notifications")
    expect(forMember.filter((n) => n.kind === "due")).toHaveLength(1)
    const forOwner = await owner.ok<any[]>("GET", "/notifications")
    expect(forOwner.filter((n) => n.kind === "warranty")).toHaveLength(1)
    await runDaily(env as Env, new Date(Date.now() + 2 * 86_400_000))
    expect((await person.client.ok<any[]>("GET", "/notifications")).filter((n) => n.kind === "overdue")).toHaveLength(1)
    expect((await owner.ok<any[]>("GET", "/notifications")).filter((n) => n.kind === "overdue")).toHaveLength(1)
  })
})

describe("outside services", () => {
  it("fetches exchange rates, falling back to the second source", async () => {
    const rates = Object.fromEntries(["ZAR", "EUR", "GBP", "AUD", "CAD", "NZD", "CHF", "SEK", "NOK", "DKK", "PLN"].map((c, i) => [c, i + 2]))
    online.mockImplementation(async (url) => url.includes("frankfurter") ? Response.json({ rates }) : new Response("down", { status: 503 }))
    await runDaily(env as Env)
    const { client } = await workspace()
    const { fx } = await client.ok("GET", "/subscriptions")
    expect(fx.rates).toMatchObject({ USD: 1, ZAR: 2, EUR: 3 })
    expect(fx.updatedAt).toBeGreaterThan(0)
    await (env as Env).DB.exec("delete from fx_rates")
  })
  it("emails invitations when a key is set, with everything escaped", async () => {
    const { client } = await workspace("<b>Studio</b>")
    Object.assign(env, { RESEND_API_KEY: "test", EMAIL_FROM: "Keep <keep@example.com>" })
    try {
      online.mockImplementation(async () => Response.json({ data: [] }))
      const { id } = await client.ok("POST", "/people", { name: "Ann", email: `ann-${crypto.randomUUID()}@example.com` })
      expect((await client.ok("POST", `/people/${id}/invite`)).emailed).toBe(true)
      const [url, init] = online.mock.calls[0]!
      expect(url).toBe("https://api.resend.com/emails/batch")
      const [email] = JSON.parse(String(init!.body))
      expect(email.html).toContain("/invite/")
      expect(email.html).not.toContain("<b>Studio")
    } finally {
      Object.assign(env, { RESEND_API_KEY: undefined, EMAIL_FROM: undefined })
    }
  })
})

it("deletes a workspace and everything in it", async () => {
  const { client, orgId } = await workspace("Goodbye")
  await addItem(client)
  await client.fails(422, "DELETE", "/org", { name: "nope" })
  await client.ok("DELETE", "/org", { name: "Goodbye" })
  expect((await client.ok("GET", "/me")).org).toBeNull()
  const left = await (env as Env).DB.prepare("select count(*) n from equipment where org_id = ?").bind(orgId).first<{ n: number }>()
  expect(left!.n).toBe(0)
})
