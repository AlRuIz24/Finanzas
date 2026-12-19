import { describe, it, expect } from "vitest";
import { sugerirPresupuestos, estadoPresupuesto, detectarRecurrentes, claveConcepto, proxima, addMonths, proximosPagos, prever, gastoVariableDiario, detectarAvisos, costeAnual, costeMensual } from "../src/analisis";
import type { Tx } from "../src/store";

let n = 0;
const tx = (date: string, concept: string, amount: number, category = "Otros gastos", accountId = 1): Tx => ({ key: "k" + ++n, accountId, date, concept, amount, category });
const meses = (conc: string, imp: number, dia: number, desde: [number, number], cuantos: number, cat?: string) =>
  Array.from({ length: cuantos }, (_, i) => { const t = desde[0] * 12 + desde[1] - 1 + i; return tx(`${Math.floor(t / 12)}-${String(t % 12 + 1).padStart(2, "0")}-${String(dia).padStart(2, "0")}`, conc, imp, cat); });
const HOY = "2026-12-19";

describe("presupuestos", () => {
  it("sugiere la media redondeada hacia arriba a múltiplos de 5 y descarta lo pequeño", () => {
    const s = sugerirPresupuestos([[["Super", 400], ["Cine", 4]], [["Super", 430], ["Cine", 3]], [["Super", 372]]]);
    expect(s).toEqual({ Super: 405 });
    expect(sugerirPresupuestos([])).toEqual({});
  });
  it("semáforo", () => {
    expect(estadoPresupuesto(50, 100).icon).toBe("🟢"); expect(estadoPresupuesto(90, 100).icon).toBe("🟠");
    expect(estadoPresupuesto(120, 100)).toMatchObject({ icon: "🔴", resto: -20 }); expect(estadoPresupuesto(5, 0).pct).toBe(0);
  });
});

describe("fechas", () => {
  it("addMonths respeta fin de mes", () => { expect(addMonths("2026-01-31", 1)).toBe("2026-02-28"); expect(addMonths("2026-11-15", 3)).toBe("2027-02-15"); expect(addMonths("2026-12-05", 1, 31)).toBe("2027-01-31"); });
  it("próxima fecha", () => {
    expect(proxima("2026-11-20", "mensual", HOY)).toBe("2026-12-20");
    expect(proxima("2026-11-17", "mensual", HOY)).toBe("2026-12-19"); // 2 días de retraso: se da por hoy
    expect(proxima("2026-11-10", "mensual", HOY)).toBe("2027-01-10");
    expect(proxima("2026-12-15", "semanal", HOY)).toBe("2026-12-22");
  });
});

describe("recurrentes", () => {
  const base = [...meses("NETFLIX.COM 4412", -12.99, 5, [2026, 6], 7), ...meses("Nomina EMPRESA SA", 2000, 28, [2026, 6], 6, "Nómina e ingresos"), ...meses("Gimnasio Basic Fit", -29.99, 10, [2026, 6], 6),
    tx("2025-11-20", "Seguro hogar MAPFRE", -240), tx("2026-11-20", "Seguro hogar MAPFRE", -246),
    tx("2026-12-01", "Mercadona 123", -40), tx("2026-11-20", "Mercadona 456", -35), tx("2026-09-03", "Cine Yelmo", -9)];
  it("detecta mensuales, anuales e ingresos y deja fuera lo suelto", () => {
    const r = detectarRecurrentes(base, HOY), por = Object.fromEntries(r.map(x => [x.key, x]));
    expect(Object.keys(por).length).toBe(4);
    const nf = r.find(x => x.name.startsWith("NETFLIX"))!, nom = r.find(x => x.name.startsWith("Nomina"))!, seg = r.find(x => x.name.startsWith("Seguro"))!;
    expect(nf).toMatchObject({ every: "mensual", amount: 12.99, ingreso: false, next: "2027-01-05" });
    expect(nom).toMatchObject({ every: "mensual", amount: 2000, ingreso: true });
    expect(seg.every).toBe("anual"); expect(costeAnual(seg)).toBeCloseTo(246, 0);
    expect(costeMensual(nf)).toBeCloseTo(12.99, 1);
    expect(r.some(x => x.name.startsWith("Mercadona") || x.name.startsWith("Cine"))).toBe(false);
  });
  it("respeta las ignoradas y no proyecta lo dado de baja", () => {
    expect(detectarRecurrentes(base, HOY, [claveConcepto("NETFLIX.COM 4412")]).some(x => x.name.startsWith("NETFLIX"))).toBe(false);
    expect(detectarRecurrentes(meses("Spotify", -10, 3, [2025, 1], 5), HOY).length).toBe(0);
  });
  it("avisa de la subida de precio", () => {
    const t = [...meses("HBO MAX", -8.99, 7, [2026, 7], 4), tx("2026-11-07", "HBO MAX", -10.99)].filter((_, i) => i !== 3);
    const r = detectarRecurrentes([...meses("HBO MAX", -8.99, 7, [2026, 7], 3), tx("2026-10-07", "HBO MAX", -10.99), tx("2026-11-07", "HBO MAX", -10.99)], HOY);
    expect(r[0].subida).toMatchObject({ de: 8.99, a: 10.99, fecha: "2026-10-07" }); expect(t.length).toBe(4);
  });
});

