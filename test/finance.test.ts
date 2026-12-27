import { it, expect } from "vitest";
import { readFileSync } from "fs";
import { cycleBounds, cycleOf, cycleTable, investSummary, investBalance, cardMirrors } from "../src/finance";
const ref = JSON.parse(readFileSync(`${process.env.REF_DIR ?? "test/reference"}/finance.json`, "utf8").replace(/\bNaN\b/g, "null"));
it("cycle_bounds igual que Python", () => { for (const [mo, y, m, a, b] of ref.bounds) expect(cycleBounds(mo, y, m)).toEqual([a, b]); });
it("cycle_of igual que Python", () => { for (const [mo, d, a, b, l] of ref.cycle_of) expect(cycleOf(mo, d)).toEqual([a, b, l]); });
it("tabla de ciclos igual que Python", () => { for (const t of ref.table) expect(cycleTable(t.tx, t.mode, 6, t.today)).toEqual(t.out); });
it("inversión igual que Python", () => {
  for (const c of ref.invest) {
    const vals = c.vals.map(([date, value]: [string, number]) => ({ date, value }));
    const s = investSummary(vals, c.flows), r = c.summary;
    for (const k of ["aportado", "n", "primera_aport", "ultima_aport", "valor", "fecha_valor", "v0", "fecha_v0", "ganancia_total", "rent_total", "ganancia_conocida", "rent_conocida"])
      typeof r[k] === "number" ? expect((s as any)[k]).toBeCloseTo(r[k], 6) : expect((s as any)[k]).toBe(r[k]);
    if (c.serie) expect(s.serie.map(x => [x.fecha, x.Valor === null ? null : +x.Valor.toFixed(6), +x.Aportado.toFixed(6)])).toEqual(c.serie.map((x: any) => [x.fecha, x.Valor, x.Aportado]));
    for (const h of [null, "2026-03-15", "2026-12-31"]) { const b = investBalance(vals, c.flows, h ?? undefined), rb = c.balance[String(h)] ?? c.balance["None"]; expect(b[0]).toBeCloseTo(rb[0], 6); expect(b[1]).toBeCloseTo(rb[1], 6); expect(b[2]).toBe(rb[2]); }
  }
});
it("pagos de tarjeta: espejo, sin duplicar y se retira si llega el real", () => {
  const accs: any[] = [{ id: 1, name: "Santander cuenta", kind: "cuenta", liquid: true }, { id: 2, name: "Santander tarjeta", kind: "tarjeta", liquid: true }];
  const base = [{ key: "a", accountId: 1, date: "2026-11-30", concept: "Liquidación de las tarjetas de crédito", amount: -146.19, category: "x" }];
  let r = cardMirrors(accs, base); expect(r.add.length).toBe(1); expect(r.add[0].amount).toBe(146.19); expect(r.add[0].accountId).toBe(2);
  const withM = [...base, r.add[0]]; r = cardMirrors(accs, withM); expect(r.add.length).toBe(0); expect(r.remove).toEqual([]);
  const real = [...withM, { key: "r", accountId: 2, date: "2026-11-29", concept: "Pago", amount: 146.19, category: "x" }];
  expect(cardMirrors(accs, real).remove).toEqual(["mirror-a"]);
});
