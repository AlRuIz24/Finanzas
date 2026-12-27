// Gastos compartidos: personas, quién pagó, cuánto toca a cada uno y quién debe a quién.
import { importe } from "./numeros";
import { useRef, useState } from "react";
import { eur } from "./model";
import { casaVacia, escribirCasa, fusionar, leerCasa, partesDe, resumenMes, saldos, sugerirPagos, type Casa, type Gasto } from "./casa";
import { descargar, num, today, type Ctx } from "./ui";

const MES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const id = () => crypto.randomUUID().replace(/-/g, "").slice(0, 16);

function FormGasto({ casa, base, onSave, onCancel, ini }: { casa: Casa; base: string; onSave: (g: Gasto) => void; onCancel: () => void; ini?: Partial<Gasto> }) {
  const yo = casa.yo && casa.personas.includes(casa.yo) ? casa.yo : casa.personas[0];
  const [f, setF] = useState({ concept: ini?.concept ?? "", amount: ini?.amount ? String(ini.amount).replace(".", ",") : "", date: ini?.date ?? today(), pagador: yo, reparto: "igual" as Gasto["reparto"], part: casa.personas, valores: {} as Record<string, string> });
  const leer = f.reparto === "pct" ? num : importe;
  const total = importe(f.amount), tog = (p: string) => setF({ ...f, part: f.part.includes(p) ? f.part.filter(x => x !== p) : [...f.part, p] });
  const sumaV = f.part.reduce((s, p) => s + leer(f.valores[p] ?? ""), 0), objetivo = f.reparto === "pct" ? 100 : total;
  const ok = f.concept.trim() && total > 0 && f.part.length > 0 && (f.reparto === "igual" || Math.abs(sumaV - objetivo) < 0.01);
  return <div className="box"><b>➕ Nuevo gasto compartido</b>
    <input placeholder="¿Qué es? (p. ej. Compra semanal, luz, cena)" value={f.concept} onChange={e => setF({ ...f, concept: e.target.value })} />
    <div className="grid g2" style={{ margin: 0, gap: 8 }}><div><label className="l">Importe ({base})</label><input inputMode="decimal" value={f.amount} onChange={e => setF({ ...f, amount: e.target.value })} /></div><div><label className="l">Fecha</label><input type="date" value={f.date} onChange={e => setF({ ...f, date: e.target.value })} /></div></div>
    <label className="l">¿Quién ha pagado?</label><select value={f.pagador} onChange={e => setF({ ...f, pagador: e.target.value })}>{casa.personas.map(p => <option key={p}>{p}</option>)}</select>
    <label className="l">¿Cómo se reparte?</label><select value={f.reparto} onChange={e => setF({ ...f, reparto: e.target.value as Gasto["reparto"] })}><option value="igual">A partes iguales</option><option value="pct">Por porcentajes</option><option value="importes">Con importes exactos</option></select>
    <label className="l">{f.reparto === "igual" ? "Entre quién se reparte" : "Lo que toca a cada uno"}</label>
    {casa.personas.map(p => <div key={p} style={{ display: "flex", gap: 8, alignItems: "center", margin: "4px 0" }}>
      <label style={{ display: "flex", gap: 6, alignItems: "center", flex: 1 }}><input type="checkbox" style={{ width: "auto", minHeight: 0 }} checked={f.part.includes(p)} onChange={() => tog(p)} />{p}</label>
      {f.reparto !== "igual" && f.part.includes(p) && <input inputMode="decimal" style={{ width: 90 }} placeholder={f.reparto === "pct" ? "%" : base} value={f.valores[p] ?? ""} onChange={e => setF({ ...f, valores: { ...f.valores, [p]: e.target.value } })} />}</div>)}
    {f.reparto !== "igual" && <div className={Math.abs(sumaV - objetivo) < 0.01 ? "cap" : "bad"}>{Math.abs(sumaV - objetivo) < 0.01 ? "✅ Cuadra" : `Suma ${sumaV.toFixed(2).replace(".", ",")} y debería ser ${objetivo.toFixed(2).replace(".", ",")}`}</div>}
    <div style={{ display: "flex", gap: 8, marginTop: 8 }}><button className="pri red" disabled={!ok} onClick={() => onSave({ id: id(), date: f.date, concept: f.concept.trim(), amount: Math.round(total * 100) / 100, pagador: f.pagador, reparto: f.reparto, participantes: f.part, ...(f.reparto !== "igual" ? { partes: Object.fromEntries(f.part.map(p => [p, leer(f.valores[p] ?? "")])) } : {}), ...(ini?.txKey ? { txKey: ini.txKey } : {}), u: Date.now() })}>Guardar gasto</button>
      <button className="pri" onClick={onCancel}>Cancelar</button></div></div>;
}

