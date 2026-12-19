import { autoCategory, type Rule } from "./categorize";
import { RULES, CATEGORIES } from "./defaults";
import { norm } from "./text";
import { cycleBounds } from "./finance";
import type { Mov } from "./read";
import type { Account, Tx } from "./store";

async function sha(s: string) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join("").slice(0, 32);
}

/** Convierte movimientos leídos en Tx con clave única (misma idea que add_tx de Python: repetidos se numeran). */
export async function toTxs(acc: Account, items: Mov[], owners: string[], rules: Rule[] = RULES): Promise<Tx[]> {
  const seen: Record<string, number> = {}, out: Tx[] = [];
  for (const r of items) {
    const base = `${acc.id}|${r.date}|${r.amount.toFixed(2)}|${norm(r.concept)}`;
    seen[base] = (seen[base] ?? 0) + 1;
    out.push({ key: await sha(`${base}#${seen[base]}`), accountId: acc.id, date: r.date, concept: r.concept, amount: r.amount,
      category: autoCategory(r.concept, r.amount, rules, owners) });
  }
  return out;
}

const kindOf = Object.fromEntries(CATEGORIES);
export const monthOf = (d: string) => d.slice(0, 7);
/** Un movimiento dividido cuenta como varios (uno por categoría); uno normal, como él mismo. */
export const partes = (t: Tx): Tx[] => (t.split?.length ? t.split.map(([category, amount], i) => ({ ...t, category, amount, key: `${t.key}#${i}`, split: undefined })) : [t]);
export type Tipo = "gasto" | "ingreso" | "excluida";

/** Tipo de un movimiento (port de classify): los positivos sin categoría son ingresos, salvo en tarjetas; las inversiones no cuentan. */
export function tipoOf(t: Tx, kind: Account["kind"] | undefined, kinds: Record<string, string> = kindOf): Tipo {
  if (kind === "inversion") return "excluida";
  const k = kinds[t.category];
  if (k && t.category !== "Sin categoría") return k as Tipo;
  if (t.amount > 0) return kind === "tarjeta" ? "excluida" : "ingreso";
  return "gasto";
}

/** Resumen del mes: gasto NETO (un Bizum recibido o una devolución con categoría de gasto resta de esa categoría).
 *  Con `bruto` solo cuenta lo que pagas: devoluciones y Bizums recibidos no restan. */
export function monthSummary(txs: Tx[], accs: Account[], ym: string, kinds: Record<string, string> = kindOf, bruto = false, ciclos?: { hol?: ReadonlySet<string> }) {
  const kind = new Map(accs.map(a => [a.id, a.kind])); let ingresos = 0; const porCat: Record<string, number> = {}, detalle: Record<string, Tx[]> = {};
  // Con `ciclos`, las compras de cada tarjeta se cuentan por SU ciclo (p. ej. del penúltimo día hábil anterior al de este mes) y no por mes natural.
  const [cy, cm] = ym.split("-").map(Number), cyc = new Map<number, [string, string]>();
  if (ciclos) for (const a of accs) if (a.kind === "tarjeta") cyc.set(a.id, cycleBounds(a.cardCycle ?? "natural", cy, cm, ciclos.hol));
  const inPeriod = (t: Tx) => { const r = cyc.get(t.accountId); return r ? t.date >= r[0] && t.date < r[1] : monthOf(t.date) === ym; };
  for (const t0 of txs) { if (!inPeriod(t0)) continue; for (const t of partes(t0)) { const tp = tipoOf(t, kind.get(t.accountId), kinds);
    if (tp === "ingreso") ingresos += t.amount; else if (tp === "gasto") { if (bruto && t.amount > 0) continue; porCat[t.category] = (porCat[t.category] ?? 0) - t.amount; (detalle[t.category] ??= []).push(t); } } }
  const gasto = Object.values(porCat).reduce((a, b) => a + b, 0);
  return { ingresos, gasto, ahorro: ingresos - gasto, porCategoria: Object.entries(porCat).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]) as [string, number][], detalle };
}
export const monthSpend = (txs: Tx[], ym: string, accs: Account[] = []) => monthSummary(txs, accs, ym).gasto;

