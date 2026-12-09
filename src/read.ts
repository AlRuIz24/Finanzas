// Lectura de CSV / XLSX / XLS / «xls» HTML de los bancos (port de core.py: read_table & co.)
import * as XLSX from "xlsx";
import { parseDate, parseNumber, norm } from "./text";

export type Row = string[];

function cell(v: unknown): string {
  if (v === null || v === undefined) return "";
  if (v instanceof Date) {
    // SheetJS devuelve la fecha en hora local con pequeños desfases: redondeamos al día más cercano
    const t = v.getTime() - v.getTimezoneOffset() * 60000;
    const d = new Date(Math.round(t / 86400000) * 86400000);
    return d.toISOString().slice(0, 10);
  }
  if (typeof v === "number") {
    if (Number.isNaN(v)) return "";
    return v.toFixed(6).replace(/0+$/, "").replace(/\.$/, "").replace(".", ",");
  }
  if (typeof v === "boolean") return v ? "True" : "False";
  return String(v).trim();
}

const tidy = (rows: unknown[][]): Row[] => rows.map(r => r.map(cell)).filter(r => r.some(x => x));

function bestTable(tables: Row[][]): Row[] {
  if (!tables.length) return [];
  let best = tables[0], bs = -1;
  for (const t of tables) {
    const s = t.filter(r => r.some(c => parseDate(c))).length;
    if (s > bs) { bs = s; best = t; }
  }
  return best;
}

const ENT: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
function decode(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === "#") { const c = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return String.fromCodePoint(c); }
    return ENT[e.toLowerCase()] ?? m;
  });
}

/** Tablas de un HTML sin depender del DOM (sirve igual en móvil que en tests). */
export function htmlTables(html: string): Row[][] {
  const out: Row[][] = [];
  for (const tm of html.matchAll(/<table\b[\s\S]*?<\/table>/gi)) {
    const rows: unknown[][] = [];
    for (const rm of tm[0].matchAll(/<tr\b[\s\S]*?<\/tr>/gi)) {
      const cells: string[] = [];
      for (const cm of rm[0].matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi))
        cells.push(decode(cm[1].replace(/<br\s*\/?>/gi, " ").replace(/<[^>]+>/g, "")).replace(/\s+/g, " ").trim());
      rows.push(cells);
    }
    out.push(tidy(rows));
  }
  return out;
}

function decodeText(data: Uint8Array): string {
  try { return new TextDecoder("utf-8", { fatal: true }).decode(data).replace(/^﻿/, ""); }
  catch { return new TextDecoder("windows-1252").decode(data); }
}

/** Parser CSV mínimo con comillas (como csv.reader de Python). */
function parseCsv(txt: string, delim: string): string[][] {
  const out: string[][] = []; let row: string[] = [], f = "", q = false;
  for (let i = 0; i < txt.length; i++) {
    const c = txt[i];
    if (q) {
      if (c === '"') { if (txt[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c;
    } else if (c === '"') q = true;
    else if (c === delim) { row.push(f); f = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && txt[i + 1] === "\n") i++;
      row.push(f); out.push(row); row = []; f = "";
    } else f += c;
  }
  if (f !== "" || row.length) { row.push(f); out.push(row); }
  return out;
}

export function readTable(data: Uint8Array): Row[] {
  const isZip = data[0] === 0x50 && data[1] === 0x4b && data[2] === 3 && data[3] === 4;
  const isOle = data[0] === 0xd0 && data[1] === 0xcf && data[2] === 0x11 && data[3] === 0xe0;
  if (isZip || isOle) {
    const wb = XLSX.read(data, { type: "array", cellDates: true });
    return bestTable(wb.SheetNames.map(n => {
      const ws = wb.Sheets[n];
      if (ws["!ref"]) { const r = XLSX.utils.decode_range(ws["!ref"]); r.s.c = 0; r.s.r = 0; ws["!ref"] = XLSX.utils.encode_range(r); } // como pandas: conserva columnas vacías a la izquierda
      return tidy(XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, raw: true, defval: null, blankrows: false }));
    }));
  }
  const txt = decodeText(data);
  if (/<table/i.test(txt.slice(0, 50000))) return bestTable(htmlTables(txt));
  const lines = txt.split(/\r\n|\n|\r/).filter(l => l.trim()).slice(0, 30);
  const score = (d: string) => {
    const n = lines.map(l => l.split(d).length); const mx = Math.max(...n);
    return mx < 2 ? 0 : n.filter(x => x === mx).length;
  };
  let delim = ";", bs = -1;
  for (const d of [";", "\t", ","]) { const s = score(d); if (s > bs) { bs = s; delim = d; } }
  return parseCsv(txt, delim).map(r => r.map(c => c.trim())).filter(r => r.some(c => c));
}

