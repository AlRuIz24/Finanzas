import { describe, it, expect } from "vitest";
import { allCategories, allRules, kindsOf, recategorize } from "../src/cats";
import { monthSummary, toTxs } from "../src/model";
import { invMonthGain, invPeriods } from "../src/finance";
import type { Account, Tx } from "../src/store";

const acc: Account = { id: 1, name: "A", kind: "cuenta", liquid: true };
const tx = (key: string, amount: number, category: string, concept = "x", date = "2025-03-10"): Tx => ({ key, accountId: 1, date, concept, amount, category });

describe("categorías y reglas propias", () => {
  const cfg = { cats: [["Mascotas", "gasto"] as [string, "gasto"], ["Supermercado", "gasto"] as [string, "gasto"]], rules: [{ keyword: "veterinario", category: "Mascotas" }, { keyword: "mercadona", category: "Compras" }] };
  it("suma tus categorías (sin repetir las de serie) y tus reglas van primero", () => {
    expect(allCategories(cfg).filter(([n]) => n === "Mascotas")).toHaveLength(1); expect(allCategories(cfg).filter(([n]) => n === "Supermercado")).toHaveLength(1);
    expect(kindsOf(cfg).Mascotas).toBe("gasto"); expect(allRules(cfg)[0]).toEqual({ keyword: "veterinario", category: "Mascotas" });
  });
  it("al importar se usan tus reglas por encima de las de la app", async () => {
    const t = await toTxs(acc, [{ date: "2025-03-01", concept: "Clinica VETERINARIO Sol", amount: -30, balance: null }, { date: "2025-03-02", concept: "MERCADONA 123", amount: -20, balance: null }], [], allRules(cfg));
    expect(t.map(x => x.category)).toEqual(["Mascotas", "Compras"]);
  });
  it("recategorizar: solo lo pendiente, o también lo ya categorizado si coincide una regla tuya", () => {
    const txs = [tx("a", -30, "Sin categoría", "veterinario sol"), tx("b", -30, "Otros gastos", "veterinario norte"), tx("c", -5, "Sin categoría", "cosa rara"), tx("mirror-z", -9, "Sin categoría", "veterinario")];
    expect(recategorize(txs, cfg, [], false).map(c => [c.key, c.to])).toEqual([["a", "Mascotas"]]);
    expect(recategorize(txs, cfg, [], true).map(c => [c.key, c.to])).toEqual([["a", "Mascotas"], ["b", "Mascotas"]]);
  });
  it("una categoría propia cuenta como gasto o ingreso en el resumen", () => {
    const txs = [tx("a", -30, "Mascotas"), tx("b", 100, "Extras")];
    const k = kindsOf({ cats: [["Mascotas", "gasto"], ["Extras", "ingreso"]] });
    const S = monthSummary(txs, [acc], "2025-03", k); expect(S.gasto).toBe(30); expect(S.ingresos).toBe(100);
  });
});

describe("gasto bruto o neto", () => {
  const txs = [tx("c", -80, "Restaurantes"), tx("b1", 20, "Restaurantes"), tx("b2", 20, "Restaurantes"), tx("b3", 20, "Restaurantes")];
  it("neto resta los Bizums que te devuelven; bruto no", () => {
    expect(monthSummary(txs, [acc], "2025-03").gasto).toBeCloseTo(20); expect(monthSummary(txs, [acc], "2025-03", undefined, true).gasto).toBeCloseTo(80);
    expect(monthSummary(txs, [acc], "2025-03", undefined, true).porCategoria).toEqual([["Restaurantes", 80]]);
  });
});

describe("ganancia de inversión del mes", () => {
  const vals = [{ date: "2025-01-31", value: 1000 }, { date: "2025-02-28", value: 1130 }, { date: "2025-03-31", value: 1250 }];
  const flows = [{ date: "2025-02-10", amount: 100, category: "Inversión (aportación)" }, { date: "2025-03-05", amount: 50, category: "Inversión (aportación)" }];
  it("valor nuevo − valor anterior − aportado entre medias", () => {
    expect(invMonthGain(vals, flows, "2025-02")).toBeCloseTo(30); expect(invMonthGain(vals, flows, "2025-03")).toBeCloseTo(70);
    expect(invMonthGain(vals, flows, "2025-04")).toBeNull(); expect(invMonthGain([vals[0]], flows, "2025-01")).toBeNull();
    expect(invPeriods(vals, flows).map(p => Math.round(p.g))).toEqual([30, 70]);
  });
});

