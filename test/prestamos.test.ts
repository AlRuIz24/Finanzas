import { describe, it, expect } from "vitest";
import { cuadro, pmt, resumenPrestamo, ahorroAmortizar, deudaEn, type Prestamo } from "../src/prestamos";

const P: Prestamo = { id: "h", name: "Hipoteca", principal: 100000, rate: 3, months: 240, start: "2020-01-15" };
describe("préstamos", () => {
  it("cuota francesa conocida y el cuadro termina en 0", () => {
    expect(pmt(100000, 0.03 / 12, 240)).toBeCloseTo(554.6, 1);
    const c = cuadro(P); expect(c.length).toBe(240); expect(c[0].cuota).toBeCloseTo(554.6, 1); expect(c[0].interes).toBeCloseTo(250, 1); expect(c[239].saldo).toBe(0);
    expect(c.reduce((s, x) => s + x.capital, 0)).toBeCloseTo(100000, 0);
    expect(c[0].date).toBe("2020-02-15"); expect(c[239].date).toBe("2040-01-15");
  });
  it("sin intereses reparte a partes iguales", () => { const c = cuadro({ ...P, rate: 0, principal: 1200, months: 12 }); expect(c.every(x => x.cuota === 100)).toBe(true); expect(c.length).toBe(12); });
  it("resumen a una fecha", () => {
    const r = resumenPrestamo(P, "2026-12-19"); expect(r.pagadas).toBe(83); expect(r.total).toBe(240);
    expect(r.saldo).toBeGreaterThan(70000); expect(r.saldo).toBeLessThan(80000); expect(r.pctAmortizado).toBeGreaterThan(20);
    expect(r.interesesPagados + r.interesesRestantes).toBeCloseTo(cuadro(P).reduce((s, x) => s + x.interes, 0), 0); expect(r.proxima?.date).toBe("2027-01-15");
  });
  it("amortizar acorta el plazo o baja la cuota y ahorra intereses", () => {
    const pl = ahorroAmortizar(P, 10000, "2026-12-19", "plazo"), cu = ahorroAmortizar(P, 10000, "2026-12-19", "cuota");
    expect(pl.mesesMenos).toBeGreaterThan(10); expect(pl.cuotaNueva).toBeCloseTo(pl.cuotaAntes, 1); expect(pl.interesesAhorrados).toBeGreaterThan(2000);
    expect(cu.mesesMenos).toBe(0); expect(cu.cuotaNueva).toBeLessThan(cu.cuotaAntes); expect(cu.interesesAhorrados).toBeGreaterThan(0); expect(pl.interesesAhorrados).toBeGreaterThan(cu.interesesAhorrados);
    expect(ahorroAmortizar(P, 0, "2026-12-19", "plazo").interesesAhorrados).toBe(0);
  });
  it("una amortización ya hecha y una revisión de tipo se reflejan", () => {
    const con: Prestamo = { ...P, extras: [{ date: "2023-06-01", amount: 20000, modo: "plazo" }] }, sin = cuadro(P), c2 = cuadro(con);
    expect(c2.length).toBeLessThan(sin.length); expect(deudaEn(con, "2023-07-01")).toBeLessThan(deudaEn(P, "2023-07-01") - 19000);
    const rev = cuadro({ ...P, revisiones: [{ date: "2024-01-01", rate: 5 }] }); expect(rev[0].cuota).toBeCloseTo(554.6, 1); expect(rev.find(x => x.date > "2024-02-01")!.cuota).toBeGreaterThan(600); expect(rev[rev.length - 1].saldo).toBe(0);
  });
  it("deuda en cualquier fecha", () => { expect(deudaEn(P, "2019-12-01")).toBe(0); expect(deudaEn(P, "2020-01-15")).toBe(100000); expect(deudaEn(P, "2041-01-01")).toBe(0); });
});

import { patrimonioSerie } from "../src/patrimonio";
import { Fx } from "../src/fx";
describe("patrimonio con préstamo", () => {
  it("resta la deuda y suma el valor del bien", () => {
    const p: Prestamo = { ...P, valor: 150000 }, fx = new Fx({ series: {} }, {}) as never;
    const [a, b] = patrimonioSerie([], [], {}, [p], fx, "EUR", ["2019-12-01", "2026-12-19"]);
    expect(a).toMatchObject({ deudas: 0, bienes: 0, neto: 0 });
    expect(b.bienes).toBe(150000); expect(b.deudas).toBeGreaterThan(70000); expect(b.neto).toBeCloseTo(150000 - b.deudas, 2);
  });
});
