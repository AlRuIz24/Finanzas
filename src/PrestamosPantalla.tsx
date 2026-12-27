// Préstamos e hipotecas: cuota, deuda pendiente, intereses y simulador de amortización anticipada.
import { importe } from "./numeros";
import { useMemo, useState } from "react";
import { eur } from "./model";
import { ahorroAmortizar, cuadro, resumenPrestamo, type Prestamo } from "./prestamos";
import { num, today, type Ctx } from "./ui";

const fecha = (d: string) => d.split("-").reverse().join("/");
const plazoTxt = (m: number) => (m <= 0 ? "ya" : m < 24 ? `${m} meses` : `${Math.floor(m / 12)} años${m % 12 ? ` y ${m % 12} meses` : ""}`);

function Form({ ini, base, onSave, onCancel }: { ini: Prestamo; base: string; onSave: (p: Prestamo) => void; onCancel: () => void }) {
  const [f, setF] = useState({ name: ini.name, principal: ini.principal ? String(ini.principal) : "", rate: ini.principal ? String(ini.rate) : "", years: ini.principal ? String(ini.months / 12) : "", start: ini.start, valor: ini.valor ? String(ini.valor) : "" });
  const ok = f.name.trim() && importe(f.principal) > 0 && num(f.years) > 0 && /^\d{4}-\d{2}-\d{2}$/.test(f.start);
  return <div className="box"><b>{ini.principal ? "Editar préstamo" : "➕ Nuevo préstamo o hipoteca"}</b>
    <input placeholder="Nombre (p. ej. Hipoteca piso, coche)" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} />
    <div className="grid g2" style={{ margin: 0, gap: 8 }}>
      <div><label className="l">Importe concedido ({base})</label><input inputMode="decimal" value={f.principal} onChange={e => setF({ ...f, principal: e.target.value })} /></div>
      <div><label className="l">Interés anual, %</label><input inputMode="decimal" value={f.rate} onChange={e => setF({ ...f, rate: e.target.value })} /></div>
      <div><label className="l">Plazo, en años</label><input inputMode="decimal" value={f.years} onChange={e => setF({ ...f, years: e.target.value })} /></div>
      <div><label className="l">Fecha de firma</label><input type="date" value={f.start} onChange={e => setF({ ...f, start: e.target.value })} /></div></div>
    <label className="l">¿Cuánto vale lo que compraste? ({base}, opcional)</label><input inputMode="decimal" placeholder="p. ej. el valor de la vivienda" value={f.valor} onChange={e => setF({ ...f, valor: e.target.value })} />
    <div className="cap">Si lo pones, ese valor suma a tu patrimonio neto (y la deuda resta); si no, solo verás la deuda restando. La primera cuota se paga un mes después de la firma. Si el tipo es variable, pon el actual y luego añade las revisiones.</div>
    <div style={{ display: "flex", gap: 8, marginTop: 8 }}><button className="pri red" disabled={!ok} onClick={() => onSave({ ...ini, name: f.name.trim(), principal: importe(f.principal), rate: num(f.rate), months: Math.round(num(f.years) * 12), start: f.start, ...(importe(f.valor) > 0 ? { valor: importe(f.valor) } : { valor: undefined }) })}>Guardar</button><button className="pri" onClick={onCancel}>Cancelar</button></div></div>;
}

