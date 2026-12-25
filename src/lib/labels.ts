/** Physical label stock. Everything is in millimetres. */
export type Stock = {
  id: string; name: string; group: "Sheets, A4" | "Sheets, US Letter" | "Label printers"
  page: [w: number, h: number]; label: [w: number, h: number]; cols: number; rows: number
  /** Distance to the first label from the page's top left, and between labels. */
  margin: [x: number, y: number]; gap: [x: number, y: number]
}
const A4: [number, number] = [210, 297]
const LETTER: [number, number] = [215.9, 279.4]
const roll = (id: string, name: string, w: number, h: number): Stock => ({ id, name, group: "Label printers", page: [w, h], label: [w, h], cols: 1, rows: 1, margin: [0, 0], gap: [0, 0] })

export const STOCK: Stock[] = [
  { id: "l7651", name: "65 per sheet, 38 × 21 mm (Avery L7651)", group: "Sheets, A4", page: A4, label: [38.1, 21.2], cols: 5, rows: 13, margin: [4.75, 10.7], gap: [2.5, 0] },
  { id: "l7159", name: "24 per sheet, 64 × 34 mm (Avery L7159)", group: "Sheets, A4", page: A4, label: [63.5, 33.9], cols: 3, rows: 8, margin: [7.25, 12.9], gap: [2.5, 0] },
  { id: "l7160", name: "21 per sheet, 64 × 38 mm (Avery L7160)", group: "Sheets, A4", page: A4, label: [63.5, 38.1], cols: 3, rows: 7, margin: [7.25, 15.15], gap: [2.5, 0] },
  { id: "l7163", name: "14 per sheet, 99 × 38 mm (Avery L7163)", group: "Sheets, A4", page: A4, label: [99.1, 38.1], cols: 2, rows: 7, margin: [4.65, 15.15], gap: [2.5, 0] },
  { id: "a4-cut", name: "Plain paper to cut out, 40 per sheet", group: "Sheets, A4", page: A4, label: [47.5, 27], cols: 4, rows: 10, margin: [10, 13.5], gap: [0, 0] },
  { id: "5167", name: "80 per sheet, 1¾ × ½ in (Avery 5167)", group: "Sheets, US Letter", page: LETTER, label: [44.45, 12.7], cols: 4, rows: 20, margin: [7.62, 12.7], gap: [7.62, 0] },
  { id: "5160", name: "30 per sheet, 2⅝ × 1 in (Avery 5160)", group: "Sheets, US Letter", page: LETTER, label: [66.675, 25.4], cols: 3, rows: 10, margin: [4.7625, 12.7], gap: [3.175, 0] },
  { id: "5163", name: "10 per sheet, 4 × 2 in (Avery 5163)", group: "Sheets, US Letter", page: LETTER, label: [101.6, 50.8], cols: 2, rows: 5, margin: [3.97, 12.7], gap: [4.7625, 0] },
  roll("r-62x29", "62 × 29 mm (Brother DK-11209)", 62, 29),
  roll("r-57x32", "57 × 32 mm (Dymo 11354)", 57, 32),
  roll("r-54x25", "54 × 25 mm (Dymo 11352)", 54, 25),
  roll("r-50x25", "50 × 25 mm (Zebra and others)", 50, 25),
  roll("r-40x30", "40 × 30 mm (Niimbot and others)", 40, 30),
  roll("r-25x25", "25 × 25 mm square, code only", 25, 25),
]

export type LabelData = { key: string; code: string; name?: string; tag?: string }
