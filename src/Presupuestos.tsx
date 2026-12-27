// En qué gasto: reparto del mes y presupuesto por categoría (semáforo, sugerencia según tu histórico).
import { useState } from "react";
import type { Store, Settings } from "./store";
import { eur } from "./model";
import { estadoPresupuesto, sugerirPresupuestos } from "./analisis";
import { importe } from "./numeros";
import { Tope } from "./Candado";
import { puedePonerPresupuesto } from "./premium";

type Resumen = { porCategoria: [string, number][]; detalle: Record<string, { key: string; concept: string; date: string; amount: number }[]> };
type Props = { S: Resumen; V: string; gasto: number; cfg: Settings; st: Store; reload: () => Promise<void>; toV: (x: number) => number; toBase: (x: number) => number; prev: [string, number][][]; ym: string; premium: boolean };

export function GastosPorCategoria({ S, V, gasto, cfg, st, reload, toV, toBase, prev, ym, premium }: Props) {
  const pres = cfg.presupuestos ?? {}, [msg, setMsg] = useState("");
  const save = async (p: Record<string, number>) => { await st.saveSettings({ ...cfg, presupuestos: p }); await reload(); };
  const gastado = Object.fromEntries(S.porCategoria), cats = [...new Set([...S.porCategoria.map(x => x[0]), ...Object.keys(pres)])];
  cats.sort((a, b) => (gastado[b] ?? 0) - (gastado[a] ?? 0));
  const totPres = Object.values(pres).reduce((s, v) => s + toV(v), 0), nPres = Object.keys(pres).length, pasados = cats.filter(c => pres[c] && (gastado[c] ?? 0) > toV(pres[c]));
  const sugerir = async () => {
    const s = sugerirPresupuestos(prev), nuevos = Object.entries(s).filter(([c]) => !(c in pres));
    if (!prev.length) return setMsg("Aún no tengo meses anteriores con datos para calcular una media.");
    if (!nuevos.length) return setMsg("Ya tienes presupuesto en todas las categorías con gasto habitual.");
    await save({ ...pres, ...Object.fromEntries(nuevos.map(([c, v]) => [c, toBase(v)])) }); setMsg(`He puesto presupuesto a ${nuevos.length} categorías con la media de tus últimos ${prev.length} ${prev.length === 1 ? "mes" : "meses"}. Ajústalos tocando cada categoría.`);
  };
  if (!cats.length) return <div className="cap">Sin gastos este mes.</div>;
  return <>
    {S.porCategoria.length > 0 && <div className="box bars">
      {S.porCategoria.map(([c, v]) => <div className="b" key={c}><span>{c}</span><i style={{ width: (v / S.porCategoria[0][1] * 100) + "%" }} /><span className="amt" style={{ textAlign: "right" }}>{gasto ? (v / gasto * 100).toFixed(0) : 0} %</span></div>)}</div>}
    {nPres === 0 ? <div className="info">💡 Ponle un <b>tope mensual a cada categoría</b> y aquí verás cuánto te queda y cuándo te pasas. Toca una categoría para fijar el suyo{premium ? ", o deja que lo calcule yo con tus últimos meses." : ". La versión gratuita incluye uno."}
      {premium && <div style={{ marginTop: 8 }}><button className="pri red" onClick={sugerir}>✨ Sugerir según mis últimos meses</button></div>}</div>
      : <div className="cap" style={{ margin: "8px 0" }}>Tus presupuestos suman <b>{eur(totPres, V)}</b> al mes{cfg.budget ? <> (tu límite global es {eur(toV(cfg.budget), V)})</> : null}.
        {pasados.length > 0 && <> <b style={{ color: "var(--bad)" }}>Te has pasado en: {pasados.join(", ")}.</b></>} {premium && <button className="pri" onClick={sugerir}>✨ Completar las que faltan</button>}</div>}
    {msg && <div className="cap" style={{ marginBottom: 6 }}>{msg}</div>}
    <div className="box" style={{ padding: "4px 16px" }}>{cats.map(c => { const v = gastado[c] ?? 0, p = pres[c] ? toV(pres[c]) : 0, e = estadoPresupuesto(v, p), det = S.detalle[c] ?? [];
      return <details key={c + ym} style={{ borderBottom: "1px solid var(--line)" }}>
        <summary style={{ display: "block", color: "inherit" }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 12 }}><span><span className="tg">▸</span> {p ? e.icon + " " : ""}{c} <span className="cap">({det.length})</span></span><span className="amt">{eur(v, V)}{p ? <span className="cap"> / {eur(p, V)}</span> : ""}</span></div>
          {p > 0 && <div className="prog" style={{ margin: "4px 0 6px", height: 6 }}><i style={{ width: Math.min(100, e.pct) + "%", background: e.pct > 100 ? "var(--bad)" : e.pct >= 75 ? "#e69500" : undefined }} /></div>}
        </summary>
        <div style={{ padding: "0 0 8px 12px" }}>
          <div className="cap" style={{ marginBottom: 6 }}>{p ? (e.resto >= 0 ? `Te quedan ${eur(e.resto, V)} de ${eur(p, V)}.` : `Te has pasado ${eur(-e.resto, V)}.`) : "Sin presupuesto."}</div>
          {!puedePonerPresupuesto(premium, nPres, p > 0) ? <Tope f="presupuestos">La versión gratuita incluye el presupuesto de una categoría, y ya lo usas en {Object.keys(pres).join(", ")}. Puedes quitarlo de ahí y ponerlo aquí.</Tope> : <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginBottom: 6 }}>
            <span className="cap">Presupuesto al mes ({V}) <input inputMode="decimal" style={{ width: 100 }} defaultValue={p ? Math.round(p * 100) / 100 : ""} key={p} placeholder="sin tope"
              onBlur={e2 => { const n = importe(e2.target.value); const next = { ...pres }; if (n > 0) next[c] = toBase(n); else delete next[c]; if (JSON.stringify(next) !== JSON.stringify(pres)) save(next); }} /></span>
            {p > 0 && <button className="pri" onClick={() => { const next = { ...pres }; delete next[c]; save(next); }}>Quitar</button>}</div>}
          {[...det].sort((a, b) => a.amount - b.amount || b.date.localeCompare(a.date)).map(t => <div className="row" key={t.key} style={{ padding: "4px 0" }}>
            <span>{t.concept || "—"} <span className="cap">{t.date.slice(8)}/{t.date.slice(5, 7)}</span></span><span className="amt">{eur(-t.amount, V)}</span></div>)}</div></details>; })}</div></>;
}
