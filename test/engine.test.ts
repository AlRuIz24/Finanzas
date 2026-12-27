import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { parseBankFile } from "../src/read";
import { autoCategory } from "../src/categorize";
const REF = process.env.REF_DIR ?? "test/reference", DIR = process.env.BANK_DIR!;
// Usa extractos reales, que no están en el repositorio: sin BANK_DIR se salta.
const files: Record<string, string> = !DIR ? {} : {
  santander_cuenta: "9e8e4f33-santander_cuenta.xls", santander_tarjeta: "a56dba79-santander_tarjeta.xls",
  myinvestor: "a8358d6b-myinvestor.csv", bankinter: "bc874789-bankinter.xlsx", bbva: "d824c95c-bbva.xlsx" };
const defaults = JSON.parse(readFileSync(`${REF}/defaults.json`, "utf8"));
const rules = defaults.rules_priority.map(([keyword, category]: string[]) => ({ keyword, category }));
it.skipIf(!!DIR)("extractos reales: falta BANK_DIR, se salta", () => {});
for (const [key, f] of Object.entries(files)) {
  describe(key, () => {
    const ref = JSON.parse(readFileSync(`${REF}/${key}.json`, "utf8"));
    const got = parseBankFile(new Uint8Array(readFileSync(`${DIR}/${f}`)));
    it("cabecera y mapeo", () => { expect(got.hdr).toBe(ref.hdr); expect(got.map).toEqual(ref.map); expect(got.rows.length).toBe(ref.nrows); });
    it("movimientos idénticos", () => {
      expect(got.items.length).toBe(ref.items.length);
      got.items.forEach((x, i) => { const r = ref.items[i];
        expect({ d: x.date, c: x.concept, a: x.amount, b: x.balance }).toEqual({ d: r.date, c: r.concept, a: r.amount, b: r.balance }); });
    });
    it("último saldo", () => { expect(got.lastBalance).toEqual(ref.last_balance); });
    it("categorías (sin y con nombre propio)", () => {
      got.items.forEach((x, i) => { const r = ref.items[i];
        expect(autoCategory(x.concept, x.amount, rules, [])).toBe(r.cat);
        expect(autoCategory(x.concept, x.amount, rules, ["Alba Ruiz Izquierdo"])).toBe(r.cat_own); });
    });
  });
}
