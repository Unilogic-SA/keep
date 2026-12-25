import { encode } from "uqr"

export const scanUrl = (code: string) => `${location.origin}/s/${code}`

/**
 * An SVG path of the QR modules. The address goes in capitals (hosts and Keep's
 * routes ignore case) because that lets QR use its compact alphanumeric mode,
 * which makes bigger squares that still scan on a tiny label.
 */
export function qrPath(text: string, ecc: "L" | "M" | "Q" = "M"): { size: number; path: string } {
  const { data, size } = encode(text.toUpperCase(), { ecc, border: 0 })
  let path = ""
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (!data[y]![x]) continue
      let run = 1
      while (x + run < size && data[y]![x + run]) run++
      path += `M${x} ${y}h${run}v1h-${run}z`
      x += run - 1
    }
  }
  return { size, path }
}
