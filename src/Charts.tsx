// Gráficos sencillos en SVG (sin librerías): barras agrupadas y líneas.
import { useState } from "react";
import { eur } from "./model";
export type Serie = { name: string; values: (number | null)[]; color: string; dashed?: boolean };
const W = 360, P = 40, nice = (v: number) => { const a = Math.abs(v); const p = Math.pow(10, Math.floor(Math.log10(a || 1))); const f = a / p; return Math.sign(v) * (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p; };
const short = (n: number) => { const a = Math.abs(n); return (n < 0 ? "−" : "") + (a >= 1e6 ? (a / 1e6).toFixed(1).replace(".", ",") + " M" : a >= 1e4 ? Math.round(a / 1e3) + " k" : a >= 1e3 ? (a / 1e3).toFixed(1).replace(".", ",") + " k" : String(Math.round(a))); };
const ejes = (labels: string[], series: Serie[], H: number, ajustar = false) => {
  const vs = series.flatMap(s => s.values).filter((v): v is number => v !== null);
  let max = nice(Math.max(...vs, 1)), min = Math.min(0, nice(Math.min(...vs, 0)));
  if (ajustar && vs.length) { // eje ajustado a los datos (si todo es positivo no hace falta llegar a 0): así se ven las variaciones
    const lo = Math.min(...vs), hi = Math.max(...vs), pad = Math.max((hi - lo) * 0.15, Math.abs(hi) * 0.02, 1), paso = Math.abs(nice((hi - lo + 2 * pad) / 3)) || 1;
    if (lo > 0 || hi < 0) { min = Math.floor((lo - pad) / paso) * paso; max = Math.ceil((hi + pad) / paso) * paso; if (lo > 0) min = Math.max(0, min); }
  }
  const Y = (v: number) => H - 26 - (v - min) / (max - min || 1) * (H - 44);
  const paso = Math.max(1, Math.ceil(labels.length / 5)), ticks = labels.map((l, i) => [l, i] as const).filter(([, i]) => i % paso === 0 || i === labels.length - 1);
  return { max, min, Y, ticks };
};
/** Franjas invisibles encima del gráfico: al tocar una se ven debajo las cifras de ese punto. */
const Zonas = ({ n, x, ancho, H, sel, set }: { n: number; x: (i: number) => number; ancho: number; H: number; sel: number | null; set: (i: number | null) => void }) => <>{sel !== null && sel < n && <rect x={x(sel)} y={6} width={ancho} height={H - 30} rx="6" fill="currentColor" opacity=".07" />}
  {Array.from({ length: n }, (_, i) => <rect key={i} x={x(i)} y={0} width={ancho} height={H} fill="transparent" style={{ cursor: "pointer" }} onClick={() => set(sel === i ? null : i)} />)}</>;
const Cifras = ({ labels, series, sel }: { labels: string[]; series: Serie[]; sel: number | null }) => sel === null || sel >= labels.length ? <div className="cap">Toca el gráfico para ver las cifras.</div> : <div className="cap cifras"><b>{labels[sel]}</b>{series.map(s => <span key={s.name}>{s.name} <b>{s.values[sel] === null || s.values[sel] === undefined ? "—" : eur(s.values[sel] as number)}</b></span>)}</div>;
const Leyenda = ({ series }: { series: Serie[] }) => series.length > 1 ? <div className="cap" style={{ display: "flex", gap: 14, flexWrap: "wrap", marginBottom: 4 }}>{series.map(s => <span key={s.name}><i style={{ display: "inline-block", width: 10, height: 10, borderRadius: s.dashed ? 0 : 2, background: s.color, marginRight: 4 }} />{s.name}</span>)}</div> : null;

export function Barras({ labels, series, height = 200, fmt = short }: { labels: string[]; series: Serie[]; height?: number; fmt?: (n: number) => string }) {
  const [sel, setSel] = useState<number | null>(null);
  const H = height, { max, min, Y, ticks } = ejes(labels, series, H), n = labels.length, ancho = (W - P - 8) / n, w = Math.min(26, ancho * 0.8 / series.length);
  return <div><Leyenda series={series} /><svg className="ch" viewBox={`0 0 ${W} ${H}`} role="img">
    {[0, .5, 1].map(f => { const v = min + (max - min) * f; return <g key={f}><line x1={P} x2={W - 8} y1={Y(v)} y2={Y(v)} stroke="currentColor" opacity=".12" /><text x={P - 4} y={Y(v) + 4} textAnchor="end" fontSize="11.5" fill="currentColor" opacity=".75">{fmt(v)}</text></g>; })}
    {min < 0 && <line x1={P} x2={W - 8} y1={Y(0)} y2={Y(0)} stroke="currentColor" opacity=".35" />}
    {labels.map((_, i) => series.map((s, k) => { const v = s.values[i]; if (v === null || v === undefined) return null; const x = P + i * ancho + (ancho - w * series.length) / 2 + k * w, y0 = Y(0), y1 = Y(v);
      return <rect key={i + "-" + k} x={x} y={Math.min(y0, y1)} width={w - 1} height={Math.max(1, Math.abs(y0 - y1))} fill={s.color} rx="3"><title>{`${labels[i]} · ${s.name}: ${fmt(v)}`}</title></rect>; }))}
    {ticks.map(([l, i]) => <text key={i} x={P + i * ancho + ancho / 2} y={H - 8} textAnchor="middle" fontSize="11.5" fill="currentColor" opacity=".75">{l}</text>)}
    <Zonas n={n} x={i => P + i * ancho} ancho={ancho} H={H} sel={sel} set={setSel} />
  </svg><Cifras labels={labels} series={series} sel={sel} /></div>;
}

export function Linea({ labels, series, height = 200, fmt = short, puntos = true }: { labels: string[]; series: Serie[]; height?: number; fmt?: (n: number) => string; puntos?: boolean }) {
  const [sel, setSel] = useState<number | null>(null);
  const H = height, { max, min, Y, ticks } = ejes(labels, series, H, true), n = labels.length, X = (i: number) => P + (n <= 1 ? 0 : i / (n - 1)) * (W - P - 12);
  return <div><Leyenda series={series} /><svg className="ch" viewBox={`0 0 ${W} ${H}`} role="img">
    {[0, .5, 1].map(f => { const v = min + (max - min) * f; return <g key={f}><line x1={P} x2={W - 8} y1={Y(v)} y2={Y(v)} stroke="currentColor" opacity=".12" /><text x={P - 4} y={Y(v) + 4} textAnchor="end" fontSize="11.5" fill="currentColor" opacity=".75">{fmt(v)}</text></g>; })}
    {min < 0 && <line x1={P} x2={W - 8} y1={Y(0)} y2={Y(0)} stroke="currentColor" opacity=".35" />}
    {series.map(s => { const pts = s.values.map((v, i) => (v === null || v === undefined ? null : [X(i), Y(v), v, i] as const)).filter((p): p is readonly [number, number, number, number] => p !== null);
      return <g key={s.name}><path d={pts.map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ")} fill="none" stroke={s.color} strokeWidth="2.5" strokeDasharray={s.dashed ? "5 4" : undefined} />
        {puntos && n <= 24 && pts.map(p => <circle key={p[3]} cx={p[0]} cy={p[1]} r="2.5" fill={s.color}><title>{`${labels[p[3]]} · ${s.name}: ${fmt(p[2])}`}</title></circle>)}</g>; })}
    {ticks.map(([l, i]) => <text key={i} x={X(i)} y={H - 8} textAnchor={i === 0 ? "start" : i === n - 1 ? "end" : "middle"} fontSize="11.5" fill="currentColor" opacity=".75">{l}</text>)}
    <Zonas n={n} x={i => X(i) - (W - P - 12) / Math.max(1, n - 1) / 2} ancho={(W - P - 12) / Math.max(1, n - 1)} H={H} sel={sel} set={setSel} />
  </svg><Cifras labels={labels} series={series} sel={sel} /></div>;
}