export function Compartidos({ st, cfg, reload }: Ctx) {
  const casa = cfg.casa ?? casaVacia(), base = cfg.baseCurrency || "EUR", E = (n: number) => eur(n, base), [nombre, setNombre] = useState(""), [nuevo, setNuevo] = useState(false), [msg, setMsg] = useState("");
  const hoy = today(), [ym, setYm] = useState(hoy.slice(0, 7)), fich = useRef<HTMLInputElement>(null);
  const save = async (c: Casa) => { await st.saveSettings({ ...cfg, casa: c }); await reload(); };
  const yo = casa.yo && casa.personas.includes(casa.yo) ? casa.yo : casa.personas[0], net = saldos(casa), pagos = sugerirPagos(net), usados = new Set(casa.gastos.filter(g => !g.borrado).flatMap(g => [g.pagador, ...g.participantes]).concat(casa.pagos.filter(p => !p.borrado).flatMap(p => [p.de, p.a])));
  const meses = [...new Set([hoy.slice(0, 7), ...casa.gastos.filter(g => !g.borrado).map(g => g.date.slice(0, 7))])].sort().reverse(), R = resumenMes(casa, ym), lista = casa.gastos.filter(g => !g.borrado && g.date.startsWith(ym)).sort((a, b) => b.date.localeCompare(a.date));
  const importar = async (f: File) => { const o = leerCasa(await f.text()); if (!o) return setMsg("Ese archivo no es de gastos compartidos."); const r = fusionar(casa, o); await save(r.casa); setMsg(r.nuevos + r.cambiados ? `Importado: ${r.nuevos} nuevos y ${r.cambiados} actualizados.` : "Ya lo tenías todo: no había nada nuevo."); };
  const enviar = async () => { const txt = escribirCasa(casa), nom = `casa-${hoy}.json`, file = new File([txt], nom, { type: "application/json" });
    if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], title: "Gastos compartidos" }); return; } catch { /* cancelado: descargamos */ } }
    descargar(txt, nom, "application/json"); };
  if (!casa.personas.length) return <div className="box"><b>👥 ¿Con quién compartes gastos?</b>
    <div className="cap">Añade a las personas con las que repartes gastos (pareja, compañeros de piso, familia), incluido tú. Yo me encargo de las cuentas: quién pagó, cuánto toca a cada uno y quién debe a quién.</div>
    <div style={{ display: "flex", gap: 6, marginTop: 8 }}><input placeholder="Nombre" value={nombre} onChange={e => setNombre(e.target.value)} onKeyDown={e => { if (e.key === "Enter" && nombre.trim()) { save({ ...casa, personas: [nombre.trim()], yo: nombre.trim() }); setNombre(""); } }} />
      <button className="pri red" disabled={!nombre.trim()} onClick={() => { save({ ...casa, personas: [nombre.trim()], yo: nombre.trim() }); setNombre(""); }}>Ese soy yo</button></div>
    <div className="cap" style={{ marginTop: 8 }}>¿Ya te han enviado un archivo de gastos compartidos? <button className="pri" onClick={() => fich.current?.click()}>📥 Importarlo</button></div>
    <input ref={fich} type="file" accept=".json" hidden onChange={e => { const f = e.target.files?.[0]; if (f) importar(f); e.target.value = ""; }} />{msg && <p>{msg}</p>}</div>;
  return <>
    <div className="box"><b>⚖️ Cómo estáis</b>
      {pagos.length === 0 ? <div style={{ margin: "6px 0" }}>✅ Estáis en paz: nadie debe nada a nadie.</div> : pagos.map((p, i) => <div className="row" key={i} style={{ alignItems: "center" }}>
        <span>{p.de === yo ? <>Debes <b>{E(p.amount)}</b> a <b>{p.a}</b></> : p.a === yo ? <><b>{p.de}</b> te debe <b>{E(p.amount)}</b></> : <><b>{p.de}</b> debe <b>{E(p.amount)}</b> a <b>{p.a}</b></>}</span>
        <button className="pri" onClick={() => save({ ...casa, pagos: [...casa.pagos, { id: id(), date: hoy, de: p.de, a: p.a, amount: p.amount, u: Date.now() }] })}>Ya está pagado</button></div>)}
      <div className="cap" style={{ marginTop: 6 }}>«Ya está pagado» apunta que se ha hecho esa transferencia y deja la cuenta a cero.</div></div>
    {nuevo ? <FormGasto casa={casa} base={base} onCancel={() => setNuevo(false)} onSave={async g => { await save({ ...casa, gastos: [...casa.gastos, g] }); setNuevo(false); }} /> : <button className="pri red" onClick={() => setNuevo(true)}>➕ Añadir gasto compartido</button>}
    <div style={{ display: "flex", gap: 8, alignItems: "center", margin: "14px 0 6px" }}><select style={{ width: "auto" }} value={ym} onChange={e => setYm(e.target.value)}>{meses.map(m => <option key={m} value={m}>{MES[+m.slice(5) - 1]} {m.slice(0, 4)}</option>)}</select>
      <span className="cap">{R.total ? <>Gastado en común: <b>{E(R.total)}</b>{Object.keys(R.pagado).length > 0 && <> · puso {Object.entries(R.pagado).map(([p, v]) => `${p} ${E(v)}`).join(", ")}</>}</> : "Sin gastos este mes."}</span></div>
    {lista.length > 0 && <div className="box" style={{ padding: "4px 16px" }}>{lista.map(g => <div className="row" key={g.id} style={{ flexDirection: "column", gap: 2 }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}><span>{g.concept}{g.txKey ? " 🔗" : ""}</span><b className="amt">{E(g.amount)}</b></div>
      <div className="cap" style={{ display: "flex", justifyContent: "space-between", gap: 8 }}><span>{g.date.split("-").reverse().join("/")} · pagó {g.pagador} · {Object.entries(partesDe(g)).map(([p, v]) => `${p} ${E(v)}`).join(", ")}</span>
        <button className="pri" style={{ minHeight: 28, padding: "0 8px" }} onClick={() => save({ ...casa, gastos: casa.gastos.map(x => (x.id === g.id ? { ...x, borrado: true, u: Date.now() } : x)) })}>Borrar</button></div></div>)}</div>}
    <details style={{ marginTop: 12 }}><summary>👥 Personas ({casa.personas.length}) y yo soy…</summary>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", margin: "6px 0" }}>{casa.personas.map(p => <span key={p} className="chip n" style={{ display: "inline-flex", gap: 6, alignItems: "center" }}>{p}{p === yo ? " (yo)" : ""}
        <button className="ib" style={{ width: 22, height: 22, fontSize: 11, display: "inline-grid" }} disabled={usados.has(p) || casa.personas.length < 2} title={usados.has(p) ? "Tiene gastos apuntados" : "Quitar"} onClick={() => save({ ...casa, personas: casa.personas.filter(x => x !== p) })}>✕</button></span>)}</div>
      <div style={{ display: "flex", gap: 6 }}><input placeholder="Añadir persona" value={nombre} onChange={e => setNombre(e.target.value)} /><button className="pri" disabled={!nombre.trim() || casa.personas.includes(nombre.trim())} onClick={() => { save({ ...casa, personas: [...casa.personas, nombre.trim()] }); setNombre(""); }}>Añadir</button></div>
      <label className="l">Yo soy</label><select value={yo} onChange={e => save({ ...casa, yo: e.target.value })}>{casa.personas.map(p => <option key={p}>{p}</option>)}</select></details>
    <div className="box" style={{ marginTop: 12 }}><b>🔄 Para que los demás lo vean igual</b>
      <div className="cap">Cada uno guarda sus datos en su propia cuenta, así que lo compartido se pasa en un archivo: envíale el tuyo y que lo importe (y tú el suyo). Se unen sin duplicar nada y gana siempre el cambio más reciente.</div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 6 }}><button className="pri" onClick={enviar}>📤 Enviar los míos</button><button className="pri" onClick={() => fich.current?.click()}>📥 Importar los de otra persona</button></div>
      <input ref={fich} type="file" accept=".json" hidden onChange={e => { const f = e.target.files?.[0]; if (f) importar(f); e.target.value = ""; }} />{msg && <p>{msg}</p>}</div></>;
}

