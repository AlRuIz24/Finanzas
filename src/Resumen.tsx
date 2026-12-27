// Pantalla principal: capital, ingresos y gasto del mes, tus cuentas, qué hacer para ganar más y en qué gastas.
import { useMemo, useState } from "react";
import { type Account } from "./store";
import { monthSummary, accountMonthReport, eur, curOf, toView } from "./model";
import { CURRENCIES } from "./fx";
import { kindsOf } from "./cats";
import { today, useVals, Metric, type Ctx } from "./ui";
import { tierInterest, IRPF } from "./bonus";
import { cardCycleTotal, holidaySet, investBalance, invMonthGain } from "./finance";
import { useAnalisis } from "./useAnalisis";
import { GastosPorCategoria } from "./Presupuestos";
import { TuMes } from "./TuMes";
import { ImporteEditable } from "./ImporteEditable";

const MESES = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
const semaforo = (p: number) => (p < 75 ? "🟢 Vas bien" : p <= 100 ? "🟠 Cuidado, te acercas al límite" : "🔴 Te has pasado del límite");

export function Resumen(ctx: Ctx) {
  const { st, accs, txs, cfg, fx, reload, ir } = ctx, premium = ctx.premium !== false;
  const { avisos, recs } = useAnalisis({ accs, txs, cfg });
  const vals = useVals(st, accs);
  const hoy = today(), months = [...new Set([...txs.map(t => t.date.slice(0, 7)), hoy.slice(0, 7)])].sort().reverse();
  const withData = [...new Set(txs.map(t => t.date.slice(0, 7)))].sort().reverse();
  const [ym, setYm] = useState(withData[0] ?? months[0]); const [sub, setSub] = useState<"cuentas" | "gastos">("cuentas");
  const [y, m] = ym.split("-").map(Number), dim = new Date(y, m, 0).getDate(), isNow = ym === hoy.slice(0, 7);
  const fin = `${ym}-${String(dim).padStart(2, "0")}`;
  const hol = useMemo(() => holidaySet([y - 1, y, y + 1], cfg.festivos, cfg.festivosNac !== false), [y, cfg.festivos, cfg.festivosNac]);
  const base = cfg.baseCurrency || "EUR", V = (premium && cfg.viewCurrency) || base, at = fin < hoy ? fin : hoy, cv = (x: number, from: string) => fx.conv(x, from, V, at) ?? x;
  const vt = toView(txs, accs, V, fx), S = monthSummary(vt, accs, ym, kindsOf(cfg), !!cfg.gastoBruto, { hol }), budget = cv(cfg.budget, base);
  const prev = sub === "gastos" ? withData.filter(m2 => m2 < ym).slice(0, 3).map(m2 => monthSummary(vt, accs, m2, kindsOf(cfg), !!cfg.gastoBruto, { hol }).porCategoria) : [];
  const mesAnt = withData.find(x => x < ym), A = mesAnt ? monthSummary(vt, accs, mesAnt, kindsOf(cfg), !!cfg.gastoBruto, { hol }) : null, antes = (n: number | undefined) => (n === undefined ? undefined : `${MESES[+mesAnt!.slice(5) - 1]}: ${eur(n, V)}`);
  const gasto = S.gasto, pc = budget ? gasto / budget * 100 : 0, quedan = budget - gasto;
  const usadas = [...new Set([V, ...accs.map(curOf)])], sinCambio = usadas.filter(c => !fx.has(c));
  const dias = dim - +hoy.slice(8) + 1, cardsHabil = accs.filter(a => a.kind === "tarjeta" && a.cardCycle === "habil");
  type Line = { a: Account; saldo: number | null; lines: string[]; gan?: number };
  const rows: Line[] = accs.map(a => {
    const mine = txs.filter(t => t.accountId === a.id);
    if (a.kind === "inversion") {
      const v = vals[a.id] ?? [], [saldo, inv, valor] = investBalance(v, mine, fin), gan = v.length ? invMonthGain(v, mine, ym) : null;
      return { a, saldo: mine.length || v.length ? saldo : null, lines: [...(gan === null || gan === undefined ? [] : [`Ganancia del mes: **${gan >= 0 ? "+" : ""}${eur(gan, curOf(a))}**`]), `Invertido: **${eur(inv, curOf(a))}**` + (valor !== null ? ` · Valor actual: **${eur(valor, curOf(a))}**` : ""), valor !== null ? "Cuenta el menor de los dos." : "Sin valoraciones: cuenta lo invertido."] };
    }
    if (a.kind === "tarjeta") { const c = cardCycleTotal(a, txs, ym, hol); return { a, saldo: mine.length ? c.total : null, lines: [`Compras del ciclo de ${ym}: ${c.desde} → ${c.hasta}`] }; }
    if (!mine.length && a.anchorDate === undefined) return { a, saldo: null, lines: ["No hay datos"] };
    const R = accountMonthReport(a, txs, ym, hoy), lines = [`Saldo medio del mes: **${eur(R.mediaProyectada, curOf(a))}**`];
    if (a.anchorDate === undefined) lines.push(`ℹ️ Sin saldo conocido: calculado sumando los movimientos desde el ${mine.map(t => t.date).sort()[0]}.`);
    return { a, saldo: R.saldoHoy, lines };
  });
  const interes = accs.filter(a => a.kind === "cuenta" && a.tiers?.length).reduce((t, a) => { const R = accountMonthReport(a, txs, ym, hoy), dim2 = Math.round((Date.parse(R.hasta) - Date.parse(R.desde)) / 86400000) + 1; return t + cv(tierInterest(R.mediaProyectada, a.tiers!, a.tierMode, dim2)[0] * (1 - IRPF), curOf(a)); }, 0);
  const counted = rows.filter(r => r.saldo !== null);
  const liquido = counted.filter(r => r.a.liquid || r.a.kind === "tarjeta").reduce((s, r) => s + cv(r.saldo as number, curOf(r.a)), 0);
  const total = counted.reduce((s, r) => s + cv(r.saldo as number, curOf(r.a)), 0), noLiq = counted.filter(r => !r.a.liquid && r.a.kind !== "tarjeta");
  const bold = (t: string) => t.split("**").map((x, i) => (i % 2 ? <b key={i}>{x}</b> : x));
  return <>
    <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "end" }}>
      <div><label className="l">Mes</label><select style={{ width: 150 }} value={ym} onChange={e => setYm(e.target.value)}>{months.map(x => <option key={x}>{x}</option>)}</select></div>
      {(!!cfg.viewCurrency && V !== base || new Set([base, ...accs.map(curOf)]).size > 1) && <div><label className="l">Ver el total en</label><select style={{ width: 110 }} value={V} onChange={async e => { await st.saveSettings({ ...cfg, viewCurrency: e.target.value }); await reload(); }}>
        {[...new Set([V, base, ...accs.map(curOf), ...CURRENCIES])].map(c => <option key={c} value={c} disabled={!premium && c !== V}>{c}{!premium && c !== V ? " 🔒" : ""}</option>)}</select></div>}</div>
    {sinCambio.length > 0 && <div className="warn" style={{ marginTop: 10 }}>Aún no tengo el cambio de {sinCambio.join(", ")}: hace falta conexión una vez para bajarlo (se guarda), o puedes ponerlo a mano en ⚙️ Ajustes. Mientras tanto esas cuentas se suman sin convertir.</div>}
    {avisos.length > 0 && ir && <div className="warn" style={{ marginTop: 10, display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center" }}><span>🚨 <b>{avisos.length} {avisos.length === 1 ? "aviso" : "avisos"}</b> de gasto raro: {avisos[0].titulo}{avisos.length > 1 ? ` y ${avisos.length - 1} más` : ""}.</span><button className="pri" onClick={() => ir("analisis", "avisos")}>Ver</button></div>}
    <TuMes ym={ym} esActual={isNow} gasto={gasto} ingresos={S.ingresos} limite={0} sinTotales diasQuedan={dias} porCategoria={S.porCategoria} moneda={V} recs={recs} manuales={cfg.subsManuales ?? []} hoy={hoy} />
    <div className="grid g4" style={{ marginTop: 14 }}>
      <Metric label="💧 Capital líquido" value={eur(liquido, V)} help="Dinero que puedes sacar cuando quieras: suma de las cuentas marcadas como líquidas (se descuenta lo que debes en tarjetas)." cap={`Ahorrado total: ${eur(total, V)}` + (noLiq.length ? ` (incluye ${noLiq.map(r => `${r.a.name} ${eur(cv(r.saldo as number, curOf(r.a)), V)}`).join(", ")})` : "")} />
      <Metric label="⬇️ Ingresos" value={eur(S.ingresos, V)} cap={antes(A?.ingresos)} /><Metric label={cfg.gastoBruto ? "⬆️ Gasto (bruto)" : "⬆️ Gasto (neto)"} help={cfg.gastoBruto ? "Solo cuenta lo que pagas: las devoluciones y los Bizums recibidos NO restan." : "Lo que pagas menos devoluciones y Bizums recibidos con categoría de gasto (por ejemplo, un amigo que te devuelve su parte). Puedes cambiarlo en Ajustes → General."} value={eur(gasto, V)} cap={antes(A?.gasto)} /><Metric label="🏁 Ahorro del mes" value={eur(S.ahorro, V)} cap={antes(A?.ahorro)} /></div>
    {!cfg.budget ? <div className="box"><b>🎯 Ponte un límite de gasto</b><div className="cap">Escribe cuánto quieres gastar como mucho al mes y te diré cuánto te queda y cuánto puedes gastar al día. Es opcional.</div>
      <ImporteEditable label="Límite al mes" moneda={base} valor={undefined} auto={0} origen="" onSave={async n => { if (!n) return; await st.saveSettings({ ...(await st.settings()), budget: n }); await reload(); }} /></div> : <div className="box"><b>Límite de gasto de {eur(budget, V)}</b> · {semaforo(pc)} · {pc.toFixed(0)} % gastado
      <div className="prog"><i style={{ width: Math.min(100, Math.max(0, pc)) + "%", background: pc > 100 ? "var(--bad)" : pc >= 75 ? "#ffa421" : "var(--blue)" }} /></div>
      <div className="grid g3" style={{ margin: 0 }}>
        <div><div className="lab">{quedan >= 0 ? "Te queda" : "Te has pasado"}</div><div className="val">{eur(Math.abs(quedan), V)}</div></div>
        <div><div className="lab">{isNow ? `Puedes gastar al día (${dias} días)` : "Media diaria del mes"}</div><div className="val">{eur(isNow ? Math.max(quedan, 0) / dias : gasto / dim, V)}</div></div></div></div>}
    {cardsHabil.length > 0 && <div className="cap" style={{ margin: "-6px 0 10px" }}>💳 Las compras con tarjeta cuentan por el ciclo de cada tarjeta, no por mes natural: {cardsHabil.map(a => { const c = cardCycleTotal(a, txs, ym, hol); return `${a.name} del ${c.desde.slice(8)}/${c.desde.slice(5, 7)} al ${c.hasta.slice(8)}/${c.hasta.slice(5, 7)} (sin incluir)`; }).join(" · ")}.</div>}
    <div className="tabs sub"><button className={sub === "cuentas" ? "on" : ""} onClick={() => setSub("cuentas")}>🏦 Mis cuentas</button><button className={sub === "gastos" ? "on" : ""} onClick={() => setSub("gastos")}>🛒 En qué gasto</button></div>
    {sub === "cuentas" && <>
      {accs.some(a => a.kind === "cuenta" && a.tiers?.length) && <div className="box"><div className="lab">Intereses del mes (netos de IRPF {Math.round(IRPF * 100)} %)</div><div className="val">{eur(interes, V)}</div></div>}
      {accs.length === 0 && <div className="info">Empieza creando tus cuentas con 🏦 (arriba) e importa el archivo de cada banco con 📥.</div>}
      <div className="grid g2">{rows.map(({ a, saldo, lines }) => <div className="box" key={a.id}>
        <b>{a.kind === "tarjeta" ? "💳" : a.kind === "inversion" ? "📈" : "🏦"} {a.name}{!a.liquid && a.kind === "cuenta" ? " 🔒" : ""}</b>
        <div className="val s" style={{ margin: "10px 0 8px" }}>{saldo === null ? "Sin datos" : eur(saldo, curOf(a))}</div>
        {lines.map(l => <div key={l}>{bold(l)}</div>)}</div>)}</div>
      <div className="cap">Saldo = al cierre del mes elegido (hoy, si es el mes en curso). Saldo medio = media de los saldos diarios del periodo; en el mes en curso se supone que mantienes el saldo de hoy.</div></>}
    {sub === "gastos" && <GastosPorCategoria S={S} V={V} gasto={gasto} cfg={cfg} st={st} reload={reload} ym={ym} toV={x => cv(x, base)} toBase={x => fx.conv(x, V, base, at) ?? x} prev={prev} premium={premium} />}
  </>;
}
