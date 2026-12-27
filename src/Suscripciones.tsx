// Pagos y cobros recurrentes (detectados y a mano) y previsión del saldo de las próximas semanas.
import { escribirImporte, importe } from "./numeros";
import { useMemo, useState } from "react";
import { accountMonthReport, curOf, eur } from "./model";
import { cardCycleTotal, holidaySet } from "./finance";
import { costeAnual, costeMensual, gastoVariableDiario, prever, proximosPagos, type Manual, type Recurrente } from "./analisis";
import { tipoOf } from "./model";
import { kindsOf } from "./cats";
import { today, type Ctx } from "./ui";
import { Linea } from "./Charts";

const CADA: Record<Recurrente["every"], string> = { semanal: "cada semana", mensual: "cada mes", trimestral: "cada 3 meses", anual: "cada año" };
const fechaCorta = (d: string) => d.split("-").reverse().slice(0, 2).join("/");

function FormManual({ onSave, onCancel, base }: { onSave: (m: Manual) => void; onCancel: () => void; base: string }) {
  const [f, setF] = useState({ name: "", amount: "", tipo: "gasto", day: "1", every: "1", mes: String(new Date().getMonth() + 1) });
  return <div className="box"><b>Pago o cobro periódico</b>
    <div className="cap">Para lo que aún no aparece en tus movimientos importados: alquiler, hipoteca, un seguro que pagas una vez al año…</div>
    <input placeholder="Nombre (p. ej. Alquiler)" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} />
    <div className="grid g2" style={{ margin: 0, gap: 8 }}>
      <select value={f.tipo} onChange={e => setF({ ...f, tipo: e.target.value })}><option value="gasto">Es un pago (sale)</option><option value="ingreso">Es un cobro (entra)</option></select>
      <input inputMode="decimal" placeholder={`Importe (${base})`} value={f.amount} onChange={e => setF({ ...f, amount: e.target.value })} /></div>
    <div className="grid g2" style={{ margin: 0, gap: 8 }}>
      <div><label className="l">Día del mes</label><input inputMode="numeric" value={f.day} onChange={e => setF({ ...f, day: e.target.value.replace(/\D/g, "").slice(0, 2) })} /></div>
      <div><label className="l">Se repite</label><select value={f.every} onChange={e => setF({ ...f, every: e.target.value })}><option value="1">Cada mes</option><option value="3">Cada 3 meses</option><option value="12">Cada año</option></select></div></div>
    {f.every !== "1" && <div><label className="l">{f.every === "12" ? "¿En qué mes?" : "Un mes en el que toca (los demás van de 3 en 3)"}</label><select value={f.mes} onChange={e => setF({ ...f, mes: e.target.value })}>{["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"].map((m, i) => <option key={m} value={i + 1}>{m}</option>)}</select></div>}
    <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
      <button className="pri red" disabled={!f.name.trim() || importe(f.amount) <= 0 || +f.day < 1 || +f.day > 31} onClick={() => onSave({ id: Date.now().toString(36), name: f.name.trim(), amount: (f.tipo === "gasto" ? -1 : 1) * importe(f.amount), day: +f.day, every: +f.every as 1 | 3 | 12, ...(f.every !== "1" ? { mes: +f.mes } : {}) })}>Guardar</button>
      <button className="pri" onClick={onCancel}>Cancelar</button></div></div>;
}

