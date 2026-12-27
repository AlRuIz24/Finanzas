// Cálculos de metas de ahorro y reparto de inversión (sin pantalla, para poder probarlos).

export interface Meta { id: string; name: string; target: number; date: string; saved: number; accountId?: number; rate?: number }
export interface Destino { name: string; pct: number; rate?: number }

/** Tipo mensual equivalente a uno anual en %. */
export const mensual = (anualPct = 0) => Math.pow(1 + anualPct / 100, 1 / 12) - 1;

/** Meses (enteros, hacia arriba) que faltan hasta `date`. 0 si ya pasó. */
export function mesesHasta(date: string, hoy: string): number {
  const d = (Date.parse(date + "T00:00:00Z") - Date.parse(hoy + "T00:00:00Z")) / 86400000;
  return d <= 0 ? 0 : Math.ceil(d / 30.4375);
}

/** Lo que hay que apartar cada mes (a final de mes) para llegar a `target` en `n` meses, con lo que ya hay y una rentabilidad anual. */
export function cuotaMensual(target: number, actual: number, n: number, anualPct = 0): number {
  if (actual >= target) return 0;
  if (n <= 0) return target - actual;
  const r = mensual(anualPct);
  if (r === 0) return (target - actual) / n;
  const g = Math.pow(1 + r, n), falta = target - actual * g;
  return falta <= 0 ? 0 : falta * r / (g - 1);
}

/** Meses que tardarías en llegar a `target` si ahorras `ahorro` al mes. Infinity si no llegas (o tardas más de 100 años). */
export function mesesParaLlegar(target: number, actual: number, ahorro: number, anualPct = 0): number {
  if (actual >= target) return 0;
  const r = mensual(anualPct);
  let n: number;
  if (r === 0) n = ahorro > 0 ? (target - actual) / ahorro : Infinity;
  else { const num = target * r + ahorro, den = actual * r + ahorro; n = den > 0 && num > 0 ? Math.log(num / den) / Math.log(1 + r) : Infinity; }
  return !Number.isFinite(n) || n > 1200 ? Infinity : Math.ceil(n - 1e-9);
}

/** Valor dentro de `n` meses de aportar `cuota` cada mes (a final de mes) con una rentabilidad anual. */
export function valorFuturo(cuota: number, n: number, anualPct = 0): number {
  const r = mensual(anualPct);
  return r === 0 ? cuota * n : cuota * (Math.pow(1 + r, n) - 1) / r;
}

/** Valor dentro de `n` meses de un dinero que se pone hoy de una vez. */
export const capitalFuturo = (capital: number, n: number, anualPct = 0) => capital * Math.pow(1 + mensual(anualPct), n);

/** Meses seguidos, contando desde el último, en que se ahorró al menos `necesario`. */
export function racha(ahorros: number[], necesario: number): number {
  if (necesario <= 0) return 0;
  let n = 0; for (let i = ahorros.length - 1; i >= 0 && ahorros[i] + 1e-9 >= necesario; i--) n++;
  return n;
}

/** Insignia según el avance de una meta. */
export const insignia = (p: number) => (p >= 100 ? "🏆" : p >= 75 ? "🥇" : p >= 50 ? "🥈" : p >= 25 ? "🥉" : "🌱");

/** Reparte `total` según los porcentajes; el último absorbe el redondeo para que cuadre al céntimo. */
export function repartir(total: number, ds: Destino[]): number[] {
  const suma = ds.reduce((s, d) => s + d.pct, 0);
  if (suma <= 0) return ds.map(() => 0);
  const out = ds.map(d => Math.round(total * d.pct / suma * 100) / 100);
  if (Math.abs(suma - 100) < 1e-9) { const dif = Math.round((total - out.reduce((a, b) => a + b, 0)) * 100) / 100; out[out.length - 1] = Math.round((out[out.length - 1] + dif) * 100) / 100; }
  return out;
}
