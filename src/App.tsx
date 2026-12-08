import { useEffect, useMemo, useState } from "react";
import { openStore, DEFAULT_SETTINGS, type Store, type Account, type Tx, type Settings, type Valuation } from "./store";
import { parseBankFile } from "./read";
import { toTxs, monthSummary, accountMonthReport, balanceOf, eur } from "./model";
import { CATEGORIES } from "./defaults";
import { syncNow, exportEncrypted, importEncrypted } from "./sync";
import { hashPin } from "./crypto";
import { driveProvider, googleToken } from "./drive";
import { cardCycleTotal, cardMirrors, detectTransfers, investBalance, investSummary } from "./finance";

type Vista = "resumen" | "inversion" | "movimientos";
type Modal = null | "importar" | "cuentas" | "ajustes";
const today = () => new Date().toISOString().slice(0, 10);

export default function App() {
  const [st, setSt] = useState<Store>(); const [accs, setAccs] = useState<Account[]>([]); const [txs, setTxs] = useState<Tx[]>([]);
  const [cfg, setCfg] = useState<Settings>(DEFAULT_SETTINGS); const [vista, setVista] = useState<Vista>("resumen"); const [modal, setModal] = useState<Modal>(null);
  const reload = async (s = st!) => { setAccs(await s.accounts()); setTxs(await s.txs()); setCfg(await s.settings()); };
  useEffect(() => { openStore().then(async s => { setSt(s); await reload(s); }); }, []);
  const [unlocked, setUnlocked] = useState(!getPin());
  if (!unlocked) return <Lock onOk={() => setUnlocked(true)} />;
  if (!st) return <div className="app">Cargando…</div>;
  const ctx = { st, accs, txs, cfg, reload, close: () => setModal(null) };
  const T: [Vista, string][] = [["resumen", "Resumen"], ["inversion", "Inversión"], ["movimientos", "Movimientos"]];
  return <div className="app">
    <div className="top"><h1>💶 Finanzas</h1><div className="icons">
      <button className="ib" title="Importar" onClick={() => setModal("importar")}>📥</button>
      <button className="ib" title="Más cuentas" onClick={() => setModal("cuentas")}>🏦</button>
      <button className="ib" title="Ajustes" onClick={() => setModal("ajustes")}>⚙️</button></div></div>
    <div className="tabs">{T.map(([v, t]) => <button key={v} className={vista === v ? "on" : ""} onClick={() => setVista(v)}>{t}</button>)}</div>
    {cfg.mode === "local" && <div className="info">🔒 Tus datos están solo en este dispositivo. Si lo pierdes o borras la app, se pierden: haz una copia cifrada o activa Google Drive en ⚙️ Ajustes.</div>}
    {vista === "resumen" && <Resumen {...ctx} />}
    {vista === "inversion" && <Inversion {...ctx} />}
    {vista === "movimientos" && <Movs {...ctx} />}
    {modal && <div className="sheet" onClick={() => setModal(null)}><div onClick={e => e.stopPropagation()}>
      {modal === "importar" && <Importar {...ctx} />}{modal === "cuentas" && <Cuentas {...ctx} />}{modal === "ajustes" && <Ajustes {...ctx} />}</div></div>}
  </div>;
}
type Ctx = { st: Store; accs: Account[]; txs: Tx[]; cfg: Settings; reload: () => Promise<void>; close: () => void };

const pct = (n: number | null) => (n === null ? "" : n.toFixed(2).replace(".", ",") + " %");

function useVals(st: Store, accs: Account[], tick = 0) {
  const [v, setV] = useState<Record<number, Valuation[]>>({});
  useEffect(() => { (async () => { const o: Record<number, Valuation[]> = {}; for (const a of accs.filter(x => x.kind === "inversion")) o[a.id] = await st.valuations(a.id); setV(o); })(); }, [accs, tick]);
  return v;
}

