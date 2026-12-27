// Lista de movimientos y su edición.
import { cantidad } from "./numeros";
import { useMemo, useState } from "react";
import { type Store, type Account, type Tx } from "./store";
import { eur, curOf } from "./model";
import { allCategories } from "./cats";
import { today, type Ctx } from "./ui";
import { colorDe } from "./bancos";
import { useAtras } from "./atras";
import { CompartirMovimiento } from "./Compartidos";

export function TxEditor({ t, accs, st, reload, close, all, cfg }: { t: Tx | null; accs: Account[]; st: Store; reload: () => Promise<void>; close: () => void; all: [string, string][]; cfg: Ctx["cfg"] }) {
  const [f, setF] = useState({ date: t?.date ?? today(), concept: t?.concept ?? "", amount: t ? String(t.amount).replace(".", ",") : "", accountId: t?.accountId ?? accs[0]?.id, category: t?.category ?? "Sin categoría" });
  const [sure, setSure] = useState(false), [err, setErr] = useState("");
  const amount = cantidad(f.amount), sgn = amount < 0 ? -1 : 1, r2 = (n: number) => Math.round(n * 100) / 100;
  // División en varias categorías: se escriben importes positivos que han de sumar el total del movimiento.
  const [dv, setDv] = useState<{ c: string; a: string }[] | null>(t?.split?.length ? t.split.map(([c, a]) => ({ c, a: String(Math.abs(a)).replace(".", ",") })) : null);
  const suma = (dv ?? []).reduce((s, x) => s + (cantidad(x.a) || 0), 0), falta = r2(Math.abs(amount || 0) - suma);
  const cats = [...(all.some(([c]) => c === f.category) ? [] : [[f.category]]), ...all];
  return <div className="sheet" onClick={close}><div onClick={e => e.stopPropagation()}>
    <h3>{t ? "Editar movimiento" : "Añadir movimiento a mano"}</h3>
    <label className="l">Fecha</label><input type="date" value={f.date} onChange={e => setF({ ...f, date: e.target.value })} />
    <label className="l">Concepto</label><input value={f.concept} onChange={e => setF({ ...f, concept: e.target.value })} />
    <label className="l">Importe (€) — negativo si es un gasto</label><input inputMode="decimal" value={f.amount} onChange={e => setF({ ...f, amount: e.target.value })} />
    <label className="l">Cuenta</label><select value={f.accountId} onChange={e => setF({ ...f, accountId: +e.target.value })}>{accs.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select>
    <label className="l">Categoría</label><select value={f.category} onChange={e => setF({ ...f, category: e.target.value })}>{cats.map(([c]) => <option key={c}>{c}</option>)}</select>
    {!dv && Number.isFinite(amount) && amount !== 0 && <button className="pri" onClick={() => setDv([{ c: f.category, a: String(Math.abs(amount)).replace(".", ",") }, { c: "Otros gastos", a: "" }])}>Dividir en varias categorías</button>}
    {dv && <div className="box" style={{ margin: "8px 0" }}><b>Dividir {Number.isFinite(amount) ? eur(Math.abs(amount), curOf(accs.find(a => a.id === f.accountId))) : ""}</b>
      <div className="cap">Reparte el importe entre categorías (por ejemplo, una compra que mezcla comida y hogar). Cuenta en cada categoría de tu resumen.</div>
      {dv.map((x, i) => <div key={i} style={{ display: "flex", gap: 6, marginTop: 6 }}>
        <select value={x.c} onChange={e => setDv(dv.map((y, j) => (j === i ? { ...y, c: e.target.value } : y)))}>{[...(all.some(([c]) => c === x.c) ? [] : [[x.c]]), ...all].map(([c]) => <option key={c}>{c}</option>)}</select>
        <input inputMode="decimal" style={{ width: 100 }} placeholder="0" value={x.a} onChange={e => setDv(dv.map((y, j) => (j === i ? { ...y, a: e.target.value } : y)))} />
        {dv.length > 2 && <button className="ib" style={{ width: 34, height: 34 }} onClick={() => setDv(dv.filter((_, j) => j !== i))}>✕</button>}</div>)}
      <div style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 8, flexWrap: "wrap" }}>
        <button className="pri" onClick={() => setDv([...dv, { c: "Otros gastos", a: falta > 0 ? String(falta).replace(".", ",") : "" }])}>＋ Otra categoría</button>
        {falta > 0 && dv.length > 0 && <button className="pri" onClick={() => setDv(dv.map((y, j) => (j === dv.length - 1 ? { ...y, a: String(r2((cantidad(y.a) || 0) + falta)).replace(".", ",") } : y)))}>Poner el resto en la última</button>}
        <span className={Math.abs(falta) < 0.005 ? "cap" : "bad"}>{Math.abs(falta) < 0.005 ? "✅ Cuadra" : falta > 0 ? `Faltan ${falta.toFixed(2).replace(".", ",")}` : `Te pasas ${(-falta).toFixed(2).replace(".", ",")}`}</span></div>
      <button className="pri" style={{ marginTop: 6 }} onClick={() => setDv(null)}>Quitar la división</button></div>}
    {t && <div style={{ margin: "8px 0" }}><CompartirMovimiento t={t} cfg={cfg} st={st} reload={reload} /></div>}
    {err && <p className="bad">{err}</p>}
    <button className="pri red" onClick={async () => {
      if (!f.date || !Number.isFinite(amount) || amount === 0) return setErr("Pon una fecha y un importe distinto de 0.");
      if (dv && (Math.abs(falta) >= 0.005 || dv.some(x => !(cantidad(x.a) > 0)))) return setErr("La división no cuadra con el importe: cada parte debe ser mayor que 0 y sumar el total.");
      const split = dv ? dv.map(x => [x.c, r2(sgn * cantidad(x.a))] as [string, number]) : undefined;
      const patch = { date: f.date, concept: f.concept.trim(), amount: Math.round(amount * 100) / 100, accountId: f.accountId, category: split ? [...split].sort((p, q) => Math.abs(q[1]) - Math.abs(p[1]))[0][0] : f.category, split };
      if (t) await st.updateTx(t.key, patch); else await st.addTxs([{ key: "m-" + crypto.randomUUID().replace(/-/g, ""), ...patch }]);
      await reload(); close(); }}>Guardar</button>
    {t && <div><button className="pri" style={{ color: "var(--bad)" }} onClick={async () => { if (!sure) return setSure(true); await st.deleteTxs([t.key]); await reload(); close(); }}>{sure ? "¿Seguro? Pulsa otra vez para eliminar" : "Eliminar movimiento"}</button>
      {t.key.startsWith("mirror-") && <div className="cap">Es un pago de tarjeta que sumó la app automáticamente; si lo borras no volverá a crearse.</div>}</div>}
  </div></div>;
}

