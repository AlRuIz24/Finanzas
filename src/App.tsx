import { useEffect, useMemo, useRef, useState } from "react";
import { openStore, DEFAULT_SETTINGS, KEEP_BACKUPS, type BackupInfo, type Store, type Account, type Tx, type Settings, type Valuation, type Bonus, type Tier, type BonusKind } from "./store";
import { readTable, mapRows, lastBalance, headerOf, resolveMap, type Row, type ColMap, type SavedMap } from "./read";
import { autoCategory } from "./categorize";
import { norm } from "./text";
import { toTxs, monthSummary, accountMonthReport, balanceOf, eur, eur as eurM, curOf, toView } from "./model";
import { Fx, CURRENCIES, fetchRates, isCode, type Rates } from "./fx";
import { allCategories, allRules, kindsOf, recategorize, cleanKw } from "./cats";
import { SIN_CAT } from "./text";
import { syncNow, exportEncrypted, importEncrypted, restoreReplace, restoreReplaceFrom, restoreReplacePush, pushLocal } from "./sync";
import { makeAutoSync, getPrefs, setPrefs, type SyncState } from "./autosync";
import { GOOGLE_CLIENT_ID } from "./config";
import { hashPin } from "./crypto";
import { driveProvider, googleToken, NeedAuth } from "./drive";
import { bonusPlan, evalBonuses, neededBalances, tierInterest, transferPlan, BONUS_KINDS, BONUS_SHORT, IRPF, nfmt, type Item } from "./bonus";
import { cardCycleTotal, holidaySet, cardMirrors, detectTransfers, investBalance, investSummary, invPeriods, invMonthGain, similarExisting } from "./finance";

type Vista = "resumen" | "inversion" | "movimientos";
type Modal = null | "importar" | "cuentas" | "ajustes";
const today = () => new Date().toISOString().slice(0, 10);

