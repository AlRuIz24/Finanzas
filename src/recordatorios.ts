// Recordatorios amables: «ya toca importar» y «haz una copia de seguridad». Nada de avisos fijos que acaban ignorándose.
import type { Account, Tx } from "./store";

export interface Recordatorio { id: "importar" | "copia"; texto: string; boton: string; accion: "importar" | "ajustes" }

const DIA = 86400000, K_COPIA = "finanzas.copia", K_POSP = "finanzas.pospuestos";
const diff = (a: string, b: string) => Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / DIA);
const dmy = (d: string) => d.split("-").reverse().slice(0, 2).join("/");

export function recordatorios(o: { hoy: string; txs: Tx[]; accs: Account[]; modo: "local" | "drive"; ultimaCopia?: number; pospuestos?: Record<string, number>; ahora?: number }): Recordatorio[] {
  const ahora = o.ahora ?? Date.now(), out: Recordatorio[] = [], posp = (id: string) => (o.pospuestos?.[id] ?? 0) > ahora;
  const inv = new Set(o.accs.filter(a => a.kind === "inversion").map(a => a.id)), reales = o.txs.filter(t => !inv.has(t.accountId) && !t.key.startsWith("mirror-"));
  if (reales.length) {
    const ultimo = reales.reduce((m, t) => (t.date > m ? t.date : m), ""), dias = diff(ultimo, o.hoy);
    if (dias > 10 && !posp("importar")) out.push({ id: "importar", boton: "Importar ahora", accion: "importar",
      texto: `Tu último movimiento es del ${dmy(ultimo)} (hace ${dias} días). Cuando puedas, descarga lo más reciente de tu banco e impórtalo para que las cifras estén al día.` });
    if (o.modo === "local" && !posp("copia")) {
      const d = o.ultimaCopia === undefined ? null : Math.floor((ahora - o.ultimaCopia) / DIA);
      if (d === null || d > 30) out.push({ id: "copia", boton: "Hacer copia", accion: "ajustes",
        texto: (d === null ? "Aún no has hecho ninguna copia de seguridad." : `Hace ${d} días que no haces copia de seguridad.`) + " Tus datos están solo en este dispositivo: si lo pierdes o borras la app, se pierden." });
    }
  }
  return out;
}

export const leerCopia = (): number | undefined => { try { const v = Number(localStorage.getItem(K_COPIA)); return v > 0 ? v : undefined; } catch { return undefined; } };
export const marcarCopia = () => { try { localStorage.setItem(K_COPIA, String(Date.now())); } catch { /* sin almacenamiento */ } };
export const leerPospuestos = (): Record<string, number> => { try { return JSON.parse(localStorage.getItem(K_POSP) ?? "{}"); } catch { return {}; } };
export const posponer = (id: string, dias = 7) => { try { localStorage.setItem(K_POSP, JSON.stringify({ ...leerPospuestos(), [id]: Date.now() + dias * DIA })); } catch { /* sin almacenamiento */ } };
