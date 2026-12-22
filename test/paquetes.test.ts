import { describe, it, expect } from "vitest";
import { allRules, recategorize } from "../src/cats";
import { autoCategory } from "../src/categorize";
import { CATEGORIES, RULES } from "../src/defaults";
import { ES_AMPLIADA, ES_PRIORIDAD, PAQUETES } from "../src/paquetes";
import { norm, SIN_CAT } from "../src/text";
import type { Tx } from "../src/store";

const cat = (concepto: string, paises?: string[], amount = -10) => autoCategory(concepto, amount, allRules({ paises }), []);
const nombres = new Set(CATEGORIES.map(c => c[0]));
const todas = [...ES_PRIORIDAD, ...ES_AMPLIADA, ...PAQUETES.flatMap(p => p.reglas)];

describe("paquetes de reglas", () => {
  it("todas las reglas apuntan a categorías que existen", () => {
    expect(todas.filter(x => !nombres.has(x.category)).map(x => x.keyword)).toEqual([]);
  });
  it("ninguna palabra es demasiado corta ni está vacía", () => {
    expect(todas.filter(x => norm(x.keyword).trim().length < 3).map(x => x.keyword)).toEqual([]);
  });
  it("no cambia nada de lo que ya clasificaban las reglas de serie", () => {
    for (const x of RULES) expect(autoCategory(`COMPRA ${x.keyword.toUpperCase()} 123`, -5, allRules({}), [])).toBe(autoCategory(`COMPRA ${x.keyword.toUpperCase()} 123`, -5, RULES, []));
  });
  it("España ampliada", () => {
    expect(cat("COMPRA ALIMERKA 0123")).toBe("Supermercado");
    expect(cat("RECIBO REPSOL ELECTRICIDAD Y GAS")).toBe("Vivienda y suministros");
    expect(cat("COMPRA REPSOL ESTACION 12")).toBe("Transporte");
    expect(cat("RECIBO MOVISTAR PLUS")).toBe("Suscripciones");
    expect(cat("RECIBO MOVISTAR FIBRA")).toBe("Vivienda y suministros");
    expect(cat("CUOTA HIPOTECA 12/2026")).toBe("Vivienda y suministros");
    expect(cat("CARNICERIA LA PLAZA")).toBe("Supermercado");
    expect(cat("DEGIRO APORTACION")).toBe("Inversión (aportación)");
  });
  it("Reino Unido solo si está activado", () => {
    expect(cat("TESCO STORES 3214 LONDON")).toBe(SIN_CAT);
    expect(cat("TESCO STORES 3214 LONDON", ["gb"])).toBe("Supermercado");
    expect(cat("TFL TRAVEL CH", ["gb"])).toBe("Transporte");
    expect(cat("PRET A MANGER 123", ["gb"])).toBe("Restaurantes");
    expect(cat("BOOTS 1234 LONDON", ["gb"])).toBe("Salud");
    expect(cat("COUNCIL TAX LB CAMDEN", ["gb"])).toBe("Vivienda y suministros");
    expect(cat("MONTHLY ACCOUNT FEE", ["gb"])).toBe("Comisiones");
  });
  it("no confunde palabras parecidas", () => {
    for (const c of ["PRETTY LITTLE THING", "COSTA RICA VIAJE", "ITSUPPORT LTD", "WORKSHOP BARCELONA", "SEPELIO FLORES", "AVIACION CIVIL", "TUITION FEES"]) expect(cat(c, ["gb"])).toBe(SIN_CAT);
  });
  it("al activar un país se pueden recategorizar los movimientos sin categoría", () => {
    const t = { key: "a", accountId: "x", date: "2026-01-02", concept: "TESCO EXPRESS 99", amount: -8, category: SIN_CAT } as unknown as Tx;
    expect(recategorize([t], {}, [], false)).toEqual([]);
    expect(recategorize([t], { paises: ["gb"] }, [], false).map(c => c.to)).toEqual(["Supermercado"]);
  });
});
