// Lectura de archivos de banco inventados (xlsx, xls y csv): los tres deben dar los mismos movimientos.
import { describe, it, expect } from "vitest";
import * as XLSX from "xlsx";
import { parseBankFile } from "../src/read";
import { cantidad, importe } from "../src/numeros";

const filas: [Date, string, number, number][] = [[new Date(2026, 11, 3), "MERCADONA MADRID", -1234.56, 8765.44], [new Date(2026, 11, 2), "NOMINA EMPRESA", 2150, 10000], [new Date(2026, 11, 1), "CAFÉ «LA PEÑA»", -2.3, 7850]];
const es = (n: number) => n.toLocaleString("de-DE", { minimumFractionDigits: 2 }), f = (d: Date) => `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
const hoja = (fechas: boolean) => { const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([["Últimos movimientos"], [], ["Fecha", "Concepto", "Importe", "Saldo"], ...filas.map(([d, c, a, s]) => [fechas ? d : f(d), c, a, s])]), "Hoja1"); return wb; };
const comprobar = (b: Uint8Array) => { const p = parseBankFile(b);
  expect(p.items.map(x => [x.date, x.concept, x.amount, x.balance]).sort()).toEqual([["2026-12-01", "CAFÉ «LA PEÑA»", -2.3, 7850], ["2026-12-02", "NOMINA EMPRESA", 2150, 10000], ["2026-12-03", "MERCADONA MADRID", -1234.56, 8765.44]]); };
describe("archivos de banco", () => {
  for (const tipo of ["xlsx", "biff8"] as const) for (const fechas of [true, false]) it(`${tipo} con fechas ${fechas ? "de Excel" : "en texto"}`, () => comprobar(new Uint8Array(XLSX.write(hoja(fechas), { type: "array", bookType: tipo }))));
  it("csv", () => comprobar(new TextEncoder().encode("Fecha;Concepto;Importe;Saldo\n" + filas.map(([d, c, a, s]) => [f(d), c, es(a), es(s)].join(";")).join("\n"))));
});
it("importes con punto de miles y signo", () => {
  expect([cantidad("1.500"), cantidad("-1.234,56"), cantidad("20,5"), cantidad("20.50"), cantidad("−3")]).toEqual([1500, -1234.56, 20.5, 20.5, -3]);
  expect(cantidad("abc")).toBeNaN(); expect(importe("")).toBe(0);
});
