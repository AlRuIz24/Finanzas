// ── ID de cliente de Google (opcional) ──
// Pégalo aquí UNA vez (entre las comillas) y nadie más tendrá que escribir ningún ID: solo elegirán su cuenta de Google.
// No es un secreto: es público por diseño (va dentro de cualquier web que use «Iniciar sesión con Google»).
// Cómo conseguirlo: GUIA-GOOGLE.md. Si lo dejas vacío, cada persona lo escribe en ⚙️ Ajustes como hasta ahora.
export const GOOGLE_CLIENT_ID = "668892795373-l61s3phi06j2hhvs9tc3io9gm8ivuf7c.apps.googleusercontent.com";

// ── Versión Premium ──
// false = todo abierto y gratis para todo el mundo (así se lanza). true = se ponen los candados de premium.ts.
// No lo pongas a true hasta que el cobro de Google Play esté conectado: nadie podría desbloquear nada.
export const PREMIUM_ACTIVO: boolean = false;
export const PREMIUM_PRECIO = "9,99 €";