function Tarjeta({ p, base, onChange, onEdit, onDelete }: { p: Prestamo; base: string; onChange: (p: Prestamo) => void; onEdit: () => void; onDelete: () => void }) {
  const E = (n: number) => eur(n, base), hoy = today(), c = useMemo(() => cuadro(p), [p]), R = resumenPrestamo(p, hoy, c), [imp, setImp] = useState(""), [modo, setModo] = useState<"plazo" | "cuota">("plazo"), [sure, setSure] = useState(false);
  const [rev, setRev] = useState({ date: hoy, rate: "" }), sim = importe(imp) > 0 && importe(imp) < R.saldo ? ahorroAmortizar(p, importe(imp), hoy, modo) : null;
  const anios = useMemo(() => { const m = new Map<string, { i: number; k: number; s: number }>(); for (const x of c) { const y = x.date.slice(0, 4), a = m.get(y) ?? { i: 0, k: 0, s: 0 }; a.i += x.interes; a.k += x.capital; a.s = x.saldo; m.set(y, a); } return [...m]; }, [c]);
  return <div className="box">
    <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}><b>🏠 {p.name}</b><b className="amt">{E(p.principal)}</b></div>
    <div className="cap">{p.rate.toString().replace(".", ",")} % · {plazoTxt(p.months)} · firmado el {fecha(p.start)}</div>
    <div className="prog"><i style={{ width: R.pctAmortizado + "%" }} /></div>
    <div className="grid g3" style={{ margin: 0 }}>
      <div><div className="lab">Cuota</div><div className="val s" style={{ fontSize: "1.3rem" }}>{E(R.cuota)}</div></div>
      <div><div className="lab">Te falta por pagar</div><div className="val s" style={{ fontSize: "1.3rem" }}>{E(R.saldo)}</div></div>
      <div><div className="lab">Amortizado</div><div className="val s" style={{ fontSize: "1.3rem" }}>{R.pctAmortizado.toFixed(0)} %</div></div></div>
    <div className="cap" style={{ marginTop: 6 }}>{R.pagadas} de {R.total} cuotas pagadas · {R.proxima ? `próxima el ${fecha(R.proxima.date)}` : "terminado"} · acaba en {R.fin ? fecha(R.fin) : "—"}. Intereses pagados: {E(R.interesesPagados)} · por pagar: {E(R.interesesRestantes)}.</div>
    {R.saldo > 0 && <div className="box" style={{ background: "var(--sec)", margin: "10px 0" }}><b>💡 ¿Y si amortizo?</b>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 4 }}><input inputMode="decimal" style={{ width: 120 }} placeholder={`Importe (${base})`} value={imp} onChange={e => setImp(e.target.value)} />
        <select style={{ width: "auto" }} value={modo} onChange={e => setModo(e.target.value as "plazo" | "cuota")}><option value="plazo">Acortar el plazo</option><option value="cuota">Bajar la cuota</option></select></div>
      {sim && <div style={{ marginTop: 6 }}>Te ahorras <b>{E(sim.interesesAhorrados)}</b> en intereses{modo === "plazo" ? <>, terminas <b>{plazoTxt(sim.mesesMenos)}</b> antes (en {fecha(sim.finNuevo)}).</> : <> y la cuota baja de {E(sim.cuotaAntes)} a <b>{E(sim.cuotaNueva)}</b>.</>}
        <div><button className="pri" style={{ marginTop: 6 }} onClick={() => { onChange({ ...p, extras: [...(p.extras ?? []), { date: hoy, amount: importe(imp), modo }] }); setImp(""); }}>Ya la he hecho: apuntarla</button></div></div>}
      {importe(imp) >= R.saldo && importe(imp) > 0 && <div className="cap">Eso es más de lo que te queda por pagar: sería cancelarlo del todo.</div>}</div>}
    <details><summary>Cuadro por años</summary><table style={{ width: "100%", fontSize: ".9rem" }}><thead><tr><th style={{ textAlign: "left" }}>Año</th><th>Intereses</th><th>Capital</th><th>Debes al final</th></tr></thead><tbody>
      {anios.map(([y, a]) => <tr key={y}><td>{y}</td><td style={{ textAlign: "right" }}>{E(a.i)}</td><td style={{ textAlign: "right" }}>{E(a.k)}</td><td style={{ textAlign: "right" }}>{E(a.s)}</td></tr>)}</tbody></table></details>
    <details><summary>Revisiones de tipo ({p.revisiones?.length ?? 0}) y amortizaciones hechas ({p.extras?.length ?? 0})</summary>
      {(p.revisiones ?? []).map((r, i) => <div className="row" key={"r" + i}><span>Desde el {fecha(r.date)}: {r.rate.toString().replace(".", ",")} %</span><button className="ib" style={{ width: 28, height: 28, display: "inline-grid" }} onClick={() => onChange({ ...p, revisiones: (p.revisiones ?? []).filter((_, j) => j !== i) })}>✕</button></div>)}
      {(p.extras ?? []).map((x, i) => <div className="row" key={"x" + i}><span>{fecha(x.date)}: amortizaste {E(x.amount)} ({x.modo === "plazo" ? "acortando plazo" : "bajando cuota"})</span><button className="ib" style={{ width: 28, height: 28, display: "inline-grid" }} onClick={() => onChange({ ...p, extras: (p.extras ?? []).filter((_, j) => j !== i) })}>✕</button></div>)}
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 6, alignItems: "center" }}><span className="cap">Cambio de tipo (p. ej. revisión del Euribor) desde</span><input type="date" style={{ width: 150 }} value={rev.date} onChange={e => setRev({ ...rev, date: e.target.value })} />
        <input inputMode="decimal" style={{ width: 80 }} placeholder="% nuevo" value={rev.rate} onChange={e => setRev({ ...rev, rate: e.target.value })} /><button className="pri" disabled={!rev.rate} onClick={() => { onChange({ ...p, revisiones: [...(p.revisiones ?? []), { date: rev.date, rate: num(rev.rate) }] }); setRev({ ...rev, rate: "" }); }}>Añadir</button></div></details>
    <div style={{ display: "flex", gap: 8, marginTop: 8 }}><button className="pri" onClick={onEdit}>Editar</button>
      <button className="pri" style={{ color: "var(--bad)" }} onClick={() => { if (!sure) return setSure(true); onDelete(); }}>{sure ? "¿Seguro? Pulsa otra vez" : "Borrar"}</button></div></div>;
}

