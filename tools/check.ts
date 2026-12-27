// Only on this throwaway branch: answers the API from made-up data, so every screen can be looked at at phone size
// without an account. Each frame of /phones carries its own settings in its name.
type Opts = { set?: string; dark?: boolean; slow?: number; ls?: Record<string, unknown>; first?: boolean; kb?: number; safe?: boolean; cam?: boolean; off?: boolean; cur?: string }
const opts: Opts = (() => { try { return JSON.parse(window.name) as Opts } catch { return {} } })()
const set = opts.set ?? "demo"
const mem = new Map<string, string>(Object.entries(opts.ls ?? {}).map(([k, v]) => [`keep.${k}`, JSON.stringify(v)]))
if (opts.dark) mem.set("keep.theme", "dark")
document.documentElement.classList.toggle("dark", Boolean(opts.dark))
Storage.prototype.getItem = function (k: string) { return mem.get(k) ?? null }
Storage.prototype.setItem = function (k: string, v: string) { mem.set(k, String(v)) }
Storage.prototype.removeItem = function (k: string) { mem.delete(k) }
if (opts.first) mem.set("keep.first-visit", "1")
if (opts.safe) { document.documentElement.style.setProperty("--sa-bottom", "34px"); if (innerWidth > innerHeight) for (const s of ["left","right"]) document.documentElement.style.setProperty("--sa-"+s, "59px") }
// freeze: "5 min. ago" should read the same in two pictures.
const startedAt = performance.now()
Date.now = () => 1798380000000 + performance.now() - startedAt
// The browser this runs in has a mouse, so say it doesn't.
const realMedia = window.matchMedia.bind(window)
window.matchMedia = (q: string) => realMedia(q.replace("(pointer: coarse)", "(max-width: 1023px)"))
if (opts.kb) {
  // What an iPhone reports while its keyboard is up: the page keeps its size, only the visible part shrinks.
  const vv = new EventTarget() as EventTarget & Record<string, number>
  Object.assign(vv, { height: innerHeight, width: innerWidth, offsetTop: 0, offsetLeft: 0, pageTop: 0, pageLeft: 0, scale: 1 })
  Object.defineProperty(window, "visualViewport", { value: vv, configurable: true })
  const field = (el: Element | null) => Boolean(el && /^(INPUT|TEXTAREA)$/.test(el.tagName) && !/checkbox|radio|color|file/.test((el as HTMLInputElement).type))
  let was = false
  setInterval(() => { const up = field(document.activeElement) || (was && document.activeElement === document.body); if (up === was) return; was = up; vv.height = innerHeight - (up ? opts.kb! : 0); vv.dispatchEvent(new Event("resize")); parent.postMessage({ kb: up, name: window.name }, "*") }, 60)
}
if (opts.cam) {
  Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: { getUserMedia: async () => {
    const c = document.createElement("canvas"); c.width = 1280; c.height = 720
    const x = c.getContext("2d")!
    const draw = () => { const g = x.createLinearGradient(0, 0, 1280, 720); g.addColorStop(0, "#6b5b4b"); g.addColorStop(1, "#2b2b33"); x.fillStyle = g; x.fillRect(0, 0, 1280, 720); x.fillStyle = "#ddd"; x.fillRect(540, 260, 200, 200); requestAnimationFrame(draw) }
    draw()
    return c.captureStream(10)
  } } })
}
if (innerWidth < 1024) { const st = document.createElement("style"); st.textContent = "*{scrollbar-width:none!important}"; document.head.append(st) }
const real = window.fetch.bind(window)
let data: Promise<Record<string, unknown>> | undefined
const file = (n: string) => real(`/check/${n}.json`).then((r) => r.json() as Promise<Record<string, unknown>>)
const load = () => (data ??= set === "out" ? file("demo") : file(set))
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } })
window.fetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : String(input), location.origin)
  if (!url.pathname.startsWith("/api/")) return real(input, init)
  if (opts.slow) await new Promise((r) => setTimeout(r, opts.slow))
  if (opts.off) throw new TypeError("offline")
  const path = url.pathname.slice(4), all = await load()
  if ((init?.method ?? "GET") === "GET") {
    if (path === "/me" && set === "out") return reply({ error: "Sign in" }, 401)
    if (path in all) return reply(all[path])
    const demo = await file("demo")
    return path in demo && /^\/(public|auth)/.test(path) ? reply(demo[path]) : reply({ error: "That doesn't exist, or it was deleted." }, 404)
  }
  if (path.startsWith("/equipment/conflicts")) return reply([])
  if (/^\/public\/tag\/.*\/requests/.test(path)) return reply({ number: 7, trackToken: "TRACK" }, 201)
  if (path === "/auth/forgot") return reply({ emailEnabled: false })
  if (/\/(invite|reset-link)$/.test(path)) return reply({ url: `${location.origin}/invite/3f9c1d7a5b2e4860a1c3d5e7f9b1d3f5`, emailed: false })
  if (path === "/auth/login") return reply({ error: "That email and password don't match. Check them and try again." }, 401)
  if (path === "/equipment") return reply({ ids: [((await load())["/equipment"] as { id: string }[])[0]?.id ?? "x"] })
  return reply({ ok: true, id: "x", number: 9 })
}
// The script in index.html already asked the real API who's signed in. Ask the made-up one instead.
window.__me = /^\/(login|signup|forgot|reset|r)(\/|$)/i.test(location.pathname) ? undefined : window.fetch("/api/me")
// Photos: pictures are asked for by <img>, not fetch.
const swap = () => { for (const i of document.querySelectorAll<HTMLImageElement>('img[src^="/api/"]')) i.src = `/check/photo${(i.getAttribute("src")!.match(/photo(\d)/)?.[1] ?? "1")}.svg` }
new MutationObserver(swap).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ["src"] })
export {}