const iso = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (s: string, n: number) => { const d = new Date(s + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
const diffDays = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);

/** Periodo del saldo medio: mes natural o del día N al N-1 del mes siguiente (p. ej. Bankinter). */
export function periodBounds(startDay: number | undefined, ym: string): [string, string] {
  const [y, m] = ym.split("-").map(Number), d = startDay && startDay > 1 ? startDay : 1;
  if (d <= 1) return [`${ym}-01`, iso(new Date(Date.UTC(y, m, 0)))];
  const a = addDays(`${ym}-01`, d - 1), dt = new Date(a + "T00:00:00Z"); dt.setUTCMonth(dt.getUTCMonth() + 1);
  return [a, addDays(iso(dt), -1)];
}

/** Saldo al final de cada día entre first y last (ancla = saldo conocido del extracto). */
export function dailyBalance(a: Account, txs: Tx[], first: string, last: string): number[] {
  const mine = txs.filter(t => t.accountId === a.id).sort((x, y) => x.date.localeCompare(y.date));
  const cumAt = (d: string) => mine.filter(t => t.date <= d).reduce((s, t) => s + t.amount, 0);
  const offset = a.anchorDate !== undefined ? (a.anchorBalance ?? 0) - cumAt(a.anchorDate) : 0;
  const out: number[] = []; let i = 0, cum = 0;
  for (; i < mine.length && mine[i].date < first; i++) cum += mine[i].amount;
  for (let d = first, n = diffDays(first, last); n >= 0; n--, d = addDays(d, 1)) { while (i < mine.length && mine[i].date <= d) cum += mine[i++].amount; out.push(cum + offset); }
  return out;
}

/** Saldo medio del periodo (días futuros = saldo actual mantenido) y saldo a la fecha de hoy/cierre. */
export function accountMonthReport(a: Account, txs: Tx[], ym: string, today = iso(new Date())) {
  const [first, last] = periodBounds(a.avgStartDay, ym), end = today < first ? first : today > last ? last : today;
  const bal = dailyBalance(a, txs, first, last);
  const k = diffDays(first, end), el = bal.slice(0, k + 1);
  return { saldoHoy: bal[k], mediaProyectada: bal.reduce((s, x) => s + x, 0) / bal.length, mediaActual: el.reduce((s, x) => s + x, 0) / el.length,
    diasRestantes: diffDays(end, last), desde: first, hasta: last };
}

/** Saldo = saldo conocido en el extracto + movimientos posteriores; sin saldo conocido, suma desde el primer movimiento. */
export function balanceOf(a: Account, txs: Tx[]): number | null {
  const mine = txs.filter(t => t.accountId === a.id);
  if (a.anchorDate !== undefined && a.anchorBalance !== undefined)
    return a.anchorBalance + mine.filter(t => t.date > a.anchorDate!).reduce((s, t) => s + t.amount, 0);
  return mine.length ? mine.reduce((s, t) => s + t.amount, 0) : null;
}

import { Fx, money } from "./fx";
export const curOf = (a: Pick<Account, "currency"> | undefined) => a?.currency || "EUR";
export const eur = (n: number, cur = "EUR") => money(n, cur);

/** Mismos movimientos con el importe pasado a `cur` al cambio de SU día (para sumar cuentas de distintas monedas). Sin cambio conocido, se deja tal cual. */
export function toView(txs: Tx[], accs: Account[], cur: string, fx: Fx): Tx[] {
  const m = new Map(accs.map(a => [a.id, curOf(a)]));
  return txs.map(t => { const c = m.get(t.accountId) ?? "EUR"; if (c === cur) return t; const v = fx.conv(t.amount, c, cur, t.date); return v === null ? t : { ...t, amount: v, ...(t.split && t.amount ? { split: t.split.map(([c, a]) => [c, a * v / t.amount] as [string, number]) } : {}) }; });
}
/** Saldo de una cuenta convertido a `cur` al cambio de hoy. */
export function balanceIn(a: Account, txs: Tx[], cur: string, fx: Fx, today = new Date().toISOString().slice(0, 10)): number | null {
  const b = balanceOf(a, txs); if (b === null) return null;
  return fx.conv(b, curOf(a), cur, today);
}
