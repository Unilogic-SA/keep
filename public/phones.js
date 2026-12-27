/* Throwaway: shows screens of the app side by side at phone size, does a few taps in each, and measures them. */
(() => {
const q = new URLSearchParams(location.search)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
// c=set.flag.flag/path~step~step!set/path...   sets: d demo, l long, m member, n new, o signed out. flags: dark, first, kb, safe, cam, off, tl (timeline), w320, h568, slow800
const NAMES = { d: "demo", l: "long", m: "member", n: "new", o: "out" }
const LISTS = {
  A: ["", "people", "people/{person}", "people/{person}?tab=history", "people/{person}/handover", "assets", "assets/{asset}", "assets/{out}", "assets/{loan}?tab=people", "bookings", "bookings?id={booking}", "kits", "labels?ids={asset}", "scan", "repairs", "requests", "requests/{req}", "subscriptions", "subscriptions?id={sub}", "reports", "activity", "settings", "settings/profile", "settings/security", "settings/appearance", "settings/workspaces", "settings/company", "settings/branding", "settings/assets", "settings/categories", "settings/locations", "settings/subscriptions", "s/{code}", "s/{ocode}", "s/{blank}"],
  O: ["login", "signup", "forgot", "reset?token=RESET", "invite/INVITE", "s/{pub}", "r/TRACK", "s/KEEP2026", "s/ABCDEFGHJ"],
  M: ["", "assets", "assets/{loan}", "bookings", "requests", "scan", "settings", "s/{lcode}", "s/{code}", "welcome"],
}
const cfg = { w: q.get("w")?.split(",").map(Number), h: +q.get("h") || undefined, z: +q.get("z") || undefined, audit: q.has("audit"), notes: q.has("notes"), cut: q.has("cut") }
const cache = {}
async function ids(set) {
  return (cache[set] ??= fetch(`/check/${set === "out" ? "demo" : set}.json`).then((r) => r.json()).then((d) => {
    const eq = d["/equipment"] || [], pick = (f) => (eq.find(f) || eq[0] || {}), last = (k) => k.split("/").pop()
    const asset = pick((e) => e.status === "available" && e.photoFileId), o = pick((e) => e.status === "out" && !e.dueOn), loan = pick((e) => e.dueOn)
    const people = Object.entries(d).filter(([k]) => k.startsWith("/people/")).sort((a, b) => (b[1].holding || 0) - (a[1].holding || 0)), reqs = Object.keys(d).filter((k) => k.startsWith("/requests/"))
    return { asset: asset.id, code: asset.code, out: o.id, ocode: o.code, loan: loan.id, lcode: loan.code, repair: pick((e) => e.status === "repair").id, person: people[0] && last(people[0][0]), nobody: people.length && last(people.at(-1)[0]),
      req: reqs.length && last(reqs.at(-1)), req0: reqs.length && last(reqs[0]), booking: d["/bookings"]?.[0]?.id, sub: d["/subscriptions"]?.subscriptions?.[0]?.id, blank: d["/tags/blank"]?.[0]?.code, pub: last(Object.keys(d).find((k) => k.startsWith("/public/tag/")) || "") }
  }))
}
async function parse(text) {
  const all = []
  for (const one of text.split("!")) {
    const at = one.indexOf("/"), [s, ...flags] = one.slice(0, at).split("."), [path, ...steps] = one.slice(at).split("~"), sc = { s: NAMES[s], do: steps }
    for (const f of flags) { const m = f.match(/^([a-z]+)(\d*)$/); if (m[1] === "tl") sc.ls = { bookings: "timeline" }; else sc[m[1]] = m[1] === "kb" ? +(m[2] || 336) : m[2] ? +m[2] : true }
    const set = await ids(sc.s)
    for (const p of path.startsWith("/@") ? LISTS[path.slice(2)] : [path.slice(1)]) all.push({ ...sc, p: "/" + p.replace(/\{(\w+)\}/g, (_, k) => set[k] || "x") })
  }
  return all
}
const row = document.getElementById("row"), out = document.getElementById("out")
const TAP = 'a[href],button,input:not([type=hidden]),textarea,select,[role=tab],[role=menuitem],[role=option],[role=checkbox],[role=switch],[role=radio],[role=combobox],summary,label[for]'
const shown = (el) => { const r = el.getBoundingClientRect(); if (r.width < 1 || r.height < 1) return false; const s = el.ownerDocument.defaultView.getComputedStyle(el); return s.visibility !== "hidden" && s.display !== "none" && s.opacity !== "0" }
const label = (el) => (el.getAttribute("aria-label") || el.placeholder || el.textContent || el.id || el.tagName).trim().replace(/\s+/g, " ").slice(0, 40)
function front(d) { const m = [...d.querySelectorAll('[role=dialog],[role=alertdialog],[role=menu],[role=listbox],[data-slot=popover-content]')].filter(shown); return m.length ? m.at(-1) : d }
function find(d, what) {
  if (/^[#.[]/.test(what)) return [...d.querySelectorAll(what)].filter(shown).at(0)
  for (const scope of [front(d), d]) {
    const list = [...scope.querySelectorAll(TAP + ",label")].filter(shown), low = what.toLowerCase()
    const hit = list.find((e) => label(e).toLowerCase() === low) || list.find((e) => label(e).toLowerCase().startsWith(low)) || list.find((e) => label(e).toLowerCase().includes(low))
    if (hit) return hit
  }
}
function press(el) {
  const w = el.ownerDocument.defaultView, r = el.getBoundingClientRect(), o = { bubbles: true, cancelable: true, composed: true, clientX: r.x + r.width / 2, clientY: r.y + r.height / 2, button: 0, view: w }
  el.scrollIntoView({ block: "nearest" })
  el.dispatchEvent(new w.PointerEvent("pointerdown", { ...o, pointerType: "touch", pointerId: 1, isPrimary: true })); el.dispatchEvent(new w.MouseEvent("mousedown", o))
  if (el.focus) el.focus()
  el.dispatchEvent(new w.PointerEvent("pointerup", { ...o, pointerType: "touch", pointerId: 1, isPrimary: true })); el.dispatchEvent(new w.MouseEvent("mouseup", o)); el.click()
}
async function step(f, s) {
  const d = f.contentDocument, [verb, ...rest] = s.split(":"), arg = rest.join(":")
  if (verb === "tap") { let el; for (let i = 0; i < 25 && !(el = find(d, arg)); i++) await sleep(100); if (!el) return `no "${arg}"`; press(el); await sleep(420) }
  if (verb === "type") { const el = d.activeElement, w = f.contentWindow; const P = el.tagName === "TEXTAREA" ? w.HTMLTextAreaElement : w.HTMLInputElement; if (!/INPUT|TEXTAREA/.test(el.tagName)) return "nothing to type in"; Object.getOwnPropertyDescriptor(P.prototype, "value").set.call(el, arg); el.dispatchEvent(new w.Event("input", { bubbles: true })); await sleep(250) }
  if (verb === "scroll") { const [sel, n] = arg.includes("|") ? arg.split("|") : ["", arg]; const el = sel ? d.querySelector(sel) : (d.querySelector("#main") || d.scrollingElement); el.scrollTop = n === "end" ? 1e6 : +n; await sleep(200) }
  if (verb === "wait") await sleep(+arg)
  if (verb === "back") { f.contentWindow.history.back(); await sleep(700) }
}
function measure(f) {
  const d = f.contentDocument, w = f.contentWindow, W = w.innerWidth, H = w.innerHeight, notes = [], scope = front(d), main = d.querySelector("#main")
  if (d.scrollingElement.scrollWidth > W + 1) notes.push(`PAGE WIDER: ${d.scrollingElement.scrollWidth}`)
  if (main && main.scrollWidth > main.clientWidth + 1) notes.push(`MAIN WIDER: ${main.scrollWidth}`)
  const scroller = (el) => { for (let p = el.parentElement; p; p = p.parentElement) { const s = w.getComputedStyle(p); if (/auto|scroll|hidden|clip/.test(s.overflowX) && p.id !== "main" && p !== d.body && p !== d.documentElement) return s.overflowX } return "" }
  const wide = new Set(), small = new Map(), cut = new Map(), tiny = new Set(), tall = new Set()
  for (const el of scope.querySelectorAll("*")) {
    if (el.closest("svg") && el.tagName !== "svg") continue
    if (!shown(el) || el.closest(".sr-only,[inert],[aria-hidden=true]")) continue
    const r = el.getBoundingClientRect(), s = w.getComputedStyle(el)
    if (s.clipPath !== "none" && r.width <= 1) continue
    if ((r.right > W + 1 || r.left < -1) && !scroller(el)) wide.add(`${el.tagName.toLowerCase()}[${label(el).slice(0, 24)}] ${Math.round(r.left)}..${Math.round(r.right)}`)
    if (el.matches(TAP) && !el.disabled) {
      const after = w.getComputedStyle(el, "::after"), grown = after.content !== "none" && after.position === "absolute"
      let bw = r.width, bh = r.height
      if (grown) { bw = Math.max(bw, parseFloat(after.width) || 0); bh = Math.max(bh, parseFloat(after.height) || 0) }
      const wrap = el.matches("input,button[role=checkbox],button[role=switch]") && el.closest("label"); if (wrap) { const x = wrap.getBoundingClientRect(); bw = Math.max(bw, x.width); bh = Math.max(bh, x.height) }
      if (el.tagName !== "LABEL" && (bw < 36 || bh < 36)) small.set(`${label(el).slice(0, 26)} ${Math.round(bw)}x${Math.round(bh)}`, 1)
      if (el.matches("[data-slot=button]") && r.height > 60) tall.add(label(el))
    }
    if (s.textOverflow === "ellipsis" && el.scrollWidth > el.clientWidth + 1) cut.set(`${el.textContent.trim().slice(0, 30)} (${el.clientWidth}/${el.scrollWidth})`, 1)
    if ([...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && parseFloat(s.fontSize) < 11) tiny.add(`${label(el).slice(0, 20)} ${s.fontSize}`)
    if (el.matches("input:not([type=checkbox]):not([type=radio]):not([type=color]):not([type=file]),textarea,select") && parseFloat(s.fontSize) < 16) notes.push(`ZOOMS: ${label(el)}`)
  }
  if (wide.size) notes.push("OFF SIDE: " + [...wide].slice(0, 6).join(" | "))
  if (small.size) notes.push("SMALL: " + [...small.keys()].slice(0, 14).join(" | "))
  if (cfg.cut && cut.size) notes.push("CUT: " + [...cut.keys()].slice(0, 10).join(" | "))
  if (tiny.size) notes.push("TINY: " + [...tiny].slice(0, 5).join(" | "))
  if (tall.size) notes.push("TALL BUTTON: " + [...tall].join(" | "))
  if (main && scope === d) notes.push(`h ${main.scrollHeight}/${main.clientHeight}`)
  return notes
}
async function phone(sc, w, h, scale, keep) {
  const box = document.createElement("div"); box.className = "p"; box.style.cssText = `width:${w * scale}px;height:${h * scale}px`
  const f = document.createElement("object"); f.type = "text/html"; f.width = w; f.height = h; f.style.cssText = `width:${w}px;height:${h}px;transform:scale(${scale});transform-origin:0 0`
  f.name = JSON.stringify({ set: sc.s, dark: sc.dark, slow: sc.slow, ls: sc.ls, first: sc.first, kb: sc.kb, safe: sc.safe, cam: sc.cam, off: sc.off, n: Math.random() })
  const k = document.createElement("div"); k.className = "kb"; k.textContent = "keyboard"; k.style.height = `${(sc.kb || 0) * scale - 21}px`
  const wrap = document.createElement("div"); wrap.setAttribute("aria-hidden", "true"); const pre = document.createElement("pre"); pre.style.width = `${w * scale - 8}px`
  addEventListener("message", (e) => { if (e.source === f.contentWindow && e.data) k.style.display = e.data.kb ? "block" : "none" })
  box.append(f, k); wrap.append(box); if (cfg.notes) wrap.append(pre); row.append(wrap)
  await new Promise((r) => { f.onload = r; f.data = sc.p })
  for (let i = 0; i < 60 && !(f.contentDocument.querySelector("#root")?.children.length && !f.contentDocument.querySelector('[aria-label=Loading]')); i++) await sleep(100)
  await sleep(sc.slow ? 150 : 450)
  const errs = []
  for (const s of sc.do || []) { const e = await step(f, s).catch((x) => String(x)); if (e) errs.push(e) }
  const notes = [...errs.map((e) => "STEP: " + e), ...measure(f)]
  pre.textContent = notes.join("\n")
  if (!keep) wrap.remove()
  return notes
}
;(async () => {
  const ws = cfg.w || [375], h = cfg.h || 812, scale = cfg.z || 1, scenes = (await parse(q.get("c") || "d/")).slice(+q.get("from") || 0, (+q.get("from") || 0) + (+q.get("n") || 999))
  if (cfg.audit) {
    // Every scene at every width, a few at a time; only what's wrong is written down.
    const jobs = scenes.flatMap((s) => ws.map((w) => [s, w])); let i = 0
    await Promise.all(Array.from({ length: 5 }, async () => { while (i < jobs.length) { const [s, w] = jobs[i++]; const n = await phone(s, w, w < 350 ? 568 : h, 0.25, false); const t = n.filter((x) => !/^h /.test(x)); if (t.length) out.textContent += `${s.p} ${(s.do || []).join(">")} ${s.s || "demo"} @${w}\n   ${t.join("\n   ")}\n` } }))
  } else await Promise.all(scenes.flatMap((s) => (s.w ? [s.w] : ws).map((w) => phone(s, w, s.h || h, scale, true))))
  document.title = "done"; out.textContent += "\nZZREADY"
})()
})()
