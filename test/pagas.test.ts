import { it, expect } from "vitest";
import { sueldoSegunNominas } from "../src/numeros";
import { evalBonuses } from "../src/bonus";
import type { Account, Tx } from "../src/store";
const n = (m: string, amount: number): Tx => ({ key: m + amount, accountId: 1, date: `2026-${m}-28`, concept: "NOMINA", amount, category: "Nómina e ingresos" });
const txs = [n("08", 1800), n("09", 1800), n("10", 1800), n("11", 1800), n("12", 1800), { ...n("12", 1700), key: "extra" }];
const cta = (pagas?: number): Account => ({ id: 1, name: "B", kind: "cuenta", liquid: true, bonuses: [{ name: "S", kind: "sueldo", threshold: 24000, amount: 10, pagas }] });
it("12 o 14 pagas: el mes de la extra no infla el sueldo", () => { expect(sueldoSegunNominas(txs)).toBe(21600); expect(sueldoSegunNominas(txs, 14)).toBe(25200); });
it("la bonificación por sueldo usa tus pagas, salvo que se fijen a mano", () => {
  const ok = (a: Account, ym: string, p?: number) => evalBonuses(a, txs, ym, "2026-12-31", p)[0];
  expect(ok(cta(), "2026-11").cumple).toBe(false); expect(ok(cta(), "2026-11", 14).cumple).toBe(true); expect(ok(cta(12), "2026-11", 14).cumple).toBe(false);
  expect(ok(cta(), "2026-12").cumple).toBe(false); expect(ok(cta(), "2026-12", 14).detalle).toContain("25.200");
});
