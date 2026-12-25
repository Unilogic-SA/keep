import { formatCode } from "@shared/domain"
import { QrCode } from "@/components/brand"
import type { LabelData, Stock } from "@/lib/labels"
import { scanUrl } from "@/lib/qr"

export type LabelStyle = { showName: boolean; showWorkspace: boolean; message: string }

/**
 * One label at its true size. Type scales with the stock, so the same design works
 * from a half-inch strip to a shipping label. Colours are fixed: this is ink on paper.
 */
export function Label({ data, size: [w, h], workspace, style }: { data: LabelData; size: [number, number]; workspace: string; style: LabelStyle }) {
  const pad = Math.max(1.2, Math.min(w, h) * 0.07)
  const wide = w / h > 1.25
  const qr = wide ? h - pad * 2 : Math.min(w, h) - pad * 2
  const base = Math.max(1.55, Math.min(h * 0.115, (w - qr) * 0.105, 4))
  const code = <QrCode text={scanUrl(data.code)} ecc={h < 15 ? "L" : "M"} />
  if (!wide) return <div style={{ width: `${w}mm`, height: `${h}mm`, padding: `${pad}mm`, display: "grid", placeContent: "center", color: "#000", background: "#fff" }}><div style={{ width: `${qr}mm`, height: `${qr}mm` }}>{code}</div></div>
  const lines = Math.max(1, Math.floor((h - pad * 2 - base * (style.showWorkspace ? 1.3 : 0) - base * 1.5 - (style.message && h > 20 ? base * 1.9 : 0)) / (base * 1.35)))
  return (
    <div style={{ width: `${w}mm`, height: `${h}mm`, padding: `${pad}mm`, display: "flex", gap: `${pad * 1.15}mm`, color: "#000", background: "#fff", overflow: "hidden", fontFamily: "'Geist Variable', sans-serif" }}>
      <div style={{ width: `${qr}mm`, height: `${qr}mm`, flexShrink: 0 }}>{code}</div>
      <div style={{ minWidth: 0, flex: 1, display: "flex", flexDirection: "column", justifyContent: "center", lineHeight: 1.2 }}>
        {style.showWorkspace && <div style={{ fontSize: `${base * 0.82}mm`, fontWeight: 500, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", marginBottom: `${base * 0.25}mm` }}>{workspace}</div>}
        {style.showName && data.name && <div style={{ fontSize: `${base * 1.12}mm`, fontWeight: 650, display: "-webkit-box", WebkitBoxOrient: "vertical", WebkitLineClamp: Math.min(lines, 3), overflow: "hidden", overflowWrap: "anywhere" }}>{data.name}</div>}
        <div style={{ fontFamily: "'Geist Mono Variable', monospace", fontSize: `${base}mm`, fontWeight: 600, whiteSpace: "nowrap", marginTop: `${base * 0.3}mm` }}>{data.tag ?? formatCode(data.code)}</div>
        {style.message && h > 20 && <div style={{ fontSize: `${base * 0.72}mm`, marginTop: `${base * 0.35}mm`, display: "-webkit-box", WebkitBoxOrient: "vertical", WebkitLineClamp: 2, overflow: "hidden" }}>{style.message}</div>}
      </div>
    </div>
  )
}

export function Sheet({ stock, slots, workspace, style, nudge = [0, 0], outlines }: { stock: Stock; slots: (LabelData | null)[]; workspace: string; style: LabelStyle; nudge?: [number, number]; outlines?: boolean }) {
  const cut = stock.id === "a4-cut"
  return (
    <div className="label-sheet" style={{ position: "relative", width: `${stock.page[0]}mm`, height: `${stock.page[1]}mm`, background: "#fff", overflow: "hidden" }}>
      {slots.map((data, i) => {
        const x = stock.margin[0] + (i % stock.cols) * (stock.label[0] + stock.gap[0]) + nudge[0]
        const y = stock.margin[1] + Math.floor(i / stock.cols) * (stock.label[1] + stock.gap[1]) + nudge[1]
        return (
          <div key={i} style={{ position: "absolute", left: `${x}mm`, top: `${y}mm`, width: `${stock.label[0]}mm`, height: `${stock.label[1]}mm`, ...(cut && data ? { outline: "0.2mm dashed #aaa" } : outlines ? { outline: "0.2mm solid #e3e6ec", borderRadius: "1.5mm" } : {}) }}>
            {data && <Label data={data} size={stock.label} workspace={workspace} style={style} />}
          </div>
        )
      })}
    </div>
  )
}