export default function App() {
  const [st, setSt] = useState<Store>(); const [accs, setAccs] = useState<Account[]>([]); const [txs, setTxs] = useState<Tx[]>([]);
  const [rates, setRates] = useState<Rates>({ series: {} }); const [cfg, setCfg] = useState<Settings>(DEFAULT_SETTINGS); const [vista, setVista] = useState<Vista>("resumen"); const [modal, setModal] = useState<Modal>(null);
  const load = async (s = st!) => { setAccs(await s.accounts()); setTxs(await s.txs()); setCfg(await s.settings()); setRates(await s.rates()); };
  // Sincronización automática con Google Drive (si la has activado en Ajustes): al abrir, al volver a la app y poco después de cada cambio.
  const [sync, setSync] = useState<SyncState>({ kind: "off" }); const cfgRef = useRef(cfg); cfgRef.current = cfg;
  const cid = () => cfgRef.current.driveClientId?.trim() || GOOGLE_CLIENT_ID;
  const auto = useMemo(() => (st ? makeAutoSync({ store: st, onState: setSync, onDone: () => load(st),
    enabled: () => { const p = getPrefs(); return cfgRef.current.mode === "drive" && !!cid() && p.auto && !!p.pass; }, pass: () => getPrefs().pass,
    provider: async () => driveProvider(await googleToken(cid(), true)) }) : null), [st]);
  const reload = async (s = st!) => { await load(s); auto?.trigger(); };
  useEffect(() => { if (!auto) return; const w = () => document.visibilityState === "visible" && auto.wake(); document.addEventListener("visibilitychange", w); window.addEventListener("online", w); auto.trigger(1500);
    return () => { document.removeEventListener("visibilitychange", w); window.removeEventListener("online", w); auto.stop(); }; }, [auto]);
  const fx = useMemo(() => new Fx(rates, cfg.fx ?? {}), [rates, cfg.fx]);
  // Cambios del BCE: se bajan una vez al día si hay alguna moneda distinta del euro (sin conexión se usan los ya guardados).
  const curs = useMemo(() => [...new Set([...accs.map(curOf), cfg.baseCurrency || "EUR", cfg.viewCurrency || "EUR"])].filter(c => c !== "EUR"), [accs, cfg.baseCurrency, cfg.viewCurrency]);
  useEffect(() => { if (!st || !curs.length || !navigator.onLine) return;
    const miss = curs.filter(c => !rates.series[c]); if (rates.fetched === today() && !miss.length) return;
    const first = txs.map(t => t.date).sort()[0] ?? today(), d = new Date(first + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() - 7);
    fetchRates(curs, d.toISOString().slice(0, 10), rates).then(async r => { await st.saveRates(r.rates); setRates(r.rates); }).catch(() => {}); }, [st, curs.join(), txs.length, rates.fetched]);
  useEffect(() => { openStore().then(async s => { setSt(s); await load(s); }); }, []);
  const [unlocked, setUnlocked] = useState(!getPin());
  if (!unlocked) return <Lock onOk={() => setUnlocked(true)} />;
  if (!st) return <div className="app">Cargando…</div>;
  const ctx = { st, accs, txs, cfg, fx, reload, close: () => setModal(null), sync, auto };
  const T: [Vista, string][] = [["resumen", "Resumen"], ["inversion", "Inversión"], ["movimientos", "Movimientos"]];
  return <div className="app">
    <div className="top"><h1>💶 Finanzas</h1><div className="icons"><SyncChip sync={sync} cid={cid()} auto={auto} onOpen={() => setModal("ajustes")} />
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
function ago(t: number) { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? "ahora mismo" : m < 60 ? `hace ${m} min` : `hace ${Math.round(m / 60)} h`; }
/** Estado de la sincronización automática; si Google pide permiso de nuevo, un toque lo da. */
function SyncChip({ sync, cid, auto, onOpen }: { sync: SyncState; cid: string; auto: ReturnType<typeof makeAutoSync> | null; onOpen: () => void }) {
  if (sync.kind === "off") return null;
  const reconnect = async () => { try { await googleToken(cid, false); auto?.run(); } catch { onOpen(); } };
  const [t, tip, f] = sync.kind === "busy" ? ["⏳", "Sincronizando con Google Drive…", onOpen] : sync.kind === "ok" ? ["☁️✓", "Sincronizado " + ago(sync.at), onOpen]
    : sync.kind === "auth" ? ["☁️ Reconectar", "Google necesita que vuelvas a dar permiso: toca aquí", reconnect] : ["⚠️", "No se pudo sincronizar: " + sync.msg, onOpen];
  return <button className="ib" style={{ width: "auto", padding: "0 10px", fontSize: 13 }} title={tip} aria-label={tip} onClick={f}>{t}</button>;
}

type Ctx = { st: Store; accs: Account[]; txs: Tx[]; cfg: Settings; fx: Fx; sync?: SyncState; auto?: ReturnType<typeof makeAutoSync> | null; reload: () => Promise<void>; close: () => void };

const pct = (n: number | null) => (n === null ? "" : n.toFixed(2).replace(".", ",") + " %");

function useVals(st: Store, accs: Account[], tick = 0) {
  const [v, setV] = useState<Record<number, Valuation[]>>({});
  useEffect(() => { (async () => { const o: Record<number, Valuation[]> = {}; for (const a of accs.filter(x => x.kind === "inversion")) o[a.id] = await st.valuations(a.id); setV(o); })(); }, [accs, tick]);
  return v;
}

const semaforo = (p: number) => (p < 75 ? "🟢 Vas bien" : p <= 100 ? "🟠 Cuidado, te acercas al límite" : "🔴 Te has pasado del límite");

function CurInput({ value, onChange, w = 80 }: { value: string; onChange: (c: string) => void; w?: number }) {
  return <><input list="monedas" style={{ width: w, textTransform: "uppercase" }} maxLength={3} value={value} onChange={e => onChange(e.target.value.toUpperCase())} />
    <datalist id="monedas">{CURRENCIES.map(c => <option key={c} value={c} />)}</datalist></>;
}

function Metric({ label, value, cap, help }: { label: string; value: string; cap?: string; help?: string }) {
  return <div className="box"><div className="lab" title={help}>{label}{help ? " ⓘ" : ""}</div><div className="val">{value}</div>{cap && <div className="cap" style={{ marginTop: 6 }}>{cap}</div>}</div>;
}

function Resumen({ st, accs, txs, cfg, fx, reload }: Ctx) {
  const vals = useVals(st, accs);
  const hoy = today(), months = [...new Set([...txs.map(t => t.date.slice(0, 7)), hoy.slice(0, 7)])].sort().reverse();
  const withData = [...new Set(txs.map(t => t.date.slice(0, 7)))].sort().reverse();
  const [ym, setYm] = useState(withData[0] ?? months[0]); const [sub, setSub] = useState<"cuentas" | "ganar" | "gastos">("cuentas");
  const [y, m] = ym.split("-").map(Number), dim = new Date(y, m, 0).getDate(), isNow = ym === hoy.slice(0, 7);
  const fin = `${ym}-${String(dim).padStart(2, "0")}`;
  const hol = useMemo(() => holidaySet([y - 1, y, y + 1], cfg.festivos, cfg.festivosNac !== false), [y, cfg.festivos, cfg.festivosNac]);
  const base = cfg.baseCurrency || "EUR", V = cfg.viewCurrency || base, at = fin < hoy ? fin : hoy, cv = (x: number, from: string) => fx.conv(x, from, V, at) ?? x;
  const S = monthSummary(toView(txs, accs, V, fx), accs, ym, kindsOf(cfg), !!cfg.gastoBruto), budget = cv(cfg.budget, base);
  const gasto = S.gasto, pc = budget ? gasto / budget * 100 : 0, quedan = budget - gasto;
  const usadas = [...new Set([V, ...accs.map(curOf)])], sinCambio = usadas.filter(c => !fx.has(c));
  const dias = dim - +hoy.slice(8) + 1;
  type Line = { a: Account; saldo: number | null; lines: string[]; gan?: number };
  const rows: Line[] = accs.map(a => {
    const mine = txs.filter(t => t.accountId === a.id);
    if (a.kind === "inversion") {
      const v = vals[a.id] ?? [], [saldo, inv, valor] = investBalance(v, mine, fin);
      return { a, saldo: mine.length || v.length ? saldo : null, lines: [`Invertido: **${eur(inv, curOf(a))}**` + (valor !== null ? ` · Valor actual: **${eur(valor, curOf(a))}**` : ""), valor !== null ? "Cuenta el menor de los dos." : "Sin valoraciones: cuenta lo invertido."] };
    }
    if (a.kind === "tarjeta") { const c = cardCycleTotal(a, txs, ym, hol); return { a, saldo: mine.length ? c.total : null, lines: [`Compras del ciclo de ${ym}: ${c.desde} → ${c.hasta}`] }; }
    if (!mine.length && a.anchorDate === undefined) return { a, saldo: null, lines: ["No hay datos"] };
    const R = accountMonthReport(a, txs, ym, hoy), lines = [`Saldo medio del mes: **${eur(R.mediaProyectada, curOf(a))}**`];
    if (a.anchorDate === undefined) lines.push(`ℹ️ Sin saldo conocido: calculado sumando los movimientos desde el ${mine.map(t => t.date).sort()[0]}.`);
    return { a, saldo: R.saldoHoy, lines };
  });
  const interes = accs.filter(a => a.kind === "cuenta" && a.tiers?.length).reduce((t, a) => { const R = accountMonthReport(a, txs, ym, hoy), dim2 = Math.round((Date.parse(R.hasta) - Date.parse(R.desde)) / 86400000) + 1; return t + cv(tierInterest(R.mediaProyectada, a.tiers!, a.tierMode, dim2)[0] * (1 - IRPF), curOf(a)); }, 0);
  const ganInv = accs.filter(a => a.kind === "inversion" && (vals[a.id]?.length ?? 0) >= 1).map(a => ({ a, g: invMonthGain(vals[a.id] ?? [], txs.filter(t => t.accountId === a.id), ym) }));
  const ganTot = ganInv.reduce((t, x) => t + (x.g === null ? 0 : cv(x.g, curOf(x.a))), 0);
  const counted = rows.filter(r => r.saldo !== null);
  const liquido = counted.filter(r => r.a.liquid || r.a.kind === "tarjeta").reduce((s, r) => s + cv(r.saldo as number, curOf(r.a)), 0);
  const total = counted.reduce((s, r) => s + cv(r.saldo as number, curOf(r.a)), 0), noLiq = counted.filter(r => !r.a.liquid && r.a.kind !== "tarjeta");
  const bold = (t: string) => t.split("**").map((x, i) => (i % 2 ? <b key={i}>{x}</b> : x));
  return <>
    <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "end" }}>
      <div><label className="l">Mes</label><select style={{ width: 150 }} value={ym} onChange={e => setYm(e.target.value)}>{months.map(x => <option key={x}>{x}</option>)}</select></div>
      <div><label className="l">Ver el total en</label><select style={{ width: 110 }} value={V} onChange={async e => { await st.saveSettings({ ...cfg, viewCurrency: e.target.value }); await reload(); }}>
        {[...new Set([V, base, ...accs.map(curOf), ...CURRENCIES])].map(c => <option key={c}>{c}</option>)}</select></div></div>
    {sinCambio.length > 0 && <div className="warn" style={{ marginTop: 10 }}>Aún no tengo el cambio de {sinCambio.join(", ")}: hace falta conexión una vez para bajarlo (se guarda), o puedes ponerlo a mano en ⚙️ Ajustes. Mientras tanto esas cuentas se suman sin convertir.</div>}
    <div className="grid g4" style={{ marginTop: 14 }}>
      <Metric label="💧 Capital líquido" value={eur(liquido, V)} help="Dinero que puedes sacar cuando quieras: suma de las cuentas marcadas como líquidas (se descuenta lo que debes en tarjetas)." cap={`Ahorrado total: ${eur(total, V)}` + (noLiq.length ? ` (incluye ${noLiq.map(r => `${r.a.name} ${eur(cv(r.saldo as number, curOf(r.a)), V)}`).join(", ")})` : "")} />
      <Metric label="⬇️ Ingresos" value={eur(S.ingresos, V)} /><Metric label={cfg.gastoBruto ? "⬆️ Gasto (bruto)" : "⬆️ Gasto (neto)"} help={cfg.gastoBruto ? "Solo cuenta lo que pagas: las devoluciones y los Bizums recibidos NO restan." : "Lo que pagas menos devoluciones y Bizums recibidos con categoría de gasto (por ejemplo, un amigo que te devuelve su parte). Puedes cambiarlo en Ajustes → General."} value={eur(gasto, V)} /><Metric label="🏁 Ahorro del mes" value={eur(S.ahorro, V)} /></div>
    <div className="box"><b>Límite de gasto de {eur(budget, V)}</b> · {semaforo(pc)} · {pc.toFixed(0)} % gastado
      <div className="prog"><i style={{ width: Math.min(100, Math.max(0, pc)) + "%", background: pc > 100 ? "var(--bad)" : pc >= 75 ? "#ffa421" : "var(--blue)" }} /></div>
      <div className="grid g3" style={{ margin: 0 }}>
        <div><div className="lab">Gastado</div><div className="val">{eur(gasto, V)}</div></div>
        <div><div className="lab">{quedan >= 0 ? "Te queda" : "Te has pasado"}</div><div className="val">{eur(Math.abs(quedan), V)}</div></div>
        <div><div className="lab">{isNow ? `Puedes gastar al día (${dias} días)` : "Media diaria del mes"}</div><div className="val">{eur(isNow ? Math.max(quedan, 0) / dias : gasto / dim, V)}</div></div></div></div>
    <div className="tabs sub"><button className={sub === "cuentas" ? "on" : ""} onClick={() => setSub("cuentas")}>🏦 Mis cuentas</button><button className={sub === "ganar" ? "on" : ""} onClick={() => setSub("ganar")}>🎯 Qué hacer para ganar más</button><button className={sub === "gastos" ? "on" : ""} onClick={() => setSub("gastos")}>🛒 En qué gasto</button></div>
    {sub === "ganar" && <Plan accs={accs.filter(a => curOf(a) === base)} txs={txs} moneda={base} otras={accs.filter(a => curOf(a) !== base).map(a => a.name)} />}
    {sub === "cuentas" && <>
      <div className="grid g2"><div className="box"><div className="lab">Intereses del mes (netos de IRPF {Math.round(IRPF * 100)} %)</div><div className="val">{eur(interes, V)}</div></div>
        {ganInv.length > 0 && <div className="box"><div className="lab" title="Valor nuevo − valor anterior − lo aportado entre medias, según las valoraciones que has anotado en el mes.">📈 Ganancia de inversión del mes ⓘ</div>
          <div className="val" style={{ color: ganTot < 0 ? "var(--bad)" : undefined }}>{ganInv.some(x => x.g !== null) ? eur(ganTot, V) : "Sin valoraciones"}</div>
          <div className="cap" style={{ marginTop: 6 }}>{ganInv.some(x => x.g !== null) ? ganInv.filter(x => x.g !== null).map(x => `${x.a.name} ${x.g! >= 0 ? "+" : ""}${eur(x.g!, curOf(x.a))}`).join(" · ") : `Anota el valor de tus inversiones en ${ym} (pestaña Inversión).`}</div></div>}</div>
      {accs.length === 0 && <div className="info">Empieza creando tus cuentas con 🏦 (arriba) e importa el archivo de cada banco con 📥.</div>}
      <div className="grid g2">{rows.map(({ a, saldo, lines }) => <div className="box" key={a.id}>
        <b>{a.kind === "tarjeta" ? "💳" : a.kind === "inversion" ? "📈" : "🏦"} {a.name}{!a.liquid && a.kind === "cuenta" ? " 🔒" : ""}</b>
        <div className="val s" style={{ margin: "10px 0 8px" }}>{saldo === null ? "Sin datos" : eur(saldo, curOf(a))}</div>
        {lines.map(l => <div key={l}>{bold(l)}</div>)}</div>)}</div>
      <div className="cap">Saldo = al cierre del mes elegido (hoy, si es el mes en curso). Saldo medio = media de los saldos diarios del periodo; en el mes en curso se supone que mantienes el saldo de hoy.</div></>}
    {sub === "gastos" && (S.porCategoria.length === 0 ? <div className="cap">Sin gastos este mes.</div> : <div className="box bars">
      {S.porCategoria.map(([c, v]) => <div className="b" key={c}><span>{c}</span><i style={{ width: (v / S.porCategoria[0][1] * 100) + "%" }} /><span className="amt" style={{ textAlign: "right" }}>{(v / gasto * 100).toFixed(0)} %</span></div>)}
      {S.porCategoria.map(([c, v]) => <div className="row" key={c}><span>{c}</span><span className="amt">{eur(v, V)}</span></div>)}</div>)}
  </>;
}


