// Only on this throwaway branch: answers the API from made-up data, so every screen can be looked at without an account.
const asked = new URLSearchParams(location.search).get("chk")
if (asked) { sessionStorage.setItem("chk", asked); if (asked === "new") sessionStorage.setItem("keep.first-visit", "1") }
const real = window.fetch.bind(window)
let data: Promise<Record<string, unknown>> | undefined
const load = () => (data ??= real(`/check/${sessionStorage.getItem("chk") ?? "demo"}.json`).then((r) => r.json()))
window.__me = undefined
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } })
window.fetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : String(input), location.origin)
  if (!url.pathname.startsWith("/api/") || url.pathname.startsWith("/api/public")) return real(input, init)
  const path = url.pathname.slice(4), all = await load()
  if ((init?.method ?? "GET") === "GET") return path in all ? reply(all[path]) : reply({ error: "Not in the made-up data" }, 404)
  if (path.startsWith("/equipment/conflicts")) return reply([])
  if (path === "/equipment") { sessionStorage.setItem("chk", "new1"); data = undefined; return reply({ ids: [((await load())["/equipment"] as { id: string }[])[0]!.id] }) }
  return reply({ ok: true, id: "x" })
}

if (new URLSearchParams(location.search).get("slow")) sessionStorage.setItem("slow", "1")
if (sessionStorage.getItem("slow")) {
  const slow = () => { for (const a of document.getAnimations()) if (a.playbackRate === 1) a.updatePlaybackRate(0.05); requestAnimationFrame(slow) }
  slow()
}
export {}
