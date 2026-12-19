// Informe anual: resumen, datos fiscales orientativos, Excel y PDF.
import { useMemo, useState } from "react";
import { eur } from "./model";
import { kindsOf } from "./cats";
import { holidaySet } from "./finance";
import { construirInforme, excelBytes, informeHtml, libroExcel } from "./informe";
import { descargar, today, useVals, type Ctx } from "./ui";

export function Informe({ st, accs, txs, cfg }: Ctx) {
  const base = cfg.baseCurrency || "EUR", E = (n: number) => eur(n, base), vals = useVals(st, accs);
  const anios = [...new Set([today().slice(0, 4), ...txs.map(t => t.date.slice(0, 4))])].sort().reverse(), [year, setYear] = useState(anios[0]), [acc, setAcc] = useState(0);
  const hol = useMemo(() => holidaySet([+year - 1, +year, +year + 1], cfg.festivos, cfg.festivosNac !== false), [year, cfg.festivos, cfg.festivosNac]);
  const inf = useMemo(() => construirInforme(year, accs, txs, vals, cfg.prestamos ?? [], kindsOf(cfg), !!cfg.gastoBruto, hol, acc || undefined), [year, accs, txs, vals, cfg, hol, acc]);
  const tot = (k: "ingresos" | "gasto" | "ahorro") => inf.meses.reduce((s, m) => s + m[k], 0), f = inf.fiscal, nombre = `Finanzas ${year}${acc ? " " + (accs.find(a => a.id === acc)?.name ?? "").replace(/[^\p{L}\p{N} ._-]/gu, "") : ""}`.trim();
  const pdf = () => { const fr = document.createElement("iframe"); fr.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0"; document.body.appendChild(fr);
    const d = fr.contentDocument!; d.open(); d.write(informeHtml(inf, base)); d.close(); setTimeout(() => { fr.contentWindow!.focus(); fr.contentWindow!.print(); setTimeout(() => fr.remove(), 60000); }, 300); };
  if (!txs.length) return <div className="info">Cuando importes movimientos, aquí podrás sacar el informe del año en Excel o PDF y un resumen para la declaración.</div>;
  return <>
    <div className="grid g2" style={{ margin: "0 0 10px", gap: 8 }}>
      <div><label className="l">Año</label><select value={year} onChange={e => setYear(e.target.value)}>{anios.map(a => <option key={a}>{a}</option>)}</select></div>
      <div><label className="l">Cuenta</label><select value={acc} onChange={e => setAcc(+e.target.value)}><option value={0}>Todas</option>{accs.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select></div></div>
    <div className="box"><b>🧾 {year} en cifras</b>
      <div className="grid g3" style={{ margin: "8px 0 0" }}><div><div className="lab">Ingresos</div><div className="val s" style={{ fontSize: "1.3rem" }}>{E(tot("ingresos"))}</div></div><div><div className="lab">Gasto</div><div className="val s" style={{ fontSize: "1.3rem" }}>{E(tot("gasto"))}</div></div><div><div className="lab">Ahorro</div><div className="val s" style={{ fontSize: "1.3rem" }}>{E(tot("ahorro"))}</div></div></div>
      <div className="cap" style={{ marginTop: 6 }}>{inf.movimientos.length} movimientos · {inf.categorias.length} categorías con gasto.</div></div>
    <div className="box"><b>🏛️ Para la declaración (orientativo)</b>
      <div className="row"><span>Nóminas e ingresos del trabajo</span><b className="amt">{E(f.nominas)}</b></div>
      <div className="row"><span>Intereses y rendimientos cobrados</span><b className="amt">{E(f.intereses)}</b></div>
      <div className="row"><span>Comisiones pagadas</span><b className="amt">{E(f.comisiones)}</b></div>
      {f.inversiones.map(i => <div className="row" key={i.cuenta}><span>📈 {i.cuenta}<span className="cap"> · aportado {E(i.aportado)}</span></span><b className="amt">{i.ganancia === null ? "sin valoraciones" : E(i.ganancia) + " de ganancia"}</b></div>)}
      {f.prestamos.map(p => <div className="row" key={p.nombre}><span>🏠 {p.nombre}<span className="cap"> · capital {E(p.capital)}</span></span><b className="amt">{E(p.intereses)} de intereses</b></div>)}
      <div className="cap" style={{ marginTop: 6 }}>Son cifras calculadas con tus movimientos y valoraciones; no sustituyen a los datos fiscales de tu banco ni son asesoramiento fiscal.</div></div>
    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
      <button className="pri red" onClick={() => descargar(excelBytes(libroExcel(inf, accs)), nombre + ".xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")}>📊 Descargar Excel</button>
      <button className="pri" onClick={pdf}>🖨️ Imprimir / guardar PDF</button></div>
    <div className="cap" style={{ marginTop: 6 }}>El Excel trae cuatro hojas: resumen por meses, categorías, todos los movimientos y los datos fiscales. En «Imprimir» elige «Guardar como PDF».</div></>;
}
