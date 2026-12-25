/** RFC 4180 parsing, including quoted line breaks, and tolerant of semicolons and tabs from localised Excel. */
export function parseCsv(input: string): string[][] {
  const text = input.replace(/^\uFEFF/, "")
  const first = text.slice(0, text.search(/[\r\n]|$/))
  const delimiter = [",", ";", "\t"].reduce((best, d) => (first.split(d).length > first.split(best).length ? d : best), ",")
  const rows: string[][] = []
  let row: string[] = []
  let cell = ""
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!
    if (quoted) {
      if (ch !== '"') cell += ch
      else if (text[i + 1] === '"') { cell += '"'; i++ }
      else quoted = false
    } else if (ch === '"' && cell === "") quoted = true
    else if (ch === delimiter) { row.push(cell); cell = "" }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++
      row.push(cell)
      rows.push(row)
      row = []
      cell = ""
    } else cell += ch
  }
  row.push(cell)
  rows.push(row)
  return rows.map((r) => r.map((c) => c.trim())).filter((r) => r.some(Boolean))
}

const escape = (value: unknown) => {
  let s = value == null ? "" : String(value)
  // A cell that starts like a formula would run when the file is opened in Excel.
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(s)) s = `'${s}`
  return /[",\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s
}

export function downloadCsv(name: string, header: string[], rows: unknown[][]) {
  const csv = "\uFEFF" + [header, ...rows].map((r) => r.map(escape).join(",")).join("\r\n")
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }))
  const link = Object.assign(document.createElement("a"), { href: url, download: `${name}.csv` })
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
