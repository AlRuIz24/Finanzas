import { it, expect } from "vitest";
import "fake-indexeddb/auto";
import { openStore } from "../src/store";
const borrarAjustes = (n: string) => new Promise<void>(ok => { const o = indexedDB.open(n); o.onsuccess = () => { const t = o.result.transaction("kv", "readwrite"); t.objectStore("kv").delete("settings"); t.oncomplete = () => { o.result.close(); ok(); }; }; });
const cuenta = { name: "X", kind: "cuenta" as const, liquid: true };
it("quien empieza no trae límite, ni ahora ni al volver a abrir", async () => {
  const a = await openStore("nuevo"); expect((await a.settings()).budget).toBe(0); await a.saveAccount(cuenta);
  expect((await (await openStore("nuevo")).settings()).budget).toBe(0);
});
it("quien ya usaba la app conserva el suyo", async () => {
  const a = await openStore("viejo"); await a.saveAccount(cuenta); await borrarAjustes("viejo"); expect((await (await openStore("viejo")).settings()).budget).toBe(1727.6);
  const b = await openStore("viejo2"); await b.saveSettings({ ...(await b.settings()), budget: 900 }); expect((await (await openStore("viejo2")).settings()).budget).toBe(900);
});
it("un dispositivo recién estrenado no pisa los ajustes de otro", async () => {
  const a = await openStore("da"), n = await openStore("dn"); await a.saveSettings({ ...(await a.settings()), budget: 800 });
  await a.merge(await n.snapshot()); expect((await a.settings()).budget).toBe(800); await n.merge(await a.snapshot()); expect((await n.settings()).budget).toBe(800);
});