describe("previsión", () => {
  const recs = detectarRecurrentes([...meses("NETFLIX.COM", -12.99, 25, [2026, 6], 6), ...meses("Nomina EMPRESA", 2000, 28, [2026, 6], 6)], HOY);
  it("lista los próximos pagos en orden, incluyendo los manuales", () => {
    const ev = proximosPagos(recs, [{ id: "a", name: "Alquiler", amount: -700, day: 1, every: 1 }, { id: "b", name: "IBI", amount: -300, day: 15, every: 12, mes: 3 }], HOY, "2027-03-31");
    expect(ev.filter(e => e.name === "Alquiler").map(e => e.date)).toEqual(["2027-01-01", "2027-02-01", "2027-03-01"]);
    expect(ev.filter(e => e.name === "IBI").map(e => e.date)).toEqual(["2027-03-15"]);
    expect(ev.filter(e => e.name === "NETFLIX.COM").map(e => e.date)).toEqual(["2026-12-25", "2027-01-25", "2027-02-25", "2027-03-25"]);
    expect([...ev].sort((a, b) => a.date.localeCompare(b.date))).toEqual(ev);
  });
  it("saldo previsto día a día", () => {
    const f = prever(1000, HOY, 10, [{ date: "2026-12-21", name: "x", amount: -100 }, { date: "2026-12-29", name: "y", amount: 500 }], 10);
    expect(f[0]).toEqual({ fecha: HOY, saldo: 1000 }); expect(f[2].saldo).toBe(1000 - 100 - 20); expect(f[10]).toEqual({ fecha: "2026-12-29", saldo: 1000 - 100 + 500 - 100 });
  });
  it("gasto variable diario deja fuera lo recurrente", () => {
    const t = [...meses("NETFLIX.COM", -12.99, 25, [2026, 6], 6), tx("2026-12-01", "Mercadona", -90), tx("2026-11-10", "Zara", -90), tx("2026-06-25", "Antiguo", -9999)];
    const g = gastoVariableDiario(t, HOY, detectarRecurrentes(t, HOY), x => x.amount < 0, 90);
    expect(g).toBeCloseTo(180 / 90, 1);
  });
});

describe("avisos", () => {
  const irregular = (conc: string, imp: number, dias: number[]) => dias.map((d, i) => tx(`2026-${String(i + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`, conc, imp));
  const hist = [...irregular("Gasolinera REPSOL", -50, [3, 21, 9, 27, 2, 16, 28, 11]), ...meses("Mercadona", -60, 5, [2026, 1], 10, "Supermercado")];
  it("duplicado, importe inusual, comisión nueva", () => {
    const t = [...hist, tx("2026-12-10", "Amazon pedido 1", -35.5), tx("2026-12-10", "Amazon pedido 2", -35.5), tx("2026-12-12", "Gasolinera REPSOL", -140), tx("2026-12-15", "Comision mantenimiento cuenta", -5)];
    const a = detectarAvisos(t, HOY, detectarRecurrentes(t, HOY)), tipos = a.map(x => x.tipo).sort();
    expect(tipos).toEqual(["comision", "duplicado", "inusual"]);
    expect(detectarAvisos(t, HOY, [], a.map(x => x.id))).toEqual([]);
  });
  it("no avisa de lo normal ni de lo antiguo", () => {
    const t = [...hist, tx("2026-12-12", "Gasolinera REPSOL", -55), tx("2026-06-01", "Compra gigante", -900), tx("2026-06-01", "Compra gigante", -900)];
    expect(detectarAvisos(t, HOY, [])).toEqual([]);
  });
  it("sube de precio una suscripción", () => {
    const t = [...meses("HBO MAX", -8.99, 7, [2026, 7], 4), tx("2026-11-07", "HBO MAX", -10.99), tx("2026-12-07", "HBO MAX", -10.99)];
    const a = detectarAvisos(t, HOY, detectarRecurrentes(t, HOY)); expect(a.map(x => x.tipo)).toContain("subida");
  });
});