function Plan({ accs, txs, moneda, otras }: { accs: Account[]; txs: Tx[]; moneda: string; otras: string[] }) {
  const eur = (n: number) => eurM(n, moneda);
  const hoy = today(), ym = hoy.slice(0, 7);
  const cuentas = accs.filter(a => a.kind === "cuenta" && (a.bonuses?.length || a.tiers?.length));
  const rep = Object.fromEntries(cuentas.map(a => [a.name, accountMonthReport(a, txs, ym, hoy)]));
  const liquido = Object.values(rep).reduce((t, r) => t + r.saldoHoy, 0);
  const nom = txs.filter(t => t.amount > 0 && norm(t.concept).includes("nomina")), byM: Record<string, number> = {}; nom.forEach(t => (byM[t.date.slice(0, 7)] = (byM[t.date.slice(0, 7)] ?? 0) + t.amount));
  const ms = Object.values(byM).sort((a, b) => a - b), sug = ms.length ? (ms.length % 2 ? ms[(ms.length - 1) / 2] : (ms[ms.length / 2 - 1] + ms[ms.length / 2]) / 2) * 12 : 0;
  const [sueldo, setSueldo] = useState(Math.round(sug / 100) * 100), [disp, setDisp] = useState(Math.round(Math.max(liquido, 0) * 100) / 100);
  const items: Item[] = cuentas.map(a => ({ name: a.name, bonuses: a.bonuses ?? [], tiers: a.tiers ?? [], mode: a.tierMode }));
  const R = useMemo(() => (items.length ? bonusPlan(items, disp, sueldo) : null), [JSON.stringify(items), disp, sueldo]);
  if (!cuentas.length || !R) return <div className="info">Aquí te diré qué sueldo y qué saldos necesitas en cada banco para sacar el máximo. Primero apunta, en 🏦 → cada cuenta → «Bonificaciones y tramos», lo que te da cada banco (por ejemplo, 25 € si tienes un saldo medio de más de 10.000 €).</div>;
  const p = R.plan, targets = Object.fromEntries(cuentas.filter(a => a.name in p.saldos).map(a => [a.name, p.saldos[a.name]]));
  const cur = Object.fromEntries(Object.entries(rep).map(([n, r]) => [n, r.saldoHoy]));
  const need = neededBalances(targets, rep), esteMes = Object.values(need).reduce((a, b) => a + b, 0) <= disp + 1, T = transferPlan(cur, esteMes ? need : targets);
  const rows = cuentas.flatMap(a => evalBonuses(a, txs, ym, hoy).map(r => ({ ...r, cuenta: a.name }))), got = rows.reduce((t, r) => t + r.obtenido, 0), posible = rows.reduce((t, r) => t + r.amount, 0);
  const num = (v: string) => parseFloat(v.replace(",", ".")) || 0;
  return <>
    {otras.length > 0 && <div className="cap" style={{ marginBottom: 8 }}>El plan solo usa tus cuentas en {moneda} (la moneda base). Quedan fuera: {otras.join(", ")}.</div>}
    <div className="box"><b>🎯 Plan de bonificaciones: qué sueldo y qué saldos necesitas</b>
      <div className="grid g2" style={{ margin: "10px 0 0" }}>
        <div><label className="l">Tu sueldo anual (€)</label><input inputMode="decimal" defaultValue={sueldo} onBlur={e => setSueldo(num(e.target.value))} /></div>
        <div><label className="l">Dinero que repartes entre estas cuentas (€)</label><input inputMode="decimal" defaultValue={disp} onBlur={e => setDisp(num(e.target.value))} /></div></div>
      <div className="grid g3" style={{ margin: "14px 0 0" }}>
        <div><div className="lab">Podrías ganar al mes (bruto)</div><div className="val">{eur(p.bruto)}</div></div>
        <div><div className="lab">Neto de IRPF {Math.round(IRPF * 100)} %</div><div className="val">{eur(p.neto)}</div></div>
        <div><div className="lab">Bonificaciones + intereses</div><div className="val s">{eur(p.bonificaciones)} + {eur(p.intereses)}</div></div></div>
      {R.sueldo_para_maximo !== null && <div className="cap" style={{ marginTop: 8 }}>Para llevarte el máximo posible ({eur(R.max_posible)} brutos al mes) necesitas un sueldo anual de al menos <b>{eur(R.sueldo_para_maximo)}</b>.</div>}</div>
    <div className="box"><b>Qué hacer para sacar el máximo</b>
      {p.nomina && <div>• Domicilia la nómina en <b>{p.nomina}</b>.</div>}
      {T.moves.length > 0 && <div style={{ margin: "8px 0" }}>{T.moves.map(([o, d, x], i) => <div className="row" key={i}><span>{o} → {d}</span><b className="amt">{eur(x)}</b></div>)}</div>}
      {!T.moves.length && !Object.keys(T.falta).length && <div>• No necesitas hacer traspasos: tus saldos ya están como pide el plan.</div>}
      {Object.entries(T.falta).map(([n, x]) => <div key={n}>• Faltan <b>{eur(x)}</b> en <b>{n}</b> y no salen de tus otras cuentas del plan: tendrás que ingresarlos desde fuera.</div>)}
      {Object.entries(T.sobra).map(([n, x]) => <div key={n}>• Te sobran {eur(x)} en {n}: no aportan a ninguna bonificación; déjalos donde quieras.</div>)}
      {esteMes ? <div className="cap" style={{ marginTop: 8 }}>Hazlo cuanto antes: el saldo medio es la media de todos los días del periodo, así que estos saldos están calculados para llegar al objetivo en el periodo actual manteniéndolos hasta el final. Saldo estable a partir del siguiente periodo: {Object.entries(targets).filter(([, v]) => v > 0.5).map(([n, v]) => `${n} ${eur(v)}`).join(", ") || "—"}.</div>
        : <div className="warn" style={{ marginTop: 8 }}>Este periodo ya no te da tiempo a llegar a todos los saldos medios con tu dinero. Los traspasos de arriba llevan cada cuenta a su saldo estable objetivo para que funcione desde el siguiente periodo.</div>}</div>
    <div className="box"><b>Bonificaciones de {ym}</b>: {eur(got)} brutos conseguidos de {eur(posible)} posibles
      <div className="prog"><i style={{ width: (posible ? Math.min(100, got / posible * 100) : 0) + "%" }} /></div>
      {rows.map((r, i) => <div className="row" key={i} style={{ flexDirection: "column", gap: 0 }}><div style={{ display: "flex", justifyContent: "space-between" }}><span>{r.cumple ? "✅" : "⬜"} {r.cuenta} · {r.name}</span><b className="amt">{eur(r.obtenido)} <span className="cap">({eur(r.amount)})</span></b></div><div className="cap">{r.detalle}</div></div>)}
      <div className="cap" style={{ marginTop: 6 }}>Entre paréntesis, lo que cobrarías si cumplieras la condición.</div></div></>;
}

