// Color y tipo de cada cuenta. El banco se reconoce por el nombre que le pones; el color se puede cambiar a mano en su ficha.
// Son colores orientativos para distinguir las cuentas, sin logotipos: la app no tiene relación con ningún banco.
import { norm } from "./text";
import type { Account } from "./store";

export interface Banco { nombre: string; claves: string[]; color: string }
export const BANCOS: Banco[] = [
  { nombre: "Openbank", claves: ["openbank", "open bank"], color: "#C2003D" },          // antes que Santander
  { nombre: "Santander", claves: ["santander"], color: "#EC0000" },
  { nombre: "BBVA", claves: ["bbva"], color: "#004481" },
  { nombre: "Bankinter", claves: ["bankinter"], color: "#FF7300" },
  { nombre: "MyInvestor", claves: ["myinvestor", "my investor"], color: "#1F2A44" },
  { nombre: "CaixaBank", claves: ["caixabank", "la caixa", "lacaixa"], color: "#007EAE" },
  { nombre: "imagin", claves: ["imagin"], color: "#00A38D" },
  { nombre: "Sabadell", claves: ["sabadell"], color: "#006DFF" },
  { nombre: "ING", claves: ["ing"], color: "#FF6200" },
  { nombre: "Kutxabank", claves: ["kutxabank", "kutxa"], color: "#A6192E" },
  { nombre: "Unicaja", claves: ["unicaja"], color: "#00833E" },
  { nombre: "Abanca", claves: ["abanca"], color: "#5B87DA" },
  { nombre: "Ibercaja", claves: ["ibercaja"], color: "#0B62A4" },
  { nombre: "Cajamar", claves: ["cajamar"], color: "#00828A" },
  { nombre: "Evo", claves: ["evo"], color: "#5C2D91" },
  { nombre: "Deutsche Bank", claves: ["deutsche"], color: "#0018A8" },
  { nombre: "N26", claves: ["n26"], color: "#36A18B" },
  { nombre: "Revolut", claves: ["revolut"], color: "#191C1F" },
  { nombre: "Trade Republic", claves: ["trade republic"], color: "#111111" },
  { nombre: "Wise", claves: ["wise"], color: "#9FE870" },
  { nombre: "PayPal", claves: ["paypal"], color: "#003087" },
  { nombre: "American Express", claves: ["american express", "amex"], color: "#006FCF" },
  { nombre: "Indexa Capital", claves: ["indexa"], color: "#2B6C8F" },
  { nombre: "HSBC", claves: ["hsbc"], color: "#DB0011" },
  { nombre: "Barclays", claves: ["barclays"], color: "#00AEEF" },
  { nombre: "Lloyds", claves: ["lloyds"], color: "#006A4D" },
  { nombre: "NatWest", claves: ["natwest"], color: "#5A287D" },
  { nombre: "Monzo", claves: ["monzo"], color: "#FF4F40" },
  { nombre: "Starling", claves: ["starling"], color: "#6935D3" },
];
/** Para las cuentas de bancos que no están en la lista: siempre el mismo color para la misma cuenta. */
const OTROS = ["#0A7F72", "#22345F", "#7A3E9D", "#9A5B00", "#C04A2B", "#3D6B21"];

export const bancoDe = (nombre: string): Banco | undefined => { const n = ` ${norm(nombre).replace(/[^a-z0-9]+/g, " ")} `; return BANCOS.find(b => b.claves.some(k => n.includes(` ${k} `))); };
type Cta = Pick<Account, "name" | "kind"> & Partial<Pick<Account, "id" | "color" | "debito">>;
export const colorDe = (a: Cta): string => a.color ?? bancoDe(a.name)?.color ?? OTROS[[...a.name].reduce((s, c) => (s * 31 + c.charCodeAt(0)) >>> 0, 7) % OTROS.length];

const lum = (hex: string) => { const [r, g, b] = [1, 3, 5].map(i => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const contraste = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
/** Blanco o azul oscuro: el que mejor se lee encima de ese color. */
export const tintaSobre = (color: string) => (contraste(color, "#FFFFFF") >= Math.min(4, contraste(color, "#0C1B3D")) ? "#FFFFFF" : "#0C1B3D");

export type TipoCuenta = { texto: string; icono: "banco" | "tarjeta" | "debito" | "inversion" };
export const tipoDe = (a: Pick<Account, "kind"> & { debito?: boolean }): TipoCuenta =>
  a.kind === "inversion" ? { texto: "Inversión", icono: "inversion" } : a.kind === "tarjeta" ? (a.debito ? { texto: "Tarjeta de débito", icono: "debito" } : { texto: "Tarjeta de crédito", icono: "tarjeta" }) : { texto: "Cuenta", icono: "banco" };