import { esFestivos, holidaySet, cycleBounds, cardCycleTotal } from "../src/finance";
describe("festivos en el penúltimo día hábil", () => {
  it("festivos nacionales con Viernes Santo calculado", () => {
    expect(esFestivos(2024)).toContain("2024-03-29"); expect(esFestivos(2025)).toContain("2025-04-18"); expect(esFestivos(2026)).toContain("2026-04-03"); expect(esFestivos(2026)).toHaveLength(10);
  });
  it("un festivo cerca del cierre mueve el penúltimo día hábil; sin festivos queda como en Python", () => {
    expect(cycleBounds("habil", 2026, 12)[1]).toBe("2026-12-30");
    expect(cycleBounds("habil", 2026, 12, holidaySet([2026], ["2026-12-30"]))[1]).toBe("2026-12-29");
    expect(cycleBounds("habil", 2026, 12, holidaySet([2026], [], true))[1]).toBe("2026-12-30");     // 25 dic no afecta al cierre
  });
  it("Viernes Santo mueve el cierre de abril de 2026 si cae al final (y el nacional se puede apagar)", () => {
    const h = holidaySet([2026], [], true), sin = holidaySet([2026], [], false);
    expect([...sin]).toEqual([]); expect(h.has("2026-04-03")).toBe(true);
    // 3 abr 2026 es viernes: el penúltimo día hábil del mes anterior al ciclo de abril (marzo) no cambia, el de inicio de mes sí lo haría si fuese final
    expect(cycleBounds("habil", 2026, 4, h)[0]).toBe(cycleBounds("habil", 2026, 4)[0]);
  });
  it("el total de la tarjeta usa los festivos que se le pasen", () => {
    const card = { id: 9, name: "T", kind: "tarjeta" as const, liquid: false, cardCycle: "habil" as const };
    const t = (key: string, date: string, amount: number) => ({ key, accountId: 9, date, concept: "x", amount, category: "Compras" });
    const txs = [t("a", "2026-12-29", -10), t("b", "2026-11-30", -5)];
    expect(cardCycleTotal(card, txs, "2026-12").total).toBe(-15);                                   // ciclo 27 nov → 30 dic
    const c = cardCycleTotal(card, txs, "2026-12", holidaySet([2026], ["2026-12-30"]));            // con el 30 dic festivo el cierre pasa al 29: la compra del 29 ya es del ciclo siguiente
    expect(c.hasta).toBe("2026-12-29"); expect(c.total).toBe(-5);
  });
});

describe("gasto de la tarjeta por su ciclo", () => {
  const card = { id: 9, name: "Santander", kind: "tarjeta" as const, liquid: false, cardCycle: "habil" as const };
  const tx9 = (key: string, accountId: number, date: string, amount: number) => ({ key, accountId, date, concept: "x", amount, category: "Compras" });
  // Ciclo de diciembre 2026: 27 nov (incl.) → 30 dic (excl.)
  const txs = [tx9("a", 9, "2026-11-28", -40), tx9("b", 9, "2026-12-15", -10), tx9("c", 9, "2026-12-31", -7), tx9("d", 1, "2026-11-28", -1000), tx9("e", 1, "2026-12-10", -5)];
  it("sin ciclos (como antes) todo es por mes natural", () => { expect(monthSummary(txs, [acc, card], "2026-12").gasto).toBe(10 + 7 + 5); });
  it("con ciclos la tarjeta cuenta del 27 nov al 29 dic y la cuenta sigue por mes natural", () => {
    const S = monthSummary(txs, [acc, card], "2026-12", undefined, false, {});
    expect(S.gasto).toBe(40 + 10 + 5);                                  // tarjeta: 40 (28 nov) + 10; la cuenta: 5. El 31 dic y los 1000 de noviembre no entran
    expect(monthSummary(txs, [acc, card], "2027-01", undefined, false, {}).gasto).toBe(7);     // el 31 dic pasa al ciclo de enero
  });
  it("un festivo que mueve el cierre mueve la compra de ciclo", () => {
    const hol = holidaySet([2026], ["2026-12-30"], false), t2 = [tx9("z", 9, "2026-12-29", -20)];
    expect(monthSummary(t2, [card], "2026-12", undefined, false, { hol }).gasto).toBe(0);
    expect(monthSummary(t2, [card], "2027-01", undefined, false, { hol }).gasto).toBe(20);
  });
});

describe("detalle del gasto por categoría", () => {
  it("lista los movimientos de cada categoría y suman lo mismo que el total", () => {
    const acc = [{ id: 1, name: "C", kind: "cuenta", liquid: true } as Account];
    const t = (key: string, date: string, concept: string, amount: number, category: string) => ({ key, accountId: 1, date, concept, amount, category }) as Tx;
    const txs = [t("a", "2026-12-02", "Mercadona", -40, "Alimentación"), t("b", "2026-12-05", "Dia", -10, "Alimentación"), t("c", "2026-12-06", "Cine", -12, "Ocio"), t("d", "2026-11-30", "Otro mes", -99, "Ocio")];
    const S = monthSummary(txs, acc, "2026-12", { Alimentación: "gasto", Ocio: "gasto" });
    expect(S.detalle["Alimentación"].map(x => x.concept).sort()).toEqual(["Dia", "Mercadona"]);
    expect(S.detalle["Ocio"].length).toBe(1);
    for (const [c, v] of S.porCategoria) expect(-S.detalle[c].reduce((s, x) => s + x.amount, 0)).toBeCloseTo(v);
  });
});
