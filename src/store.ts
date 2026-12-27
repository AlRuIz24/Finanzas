// Almacenamiento local en el propio dispositivo (IndexedDB). Cada registro lleva `u` (última modificación) y los borrados
// dejan una lápida: así dos dispositivos se pueden fusionar registro a registro sin perder datos.
export interface Account { id: number; name: string; kind: "cuenta" | "tarjeta" | "inversion"; liquid: boolean; color?: string; debito?: boolean; anchorDate?: string; anchorBalance?: number; cardCycle?: "natural" | "habil"; cardId?: number; avgStartDay?: number; currency?: string; csvMap?: { hdr: number; map: { date: number | null; concept: number[]; amount: number | null; debit: number | null; credit: number | null; balance: number | null }; names: string[] }; tierMode?: "total" | "marginal"; tiers?: Tier[]; bonuses?: Bonus[]; u?: number }
import type { Rates } from "./fx";
import type { Destino, Meta } from "./goals";
import type { Manual } from "./analisis";
import type { Prestamo } from "./prestamos";
import type { Casa } from "./casa";
export interface Tier { minAvg: number; rate: number }
export type BonusKind = "saldo_medio" | "bizum" | "tarjeta" | "nomina" | "sueldo" | "recibos";
export interface Bonus { name: string; kind: BonusKind; threshold: number; amount: number; pagas?: number; keywords?: string }
export interface Valuation { date: string; value: number; u?: number }
/** `split`: un movimiento repartido entre varias categorías ([categoría, importe con el signo del movimiento]); la suma es el importe. */
export interface Tx { key: string; accountId: number; date: string; concept: string; amount: number; category: string; split?: [string, number][]; u?: number }
export interface Settings { budget: number; owners: string[]; mode: "local" | "drive"; driveClientId?: string; baseCurrency?: string; cats?: [string, "gasto" | "ingreso" | "excluida"][]; rules?: { keyword: string; category: string }[]; gastoBruto?: boolean; festivosNac?: boolean; festivos?: string[]; viewCurrency?: string; fx?: Record<string, number>; metas?: Meta[]; reparto?: Destino[]; presupuestos?: Record<string, number>; subsIgnoradas?: string[]; subsManuales?: Manual[]; avisosOcultos?: string[]; minimoSaldo?: number; prestamos?: Prestamo[]; casa?: Casa; avanzado?: boolean; sueldoAnual?: number; pagas?: number; paraInvertir?: number; planDinero?: number; ahorroMes?: number; paises?: string[]; u?: number }
/** `budget: 0` = sin límite de gasto: cada persona pone el suyo. */
export const DEFAULT_SETTINGS: Settings = { budget: 0, owners: [], mode: "local" };
/** Límite que traía la app hasta la 0.18.1. Solo sirve para que quien ya la usaba sin tocar Ajustes siga viendo lo mismo. */
const LIMITE_ANTIGUO = 1727.6;

/** Contenido completo para copias y sincronización. */
export interface Snapshot { v: 1; epoch?: number; accounts: Account[]; txs: Tx[]; vals: { acc: number; date: string; value: number; u: number }[]; settings: Settings | null; del: Record<string, number> }

/** Copia automática guardada en este dispositivo antes de una operación peligrosa. */
export interface BackupInfo { at: number; reason: string; accounts: number; txs: number }
export const KEEP_BACKUPS = 8;