const semaforo = (p: number) => (p < 75 ? "🟢 Vas bien" : p <= 100 ? "🟠 Cuidado, te acercas al límite" : "🔴 Te has pasado del límite");

function Metric({ label, value, cap, help }: { label: string; value: string; cap?: string; help?: string }) {
  return <div className="box"><div className="lab" title={help}>{label}{help ? " ⓘ" : ""}</div><div className="val">{value}</div>{cap && <div className="cap" style={{ marginTop: 6 }}>{cap}</div>}</div>;
}

function Resumen({ st, accs, txs, cfg }: Ctx) {
  const vals = useVals(st, accs);
  const hoy = today(), months = [...new Set([...txs.map(t => t.date.slice(0, 7)), hoy.slice(0, 7)])].sort().reverse();
  const withData = [...new Set(txs.map(t => t.date.slice(0, 7)))].sort().reverse();
  const [ym, setYm] = useState(withData[0] ?? months[0]); const [sub, setSub] = useState<"cuentas" | "gastos">("cuentas");
  const [y, m] = ym.split("-").map(Number), dim = new Date(y, m, 0).getDate(), isNow = ym === hoy.slice(0, 7);
  const fin = `${ym}-${String(dim).padStart(2, "0")}`, S = monthSummary(txs, accs, ym);
  const gasto = S.gasto, pc = cfg.budget ? gasto / cfg.budget * 100 : 0, quedan = cfg.budget - gasto;
  const dias = dim - +hoy.slice(8) + 1;
  type Line = { a: Account; saldo: number | null; lines: string[]; gan?: number };
  const rows: Line[] = accs.map(a => {
    const mine = txs.filter(t => t.accountId === a.id);
    if (a.kind === "inversion") {
      const v = vals[a.id] ?? [], [saldo, inv, valor] = investBalance(v, mine, fin);
      return { a, saldo: mine.length || v.length ? saldo : null, lines: [`Invertido: **${eur(inv)}**` + (valor !== null ? ` · Valor actual: **${eur(valor)}**` : ""), valor !== null ? "Cuenta el menor de los dos." : "Sin valoraciones: cuenta lo invertido."] };
    }
    if (a.kind === "tarjeta") { const c = cardCycleTotal(a, txs, ym); return { a, saldo: mine.length ? c.total : null, lines: [`Compras del ciclo de ${ym}: ${c.desde} → ${c.hasta}`] }; }
    if (!mine.length && a.anchorDate === undefined) return { a, saldo: null, lines: ["No hay datos"] };
    const R = accountMonthReport(a, txs, ym, hoy), lines = [`Saldo medio del mes: **${eur(R.mediaProyectada)}**`];
    if (a.anchorDate === undefined) lines.push(`ℹ️ Sin saldo conocido: calculado sumando los movimientos desde el ${mine.map(t => t.date).sort()[0]}.`);
    return { a, saldo: R.saldoHoy, lines };
  });
  const counted = rows.filter(r => r.saldo !== null);
  const liquido = counted.filter(r => r.a.liquid || r.a.kind === "tarjeta").reduce((s, r) => s + (r.saldo as number), 0);
  const total = counted.reduce((s, r) => s + (r.saldo as number), 0), noLiq = counted.filter(r => !r.a.liquid && r.a.kind !== "tarjeta");
  const bold = (t: string) => t.split("**").map((x, i) => (i % 2 ? <b key={i}>{x}</b> : x));
  return <>
    <label className="l">Mes</label><select style={{ maxWidth: 200 }} value={ym} onChange={e => setYm(e.target.value)}>{months.map(x => <option key={x}>{x}</option>)}</select>
    <div className="grid g4" style={{ marginTop: 14 }}>
      <Metric label="💧 Capital líquido" value={eur(liquido)} help="Dinero que puedes sacar cuando quieras: suma de las cuentas marcadas como líquidas (se descuenta lo que debes en tarjetas)." cap={`Ahorrado total: ${eur(total)}` + (noLiq.length ? ` (incluye ${noLiq.map(r => `${r.a.name} ${eur(r.saldo as number)}`).join(", ")})` : "")} />
      <Metric label="⬇️ Ingresos" value={eur(S.ingresos)} /><Metric label="⬆️ Gasto" value={eur(gasto)} /><Metric label="🏁 Ahorro del mes" value={eur(S.ahorro)} /></div>
    <div className="box"><b>Límite de gasto de {eur(cfg.budget)}</b> · {semaforo(pc)} · {pc.toFixed(0)} % gastado
      <div className="prog"><i style={{ width: Math.min(100, Math.max(0, pc)) + "%", background: pc > 100 ? "var(--bad)" : pc >= 75 ? "#ffa421" : "var(--blue)" }} /></div>
      <div className="grid g3" style={{ margin: 0 }}>
        <div><div className="lab">Gastado</div><div className="val">{eur(gasto)}</div></div>
        <div><div className="lab">{quedan >= 0 ? "Te queda" : "Te has pasado"}</div><div className="val">{eur(Math.abs(quedan))}</div></div>
        <div><div className="lab">{isNow ? `Puedes gastar al día (${dias} días)` : "Media diaria del mes"}</div><div className="val">{eur(isNow ? Math.max(quedan, 0) / dias : gasto / dim)}</div></div></div></div>
    <div className="tabs sub"><button className={sub === "cuentas" ? "on" : ""} onClick={() => setSub("cuentas")}>🏦 Mis cuentas</button><button className={sub === "gastos" ? "on" : ""} onClick={() => setSub("gastos")}>🛒 En qué gasto</button></div>
    {sub === "cuentas" && <>
      {accs.length === 0 && <div className="info">Empieza creando tus cuentas con 🏦 (arriba) e importa el archivo de cada banco con 📥.</div>}
      <div className="grid g2">{rows.map(({ a, saldo, lines }) => <div className="box" key={a.id}>
        <b>{a.kind === "tarjeta" ? "💳" : a.kind === "inversion" ? "📈" : "🏦"} {a.name}{!a.liquid && a.kind === "cuenta" ? " 🔒" : ""}</b>
        <div className="val s" style={{ margin: "10px 0 8px" }}>{saldo === null ? "Sin datos" : eur(saldo)}</div>
        {lines.map(l => <div key={l}>{bold(l)}</div>)}</div>)}</div>
      <div className="cap">Saldo = al cierre del mes elegido (hoy, si es el mes en curso). Saldo medio = media de los saldos diarios del periodo; en el mes en curso se supone que mantienes el saldo de hoy.</div></>}
    {sub === "gastos" && (S.porCategoria.length === 0 ? <div className="cap">Sin gastos este mes.</div> : <div className="box bars">
      {S.porCategoria.map(([c, v]) => <div className="b" key={c}><span>{c}</span><i style={{ width: (v / S.porCategoria[0][1] * 100) + "%" }} /><span className="amt" style={{ textAlign: "right" }}>{(v / gasto * 100).toFixed(0)} %</span></div>)}
      {S.porCategoria.map(([c, v]) => <div className="row" key={c}><span>{c}</span><span className="amt">{eur(v)}</span></div>)}</div>)}
  </>;
}

