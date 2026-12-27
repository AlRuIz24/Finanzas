// Pantalla principal: capital, ingresos y gasto del mes, tus cuentas, qué hacer para ganar más y en qué gastas.
import { useMemo, useState } from "react";
import { type Account } from "./store";
import { monthSummary, accountMonthReport, eur, curOf, toView } from "./model";
import { CURRENCIES } from "./fx";
import { kindsOf } from "./cats";
import { today, useVals, type Ctx } from "./ui";
import { Anillo, Pila, type DatosAnillo } from "./Portada";
import { planBancos } from "./planBancos";
import { Recordatorios } from "./Recordatorios";
import { Icono } from "./iconos";
import { tierInterest, IRPF } from "./bonus";
import { cardCycleTotal, holidaySet, investBalance, invMonthGain } from "./finance";
import { useAnalisis } from "./useAnalisis";
import { GastosPorCategoria } from "./Presupuestos";
import { TuMes } from "./TuMes";
import { ImporteEditable } from "./ImporteEditable";

const MESES = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];

const ORDEN = { cuenta: 0, tarjeta: 1, inversion: 2 } as const;
const dm = (d: string) => `${d.slice(8)}/${d.slice(5, 7)}`;

export function Resumen(ctx: Ctx) {
  const { st, accs, txs, cfg, fx, reload, ir, abrir } = ctx, premium = ctx.premium !== false;
  const { recs } = useAnalisis({ accs, txs, cfg });
  const vals = useVals(st, accs);
  const hoy = today(), months = [...new Set([...txs.map(t => t.date.slice(0, 7)), hoy.slice(0, 7)])].sort().reverse();
  const withData = [...new Set(txs.map(t => t.date.slice(0, 7)))].sort().reverse();
  const [ym, setYm] = useState(withData[0] ?? months[0]);
  const [y, m] = ym.split("-").map(Number), dim = new Date(y, m, 0).getDate(), isNow = ym === hoy.slice(0, 7);
  const fin = `${ym}-${String(dim).padStart(2, "0")}`;
  const hol = useMemo(() => holidaySet([y - 1, y, y + 1], cfg.festivos, cfg.festivosNac !== false), [y, cfg.festivos, cfg.festivosNac]);
  const base = cfg.baseCurrency || "EUR", V = (premium && cfg.viewCurrency) || base, at = fin < hoy ? fin : hoy, cv = (x: number, from: string) => fx.conv(x, from, V, at) ?? x;
  const vt = toView(txs, accs, V, fx), S = monthSummary(vt, accs, ym, kindsOf(cfg), !!cfg.gastoBruto, { hol }), budget = cv(cfg.budget, base);
  const prev = withData.filter(m2 => m2 < ym).slice(0, 3).map(m2 => monthSummary(vt, accs, m2, kindsOf(cfg), !!cfg.gastoBruto, { hol }).porCategoria);
  const cero = (n: number) => { const x = Math.round(n); return eur(x, V).replace(/[,.]00(?=\D*$)/, ""); }, abajo = (n: number) => cero(Math.floor(n + 1e-9));      // en grande, sin céntimos
  const mesAnt = withData.find(x => x < ym), A = mesAnt ? monthSummary(vt, accs, mesAnt, kindsOf(cfg), !!cfg.gastoBruto, { hol }) : null, antes = (n: number | undefined) => (n === undefined ? undefined : `${MESES[+mesAnt!.slice(5) - 1].slice(0, 3).toLowerCase()}: ${cero(n)}`);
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
    if (a.kind === "tarjeta") { const c = cardCycleTotal(a, txs, ym, hol); return { a, saldo: mine.length ? c.total : null, lines: a.debito ? ["Lo que pagas con ella sale al momento de tu cuenta."] : [`Compras del ciclo: del ${dm(c.desde)} al ${dm(c.hasta)}`] }; }
    if (!mine.length && a.anchorDate === undefined) return { a, saldo: null, lines: ["No hay datos"] };
    const R = accountMonthReport(a, txs, ym, hoy), lines = [`Saldo medio del mes: **${eur(R.mediaProyectada, curOf(a))}**`];
    if (a.anchorDate === undefined) lines.push(`Sin saldo conocido: calculado sumando los movimientos desde el ${mine.map(t => t.date).sort()[0]}.`);
    const b = isNow ? (a.bonuses ?? []).filter(x => x.kind === "saldo_medio" && x.threshold > R.mediaProyectada).sort((p, q) => p.threshold - q.threshold)[0] : undefined;
    if (b) lines.push(`Sube **${eur(Math.ceil(b.threshold - R.mediaProyectada), curOf(a)).replace(/,00(?=\D*$)/, "")}** el saldo medio y cobra **${eur(b.amount, curOf(a)).replace(/,00(?=\D*$)/, "")}**`);
    return { a, saldo: R.saldoHoy, lines };
  });
  const interes = accs.filter(a => a.kind === "cuenta" && a.tiers?.length).reduce((t, a) => { const R = accountMonthReport(a, txs, ym, hoy), dim2 = Math.round((Date.parse(R.hasta) - Date.parse(R.desde)) / 86400000) + 1; return t + cv(tierInterest(R.mediaProyectada, a.tiers!, a.tierMode, dim2)[0] * (1 - IRPF), curOf(a)); }, 0);
  const counted = rows.filter(r => r.saldo !== null);
  const liquido = counted.filter(r => r.a.liquid || r.a.kind === "tarjeta").reduce((s, r) => s + cv(r.saldo as number, curOf(r.a)), 0);
  const total = counted.reduce((s, r) => s + cv(r.saldo as number, curOf(r.a)), 0), noLiq = counted.filter(r => !r.a.liquid && r.a.kind !== "tarjeta");
  const bold = (t: string) => t.split("**").map((x, i) => (i % 2 ? <b key={i}>{x}</b> : x));
  const bancos = useMemo(() => (premium && isNow ? planBancos(accs.filter(a => curOf(a) === base), txs, cfg, hoy) : null), [premium, isNow, accs, txs, cfg, base, hoy]);
  const mov = bancos?.T.moves[0], anillo: DatosAnillo = !cfg.budget
    ? { arriba: S.ahorro >= 0 ? (isNow ? "Llevas ahorrado" : "Ahorraste") : "Gastas de más", numero: cero(Math.abs(S.ahorro)), abajo: S.ingresos > 0 && S.ahorro > 0 ? `el ${Math.round(S.ahorro / S.ingresos * 100)} % de lo que entra` : undefined, parte: S.ingresos > 0 ? S.ahorro / S.ingresos : 0, leyenda: "Ahorro del mes" }
    : quedan < 0 ? { arriba: isNow ? "Te has pasado" : "Te pasaste", numero: cero(-quedan), abajo: `de ${cero(budget)}`, parte: 1, pasado: true, leyenda: `Has gastado el ${pc.toFixed(0)} % de tu límite` }
      : { arriba: isNow ? "Te quedan" : "Te quedaron", numero: abajo(quedan), abajo: isNow ? `${abajo(quedan / dias)} al día` : `de ${cero(budget)}`, parte: pc / 100, leyenda: `Has gastado el ${pc.toFixed(0)} % de tu límite` };
  const filas = [...rows].sort((p, q) => ORDEN[p.a.kind] - ORDEN[q.a.kind]).map(x => ({ a: x.a, saldo: x.saldo === null ? (x.a.debito ? "Al momento" : "Sin datos") : eur(x.saldo, curOf(x.a)), detalle: x.lines.map(l => <>{bold(l)}</>) }));
  return <>
    <div className="hero"><div className="mes"><label><span className="oculto">Mes</span><select value={ym} onChange={e => setYm(e.target.value)}>{months.map(x => <option key={x} value={x}>{MESES[+x.slice(5) - 1]}{x.slice(0, 4) === hoy.slice(0, 4) ? "" : " " + x.slice(0, 4)}</option>)}</select></label>
      {(!!cfg.viewCurrency && V !== base || new Set([base, ...accs.map(curOf)]).size > 1) && <label><span className="oculto">Ver el total en</span><select value={V} onChange={async e => { await st.saveSettings({ ...cfg, viewCurrency: e.target.value }); await reload(); }}>
        {[...new Set([V, base, ...accs.map(curOf), ...CURRENCIES])].map(c => <option key={c} value={c} disabled={!premium && c !== V}>{c}{!premium && c !== V ? " 🔒" : ""}</option>)}</select></label>}</div>
      <Anillo d={anillo} />
      <div className="tres">{([["Ha entrado", S.ingresos, A?.ingresos], ["Has gastado", gasto, A?.gasto], ["Ahorro", S.ahorro, A?.ahorro]] as const).map(([t, n, a]) => <div key={t}><span>{t}</span><b>{cero(n)}</b>{a !== undefined && <small>{antes(a)}</small>}</div>)}</div></div>
    {sinCambio.length > 0 && <div className="warn">Aún no tengo el cambio de {sinCambio.join(", ")}: hace falta conexión una vez para bajarlo (se guarda), o puedes ponerlo a mano en Ajustes. Mientras tanto esas cuentas se suman sin convertir.</div>}
    {bancos && bancos.R.plan.neto >= 1 && ir && <button className="oferta" onClick={() => ir("inversion", "bonos")}><span className="mon"><Icono n="moneda" t={40} /></span><span><b>Puedes ganar {cero(Math.floor(bancos.R.plan.neto))} al mes</b><small>{mov ? `Pasa ${cero(mov[2])} de ${mov[0]} a ${mov[1]}` : "Con las bonificaciones de tus bancos"}</small></span><Icono n="derecha" /></button>}
    {!ctx.demo && <Recordatorios {...ctx} />}
    <div className="dos"><section>
      <div className="tit"><h2>Tus cuentas</h2><b>{eur(liquido, V)}</b></div>
      <div className="cap" style={{ margin: "-4px 0 10px" }}>Dinero disponible, descontando lo que debes en tarjetas.{noLiq.length > 0 && <> Con lo que no es líquido, <b>{eur(total, V)}</b>.</>}</div>
      <Pila filas={filas} />
      {!ctx.demo && <button className="lnk" style={{ margin: "14px 0 4px" }} onClick={() => abrir?.("cuentas")}>Añadir o editar cuentas</button>}
      {interes > 0 && <div className="row"><span>Intereses del mes <span className="cap">netos de IRPF</span></span><b className="amt">{eur(interes, V)}</b></div>}
      {cardsHabil.length > 0 && <div className="cap" style={{ marginTop: 8 }}>Las compras con tarjeta cuentan por el ciclo de cada tarjeta, no por mes natural: {cardsHabil.map(a => { const c = cardCycleTotal(a, txs, ym, hol); return `${a.name} del ${dm(c.desde)} al ${dm(c.hasta)} (sin incluir)`; }).join(" · ")}.</div>}
    </section><section>
      <TuMes ym={ym} esActual={isNow} gasto={gasto} ingresos={S.ingresos} limite={0} sinTotales diasQuedan={dias} porCategoria={S.porCategoria} moneda={V} recs={recs} manuales={cfg.subsManuales ?? []} hoy={hoy} />
      {!cfg.budget && <div className="box"><b>Ponte un límite de gasto</b><div className="cap">Escribe cuánto quieres gastar como mucho al mes y el anillo te dirá cuánto te queda. Es opcional.</div>
        <ImporteEditable label="Límite al mes" moneda={base} valor={undefined} auto={0} origen="" onSave={async n => { if (!n) return; await st.saveSettings({ ...(await st.settings()), budget: n }); await reload(); }} /></div>}
      <div className="tit"><h2>En qué gastas</h2><b>{eur(gasto, V)}</b></div>
      <GastosPorCategoria S={S} V={V} gasto={gasto} cfg={cfg} st={st} reload={reload} ym={ym} toV={x => cv(x, base)} toBase={x => fx.conv(x, V, base, at) ?? x} prev={prev} premium={premium} />
    </section></div>
  </>;
}
