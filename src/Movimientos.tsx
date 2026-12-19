// Lista de movimientos y su edición.
import { useMemo, useState } from "react";
import { type Store, type Account, type Tx } from "./store";
import { eur, curOf } from "./model";
import { allCategories } from "./cats";
import { today, type Ctx } from "./ui";

function TxEditor({ t, accs, st, reload, close, all }: { t: Tx | null; accs: Account[]; st: Store; reload: () => Promise<void>; close: () => void; all: [string, string][] }) {
  const [f, setF] = useState({ date: t?.date ?? today(), concept: t?.concept ?? "", amount: t ? String(t.amount).replace(".", ",") : "", accountId: t?.accountId ?? accs[0]?.id, category: t?.category ?? "Sin categoría" });
  const [sure, setSure] = useState(false), [err, setErr] = useState("");
  const amount = parseFloat(f.amount.replace(",", "."));
  const cats = [...(all.some(([c]) => c === f.category) ? [] : [[f.category]]), ...all];
  return <div className="sheet" onClick={close}><div onClick={e => e.stopPropagation()}>
    <h3>{t ? "Editar movimiento" : "Añadir movimiento a mano"}</h3>
    <label className="l">Fecha</label><input type="date" value={f.date} onChange={e => setF({ ...f, date: e.target.value })} />
    <label className="l">Concepto</label><input value={f.concept} onChange={e => setF({ ...f, concept: e.target.value })} />
    <label className="l">Importe (€) — negativo si es un gasto</label><input inputMode="decimal" value={f.amount} onChange={e => setF({ ...f, amount: e.target.value })} />
    <label className="l">Cuenta</label><select value={f.accountId} onChange={e => setF({ ...f, accountId: +e.target.value })}>{accs.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select>
    <label className="l">Categoría</label><select value={f.category} onChange={e => setF({ ...f, category: e.target.value })}>{cats.map(([c]) => <option key={c}>{c}</option>)}</select>
    {err && <p className="bad">{err}</p>}
    <button className="pri red" onClick={async () => {
      if (!f.date || !Number.isFinite(amount) || amount === 0) return setErr("Pon una fecha y un importe distinto de 0.");
      const patch = { date: f.date, concept: f.concept.trim(), amount: Math.round(amount * 100) / 100, accountId: f.accountId, category: f.category };
      if (t) await st.updateTx(t.key, patch); else await st.addTxs([{ key: "m-" + crypto.randomUUID().replace(/-/g, ""), ...patch }]);
      await reload(); close(); }}>Guardar</button>
    {t && <div><button className="pri" style={{ color: "var(--bad)" }} onClick={async () => { if (!sure) return setSure(true); await st.deleteTxs([t.key]); await reload(); close(); }}>{sure ? "¿Seguro? Pulsa otra vez para eliminar" : "🗑 Eliminar movimiento"}</button>
      {t.key.startsWith("mirror-") && <div className="cap">Es un pago de tarjeta que sumó la app automáticamente; si lo borras no volverá a crearse.</div>}</div>}
  </div></div>;
}

export function Movs({ accs, txs, st, reload, cfg }: Ctx) {
  const CATS = allCategories(cfg);
  const [edit, setEdit] = useState<Tx | null | "nuevo">(null);
  const names = Object.fromEntries(accs.map(a => [a.id, a.name])), curs = Object.fromEntries(accs.map(a => [a.id, curOf(a)])), months = [...new Set(txs.map(t => t.date.slice(0, 7)))].sort().reverse();
  const [q, setQ] = useState(""), [n, setN] = useState(50), [mes, setMes] = useState(""), [acc, setAcc] = useState(0);
  const list = useMemo(() => txs.filter(t => (!mes || t.date.startsWith(mes)) && (!acc || t.accountId === acc) && (!q || (t.concept + t.category + names[t.accountId]).toLowerCase().includes(q.toLowerCase()))).sort((a, b) => b.date.localeCompare(a.date)), [txs, q, mes, acc]);
  if (!accs.length) return <div className="info">Primero crea una cuenta con 🏦 (arriba).</div>;
  return <>
    <div className="grid g3" style={{ marginBottom: 8 }}>
      <select value={mes} onChange={e => setMes(e.target.value)}><option value="">Todos los meses</option>{months.map(m => <option key={m}>{m}</option>)}</select>
      <select value={acc} onChange={e => setAcc(+e.target.value)}><option value={0}>Todas las cuentas</option>{accs.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select>
      <input placeholder="🔍 Buscar…" value={q} onChange={e => setQ(e.target.value)} /></div>
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}><span className="cap">{list.length} movimientos · toca uno para editarlo o eliminarlo</span><button className="pri" onClick={() => setEdit("nuevo")}>＋ Añadir</button></div>
    {edit && <TxEditor all={CATS} t={edit === "nuevo" ? null : edit} accs={accs} st={st} reload={reload} close={() => setEdit(null)} />}
    <div className="box" style={{ padding: "4px 16px" }}>{list.slice(0, n).map(t => <div className="row" key={t.key} style={{ flexDirection: "column", gap: 2, cursor: "pointer" }} onClick={() => setEdit(t)}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}><span>{t.concept || "—"}</span><b className="amt" style={{ color: t.amount > 0 ? "var(--green)" : undefined }}>{eur(t.amount, curs[t.accountId])}</b></div>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center" }} className="cap"><span>{t.date} · {names[t.accountId]}</span>
        <select style={{ width: "auto", minHeight: 30, padding: "2px 8px", fontSize: ".85rem" }} value={t.category} onClick={e => e.stopPropagation()} onChange={async e => { await st.updateTx(t.key, { category: e.target.value }); await reload(); }}>
          {[...(CATS.some(([c]) => c === t.category) ? [] : [[t.category]]), ...CATS].map(([c]) => <option key={c}>{c}</option>)}</select></div></div>)}
      {list.length === 0 && <div className="cap" style={{ padding: 12 }}>Sin movimientos.</div>}</div>
    {list.length > n && <button className="pri" onClick={() => setN(n + 50)}>Ver más</button>}</>;
}
