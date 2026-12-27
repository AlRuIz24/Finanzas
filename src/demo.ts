// Datos de ejemplo para probar la app sin importar nada. Se guardan en una base de datos APARTE (nunca tocan tus datos reales).
import type { Account, Settings, Snapshot, Tx } from "./store";
import { toTxs } from "./model";
import { RULES } from "./defaults";

export const DEMO_DB = "finanzas-demo";

const addDays = (s: string, n: number) => { const d = new Date(s + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const addMonthsDay = (hoy: string, m: number, dia: number) => { const [y, mo] = hoy.split("-").map(Number), t = y * 12 + mo - 1 + m, yy = Math.floor(t / 12), mm = t % 12, dim = new Date(Date.UTC(yy, mm + 1, 0)).getUTCDate();
  return `${yy}-${String(mm + 1).padStart(2, "0")}-${String(Math.min(dia, dim)).padStart(2, "0")}`; };

/** Movimientos inventados de los últimos 4 meses, siempre relativos a `hoy` (así los avisos y los próximos pagos tienen sentido). */
export async function snapshotDemo(hoy: string): Promise<Snapshot> {
  let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const entre = (a: number, b: number) => Math.round((a + rnd() * (b - a)) * 100) / 100;
  const nomina = 1, ahorro = 2, tarjeta = 3;
  const accounts: Account[] = [
    { id: nomina, name: "Cuenta nómina (ejemplo)", kind: "cuenta", liquid: true, anchorDate: hoy, anchorBalance: 2350 },
    { id: ahorro, name: "Cuenta ahorro (ejemplo)", kind: "cuenta", liquid: true, anchorDate: hoy, anchorBalance: 6200, tierMode: "total", tiers: [{ minAvg: 0, rate: 1 }, { minAvg: 5000, rate: 2.5 }] },
    { id: tarjeta, name: "Tarjeta (ejemplo)", kind: "tarjeta", liquid: false, cardCycle: "natural" },
  ];
  const porCuenta: Record<number, { date: string; concept: string; amount: number; balance: number | null }[]> = { [nomina]: [], [ahorro]: [], [tarjeta]: [] };
  const add = (acc: number, date: string, concept: string, amount: number) => { if (date <= hoy) porCuenta[acc].push({ date, concept, amount, balance: null }); };
  for (let m = -3; m <= 0; m++) {
    const D = (dia: number) => addMonthsDay(hoy, m, dia);
    add(nomina, D(1), "NOMINA EMPRESA EJEMPLO SL", 2150);
    add(nomina, D(3), "RECIBO ALQUILER PISO", -720);
    add(nomina, D(5), "RECIBO IBERDROLA CLIENTES", -entre(48, 78));
    add(nomina, D(8), "RECIBO VODAFONE", -39.9);
    add(nomina, D(9), "NETFLIX.COM", m >= -1 ? -15.49 : -12.99);
    add(nomina, D(10), "SPOTIFY", -10.99);
    add(nomina, D(12), "GIMNASIO BASIC-FIT", -29.99);
    add(nomina, D(14), "TRASPASO A CUENTA AHORRO", -300);
    add(ahorro, D(14), "TRASPASO DESDE CUENTA NOMINA", 300);
    add(ahorro, D(28), "INTERESES", entre(10, 14));
    for (const dia of [2, 9, 16, 23]) add(tarjeta, D(dia + Math.floor(rnd() * 3)), "MERCADONA", -entre(40, 68));
    for (const dia of [6, 20]) add(tarjeta, D(dia), "REPSOL GASOLINERA", -entre(42, 62));
    for (const dia of [7, 15, 26]) add(tarjeta, D(dia), "RESTAURANTE LA TASCA", -entre(14, 42));
    add(tarjeta, D(1 + Math.floor(rnd() * 27)), "FARMACIA CENTRAL", -entre(6, 22));
    add(tarjeta, D(15 + Math.floor(rnd() * 10)), "ZARA", -entre(25, 70));
    add(tarjeta, D(1 + Math.floor(rnd() * 27)), "CINES YELMO", -entre(9, 24));
    add(tarjeta, D(1 + Math.floor(rnd() * 27)), "UBER", -entre(7, 16));
    add(nomina, D(+hoy.slice(8) + 3), "RECIBO MOVISTAR FIBRA", -41.2);
  }
  // Tres cosas raras recientes para que se vea qué son los avisos (se muestran solo si caen dentro de los últimos días).
  add(tarjeta, addDays(hoy, -3), "AMAZON EU SARL", -39.99); add(tarjeta, addDays(hoy, -3), "AMAZON EU SARL", -39.99);
  add(tarjeta, addDays(hoy, -5), "EL CORTE INGLES TELEVISOR", -489);
  add(nomina, addDays(hoy, -6), "COMISION MANTENIMIENTO CUENTA", -3);
  const txs: Tx[] = [];
  for (const a of accounts) txs.push(...await toTxs(a, porCuenta[a.id].sort((x, y) => x.date.localeCompare(y.date)), [], RULES));
  const settings: Settings = { budget: 2300, avanzado: true, owners: [], mode: "local", presupuestos: { Supermercado: 350, Restaurantes: 130, Transporte: 120 } };
  return { v: 1, accounts, txs, vals: [], settings, del: {} };
}

/** El ejemplo completo: añade inversión, metas, bonificaciones, gastos compartidos y un préstamo, para enseñar también las funciones Premium. */
export async function snapshotCompleto(hoy: string): Promise<Snapshot> {
  const s = await snapshotDemo(hoy), fondo = 4, u = Date.now(), vals: Snapshot["vals"] = [], aport: { date: string; concept: string; amount: number; balance: null }[] = [];
  const cuenta: Account = { id: fondo, name: "Fondo indexado (ejemplo)", kind: "inversion", liquid: false };
  const valor = [1010, 1172, 1330, 1468];
  for (let m = -3; m <= 0; m++) {
    const dia = addMonthsDay(hoy, m, 5), fin = m === 0 ? hoy : addMonthsDay(hoy, m, 28);
    if (dia <= hoy) aport.push({ date: dia, concept: m === -3 ? "APORTACION INICIAL" : "APORTACION MENSUAL", amount: m === -3 ? 1000 : 150, balance: null });
    vals.push({ acc: fondo, date: fin, value: valor[m + 3] - (dia > hoy ? 150 : 0), u });
  }
  const txs = (await toTxs(cuenta, aport, [], RULES)).map(t => ({ ...t, category: "Inversión (aportación)" }));
  const accounts = s.accounts.map(a => (a.id === 1 ? { ...a, bonuses: [{ name: "Saldo medio", kind: "saldo_medio" as const, threshold: 3000, amount: 20 }, { name: "Nómina", kind: "nomina" as const, threshold: 0, amount: 15 }] } : a));
  const d = (n: number) => addDays(hoy, -n);
  return { ...s, accounts: [...accounts, cuenta], txs: [...s.txs, ...txs], vals, settings: { ...s.settings!, paraInvertir: 3000,
    metas: [{ id: "viaje", name: "Viaje a Japón", target: 3000, date: addMonthsDay(hoy, 10, 1), saved: 900 }, { id: "colchon", name: "Colchón de emergencia", target: 8000, date: addMonthsDay(hoy, 18, 1), saved: 0, accountId: 2 }],
    casa: { personas: ["Yo", "Marta"], yo: "Yo", pagos: [], gastos: [
      { id: "g1", date: d(1), concept: "Compra semanal", amount: 64.2, pagador: "Yo", reparto: "igual", participantes: ["Yo", "Marta"], u },
      { id: "g2", date: d(2), concept: "Cena", amount: 38, pagador: "Marta", reparto: "igual", participantes: ["Yo", "Marta"], u }] },
    prestamos: [{ id: "coche", name: "Préstamo del coche", principal: 9000, rate: 5.5, months: 60, start: addMonthsDay(hoy, -14, 10), valor: 8000 }] } };
}
