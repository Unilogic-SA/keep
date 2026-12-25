import { useSyncExternalStore } from "react"

const query = matchMedia("(max-width: 767px)")
const subscribe = (listener: () => void) => {
  query.addEventListener("change", listener)
  return () => query.removeEventListener("change", listener)
}

/** Right from the first render, so nothing is laid out for a desktop first and then again for a phone. */
export const useIsMobile = () => useSyncExternalStore(subscribe, () => query.matches)
