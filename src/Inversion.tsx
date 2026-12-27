// Ahorro: tus inversiones, metas, bonificaciones de los bancos y reparto. «Tus números» está arriba, una sola vez, y lo usan todas.
import { cantidad } from "./numeros";
import { useState } from "react";
import { type Store, type Account, type Tx, type Valuation } from "./store";
import { eur, curOf } from "./model";
import { today, pct, useVals, type Ctx } from "./ui";
import { Metas, Reparto, TusNumeros } from "./Metas";
import { Plan } from "./Plan";
import { investSummary, invPeriods } from "./finance";

export function Inversion(ctx: Ctx) {
  const { st, accs, txs, cfg, reload } = ctx, [tick, setTick] = useState(0), vals = useVals(st, accs, tick), [sub, setSub] = useState<"inv" | "metas" | "bonos" | "reparto">(ctx.tab === "bonos" ? "bonos" : accs.some(a => a.kind === "inversion") ? "inv" : "metas"); const inv = accs.filter(a => a.kind === "inversion"), base = cfg.baseCurrency || "EUR";
  return <><TusNumeros {...ctx} /><div className="tabs sub"><button className={sub === "inv" ? "on" : ""} onClick={() => setSub("inv")}>Inversiones</button><button className={sub === "metas" ? "on" : ""} onClick={() => setSub("metas")}>Metas</button><button className={sub === "bonos" ? "on" : ""} onClick={() => setSub("bonos")}>Bonificaciones</button><button className={sub === "reparto" ? "on" : ""} onClick={() => setSub("reparto")}>Reparto</button></div>
    {sub === "bonos" && <Plan accs={accs.filter(a => curOf(a) === base)} txs={txs} moneda={base} otras={accs.filter(a => curOf(a) !== base).map(a => a.name)} cfg={cfg} guardar={async p => { await st.saveSettings({ ...(await st.settings()), ...p }); await reload(); }} />}
    {sub === "metas" && <Metas {...ctx} vals={vals} />}{sub === "reparto" && <Reparto {...ctx} />}
    {sub === "inv" && (!inv.length ? <div className="info">Crea una cuenta de tipo «Inversión» en Cuentas (icono del banco, arriba). Aquí anotarás su valor y verás lo que ganas.</div>
      : <><div className="cap" style={{ marginBottom: 12 }}>Las aportaciones salen de los movimientos de la cuenta (importa su extracto). Anota el valor cuando quieras: cada día si te interesa el detalle diario.</div>
        {inv.map(a => <InvCard key={a.id} a={a} vals={vals[a.id] ?? []} flows={txs.filter(t => t.accountId === a.id)} st={st} onChange={() => { setTick(t => t + 1); reload(); }} />)}</>)}</>;
}

function Delta({ v, p }: { v: number; p: number | null }) { return <span className={"chip" + (v < 0 ? " neg" : "")}>{v < 0 ? "↓" : "↑"} {p === null ? "" : pct(Math.abs(p))}</span>; }

function LineChart({ serie }: { serie: { fecha: string; Valor: number | null; Aportado: number }[] }) {
  const W = 360, H = 200, P = 40, xs = serie.map(x => Date.parse(x.fecha)), x0 = Math.min(...xs), x1 = Math.max(...xs) || x0 + 1;
  const all = serie.flatMap(x => [x.Aportado, x.Valor ?? x.Aportado]), max = Math.max(...all, 1), min = Math.min(0, ...all);
  const X = (t: number) => P + (x1 === x0 ? 0 : (t - x0) / (x1 - x0)) * (W - P - 8), Y = (v: number) => H - 24 - (v - min) / (max - min || 1) * (H - 40);
  const path = (k: "Valor" | "Aportado") => serie.filter(x => x[k] !== null).map((x, i) => `${i ? "L" : "M"}${X(Date.parse(x.fecha)).toFixed(1)},${Y(x[k] as number).toFixed(1)}`).join(" ");
  return <svg className="ch" viewBox={`0 0 ${W} ${H}`}>
    {[0, .5, 1].map(f => <g key={f}><line x1={P} x2={W - 8} y1={Y(min + (max - min) * f)} y2={Y(min + (max - min) * f)} stroke="currentColor" opacity=".12" /><text x={P - 4} y={Y(min + (max - min) * f) + 4} textAnchor="end" fontSize="11.5" fill="currentColor" opacity=".6">{Math.round(min + (max - min) * f)}</text></g>)}
    <path d={path("Aportado")} fill="none" stroke="var(--blue)" strokeWidth="2.5" /><path d={path("Valor")} fill="none" stroke="var(--c-in)" strokeWidth="2.5" />
    <text x={P} y={H - 6} fontSize="11.5" fill="currentColor" opacity=".6">{serie[0].fecha}</text><text x={W - 8} y={H - 6} textAnchor="end" fontSize="11.5" fill="currentColor" opacity=".6">{serie[serie.length - 1].fecha}</text>
    <text x={P + 8} y={12} fontSize="11" fill="var(--blue)">━ Aportado</text><text x={P + 96} y={12} fontSize="11" fill="var(--c-in)">━ Valor</text></svg>;
}

