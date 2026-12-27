import { useEffect, useMemo, useRef, useState } from "react";
import { openStore, DEFAULT_SETTINGS, type Store, type Account, type Tx, type Settings } from "./store";
import { curOf } from "./model";
import { Fx, fetchRates, type Rates } from "./fx";
import { makeAutoSync, getPrefs, type SyncState } from "./autosync";
import { GOOGLE_CLIENT_ID } from "./config";
import { today, ago, getPin, VERSION } from "./ui";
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
import { Bienvenida } from "./Bienvenida";
import { Icono } from "./iconos";
import { useAnalisis } from "./useAnalisis";
import { DEMO_DB, snapshotCompleto } from "./demo";
import { Candado } from "./Candado";
import { tienePremium } from "./premium";
import { PREMIUM_ACTIVO } from "./config";
import { leerCompartidos } from "./compartir";
import { esNativo } from "./nativo";
import { useAtras } from "./atras";
import { protegerAlmacen } from "./almacen";
import { TxEditor } from "./Movimientos";
import { allCategories } from "./cats";

type Vista = "resumen" | "analisis" | "inversion" | "movimientos" | "casa";

const GRATIS_KEY = "finanzas.verGratis";
const verGratis = () => { try { return localStorage.getItem(GRATIS_KEY) === "1"; } catch { return false; } };

type Modal = null | "importar" | "cuentas" | "ajustes" | "nuevo";

