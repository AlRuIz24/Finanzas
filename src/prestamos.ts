// Préstamos e hipotecas (sistema francés: cuota fija) con revisiones de tipo y amortizaciones anticipadas.
import { addMonths } from "./analisis";

export interface Extra { date: string; amount: number; modo: "plazo" | "cuota" }
export interface Prestamo { id: string; name: string; principal: number; rate: number; months: number; start: string; valor?: number; revisiones?: { date: string; rate: number }[]; extras?: Extra[] }
export interface Cuota { k: number; date: string; cuota: number; interes: number; capital: number; saldo: number }

const r2 = (n: number) => Math.round(n * 100) / 100;
export const pmt = (saldo: number, tasaMes: number, n: number) => (n <= 0 ? saldo : tasaMes === 0 ? saldo / n : saldo * tasaMes / (1 - Math.pow(1 + tasaMes, -n)));
const nper = (saldo: number, tasaMes: number, cuota: number) => (tasaMes === 0 ? saldo / cuota : cuota <= saldo * tasaMes ? Infinity : -Math.log(1 - saldo * tasaMes / cuota) / Math.log(1 + tasaMes));

/** Cuadro de amortización completo. El primer pago es un mes después de `start`. Los cambios (revisión de tipo o amortización anticipada) valen desde el primer pago posterior a su fecha. */
export function cuadro(p: Prestamo, extrasHipoteticas: Extra[] = []): Cuota[] {
  const ev = [...(p.extras ?? []), ...extrasHipoteticas].map(e => ({ ...e, t: "x" as const })).concat((p.revisiones ?? []).map(r => ({ date: r.date, amount: r.rate, modo: "plazo" as const, t: "r" as never })));
  ev.sort((a, b) => a.date.localeCompare(b.date));
  const out: Cuota[] = []; let bal = p.principal, tasa = p.rate / 1200, restan = p.months, cuota = pmt(bal, tasa, restan), i = 0;
  for (let k = 1; k <= 1200 && bal > 0.005; k++) {
    const fecha = addMonths(p.start, k, +p.start.slice(8));
    while (i < ev.length && ev[i].date < fecha) { const e = ev[i++];
      if ((e.t as string) === "r") { tasa = e.amount / 1200; cuota = pmt(bal, tasa, restan); }
      else { bal = Math.max(0, bal - e.amount); if (bal <= 0.005) break; if (e.modo === "cuota") cuota = pmt(bal, tasa, restan); else restan = Math.max(1, Math.ceil(nper(bal, tasa, cuota) - 1e-9)); } }
    if (bal <= 0.005) break;
    const interes = bal * tasa; let capital = Math.min(Math.max(cuota - interes, 0), bal); if (restan <= 1 || capital <= 0 && k > p.months + 600) capital = bal;
    bal -= capital; restan = Math.max(0, restan - 1);
    out.push({ k, date: fecha, cuota: r2(interes + capital), interes: r2(interes), capital: r2(capital), saldo: r2(Math.max(0, bal)) });
    if (restan === 0 && bal > 0.005) { const rest = bal, ult = out[out.length - 1]; ult.capital = r2(ult.capital + rest); ult.cuota = r2(ult.cuota + rest); ult.saldo = 0; bal = 0; }
  }
  return out;
}

export interface ResumenPrestamo { cuota: number; pagadas: number; total: number; saldo: number; interesesPagados: number; interesesRestantes: number; fin: string | null; proxima: Cuota | null; pctAmortizado: number }
export function resumenPrestamo(p: Prestamo, hoy: string, c = cuadro(p)): ResumenPrestamo {
  const hechas = c.filter(x => x.date <= hoy), futuras = c.filter(x => x.date > hoy), extraHecha = (p.extras ?? []).filter(e => e.date <= hoy && (!hechas.length || e.date > hechas[hechas.length - 1].date)).reduce((s, e) => s + e.amount, 0);
  const saldo = hechas.length ? hechas[hechas.length - 1].saldo : p.principal, saldoHoy = r2(Math.max(0, saldo - extraHecha));
  return { cuota: (futuras[0] ?? c[c.length - 1])?.cuota ?? 0, pagadas: hechas.length, total: c.length, saldo: saldoHoy, interesesPagados: r2(hechas.reduce((s, x) => s + x.interes, 0)), interesesRestantes: r2(futuras.reduce((s, x) => s + x.interes, 0)),
    fin: c.length ? c[c.length - 1].date : null, proxima: futuras[0] ?? null, pctAmortizado: p.principal ? Math.min(100, Math.max(0, (1 - saldoHoy / p.principal) * 100)) : 0 };
}

/** Qué pasa si amortizas `importe` hoy: intereses que te ahorras, meses menos y cuota nueva. */
export function ahorroAmortizar(p: Prestamo, importe: number, hoy: string, modo: "plazo" | "cuota") {
  const antes = cuadro(p), despues = cuadro(p, [{ date: hoy, amount: importe, modo }]);
  const int = (c: Cuota[]) => c.reduce((s, x) => s + x.interes, 0), fut = (c: Cuota[]) => c.filter(x => x.date > hoy);
  return { interesesAhorrados: r2(int(fut(antes)) - int(fut(despues))), mesesMenos: fut(antes).length - fut(despues).length, cuotaNueva: fut(despues)[0]?.cuota ?? 0, cuotaAntes: fut(antes)[0]?.cuota ?? 0, finNuevo: despues.length ? despues[despues.length - 1].date : hoy, finAntes: antes.length ? antes[antes.length - 1].date : hoy };
}

/** Lo que debes en una fecha cualquiera (0 antes de la firma y tras el último pago). */
export function deudaEn(p: Prestamo, fecha: string, c = cuadro(p)): number {
  if (fecha < p.start) return 0;
  const hechas = c.filter(x => x.date <= fecha), base = hechas.length ? hechas[hechas.length - 1] : null, desde = base ? base.date : "0000";
  const extras = (p.extras ?? []).filter(e => e.date <= fecha && e.date > desde).reduce((s, e) => s + e.amount, 0);
  return r2(Math.max(0, (base ? base.saldo : p.principal) - extras));
}