function Inversion({ st, accs, txs }: Ctx) {
  const [tick, setTick] = useState(0), vals = useVals(st, accs, tick); const inv = accs.filter(a => a.kind === "inversion");
  if (!inv.length) return <div className="info">Crea una cuenta de tipo «Inversión» con 🏦 (arriba). Aquí anotarás su valor y verás lo que ganas.</div>;
  return <><div className="cap" style={{ marginBottom: 12 }}>Las aportaciones salen de los movimientos de la cuenta (importa su extracto). Anota el valor cuando quieras: cada día si te interesa el detalle diario.</div>
    {inv.map(a => <InvCard key={a.id} a={a} vals={vals[a.id] ?? []} flows={txs.filter(t => t.accountId === a.id)} st={st} onChange={() => setTick(t => t + 1)} />)}</>;
}

function Delta({ v, p }: { v: number; p: number | null }) { return <span className={"chip" + (v < 0 ? " neg" : "")}>{v < 0 ? "↓" : "↑"} {p === null ? "" : pct(Math.abs(p))}</span>; }

function LineChart({ serie }: { serie: { fecha: string; Valor: number | null; Aportado: number }[] }) {
  const W = 600, H = 220, P = 36, xs = serie.map(x => Date.parse(x.fecha)), x0 = Math.min(...xs), x1 = Math.max(...xs) || x0 + 1;
  const all = serie.flatMap(x => [x.Aportado, x.Valor ?? x.Aportado]), max = Math.max(...all, 1), min = Math.min(0, ...all);
  const X = (t: number) => P + (x1 === x0 ? 0 : (t - x0) / (x1 - x0)) * (W - P - 8), Y = (v: number) => H - 24 - (v - min) / (max - min || 1) * (H - 40);
  const path = (k: "Valor" | "Aportado") => serie.filter(x => x[k] !== null).map((x, i) => `${i ? "L" : "M"}${X(Date.parse(x.fecha)).toFixed(1)},${Y(x[k] as number).toFixed(1)}`).join(" ");
  return <svg className="ch" viewBox={`0 0 ${W} ${H}`}>
    {[0, .5, 1].map(f => <g key={f}><line x1={P} x2={W - 8} y1={Y(min + (max - min) * f)} y2={Y(min + (max - min) * f)} stroke="currentColor" opacity=".12" /><text x={P - 4} y={Y(min + (max - min) * f) + 4} textAnchor="end" fontSize="10" fill="currentColor" opacity=".6">{Math.round(min + (max - min) * f)}</text></g>)}
    <path d={path("Aportado")} fill="none" stroke="#1c83e1" strokeWidth="2" /><path d={path("Valor")} fill="none" stroke="#83c9ff" strokeWidth="2" />
    <text x={P} y={H - 6} fontSize="10" fill="currentColor" opacity=".6">{serie[0].fecha}</text><text x={W - 8} y={H - 6} textAnchor="end" fontSize="10" fill="currentColor" opacity=".6">{serie[serie.length - 1].fecha}</text>
    <text x={P + 8} y={12} fontSize="11" fill="#1c83e1">━ Aportado</text><text x={P + 90} y={12} fontSize="11" fill="#83c9ff">━ Valor</text></svg>;
}

