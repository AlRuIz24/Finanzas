// Informe anual (mes a mes, por categoría, movimientos) y resumen fiscal orientativo; a Excel o a HTML imprimible (PDF).
import * as XLSX from "xlsx";
import type { Account, Tx, Valuation } from "./store";
import { monthSummary, partes } from "./model";
import { invPeriods } from "./finance";
import { cuadro, type Prestamo } from "./prestamos";

export interface Fiscal { intereses: number; nominas: number; ingresos: number; comisiones: number; inversiones: { cuenta: string; aportado: number; ganancia: number | null }[]; prestamos: { nombre: string; intereses: number; capital: number }[] }
export interface Informe { year: string; meses: { ym: string; ingresos: number; gasto: number; ahorro: number }[]; categorias: [string, number][]; fiscal: Fiscal; movimientos: Tx[] }
const r2 = (n: number) => Math.round(n * 100) / 100;

export function construirInforme(year: string, accs: Account[], txs: Tx[], vals: Record<number, Valuation[]>, prestamos: Prestamo[], kinds: Record<string, string>, bruto: boolean, hol?: ReadonlySet<string>, cuentaId?: number): Informe {
  const mine = cuentaId ? txs.filter(t => t.accountId === cuentaId) : txs, accsSel = cuentaId ? accs.filter(a => a.id === cuentaId) : accs;
  const meses = Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, "0")}`).map(ym => { const s = monthSummary(mine, accsSel, ym, kinds, bruto, { hol }); return { ym, ingresos: r2(s.ingresos), gasto: r2(s.gasto), ahorro: r2(s.ahorro) }; });
  const cat: Record<string, number> = {}; for (const ym of meses.map(m => m.ym)) for (const [c, v] of monthSummary(mine, accsSel, ym, kinds, bruto, { hol }).porCategoria) cat[c] = (cat[c] ?? 0) + v;
  const delAnio = mine.filter(t => t.date.startsWith(year)), kind = new Map(accs.map(a => [a.id, a.kind]));
  const pos = (f: (t: Tx) => boolean) => r2(delAnio.filter(t => t.amount > 0 && kind.get(t.accountId) !== "inversion" && f(t)).reduce((s, t) => s + t.amount, 0));
  const fiscal: Fiscal = {
    intereses: pos(t => t.category === "Intereses y rendimientos"), nominas: pos(t => t.category === "Nómina e ingresos"), ingresos: r2(meses.reduce((s, m) => s + m.ingresos, 0)),
    comisiones: r2(delAnio.filter(t => t.amount < 0 && t.category === "Comisiones").reduce((s, t) => s - t.amount, 0)),
    inversiones: accsSel.filter(a => a.kind === "inversion").map(a => { const fl = txs.filter(t => t.accountId === a.id), v = vals[a.id] ?? [], per = invPeriods(v, fl).filter(p => p.fecha.startsWith(year));
      return { cuenta: a.name, aportado: r2(fl.filter(t => t.date.startsWith(year) && t.category !== "Compra de fondos").reduce((s, t) => s + t.amount, 0)), ganancia: per.length ? r2(per.reduce((s, p) => s + p.g, 0)) : null }; }),
    prestamos: prestamos.map(p => { const c = cuadro(p).filter(x => x.date.startsWith(year)); return { nombre: p.name, intereses: r2(c.reduce((s, x) => s + x.interes, 0)), capital: r2(c.reduce((s, x) => s + x.capital, 0)) }; }).filter(p => p.intereses || p.capital) };
  return { year, meses, categorias: Object.entries(cat).map(([c, v]) => [c, r2(v)] as [string, number]).filter(x => x[1] !== 0).sort((a, b) => b[1] - a[1]), fiscal, movimientos: [...delAnio].sort((a, b) => a.date.localeCompare(b.date)) };
}

/** Libro de Excel con cuatro hojas: Resumen mensual, Categorías, Movimientos y Fiscal. */
export function libroExcel(inf: Informe, accs: Account[]): XLSX.WorkBook {
  const wb = XLSX.utils.book_new(), nombre = Object.fromEntries(accs.map(a => [a.id, a.name])), f = inf.fiscal;
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([["Mes", "Ingresos", "Gasto", "Ahorro"], ...inf.meses.map(m => [m.ym, m.ingresos, m.gasto, m.ahorro]), ["Total", ...(["ingresos", "gasto", "ahorro"] as const).map(k => r2(inf.meses.reduce((s, m) => s + m[k], 0)))]]), "Resumen");
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([["Categoría", "Gasto del año"], ...inf.categorias]), "Categorías");
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([["Fecha", "Cuenta", "Concepto", "Importe", "Categoría", "División"], ...inf.movimientos.map(t => [t.date, nombre[t.accountId] ?? "", t.concept, t.amount, t.category, t.split?.length ? partes(t).map(p => `${p.category}: ${p.amount}`).join(" | ") : ""])]), "Movimientos");
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([["Resumen fiscal orientativo " + inf.year, ""], ["Ingresos totales", f.ingresos], ["Nóminas e ingresos del trabajo", f.nominas], ["Intereses y rendimientos cobrados", f.intereses], ["Comisiones pagadas", f.comisiones], [],
    ["Inversión", "Aportado en el año", "Ganancia anotada"], ...f.inversiones.map(i => [i.cuenta, i.aportado, i.ganancia ?? "sin valoraciones"]), [], ["Préstamo", "Intereses pagados", "Capital amortizado"], ...f.prestamos.map(p => [p.nombre, p.intereses, p.capital]), [],
    ["Orientativo: no sustituye a tu declaración ni es asesoramiento fiscal."]]), "Fiscal");
  return wb;
}
export const excelBytes = (wb: XLSX.WorkBook): Uint8Array => XLSX.write(wb, { type: "array", bookType: "xlsx" }) as Uint8Array;

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
/** Página HTML lista para imprimir o guardar como PDF. */
export function informeHtml(inf: Informe, moneda: string): string {
  const E = (n: number) => new Intl.NumberFormat("es-ES", { style: "currency", currency: moneda }).format(n), f = inf.fiscal, tot = (k: "ingresos" | "gasto" | "ahorro") => r2(inf.meses.reduce((s, m) => s + m[k], 0));
  return `<!doctype html><html lang="es"><meta charset="utf-8"><title>Informe ${inf.year}</title><style>body{font:14px system-ui,sans-serif;margin:24px;color:#222}h1{font-size:22px}h2{font-size:16px;margin:22px 0 6px}table{border-collapse:collapse;width:100%}td,th{padding:4px 8px;border-bottom:1px solid #ddd;text-align:right}td:first-child,th:first-child{text-align:left}small{color:#666}</style>
<h1>Informe financiero ${esc(inf.year)}</h1><small>Generado el ${new Date().toLocaleDateString("es-ES")}</small>
<h2>Mes a mes</h2><table><tr><th>Mes</th><th>Ingresos</th><th>Gasto</th><th>Ahorro</th></tr>${inf.meses.map(m => `<tr><td>${m.ym}</td><td>${E(m.ingresos)}</td><td>${E(m.gasto)}</td><td>${E(m.ahorro)}</td></tr>`).join("")}<tr><th>Total</th><th>${E(tot("ingresos"))}</th><th>${E(tot("gasto"))}</th><th>${E(tot("ahorro"))}</th></tr></table>
<h2>Gasto por categoría</h2><table>${inf.categorias.map(([c, v]) => `<tr><td>${esc(c)}</td><td>${E(v)}</td></tr>`).join("")}</table>
<h2>Resumen fiscal orientativo</h2><table><tr><td>Nóminas e ingresos del trabajo</td><td>${E(f.nominas)}</td></tr><tr><td>Intereses y rendimientos cobrados</td><td>${E(f.intereses)}</td></tr><tr><td>Comisiones pagadas</td><td>${E(f.comisiones)}</td></tr>
${f.inversiones.map(i => `<tr><td>Inversión «${esc(i.cuenta)}»: aportado / ganancia anotada</td><td>${E(i.aportado)} / ${i.ganancia === null ? "—" : E(i.ganancia)}</td></tr>`).join("")}
${f.prestamos.map(p => `<tr><td>Préstamo «${esc(p.nombre)}»: intereses / capital</td><td>${E(p.intereses)} / ${E(p.capital)}</td></tr>`).join("")}</table>
<p><small>Orientativo: calculado con tus movimientos y valoraciones; no sustituye a tu declaración ni es asesoramiento fiscal.</small></p></html>`;
}