function Inversion({ st, accs, txs, reload }: Ctx) {
  const [tick, setTick] = useState(0), vals = useVals(st, accs, tick); const inv = accs.filter(a => a.kind === "inversion");
  if (!inv.length) return <div className="info">Crea una cuenta de tipo «Inversión» con 🏦 (arriba). Aquí anotarás su valor y verás lo que ganas.</div>;
  return <><div className="cap" style={{ marginBottom: 12 }}>Las aportaciones salen de los movimientos de la cuenta (importa su extracto). Anota el valor cuando quieras: cada día si te interesa el detalle diario.</div>
    {inv.map(a => <InvCard key={a.id} a={a} vals={vals[a.id] ?? []} flows={txs.filter(t => t.accountId === a.id)} st={st} onChange={() => { setTick(t => t + 1); reload(); }} />)}</>;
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
  const cu = curOf(a), fmt = (n: number) => eur(n, cu);
  const [open, setOpen] = useState(true), [d, setD] = useState(today()), [v, setV] = useState("");
  const R = investSummary(vals, flows), P = invPeriods(vals, flows);
  return <div className="box" style={{ padding: 0 }}>
    <button style={{ all: "unset", cursor: "pointer", display: "block", width: "100%", padding: "12px 16px", fontWeight: 600 }} onClick={() => setOpen(!open)}>{open ? "⌄" : "›"}&nbsp; 📈 {a.name}</button>
    {open && <div style={{ padding: "0 16px 16px" }}>
      <div className="box">{R.valor === null ? <div className="info" style={{ margin: 0 }}>Aún no hay ningún valor anotado: no puedo calcular el rendimiento. Anota el valor de hoy más abajo.</div> : <>
        <div><b>Rendimiento desde que se conoce el valor</b> (primera valoración: {R.fecha_v0})</div>
        <div className="grid g3" style={{ margin: "12px 0 0" }}>
          <div><div className="lab">Valor actual</div><div className="val">{fmt(R.valor)}</div><span className="chip n">a {R.fecha_valor}</span></div>
          <div><div className="lab">Ganancia desde entonces</div>{vals.length >= 2 ? <><div className="val">{fmt(R.ganancia_conocida!)}</div><Delta v={R.ganancia_conocida!} p={R.rent_conocida} /></> : <><div className="val">—</div><span className="chip n">anota otro valor</span></>}</div>
          <div><div className="lab">Ganancia sobre todo lo aportado</div><div className="val">{fmt(R.ganancia_total!)}</div><Delta v={R.ganancia_total!} p={R.rent_total} /></div></div>
        {R.primera_aport && R.fecha_v0 && R.primera_aport < R.fecha_v0 && <div className="cap" style={{ marginTop: 10 }}>Tienes aportaciones desde el {R.primera_aport}, antes de la primera valoración: de ese tramo no se conoce el rendimiento, pero «ganancia sobre todo lo aportado» sí lo incluye (valor actual − lo aportado).</div>}</>}</div>
      <div className="box"><b>Aportaciones</b> · {R.n} en total · <b>{fmt(R.aportado)}</b> aportado{R.n ? ` · de ${R.primera_aport} a ${R.ultima_aport}` : ""}
        {R.serie.length > 1 && <LineChart serie={R.serie} />}</div>
      <div className="box"><div style={{ display: "grid", gridTemplateColumns: "1fr 1fr auto", gap: 8, alignItems: "end" }}>
        <div><label className="l">Fecha</label><input type="date" value={d} onChange={e => setD(e.target.value)} /></div>
        <div><label className="l">Valor total hoy ({cu})</label><input inputMode="decimal" placeholder="0,00" value={v} onChange={e => setV(e.target.value)} /></div>
        <button className="pri" disabled={!(parseFloat(v.replace(",", ".")) >= 0)} onClick={async () => { await st.setValuations(a.id, [...vals.filter(x => x.date !== d), { date: d, value: parseFloat(v.replace(",", ".")) }]); setV(""); onChange(); }}>Anotar</button></div></div>
      {P.length > 0 && <div className="grid g2" style={{ marginBottom: 8 }}>
        <div><div className="lab">Último periodo</div><div className="val">{fmt(P[P.length - 1].g)}</div><Delta v={P[P.length - 1].g} p={P[P.length - 1].r} /></div>
        <div><div className="lab">Ganancia este mes</div><div className="val">{fmt(P.filter(x => x.fecha.startsWith(today().slice(0, 7))).reduce((s, x) => s + x.g, 0))}</div></div></div>}
      {vals.length > 0 && <details><summary>Editar o borrar valores anotados ({vals.length})</summary>
        {vals.map(x => <div className="row" key={x.date}><span>{x.date}</span><span className="amt">{fmt(x.value)} <button className="ib" style={{ width: 28, height: 28, fontSize: 12, display: "inline-grid" }} onClick={async () => { await st.setValuations(a.id, vals.filter(y => y.date !== x.date)); onChange(); }}>✕</button></span></div>)}</details>}
    </div>}</div>;
}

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