export function Movs({ accs, txs, st, reload, cfg }: Ctx) {
  const CATS = allCategories(cfg);
  const [edit, setEdit] = useState<Tx | null>(null);
  useAtras(edit !== null, () => setEdit(null));
  const names = Object.fromEntries(accs.map(a => [a.id, a.name])), curs = Object.fromEntries(accs.map(a => [a.id, curOf(a)])), months = [...new Set(txs.map(t => t.date.slice(0, 7)))].sort().reverse();
  const cols = Object.fromEntries(accs.map(a => [a.id, colorDe(a)]));
  const [q, setQ] = useState(""), [n, setN] = useState(50), [mes, setMes] = useState(""), [acc, setAcc] = useState(0);
  const list = useMemo(() => txs.filter(t => (!mes || t.date.startsWith(mes)) && (!acc || t.accountId === acc) && (!q || (t.concept + t.category + names[t.accountId]).toLowerCase().includes(q.toLowerCase()))).sort((a, b) => b.date.localeCompare(a.date)), [txs, q, mes, acc]);
  if (!accs.length) return <div className="info">Primero crea una cuenta en Cuentas (icono del banco, arriba).</div>;
  return <>
    <div className="grid g3" style={{ marginBottom: 8 }}>
      <select value={mes} onChange={e => setMes(e.target.value)}><option value="">Todos los meses</option>{months.map(m => <option key={m}>{m}</option>)}</select>
      <select value={acc} onChange={e => setAcc(+e.target.value)}><option value={0}>Todas las cuentas</option>{accs.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select>
      <input style={{ gridColumn: "1 / -1" }} placeholder="Buscar…" value={q} onChange={e => setQ(e.target.value)} /></div>
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}><span className="cap">{list.length} movimientos · toca uno para editarlo o eliminarlo</span></div>
    {edit && <TxEditor cfg={cfg} all={CATS} t={edit} accs={accs} st={st} reload={reload} close={() => setEdit(null)} />}
    <div className="box" style={{ padding: "4px 16px" }}>{list.slice(0, n).map(t => <div className="row" key={t.key} style={{ flexDirection: "column", gap: 2, cursor: "pointer" }} onClick={() => setEdit(t)}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}><span>{t.concept || "—"}</span><b className="amt" style={{ color: t.amount > 0 ? "var(--green)" : undefined }}>{eur(t.amount, curs[t.accountId])}</b></div>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center" }} className="cap"><span style={{ display: "flex", gap: 6, alignItems: "center", minWidth: 0, flex: 1, whiteSpace: "nowrap" }}><i className="punto" style={{ background: cols[t.accountId] }} />{t.date.slice(8)}/{t.date.slice(5, 7)}/{t.date.slice(2, 4)} · <span className="corta">{names[t.accountId]}</span></span>
        {t.split?.length ? <span>dividido en {t.split.length}</span> : <select style={{ width: 140, flex: "none", minHeight: 34, padding: "2px 8px", fontSize: ".85rem", borderRadius: 10 }} value={t.category} onClick={e => e.stopPropagation()} onChange={async e => { await st.updateTx(t.key, { category: e.target.value }); await reload(); }}>
          {[...(CATS.some(([c]) => c === t.category) ? [] : [[t.category]]), ...CATS].map(([c]) => <option key={c}>{c}</option>)}</select>}</div></div>)}
      {list.length === 0 && <div className="cap" style={{ padding: 12 }}>Sin movimientos.</div>}</div>
    {list.length > n && <button className="pri" onClick={() => setN(n + 50)}>Ver más</button>}</>;
}