/** Botón de un movimiento: lo marca como gasto compartido (lo paga quien eres tú y se reparte a partes iguales). */
export function CompartirMovimiento({ t, cfg, st, reload }: { t: { key: string; date: string; concept: string; amount: number }; cfg: Ctx["cfg"]; st: Ctx["st"]; reload: () => Promise<void> }) {
  const casa = cfg.casa ?? casaVacia(), ya = casa.gastos.find(g => g.txKey === t.key && !g.borrado), yo = casa.yo && casa.personas.includes(casa.yo) ? casa.yo : casa.personas[0];
  if (t.amount >= 0) return null;
  if (!casa.personas.length) return <div className="cap">👥 Para compartir gastos, primero añade a las personas en la pestaña Casa.</div>;
  const save = async (c: Casa) => { await st.saveSettings({ ...cfg, casa: c }); await reload(); };
  return ya ? <div className="cap">👥 Compartido con {ya.participantes.join(", ")} (lo pagó {ya.pagador}). <button className="pri" onClick={() => save({ ...casa, gastos: casa.gastos.map(g => (g.id === ya.id ? { ...g, borrado: true, u: Date.now() } : g)) })}>Quitar</button></div>
    : <button className="pri" onClick={() => save({ ...casa, gastos: [...casa.gastos, { id: id(), date: t.date, concept: t.concept || "Gasto", amount: Math.round(-t.amount * 100) / 100, pagador: yo, reparto: "igual", participantes: casa.personas, txKey: t.key, u: Date.now() }] })}>👥 Compartir este gasto con {casa.personas.filter(p => p !== yo).join(", ") || "los demás"}</button>;
}
