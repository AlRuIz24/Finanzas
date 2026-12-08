// Utilidades de texto y números (port de core.py: norm, parse_number, parse_date)
export const SIN_CAT = "Sin categoría";
export const BIZUM_PEND = "Bizum recibido (sin asignar)";

export function norm(s: unknown): string {
  return String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

export function parseNumber(s: unknown): number {
  let t = String(s ?? "").replace(/[€$\s ]|EUR/gi, "");
  if (!t) return NaN;
  const neg = /^\(.*\)$/.test(t) || t.endsWith("-");
  t = t.replace(/^\(+|\)+$/g, "").replace(/-+$/, "");
  const lc = t.lastIndexOf(","), ld = t.lastIndexOf(".");
  if (lc > -1 && ld > -1) t = lc > ld ? t.replace(/\./g, "").replace(",", ".") : t.replace(/,/g, "");
  else if (lc > -1) t = t.replace(/\./g, "").replace(",", ".");
  else if (ld > -1 && /^[+-]?\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, "");
  // float() de Python no admite basura final: validamos el formato
  if (!/^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(t)) return NaN;
  const v = parseFloat(t);
  return neg ? -Math.abs(v) : v;
}

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

function validISO(y: number, m: number, d: number): string | null {
  if (y < 1 || y > 9999 || m < 1 || m > 12 || d < 1) return null;
  const dim = new Date(Date.UTC(2000, m, 0)).getUTCDate();
  const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  const max = m === 2 ? (leap ? 29 : 28) : dim;
  if (d > max) return null;
  const p = (n: number, w: number) => String(n).padStart(w, "0");
  return `${p(y, 4)}-${p(m, 2)}-${p(d, 2)}`;
}

export function parseDate(s: unknown): string | null {
  const t = String(s ?? "").trim();
  let y: number, mo: number, d: number;
  let m = t.match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2,4})/);
  if (m) {
    d = +m[1]; mo = +m[2]; y = +m[3]; if (y < 100) y += 2000;
  } else if ((m = t.match(/^(\d{4})[/\-.](\d{1,2})[/\-.](\d{1,2})/))) {
    y = +m[1]; mo = +m[2]; d = +m[3];
  } else {
    m = norm(t).match(/^(\d{1,2})[ \-/.]*(?:de )?(ene|feb|mar|abr|may|jun|jul|ago|sep|oct|nov|dic)[a-z]*[ \-/.,]*(?:de )?(\d{2,4})/);
    if (!m) return null;
    d = +m[1]; y = +m[3]; mo = MESES.indexOf(m[2]) + 1; if (y < 100) y += 2000;
  }
  return validISO(y, mo, d);
}
