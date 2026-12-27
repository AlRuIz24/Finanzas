// Monedas y tipos de cambio. Cada cuenta guarda sus importes en su propia moneda; solo se convierte para sumar o comparar.
// Los cambios diarios vienen del Banco Central Europeo (api.frankfurter.dev, gratis y sin clave) y se guardan en el dispositivo;
// los que fijes a mano en Ajustes mandan sobre los automáticos.
export type Rates = { fetched?: string; series: Record<string, Record<string, number>> };   // moneda → fecha → unidades por 1 EUR
export const NO_RATES: Rates = { series: {} };
export const CURRENCIES = ["EUR", "GBP", "USD", "CHF", "JPY", "CAD", "AUD", "SEK", "NOK", "DKK", "PLN", "CZK", "HUF", "RON", "TRY", "MXN", "BRL", "CNY", "INR"];
export const isCode = (c: string) => /^[A-Z]{3}$/.test(c);

export class Fx {
  private dates: Record<string, string[]> = {};
  constructor(public rates: Rates = NO_RATES, public manual: Record<string, number> = {}) {
    for (const [c, s] of Object.entries(rates.series)) this.dates[c] = Object.keys(s).sort();
  }
  /** ¿Sé convertir esta moneda? */
  has(c: string) { return c === "EUR" || (this.manual[c] ?? 0) > 0 || !!this.dates[c]?.length; }
  /** Unidades de `c` por 1 EUR en esa fecha (la última conocida; si es anterior a todo, la primera). */
  rate(c: string, date: string): number | null {
    if (c === "EUR") return 1;
    if ((this.manual[c] ?? 0) > 0) return this.manual[c];
    const d = this.dates[c]; if (!d?.length) return null;
    let lo = 0, hi = d.length - 1, best = 0;
    while (lo <= hi) { const mid = (lo + hi) >> 1; if (d[mid] <= date) { best = mid; lo = mid + 1; } else hi = mid - 1; }
    return this.rates.series[c][d[best]];
  }
  /** Convierte un importe de `from` a `to` con el cambio de `date`. Si falta algún cambio devuelve null. */
  conv(amount: number, from: string, to: string, date: string): number | null {
    if (from === to) return amount;
    const a = this.rate(from, date), b = this.rate(to, date);
    return a && b ? amount / a * b : null;
  }
}

/** Trae los cambios diarios del BCE desde `since` hasta hoy para las monedas pedidas. Devuelve lo nuevo fusionado y las monedas que no se pudieron bajar. */
export async function fetchRates(curs: string[], since: string, old: Rates = NO_RATES, get: typeof fetch = fetch): Promise<{ rates: Rates; failed: string[] }> {
  const series = { ...old.series }, failed: string[] = [];
  for (const c of curs.filter(x => x !== "EUR")) {
    try {
      const res = await get(`https://api.frankfurter.dev/v1/${since}..?base=EUR&symbols=${c}`);
      if (!res.ok) throw new Error(String(res.status));
      series[c] = { ...(series[c] ?? {}), ...parseFrankfurter(await res.json(), c) };
    } catch { failed.push(c); }
  }
  return { rates: { fetched: new Date().toISOString().slice(0, 10), series }, failed };
}
export function parseFrankfurter(j: { rates?: Record<string, Record<string, number>> }, c: string): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [d, r] of Object.entries(j.rates ?? {})) if (typeof r?.[c] === "number" && r[c] > 0) out[d] = r[c];
  return out;
}

export const money = (n: number, cur = "EUR") => {
  try { return n.toLocaleString("es-ES", { style: "currency", currency: cur, currencyDisplay: "narrowSymbol", useGrouping: "always" } as unknown as Intl.NumberFormatOptions); } catch { return `${n.toFixed(2)} ${cur}`; }
};
