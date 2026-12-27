// Qué es gratis y qué es Premium. Está todo aquí para poder cambiarlo en un solo sitio.
import { PREMIUM_ACTIVO } from "./config";

export type Funcion = "ganar" | "analisis" | "inversion" | "casa" | "cuentas" | "moneda" | "presupuestos";
export const MAX_CUENTAS = 2, MAX_PRESUPUESTOS = 1;

export const FUNCIONES: Record<Funcion, { icono: string; titulo: string; puntos: string[] }> = {
  ganar: { icono: "🎯", titulo: "Qué hacer para ganar más", puntos: ["Qué saldo medio necesitas en cada banco para cobrar sus bonificaciones", "Qué dinero mover y a qué cuenta", "Tramos de interés, ya descontado el IRPF"] },
  analisis: { icono: "📊", titulo: "Análisis", puntos: ["Tus ingresos, gastos y patrimonio mes a mes", "Pagos recurrentes y previsión de saldo", "Avisos de gasto raro e informe anual en Excel o PDF"] },
  inversion: { icono: "📈", titulo: "Inversión y metas", puntos: ["Cuánto ganas de verdad con tus inversiones", "Cuánto ahorrar al mes para llegar a cada meta", "A qué sitio va cada euro y cuánto tendrías a la larga"] },
  casa: { icono: "🏘️", titulo: "Casa", puntos: ["Gastos compartidos: quién debe a quién", "Préstamos e hipoteca, con lo que te queda por pagar", "Cuánto te ahorras si amortizas antes"] },
  cuentas: { icono: "🏦", titulo: "Cuentas ilimitadas", puntos: [] },
  moneda: { icono: "💱", titulo: "Varias monedas", puntos: [] },
  presupuestos: { icono: "🛒", titulo: "Presupuesto en todas las categorías", puntos: [] },
};

/** ¿Ha comprado Premium? Paso siguiente: preguntárselo a Google Play. Hasta entonces nadie lo tiene comprado. */
export const comprado = () => false;

/** Con el cobro apagado todo está abierto. `prueba` enseña la versión gratuita en este dispositivo. El modo ejemplo lo abre todo. */
export const tienePremium = ({ activo = PREMIUM_ACTIVO, compra = comprado(), prueba = false, demo = false } = {}) => demo || (!prueba && (!activo || compra));

/** Los topes solo frenan lo nuevo: lo que ya existía se sigue viendo y editando. */
export const puedeAnadirCuenta = (premium: boolean, cuantas: number) => premium || cuantas < MAX_CUENTAS;
export const puedePonerPresupuesto = (premium: boolean, cuantos: number, yaTiene: boolean) => premium || yaTiene || cuantos < MAX_PRESUPUESTOS;
