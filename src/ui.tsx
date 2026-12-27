// Piezas de interfaz compartidas por las pantallas.
import { esNativo, guardarNativo } from "./nativo";
import { useEffect, useState } from "react";
import type { Store, Settings, Valuation } from "./store";
import type { Fx } from "./fx";
import { CURRENCIES } from "./fx";
import type { SyncState } from "./autosync";
import type { makeAutoSync } from "./autosync";
import type { Account, Tx } from "./store";

export const VERSION = "0.19.0";

export const today = () => new Date().toISOString().slice(0, 10);

export function ago(t: number) { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? "ahora mismo" : m < 60 ? `hace ${m} min` : `hace ${Math.round(m / 60)} h`; }

export function CurInput({ value, onChange, w = 80 }: { value: string; onChange: (c: string) => void; w?: number }) {
  return <><input list="monedas" style={{ width: w, textTransform: "uppercase" }} maxLength={3} value={value} onChange={e => onChange(e.target.value.toUpperCase())} />
    <datalist id="monedas">{CURRENCIES.map(c => <option key={c} value={c} />)}</datalist></>;
}

export const num = (v: string) => { const n = parseFloat(v.replace(",", ".")); return Number.isFinite(n) ? n : 0; };

export function Sec({ id, icon, title, sub, open, set, children }: { id: string; icon: string; title: string; sub: string; open: string; set: (v: string) => void; children: React.ReactNode }) {
  const on = open === id;
  return <div className="box sec"><button className="sh" aria-expanded={on} onClick={() => set(on ? "" : id)}><span><b>{icon} {title}</b><span className="cap" style={{ display: "block" }}>{sub}</span></span><span>{on ? "⌄" : "›"}</span></button>
    {on && <div className="sb">{children}</div>}</div>;
}

export const PIN_KEY = "finanzas.pin";

export const getPin = () => { try { return JSON.parse(localStorage.getItem(PIN_KEY) ?? "null") as { salt: string; hash: string } | null; } catch { return null; } };

export type Ctx = { st: Store; accs: Account[]; txs: Tx[]; cfg: Settings; fx: Fx; sync?: SyncState; auto?: ReturnType<typeof makeAutoSync> | null; reload: () => Promise<void>; close: () => void; ir?: (vista: string, sub?: string) => void; tab?: string; abrir?: (modal: "importar" | "cuentas" | "ajustes") => void; demo?: boolean; premium?: boolean; probar?: (vista?: string) => void };

export const pct = (n: number | null) => (n === null ? "" : n.toFixed(2).replace(".", ",") + " %");

export function useVals(st: Store, accs: Account[], tick = 0) {
  const [v, setV] = useState<Record<number, Valuation[]>>({});
  useEffect(() => { (async () => { const o: Record<number, Valuation[]> = {}; for (const a of accs.filter(x => x.kind === "inversion")) o[a.id] = await st.valuations(a.id); setV(o); })(); }, [accs, tick]);
  return v;
}

export function Metric({ label, value, cap, help }: { label: string; value: string; cap?: string; help?: string }) {
  const [abierta, setAbierta] = useState(false);
  return <div className="box"><div className="lab" title={help} role={help ? "button" : undefined} tabIndex={help ? 0 : undefined} style={help ? { cursor: "pointer" } : undefined}
    onClick={() => help && setAbierta(!abierta)} onKeyDown={e => { if (help && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); setAbierta(!abierta); } }}>{label}{help ? " ⓘ" : ""}</div>
    <div className="val">{value}</div>{abierta && help && <div className="cap ayuda">{help}</div>}{cap && <div className="cap" style={{ marginTop: 6 }}>{cap}</div>}</div>;
}

/** Descarga un archivo generado en el navegador. */
export function descargar(datos: Uint8Array | string, nombre: string, tipo: string) {
  if (esNativo()) { guardarNativo(nombre, datos).catch(e => alert("No se pudo guardar el archivo: " + (e as Error).message)); return; }
  const url = URL.createObjectURL(new Blob([datos as BlobPart], { type: tipo })), a = document.createElement("a");
  a.href = url; a.download = nombre; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000);
}
