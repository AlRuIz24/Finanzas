import { describe, it, expect } from "vitest";
import { mb, estadoAlmacen, protegerAlmacen } from "../src/almacen";
import { abrirAtras } from "../src/atras";

describe("almacén", () => {
  it("formatea megabytes", () => {
    expect(mb(0)).toBeTypeOf("string");
    expect(mb(5 * 1024 * 1024)).toContain("5");
  });
  it("sin API de almacenamiento no falla", async () => {
    const e = await estadoAlmacen();
    expect(e).toBeTruthy();
    await expect(protegerAlmacen()).resolves.not.toThrow();
  });
});

describe("botón atrás", () => {
  it("sin ventana no rompe", () => {
    const cerrar = abrirAtras(() => {});
    expect(cerrar).toBeTypeOf("function");
  });
});