function InvCard({ a, vals, flows, st, onChange }: { a: Account; vals: Valuation[]; flows: Tx[]; st: Store; onChange: () => void }) {
  const [open, setOpen] = useState(true), [d, setD] = useState(today()), [v, setV] = useState("");
  const R = investSummary(vals, flows), P = vals.length >= 2 ? vals.slice(1).map((x, i) => { const ap = flows.filter(f => f.category !== "Compra de fondos" && f.date > vals[i].date && f.date <= x.date).reduce((s, f) => s + f.amount, 0); const g = x.value - vals[i].value - ap; return { fecha: x.date, g, r: vals[i].value ? g / vals[i].value * 100 : null }; }) : [];
  return <div className="box" style={{ padding: 0 }}>
    <button style={{ all: "unset", cursor: "pointer", display: "block", width: "100%", padding: "12px 16px", fontWeight: 600 }} onClick={() => setOpen(!open)}>{open ? "⌄" : "›"}&nbsp; 📈 {a.name}</button>
    {open && <div style={{ padding: "0 16px 16px" }}>
      <div className="box">{R.valor === null ? <div className="info" style={{ margin: 0 }}>Aún no hay ningún valor anotado: no puedo calcular el rendimiento. Anota el valor de hoy más abajo.</div> : <>
        <div><b>Rendimiento desde que se conoce el valor</b> (primera valoración: {R.fecha_v0})</div>
        <div className="grid g3" style={{ margin: "12px 0 0" }}>
          <div><div className="lab">Valor actual</div><div className="val">{eur(R.valor)}</div><span className="chip n">a {R.fecha_valor}</span></div>
          <div><div className="lab">Ganancia desde entonces</div>{vals.length >= 2 ? <><div className="val">{eur(R.ganancia_conocida!)}</div><Delta v={R.ganancia_conocida!} p={R.rent_conocida} /></> : <><div className="val">—</div><span className="chip n">anota otro valor</span></>}</div>
          <div><div className="lab">Ganancia sobre todo lo aportado</div><div className="val">{eur(R.ganancia_total!)}</div><Delta v={R.ganancia_total!} p={R.rent_total} /></div></div>
        {R.primera_aport && R.fecha_v0 && R.primera_aport < R.fecha_v0 && <div className="cap" style={{ marginTop: 10 }}>Tienes aportaciones desde el {R.primera_aport}, antes de la primera valoración: de ese tramo no se conoce el rendimiento, pero «ganancia sobre todo lo aportado» sí lo incluye (valor actual − lo aportado).</div>}</>}</div>
      <div className="box"><b>Aportaciones</b> · {R.n} en total · <b>{eur(R.aportado)}</b> aportado{R.n ? ` · de ${R.primera_aport} a ${R.ultima_aport}` : ""}
        {R.serie.length > 1 && <LineChart serie={R.serie} />}</div>
      <div className="box"><div style={{ display: "grid", gridTemplateColumns: "1fr 1fr auto", gap: 8, alignItems: "end" }}>
        <div><label className="l">Fecha</label><input type="date" value={d} onChange={e => setD(e.target.value)} /></div>
        <div><label className="l">Valor total hoy (€)</label><input inputMode="decimal" placeholder="0,00" value={v} onChange={e => setV(e.target.value)} /></div>
        <button className="pri" disabled={!(parseFloat(v.replace(",", ".")) >= 0)} onClick={async () => { await st.setValuations(a.id, [...vals.filter(x => x.date !== d), { date: d, value: parseFloat(v.replace(",", ".")) }]); setV(""); onChange(); }}>Anotar</button></div></div>
      {P.length > 0 && <div className="grid g2" style={{ marginBottom: 8 }}>
        <div><div className="lab">Último periodo</div><div className="val">{eur(P[P.length - 1].g)}</div><Delta v={P[P.length - 1].g} p={P[P.length - 1].r} /></div>
        <div><div className="lab">Ganancia este mes</div><div className="val">{eur(P.filter(x => x.fecha.startsWith(today().slice(0, 7))).reduce((s, x) => s + x.g, 0))}</div></div></div>}
      {vals.length > 0 && <details><summary>Editar o borrar valores anotados ({vals.length})</summary>
        {vals.map(x => <div className="row" key={x.date}><span>{x.date}</span><span className="amt">{eur(x.value)} <button className="ib" style={{ width: 28, height: 28, fontSize: 12, display: "inline-grid" }} onClick={async () => { await st.setValuations(a.id, vals.filter(y => y.date !== x.date)); onChange(); }}>✕</button></span></div>)}</details>}
    </div>}</div>;
}