export function Prestamos({ st, cfg, reload }: Ctx) {
  const base = cfg.baseCurrency || "EUR", ps = cfg.prestamos ?? [], [edit, setEdit] = useState<string | null>(null), save = async (x: Prestamo[]) => { await st.saveSettings({ ...cfg, prestamos: x }); await reload(); setEdit(null); };
  const debe = ps.reduce((s, p) => s + resumenPrestamo(p, today()).saldo, 0);
  return <>
    {!ps.length && edit === null && <div className="info">Apunta tu hipoteca o un préstamo y te diré cuánto te queda, cuánto pagas de intereses y <b>qué pasa si amortizas</b> una parte. Además se resta de tu patrimonio neto en Análisis.</div>}
    {ps.length > 0 && <div className="cap" style={{ marginBottom: 8 }}>Debes en total <b>{eur(debe, base)}</b>. Se resta de tu patrimonio neto{ps.some(p => p.valor) ? " y el valor de lo que compraste se suma" : " (pon el valor de lo que compraste y también se sumará)"}.</div>}
    {ps.map(p => edit === p.id ? <Form key={p.id} ini={p} base={base} onCancel={() => setEdit(null)} onSave={x => save(ps.map(y => (y.id === p.id ? x : y)))} />
      : <Tarjeta key={p.id} p={p} base={base} onChange={x => save(ps.map(y => (y.id === p.id ? x : y)))} onEdit={() => setEdit(p.id)} onDelete={() => save(ps.filter(y => y.id !== p.id))} />)}
    {edit === "nuevo" ? <Form ini={{ id: Date.now().toString(36), name: "", principal: 0, rate: 0, months: 0, start: today() }} base={base} onCancel={() => setEdit(null)} onSave={x => save([...ps, x])} /> : <button className="pri red" onClick={() => setEdit("nuevo")}>➕ Añadir préstamo o hipoteca</button>}
    <div className="cap" style={{ marginTop: 10 }}>Cálculo con cuota fija (sistema francés). Las cifras de tu banco pueden variar unos euros por redondeos, comisiones o seguros vinculados.</div></>;
}
