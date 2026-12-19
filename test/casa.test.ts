import { describe, it, expect } from "vitest";
import { partesDe, saldos, sugerirPagos, fusionar, leerCasa, escribirCasa, resumenMes, type Casa, type Gasto } from "../src/casa";

const g = (id: string, amount: number, pagador: string, extra: Partial<Gasto> = {}): Gasto => ({ id, date: "2026-12-05", concept: id, amount, pagador, reparto: "igual", participantes: ["Ana", "Luis", "Eva"], u: 1, ...extra });
const casa = (gastos: Gasto[], pagos: Casa["pagos"] = []): Casa => ({ personas: ["Ana", "Luis", "Eva"], gastos, pagos });

describe("gastos compartidos", () => {
  it("reparto a partes iguales cuadra al céntimo", () => {
    const p = partesDe(g("a", 100, "Ana")); expect(Object.values(p).reduce((s, v) => s + v, 0)).toBeCloseTo(100, 9); expect(p.Luis).toBe(33.33); expect(p.Ana).toBe(33.34);
  });
  it("porcentajes e importes", () => {
    expect(partesDe(g("a", 200, "Ana", { reparto: "pct", partes: { Ana: 50, Luis: 30, Eva: 20 } }))).toEqual({ Ana: 100, Luis: 60, Eva: 40 });
    expect(partesDe(g("a", 90, "Ana", { reparto: "importes", partes: { Ana: 30, Luis: 60 } }))).toEqual({ Ana: 30, Luis: 60 });
  });
  it("saldos: positivo le deben, negativo debe; la suma es 0", () => {
    const n = saldos(casa([g("a", 90, "Ana"), g("b", 30, "Luis")])); expect(n).toEqual({ Ana: 50, Luis: -10, Eva: -40 }); expect(Object.values(n).reduce((s, v) => s + v, 0)).toBeCloseTo(0, 9);
  });
  it("los pagos registrados y los borrados se tienen en cuenta", () => {
    const c = casa([g("a", 90, "Ana"), g("x", 999, "Luis", { borrado: true })], [{ id: "p", date: "2026-12-06", de: "Eva", a: "Ana", amount: 30, u: 1 }]);
    expect(saldos(c)).toEqual({ Ana: 30, Luis: -30, Eva: 0 });
  });
  it("sugiere el mínimo de pagos y deja todo a cero", () => {
    const n = saldos(casa([g("a", 90, "Ana"), g("b", 30, "Luis")])), s = sugerirPagos(n);
    expect(s).toEqual([{ de: "Eva", a: "Ana", amount: 40 }, { de: "Luis", a: "Ana", amount: 10 }]);
    const c = casa([g("a", 90, "Ana"), g("b", 30, "Luis")], s.map((x, i) => ({ id: "p" + i, date: "2026-12-07", ...x, u: 1 })));
    expect(Object.values(saldos(c)).every(v => Math.abs(v) < 0.01)).toBe(true);
  });
  it("fusiona dos copias sin duplicar y gana lo más reciente (también los borrados)", () => {
    const a = casa([g("a", 90, "Ana"), g("b", 30, "Luis")]), b: Casa = { personas: ["Ana", "Luis", "Eva", "Pepe"], gastos: [g("a", 90, "Ana"), g("b", 30, "Luis", { borrado: true, u: 5 }), g("c", 12, "Eva")], pagos: [] };
    const r = fusionar(a, b); expect(r.casa.gastos.map(x => x.id).sort()).toEqual(["a", "b", "c"]); expect(r.nuevos).toBe(1); expect(r.cambiados).toBe(1);
    expect(r.casa.gastos.find(x => x.id === "b")!.borrado).toBe(true); expect(r.casa.personas).toContain("Pepe");
    expect(fusionar(r.casa, b)).toMatchObject({ nuevos: 0, cambiados: 0 });
  });
  it("archivo: ida y vuelta y rechazo de basura", () => {
    const c = casa([g("a", 90, "Ana")]); expect(leerCasa(escribirCasa(c))).toEqual({ personas: c.personas, gastos: c.gastos, pagos: [] });
    expect(leerCasa("hola")).toBeNull(); expect(leerCasa('{"tipo":"otra"}')).toBeNull(); expect(leerCasa('{"tipo":"casa","casa":{"personas":[],"gastos":[{"x":1}],"pagos":[]}}')!.gastos).toEqual([]);
  });
  it("resumen del mes", () => {
    const r = resumenMes(casa([g("a", 90, "Ana"), g("b", 30, "Luis", { date: "2026-11-30" })]), "2026-12"); expect(r).toEqual({ total: 90, pagado: { Ana: 90 }, parte: { Ana: 30, Luis: 30, Eva: 30 } });
  });
});
