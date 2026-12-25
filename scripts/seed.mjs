// Fills a local workspace with a believable agency, through the same API the app uses.
//   pnpm dev          (in one terminal)
//   pnpm seed         (in another), then sign in as demo@keep.test / keep-demo-2026
import { stretchPassword } from "../shared/password.ts"

const BASE = process.argv[2] ?? "http://localhost:8787"
const EMAIL = "demo@keep.test"
const PASSWORD = "keep-demo-2026"
let cookie = ""

async function api(method, path, body) {
  const response = await fetch(`${BASE}/api${path}`, {
    method, headers: { origin: BASE, ...(cookie ? { cookie } : {}), ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined,
  })
  const set = response.headers.get("set-cookie")
  if (set) cookie = set.split(";")[0]
  const data = await response.json().catch(() => null)
  if (!response.ok) throw new Error(`${method} ${path}: ${response.status} ${JSON.stringify(data)}`)
  return data
}
const day = (offset) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10)

await api("POST", "/auth/signup", { name: "Thandi Mokoena", email: EMAIL, password: await stretchPassword(EMAIL, PASSWORD), workspace: "Northlight Studio", currency: "ZAR", timezone: "Africa/Johannesburg" })
const { categories } = await api("GET", "/catalog")
const category = (kind, start) => categories.find((c) => c.kind === kind && c.name.toLowerCase().startsWith(start.toLowerCase()))?.id ?? categories.find((c) => c.kind === kind).id
const location = {}
for (const name of ["Studio", "Edit suite", "Store room", "Cape Town office"]) location[name] = (await api("POST", "/org/locations", { name })).id

const people = {}
for (const [name, title, team, role, started] of [
  ["Sipho Dlamini", "Director of photography", "Production", "manager", 1900], ["Lerato Nkosi", "Producer", "Production", "member", 1240], ["Jason Pillay", "Editor", "Post", "member", 860],
  ["Amahle Zulu", "Art director", "Creative", "member", 1480], ["Chris van Wyk", "Studio manager", "Operations", "admin", 2300], ["Naledi Khumalo", "Designer", "Creative", "member", 410], ["Marco Rossi", "Freelance sound", "Freelancers", "member", 190],
  ["Zanele Mthembu", "Account director", "Client service", "member", 1650], ["Pieter Botha", "Colourist", "Post", "member", 700], ["Aisha Patel", "Copywriter", "Creative", "member", 330], ["Daniel Kruger", "Junior designer", "Creative", "member", 9],
]) {
  const first = name.split(" ")[0]
  people[first] = (await api("POST", "/people", { name, title, team, role, email: `${first.toLowerCase()}@keep.test`, phone: `082 555 01${String(10 + Object.keys(people).length)}`, startedOn: day(-started) })).id
}

