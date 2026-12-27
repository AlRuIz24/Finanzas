// Importar el archivo de un banco (CSV, XLS o XLSX).
import { useEffect, useMemo, useState } from "react";
import { type Tx, type Account } from "./store";
import { readTable, mapRows, lastBalance, headerOf, resolveMap, type Row, type ColMap, type SavedMap } from "./read";
import { autoCategory } from "./categorize";
import { toTxs, eur, curOf } from "./model";
import { allRules } from "./cats";
import { type Ctx } from "./ui";
import { cardMirrors, detectTransfers, similarExisting } from "./finance";

export function Importar({ st, accs, txs, cfg, fx, reload, close, archivos, onUsados }: Ctx & { archivos?: File[]; onUsados?: () => void }) {
  const [aid, setAid] = useState(accs[0]?.id); const [msg, setMsg] = useState("");
  // Cola de archivos (los que llegan desde «Compartir» o los que eliges varios a la vez): se van importando uno tras otro.
  const [cola, setCola] = useState<File[]>(archivos ?? []), [auto, setAuto] = useState(""), [hechos, setHechos] = useState<string[]>([]);
  const [rows, setRows] = useState<Row[] | null>(null), [hdr, setHdr] = useState(0), [map, setMap] = useState<ColMap | null>(null);
  const acc = accs.find(x => x.id === aid), header = rows ? headerOf(rows, hdr) : [];
  const [desde, setDesde] = useState(""), [hasta, setHasta] = useState("");
  const todos = useMemo(() => (rows && map ? mapRows(rows, hdr, map) : []), [rows, hdr, map]);
  // Solo los movimientos dentro del rango de fechas elegido (vacío = sin límite).
  const items = useMemo(() => todos.filter(m => (!desde || m.date >= desde) && (!hasta || m.date <= hasta)), [todos, desde, hasta]);
  const ultima = useMemo(() => txs.filter(t => t.accountId === aid).reduce((m, t) => (t.date > m ? t.date : m), ""), [txs, aid]);
  // Posibles duplicados: nuevos que se parecen a otros que ya tienes (mismo importe, otra fecha). Por defecto NO se importan; tú decides.
  const [pv, setPv] = useState<Tx[]>([]), [dups, setDups] = useState<{ i: number; e: Tx }[]>([]), [yes, setYes] = useState<Set<number>>(new Set());
  useEffect(() => { let off = false; (async () => {
    if (!acc || !items.length) { setPv([]); setDups([]); setYes(new Set()); return; }
    const t = await toTxs(acc, items, cfg.owners, allRules(cfg)), d = similarExisting(t, (await st.txs()).filter(x => x.accountId === acc.id));
    if (!off) { setPv(t); setDups(d); setYes(new Set()); } })(); return () => { off = true; }; }, [items, aid]);
  useEffect(() => { if (cola.length && rows === null && accs.length) load(cola[0]); }, [cola]);
  if (!accs.length) return <p>Primero añade una cuenta en Cuentas (icono del banco, arriba).</p>;
  const skip = new Set(dups.filter(d => !yes.has(d.i)).map(d => d.i));
  const lab = (i: number | null) => (i === null ? "—" : header[i] || `Columna ${i + 1}`);
  const Sel = ({ k, title }: { k: "date" | "amount" | "debit" | "credit" | "balance"; title: string }) => <div><label className="l">{title}</label>
    <select value={map![k] ?? -1} onChange={e => setMap({ ...map!, [k]: +e.target.value < 0 ? null : +e.target.value })}><option value={-1}>—</option>{header.map((_, i) => <option key={i} value={i}>{lab(i)}</option>)}</select></div>;
  // Columnas recordadas: las de esta cuenta y, si no valen, las de otra cuenta con las mismas columnas.
  const pickWith = (a: Account | undefined, r: Row[], h?: number) => { for (const sv of [a?.csvMap, ...accs.filter(x => x.id !== a?.id).map(x => x.csvMap)] as (SavedMap | undefined)[]) { if (!sv) continue; const R = resolveMap(r, sv, h); if (R.saved) return R; } return resolveMap(r, undefined, h); };
  const pick = (r: Row[], h?: number) => pickWith(acc, r, h);
  // `forzar`: cuenta elegida a mano. Si no, la app reconoce la cuenta por las columnas del archivo (las recuerda de la vez anterior).
  const load = async (f: File, forzar?: number) => {
    setMsg("Leyendo…");
    try { const r = readTable(new Uint8Array(await f.arrayBuffer())); if (r.length < 2) { setRows(null); return setMsg("El archivo no parece tener movimientos."); }
      const cands = accs.filter(a => a.csvMap && resolveMap(r, a.csvMap).saved);
      const elegida = forzar !== undefined ? accs.find(a => a.id === forzar) : cands.length ? (cands.find(a => a.id === aid) ?? cands[0]) : acc;
      if (elegida && elegida.id !== aid) setAid(elegida.id);
      setAuto(forzar !== undefined ? "" : cands.length === 1 ? `✅ Reconocido: es el archivo de «${cands[0].name}» (por sus columnas).` : cands.length > 1 ? `Encaja con varias cuentas (${cands.map(a => a.name).join(", ")}): comprueba que la de arriba es la correcta.` : accs.length > 1 ? "No reconozco este archivo todavía: elige a qué cuenta pertenece." : "");
      const R = pickWith(elegida, r); setRows(r); setHdr(R.hdr); setMap(R.map); setMsg(""); }
    catch (err) { setRows(null); setMsg("No he podido leer el archivo: " + (err as Error).message); }
  };
  const siguiente = () => { setRows(null); setMap(null); setDesde(""); setHasta(""); setCola(c => c.slice(1)); if (cola.length === 1) onUsados?.(); };
  const doImport = async () => {
    if (!acc || !map) return; const lb = lastBalance(items);
    const a2 = { ...acc, csvMap: { hdr, map, names: header }, ...(lb ? { anchorDate: lb[0], anchorBalance: lb[1] } : {}) };
    await st.saveAccount(a2); const n = await st.addTxs(pv.filter((_, i) => !skip.has(i)));
    const all0 = await st.txs(), accs2 = await st.accounts(), det = detectTransfers(accs2, all0, 3, fx);
    for (const [k, c] of Object.entries(det)) await st.updateTx(k, { category: c });
    const mir = cardMirrors(accs2, await st.txs()); if (mir.add.length) await st.addTxs(mir.add); if (mir.remove.length) await st.deleteTxs(mir.remove); await reload();
    setRows(null); setMap(null); setDesde(""); setHasta(""); setMsg(`${Object.keys(det).length ? Object.keys(det).length + " movimientos marcados como traspaso entre tus cuentas. " : ""}${mir.add.length ? mir.add.length + " pagos de tarjeta sumados. " : ""}${n} movimientos nuevos, ${items.length - n - skip.size} ya estaban${skip.size ? `, ${skip.size} sin importar por parecer duplicados` : ""}. Recordaré las columnas de esta cuenta.`);
    if (cola.length) { setHechos(h => [...h, `${cola[0].name}: ${n} movimientos nuevos`]); setCola(c => c.slice(1)); if (cola.length === 1) onUsados?.(); }
  };
  return <><h3>Importar archivo</h3><label className="l">Cuenta</label><select value={aid} onChange={e => { setAid(+e.target.value); setRows(null); setMap(null); setDesde(""); setHasta(""); if (cola.length) load(cola[0], +e.target.value); }}>{accs.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select>
    {cola.length > 0 && <div className="info" style={{ margin: "8px 0" }}>Archivo {hechos.length + 1} de {hechos.length + cola.length}: <b>{cola[0].name}</b>{" "}<button className="pri" onClick={siguiente}>{cola.length > 1 ? "Saltar este archivo" : "No importar este archivo"}</button></div>}
    {hechos.length > 0 && <div className="cap" style={{ margin: "4px 0" }}>✅ Ya importados: {hechos.join(" · ")}</div>}
    {!cola.length && <><label className="l">Archivo del banco (.csv, .xls o .xlsx). Puedes elegir varios a la vez.</label><input type="file" multiple accept=".csv,.xls,.xlsx" key={String(rows === null) + aid} onChange={e => { const fs = [...(e.target.files ?? [])]; if (fs.length > 1) setCola(fs); else if (fs[0]) load(fs[0]); }} /></>}
    {auto && rows && <div className="cap" style={{ margin: "4px 0" }}>{auto}</div>}
    {rows && map && <>
      <label className="l">Fila de cabecera</label>
      <select value={hdr} onChange={e => { const h = +e.target.value; const R = pick(rows, h); setHdr(h); setMap(R.map); }}>
        <option value={-1}>Sin cabecera (los datos empiezan en la primera fila)</option>{rows.slice(0, 12).map((r, i) => <option key={i} value={i}>Fila {i + 1}: {r.slice(0, 4).join(" | ").slice(0, 60)}</option>)}</select>
      <div className="grid g2" style={{ margin: 0, gap: 4 }}><Sel k="date" title="Fecha" /><Sel k="amount" title="Importe (con signo)" /><Sel k="debit" title="Cargo (si va aparte)" /><Sel k="credit" title="Abono (si va aparte)" /></div>
      <Sel k="balance" title="Saldo tras cada movimiento (opcional: así fijo el saldo real)" />
      <label className="l">Texto del movimiento (se unen todas las columnas que marques)</label>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>{header.map((_, i) => <label key={i} className="cap" style={{ display: "flex", gap: 4, alignItems: "center" }}><input type="checkbox" style={{ width: "auto", minHeight: 0 }} checked={map.concept.includes(i)} onChange={e => setMap({ ...map, concept: e.target.checked ? [...map.concept, i].sort((x, y) => x - y) : map.concept.filter(x => x !== i) })} />{lab(i)}</label>)}</div>
      {(map.date === null || (map.amount === null && map.debit === null && map.credit === null)) && <div className="warn" style={{ marginTop: 8 }}>No he encontrado sola la columna de fecha o la de importe. Elígelas arriba.</div>}
      <label className="l">Cargar solo los movimientos de estas fechas (opcional)</label>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <span className="cap">Desde <input type="date" style={{ width: 150 }} value={desde} onChange={e => setDesde(e.target.value)} /></span>
        <span className="cap">hasta <input type="date" style={{ width: 150 }} value={hasta} onChange={e => setHasta(e.target.value)} /></span>
        {(desde || hasta) && <button className="pri" onClick={() => { setDesde(""); setHasta(""); }}>Quitar filtro</button>}
        {ultima && <button className="pri" onClick={() => setDesde(ultima)}>Desde mi último movimiento ({ultima})</button>}</div>
      <div className="cap">{desde || hasta ? `${items.length} de ${todos.length} movimientos del archivo cumplen el rango.` : `El archivo trae ${todos.length} movimientos; sin fechas se miran todos y los que ya tienes se saltan solos.`}</div>
      <h3>Vista previa: {items.length} movimientos</h3>
      <div className="box" style={{ padding: "4px 12px" }}>{items.slice(0, 8).map((m, i) => <div className="row" key={i} style={{ flexDirection: "column", gap: 0 }}><div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}><span>{m.concept || "—"}</span><b className="amt">{eur(m.amount, curOf(acc))}</b></div>
        <div className="cap">{m.date} · {autoCategory(m.concept, m.amount, allRules(cfg), cfg.owners)}{m.balance !== null ? ` · saldo ${eur(m.balance, curOf(acc))}` : ""}</div></div>)}</div>
      <div className="cap">Si las fechas o los conceptos no son los que esperabas, cambia aquí las columnas antes de importar.</div>
      {dups.length > 0 && <div className="warn" style={{ marginTop: 10 }}><b>⚠️ {dups.length} movimientos nuevos se parecen a otros que ya tienes</b> (mismo importe y fecha distinta o concepto distinto). Puede ser el mismo movimiento leído con otra columna de fecha o de texto. Marca solo los que quieras importar igualmente:
        <div style={{ display: "flex", gap: 8, margin: "6px 0" }}><button className="pri" onClick={() => setYes(new Set(dups.map(d => d.i)))}>Importar todos igual</button><button className="pri" onClick={() => setYes(new Set())}>No importar ninguno</button></div>
        {dups.map(({ i, e }) => <label key={i} className="row" style={{ flexDirection: "row", gap: 8, alignItems: "flex-start", cursor: "pointer" }}>
          <input type="checkbox" style={{ width: "auto", minHeight: 0, marginTop: 4 }} checked={yes.has(i)} onChange={ev => { const n = new Set(yes); if (ev.target.checked) n.add(i); else n.delete(i); setYes(n); }} />
          <span style={{ flex: 1 }}><b>Nuevo:</b> {pv[i]?.date} · {pv[i]?.concept || "—"}<br /><b>Ya tienes:</b> {e.date} · {e.concept || "—"}<br /><b className="amt">{eur(e.amount, curOf(acc))}</b></span></label>)}</div>}
      <button className="pri red" disabled={!items.length} onClick={doImport}>Importar {items.length - skip.size} movimientos{skip.size ? ` (sin ${skip.size} dudosos)` : ""}</button></>}
    {msg && <p>{msg}</p>}<button className="pri" onClick={close}>Cerrar</button></>;
}
