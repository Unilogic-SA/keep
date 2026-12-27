/**
 * An iPhone lays its keyboard over the page without telling the page, so anything held to the bottom ends up behind it.
 * While it's up, `--kb` is how much it covers, `--room` is what's left to see, and the `keys:` variant applies. Browsers that shrink the page by themselves never set either.
 */
const view = window.visualViewport
const root = document.documentElement

function fit() {
  if (!view) return
  const up = view.scale < 1.02 && window.innerHeight - view.height > 120
  root.toggleAttribute("data-keys", up)
  if (!up) { root.style.removeProperty("--kb"); root.style.removeProperty("--room"); return }
  root.style.setProperty("--kb", `${Math.max(0, Math.round(window.innerHeight - view.height - view.offsetTop))}px`)
  root.style.setProperty("--room", `${Math.round(view.height)}px`)
}

view?.addEventListener("resize", () => {
  fit()
  // The sheet just got shorter, so bring the field being typed in back into view.
  const field = document.activeElement
  if (root.style.getPropertyValue("--kb") && field?.matches("input,textarea") && field.closest("[role=dialog]")) requestAnimationFrame(() => (field.closest("[data-slot=field]") ?? field).scrollIntoView({ block: "nearest" }))
})
view?.addEventListener("scroll", fit)

/** Whether there's likely a real keyboard. On a touch screen, putting the cursor in a field covers half of what just opened. */
export const hasKeys = !matchMedia("(pointer: coarse)").matches
