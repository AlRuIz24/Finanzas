// Piezas de interfaz compartidas por las pantallas.
import type { Store, Settings } from "./store";
import type { Fx } from "./fx";
import { CURRENCIES } from "./fx";
import type { SyncState } from "./autosync";
import type { makeAutoSync } from "./autosync";
import type { Account, Tx } from "./store";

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

export type Ctx = { st: Store; accs: Account[]; txs: Tx[]; cfg: Settings; fx: Fx; sync?: SyncState; auto?: ReturnType<typeof makeAutoSync> | null; reload: () => Promise<void>; close: () => void };
