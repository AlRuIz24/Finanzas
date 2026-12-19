// Patrimonio neto: lo que tienes (cuentas, inversiones y el valor de lo que compraste con un préstamo) menos lo que debes (tarjetas y préstamos), en una fecha cualquiera.
import type { Account, Tx, Valuation } from "./store";
import type { Fx } from "./fx";
import { curOf } from "./model";
import { investBalance } from "./finance";
import { cuadro, deudaEn, type Prestamo } from "./prestamos";

/** Saldo de una cuenta o tarjeta en una fecha, apoyándose en el saldo conocido del extracto (ancla) si lo hay. */
export function saldoEn(a: Account, txs: Tx[], fecha: string): number {
  const mine = txs.filter(t => t.accountId === a.id);
  if (a.anchorDate !== undefined && a.anchorBalance !== undefined) {
    return fecha >= a.anchorDate ? a.anchorBalance + mine.filter(t => t.date > a.anchorDate! && t.date <= fecha).reduce((s, t) => s + t.amount, 0)
      : a.anchorBalance - mine.filter(t => t.date > fecha && t.date <= a.anchorDate!).reduce((s, t) => s + t.amount, 0);
  }
  return mine.filter(t => t.date <= fecha).reduce((s, t) => s + t.amount, 0);
}

export interface Patrimonio { fecha: string; cuentas: number; inversiones: number; bienes: number; deudas: number; neto: number }

/** Patrimonio en cada fecha dada, convertido a `base`. Las cuentas sin movimientos antes de esa fecha no cuentan. */
export function patrimonioSerie(accs: Account[], txs: Tx[], vals: Record<number, Valuation[]>, prestamos: Prestamo[], fx: Fx, base: string, fechas: string[]): Patrimonio[] {
  const cuad = new Map(prestamos.map(p => [p.id, cuadro(p)]));
  return fechas.map(f => {
    let cuentas = 0, inversiones = 0, deudas = 0, bienes = 0;
    const cv = (x: number, cur: string) => fx.conv(x, cur, base, f) ?? x;
    for (const a of accs) {
      const mine = txs.filter(t => t.accountId === a.id);
      if (a.kind === "inversion") { if (mine.some(t => t.date <= f) || (vals[a.id] ?? []).some(v => v.date <= f)) inversiones += cv(investBalance(vals[a.id] ?? [], mine, f)[0], curOf(a)); continue; }
      if (!mine.some(t => t.date <= f) && !(a.anchorDate !== undefined && a.anchorDate <= f)) continue;
      const s = cv(saldoEn(a, txs, f), curOf(a)); if (a.kind === "tarjeta") deudas -= s < 0 ? s : 0, cuentas += s > 0 ? s : 0; else cuentas += s;
    }
    for (const p of prestamos) { deudas += deudaEn(p, f, cuad.get(p.id)); if (p.valor && f >= p.start) bienes += p.valor; }
    const r = (n: number) => Math.round(n * 100) / 100;
    return { fecha: f, cuentas: r(cuentas), inversiones: r(inversiones), bienes: r(bienes), deudas: r(deudas), neto: r(cuentas + inversiones + bienes - deudas) };
  });
}
