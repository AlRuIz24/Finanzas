// Sincronización automática con la nube: se lanza sola al abrir la app, al volver a ella y poco después de cada cambio.
import { syncNow, type CloudProvider } from "./sync";
import type { Store } from "./store";
import { NeedAuth } from "./drive";

export type SyncState =
  | { kind: "off" } | { kind: "busy" } | { kind: "ok"; at: number } | { kind: "auth"; msg?: string } | { kind: "error"; msg: string };

/** Preferencias de ESTE dispositivo (no se sincronizan): la contraseña recordada sirve para cifrar/descifrar sin preguntar. */
export interface SyncPrefs { auto: boolean; pass: string }
const KEY = "finanzas.sync";
export function getPrefs(): SyncPrefs { try { const p = JSON.parse(localStorage.getItem(KEY) ?? "null"); return { auto: !!p?.auto, pass: typeof p?.pass === "string" ? p.pass : "" }; } catch { return { auto: false, pass: "" }; } }
export function setPrefs(p: SyncPrefs | null) { try { if (p?.auto && p.pass) localStorage.setItem(KEY, JSON.stringify(p)); else localStorage.removeItem(KEY); } catch { /* sin almacenamiento */ } }

export interface AutoDeps { store: Store; provider: () => Promise<CloudProvider>; pass: () => string; enabled: () => boolean; onState: (s: SyncState) => void; onDone?: () => void | Promise<void>; wait?: number }

/** Agrupa varios cambios seguidos en una sola sincronización y nunca lanza dos a la vez. */
export function makeAutoSync(d: AutoDeps) {
  let timer: ReturnType<typeof setTimeout> | undefined, busy = false, again = false, last = 0;
  const run = async () => {
    if (!d.enabled()) return d.onState({ kind: "off" });
    if (busy) { again = true; return; }
    busy = true; d.onState({ kind: "busy" });
    try { await syncNow(d.store, await d.provider(), d.pass()); last = Date.now(); await d.onDone?.(); d.onState({ kind: "ok", at: last }); }
    catch (e) {
      const m = (e as Error).message || "Error";
      d.onState(e instanceof NeedAuth ? { kind: "auth", msg: m } : { kind: "error", msg: (e as Error).name === "WrongPassphrase" || /Contraseña incorrecta/.test(m) ? "La contraseña de cifrado no es la de la copia de Drive." : m });
    } finally { busy = false; if (again) { again = false; trigger(); } }
  };
  /** Sincroniza dentro de `ms` ms (cada nueva llamada reinicia la espera). */
  const trigger = (ms = d.wait ?? 4000) => { if (timer) clearTimeout(timer); timer = setTimeout(run, ms); };
  /** Al volver a la app: solo si hace más de un minuto de la última. */
  const wake = () => { if (Date.now() - last > 60000) trigger(500); };
  return { trigger, run, wake, stop: () => timer && clearTimeout(timer) };
}