export function Suscripciones(ctx: Ctx & { recs: Recurrente[] }) {
  const { st, accs, txs, cfg, fx, reload, recs } = ctx, base = cfg.baseCurrency || "EUR", E = (n: number) => eur(n, base), hoy = today(), ym = hoy.slice(0, 7);
  const [nuevo, setNuevo] = useState(false), [dias, setDias] = useState("fin"), [diario, setDiario] = useState<string | null>(null);
  const cur = (r: Recurrente) => curOf(accs.find(a => a.id === r.accountId)), manuales = cfg.subsManuales ?? [], ign = cfg.subsIgnoradas ?? [];
  const save = async (p: Partial<typeof cfg>) => { await st.saveSettings({ ...cfg, ...p }); await reload(); };
  const gastos = recs.filter(r => !r.ingreso), ingresos = recs.filter(r => r.ingreso), conv = (r: Recurrente, x: number) => fx.conv(x, cur(r), base, hoy) ?? x;
  const mensual = gastos.reduce((s, r) => s + conv(r, costeMensual(r)), 0), anual = gastos.reduce((s, r) => s + conv(r, costeAnual(r)), 0);
  // Previsión: saldo líquido de hoy (igual que en Resumen), pagos esperados y tu gasto del día a día.
  const hol = useMemo(() => holidaySet([+ym.slice(0, 4) - 1, +ym.slice(0, 4), +ym.slice(0, 4) + 1], cfg.festivos, cfg.festivosNac !== false), [ym, cfg.festivos, cfg.festivosNac]);
  const saldo0 = useMemo(() => accs.reduce((s, a) => {
    const cv = (x: number) => fx.conv(x, curOf(a), base, hoy) ?? x, mine = txs.filter(t => t.accountId === a.id);
    if (a.kind === "tarjeta") return mine.length ? s + cv(cardCycleTotal(a, txs, ym, hol).total) : s;
    if (a.kind === "cuenta" && a.liquid && (mine.length || a.anchorDate !== undefined)) return s + cv(accountMonthReport(a, txs, ym, hoy).saldoHoy);
    return s; }, 0), [accs, txs, fx, base, hoy, ym, hol]);
  const finMes = new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5), 0)).toISOString().slice(0, 10), nDias = dias === "fin" ? Math.max(1, Math.round((Date.parse(finMes) - Date.parse(hoy)) / 86400000)) : +dias;
  const kinds = kindsOf(cfg), kindOf = new Map(accs.map(a => [a.id, a.kind])), vivos = recs.filter(r => { const a = accs.find(x => x.id === r.accountId); return a && ((a.kind === "cuenta" && a.liquid) || a.kind === "tarjeta"); });
  const est = useMemo(() => gastoVariableDiario(txs.filter(t => kindOf.get(t.accountId) !== "inversion"), hoy, recs, t => tipoOf(t, kindOf.get(t.accountId), kinds) === "gasto"), [txs, recs, hoy, accs, cfg]);
  const diarioN = diario === null ? est : importe(diario), hasta = new Date(Date.parse(hoy) + nDias * 86400000).toISOString().slice(0, 10);
  const eventos = useMemo(() => proximosPagos(vivos.map(r => ({ ...r, amount: conv(r, r.amount) })), manuales, hoy, hasta), [vivos, manuales, hoy, hasta, fx]);
  const serie = prever(saldo0, hoy, nDias, eventos, diarioN), minimo = cfg.minimoSaldo ?? 0, bajo = serie.reduce((m, p) => (p.saldo < m.saldo ? p : m), serie[0]), cruce = serie.find(p => p.saldo < minimo);
  const final = serie[serie.length - 1];
  return <>
    <div className="box"><b>Previsión de tu saldo</b>
      <div className="cap">Parto de tu dinero líquido de hoy ({E(saldo0)}), sumo y resto lo que se espera que entre y salga, y descuento tu gasto del día a día.</div>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "end", marginTop: 6 }}>
        <div><label className="l">Hasta</label><select style={{ width: 150 }} value={dias} onChange={e => setDias(e.target.value)}><option value="fin">Fin de mes</option><option value="30">30 días</option><option value="60">60 días</option><option value="90">90 días</option></select></div>
        <div><label className="l">Gasto diario normal ({base})</label><input inputMode="decimal" style={{ width: 110 }} defaultValue={escribirImporte(diarioN)} key={est} onBlur={e => setDiario(e.target.value)} /></div>
        <div><label className="l">Aviso si bajo de ({base})</label><input inputMode="decimal" style={{ width: 110 }} defaultValue={minimo ? escribirImporte(minimo) : ""} placeholder="0" onBlur={e => { const v = importe(e.target.value); if (v !== minimo) save({ minimoSaldo: v || undefined }); }} /></div></div>
      <div className="cap">Tu gasto diario estimado (últimos 3 meses, sin lo recurrente) es {E(est)}. Cámbialo si este mes será distinto.</div></div>
    <div className="box">
      <div className="grid g2" style={{ margin: 0 }}><div><div className="lab">{dias === "fin" ? "A fin de mes" : `Dentro de ${nDias} días`}</div><div className="val s" style={{ color: final.saldo < minimo ? "var(--bad)" : undefined }}>{E(final.saldo)}</div></div>
        <div><div className="lab">Punto más bajo</div><div className="val s" style={{ color: bajo.saldo < minimo ? "var(--bad)" : undefined }}>{E(bajo.saldo)}</div><div className="cap">{fechaCorta(bajo.fecha)}</div></div></div>
      {cruce ? <div className="warn" style={{ marginTop: 8 }}>⚠️ El <b>{fechaCorta(cruce.fecha)}</b> bajarás de {minimo > 0 ? `tus ${E(minimo)}` : "0 €"} (llegarás a {E(cruce.saldo)}). Mueve dinero antes o retrasa algún gasto.</div>
        : <div className="cap" style={{ marginTop: 8 }}>🟢 No bajas de {minimo > 0 ? E(minimo) : "0 €"} en este periodo.</div>}
      <Linea labels={serie.map(p => fechaCorta(p.fecha))} series={[{ name: "Saldo previsto", values: serie.map(p => p.saldo), color: "var(--blue)" }, ...(minimo > 0 ? [{ name: "Tu mínimo", values: serie.map(() => minimo), color: "var(--c-out)", dashed: true }] : [])]} puntos={false} />
      {eventos.length > 0 ? <details open><summary>Próximos movimientos ({eventos.length})</summary>{eventos.slice(0, 15).map((e, i) => <div className="row" key={i} style={{ padding: "4px 0" }}><span>{fechaCorta(e.date)} · {e.name}</span><b className="amt" style={{ color: e.amount > 0 ? "var(--green)" : undefined }}>{E(e.amount)}</b></div>)}</details>
        : <div className="cap" style={{ marginTop: 6 }}>No tengo pagos esperados en este periodo: la previsión solo resta tu gasto diario.</div>}</div>
    <div className="box"><b>Lo que se repite</b>
      {gastos.length ? <div className="cap">Detecto <b>{gastos.length}</b> pagos recurrentes que suman <b>{E(mensual)}</b> al mes (<b>{E(anual)}</b> al año){ingresos.length ? ` y ${ingresos.length} cobro${ingresos.length > 1 ? "s" : ""} regular${ingresos.length > 1 ? "es" : ""}` : ""}. Si alguno no lo es, quítalo con ✕; si falta alguno, añádelo a mano.</div>
        : <div className="cap">Aún no detecto pagos que se repitan. Hacen falta al menos 3 meses de movimientos para ver una pauta mensual. Mientras tanto puedes añadirlos a mano.</div>}</div>
    {gastos.length > 0 && <div className="box" style={{ padding: "4px 16px" }}>{gastos.map(r => <div className="row" key={r.key + r.accountId} style={{ alignItems: "center" }}>
      <span>{r.name}<span className="cap" style={{ display: "block" }}>{CADA[r.every]} · próximo ≈ {fechaCorta(r.next)} · {E(conv(r, costeAnual(r)))}/año</span>{r.subida && <span className="cap bad" style={{ display: "block" }}>Ha subido de {eur(r.subida.de, cur(r))} a {eur(r.subida.a, cur(r))}</span>}</span>
      <span style={{ whiteSpace: "nowrap" }}><b className="amt">{eur(r.amount, cur(r))}</b> <button className="ib" style={{ width: 32, height: 32, fontSize: 12, display: "inline-grid" }} title="No es recurrente" aria-label={`${r.name} no es recurrente`} onClick={() => save({ subsIgnoradas: [...ign, r.key] })}>✕</button></span></div>)}</div>}
    {ingresos.length > 0 && <div className="box"><b>Cobros regulares</b>{ingresos.map(r => <div className="row" key={r.key + r.accountId}><span>{r.name}<span className="cap"> · {CADA[r.every]} · próximo ≈ {fechaCorta(r.next)}</span></span><b className="amt" style={{ color: "var(--green)" }}>{eur(r.amount, cur(r))}</b></div>)}</div>}
    {manuales.length > 0 && <div className="box"><b>Los que has añadido tú</b>{manuales.map(m => <div className="row" key={m.id}><span>{m.name}<span className="cap"> · día {m.day}{m.every === 1 ? " de cada mes" : m.every === 3 ? " cada 3 meses" : " una vez al año"}</span></span>
      <span><b className="amt" style={{ color: m.amount > 0 ? "var(--green)" : undefined }}>{E(m.amount)}</b> <button className="ib" style={{ width: 28, height: 28, fontSize: 12, display: "inline-grid" }} title="Quitar" onClick={() => save({ subsManuales: manuales.filter(x => x.id !== m.id) })}>✕</button></span></div>)}</div>}
    {ign.length > 0 && <details><summary>Descartados ({ign.length})</summary><div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>{ign.map(k => <button key={k} className="pri" onClick={() => save({ subsIgnoradas: ign.filter(x => x !== k) })}>↩ {k}</button>)}</div></details>}
    {nuevo ? <FormManual base={base} onCancel={() => setNuevo(false)} onSave={async m => { await save({ subsManuales: [...manuales, m] }); setNuevo(false); }} /> : <button className="pri red" onClick={() => setNuevo(true)}>Añadir a mano</button>}</>;
}