function Movs({ accs, txs, st, reload }: Ctx) {
  const names = Object.fromEntries(accs.map(a => [a.id, a.name])), months = [...new Set(txs.map(t => t.date.slice(0, 7)))].sort().reverse();
  const [q, setQ] = useState(""), [n, setN] = useState(50), [mes, setMes] = useState(""), [acc, setAcc] = useState(0);
  const list = useMemo(() => txs.filter(t => (!mes || t.date.startsWith(mes)) && (!acc || t.accountId === acc) && (!q || (t.concept + t.category + names[t.accountId]).toLowerCase().includes(q.toLowerCase()))).sort((a, b) => b.date.localeCompare(a.date)), [txs, q, mes, acc]);
  if (!accs.length) return <div className="info">Primero crea una cuenta con 🏦 (arriba).</div>;
  return <>
    <div className="grid g3" style={{ marginBottom: 8 }}>
      <select value={mes} onChange={e => setMes(e.target.value)}><option value="">Todos los meses</option>{months.map(m => <option key={m}>{m}</option>)}</select>
      <select value={acc} onChange={e => setAcc(+e.target.value)}><option value={0}>Todas las cuentas</option>{accs.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select>
      <input placeholder="🔍 Buscar…" value={q} onChange={e => setQ(e.target.value)} /></div>
    <div className="cap" style={{ marginBottom: 6 }}>{list.length} movimientos</div>
    <div className="box" style={{ padding: "4px 16px" }}>{list.slice(0, n).map(t => <div className="row" key={t.key} style={{ flexDirection: "column", gap: 2 }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}><span>{t.concept || "—"}</span><b className="amt" style={{ color: t.amount > 0 ? "var(--green)" : undefined }}>{eur(t.amount)}</b></div>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center" }} className="cap"><span>{t.date} · {names[t.accountId]}</span>
        <select style={{ width: "auto", minHeight: 30, padding: "2px 8px", fontSize: ".85rem" }} value={t.category} onChange={async e => { await st.updateTx(t.key, { category: e.target.value }); await reload(); }}>
          {CATEGORIES.map(([c]) => <option key={c}>{c}</option>)}</select></div></div>)}
      {list.length === 0 && <div className="cap" style={{ padding: 12 }}>Sin movimientos.</div>}</div>
    {list.length > n && <button className="pri" onClick={() => setN(n + 50)}>Ver más</button>}</>;
}

function Importar({ st, accs, cfg, reload, close }: Ctx) {
  const [aid, setAid] = useState(accs[0]?.id); const [msg, setMsg] = useState("");
  if (!accs.length) return <p>Primero añade una cuenta con ＋.</p>;
  return <><h3>Importar archivo</h3><select value={aid} onChange={e => setAid(+e.target.value)}>{accs.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select>
    <input type="file" accept=".csv,.xls,.xlsx" onChange={async e => {
      const f = e.target.files?.[0]; if (!f) return; setMsg("Leyendo…");
      try {
        const p = parseBankFile(new Uint8Array(await f.arrayBuffer())); const a = accs.find(x => x.id === aid)!;
        if (!p.items.length) return setMsg("No he encontrado movimientos en el archivo.");
        const acc = { ...a, ...(p.lastBalance ? { anchorDate: p.lastBalance[0], anchorBalance: p.lastBalance[1] } : {}) };
        await st.saveAccount(acc); const n = await st.addTxs(await toTxs(acc, p.items, cfg.owners)); const all0 = await st.txs(), accs2 = await st.accounts(), det = detectTransfers(accs2, all0);
        for (const [k, c] of Object.entries(det)) await st.updateTx(k, { category: c });
        const mir = cardMirrors(accs2, await st.txs()); if (mir.add.length) await st.addTxs(mir.add); if (mir.remove.length) await st.deleteTxs(mir.remove); await reload();
        setMsg(`${Object.keys(det).length ? Object.keys(det).length + " movimientos marcados como traspaso entre tus cuentas. " : ""}${mir.add.length ? mir.add.length + " pagos de tarjeta sumados. " : ""}${n} movimientos nuevos, ${p.items.length - n} ya estaban.`);
      } catch (err) { setMsg("No he podido leer el archivo: " + (err as Error).message); }
    }} /><p>{msg}</p><button className="pri" onClick={close}>Cerrar</button></>;
}

function Cuentas({ st, accs, reload }: Ctx) {
  const [name, setName] = useState(""); const [kind, setKind] = useState<Account["kind"]>("cuenta"); const [cyc, setCyc] = useState<"natural" | "habil">("natural");
  const cards = accs.filter(a => a.kind === "tarjeta");
  return <><h3>Cuentas</h3>{accs.map(a => <div className="row" key={a.id}><span>{a.name} <span className="cap">({a.kind})</span></span>
    {a.kind === "tarjeta" && <select style={{ width: "auto" }} value={a.cardCycle ?? "natural"} onChange={async e => { await st.saveAccount({ ...a, cardCycle: e.target.value as "natural" | "habil" }); await reload(); }}><option value="natural">Mes natural</option><option value="habil">Penúltimo día hábil</option></select>}
    {a.kind === "cuenta" && cards.length > 0 && <select style={{ width: "auto" }} value={a.cardId ?? -1} onChange={async e => { const v = +e.target.value; await st.saveAccount({ ...a, cardId: v < 0 ? undefined : v }); await reload(); }}><option value={-1}>Tarjeta: auto</option><option value={0}>Sin tarjeta</option>{cards.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select>}
    <label className="cap"><input type="checkbox" style={{ width: "auto" }} checked={a.liquid} onChange={async e => { await st.saveAccount({ ...a, liquid: e.target.checked }); await reload(); }} /> líquida</label></div>)}
    <input placeholder="Nombre (p. ej. BBVA)" value={name} onChange={e => setName(e.target.value)} />
    <select value={kind} onChange={e => setKind(e.target.value as Account["kind"])}><option value="cuenta">Cuenta</option><option value="tarjeta">Tarjeta de crédito</option><option value="inversion">Inversión</option></select>
    {kind === "tarjeta" && <select value={cyc} onChange={e => setCyc(e.target.value as "natural" | "habil")}><option value="natural">Se liquida por mes natural</option><option value="habil">Del penúltimo día hábil al penúltimo día hábil (Santander)</option></select>}
    <button className="pri" disabled={!name.trim()} onClick={async () => { await st.saveAccount({ name: name.trim(), kind, liquid: kind === "cuenta", ...(kind === "tarjeta" ? { cardCycle: cyc } : {}) }); setName(""); await reload(); }}>Añadir cuenta</button></>;
}

async function saveFile(name: string, text: string) {
  const file = new File([text], name, { type: "application/json" });
  try { if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: name }); return; } } catch (e) { if ((e as Error).name === "AbortError") return; }
  const u = URL.createObjectURL(file), el = document.createElement("a"); el.href = u; el.download = name; el.click(); setTimeout(() => URL.revokeObjectURL(u), 2000);
}
const PIN_KEY = "finanzas.pin";
const getPin = () => { try { return JSON.parse(localStorage.getItem(PIN_KEY) ?? "null") as { salt: string; hash: string } | null; } catch { return null; } };

