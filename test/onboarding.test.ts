import { describe, it, expect } from "vitest";
import "fake-indexeddb/auto";
import { snapshotDemo } from "../src/demo";
import { recordatorios } from "../src/recordatorios";
import { frasesMes } from "../src/TuMes";
import { detectarRecurrentes, detectarAvisos } from "../src/analisis";
import { monthSummary } from "../src/model";
import { kindsOf } from "../src/cats";
import { openStore } from "../src/store";

const HOY = "2026-12-19";
const DIA = 86400000;

describe("datos de ejemplo", () => {
  it("tiene cuentas, movimientos y categorías razonables", async () => {
    const s = await snapshotDemo(HOY);
    expect(s.accounts.length).toBe(3); expect(s.txs.length).toBeGreaterThan(80);
    expect(s.txs.every(t => t.date <= HOY)).toBe(true);
    expect(new Set(s.txs.map(t => t.key)).size).toBe(s.txs.length);
    const cat = (c: string) => s.txs.filter(t => t.concept.includes(c)).map(t => t.category);
    console.log("CATS", Object.fromEntries(["NOMINA", "ALQUILER", "IBERDROLA", "VODAFONE", "NETFLIX", "SPOTIFY", "BASIC-FIT", "TRASPASO", "INTERESES", "MERCADONA", "REPSOL", "TASCA", "FARMACIA", "ZARA", "YELMO", "UBER", "AMAZON", "MEDIA MARKT", "COMISION"].map(c => [c, [...new Set(cat(c))]])));
    const sin = s.txs.filter(t => t.category === "Sin categoría").map(t => t.concept);
    console.log("SIN CATEGORIA", [...new Set(sin)]);
    expect(sin.length).toBe(0);
  });
  it("genera recurrentes y avisos para enseñar", async () => {
    const s = await snapshotDemo(HOY), kind = new Map(s.accounts.map(a => [a.id, a.kind])), sinInv = s.txs.filter(t => kind.get(t.accountId) !== "inversion");
    const recs = detectarRecurrentes(sinInv, HOY, []), avisos = detectarAvisos(sinInv, HOY, recs, []);
    console.log("RECS", recs.map(r => `${r.name} ${r.amount} ${r.every} next ${r.next}`)); console.log("AVISOS", avisos.map(a => `${a.tipo}: ${a.titulo}`));
    expect(recs.length).toBeGreaterThanOrEqual(5);
    expect(avisos.length).toBeGreaterThanOrEqual(2); expect(avisos.length).toBeLessThanOrEqual(5);
    const sum = monthSummary(s.txs, s.accounts, HOY.slice(0, 7), kindsOf(s.settings!));
    console.log("MES", sum.gasto, sum.ingresos, sum.porCategoria.slice(0, 4));
    expect(sum.ingresos).toBeGreaterThan(2000);
  });
  it("se guarda en una base aparte y se puede reiniciar", async () => {
    const d = await openStore("finanzas-demo-test"), real = await openStore("finanzas-real-test");
    await real.saveAccount({ name: "Mía", kind: "cuenta", liquid: true });
    await d.replaceAll(await snapshotDemo(HOY)); await d.replaceAll(await snapshotDemo(HOY));
    expect((await d.accounts()).length).toBe(3); expect((await real.accounts()).length).toBe(1);
    expect((await d.txs()).length).toBeGreaterThan(80); expect((await real.txs()).length).toBe(0);
  });
});

describe("recordatorios", () => {
  const acc = [{ id: 1, name: "C", kind: "cuenta" as const, liquid: true }];
  const tx = (date: string) => ({ key: date, accountId: 1, date, concept: "X", amount: -1, category: "Otros gastos" });
  const AHORA = Date.parse("2026-12-19T12:00:00Z");
  it("sin movimientos no avisa de nada", () => expect(recordatorios({ hoy: HOY, txs: [], accs: acc, modo: "local", ahora: AHORA })).toEqual([]));
  it("avisa de importar solo pasados 10 días", () => {
    const f = (d: string) => recordatorios({ hoy: HOY, txs: [tx(d)], accs: acc, modo: "drive", ahora: AHORA }).map(r => r.id);
    expect(f("2026-12-10")).toEqual([]); expect(f("2026-12-05")).toEqual(["importar"]);
  });
  it("avisa de la copia si no hay ninguna o tiene más de 30 días, y no con Drive", () => {
    const g = (ultimaCopia?: number, modo: "local" | "drive" = "local") => recordatorios({ hoy: HOY, txs: [tx("2026-12-18")], accs: acc, modo, ultimaCopia, ahora: AHORA }).map(r => r.id);
    expect(g()).toEqual(["copia"]); expect(g(AHORA - 40 * DIA)).toEqual(["copia"]); expect(g(AHORA - 5 * DIA)).toEqual([]); expect(g(undefined, "drive")).toEqual([]);
  });
  it("«Más tarde» silencia el aviso", () => {
    const r = recordatorios({ hoy: HOY, txs: [tx("2026-12-18")], accs: acc, modo: "local", pospuestos: { copia: AHORA + DIA }, ahora: AHORA });
    expect(r).toEqual([]);
  });
});

describe("frases del mes", () => {
  const base = { ym: "2026-12", esActual: true, gasto: 900, ingresos: 2150, limite: 1800, diasQuedan: 13, porCategoria: [["Supermercado", 400], ["Restaurantes", 100]] as [string, number][], moneda: "EUR", recs: [], manuales: [], hoy: HOY };
  it("dentro del límite", () => { const f = frasesMes(base); expect(f[0]).toMatch(/🟢 Llevas gastado/); expect(f[0]).toMatch(/Te quedan/); expect(f[1]).toMatch(/Supermercado/); expect(f[1]).toMatch(/44 %/); });
  it("pasado del límite", () => expect(frasesMes({ ...base, gasto: 2000 })[0]).toMatch(/🔴 Te has pasado/));
  it("mes pasado: ahorro", () => expect(frasesMes({ ...base, esActual: false })[0]).toMatch(/ahorraste/));
  it("sin datos no hay frases", () => expect(frasesMes({ ...base, gasto: 0, ingresos: 0, porCategoria: [] }).length).toBe(1));
  it("próximo pago fijo", () => {
    const rec = { key: "n", name: "Netflix", amount: 15.49, every: "mensual" as const, days: 30, last: "2026-11-21", next: "2026-12-21", count: 3, accountId: 1, category: "Suscripciones", ingreso: false } as any;
    expect(frasesMes({ ...base, recs: [rec] }).join("\n")).toMatch(/Próximo pago fijo: Netflix .*en 2 días/);
  });
});