// ── Cabecera y mapeo de columnas ──
export function detectHeader(rows: Row[]): number {
  const n = Math.min(rows.length - 1, 30);
  for (let i = 0; i < n; i++)
    if (rows[i].filter(c => c).length >= 3 && !rows[i].some(c => parseDate(c)) && rows[i + 1].some(c => parseDate(c))) return i;
  return rows.length && rows[0].some(c => parseDate(c)) ? -1 : 0;
}

export interface ColMap { date: number | null; concept: number[]; amount: number | null; debit: number | null; credit: number | null; balance: number | null }

function colStats(rows: Row[], start: number, ncol: number) {
  const out = [];
  for (let j = 0; j < ncol; j++) {
    const vals = rows.slice(start, start + 200).filter(r => j < r.length && r[j].trim()).map(r => r[j].trim());
    const n = vals.length || 1;
    out.push({ n: vals.length, dates: vals.filter(v => parseDate(v)).length / n,
      nums: vals.filter(v => !Number.isNaN(parseNumber(v))).length / n, len: vals.reduce((a, v) => a + [...v].length, 0) / n });
  }
  return out;
}

export function guessMap(header: string[], rows?: Row[], hdr?: number): ColMap {
  const h = header.map(norm);
  const f = (rx: RegExp) => { const i = h.findIndex(x => rx.test(x)); return i < 0 ? null : i; };
  const fecha = f(/fecha.*oper/);
  const textos = h.map((x, i) => (/concepto|descrip|detalle|movimiento|observ/.test(x) && !/fecha|importe|saldo|disponible|divisa/.test(x) ? i : -1)).filter(i => i >= 0);
  const m: ColMap = { date: fecha ?? f(/fecha|date/), concept: textos, amount: f(/^importe|amount|cantidad|monto/),
    debit: f(/cargo|debe|debito/), credit: f(/abono|haber|credito/), balance: f(/saldo|disponible|balance/) };
  if (rows && hdr !== undefined) {
    const ncol = Math.max(header.length, ...rows.slice(0, 50).map(r => r.length));
    const st = colStats(rows, hdr + 1, ncol);
    const saldo = (j: number) => j < h.length && /saldo|disponible|balance/.test(h[j]);
    if (m.date === null) { const c = st.map((s, j) => (s.dates >= 0.6 ? j : -1)).filter(j => j >= 0); m.date = c.length ? c[0] : null; }
    if (m.amount === null && m.debit === null && m.credit === null) {
      const c = st.map((s, j) => (s.nums >= 0.6 && s.dates < 0.3 && !saldo(j) && j !== m.date ? j : -1)).filter(j => j >= 0);
      m.amount = c.length ? c[0] : null;
    }
    if (!m.concept.length) {
      const c = st.map((s, j) => (s.nums < 0.3 && s.dates < 0.3 && s.len >= 4 ? j : -1)).filter(j => j >= 0);
      m.concept = c.sort((a, b) => st[b].len - st[a].len).slice(0, 3).sort((a, b) => a - b);
    }
  }
  return m;
}