const item = {}
const add = async (name, brand, model, cat, place, price, bought, extra = {}) => {
  const { quantity = 1, ...rest } = extra
  item[name] = (await api("POST", "/equipment", { name, brand, model, categoryId: category("equipment", cat), locationId: location[place], priceCents: price * 100, purchasedOn: day(-bought), quantity, ...rest })).ids
}
await add("Sony FX3", "Sony", "ILME-FX3", "Cam", "Studio", 74999, 420, { quantity: 2, warrantyUntil: day(12), serviceIntervalMonths: 12, nextServiceOn: day(6) })
await add("Sony A7 IV", "Sony", "ILCE-7M4", "Cam", "Studio", 46999, 610, { serial: "S01-4471902" })
await add("24-70mm f/2.8 GM II", "Sony", "SEL2470GM2", "Lens", "Studio", 41999, 420)
await add("70-200mm f/2.8 GM II", "Sony", "SEL70200GM2", "Lens", "Studio", 52999, 420)
await add("Aputure 600d Pro", "Aputure", "LS 600d Pro", "Light", "Store room", 34500, 700, { quantity: 2 })
await add("Nanlite PavoTube II", "Nanlite", "30X", "Light", "Store room", 9800, 300, { quantity: 4 })
await add("Rode Wireless Pro", "Rode", "WIPRO", "Audio", "Studio", 8499, 200, { quantity: 2 })
await add("Sennheiser MKH 416", "Sennheiser", "MKH 416", "Audio", "Studio", 19999, 900)
await add("DJI Mavic 3 Pro", "DJI", "Mavic 3 Pro", "Cam", "Store room", 44999, 380, { nextServiceOn: day(-4) })
await add("DJI RS 4 Pro", "DJI", "RS 4 Pro", "Cam", "Studio", 17999, 210)
await add('MacBook Pro 16"', "Apple", "M4 Max", "Computers", "Edit suite", 82999, 160, { quantity: 4 })
await add("MacBook Air", "Apple", "M3", "Computers", "Cape Town office", 27999, 500, { quantity: 6 })
await add("Studio Display", "Apple", "A2525", "Displays", "Edit suite", 34999, 500, { quantity: 4 })
await add("LG UltraFine 32", "LG", "32UN880", "Displays", "Cape Town office", 15999, 800, { quantity: 2 })
await add("Samsung T7 Shield 4TB", "Samsung", "MU-PE4T0", "Storage", "Edit suite", 6499, 250, { quantity: 6 })
await add("iPad Pro", "Apple", "M4 13-inch", "Phones", "Studio", 32999, 220)
await add("iPhone 17", "Apple", "A3258", "Phones", "Store room", 21999, 95, { quantity: 6 })
await add("Wacom Intuos Pro", "Wacom", "PTK-870", "Other", "Store room", 8999, 640, { quantity: 2 })
await add("Sony WH-1000XM6", "Sony", "WH1000XM6", "Audio", "Store room", 8499, 130, { quantity: 4 })
await add("Epson P900", "Epson", "SC-P900", "Other", "Studio", 28999, 1100)

const checkout = (ids, who, due, project) => api("POST", "/equipment/checkout", { ids, memberId: people[who], dueOn: due === null ? null : day(due), project, note: "" })
// What people have with them for good.
const pro = item['MacBook Pro 16"'], air = item["MacBook Air"], screen = item["Studio Display"], phone = item["iPhone 17"], cans = item["Sony WH-1000XM6"], ssd = item["Samsung T7 Shield 4TB"]
for (const [who, ids] of Object.entries({
  Jason: [pro[0], screen[0], cans[0], ssd[2]], Sipho: [pro[1], phone[0], ssd[3]], Pieter: [pro[2], screen[1], cans[1]], Naledi: [air[0], screen[2], item["Wacom Intuos Pro"][0]], Amahle: [air[1], item["Wacom Intuos Pro"][1], phone[1]],
  Zanele: [air[2], phone[2]], Lerato: [air[3], phone[3]], Chris: [air[4], phone[4], item["LG UltraFine 32"][0]], Aisha: [air[5], cans[2]],
})) await checkout(ids, who, null)
// And what they've only borrowed.
await checkout([item["Sony A7 IV"][0], item["Rode Wireless Pro"][0]], "Lerato", 3, "Harvest campaign")
await checkout([item["Samsung T7 Shield 4TB"][0], item["Samsung T7 Shield 4TB"][1]], "Jason", 9, "Harvest campaign")
const me = (await api("GET", "/me")).member.id
await api("POST", "/equipment/checkout", { ids: [item["iPad Pro"][0]], memberId: me, dueOn: day(1), project: "Client pitch", note: "" })

await api("POST", "/kits", { name: "Interview kit", notes: "Black Pelican case, top shelf", equipmentIds: [item["Sony FX3"][0], item["24-70mm f/2.8 GM II"][0], item["Rode Wireless Pro"][1], item["Nanlite PavoTube II"][0], item["Nanlite PavoTube II"][1]] })
await api("POST", "/kits", { name: "Drone kit", notes: "", equipmentIds: [item["DJI Mavic 3 Pro"][0]] })

