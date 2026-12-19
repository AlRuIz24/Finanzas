// Análisis: evolución mes a mes, pagos recurrentes con previsión de saldo, avisos de gasto raro e informes.
import { useMemo, useState } from "react";
import { monthSummary, eur, toView } from "./model";
import { kindsOf } from "./cats";
import { holidaySet } from "./finance";
import { patrimonioSerie } from "./patrimonio";
import { today, useVals, type Ctx } from "./ui";
import { useAnalisis } from "./useAnalisis";
import { Barras, Linea } from "./Charts";
import { Suscripciones } from "./Suscripciones";
import { AvisosPanel } from "./Avisos";
import { Informe } from "./Informe";

const MES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const etiqueta = (ym: string) => `${MES[+ym.slice(5) - 1]} ${ym.slice(2, 4)}`;
const sumaMes = (ym: string, n: number) => { const t = +ym.slice(0, 4) * 12 + +ym.slice(5) - 1 + n; return `${Math.floor(t / 12)}-${String(t % 12 + 1).padStart(2, "0")}`; };

function Evolucion(ctx: Ctx) {
  const { st, accs, txs, cfg, fx } = ctx, base = cfg.baseCurrency || "EUR", E = (n: number) => eur(n, base), hoy = today(), ahora = hoy.slice(0, 7), vals = useVals(st, accs);
  const [n, setN] = useState(12), [cat, setCat] = useState("");
  const primero = txs.reduce((m, t) => (t.date < m ? t.date : m), hoy).slice(0, 7);
  const meses = useMemo(() => { const out: string[] = []; for (let m = sumaMes(ahora, -(n - 1)); m <= ahora; m = sumaMes(m, 1)) if (m >= primero) out.push(m); return out; }, [n, ahora, primero]);
  const hol = useMemo(() => holidaySet(Array.from({ length: 5 }, (_, i) => +ahora.slice(0, 4) - 3 + i), cfg.festivos, cfg.festivosNac !== false), [ahora, cfg.festivos, cfg.festivosNac]);
  const S = useMemo(() => { const vt = toView(txs, accs, base, fx); return meses.map(m => monthSummary(vt, accs, m, kindsOf(cfg), !!cfg.gastoBruto, { hol })); }, [txs, accs, base, fx, meses, cfg, hol]);
  const fechas = meses.map(m => { const fin = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5), 0)).toISOString().slice(0, 10); return fin < hoy ? fin : hoy; });
  const P = useMemo(() => patrimonioSerie(accs, txs, vals, cfg.prestamos ?? [], fx, base, fechas), [accs, txs, vals, cfg.prestamos, fx, base, meses]);
  if (!txs.length) return <div className="info">Importa movimientos (📥) y aquí verás cómo evolucionan tus ingresos, tu gasto y tu patrimonio mes a mes.</div>;
  const completos = S.map((s, i) => ({ ...s, m: meses[i] })).filter(x => x.m < ahora), ult = S[S.length - 1], ant = S[S.length - 2], mejor = [...completos].sort((a, b) => b.ahorro - a.ahorro)[0];
  const cats = [...new Set(S.flatMap(s => s.porCategoria.map(c => c[0])))].sort((a, b) => S.reduce((t, s) => t + (s.porCategoria.find(c => c[0] === b)?.[1] ?? 0), 0) - S.reduce((t, s) => t + (s.porCategoria.find(c => c[0] === a)?.[1] ?? 0), 0));
  const c = cat && cats.includes(cat) ? cat : cats[0], serieC = S.map(s => s.porCategoria.find(x => x[0] === c)?.[1] ?? 0), mediaC = serieC.filter((_, i) => meses[i] < ahora).reduce((a, b) => a + b, 0) / Math.max(1, serieC.filter((_, i) => meses[i] < ahora).length);
  const Chip = ({ t, a, b, malo }: { t: string; a: number; b: number | undefined; malo: "sube" | "baja" }) => { const d = b === undefined ? null : a - b, peor = d !== null && (malo === "sube" ? d > 0 : d < 0);
    return <div className="box" style={{ margin: 0, padding: 10 }}><div className="lab">{t}</div><div className="val s" style={{ fontSize: "1.3rem" }}>{E(a)}</div>{d !== null && <div className="cap" style={{ color: Math.abs(d) < 0.5 ? undefined : peor ? "var(--bad)" : "var(--green)" }}>{d >= 0 ? "▲" : "▼"} {E(Math.abs(d))} vs mes anterior</div>}</div>; };
  const dineroNeto = P[P.length - 1], inicio = P[0];
  return <>
    <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 8 }}><span className="cap">Ver los últimos</span><select style={{ width: "auto" }} value={n} onChange={e => setN(+e.target.value)}>{[6, 12, 24].map(x => <option key={x} value={x}>{x} meses</option>)}</select></div>
    <div className="cap" style={{ marginBottom: 6 }}>Mes en curso ({etiqueta(meses[meses.length - 1])}) frente al anterior:</div>
    <div className="grid g3" style={{ margin: "0 0 14px" }}><Chip t="Ingresos" a={ult.ingresos} b={ant?.ingresos} malo="baja" /><Chip t="Gasto" a={ult.gasto} b={ant?.gasto} malo="sube" /><Chip t="Ahorro" a={ult.ahorro} b={ant?.ahorro} malo="baja" /></div>
    <div className="box"><b>📊 Ingresos, gasto y ahorro</b>
      <Barras labels={meses.map(etiqueta)} series={[{ name: "Ingresos", values: S.map(s => s.ingresos), color: "#2e9e6b" }, { name: "Gasto", values: S.map(s => s.gasto), color: "#e5484d" }, { name: "Ahorro", values: S.map(s => s.ahorro), color: "#1c83e1" }]} />
      {completos.length > 0 && <div className="cap">Media de los {completos.length} meses completos: ingresas {E(completos.reduce((s, x) => s + x.ingresos, 0) / completos.length)}, gastas {E(completos.reduce((s, x) => s + x.gasto, 0) / completos.length)} y ahorras {E(completos.reduce((s, x) => s + x.ahorro, 0) / completos.length)}.{mejor && mejor.ahorro > 0 ? ` Tu mejor mes fue ${etiqueta(mejor.m)}: ahorraste ${E(mejor.ahorro)}.` : ""}</div>}</div>
    {cats.length > 0 && <div className="box"><b>🛒 Una categoría mes a mes</b> <select style={{ width: "auto", marginLeft: 6 }} value={c} onChange={e => setCat(e.target.value)}>{cats.map(x => <option key={x}>{x}</option>)}</select>
      <Barras labels={meses.map(etiqueta)} series={[{ name: c, values: serieC, color: "#1c83e1" }]} height={170} />
      <div className="cap">Media de los meses completos: {E(mediaC)}. {serieC[serieC.length - 1] > mediaC * 1.2 && mediaC > 0 ? "Este mes vas por encima de tu media." : ""}</div></div>}
    <div className="box"><b>🏦 Patrimonio neto</b>
      <div className="cap">Cuentas e inversiones, menos tarjetas y préstamos. Los préstamos se apuntan en 🏠 Casa → Préstamos (con el valor de lo que compraste, para que también cuente lo que tienes).</div>
      <div className="val s" style={{ margin: "6px 0" }}>{E(dineroNeto.neto)}</div>
      <Linea labels={meses.map(etiqueta)} series={[{ name: "Patrimonio neto", values: P.map(p => p.neto), color: "#1c83e1" }, ...(P.some(p => p.deudas > 0) ? [{ name: "Deudas", values: P.map(p => p.deudas), color: "#e5484d", dashed: true }] : [])]} />
      <div className="cap">{P.length > 1 ? `Desde ${etiqueta(meses[0])} ${dineroNeto.neto >= inicio.neto ? "ha subido" : "ha bajado"} ${E(Math.abs(dineroNeto.neto - inicio.neto))}. ` : ""}Hoy: cuentas {E(dineroNeto.cuentas)}, inversiones {E(dineroNeto.inversiones)}{dineroNeto.bienes > 0 ? `, bienes ${E(dineroNeto.bienes)}` : ""}{dineroNeto.deudas > 0 ? `, deudas ${E(dineroNeto.deudas)}` : ""}.</div></div></>;
}

export function Analisis(ctx: Ctx & { tab?: string }) {
  const [sub, setSub] = useState<"evo" | "subs" | "avisos" | "informe">((ctx.tab as "evo") || "evo"), A = useAnalisis(ctx);
  return <><div className="tabs sub"><button className={sub === "evo" ? "on" : ""} onClick={() => setSub("evo")}>📈 Evolución</button><button className={sub === "subs" ? "on" : ""} onClick={() => setSub("subs")}>🔁 Recurrentes</button>
    <button className={sub === "avisos" ? "on" : ""} onClick={() => setSub("avisos")}>🚨 Avisos{A.avisos.length ? ` (${A.avisos.length})` : ""}</button><button className={sub === "informe" ? "on" : ""} onClick={() => setSub("informe")}>🧾 Informe</button></div>
    {sub === "evo" && <Evolucion {...ctx} />}{sub === "subs" && <Suscripciones {...ctx} recs={A.recs} />}{sub === "avisos" && <AvisosPanel {...ctx} avisos={A.avisos} />}{sub === "informe" && <Informe {...ctx} />}</>;
}