export interface Store {
  accounts(): Promise<Account[]>; saveAccount(a: Omit<Account, "id"> & { id?: number }): Promise<number>;
  deleteAccount(id: number): Promise<void>;
  txs(): Promise<Tx[]>; addTxs(t: Tx[]): Promise<number>; deleteTxs(keys: string[]): Promise<void>; updateTx(key: string, patch: Partial<Tx>): Promise<void>;
  valuations(accountId: number): Promise<Valuation[]>; setValuations(accountId: number, v: Valuation[]): Promise<void>;
  epoch(): Promise<number>;
  backup(reason: string, minAgeMs?: number): Promise<void>; backups(): Promise<BackupInfo[]>; restoreBackup(at: number): Promise<void>;
  rates(): Promise<Rates>; saveRates(r: Rates): Promise<void>;
  settings(): Promise<Settings>; saveSettings(s: Settings): Promise<void>;
  snapshot(): Promise<Snapshot>; merge(s: Snapshot): Promise<void>; replaceAll(s: Snapshot, o?: { epoch?: number }): Promise<void>;
}

const req = <T,>(r: IDBRequest<T>) => new Promise<T>((ok, ko) => { r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
const done = (t: IDBTransaction) => new Promise<void>((ok, ko) => { t.oncomplete = () => ok(); t.onerror = () => ko(t.error); t.onabort = () => ko(t.error); });
let last = 0; const now = () => (last = Math.max(Date.now(), last + 1));      // monótono: dos escrituras seguidas nunca empatan
const newId = () => Date.now() * 1000 + Math.floor(Math.random() * 1000);       // ids únicos entre dispositivos (sin colisiones)

export async function openStore(name = "finanzas"): Promise<Store> {
  const db = await new Promise<IDBDatabase>((ok, ko) => {
    const o = indexedDB.open(name, 4);
    o.onupgradeneeded = () => { const d = o.result;
      for (const [n, opt] of [["accounts", { keyPath: "id" }], ["tx", { keyPath: "key" }], ["kv", undefined], ["val", undefined], ["del", undefined], ["bak", undefined]] as const)
        if (!d.objectStoreNames.contains(n)) d.createObjectStore(n, opt as IDBObjectStoreParameters | undefined); };
    o.onsuccess = () => ok(o.result); o.onerror = () => ko(o.error);
  });
  const os = (n: string, rw = false) => db.transaction(n, rw ? "readwrite" : "readonly").objectStore(n);
  const tomb = async (id: string, u = now()) => { await req(os("del", true).put(u, id)); };

  const self: Store = {
    accounts: () => req(os("accounts").getAll()),
    async saveAccount(a) { const id = a.id ?? newId(); await req(os("accounts", true).put({ ...a, id, u: now() })); return id; },
    async deleteAccount(id) {
      const nm = (await self.accounts()).find(a => a.id === id)?.name ?? "";
      await self.backup(`Antes de eliminar la cuenta «${nm}»`);
      const txs = (await self.txs()).filter(t => t.accountId === id), vals = await self.valuations(id), u = now();
      const t = db.transaction(["accounts", "tx", "val", "del"], "readwrite");
      t.objectStore("accounts").delete(id); t.objectStore("val").delete(id); t.objectStore("del").put(u, "acc:" + id);
      for (const x of txs) { t.objectStore("tx").delete(x.key); t.objectStore("del").put(u, "tx:" + x.key); }
      for (const v of vals) t.objectStore("del").put(u, `val:${id}|${v.date}`);
      await done(t);
    },
    txs: () => req(os("tx").getAll()),
    async addTxs(list) { let n = 0; const dead = new Set((await req(os("del").getAllKeys())) as string[]);
      const t = db.transaction("tx", "readwrite"), s = t.objectStore("tx");
      for (const x of list) {
        if (dead.has("tx:" + x.key) && !x.key.startsWith("mirror-")) continue;      // lo borraste a propósito: no vuelve al reimportar
        if (await req(s.count(x.key))) continue; s.put({ ...x, u: now() }); n++; }
      await done(t); return n; },
    async deleteTxs(keys) {
      if (keys.length >= 5 && !keys.every(k => k.startsWith("mirror-"))) await self.backup(`Antes de eliminar ${keys.length} movimientos`, 60000);
      const t = db.transaction(["tx", "del"], "readwrite"); for (const k of keys) { t.objectStore("tx").delete(k); t.objectStore("del").put(now(), "tx:" + k); } await done(t); },
    async updateTx(key, patch) { const s = os("tx", true), cur = await req(s.get(key)); if (cur) await req(s.put({ ...cur, ...patch, u: now() })); },
    async valuations(id) { return ((await req(os("val").get(id))) as Valuation[] | undefined) ?? []; },
    async setValuations(id, v) {
      const old = await self.valuations(id), keep = new Map(v.map(x => [x.date, x]));
      for (const o of old) if (!keep.has(o.date)) await tomb(`val:${id}|${o.date}`);
      const stamped = v.map(x => { const o = old.find(y => y.date === x.date); return o && o.value === x.value ? o : { date: x.date, value: x.value, u: now() }; });
      await req(os("val", true).put(stamped.sort((a, b) => a.date.localeCompare(b.date)), id)); },
    async epoch() { return ((await req(os("kv").get("epoch"))) as number | undefined) ?? 0; },
    async backup(reason, minAgeMs = 0) {
      const snap = await self.snapshot(); if (!snap.accounts.length && !snap.txs.length) return;
      const keys = ((await req(os("bak").getAllKeys())) as number[]).sort((a, b) => a - b), last = keys[keys.length - 1] ?? 0;
      if (minAgeMs && Date.now() - last < minAgeMs) return;
      const at = Math.max(Date.now(), last + 1), t = db.transaction("bak", "readwrite"), b = t.objectStore("bak");
      b.put({ at, reason, snap }, at); for (const k of keys.slice(0, Math.max(0, keys.length + 1 - KEEP_BACKUPS))) b.delete(k);
      await done(t);
    },
    async backups() {
      const all = (await req(os("bak").getAll())) as { at: number; reason: string; snap: Snapshot }[];
      return all.map(b => ({ at: b.at, reason: b.reason, accounts: b.snap.accounts.length, txs: b.snap.txs.length })).sort((a, b) => b.at - a.at);
    },
    async restoreBackup(at) { const b = (await req(os("bak").get(at))) as { snap: Snapshot } | undefined; if (!b) throw new Error("Esa copia ya no existe."); await self.replaceAll(b.snap); },
    async rates() { return ((await req(os("kv").get("rates"))) as Rates | undefined) ?? { series: {} }; },
    async saveRates(r) { await req(os("kv", true).put(r, "rates")); },
    async settings() { return { ...DEFAULT_SETTINGS, ...((await req(os("kv").get("settings"))) ?? {}) }; },
    async saveSettings(s) { await req(os("kv", true).put({ ...s, u: now() }, "settings")); },

    async snapshot() {
      const vals: Snapshot["vals"] = []; const accs = await self.accounts();
      for (const a of accs) for (const v of await self.valuations(a.id)) vals.push({ acc: a.id, date: v.date, value: v.value, u: v.u ?? 0 });
      const del: Record<string, number> = {}; const keys = await req(os("del").getAllKeys()) as string[];
      for (const k of keys) del[k] = (await req(os("del").get(k))) as number;
      const raw = (await req(os("kv").get("settings"))) as Settings | undefined;
      return { v: 1, epoch: await self.epoch(), accounts: accs, txs: await self.txs(), vals, settings: raw ?? null, del };
    },

    /** Sustituye TODO lo que hay en este dispositivo por la copia (sirve para deshacer borrados). */
    async replaceAll(s, o) {
      await self.backup("Antes de reemplazar todo");
      const ep = o?.epoch ?? now(), keepRates = await req(db.transaction("kv").objectStore("kv").get("rates"));
      const t = db.transaction(["accounts", "tx", "val", "kv", "del"], "readwrite"), u = now();
      for (const n of ["accounts", "tx", "val", "kv", "del"]) t.objectStore(n).clear();
      if (keepRates) t.objectStore("kv").put(keepRates, "rates");
      t.objectStore("kv").put(ep, "epoch");
      for (const a of s.accounts) t.objectStore("accounts").put({ ...a, u });
      for (const x of s.txs) t.objectStore("tx").put({ ...x, u });
      const byAcc = new Map<number, Valuation[]>();
      for (const v of s.vals) (byAcc.get(v.acc) ?? byAcc.set(v.acc, []).get(v.acc)!).push({ date: v.date, value: v.value, u });
      for (const [a, list] of byAcc) t.objectStore("val").put(list.sort((x, y) => x.date.localeCompare(y.date)), a);
      if (s.settings) t.objectStore("kv").put({ ...s.settings, u }, "settings");
      await done(t);
    },

    /** Fusión registro a registro: gana la modificación más reciente; un borrado más reciente que el registro lo elimina. */
    async merge(s) {
      const mine = await self.snapshot(), del = { ...mine.del };
      for (const [k, u] of Object.entries(s.del)) del[k] = Math.max(del[k] ?? 0, u);
      const dead = (id: string, u: number) => (del[id] ?? 0) >= u && id in del;
      const t = db.transaction(["accounts", "tx", "val", "kv", "del"], "readwrite");
      const A = t.objectStore("accounts"), T = t.objectStore("tx"), V = t.objectStore("val"), K = t.objectStore("kv"), D = t.objectStore("del");
      for (const [k, u] of Object.entries(del)) D.put(u, k);
      const mAcc = new Map(mine.accounts.map(a => [a.id, a]));
      for (const a of [...mine.accounts, ...s.accounts]) {
        const win = [mAcc.get(a.id), ...s.accounts.filter(x => x.id === a.id)].filter(Boolean).sort((x, y) => (y!.u ?? 0) - (x!.u ?? 0))[0]!;
        if (dead("acc:" + a.id, win.u ?? 0)) A.delete(a.id); else A.put(win);
      }
      const mTx = new Map(mine.txs.map(x => [x.key, x]));
      for (const x of s.txs) { if (dead("tx:" + x.key, x.u ?? 0)) { T.delete(x.key); continue; } const m = mTx.get(x.key); if (!m || (x.u ?? 0) > (m.u ?? 0)) T.put(x); }
      for (const m of mine.txs) if (dead("tx:" + m.key, m.u ?? 0)) T.delete(m.key);
      const all = new Map<string, Snapshot["vals"][number]>();
      for (const v of [...mine.vals, ...s.vals]) { const id = `${v.acc}|${v.date}`, c = all.get(id); if (!c || v.u > c.u) all.set(id, v); }
      const byAcc = new Map<number, Valuation[]>();
      for (const [id, v] of all) { if (dead(`val:${id}`, v.u)) continue; (byAcc.get(v.acc) ?? byAcc.set(v.acc, []).get(v.acc)!).push({ date: v.date, value: v.value, u: v.u }); }
      for (const a of new Set([...mine.accounts, ...s.accounts].map(x => x.id))) if (dead("acc:" + a, mAcc.get(a)?.u ?? s.accounts.find(x => x.id === a)?.u ?? 0)) V.delete(a); else V.put((byAcc.get(a) ?? []).sort((x, y) => x.date.localeCompare(y.date)), a);
      if (s.settings && (s.settings.u ?? 0) > (mine.settings?.u ?? 0)) K.put({ ...s.settings, driveClientId: s.settings.driveClientId ?? mine.settings?.driveClientId }, "settings");
      await done(t);
    },
  };
  // Primera apertura con esta versión: se fija el límite una sola vez. `u: 0` para que nunca gane a los ajustes de otro dispositivo al sincronizar.
  if (!(await req(os("kv").get("settings")))) {
    const budget = (await req(os("accounts").count())) ? LIMITE_ANTIGUO : 0;      // antes de abrir la escritura: una transacción no espera
    await req(os("kv", true).put({ ...DEFAULT_SETTINGS, budget, u: 0 }, "settings"));
  }
  return self;
}
