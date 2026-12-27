import { it, expect } from "vitest";
import { BANCOS, bancoDe, colorDe, contraste, tintaSobre, tipoDe } from "../src/bancos";
it("reconoce el banco por el nombre", () => {
  for (const [n, b] of [["Santander", "Santander"], ["Tarjeta Santander", "Santander"], ["Cuenta BBVA nómina", "BBVA"], ["Openbank", "Openbank"], ["ING", "ING"], ["My Investor", "MyInvestor"]] as const) expect(bancoDe(n)?.nombre).toBe(b);
  for (const n of ["Ingresos", "Evolución", "Trading", "Cuenta ahorro"]) expect(bancoDe(n)).toBeUndefined();
});
it("color a mano, por banco o estable, y siempre legible", () => {
  expect(colorDe({ name: "BBVA", kind: "cuenta", color: "#123456" })).toBe("#123456"); expect(colorDe({ name: "Casa", kind: "cuenta" })).toBe(colorDe({ name: "Casa", kind: "tarjeta" }));
  for (const b of BANCOS) expect(contraste(b.color, tintaSobre(b.color)), b.nombre).toBeGreaterThanOrEqual(4);
});
it("tipo", () => { expect([tipoDe({ kind: "cuenta" }), tipoDe({ kind: "tarjeta" }), tipoDe({ kind: "tarjeta", debito: true }), tipoDe({ kind: "inversion" })].map(x => x.texto)).toEqual(["Cuenta", "Tarjeta de crédito", "Tarjeta de débito", "Inversión"]); });
