import { describe, it, expect } from "vitest";
import * as XLSX from "xlsx";
import { construirInforme, libroExcel, excelBytes, informeHtml } from "../src/informe";
import type { Account, Tx } from "../src/store";

const accs: Account[] = [{ id: 1, name: "Cuenta", kind: "cuenta", liquid: true }, { id: 2, name: "Fondo", kind: "inversion", liquid: false }] as Account[];
let n = 0; const tx = (date: string, amount: number, category: string, concept = "x", accountId = 1, split?: [string, number][]): Tx => ({ key: "k" + ++n, accountId, date, concept, amount, category, ...(split ? { split } : {}) });
const kinds = { "Nómina e ingresos": "ingreso", "Intereses y rendimientos": "ingreso", Supermercado: "gasto", Comisiones: "gasto", Ocio: "gasto" };
const txs = [tx("2026-01-28", 2000, "Nómina e ingresos", "Nomina"), tx("2026-02-28", 2000, "Nómina e ingresos", "Nomina"), tx("2026-03-31", 12.5, "Intereses y rendimientos", "Intereses"), tx("2026-01-10", -100, "Supermercado"), tx("2026-02-10", -60, "Comisiones", "Comision"),
  tx("2026-02-12", -80, "Supermercado", "Compra mixta", 1, [["Supermercado", -50], ["Ocio", -30]]), tx("2026-01-15", 500, "Inversión (aportación)", "Aportación", 2), tx("2025-12-01", -999, "Supermercado")];
const vals = { 2: [{ date: "2026-01-01", value: 0 }, { date: "2026-03-01", value: 540 }] };

describe("informe", () => {
  const inf = construirInforme("2026", accs, txs, vals, [{ id: "h", name: "Hipoteca", principal: 100000, rate: 3, months: 240, start: "2020-01-15" }], kinds, false);
  it("meses, categorías (con la división) y fiscal", () => {
    expect(inf.meses[0]).toEqual({ ym: "2026-01", ingresos: 2000, gasto: 100, ahorro: 1900 });
    expect(Object.fromEntries(inf.categorias)).toEqual({ Supermercado: 150, Comisiones: 60, Ocio: 30 });
    expect(inf.fiscal).toMatchObject({ intereses: 12.5, nominas: 4000, comisiones: 60 });
    expect(inf.fiscal.inversiones[0]).toEqual({ cuenta: "Fondo", aportado: 500, ganancia: 540 - 0 - 500 });
    expect(inf.fiscal.prestamos[0].intereses).toBeGreaterThan(2000); expect(inf.movimientos.every(t => t.date.startsWith("2026"))).toBe(true);
  });
  it("filtra por cuenta", () => { expect(construirInforme("2026", accs, txs, vals, [], kinds, false, undefined, 2).fiscal.nominas).toBe(0); });
  it("Excel: se puede volver a leer con sus 4 hojas", () => {
    const wb = XLSX.read(excelBytes(libroExcel(inf, accs)), { type: "array" }); expect(wb.SheetNames).toEqual(["Resumen", "Categorías", "Movimientos", "Fiscal"]);
    const mov = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets["Movimientos"], { header: 1 }); expect(mov.length).toBe(1 + inf.movimientos.length); expect(JSON.stringify(mov)).toContain("Supermercado: -50");
  });
  it("HTML imprimible", () => { const h = informeHtml(inf, "EUR"); expect(h).toContain("Informe financiero 2026"); expect(h).toContain("Hipoteca"); expect(h.startsWith("<!doctype html>")).toBe(true); });
});