function Ajustes({ st, cfg, reload, close }: Ctx) {
  const [b, setB] = useState(String(cfg.budget)); const [o, setO] = useState(cfg.owners.join(", "));
  const [pass, setPass] = useState(""); const [cid, setCid] = useState(cfg.driveClientId ?? ""); const [msg, setMsg] = useState(""); const [pin, setPin] = useState("");
  const run = async (f: () => Promise<string>) => { setMsg("Un momento…"); try { setMsg(await f()); } catch (e) { setMsg("⚠️ " + (e as Error).message); } };
  const needPass = () => { if (pass.length < 8) throw new Error("La contraseña de cifrado debe tener al menos 8 caracteres."); };
  return <><h3>Ajustes</h3><label className="cap">Límite de gasto mensual (€)</label><input inputMode="decimal" value={b} onChange={e => setB(e.target.value)} />
    <label className="cap">Tu nombre en las transferencias (separa varios con coma)</label><input value={o} onChange={e => setO(e.target.value)} />
    <button className="pri" onClick={async () => { await st.saveSettings({ ...cfg, budget: parseFloat(b.replace(",", ".")) || cfg.budget, owners: o.split(",").map(x => x.trim()).filter(Boolean) }); await reload(); close(); }}>Guardar</button>

    <h3>Dónde se guardan tus datos</h3>
    <select value={cfg.mode} onChange={async e => { await st.saveSettings({ ...cfg, mode: e.target.value as Settings["mode"] }); await reload(); }}>
      <option value="local">Solo en este móvil</option><option value="drive">Sincronizar con Google Drive</option></select>
    {cfg.mode === "local" && <div className="warn">Con “solo en este móvil”, si pierdes el teléfono o desinstalas la app perderás tus datos. Haz copias en archivo (abajo) o activa Google Drive.</div>}
    <label className="cap">Contraseña de cifrado (la necesitas en cada dispositivo; si la olvidas, nadie puede recuperar la copia)</label>
    <input type="password" autoComplete="new-password" value={pass} onChange={e => setPass(e.target.value)} />
    {cfg.mode === "drive" && <>
      <label className="cap">ID de cliente de Google (lo creas una vez en Google Cloud)</label>
      <input value={cid} onChange={e => setCid(e.target.value)} onBlur={async () => { await st.saveSettings({ ...cfg, driveClientId: cid.trim() }); }} placeholder="xxxx.apps.googleusercontent.com" />
      <button className="pri" onClick={() => run(async () => { needPass(); if (!cid.trim()) throw new Error("Falta el ID de cliente de Google.");
        const r = await syncNow(st, driveProvider(await googleToken(cid.trim())), pass); await reload(); return r.fusionado ? "Sincronizado con Google Drive (datos de otros dispositivos incluidos)." : "Primera copia subida a Google Drive."; })}>Sincronizar ahora</button>
      <div className="cap">Tus datos se cifran en este móvil antes de subirlos; Google solo guarda un archivo ilegible en una carpeta privada de la app.</div></>}

    <h3>Copia en archivo (iCloud Drive, Archivos…)</h3>
    <div className="cap">Genera un archivo cifrado y guárdalo donde quieras, por ejemplo en iCloud Drive. Sirve también para pasar tus datos a otro móvil.</div>
    <button className="pri" onClick={() => run(async () => { needPass(); await saveFile(`finanzas-${today()}.finanzas`, await exportEncrypted(st, pass)); return "Copia creada."; })}>Guardar copia cifrada</button>
    <input type="file" onChange={e => { const f = e.target.files?.[0]; if (f) run(async () => { needPass(); await importEncrypted(st, await f.text(), pass); await reload(); return "Copia restaurada y fusionada con tus datos."; }); }} />
    {msg && <p>{msg}</p>}

    <h3>Bloqueo de la app</h3>
    <div className="cap">{getPin() ? "La app pide PIN al abrirse." : "Sin PIN: cualquiera con tu móvil desbloqueado puede abrirla."}</div>
    <input inputMode="numeric" type="password" placeholder="PIN de 4 a 8 cifras" value={pin} onChange={e => setPin(e.target.value.replace(/\D/g, ""))} />
    <button className="pri" disabled={pin.length < 4} onClick={async () => { try { localStorage.setItem(PIN_KEY, JSON.stringify(await hashPin(pin))); setPin(""); setMsg("PIN guardado."); } catch { setMsg("⚠️ No se pudo guardar el PIN."); } }}>Guardar PIN</button>
    {getPin() && <button className="pri red" onClick={() => { try { localStorage.removeItem(PIN_KEY); } catch {} setMsg("PIN eliminado."); }}>Quitar PIN</button>}</>;
}

function Lock({ onOk }: { onOk: () => void }) {
  const [pin, setPin] = useState(""), [bad, setBad] = useState(false);
  return <div className="app" style={{ paddingTop: 80, textAlign: "center" }}><h1>Finanzas</h1><p className="cap">Introduce tu PIN</p>
    <input inputMode="numeric" type="password" autoFocus value={pin} style={{ textAlign: "center", fontSize: 24 }} onChange={e => { setPin(e.target.value.replace(/\D/g, "")); setBad(false); }} />
    {bad && <p className="bad">PIN incorrecto</p>}
    <button className="pri" onClick={async () => { const p = getPin()!; (await hashPin(pin, p.salt)).hash === p.hash ? onOk() : setBad(true); }}>Entrar</button></div>;
}
