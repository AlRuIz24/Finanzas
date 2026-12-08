import { useEffect, useMemo, useState } from "react";
import { openStore, DEFAULT_SETTINGS, type Store, type Account, type Tx, type Settings, type Valuation } from "./store";
import { parseBankFile } from "./read";
import { toTxs, monthSpend, balanceOf, eur } from "./model";
import { CATEGORIES } from "./defaults";
import { syncNow, exportEncrypted, importEncrypted } from "./sync";
import { hashPin } from "./crypto";
import { driveProvider, googleToken } from "./drive";
import { cardCycleTotal, cardMirrors, investBalance, investSummary } from "./finance";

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
  return <div className="app">
    <header><h1>Finanzas</h1><div className="icons">
      <button className="ib" title="Importar" onClick={() => setModal("importar")}>⤓</button>
      <button className="ib" title="Más cuentas" onClick={() => setModal("cuentas")}>＋</button>
      <button className="ib" title="Ajustes" onClick={() => setModal("ajustes")}>⚙</button></div></header>
    {cfg.mode === "local" && <div className="warn">Tus datos están solo en este móvil. Si lo pierdes o desinstalas la app, se pierden. Puedes activar la copia en Google Drive en Ajustes.</div>}
    {vista === "resumen" && <Resumen {...ctx} />}
    {vista === "inversion" && <Inversion {...ctx} />}
    {vista === "movimientos" && <Movs {...ctx} />}
    <nav>{(["resumen", "inversion", "movimientos"] as Vista[]).map(v => <button key={v} className={vista === v ? "on" : ""} onClick={() => setVista(v)}>{v === "resumen" ? "Resumen" : v === "inversion" ? "Inversión" : "Movimientos"}</button>)}</nav>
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

function Resumen({ st, accs, txs, cfg }: Ctx) {
  const vals = useVals(st, accs);
  const months = [...new Set([...txs.map(t => t.date.slice(0, 7)), today().slice(0, 7)])].sort().reverse();
  const withData = [...new Set(txs.map(t => t.date.slice(0, 7)))].sort().reverse();
  const [ym, setYm] = useState(withData[0] ?? months[0]);
  const [y, m] = ym.split("-").map(Number), dim = new Date(y, m, 0).getDate();
  const isNow = ym === today().slice(0, 7), day = isNow ? +today().slice(8) : dim;
  const fin = `${ym}-${String(dim).padStart(2, "0")}`;
  const gasto = monthSpend(txs, ym), pc = cfg.budget ? gasto / cfg.budget * 100 : 0, resta = cfg.budget - gasto;
  type Line = { a: Account; saldo: number | null; lines: string[] };
  const rows: Line[] = accs.map(a => {
    const mine = txs.filter(t => t.accountId === a.id);
    if (a.kind === "inversion") {
      const v = vals[a.id] ?? [], [saldo, inv, valor] = investBalance(v, mine, fin);
      return { a, saldo: mine.length || v.length ? saldo : null, lines: [`Invertido ${eur(inv)}` + (valor !== null ? ` · valor ${eur(valor)}` : ""), valor !== null ? "Cuenta el menor de los dos" : "Sin valoraciones: cuenta lo invertido"] };
    }
    if (a.kind === "tarjeta") {
      const c = cardCycleTotal(a, txs, ym);
      return { a, saldo: mine.length ? c.total : null, lines: [`Compras del ciclo de ${ym} (${c.desde} → ${c.hasta})`] };
    }
    const b = balanceOf(a, txs);
    return { a, saldo: b, lines: b !== null && a.anchorDate === undefined ? [`Sin saldo conocido: suma de movimientos desde el ${mine.map(t => t.date).sort()[0]}`] : [] };
  });
  const counted = rows.filter(r => r.saldo !== null);
  const liquido = counted.filter(r => r.a.liquid || r.a.kind === "tarjeta").reduce((s, r) => s + (r.saldo as number), 0);
  const noLiq = counted.filter(r => !r.a.liquid && r.a.kind !== "tarjeta");
  return <>
    <select value={ym} onChange={e => setYm(e.target.value)}>{months.map(x => <option key={x}>{x}</option>)}</select>
    <div className="card"><div className="mut">Gasto de {ym}</div><div className="big">{eur(gasto)}</div>
      <div className="bar"><i className={pc > 100 ? "over" : ""} style={{ width: Math.min(100, pc) + "%" }} /></div>
      <div className="mut">{pc.toFixed(0)} % de {eur(cfg.budget)} · {resta < 0 ? <span className="bad">te has pasado {eur(-resta)}</span> : isNow ? `te quedan ${eur(resta / Math.max(1, dim - day + 1))} al día` : `sobran ${eur(resta)}`}</div></div>
    <div className="card"><div className="mut">Capital líquido</div><div className="big">{eur(liquido)}</div>
      {noLiq.length > 0 && <div className="mut">No cuenta: {noLiq.map(r => `${r.a.name} ${eur(r.saldo as number)}`).join(", ")}</div>}</div>
    {accs.length === 0 && <div className="card mut">Añade una cuenta con ＋ e importa su archivo con ⤓.</div>}
    {rows.map(({ a, saldo, lines }) => a.kind === "tarjeta"
      ? <div className="card" key={a.id}><div className="mut">💳 {a.name}</div><div className="big">{saldo === null ? "Sin datos" : eur(saldo)}</div>{lines.map(l => <div className="mut" key={l}>{l}</div>)}</div>
      : <div className="card" key={a.id}><div className="row"><span>{a.kind === "inversion" ? "📈" : "🏦"} {a.name}{a.liquid || a.kind === "inversion" ? "" : " 🔒"}</span><span className="amt">{saldo === null ? "Sin datos" : eur(saldo)}</span></div>
        {lines.map(l => <div className="mut" key={l}>{l}</div>)}</div>)}</>;
}

