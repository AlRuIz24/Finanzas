import { describe, it, expect } from "vitest";
import { cuotaMensual, mesesParaLlegar, valorFuturo, racha, repartir, mesesHasta, insignia } from "../src/goals";

describe("metas", () => {
  it("sin rentabilidad: lo que falta entre los meses", () => {
    expect(cuotaMensual(12000, 2000, 10)).toBeCloseTo(1000);
    expect(cuotaMensual(1000, 1500, 5)).toBe(0);
    expect(cuotaMensual(1000, 0, 0)).toBe(1000);
  });
  it("con rentabilidad pide menos, y aportar esa cuota llega justo a la meta", () => {
    const c = cuotaMensual(12000, 2000, 24, 5), c0 = cuotaMensual(12000, 2000, 24, 0);
    expect(c).toBeLessThan(c0);
    const r = Math.pow(1.05, 1 / 12) - 1; let v = 2000; for (let i = 0; i < 24; i++) v = v * (1 + r) + c;
    expect(v).toBeCloseTo(12000, 4);
    expect(valorFuturo(c, 24, 5) + 2000 * Math.pow(1 + r, 24)).toBeCloseTo(12000, 4);
  });
  it("meses para llegar", () => {
    expect(mesesParaLlegar(10000, 0, 500)).toBe(20);
    expect(mesesParaLlegar(10000, 0, 0)).toBe(Infinity);
    expect(mesesParaLlegar(10000, 10000, 0)).toBe(0);
    const n = mesesParaLlegar(12000, 2000, 400, 4); expect(n).toBeLessThan(mesesParaLlegar(12000, 2000, 400, 0));
    expect(mesesParaLlegar(5000, 1000, 0, 3)).toBeGreaterThan(0); // solo con la rentabilidad
  });
  it("meses hasta una fecha", () => {
    expect(mesesHasta("2027-12-19", "2026-12-19")).toBe(12);
    expect(mesesHasta("2026-12-01", "2026-12-19")).toBe(0);
    expect(mesesHasta("2026-12-20", "2026-12-19")).toBe(1);
  });
  it("racha e insignias", () => {
    expect(racha([100, 500, 600, 700], 500)).toBe(3);
    expect(racha([700, 100], 500)).toBe(0);
    expect(racha([700], 0)).toBe(0);
    expect([0, 30, 60, 80, 100].map(insignia)).toEqual(["🌱", "🥉", "🥈", "🥇", "🏆"]);
  });
  it("reparto cuadra al céntimo", () => {
    const r = repartir(100, [{ name: "a", pct: 33.33 }, { name: "b", pct: 33.33 }, { name: "c", pct: 33.34 }]);
    expect(r.reduce((a, b) => a + b, 0)).toBeCloseTo(100, 9);
    expect(repartir(1000, [{ name: "a", pct: 70 }, { name: "b", pct: 30 }])).toEqual([700, 300]);
    expect(repartir(1000, [{ name: "a", pct: 0 }])).toEqual([0]);
  });
});