function Movs({ accs, txs, st, reload, cfg }: Ctx) {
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

function Importar({ st, accs, cfg, fx, reload, close }: Ctx) {
  const [aid, setAid] = useState(accs[0]?.id); const [msg, setMsg] = useState("");
  const [rows, setRows] = useState<Row[] | null>(null), [hdr, setHdr] = useState(0), [map, setMap] = useState<ColMap | null>(null);
  const acc = accs.find(x => x.id === aid), header = rows ? headerOf(rows, hdr) : [];
  const items = useMemo(() => (rows && map ? mapRows(rows, hdr, map) : []), [rows, hdr, map]);
  // Posibles duplicados: nuevos que se parecen a otros que ya tienes (mismo importe, otra fecha). Por defecto NO se importan; tú decides.
  const [pv, setPv] = useState<Tx[]>([]), [dups, setDups] = useState<{ i: number; e: Tx }[]>([]), [yes, setYes] = useState<Set<number>>(new Set());
  useEffect(() => { let off = false; (async () => {
    if (!acc || !items.length) { setPv([]); setDups([]); setYes(new Set()); return; }
    const t = await toTxs(acc, items, cfg.owners, allRules(cfg)), d = similarExisting(t, (await st.txs()).filter(x => x.accountId === acc.id));
    if (!off) { setPv(t); setDups(d); setYes(new Set()); } })(); return () => { off = true; }; }, [items, aid]);
  if (!accs.length) return <p>Primero añade una cuenta con 🏦 (arriba).</p>;
  const skip = new Set(dups.filter(d => !yes.has(d.i)).map(d => d.i));
  const lab = (i: number | null) => (i === null ? "—" : header[i] || `Columna ${i + 1}`);
  const Sel = ({ k, title }: { k: "date" | "amount" | "debit" | "credit" | "balance"; title: string }) => <div><label className="l">{title}</label>
    <select value={map![k] ?? -1} onChange={e => setMap({ ...map!, [k]: +e.target.value < 0 ? null : +e.target.value })}><option value={-1}>—</option>{header.map((_, i) => <option key={i} value={i}>{lab(i)}</option>)}</select></div>;
  // Columnas recordadas: las de esta cuenta y, si no valen, las de otra cuenta con las mismas columnas.
  const pick = (r: Row[], h?: number) => { for (const sv of [acc?.csvMap, ...accs.filter(x => x.id !== aid).map(x => x.csvMap)] as (SavedMap | undefined)[]) { if (!sv) continue; const R = resolveMap(r, sv, h); if (R.saved) return R; } return resolveMap(r, undefined, h); };
  const load = async (f: File) => {
    setMsg("Leyendo…");
    try { const r = readTable(new Uint8Array(await f.arrayBuffer())); if (r.length < 2) { setRows(null); return setMsg("El archivo no parece tener movimientos."); }
      const R = pick(r); setRows(r); setHdr(R.hdr); setMap(R.map); setMsg(""); }
    catch (err) { setRows(null); setMsg("No he podido leer el archivo: " + (err as Error).message); }
  };
  const doImport = async () => {
    if (!acc || !map) return; const lb = lastBalance(items);
    const a2 = { ...acc, csvMap: { hdr, map, names: header }, ...(lb ? { anchorDate: lb[0], anchorBalance: lb[1] } : {}) };
    await st.saveAccount(a2); const n = await st.addTxs(pv.filter((_, i) => !skip.has(i)));
    const all0 = await st.txs(), accs2 = await st.accounts(), det = detectTransfers(accs2, all0, 3, fx);
    for (const [k, c] of Object.entries(det)) await st.updateTx(k, { category: c });
    const mir = cardMirrors(accs2, await st.txs()); if (mir.add.length) await st.addTxs(mir.add); if (mir.remove.length) await st.deleteTxs(mir.remove); await reload();
    setRows(null); setMap(null); setMsg(`${Object.keys(det).length ? Object.keys(det).length + " movimientos marcados como traspaso entre tus cuentas. " : ""}${mir.add.length ? mir.add.length + " pagos de tarjeta sumados. " : ""}${n} movimientos nuevos, ${items.length - n - skip.size} ya estaban${skip.size ? `, ${skip.size} sin importar por parecer duplicados` : ""}. Recordaré las columnas de esta cuenta.`);
  };
  return <><h3>Importar archivo</h3><label className="l">Cuenta</label><select value={aid} onChange={e => { setAid(+e.target.value); setRows(null); setMap(null); }}>{accs.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select>
    <label className="l">Archivo del banco (.csv, .xls o .xlsx)</label><input type="file" accept=".csv,.xls,.xlsx" key={String(rows === null) + aid} onChange={e => { const f = e.target.files?.[0]; if (f) load(f); }} />
    {rows && map && <>
      <label className="l">Fila de cabecera</label>
      <select value={hdr} onChange={e => { const h = +e.target.value; const R = pick(rows, h); setHdr(h); setMap(R.map); }}>
        <option value={-1}>Sin cabecera (los datos empiezan en la primera fila)</option>{rows.slice(0, 12).map((r, i) => <option key={i} value={i}>Fila {i + 1}: {r.slice(0, 4).join(" | ").slice(0, 60)}</option>)}</select>
      <div className="grid g2" style={{ margin: 0, gap: 4 }}><Sel k="date" title="Fecha" /><Sel k="amount" title="Importe (con signo)" /><Sel k="debit" title="Cargo (si va aparte)" /><Sel k="credit" title="Abono (si va aparte)" /></div>
      <Sel k="balance" title="Saldo tras cada movimiento (opcional: así fijo el saldo real)" />
      <label className="l">Texto del movimiento (se unen todas las columnas que marques)</label>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>{header.map((_, i) => <label key={i} className="cap" style={{ display: "flex", gap: 4, alignItems: "center" }}><input type="checkbox" style={{ width: "auto", minHeight: 0 }} checked={map.concept.includes(i)} onChange={e => setMap({ ...map, concept: e.target.checked ? [...map.concept, i].sort((x, y) => x - y) : map.concept.filter(x => x !== i) })} />{lab(i)}</label>)}</div>
      {(map.date === null || (map.amount === null && map.debit === null && map.credit === null)) && <div className="warn" style={{ marginTop: 8 }}>No he encontrado sola la columna de fecha o la de importe. Elígelas arriba.</div>}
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

const num = (v: string) => { const n = parseFloat(v.replace(",", ".")); return Number.isFinite(n) ? n : 0; };
function CuentaEditor({ a, st, reload }: { a: Account; st: Store; reload: () => Promise<void> }) {
  const [tiers, setTiers] = useState<Tier[]>(a.tiers ?? []), [bon, setBon] = useState<Bonus[]>(a.bonuses ?? []), [mode, setMode] = useState(a.tierMode ?? "total");
  const [ok, setOk] = useState("");
  const inp = (v: number | undefined, f: (n: number) => void, w = 90) => <input style={{ width: w }} inputMode="decimal" defaultValue={v ?? ""} onBlur={e => f(num(e.target.value))} />;
  return <div>
    <div className="lab" style={{ marginTop: 12 }}><b>Tramos de interés</b> (saldo medio desde X € → tipo anual %)</div>
    {tiers.map((t, i) => <div key={i} style={{ display: "flex", gap: 6, alignItems: "center" }}>desde {inp(t.minAvg, n => setTiers(tiers.map((x, j) => (j === i ? { ...x, minAvg: n } : x))))} € → {inp(t.rate, n => setTiers(tiers.map((x, j) => (j === i ? { ...x, rate: n } : x))), 70)} %
      <button className="ib" style={{ width: 30, height: 30 }} onClick={() => setTiers(tiers.filter((_, j) => j !== i))}>✕</button></div>)}
    <button className="pri" onClick={() => setTiers([...tiers, { minAvg: 0, rate: 0 }])}>＋ Añadir tramo</button>
    {tiers.length > 1 && <select value={mode} onChange={e => setMode(e.target.value as "total" | "marginal")}><option value="total">El tipo del tramo alcanzado se aplica a todo el saldo</option><option value="marginal">Cada tramo se aplica solo a su parte del saldo</option></select>}
    <div className="lab" style={{ marginTop: 12 }}><b>Bonificaciones</b> (€ brutos al mes si se cumple)</div>
    {bon.map((b, i) => <div className="box" key={i} style={{ padding: 10, margin: "6px 0" }}>
      <select value={b.kind} onChange={e => setBon(bon.map((x, j) => (j === i ? { ...x, kind: e.target.value as BonusKind, name: BONUS_SHORT[e.target.value] } : x)))}>{Object.entries(BONUS_KINDS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>Importe exigido {inp(b.threshold, n => setBon(bon.map((x, j) => (j === i ? { ...x, threshold: n } : x))))} € · Te dan {inp(b.amount, n => setBon(bon.map((x, j) => (j === i ? { ...x, amount: n } : x))), 80)} €
        {b.kind === "sueldo" && <>· pagas {inp(b.pagas ?? 12, n => setBon(bon.map((x, j) => (j === i ? { ...x, pagas: n } : x))), 60)}</>}
        <button className="ib" style={{ width: 30, height: 30 }} onClick={() => setBon(bon.filter((_, j) => j !== i))}>✕</button></div></div>)}
    <button className="pri" onClick={() => setBon([...bon, { name: BONUS_SHORT.saldo_medio, kind: "saldo_medio", threshold: 0, amount: 0 }])}>＋ Añadir bonificación</button>
    <div><button className="pri red" onClick={async () => { 
      await st.saveAccount({ ...a, tiers: tiers.filter(t => t.rate >= 0), tierMode: mode, bonuses: bon.map(b => ({ ...b, name: b.name || BONUS_SHORT[b.kind] })) }); await reload(); setOk("Guardado ✔"); }}>Guardar</button> {ok}</div></div>;
}

const KIND_ICON = { cuenta: "🏦", tarjeta: "💳", inversion: "📈" } as const, KIND_NAME = { cuenta: "Cuenta", tarjeta: "Tarjeta de crédito", inversion: "Inversión" } as const;

/** Todo lo de una cuenta en un solo sitio: datos, importación, bonificaciones y borrado. */
function Ficha({ a, accs, n, st, reload }: { a: Account; accs: Account[]; n: number; st: Store; reload: () => Promise<void> }) {
  const [name, setName] = useState(a.name), [sure, setSure] = useState(false), [day, setDay] = useState(String(a.avgStartDay ?? ""));
  const cards = accs.filter(x => x.kind === "tarjeta"), save = async (p: Partial<Account>) => { await st.saveAccount({ ...a, ...p }); await reload(); };
  const cm = a.csvMap, colName = (i: number | null | undefined) => (i === null || i === undefined ? "—" : cm?.names[i] || `columna ${i + 1}`);
  return <>
    <div className="lab"><b>Datos</b></div>
    <div style={{ display: "flex", gap: 6 }}><input value={name} onChange={e => setName(e.target.value)} />
      <button className="pri" disabled={!name.trim() || name.trim() === a.name} onClick={() => save({ name: name.trim() })}>Renombrar</button></div>
    <div style={{ display: "flex", gap: 14, flexWrap: "wrap", alignItems: "center", margin: "8px 0" }}>
      <span className="cap">Moneda <CurInput value={a.currency || "EUR"} w={84} onChange={c => { if (isCode(c)) save({ currency: c === "EUR" ? undefined : c }); }} /></span>
      {a.kind === "cuenta" && <label className="cap" style={{ display: "flex", gap: 6, alignItems: "center" }}><input type="checkbox" style={{ width: "auto", minHeight: 0 }} checked={a.liquid} onChange={e => save({ liquid: e.target.checked })} />Dinero líquido (cuenta en el capital disponible)</label>}</div>
    {a.kind === "tarjeta" && <><label className="l">Cuándo se liquida</label><select value={a.cardCycle ?? "natural"} onChange={e => save({ cardCycle: e.target.value as "natural" | "habil" })}><option value="natural">Mes natural</option><option value="habil">Del penúltimo día hábil al penúltimo día hábil (Santander; sin sábados, domingos ni festivos)</option></select></>}
    {a.kind === "cuenta" && cards.length > 0 && <><label className="l">Tarjeta que se paga desde esta cuenta</label><select value={a.cardId ?? -1} onChange={e => { const v = +e.target.value; save({ cardId: v < 0 ? undefined : v }); }}><option value={-1}>Automática (por el nombre)</option><option value={0}>Ninguna</option>{cards.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></>}
    {a.kind === "cuenta" && <><label className="l">Periodo del saldo medio</label>
      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>empieza el día <input style={{ width: 70 }} inputMode="numeric" placeholder="1" value={day} onChange={e => setDay(e.target.value.replace(/\D/g, ""))}
        onBlur={() => { const d = parseInt(day, 10), v = d > 1 && d <= 28 ? d : undefined; if (v !== a.avgStartDay) save({ avgStartDay: v }); }} /> de cada mes</div>
      <div className="cap">Vacío o 1 = mes natural. Algunos bancos (Bankinter, por ejemplo) calculan el saldo medio de otro día al mismo día del mes siguiente; pon aquí el día en que empieza su periodo.</div></>}

    <div className="lab" style={{ marginTop: 14 }}><b>Importación</b></div>
    {cm ? <div className="cap">Columnas recordadas: fecha = <b>{colName(cm.map.date)}</b>, importe = <b>{colName(cm.map.amount ?? cm.map.credit)}</b>, texto = <b>{cm.map.concept.map(colName).join(" + ") || "—"}</b>.
      <button className="pri" style={{ marginLeft: 8 }} onClick={() => save({ csvMap: undefined })}>Olvidar</button></div>
      : <div className="cap">Aún no hay columnas recordadas: se elegirán en la primera importación.</div>}

    {a.kind === "cuenta" && <><div className="lab" style={{ marginTop: 14 }}><b>Intereses y bonificaciones</b></div><CuentaEditor a={a} st={st} reload={reload} /></>}

    <div style={{ marginTop: 14 }}><button className="pri" style={{ color: "var(--bad)" }} onClick={async () => { if (!sure) return setSure(true); await st.deleteAccount(a.id); await reload(); }}>
      {sure ? `¿Seguro? Se borrarán también sus ${n} movimientos (queda una copia automática). Pulsa otra vez` : "🗑 Eliminar cuenta"}</button></div></>;
}

function Cuentas({ st, accs, txs, cfg, reload }: Ctx) {
  const [open, setOpen] = useState(""), [name, setName] = useState(""), [ncur, setNcur] = useState(cfg.baseCurrency || "EUR"); const [kind, setKind] = useState<Account["kind"]>("cuenta"); const [cyc, setCyc] = useState<"natural" | "habil">("natural");
  const sorted = [...accs].sort((x, y) => x.kind.localeCompare(y.kind) || x.name.localeCompare(y.name));
  return <><h3 style={{ marginTop: 0 }}>🏦 Cuentas</h3>
    <div className="cap" style={{ marginBottom: 10 }}>Toca una cuenta para ver y cambiar todo lo suyo. Las columnas del archivo del banco se eligen al importar (📥).</div>
    {accs.length === 0 && <div className="info">Aún no tienes cuentas. Añade la primera abajo.</div>}
    {sorted.map(a => { const n = txs.filter(t => t.accountId === a.id).length, cu = curOf(a);
      return <Sec key={a.id} id={"a" + a.id} icon={KIND_ICON[a.kind]} title={a.name} open={open} set={setOpen}
        sub={`${KIND_NAME[a.kind]} · ${cu} · ${n} movimientos${a.kind === "cuenta" && !a.liquid ? " · 🔒 no líquida" : ""}`}><Ficha a={a} accs={accs} n={n} st={st} reload={reload} /></Sec>; })}
    <div className="box"><b>➕ Añadir cuenta</b>
      <input placeholder="Nombre (p. ej. BBVA)" value={name} onChange={e => setName(e.target.value)} />
      <select value={kind} onChange={e => setKind(e.target.value as Account["kind"])}><option value="cuenta">Cuenta</option><option value="tarjeta">Tarjeta de crédito</option><option value="inversion">Inversión</option></select>
      {kind === "tarjeta" && <select value={cyc} onChange={e => setCyc(e.target.value as "natural" | "habil")}><option value="natural">Se liquida por mes natural</option><option value="habil">Del penúltimo día hábil al penúltimo día hábil (Santander)</option></select>}
      <div className="cap">Moneda de la cuenta: <CurInput value={ncur} onChange={setNcur} /></div>
      <button className="pri red" disabled={!name.trim() || !isCode(ncur)} onClick={async () => { await st.saveAccount({ name: name.trim(), kind, liquid: kind === "cuenta", ...(ncur !== "EUR" ? { currency: ncur } : {}), ...(kind === "tarjeta" ? { cardCycle: cyc } : {}) }); setName(""); await reload(); }}>Añadir cuenta</button></div></>;
}

async function saveFile(name: string, text: string) {
  const file = new File([text], name, { type: "application/json" });
  try { if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: name }); return; } } catch (e) { if ((e as Error).name === "AbortError") return; }
  const u = URL.createObjectURL(file), el = document.createElement("a"); el.href = u; el.download = name; el.click(); setTimeout(() => URL.revokeObjectURL(u), 2000);
}
const PIN_KEY = "finanzas.pin";
const getPin = () => { try { return JSON.parse(localStorage.getItem(PIN_KEY) ?? "null") as { salt: string; hash: string } | null; } catch { return null; } };

/** Cambios a mano (mandan sobre los automáticos del BCE): unidades de la moneda por 1 EUR. */
function FxSettings({ st, cfg, fx, reload }: { st: Store; cfg: Settings; fx: Fx; reload: () => Promise<void> }) {
  const [c, setC] = useState(""), [v, setV] = useState(""), man = Object.entries(cfg.fx ?? {});
  const save = async (m: Record<string, number>) => { await st.saveSettings({ ...cfg, fx: Object.keys(m).length ? m : undefined }); await reload(); };
  return <>
    <div className="cap">Se bajan solos del Banco Central Europeo, día a día, y se usa el de la fecha de cada movimiento. Si una moneda no está ahí o quieres fijar un cambio, ponlo a mano: vale para todas las fechas.</div>
    {man.map(([k, x]) => <div className="row" key={k}><span>1 EUR = {x} {k}</span><button className="ib" style={{ width: 30, height: 30 }} onClick={() => { const m = { ...(cfg.fx ?? {}) }; delete m[k]; save(m); }}>✕</button></div>)}
    <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>1 EUR = <input style={{ width: 90 }} inputMode="decimal" placeholder="0,86" value={v} onChange={e => setV(e.target.value)} /> <CurInput value={c} onChange={setC} w={84} />
      <button className="pri" disabled={!isCode(c) || c === "EUR" || !(num(v) > 0)} onClick={async () => { await save({ ...(cfg.fx ?? {}), [c]: num(v) }); setC(""); setV(""); }}>Fijar</button></div>
    <div className="cap">{["GBP", "USD", "CHF"].filter(k => fx.has(k) && !(cfg.fx ?? {})[k]).length ? "Cambios automáticos disponibles: " + ["GBP", "USD", "CHF"].filter(k => fx.has(k)).join(", ") + "…" : "Aún no hay cambios automáticos guardados (hace falta conexión una vez)."}</div></>;
}

function Sec({ id, icon, title, sub, open, set, children }: { id: string; icon: string; title: string; sub: string; open: string; set: (v: string) => void; children: React.ReactNode }) {
  const on = open === id;
  return <div className="box sec"><button className="sh" aria-expanded={on} onClick={() => set(on ? "" : id)}><span><b>{icon} {title}</b><span className="cap" style={{ display: "block" }}>{sub}</span></span><span>{on ? "⌄" : "›"}</span></button>
    {on && <div className="sb">{children}</div>}</div>;
}

/** Copias que la app hace sola en este dispositivo antes de borrar cosas, reemplazar todo o sincronizar (las últimas 8). */
function BackupList({ st, reload }: { st: Store; reload: () => Promise<void> }) {
  const [list, setList] = useState<BackupInfo[] | null>(null), [msg, setMsg] = useState("");
  const load = () => st.backups().then(setList);
  useEffect(() => { load(); }, []);
  const when = (t: number) => new Date(t).toLocaleString("es-ES", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  return <>
    <div className="cap">La app guarda sola una copia en este dispositivo antes de eliminar una cuenta o varios movimientos, antes de «reemplazar todo» y una vez al día al sincronizar. Se conservan las últimas {KEEP_BACKUPS}. Si borras algo sin querer, restaura la copia de justo antes.</div>
    {list === null ? <div className="cap">Cargando…</div> : list.length === 0 ? <div className="cap">Todavía no hay copias automáticas.</div> : list.map(b => <div className="row" key={b.at} style={{ flexDirection: "column", gap: 2 }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center" }}><span><b>{when(b.at)}</b> · {b.reason}<span className="cap" style={{ display: "block" }}>{b.accounts} cuentas · {b.txs} movimientos</span></span>
        <button className="pri" onClick={async () => { if (!window.confirm(`Se reemplazará TODO lo de este dispositivo por la copia del ${when(b.at)}. Antes se guardará otra copia de lo actual. ¿Continuar?`)) return; try { await st.restoreBackup(b.at); await reload(); await load(); setMsg("Restaurada. Si usas Google Drive, se subirá en unos segundos."); } catch (e) { setMsg("⚠️ " + (e as Error).message); } }}>Restaurar</button></div></div>)}
    {msg && <p>{msg}</p>}</>;
}

/** Festivos para los ciclos de tarjeta «penúltimo día hábil»: los nacionales de España + los tuyos (autonómicos o locales). Se guardan al momento. */
function Festivos({ st, cfg, reload }: { st: Store; cfg: Settings; reload: () => Promise<void> }) {
  const [d, setD] = useState(""), extra = [...(cfg.festivos ?? [])].sort(), save = async (p: Partial<Settings>) => { await st.saveSettings({ ...cfg, ...p }); await reload(); };
  return <><label className="l">Festivos para las tarjetas (penúltimo día hábil)</label>
    <label className="cap" style={{ display: "flex", gap: 8, alignItems: "center" }}><input type="checkbox" style={{ width: "auto", minHeight: 0 }} checked={cfg.festivosNac !== false} onChange={e => save({ festivosNac: e.target.checked })} />Contar los festivos nacionales de España (1 ene, 6 ene, Viernes Santo, 1 may, 15 ago, 12 oct, 1 nov, 6 dic, 8 dic, 25 dic)</label>
    {extra.map(x => <div className="row" key={x}><span>{x}</span><button className="ib" style={{ width: 30, height: 30 }} title="Quitar" onClick={() => save({ festivos: extra.filter(y => y !== x) })}>✕</button></div>)}
    <div style={{ display: "flex", gap: 6, alignItems: "center" }}><input type="date" style={{ flex: 1 }} value={d} onChange={e => setD(e.target.value)} />
      <button className="pri" disabled={!d || extra.includes(d)} onClick={async () => { await save({ festivos: [...extra, d] }); setD(""); }}>Añadir festivo</button></div>
    <div className="cap">Añade aquí los de tu comunidad o ciudad (p. ej. el Jueves Santo o el día de tu patrón) si tu banco los cuenta como no hábiles.</div></>;
}

/** Categorías y reglas propias. Tus reglas mandan sobre las de la app. */
function CatSettings({ st, cfg, txs, reload }: { st: Store; cfg: Settings; txs: Tx[]; reload: () => Promise<void> }) {
  const [nc, setNc] = useState(""), [nk, setNk] = useState<"gasto" | "ingreso" | "excluida">("gasto"), [kw, setKw] = useState(""), [kc, setKc] = useState(""), [todos, setTodos] = useState(false), [msg, setMsg] = useState("");
  const cats = allCategories(cfg), mine = cfg.cats ?? [], rules = cfg.rules ?? [], cat = kc || cats[0]?.[0] || SIN_CAT;
  const save = async (p: Partial<Settings>) => { await st.saveSettings({ ...cfg, ...p }); await reload(); };
  const cambios = useMemo(() => recategorize(txs, cfg, cfg.owners, todos), [txs, cfg, todos]);
  const KIND = { gasto: "gasto", ingreso: "ingreso", excluida: "no cuenta (traspasos, inversión…)" };
  return <>
    <div className="lab"><b>Tus reglas</b></div>
    <div className="cap">Si el concepto de un movimiento contiene la palabra, va a esa categoría. Se ignoran mayúsculas y tildes. Tus reglas tienen prioridad sobre las de la app; si varias coinciden, gana la primera de la lista.</div>
    {rules.map((r, i) => <div className="row" key={i}><span>«{r.keyword}» → <b>{r.category}</b></span><button className="ib" style={{ width: 30, height: 30 }} title="Quitar" onClick={() => save({ rules: rules.filter((_, j) => j !== i) })}>✕</button></div>)}
    <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
      <input style={{ flex: "1 1 130px" }} placeholder="Palabra (p. ej. gimnasio)" value={kw} onChange={e => setKw(e.target.value)} />
      <select style={{ flex: "1 1 150px" }} value={cat} onChange={e => setKc(e.target.value)}>{cats.map(([c]) => <option key={c}>{c}</option>)}</select>
      <button className="pri" disabled={!cleanKw(kw)} onClick={async () => { await save({ rules: [...rules.filter(r => cleanKw(r.keyword) !== cleanKw(kw)), { keyword: kw.trim(), category: cat }] }); setKw(""); }}>Añadir</button></div>

    <div className="lab" style={{ marginTop: 16 }}><b>Tus categorías</b></div>
    <div className="cap">Además de las de la app ({allCategories({}).length}). «Gasto» e «ingreso» cuentan en el resumen; «no cuenta» sirve para cosas como traspasos o aportaciones.</div>
    {mine.map(([n, k], i) => <div className="row" key={n}><span>{n} <span className="cap">({KIND[k]})</span></span><button className="ib" style={{ width: 30, height: 30 }} title="Quitar" onClick={() => save({ cats: mine.filter((_, j) => j !== i) })}>✕</button></div>)}
    <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
      <input style={{ flex: "1 1 130px" }} placeholder="Nombre (p. ej. Mascotas)" value={nc} onChange={e => setNc(e.target.value)} />
      <select style={{ flex: "1 1 120px" }} value={nk} onChange={e => setNk(e.target.value as typeof nk)}><option value="gasto">Gasto</option><option value="ingreso">Ingreso</option><option value="excluida">No cuenta</option></select>
      <button className="pri" disabled={!nc.trim() || cats.some(([c]) => c.toLowerCase() === nc.trim().toLowerCase())} onClick={async () => { await save({ cats: [...mine, [nc.trim(), nk]] }); setNc(""); }}>Añadir</button></div>

    <div className="lab" style={{ marginTop: 16 }}><b>Aplicar a lo ya importado</b></div>
    <label className="cap" style={{ display: "flex", gap: 8, alignItems: "center" }}><input type="checkbox" style={{ width: "auto", minHeight: 0 }} checked={todos} onChange={e => setTodos(e.target.checked)} />También cambiar movimientos que ya tienen categoría si coincide una regla tuya (pisa lo que hubieras puesto a mano)</label>
    <div className="cap">{cambios.length ? `${cambios.length} movimientos cambiarían de categoría.` : "Ningún movimiento cambiaría."}</div>
    {cambios.length > 0 && <details><summary>Ver los cambios</summary>{cambios.slice(0, 40).map(c => <div className="row" key={c.key} style={{ flexDirection: "column", gap: 0 }}><span>{c.concept || "—"}</span><span className="cap">{c.from} → <b>{c.to}</b></span></div>)}{cambios.length > 40 && <div className="cap">…y {cambios.length - 40} más.</div>}</details>}
    <button className="pri red" disabled={!cambios.length} onClick={async () => { for (const c of cambios) await st.updateTx(c.key, { category: c.to }); await reload(); setMsg(`${cambios.length} movimientos recategorizados.`); }}>Aplicar a {cambios.length} movimientos</button>
    {msg && <p>{msg}</p>}</>;
}

function Ajustes({ st, cfg, fx, txs, reload, sync, auto }: Ctx) {
  const [open, setOpen] = useState("");
  const [b, setB] = useState(String(cfg.budget)), [bc, setBc] = useState(cfg.baseCurrency || "EUR"), [gb, setGb] = useState(!!cfg.gastoBruto); const [o, setO] = useState(cfg.owners.join(", "));
  const prefs0 = getPrefs(); const [pass, setPass] = useState(prefs0.pass), [autoOn, setAutoOn] = useState(prefs0.auto); const [cid0, setCid] = useState(cfg.driveClientId ?? ""); const cid = cid0.trim() || GOOGLE_CLIENT_ID; const [msg, setMsg] = useState(""), [msgG, setMsgG] = useState(""), [msgS, setMsgS] = useState(""); const [pin, setPin] = useState("");
  const run = async (f: () => Promise<string>) => { setMsg("Un momento…"); try { setMsg(await f()); } catch (e) { setMsg("⚠️ " + (e as Error).message); } };
  const needPass = () => { if (pass.length < 8) throw new Error("La contraseña de cifrado debe tener al menos 8 caracteres."); };
  const base = cfg.baseCurrency || "EUR", nFx = Object.keys(cfg.fx ?? {}).length, drive = cfg.mode === "drive";
  return <><h3 style={{ marginTop: 0 }}>⚙️ Ajustes</h3>
    <div className="cap" style={{ marginBottom: 10 }}>Toca una sección para abrirla. Las cuentas (nombre, moneda, tarjetas, bonificaciones) están en 🏦.</div>

    <Sec id="general" icon="💶" title="General" sub={`Moneda base ${base} · límite de gasto ${eur(cfg.budget, base)} · gasto ${cfg.gastoBruto ? "bruto" : "neto"}`} open={open} set={setOpen}>
      <label className="l">Moneda base</label><CurInput value={bc} onChange={setBc} />
      <div className="cap">Es la moneda en la que se ve el resumen por defecto y en la que escribes el límite de gasto.</div>
      <label className="l">Límite de gasto mensual ({bc || "EUR"})</label><input inputMode="decimal" value={b} onChange={e => setB(e.target.value)} />
      <label className="l">Tu nombre en las transferencias (separa varios con coma)</label><input value={o} onChange={e => setO(e.target.value)} />
      <div className="cap">Sirve para reconocer los Bizum y transferencias entre tú y tú.</div>
      <Festivos st={st} cfg={cfg} reload={reload} />
      <label className="l">Cómo contar el gasto</label>
      <select value={gb ? "bruto" : "neto"} onChange={e => setGb(e.target.value === "bruto")}><option value="neto">Neto: resta devoluciones y Bizums que te devuelven</option><option value="bruto">Bruto: solo lo que pagas, sin restar nada</option></select>
      <div className="cap">Ejemplo: pagas una cena de 80 € y tres amigos te hacen Bizum de 20 € cada uno. Neto: gastaste 20 €. Bruto: gastaste 80 €.</div>
      <button className="pri red" onClick={async () => { await st.saveSettings({ ...cfg, gastoBruto: gb, ...(isCode(bc) ? { baseCurrency: bc, viewCurrency: cfg.viewCurrency && cfg.baseCurrency === cfg.viewCurrency ? bc : cfg.viewCurrency } : {}), budget: parseFloat(b.replace(",", ".")) || cfg.budget, owners: o.split(",").map(x => x.trim()).filter(Boolean) }); await reload(); setMsgG("Guardado ✔"); }}>Guardar</button>
      {msgG && <span style={{ marginLeft: 10 }}>{msgG}</span>}</Sec>

    <Sec id="cats" icon="🏷️" title="Categorías y reglas" sub={`${(cfg.rules ?? []).length} reglas · ${(cfg.cats ?? []).length} categorías propias`} open={open} set={setOpen}>
      <CatSettings st={st} cfg={cfg} txs={txs} reload={reload} /></Sec>

    <Sec id="cambio" icon="💱" title="Tipos de cambio" sub={nFx ? `${nFx} fijado${nFx > 1 ? "s" : ""} a mano · el resto, automáticos` : "Automáticos (Banco Central Europeo)"} open={open} set={setOpen}>
      <FxSettings st={st} cfg={cfg} fx={fx} reload={reload} /></Sec>

    <Sec id="copia" icon="☁️" title="Copia de seguridad y sincronización" sub={drive ? "Sincronizado con Google Drive" : "Solo en este dispositivo"} open={open} set={setOpen}>
      <div className="lab"><b>1 · Contraseña de cifrado</b></div>
      <div className="cap">Cifra tus copias. La necesitas en cada dispositivo; si la olvidas, nadie puede recuperar la copia. No se guarda: escríbela aquí cada vez que vayas a copiar, sincronizar o restaurar.</div>
      <input type="password" autoComplete="new-password" value={pass} onChange={e => { setPass(e.target.value); if (autoOn && e.target.value.length >= 8) setPrefs({ auto: true, pass: e.target.value }); }} />

      <div className="lab" style={{ marginTop: 16 }}><b>2 · Dónde se guardan tus datos</b></div>
      <select value={cfg.mode} onChange={async e => { await st.saveSettings({ ...cfg, mode: e.target.value as Settings["mode"] }); await reload(); }}>
        <option value="local">Solo en este dispositivo</option><option value="drive">Sincronizar con Google Drive</option></select>
      {!drive && <div className="warn" style={{ marginTop: 8 }}>Si pierdes el dispositivo o desinstalas la app, perderás tus datos. Haz copias en archivo (punto 3) o activa Google Drive.</div>}
      {drive && <>
        {GOOGLE_CLIENT_ID ? <div className="info" style={{ marginTop: 8 }}>Esta app ya trae el acceso a Google configurado: solo tendrás que elegir tu cuenta de Google.</div> : <>
          <div className="info" style={{ marginTop: 8 }}>Para usar Google Drive necesitas crear una vez un «ID de cliente» gratis (guía paso a paso en el archivo GUIA-GOOGLE.md). Cuando Google te pida el <b>origen autorizado</b>, escribe exactamente esto:<br /><code style={{ userSelect: "all", wordBreak: "break-all" }}>{location.origin}</code></div>
          <label className="l">ID de cliente de Google (termina en .apps.googleusercontent.com)</label>
          <input value={cid0} onChange={e => setCid(e.target.value)} onBlur={async () => { if ((cfg.driveClientId ?? "") !== cid0.trim()) { await st.saveSettings({ ...cfg, driveClientId: cid0.trim() }); await reload(); } }} placeholder="xxxx.apps.googleusercontent.com" /></>}
        <button className="pri red" onClick={() => run(async () => { needPass(); if (!cid) throw new Error("Falta el ID de cliente de Google.");
          const r = await syncNow(st, driveProvider(await googleToken(cid)), pass); await reload(); return r.adoptada ? "Sincronizado: en otro dispositivo se restauró o reemplazó todo, y aquí se ha adoptado esa versión." : r.fusionado ? "Sincronizado con Google Drive (datos de otros dispositivos incluidos)." : "Primera copia subida a Google Drive."; })}>Sincronizar ahora</button>
        <label className="cap" style={{ display: "flex", gap: 8, alignItems: "flex-start", marginTop: 10 }}><input type="checkbox" style={{ width: "auto", minHeight: 0, marginTop: 3 }} checked={autoOn} onChange={e => { const on = e.target.checked; if (on && pass.length < 8) { setMsg("⚠️ Escribe primero la contraseña de cifrado (punto 1): la app la recordará en este dispositivo."); return; } setAutoOn(on); setPrefs({ auto: on, pass }); if (on) { setMsg("Sincronización automática activada. Pulsa «Sincronizar ahora» una vez para dar permiso a Google."); auto?.trigger(500); } else setMsg("Sincronización automática desactivada en este dispositivo."); }} />
          <span><b>Sincronizar automáticamente</b> al abrir la app, al volver a ella y unos segundos después de cada cambio. La contraseña se recuerda en este dispositivo (los datos ya están guardados aquí sin cifrar, así que no añade riesgo salvo que alguien use tu móvil desbloqueado; el PIN de abajo lo protege).</span></label>
        {autoOn && sync && <div className="cap">Estado: {sync.kind === "ok" ? "sincronizado " + ago(sync.at) : sync.kind === "busy" ? "sincronizando…" : sync.kind === "auth" ? "Google pide permiso otra vez: pulsa «Sincronizar ahora» o el botón ☁️ de arriba" : sync.kind === "error" ? "⚠️ " + sync.msg : "pendiente"}</div>}
        <div className="cap">Tus datos se cifran aquí antes de subirlos; Google solo guarda un archivo ilegible en una carpeta privada de la app.</div></>}

      <div className="lab" style={{ marginTop: 16 }}><b>3 · Copia en archivo</b> (iCloud Drive, Archivos…)</div>
      <div className="cap">Genera un archivo cifrado y guárdalo donde quieras. Sirve también para pasar tus datos a otro dispositivo.</div>
      <button className="pri" onClick={() => run(async () => { needPass(); await saveFile(`finanzas-${today()}.finanzas`, await exportEncrypted(st, pass)); return "Copia creada."; })}>Guardar copia cifrada</button>
      <label className="l">Añadir los datos de una copia a los que ya tienes</label>
      <input type="file" onChange={e => { const f = e.target.files?.[0]; if (f) run(async () => { needPass(); await importEncrypted(st, await f.text(), pass); await reload(); return "Copia restaurada y fusionada con tus datos."; }); }} />
      <div className="cap">Solo añade o actualiza; no deshace borrados.</div>

      <div className="warn" style={{ marginTop: 16 }}><b>🆘 ¿Has borrado algo sin querer?</b> Estas opciones <b>sustituyen todo</b> lo de este dispositivo (así sí se deshacen los borrados). {drive ? "Como usas Google Drive, también sustituyen la copia de Drive, y los demás dispositivos adoptarán esta versión la próxima vez que sincronicen. Antes se guarda una copia automática de lo que hay ahora." : "Antes se guarda una copia automática de lo que hay ahora."}
        <label className="l">Reemplazar con un archivo de copia</label>
        <input type="file" onChange={e => { const f = e.target.files?.[0]; if (f) run(async () => { needPass(); if (!window.confirm(drive ? "Se reemplazará TODO lo de este dispositivo Y la copia de Google Drive por el contenido del archivo. ¿Continuar?" : "Se reemplazará TODO lo de este dispositivo por el contenido del archivo. ¿Continuar?")) return "Cancelado.";
          const txt = await f.text(); if (drive && cid) await restoreReplacePush(st, txt, driveProvider(await googleToken(cid)), pass); else await restoreReplace(st, txt, pass); await reload(); return drive && cid ? "Restaurado aquí y en Google Drive: ahora tienes exactamente lo que había en la copia." : "Restaurado: ahora tienes exactamente lo que había en la copia."; }); }} />
        {drive && <><label className="l">O traer la copia que hay en Google Drive (por ejemplo, en el móvil)</label>
          <button className="pri" onClick={() => run(async () => { needPass(); if (!cid) throw new Error("Falta el ID de cliente de Google."); if (!window.confirm("Se reemplazará TODO lo de este dispositivo por la copia de Google Drive. ¿Continuar?")) return "Cancelado."; await restoreReplaceFrom(st, driveProvider(await googleToken(cid)), pass); await reload(); return "Restaurado desde Google Drive."; })}>Reemplazar todo con la copia de Google Drive</button>
          <label className="l">O subir lo de este dispositivo a Drive, sustituyendo su copia</label>
          <button className="pri" onClick={() => run(async () => { needPass(); if (!cid) throw new Error("Falta el ID de cliente de Google."); if (!window.confirm("La copia de Google Drive se sustituirá por lo que hay en este dispositivo. ¿Continuar?")) return "Cancelado."; await st.replaceAll(await st.snapshot()); await pushLocal(st, driveProvider(await googleToken(cid)), pass); await reload(); return "Hecho: Drive tiene ahora lo de este dispositivo y los demás lo adoptarán al sincronizar."; })}>Subir esto a Google Drive y sustituir</button></>}</div>
      {msg && <p>{msg}</p>}</Sec>

    <Sec id="bak" icon="🕘" title="Copias automáticas" sub="Antes de borrar o reemplazar" open={open} set={setOpen}>
      <BackupList st={st} reload={reload} /></Sec>

    <Sec id="seg" icon="🔒" title="Bloqueo de la app" sub={getPin() ? "PIN activo" : "Sin PIN"} open={open} set={setOpen}>
      <div className="cap">{getPin() ? "La app pide PIN al abrirse." : "Sin PIN: cualquiera con tu móvil desbloqueado puede abrirla."}</div>
      <input inputMode="numeric" type="password" placeholder="PIN de 4 a 8 cifras" value={pin} onChange={e => setPin(e.target.value.replace(/\D/g, ""))} />
      <button className="pri" disabled={pin.length < 4} onClick={async () => { try { localStorage.setItem(PIN_KEY, JSON.stringify(await hashPin(pin))); setPin(""); setMsgS("PIN guardado."); } catch { setMsgS("⚠️ No se pudo guardar el PIN."); } }}>Guardar PIN</button>
      {getPin() && <button className="pri red" onClick={() => { try { localStorage.removeItem(PIN_KEY); } catch {} setMsgS("PIN eliminado."); }}>Quitar PIN</button>}
      {msgS && <p>{msgS}</p>}</Sec></>;
}

function Lock({ onOk }: { onOk: () => void }) {
  const [pin, setPin] = useState(""), [bad, setBad] = useState(false);
  return <div className="app" style={{ paddingTop: 80, textAlign: "center" }}><h1>Finanzas</h1><p className="cap">Introduce tu PIN</p>
    <input inputMode="numeric" type="password" autoFocus value={pin} style={{ textAlign: "center", fontSize: 24 }} onChange={e => { setPin(e.target.value.replace(/\D/g, "")); setBad(false); }} />
    {bad && <p className="bad">PIN incorrecto</p>}
    <button className="pri" onClick={async () => { const p = getPin()!; (await hashPin(pin, p.salt)).hash === p.hash ? onOk() : setBad(true); }}>Entrar</button></div>;
}
