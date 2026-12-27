// Iconos propios (trazo, sin librerías). `Icono` toma el color del texto que lo rodea.
const D: Record<string, string> = {
  resumen: "M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z", movimientos: "M5 6h14M5 12h14M5 18h9", analisis: "M6 19v-6M12 19V5M18 19v-9",
  ahorro: "M12 20v-9M12 13c-5 0-7-3-7-7 4 0 7 2 7 7zM12 11c0-4 2-6 7-6 0 4-2 6-7 6z", casa: "M9 11.500a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7zM3 20c0-4 2.500-6 6-6s6 2 6 6M16 4.800a3.500 3.500 0 0 1 0 6.500M18 14.500c2 .8 3 2.700 3 5.500",
  importar: "M12 4v11M7 11l5 5 5-5M5 20h14", ajustes: "M4 7h9M19 7h1M4 17h1M11 17h9M16 9.600a2.600 2.600 0 1 0 0-5.200 2.600 2.600 0 0 0 0 5.200zM8 19.600a2.600 2.600 0 1 0 0-5.200 2.600 2.600 0 0 0 0 5.200z",
  banco: "M3 9.500L12 4l9 5.500zM5 10v7M10 10v7M14 10v7M19 10v7M3 20h18", tarjeta: "M4.500 5.500h15A1.500 1.500 0 0 1 21 7v10a1.500 1.500 0 0 1-1.500 1.500h-15A1.500 1.500 0 0 1 3 17V7a1.500 1.500 0 0 1 1.500-1.500zM3 10h18M7 15h4",
  debito: "M4.500 5.500h15A1.500 1.500 0 0 1 21 7v10a1.500 1.500 0 0 1-1.500 1.500h-15A1.500 1.500 0 0 1 3 17V7a1.500 1.500 0 0 1 1.500-1.500zM3 10h18M13 14.500l2 2 3.500-3.500", inversion: "M4 17l5-5 4 4 7-8M15 8h5v5",
  abajo: "M6 9l6 6 6-6", derecha: "M9 6l6 6-6 6", candado: "M6 11h12v9H6zM9 11V8a3 3 0 0 1 6 0v3", copia: "M6 4h10l3 3v13H5V4zM9 4v5h6V4M8 20v-6h8v6", nube: "M7 18a4 4 0 0 1-.5-8A6 6 0 0 1 18 9.500 4.200 4.200 0 0 1 17.500 18z",
  moneda: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM15.500 8.800a4.300 4.300 0 1 0 0 6.400M7.500 11h5M7.500 13.300h4.500", etiqueta: "M4 4h8l8 8-8 8-8-8zM8 8h.01", pestanas: "M4 5h7v7H4zM13 5h7v7h-7zM4 14h7v6H4zM13 14h7v6h-7z", aviso: "M12 4l9 16H3zM12 10v4M12 17h.01", mas: "M12 5v14M5 12h14",
};
export function Icono({ n, t = 22 }: { n: string; t?: number }) {
  return <svg aria-hidden="true" width={t} height={t} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flex: "none", display: "block" }}><path d={D[n] ?? ""} /></svg>;
}
