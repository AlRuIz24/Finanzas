import "fake-indexeddb/auto";
import { it, expect } from "vitest";
import { openStore } from "../src/store";
import { syncNow, exportEncrypted, importEncrypted, type CloudProvider } from "../src/sync";
import { encryptJson, decryptJson, WrongPassphrase } from "../src/crypto";
import { driveProvider } from "../src/drive";

const memCloud = (): CloudProvider & { blob: string | null } => ({ name: "mem", blob: null, async read() { return this.blob; }, async write(t) { this.blob = t; } });
const tx = (key: string, accountId: number, amount = -5) => ({ key, accountId, date: "2026-11-01", concept: "SECRETO-MERCADONA", amount, category: "Supermercado" });

it("cifra: ni el contenido ni la contraseña aparecen en claro, y una contraseña mala falla", async () => {
  const blob = await encryptJson({ concept: "SECRETO-MERCADONA" }, "clave-buena", 1000);
  expect(blob).not.toContain("SECRETO"); expect(blob).not.toContain("clave-buena");
  expect(await decryptJson(blob, "clave-buena")).toEqual({ concept: "SECRETO-MERCADONA" });
  await expect(decryptJson(blob, "otra")).rejects.toBeInstanceOf(WrongPassphrase);
  await expect(decryptJson(blob.replace(/"ct":"(.)/, (_, c) => `"ct":"${c === "A" ? "B" : "A"}`), "clave-buena")).rejects.toBeInstanceOf(WrongPassphrase);
});

it("dos móviles convergen: altas, ediciones, borrados y valoraciones", async () => {
  const A = await openStore("A" + Math.random()), B = await openStore("B" + Math.random()), cloud = memCloud(), P = "pass";
  const idA = await A.saveAccount({ name: "BBVA", kind: "cuenta", liquid: true });
  await A.addTxs([tx("t1", idA), tx("t2", idA, -10)]);
  await syncNow(A, cloud, P);
  await syncNow(B, cloud, P);                                         // B se descarga lo de A
  expect((await B.txs()).length).toBe(2); expect((await B.accounts()).length).toBe(1);
  const idB = await B.saveAccount({ name: "Inversión", kind: "inversion", liquid: false });
  await B.addTxs([tx("t3", idB, 100)]); await B.setValuations(idB, [{ date: "2026-12-01", value: 105 }]);
  await B.updateTx("t1", { category: "Restaurantes" });               // B edita la categoría de t1
  await A.deleteTxs(["t2"]);                                          // A borra t2
  await syncNow(B, cloud, P); await syncNow(A, cloud, P); await syncNow(B, cloud, P);
  for (const S of [A, B]) {
    const t = await S.txs(); expect(t.map(x => x.key).sort()).toEqual(["t1", "t3"]);
    expect(t.find(x => x.key === "t1")!.category).toBe("Restaurantes");
    expect((await S.accounts()).length).toBe(2); expect(await S.valuations(idB)).toMatchObject([{ date: "2026-12-01", value: 105 }]);
  }
  expect(cloud.blob).not.toContain("SECRETO");
});

it("copia en archivo: exportar y restaurar en un móvil nuevo", async () => {
  const A = await openStore("A" + Math.random()), N = await openStore("N" + Math.random());
  const id = await A.saveAccount({ name: "X", kind: "cuenta", liquid: true }); await A.addTxs([tx("a", id)]); await A.saveSettings({ budget: 999, owners: ["Alba"], mode: "drive" });
  const file = await exportEncrypted(A, "p"); await importEncrypted(N, file, "p");
  expect((await N.txs()).length).toBe(1); expect((await N.settings()).budget).toBe(999);
  await expect(importEncrypted(N, file, "mala")).rejects.toBeInstanceOf(WrongPassphrase);
});

it("Drive: crea el archivo en appDataFolder y luego lo actualiza", async () => {
  const calls: any[] = []; let stored: string | null = null;
  const f: any = async (url: string, init: any = {}) => { calls.push([init.method ?? "GET", url, init.headers?.Authorization]);
    if (!init.method && url.includes("/drive/v3/files?")) return new Response(JSON.stringify({ files: stored ? [{ id: "F1" }] : [] }));
    if (url.includes("alt=media")) return new Response(stored!);
    stored = init.body.includes("multipart") || init.body.includes("--finanzas-boundary") ? init.body.split("\r\n\r\n")[2].split("\r\n--")[0] : init.body; return new Response("{}"); };
  const d = driveProvider("TOK", f);
  expect(await d.read()).toBeNull(); await d.write("hola");
  expect(calls[2][0]).toBe("POST"); expect(calls[2][1]).toContain("uploadType=multipart"); expect(calls[2][2]).toBe("Bearer TOK");
  expect(await d.read()).toBe("hola"); await d.write("adios"); expect(calls.at(-1)[0]).toBe("PATCH"); expect(stored).toBe("adios");
});
