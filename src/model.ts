import { autoCategory } from "./categorize";
import { RULES, CATEGORIES } from "./defaults";
import { norm } from "./text";
import type { Mov } from "./read";
import type { Account, Tx } from "./store";

async function sha(s: string) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join("").slice(0, 32);
}

/** Convierte movimientos leídos en Tx con clave única (misma idea que add_tx de Python: repetidos se numeran). */
export async function toTxs(acc: Account, items: Mov[], owners: string[]): Promise<Tx[]> {
  const seen: Record<string, number> = {}, out: Tx[] = [];
  for (const r of items) {
    const base = `${acc.id}|${r.date}|${r.amount.toFixed(2)}|${norm(r.concept)}`;
    seen[base] = (seen[base] ?? 0) + 1;
    out.push({ key: await sha(`${base}#${seen[base]}`), accountId: acc.id, date: r.date, concept: r.concept, amount: r.amount,
      category: autoCategory(r.concept, r.amount, RULES, owners) });
  }
  return out;
}

const kindOf = Object.fromEntries(CATEGORIES);
export const monthOf = (d: string) => d.slice(0, 7);

/** Gasto del mes: suma de importes negativos de categorías de gasto (las "excluida" no cuentan). */
export function monthSpend(txs: Tx[], ym: string) {
  return Math.abs(txs.filter(t => monthOf(t.date) === ym && t.amount < 0 && (kindOf[t.category] ?? "gasto") === "gasto").reduce((a, t) => a + t.amount, 0));
}

/** Saldo = saldo conocido en el extracto + movimientos posteriores; sin saldo conocido, suma desde el primer movimiento. */
export function balanceOf(a: Account, txs: Tx[]): number | null {
  const mine = txs.filter(t => t.accountId === a.id);
  if (a.anchorDate !== undefined && a.anchorBalance !== undefined)
    return a.anchorBalance + mine.filter(t => t.date > a.anchorDate!).reduce((s, t) => s + t.amount, 0);
  return mine.length ? mine.reduce((s, t) => s + t.amount, 0) : null;
}

export const eur = (n: number) => n.toLocaleString("es-ES", { style: "currency", currency: "EUR" });