function Inversion({ st, accs, txs }: Ctx) {
  const [tick, setTick] = useState(0), vals = useVals(st, accs, tick); const inv = accs.filter(a => a.kind === "inversion");
  if (!inv.length) return <div className="card mut">Crea una cuenta de tipo Inversión con ＋. Aquí anotarás su valor y verás lo que ganas.</div>;
  return <>{inv.map(a => <InvCard key={a.id} a={a} vals={vals[a.id] ?? []} flows={txs.filter(t => t.accountId === a.id)} st={st} onChange={() => setTick(t => t + 1)} />)}</>;
}

function InvCard({ a, vals, flows, st, onChange }: { a: Account; vals: Valuation[]; flows: Tx[]; st: Store; onChange: () => void }) {
  const [open, setOpen] = useState(true), [d, setD] = useState(today()), [v, setV] = useState("");
  const R = investSummary(vals, flows);
  return <div className="card"><button className="ib" style={{ width: "100%", textAlign: "left", fontSize: 16, fontWeight: 600 }} onClick={() => setOpen(!open)}>📈 {a.name} {open ? "▾" : "▸"}</button>
    {open && <>
      {R.valor === null ? <div className="warn">Aún no hay ningún valor anotado: no puedo calcular el rendimiento. Anota el valor de hoy.</div> : <>
        <div className="mut">Rendimiento desde que se conoce el valor (primera valoración: {R.fecha_v0})</div>
        <div className="row"><span>Valor actual <span className="mut">a {R.fecha_valor}</span></span><b className="amt">{eur(R.valor)}</b></div>
        <div className="row"><span>Ganancia desde entonces</span><b className="amt">{vals.length >= 2 ? `${eur(R.ganancia_conocida!)} ${pct(R.rent_conocida)}` : "anota otro valor"}</b></div>
        <div className="row"><span>Ganancia sobre lo aportado</span><b className="amt">{eur(R.ganancia_total!)} {pct(R.rent_total)}</b></div>
        {R.primera_aport && R.fecha_v0 && R.primera_aport < R.fecha_v0 && <div className="mut">Hay aportaciones desde el {R.primera_aport}, antes de la primera valoración: de ese tramo no se conoce el rendimiento.</div>}</>}
      <div className="mut" style={{ marginTop: 8 }}>Aportaciones: {R.n} · {eur(R.aportado)}{R.n ? ` · del ${R.primera_aport} al ${R.ultima_aport}` : ""}</div>
      <div style={{ display: "flex", gap: 6 }}><input type="date" value={d} onChange={e => setD(e.target.value)} /><input inputMode="decimal" placeholder="Valor total €" value={v} onChange={e => setV(e.target.value)} />
        <button className="pri" style={{ width: "auto" }} disabled={!(parseFloat(v.replace(",", ".")) >= 0)} onClick={async () => {
          await st.setValuations(a.id, [...vals.filter(x => x.date !== d), { date: d, value: parseFloat(v.replace(",", ".")) }]); setV(""); onChange(); }}>Anotar</button></div>
      {vals.length > 0 && <details><summary className="mut">Valores anotados ({vals.length})</summary>
        {vals.map(x => <div className="row" key={x.date}><span>{x.date}</span><span className="amt">{eur(x.value)} <button className="ib" style={{ fontSize: 14 }} onClick={async () => { await st.setValuations(a.id, vals.filter(y => y.date !== x.date)); onChange(); }}>✕</button></span></div>)}</details>}
    </>}</div>;
}

