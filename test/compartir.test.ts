import { describe, it, expect } from "vitest";
import { nombreDeClave, leerCompartidos } from "../src/compartir";

describe("archivos compartidos", () => {
  it("saca el nombre del archivo de la dirección de la caché", () => {
    expect(nombreDeClave("https://x.github.io/Finanzas/compartido/0/Movimientos%20enero.xlsx")).toBe("Movimientos enero.xlsx");
    expect(nombreDeClave("https://x.github.io/Finanzas/compartido/1/cuenta%25.csv")).toBe("cuenta%.csv");
    expect(nombreDeClave("https://x.github.io/Finanzas/compartido/2/%E0%A4%A.csv")).toBe("%E0%A4%A.csv");   // codificación rota: no revienta
  });
  it("sin Cache API devuelve una lista vacía", async () => { expect(await leerCompartidos()).toEqual([]); });
});