function InvCard({ a, vals, flows, st, onChange }: { a: Account; vals: Valuation[]; flows: Tx[]; st: Store; onChange: () => void }) {
  const cu = curOf(a), fmt = (n: number) => eur(n, cu);
  const [open, setOpen] = useState(true), [d, setD] = useState(today()), [v, setV] = useState("");
  const R = investSummary(vals, flows), P = invPeriods(vals, flows);
  return <div className="box" style={{ padding: 0 }}>
    <button style={{ all: "unset", boxSizing: "border-box", cursor: "pointer", display: "block", width: "100%", padding: "12px 16px", fontWeight: 600 }} onClick={() => setOpen(!open)}>{open ? "⌄" : "›"}&nbsp; {a.name}</button>
    {open && <div style={{ padding: "0 16px 16px" }}>
      <div className="box">{R.valor === null ? <div className="info" style={{ margin: 0 }}>Aún no hay ningún valor anotado: no puedo calcular el rendimiento. Anota el valor de hoy más abajo.</div> : <>
        <div><b>Rendimiento desde que se conoce el valor</b> (primera valoración: {R.fecha_v0})</div>
        <div className="grid g3" style={{ margin: "12px 0 0" }}>
          <div><div className="lab">Valor actual</div><div className="val">{fmt(R.valor)}</div><span className="chip n">a {R.fecha_valor}</span></div>
          <div><div className="lab">Ganancia desde entonces</div>{vals.length >= 2 ? <><div className="val">{fmt(R.ganancia_conocida!)}</div><Delta v={R.ganancia_conocida!} p={R.rent_conocida} /></> : <><div className="val">—</div><span className="chip n">anota otro valor</span></>}</div>
          <div><div className="lab">Ganancia sobre todo lo aportado</div><div className="val">{fmt(R.ganancia_total!)}</div><Delta v={R.ganancia_total!} p={R.rent_total} /></div></div>
        {R.primera_aport && R.fecha_v0 && R.primera_aport < R.fecha_v0 && <div className="cap" style={{ marginTop: 10 }}>Tienes aportaciones desde el {R.primera_aport}, antes de la primera valoración: de ese tramo no se conoce el rendimiento, pero «ganancia sobre todo lo aportado» sí lo incluye (valor actual − lo aportado).</div>}</>}</div>
      <div className="box"><b>Aportaciones</b> · {R.n} en total · <b>{fmt(R.aportado)}</b> aportado{R.n ? ` · de ${R.primera_aport} a ${R.ultima_aport}` : ""}
        {R.serie.length > 1 && <LineChart serie={R.serie} />}</div>
      <div className="box"><div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 8, alignItems: "end" }}>
        <div><label className="l">Fecha</label><input type="date" value={d} onChange={e => setD(e.target.value)} /></div>
        <div><label className="l">Valor total hoy ({cu})</label><input inputMode="decimal" placeholder="0,00" value={v} onChange={e => setV(e.target.value)} /></div>
        <button className="pri" disabled={!(cantidad(v) >= 0)} onClick={async () => { await st.setValuations(a.id, [...vals.filter(x => x.date !== d), { date: d, value: cantidad(v) }]); setV(""); onChange(); }}>Anotar</button></div></div>
      {P.length > 0 && <div className="grid g2" style={{ marginBottom: 8 }}>
        <div><div className="lab">Último periodo</div><div className="val">{fmt(P[P.length - 1].g)}</div><Delta v={P[P.length - 1].g} p={P[P.length - 1].r} /></div>
        <div><div className="lab">Ganancia este mes</div><div className="val">{fmt(P.filter(x => x.fecha.startsWith(today().slice(0, 7))).reduce((s, x) => s + x.g, 0))}</div></div></div>}
      {vals.length > 0 && <details><summary>Editar o borrar valores anotados ({vals.length})</summary>
        {vals.map(x => <div className="row" key={x.date}><span>{x.date}</span><span className="amt">{fmt(x.value)} <button className="ib" style={{ width: 28, height: 28, fontSize: 12, display: "inline-grid" }} onClick={async () => { await st.setValuations(a.id, vals.filter(y => y.date !== x.date)); onChange(); }}>✕</button></span></div>)}</details>}
    </div>}</div>;
}