function Movs({ accs, txs, st, reload }: Ctx) {
  const [q, setQ] = useState(""); const [n, setN] = useState(50); const names = Object.fromEntries(accs.map(a => [a.id, a.name]));
  const list = useMemo(() => txs.filter(t => !q || (t.concept + t.category + names[t.accountId]).toLowerCase().includes(q.toLowerCase())).sort((a, b) => b.date.localeCompare(a.date)), [txs, q]);
  return <><input placeholder="Buscar…" value={q} onChange={e => setQ(e.target.value)} />
    <div className="card">{list.slice(0, n).map(t => <div className="row" key={t.key} style={{ flexDirection: "column" }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}><span>{t.concept || "—"}</span><span className={"amt " + (t.amount < 0 ? "" : "")}>{eur(t.amount)}</span></div>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }} className="mut"><span>{t.date} · {names[t.accountId]}</span>
        <select style={{ width: "auto", padding: 2, margin: 0 }} value={t.category} onChange={async e => { await st.updateTx(t.key, { category: e.target.value }); await reload(); }}>
          {CATEGORIES.map(([c]) => <option key={c}>{c}</option>)}</select></div></div>)}
      {list.length === 0 && <div className="mut">Sin movimientos.</div>}</div>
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
        await st.saveAccount(acc); const n = await st.addTxs(await toTxs(acc, p.items, cfg.owners)); const all = await st.txs(), mir = cardMirrors(await st.accounts(), all); if (mir.add.length) await st.addTxs(mir.add); if (mir.remove.length) await st.deleteTxs(mir.remove); await reload();
        setMsg(`${mir.add.length ? mir.add.length + " pagos de tarjeta sumados. " : ""}${n} movimientos nuevos, ${p.items.length - n} ya estaban.`);
      } catch (err) { setMsg("No he podido leer el archivo: " + (err as Error).message); }
    }} /><p>{msg}</p><button className="pri" onClick={close}>Cerrar</button></>;
}

