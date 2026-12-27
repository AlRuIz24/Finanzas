import { describe, it, expect } from "vitest";
import "fake-indexeddb/auto";
import { tienePremium, puedeAnadirCuenta, puedePonerPresupuesto } from "../src/premium";
import { PREMIUM_ACTIVO } from "../src/config";
import { leerImporte, escribirImporte, sueldoSegunNominas } from "../src/numeros";
import { capitalFuturo } from "../src/goals";
import { snapshotCompleto } from "../src/demo";
import { openStore } from "../src/store";

describe("premium", () => {
  it("con el cobro apagado todo está abierto", () => { expect(PREMIUM_ACTIVO).toBe(false); expect(tienePremium()).toBe(true); });
  it("candados", () => {
    expect(tienePremium({ activo: true, compra: false })).toBe(false); expect(tienePremium({ activo: true, compra: true })).toBe(true);
    expect(tienePremium({ activo: false, prueba: true })).toBe(false); expect(tienePremium({ activo: true, demo: true })).toBe(true);
  });
  it("topes: frenan lo nuevo, no lo que ya había", () => {
    expect(puedeAnadirCuenta(false, 1)).toBe(true); expect(puedeAnadirCuenta(false, 2)).toBe(false); expect(puedeAnadirCuenta(true, 9)).toBe(true);
    expect(puedePonerPresupuesto(false, 0, false)).toBe(true); expect(puedePonerPresupuesto(false, 1, false)).toBe(false); expect(puedePonerPresupuesto(false, 5, true)).toBe(true);
  });
});
describe("importes escritos a mano", () => {
  it("formato español", () => {
    for (const [t, n] of [["33.500", 33500], ["33500", 33500], ["33.500,50", 33500.5], ["33500.5", 33500.5], ["1 200 €", 1200], ["1.234.567", 1234567], ["0", 0], ["12,5", 12.5]] as const) expect(leerImporte(t)).toBe(n);
    for (const t of ["", "abc", "-5", "1.2.3"]) expect(leerImporte(t)).toBeNull();
    for (const n of [1200, 33500, 33500.5, 0]) expect(leerImporte(escribirImporte(n))).toBe(n);
  });
  it("sueldo según nóminas y capital futuro", async () => {
    expect(sueldoSegunNominas((await snapshotCompleto("2026-12-19")).txs)).toBe(25800); expect(sueldoSegunNominas([])).toBe(0);
    expect(capitalFuturo(1000, 12, 7)).toBeCloseTo(1070, 6); expect(capitalFuturo(1000, 24, 0)).toBe(1000);
  });
  it("se guardan y viajan en las copias", async () => {
    const a = await openStore("na"), b = await openStore("nb"); await a.saveSettings({ ...(await a.settings()), sueldoAnual: 30000, paraInvertir: 5000 });
    await b.merge(await a.snapshot()); const s = await b.settings(); expect([s.sueldoAnual, s.paraInvertir]).toEqual([30000, 5000]);
  });
});