export default function App() {
  const [real, setReal] = useState<Store>(), [demoSt, setDemoSt] = useState<Store>(); const st = demoSt ?? real; const demo = !!demoSt; const [accs, setAccs] = useState<Account[]>([]); const [txs, setTxs] = useState<Tx[]>([]);
  const [rates, setRates] = useState<Rates>({ series: {} }); const [cfg, setCfg] = useState<Settings>(DEFAULT_SETTINGS); const [vista, setVista] = useState<Vista>("resumen"); const [sub, setSub] = useState<string | undefined>(); const [modal, setModal] = useState<Modal>(null);
  const load = async (s = st!) => { setAccs(await s.accounts()); setTxs(await s.txs()); setCfg(await s.settings()); setRates(await s.rates()); };
  // Sincronización automática con Google Drive (si la has activado en Ajustes): al abrir, al volver a la app y poco después de cada cambio.
  const [sync, setSync] = useState<SyncState>({ kind: "off" }); const cfgRef = useRef(cfg); cfgRef.current = cfg;
  const cid = () => cfgRef.current.driveClientId?.trim() || GOOGLE_CLIENT_ID;
  const auto = useMemo(() => (st ? makeAutoSync({ store: st, onState: setSync, onDone: () => load(st),
    enabled: () => { const p = getPrefs(); return cfgRef.current.mode === "drive" && !esNativo() && !!cid() && p.auto && !!p.pass; }, pass: () => getPrefs().pass,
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
  useEffect(() => { openStore().then(async s => { setReal(s); await load(s); }); }, []);
  // Archivos compartidos desde otra app (Compartir → Finanzas): se abren directamente en Importar.
  const [compartidos, setCompartidos] = useState<File[]>([]);
  useEffect(() => { if (!real) return; leerCompartidos().then(fs => { if (!fs.length) return; setCompartidos(fs); setModal("importar"); try { history.replaceState(null, "", location.pathname); } catch { /* da igual */ } }); }, [real]);
  // Botón «Atrás» del móvil: cierra la ventana abierta o vuelve al Resumen (en vez de salirse de la app).
  const modalRef = useRef(modal); modalRef.current = modal;
  const cerrarModal = () => { if (modalRef.current === "importar") setCompartidos([]); setModal(null); };
  useAtras(!!modal, cerrarModal);
  useAtras(vista !== "resumen", () => setVista("resumen"));
  // En cuanto hay datos, se le pide al navegador que no los borre por su cuenta.
  const hayDatos = txs.length > 0;
  useEffect(() => { if (real && hayDatos) protegerAlmacen(); }, [real, hayDatos]);
  // Probar la versión gratuita en este dispositivo: 5 toques seguidos en el título.
  const [prueba, setPrueba] = useState(verGratis()), toques = useRef<number[]>([]);
  const ponerPrueba = (v: boolean) => { try { v ? localStorage.setItem(GRATIS_KEY, "1") : localStorage.removeItem(GRATIS_KEY); } catch { /* da igual */ } setPrueba(v); };
  const tocarTitulo = () => { const t = Date.now(); toques.current = [...toques.current.filter(x => t - x < 3000), t]; if (toques.current.length >= 5) { toques.current = []; ponerPrueba(!prueba); } };
  const [unlocked, setUnlocked] = useState(!getPin());
  if (!unlocked) return <Lock onOk={() => setUnlocked(true)} />;
  if (!st) return <div className="app">Cargando…</div>;
  // Modo ejemplo: otra base de datos con datos inventados; los tuyos no se tocan.
  const entrarDemo = async (v = "resumen") => { const d = await openStore(DEMO_DB); await d.replaceAll(await snapshotCompleto(today())); setDemoSt(d); await load(d); setVista(v as Vista); setModal(null); };
  const premium = tienePremium({ activo: PREMIUM_ACTIVO, prueba, demo });
  const salirDemo = async () => { setDemoSt(undefined); setModal(null); await load(real!); setVista("resumen"); };
  // Las compras con débito ya están en el extracto de su cuenta: solo se ven en Movimientos, no se suman otra vez.
  const deb = new Set(accs.filter(a => a.debito).map(a => a.id)), txsSuma = txsSinDebito(txs, deb);
  const ctx = { st, accs, txs: txsSuma, cfg, fx, reload, close: cerrarModal, sync, auto, ir: (v: string, s?: string) => { setSub(s); setVista(v as Vista); }, tab: sub, abrir: (m: Modal) => setModal(m), demo, premium, probar: entrarDemo };
  const primeraVez = !demo && txs.length === 0;
  // Pestañas: lo básico siempre; Análisis cuando ya hay datos; Ahorro y Casa cuando las necesitas (o si las activas en Ajustes).
  const usaAhorro = accs.some(a => a.kind === "inversion" || a.tiers?.length || a.bonuses?.length) || (cfg.metas?.length ?? 0) > 0, usaCasa = (cfg.prestamos?.length ?? 0) > 0 || (cfg.casa?.gastos.length ?? 0) > 0;
  const conDatos = txs.length >= 15, avanzado = (v: Vista) => cfg.avanzado ?? (v === "inversion" ? usaAhorro : v === "casa" ? usaCasa : usaAhorro || usaCasa);
  const TODAS: [Vista, string, string][] = [["resumen", "resumen", "Resumen"], ["movimientos", "movimientos", "Movimientos"], ["analisis", "analisis", "Análisis"], ["inversion", "ahorro", "Ahorro"], ["casa", "casa", "Casa"]];
  const visible = (v: Vista) => v === vista || v === "resumen" || v === "movimientos" || (v === "analisis" ? conDatos || avanzado(v) : avanzado(v) || (!premium && conDatos && cfg.avanzado !== false));
  const T = TODAS.filter(([v]) => visible(v));
  const hayOcultas = T.length < TODAS.length;
  return <div className="app">
    {prueba && !demo && <div className="warn" style={{ display: "flex", gap: 8, justifyContent: "space-between", alignItems: "center", flexWrap: "wrap" }}><span><b>Estás viendo la versión gratuita.</b> Es solo una prueba en este dispositivo.</span><button className="pri" onClick={() => ponerPrueba(false)}>Volver a la completa</button></div>}
    {demo && <div className="warn" style={{ display: "flex", gap: 8, justifyContent: "space-between", alignItems: "center", flexWrap: "wrap" }}><span><b>Estás viendo datos de ejemplo.</b> Son inventados y no se mezclan con los tuyos.</span><button className="pri red" onClick={salirDemo}>Salir y usar mis datos</button></div>}
    <div className={"top" + (vista === "resumen" && !primeraVez ? " sigue" : "")}><div className="fila"><h1 onClick={tocarTitulo}>{primeraVez || vista === "resumen" ? "Finanzas" : TODAS.find(t => t[0] === vista)![2]}</h1>{!demo && <div className="icons"><SyncChip sync={sync} cid={cid()} auto={auto} onOpen={() => setModal("ajustes")} />
      {accs.length > 0 && <button className="ib mas" title="Añadir un gasto o ingreso" aria-label="Añadir un gasto o ingreso" onClick={() => setModal("nuevo")}><Icono n="mas" /></button>}
      <button className="ib" title="Importar" aria-label="Importar" onClick={() => setModal("importar")}><Icono n="importar" /></button>
      <button className="ib" title="Cuentas" aria-label="Cuentas" onClick={() => setModal("cuentas")}><Icono n="banco" /></button>
      <button className="ib" title="Ajustes" aria-label="Ajustes" onClick={() => setModal("ajustes")}><Icono n="ajustes" /></button></div>}</div>
      {!primeraVez && <div className="tabs main" role="tablist">{T.map(([v, ic, t]) => <button key={v} role="tab" aria-selected={vista === v} className={vista === v ? "on" : ""} onClick={() => { setSub(undefined); setVista(v); }}><span className="ic"><Icono n={ic} t={24} />{v === "analisis" && <PuntoAvisos accs={accs} txs={txsSuma} cfg={cfg} />}</span><span>{t}{!premium && (v === "analisis" || v === "inversion" || v === "casa") ? <span className="cand"><Icono n="candado" t={12} /></span> : null}</span></button>)}</div>}</div>
    {primeraVez ? <Bienvenida {...ctx} onDemo={() => entrarDemo()} /> : <>
      {vista === "resumen" && <Resumen {...ctx} />}
      {vista === "resumen" && hayOcultas && conDatos && cfg.avanzado === undefined && !demo && <div className="info" style={{ display: "flex", gap: 8, justifyContent: "space-between", alignItems: "center", flexWrap: "wrap" }}><span style={{ flex: "1 1 240px" }}><b>Hay más funciones:</b> Ahorro (metas, bonificaciones de tus bancos e inversiones) y Casa (gastos compartidos y préstamos).</span><button className="pri" onClick={async () => { await st.saveSettings({ ...cfg, avanzado: true }); await reload(); }}>Mostrar</button></div>}
      {vista === "analisis" && (premium ? <Analisis {...ctx} /> : <Candado f="analisis" probar={() => entrarDemo("analisis")}>{c => <Analisis {...c} />}</Candado>)}
      {vista === "inversion" && (premium ? <Inversion {...ctx} /> : <Candado f="inversion" probar={() => entrarDemo("inversion")}>{c => <Inversion {...c} />}</Candado>)}
      {vista === "movimientos" && <Movs {...ctx} txs={txs} />}
      {vista === "casa" && (premium ? <Casa {...ctx} /> : <Candado f="casa" probar={() => entrarDemo("casa")}>{c => <Casa {...c} />}</Candado>)}</>}
    {modal === "nuevo" && <TxEditor cfg={cfg} all={allCategories(cfg)} t={null} accs={accs} st={st} reload={reload} close={cerrarModal} />}
    {modal && modal !== "nuevo" && <div className="sheet" onClick={ctx.close}><div onClick={e => e.stopPropagation()}>
      {modal === "importar" && <Importar {...ctx} txs={txs} archivos={compartidos} onUsados={() => setCompartidos([])} />}{modal === "cuentas" && <Cuentas {...ctx} txs={txs} />}{modal === "ajustes" && <Ajustes {...ctx} txs={txs} />}</div></div>}
  </div>;
}

/** Quita los movimientos de las tarjetas de débito (si no hay, devuelve la misma lista para no recalcular nada). */
let ultimo: { txs: Tx[]; ids: string; out: Tx[] } | null = null;
function txsSinDebito(txs: Tx[], deb: Set<number>): Tx[] {
  if (!deb.size) return txs;
  const ids = [...deb].join(); if (ultimo?.txs === txs && ultimo.ids === ids) return ultimo.out;
  ultimo = { txs, ids, out: txs.filter(t => !deb.has(t.accountId)) }; return ultimo.out;
}

/** Punto en Análisis cuando hay avisos de gasto raro sin mirar. */
function PuntoAvisos(c: Pick<Parameters<typeof useAnalisis>[0], "accs" | "txs" | "cfg">) { const n = useAnalisis(c).avisos.length; return n ? <i className="punto-aviso" role="img" aria-label={`${n} avisos de gasto raro`} /> : null; }

/** Estado de la sincronización automática; si Google pide permiso de nuevo, un toque lo da. */
function SyncChip({ sync, cid, auto, onOpen }: { sync: SyncState; cid: string; auto: ReturnType<typeof makeAutoSync> | null; onOpen: () => void }) {
  if (sync.kind === "off") return null;
  const reconnect = async () => { try { await googleToken(cid, false); auto?.run(); } catch { onOpen(); } };
  const [t, tip, f] = sync.kind === "busy" ? ["", "Sincronizando con Google Drive…", onOpen] : sync.kind === "ok" ? ["☁️✓", "Sincronizado " + ago(sync.at), onOpen]
    : sync.kind === "auth" ? ["Reconectar", "Google necesita que vuelvas a dar permiso: toca aquí", reconnect] : ["⚠️ ", "No se pudo sincronizar: " + sync.msg, onOpen];
  return <button className="ib" style={{ width: "auto", padding: "0 12px", fontSize: 13 }} title={tip} aria-label={tip} onClick={f}>{t}</button>;
}

function Lock({ onOk }: { onOk: () => void }) {
  const [pin, setPin] = useState(""), [bad, setBad] = useState(false);
  return <div className="app" style={{ paddingTop: 80, textAlign: "center" }}><h1>Finanzas</h1><p className="cap">Introduce tu PIN</p>
    <input inputMode="numeric" type="password" autoFocus value={pin} style={{ textAlign: "center", fontSize: 24 }} onChange={e => { setPin(e.target.value.replace(/\D/g, "")); setBad(false); }} />
    {bad && <p className="bad">PIN incorrecto</p>}
    <button className="pri" onClick={async () => { const p = getPin()!; (await hashPin(pin, p.salt)).hash === p.hash ? onOk() : setBad(true); }}>Entrar</button></div>;
}
