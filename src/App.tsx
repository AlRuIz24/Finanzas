import { useEffect, useMemo, useRef, useState } from "react";
import { openStore, DEFAULT_SETTINGS, type Store, type Account, type Tx, type Settings } from "./store";
import { curOf } from "./model";
import { Fx, fetchRates, type Rates } from "./fx";
import { makeAutoSync, getPrefs, type SyncState } from "./autosync";
import { GOOGLE_CLIENT_ID } from "./config";
import { today, ago, getPin } from "./ui";
import { Ajustes } from "./Ajustes";
import { hashPin } from "./crypto";
import { driveProvider, googleToken } from "./drive";
import { Resumen } from "./Resumen";
import { Analisis } from "./Analisis";
import { Casa } from "./Casa";
import { Movs } from "./Movimientos";
import { Importar } from "./Importar";
import { Cuentas } from "./Cuentas";
import { Inversion } from "./Inversion";

type Vista = "resumen" | "analisis" | "inversion" | "movimientos" | "casa";

type Modal = null | "importar" | "cuentas" | "ajustes";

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
  const ctx = { st, accs, txs, cfg, fx, reload, close: () => setModal(null), sync, auto, ir: (v: string) => setVista(v as Vista) };
  const T: [Vista, string][] = [["resumen", "Resumen"], ["analisis", "Análisis"], ["inversion", "Inversión"], ["movimientos", "Movimientos"], ["casa", "Casa"]];
  return <div className="app">
    <div className="top"><h1>💶 Finanzas</h1><div className="icons"><SyncChip sync={sync} cid={cid()} auto={auto} onOpen={() => setModal("ajustes")} />
      <button className="ib" title="Importar" onClick={() => setModal("importar")}>📥</button>
      <button className="ib" title="Más cuentas" onClick={() => setModal("cuentas")}>🏦</button>
      <button className="ib" title="Ajustes" onClick={() => setModal("ajustes")}>⚙️</button></div></div>
    <div className="tabs">{T.map(([v, t]) => <button key={v} className={vista === v ? "on" : ""} onClick={() => setVista(v)}>{t}</button>)}</div>
    {cfg.mode === "local" && <div className="info">🔒 Tus datos están solo en este dispositivo. Si lo pierdes o borras la app, se pierden: haz una copia cifrada o activa Google Drive en ⚙️ Ajustes.</div>}
    {vista === "resumen" && <Resumen {...ctx} />}
    {vista === "analisis" && <Analisis {...ctx} />}
    {vista === "inversion" && <Inversion {...ctx} />}
    {vista === "movimientos" && <Movs {...ctx} />}
    {vista === "casa" && <Casa {...ctx} />}
    {modal && <div className="sheet" onClick={() => setModal(null)}><div onClick={e => e.stopPropagation()}>
      {modal === "importar" && <Importar {...ctx} />}{modal === "cuentas" && <Cuentas {...ctx} />}{modal === "ajustes" && <Ajustes {...ctx} />}</div></div>}
  </div>;
}

/** Estado de la sincronización automática; si Google pide permiso de nuevo, un toque lo da. */
function SyncChip({ sync, cid, auto, onOpen }: { sync: SyncState; cid: string; auto: ReturnType<typeof makeAutoSync> | null; onOpen: () => void }) {
  if (sync.kind === "off") return null;
  const reconnect = async () => { try { await googleToken(cid, false); auto?.run(); } catch { onOpen(); } };
  const [t, tip, f] = sync.kind === "busy" ? ["⏳", "Sincronizando con Google Drive…", onOpen] : sync.kind === "ok" ? ["☁️✓", "Sincronizado " + ago(sync.at), onOpen]
    : sync.kind === "auth" ? ["☁️ Reconectar", "Google necesita que vuelvas a dar permiso: toca aquí", reconnect] : ["⚠️", "No se pudo sincronizar: " + sync.msg, onOpen];
  return <button className="ib" style={{ width: "auto", padding: "0 10px", fontSize: 13 }} title={tip} aria-label={tip} onClick={f}>{t}</button>;
}

function Lock({ onOk }: { onOk: () => void }) {
  const [pin, setPin] = useState(""), [bad, setBad] = useState(false);
  return <div className="app" style={{ paddingTop: 80, textAlign: "center" }}><h1>Finanzas</h1><p className="cap">Introduce tu PIN</p>
    <input inputMode="numeric" type="password" autoFocus value={pin} style={{ textAlign: "center", fontSize: 24 }} onChange={e => { setPin(e.target.value.replace(/\D/g, "")); setBad(false); }} />
    {bad && <p className="bad">PIN incorrecto</p>}
    <button className="pri" onClick={async () => { const p = getPin()!; (await hashPin(pin, p.salt)).hash === p.hash ? onOk() : setBad(true); }}>Entrar</button></div>;
}