const book = (title, who, from, to, ids) => api("POST", "/bookings", { title, memberId: people[who], startsOn: day(from), endsOn: day(to), notes: "", equipmentIds: ids.flat() })
await book("Winery interviews", "Sipho", 2, 4, [item["Sony FX3"][0], item["24-70mm f/2.8 GM II"], item["Nanlite PavoTube II"].slice(0, 2)])
await book("Product stills", "Amahle", 5, 6, [item["Aputure 600d Pro"], item["70-200mm f/2.8 GM II"]])
await book("Coastline aerials", "Lerato", 8, 11, [item["DJI Mavic 3 Pro"], item["DJI RS 4 Pro"]])
await book("Year-end film", "Sipho", 13, 18, [item["Sony FX3"], item["Sennheiser MKH 416"], item["Aputure 600d Pro"][0]])

await api("POST", "/maintenance", { equipmentId: item["Epson P900"][0], title: "Replace the print head", vendor: "Kemtek Service Centre", dueOn: day(5), costCents: 420000, notes: "", start: true })
await api("POST", "/maintenance", { equipmentId: item["DJI Mavic 3 Pro"][0], title: "Yearly check and firmware", vendor: "", dueOn: day(20), costCents: null, notes: "", start: false })
await api("POST", "/equipment/bulk", { ids: [item["Samsung T7 Shield 4TB"][5]], status: "lost" })

const plan = (name, cat, cost, currency, cycle, renews, extra = {}) => api("POST", "/subscriptions", { name, categoryId: category("subscription", cat), costCents: Math.round(cost * 100), currency, cycle, renewsOn: day(renews), ownerId: me, ...extra })
const plans = [
  await plan("Adobe Creative Cloud", "Design", 24600, "ZAR", "annual", 11, { seats: 6, url: "https://adobe.com", paymentMethod: "Company card ending 4021" }),
  await plan("Figma", "Design", 2400, "ZAR", "monthly", 8, { seats: 5, team: "Creative", url: "https://figma.com" }),
  await plan("Frame.io", "Video", 1350, "ZAR", "monthly", 19, { team: "Post" }),
  await plan("Google Workspace", "Prod", 2240, "ZAR", "monthly", 3, { seats: 8 }),
  await plan("Artlist", "Stock", 5400, "ZAR", "annual", 140),
  await plan("Slack", "Prod", 1180, "ZAR", "monthly", 14),
  await plan("Epidemic Sound", "Stock", 980, "ZAR", "quarterly", 40, { autoRenew: false }),
  await plan("Milanote", "Prod", 240, "ZAR", "monthly", 4, { status: "trial" }),
]
await api("PUT", `/subscriptions/${plans[0].id}/seats`, { memberIds: [people.Jason, people.Amahle, people.Naledi, people.Sipho] })
await api("PUT", `/subscriptions/${plans[1].id}/seats`, { memberIds: [people.Amahle, people.Naledi, people.Chris] })

await api("POST", "/requests", { type: "issue", title: "HDMI port on the FX3 is loose", body: "Cuts out when the monitor cable moves. It held for the last shoot with some tape.", priority: "high", equipmentId: item["Sony FX3"][1] })
await api("POST", "/requests", { type: "purchase", title: "Four more NP-FZ100 batteries", body: "We ran out twice last week.", priority: "normal" })
const codeOf = async (id) => (await api("GET", `/equipment/${id}`)).code
await api("PATCH", "/org", { settings: {
  legalName: "Northlight Studio (Pty) Ltd", registration: "2016/284417/07", phone: "021 555 0100", email: "hello@northlight.example", website: "https://northlight.example", address: "3rd Floor, 41 Bree Street\nCape Town 8001",
  publicRequests: true, selfCheckout: true, foundMessage: "Found this? Thank you! Give us a call and we'll come and get it.", renewalNoticeDays: 14, fxOverrides: {},
} })
const code = await codeOf(item["Aputure 600d Pro"][0])
const form = new FormData()
form.set("request", JSON.stringify({ type: "issue", title: "Fan is rattling", body: "Started after about an hour on full.", name: "Marco Rossi", email: "" }))
await fetch(`${BASE}/api/public/tag/${code}/requests`, { method: "POST", headers: { origin: BASE }, body: form })

console.log(`Ready. Sign in as ${EMAIL} with ${PASSWORD}. A label to try: /s/${code}`)
