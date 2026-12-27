import { useSyncExternalStore } from "react"

const media = (text: string) => {
  const query = matchMedia(text)
  const subscribe = (listener: () => void) => {
    query.addEventListener("change", listener)
    return () => query.removeEventListener("change", listener)
  }
  return () => useSyncExternalStore(subscribe, () => query.matches)
}

/** Right from the first render, so nothing is laid out for a desktop first and then again for a phone. */
export const useIsMobile = media("(max-width: 767px)")

/** A phone on its side. */
export const useIsSideways = media("(max-height: 480px) and (pointer: coarse)")
