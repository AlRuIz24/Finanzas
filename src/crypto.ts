// Cifrado de extremo a extremo: la contraseña nunca sale del dispositivo; Google/Apple solo ven un blob cifrado.
// PBKDF2-SHA256 (600.000 iteraciones) → AES-256-GCM, con sal e IV aleatorios en cada cifrado.
const ITER = 600_000;
const b64 = (u: Uint8Array) => { let s = ""; for (const x of u) s += String.fromCharCode(x); return btoa(s); };
const unb64 = (s: string) => Uint8Array.from(atob(s), c => c.charCodeAt(0));

async function key(pass: string, salt: Uint8Array, iter: number) {
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(pass.normalize("NFKC")), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", salt: salt as BufferSource, iterations: iter, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}

export interface Envelope { app: "finanzas"; v: 1; iter: number; salt: string; iv: string; ct: string }

export async function encryptJson(data: unknown, pass: string, iter = ITER): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await key(pass, salt, iter), new TextEncoder().encode(JSON.stringify(data)));
  const env: Envelope = { app: "finanzas", v: 1, iter, salt: b64(salt), iv: b64(iv), ct: b64(new Uint8Array(ct)) };
  return JSON.stringify(env);
}

export class WrongPassphrase extends Error { constructor() { super("Contraseña incorrecta o archivo dañado"); } }

export async function decryptJson<T = unknown>(text: string, pass: string): Promise<T> {
  let env: Envelope; try { env = JSON.parse(text); } catch { throw new Error("El archivo no es una copia de Finanzas"); }
  if (env.app !== "finanzas" || env.v !== 1) throw new Error("El archivo no es una copia de Finanzas");
  try {
    const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(env.iv) as BufferSource }, await key(pass, unb64(env.salt), env.iter), unb64(env.ct) as BufferSource);
    return JSON.parse(new TextDecoder().decode(pt));
  } catch { throw new WrongPassphrase(); }
}

/** PIN de la app: guardamos solo un hash con sal (no el PIN). */
export async function hashPin(pin: string, saltB64?: string) {
  const salt = saltB64 ? unb64(saltB64) : crypto.getRandomValues(new Uint8Array(16));
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(pin), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt: salt as BufferSource, iterations: 200_000, hash: "SHA-256" }, base, 256);
  return { salt: b64(salt), hash: b64(new Uint8Array(bits)) };
}
