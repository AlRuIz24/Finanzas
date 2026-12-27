// Candado Premium: qué ganas, el botón de compra y, debajo, la pantalla real con datos inventados.
import { useEffect, useState, type ReactNode } from "react";
import { FUNCIONES, type Funcion } from "./premium";
import { PREMIUM_PRECIO } from "./config";
import { Fx } from "./fx";
import { Icono } from "./iconos";
import { openStore, type Store } from "./store";
import { snapshotCompleto } from "./demo";
import { today, type Ctx } from "./ui";

let cache: Promise<Ctx> | null = null;
/** Datos de ejemplo en una base de datos aparte: la vista previa nunca toca ni enseña los datos reales. */
const datosVista = () => (cache ??= (async () => {
  const st: Store = await openStore("finanzas-vista"); await st.replaceAll(await snapshotCompleto(today()));
  return { st, accs: await st.accounts(), txs: await st.txs(), cfg: await st.settings(), fx: new Fx(), reload: async () => {}, close: () => {}, demo: true, premium: true } as Ctx;
})().catch(e => { cache = null; throw e; }));

function VistaPrevia({ children }: { children: (c: Ctx) => ReactNode }) {
  const [c, setC] = useState<Ctx | null>(null);
  useEffect(() => { let off = false; datosVista().then(x => { if (!off) setC(x); }).catch(() => {}); return () => { off = true; }; }, []);
  return c && <><div className="cap" style={{ margin: "0 0 6px" }}>Así se ve, con datos inventados:</div><div className="previa" inert aria-hidden="true">{children(c)}</div></>;
}

export function BotonComprar() {
  const [msg, setMsg] = useState(false);
  return <><button className="pri red" onClick={() => setMsg(true)}>Desbloquear Premium · {PREMIUM_PRECIO}</button>{msg && <div className="cap">La compra todavía no está disponible: se activará cuando la app esté en Google Play.</div>}</>;
}

export function Candado({ f, probar, children }: { f: Funcion; probar?: () => void; children: (c: Ctx) => ReactNode }) {
  const x = FUNCIONES[f];
  return <><div className="box candado"><b style={{ fontSize: "1.15rem" }}><span style={{ display: "inline-flex", gap: 8, alignItems: "center" }}><Icono n="candado" /> {x.titulo}</span></b> <span className="chip n">Premium</span>
    <ul>{x.puntos.map(p => <li key={p}>{p}</li>)}</ul>
    <div className="cap">Un solo pago, para siempre. Sin suscripción.</div>
    <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}><BotonComprar />{probar && <button className="pri" onClick={probar}>Probarlo con datos de ejemplo</button>}</div></div>
    <VistaPrevia>{children}</VistaPrevia></>;
}

/** Aviso corto para los topes (cuentas, monedas, presupuestos). */
export function Tope({ f, children }: { f: Funcion; children: ReactNode }) {
  return <div className="info" style={{ margin: "8px 0" }}>🔒 {children}<div style={{ marginTop: 6 }}><b>{FUNCIONES[f].titulo}</b> <span className="chip n">Premium</span></div><BotonComprar /></div>;
}
