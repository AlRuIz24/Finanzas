// Importes que escribe la persona: lectura con formato español y sueldo anual estimado a partir de las nóminas.
import { norm } from "./text";
import type { Tx } from "./store";

/** Lee un importe escrito a mano: «33.500», «33500», «33.500,50», «33500.5», «1 200 €». Devuelve null si no es un número válido (o es negativo). */
export function leerImporte(v: string): number | null {
  let s = v.replace(/[\s\u00a0€]/g, "");
  if (/^\d{1,3}(\.\d{3})+(,\d*)?$/.test(s)) s = s.replace(/\./g, "");      // el punto separa miles
  s = s.replace(",", ".");
  return /^\d+(\.\d*)?$/.test(s) ? Math.round(parseFloat(s) * 100) / 100 : null;
}

/** Cómo se enseña un importe dentro de una casilla: «33.500» o «33.500,5». */
export const escribirImporte = (n: number) => { const [e, d] = String(Math.round(n * 100) / 100).split("."); return e.replace(/\B(?=(\d{3})+$)/g, ".") + (d ? "," + d : ""); };

/** Lo que cobras al año según tus nóminas: la nómina mensual típica (mediana, así un mes con paga extra no la infla) × el número de pagas, redondeada a centenas. 0 si no hay nóminas. No cuenta los traspasos («Traspaso desde cuenta nómina»). */
export function sueldoSegunNominas(txs: Tx[], pagas = 12): number {
  return Math.round(nominaTipica(txs) * pagas / 100) * 100;
}

/** La nómina de un mes normal (mediana de los meses con nómina). 0 si no hay. */
export function nominaTipica(txs: Tx[]): number {
  const byM: Record<string, number> = {};
  for (const t of txs) if (t.amount > 0 && t.category !== "Transferencia interna" && norm(t.concept).includes("nomina")) byM[t.date.slice(0, 7)] = (byM[t.date.slice(0, 7)] ?? 0) + t.amount;
  const ms = Object.values(byM).sort((a, b) => a - b), k = ms.length; if (!k) return 0;
  return k % 2 ? ms[(k - 1) / 2] : (ms[k / 2 - 1] + ms[k / 2]) / 2;
}

/** Importe con signo escrito a mano («1.500», «-20,50»). NaN si no se entiende. Para porcentajes y tipos de cambio usa `num`: ahí «2.504» es dos coma cinco. */
export function cantidad(v: string): number {
  const t = v.trim(), neg = /^[-−]/.test(t), n = leerImporte(t.replace(/^[-−+]\s*/, ""));
  return n === null ? NaN : neg ? -n : n;
}
/** Igual que `cantidad`, pero 0 si está vacío o no se entiende. */
export const importe = (v: string) => cantidad(v) || 0;