function texto(r: Row, cols: number[]): string {
  const partes: string[] = [];
  for (const i of cols) {
    const p = i < r.length ? r[i].replace(/\s+/g, " ").trim() : "";
    if (p && !partes.some(x => norm(x) === norm(p))) partes.push(p);
  }
  return partes.join(" - ");
}

export interface Mov { date: string; concept: string; amount: number; balance: number | null }

export function mapRows(rows: Row[], hdr: number, m: ColMap): Mov[] {
  const get = (r: Row, k: "date" | "amount" | "debit" | "credit" | "balance") => { const i = m[k]; return i !== null && i < r.length ? r[i] : ""; };
  const out: Mov[] = [];
  for (const r of rows.slice(hdr + 1)) {
    const d = parseDate(get(r, "date"));
    if (!d) continue;
    let a: number;
    if (m.amount !== null) a = parseNumber(get(r, "amount"));
    else {
      const cr = parseNumber(get(r, "credit")), db = parseNumber(get(r, "debit"));
      if (Number.isNaN(cr) && Number.isNaN(db)) continue;
      a = (Number.isNaN(cr) ? 0 : Math.abs(cr)) - (Number.isNaN(db) ? 0 : Math.abs(db));
    }
    if (Number.isNaN(a) || a === 0) continue;
    const b = m.balance !== null ? parseNumber(get(r, "balance")) : NaN;
    out.push({ date: d, concept: texto(r, m.concept), amount: Math.round(a * 100 + Math.sign(a) * 1e-9) / 100, balance: Number.isNaN(b) ? null : b });
  }
  return out;
}

export function lastBalance(items: Mov[]): [string, number] | null {
  const d = items.filter(x => x.balance !== null);
  if (!d.length) return null;
  const last = d.reduce((a, x) => (x.date > a ? x.date : a), "");
  const desc = items[0].date >= items[items.length - 1].date;
  const rows = d.filter(x => x.date === last);
  return [last, (desc ? rows[0] : rows[rows.length - 1]).balance as number];
}

/** Atajo: archivo → movimientos. */
export function parseBankFile(data: Uint8Array) {
  const rows = readTable(data);
  const hdr = detectHeader(rows);
  const ncol = Math.max(0, ...rows.slice(0, 50).map(r => r.length));
  const header = hdr >= 0 ? [...rows[hdr], ...Array(Math.max(0, ncol - rows[hdr].length)).fill("")] : [];
  const map = guessMap(header, rows, hdr);
  const items = mapRows(rows, hdr, map);
  return { rows, hdr, header, map, items, lastBalance: lastBalance(items) };
}

/** Fila de cabecera + nombres de columna para un archivo (como la app anterior). */
export function headerOf(rows: Row[], hdr: number): string[] {
  const ncol = Math.max(0, ...rows.slice(0, 50).map(r => r.length));
  const h = hdr >= 0 ? rows[hdr] : [];
  return [...h, ...Array(Math.max(0, ncol - h.length)).fill("")];
}
export interface SavedMap { hdr: number; map: ColMap; names: string[] }
/** Cabecera y mapeo de columnas: se reutiliza el guardado de la cuenta solo si el archivo tiene las mismas columnas; si no, se detectan solas. */
export function resolveMap(rows: Row[], saved?: SavedMap | null, hdrOverride?: number): { hdr: number; header: string[]; map: ColMap; saved: boolean } {
  const hdr = hdrOverride ?? (saved && saved.hdr >= -1 && saved.hdr < Math.min(12, rows.length) ? saved.hdr : detectHeader(rows));
  const header = headerOf(rows, hdr); let map: ColMap | null = null;
  if (saved && saved.hdr === hdr && JSON.stringify(saved.names) === JSON.stringify(header) && mapRows(rows, hdr, saved.map).length > 0) map = { ...saved.map };
  return { hdr, header, map: map ?? guessMap(header, rows, hdr), saved: !!map };
}