function Cuentas({ st, accs, reload }: Ctx) {
  const [name, setName] = useState(""); const [kind, setKind] = useState<Account["kind"]>("cuenta"); const [cyc, setCyc] = useState<"natural" | "habil">("natural");
  const cards = accs.filter(a => a.kind === "tarjeta");
  return <><h3>Cuentas</h3>{accs.map(a => <div className="row" key={a.id}><span>{a.name} <span className="mut">({a.kind})</span></span>
    {a.kind === "tarjeta" && <select style={{ width: "auto" }} value={a.cardCycle ?? "natural"} onChange={async e => { await st.saveAccount({ ...a, cardCycle: e.target.value as "natural" | "habil" }); await reload(); }}><option value="natural">Mes natural</option><option value="habil">Penúltimo día hábil</option></select>}
    {a.kind === "cuenta" && cards.length > 0 && <select style={{ width: "auto" }} value={a.cardId ?? -1} onChange={async e => { const v = +e.target.value; await st.saveAccount({ ...a, cardId: v < 0 ? undefined : v }); await reload(); }}><option value={-1}>Tarjeta: auto</option><option value={0}>Sin tarjeta</option>{cards.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select>}
    <label className="mut"><input type="checkbox" style={{ width: "auto" }} checked={a.liquid} onChange={async e => { await st.saveAccount({ ...a, liquid: e.target.checked }); await reload(); }} /> líquida</label></div>)}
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
  return <><h3>Ajustes</h3><label className="mut">Límite de gasto mensual (€)</label><input inputMode="decimal" value={b} onChange={e => setB(e.target.value)} />
    <label className="mut">Tu nombre en las transferencias (separa varios con coma)</label><input value={o} onChange={e => setO(e.target.value)} />
    <button className="pri" onClick={async () => { await st.saveSettings({ ...cfg, budget: parseFloat(b.replace(",", ".")) || cfg.budget, owners: o.split(",").map(x => x.trim()).filter(Boolean) }); await reload(); close(); }}>Guardar</button>

    <h3>Dónde se guardan tus datos</h3>
    <select value={cfg.mode} onChange={async e => { await st.saveSettings({ ...cfg, mode: e.target.value as Settings["mode"] }); await reload(); }}>
      <option value="local">Solo en este móvil</option><option value="drive">Sincronizar con Google Drive</option></select>
    {cfg.mode === "local" && <div className="warn">Con “solo en este móvil”, si pierdes el teléfono o desinstalas la app perderás tus datos. Haz copias en archivo (abajo) o activa Google Drive.</div>}
    <label className="mut">Contraseña de cifrado (la necesitas en cada dispositivo; si la olvidas, nadie puede recuperar la copia)</label>
    <input type="password" autoComplete="new-password" value={pass} onChange={e => setPass(e.target.value)} />
    {cfg.mode === "drive" && <>
      <label className="mut">ID de cliente de Google (lo creas una vez en Google Cloud)</label>
      <input value={cid} onChange={e => setCid(e.target.value)} onBlur={async () => { await st.saveSettings({ ...cfg, driveClientId: cid.trim() }); }} placeholder="xxxx.apps.googleusercontent.com" />
      <button className="pri" onClick={() => run(async () => { needPass(); if (!cid.trim()) throw new Error("Falta el ID de cliente de Google.");
        const r = await syncNow(st, driveProvider(await googleToken(cid.trim())), pass); await reload(); return r.fusionado ? "Sincronizado con Google Drive (datos de otros dispositivos incluidos)." : "Primera copia subida a Google Drive."; })}>Sincronizar ahora</button>
      <div className="mut">Tus datos se cifran en este móvil antes de subirlos; Google solo guarda un archivo ilegible en una carpeta privada de la app.</div></>}

    <h3>Copia en archivo (iCloud Drive, Archivos…)</h3>
    <div className="mut">Genera un archivo cifrado y guárdalo donde quieras, por ejemplo en iCloud Drive. Sirve también para pasar tus datos a otro móvil.</div>
    <button className="pri" onClick={() => run(async () => { needPass(); await saveFile(`finanzas-${today()}.finanzas`, await exportEncrypted(st, pass)); return "Copia creada."; })}>Guardar copia cifrada</button>
    <input type="file" onChange={e => { const f = e.target.files?.[0]; if (f) run(async () => { needPass(); await importEncrypted(st, await f.text(), pass); await reload(); return "Copia restaurada y fusionada con tus datos."; }); }} />
    {msg && <p>{msg}</p>}

    <h3>Bloqueo de la app</h3>
    <div className="mut">{getPin() ? "La app pide PIN al abrirse." : "Sin PIN: cualquiera con tu móvil desbloqueado puede abrirla."}</div>
    <input inputMode="numeric" type="password" placeholder="PIN de 4 a 8 cifras" value={pin} onChange={e => setPin(e.target.value.replace(/\D/g, ""))} />
    <button className="pri" disabled={pin.length < 4} onClick={async () => { try { localStorage.setItem(PIN_KEY, JSON.stringify(await hashPin(pin))); setPin(""); setMsg("PIN guardado."); } catch { setMsg("⚠️ No se pudo guardar el PIN."); } }}>Guardar PIN</button>
    {getPin() && <button className="pri" style={{ background: "var(--bad)" }} onClick={() => { try { localStorage.removeItem(PIN_KEY); } catch {} setMsg("PIN eliminado."); }}>Quitar PIN</button>}</>;
}

function Lock({ onOk }: { onOk: () => void }) {
  const [pin, setPin] = useState(""), [bad, setBad] = useState(false);
  return <div className="app" style={{ paddingTop: 80, textAlign: "center" }}><h1>Finanzas</h1><p className="mut">Introduce tu PIN</p>
    <input inputMode="numeric" type="password" autoFocus value={pin} style={{ textAlign: "center", fontSize: 24 }} onChange={e => { setPin(e.target.value.replace(/\D/g, "")); setBad(false); }} />
    {bad && <p className="bad">PIN incorrecto</p>}
    <button className="pri" onClick={async () => { const p = getPin()!; (await hashPin(pin, p.salt)).hash === p.hash ? onOk() : setBad(true); }}>Entrar</button></div>;
}
