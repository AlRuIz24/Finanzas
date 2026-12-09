// Google Drive, carpeta privada de la app (scope drive.appdata): ni siquiera aparece en el Drive del usuario y la app
// no puede ver nada más. Necesita un «ID de cliente OAuth» de Google Cloud (tipo Aplicación web / Android).
import type { CloudProvider } from "./sync";

const FILE = "finanzas.enc", API = "https://www.googleapis.com";
declare global { interface Window { google?: any } }

export function loadGis(): Promise<void> {
  return new Promise((ok, ko) => {
    if (window.google?.accounts?.oauth2) return ok();
    const s = document.createElement("script"); s.src = "https://accounts.google.com/gsi/client"; s.onload = () => ok(); s.onerror = () => ko(new Error("No se pudo cargar el inicio de sesión de Google")); document.head.appendChild(s);
  });
}

/** Hace falta que la persona vuelva a dar permiso (el acceso silencioso no es posible). */
export class NeedAuth extends Error {}
let cache: { id: string; token: string; exp: number } | null = null;

/** Token de acceso a Drive. `silent`: sin ventanas (para sincronizar sola); si Google no lo concede sin preguntar, lanza NeedAuth. */
export function googleToken(clientId: string, silent = false): Promise<string> {
  if (cache && cache.id === clientId && cache.exp > Date.now() + 60000) return Promise.resolve(cache.token);
  return new Promise(async (ok, ko) => {
    const fail = (m: string) => ko(silent ? new NeedAuth(m) : new Error(m));
    try { await loadGis(); } catch (e) { return ko(e); }
    const timer = setTimeout(() => fail("Google no respondió"), silent ? 15000 : 180000);
    window.google.accounts.oauth2.initTokenClient({ client_id: clientId, scope: "https://www.googleapis.com/auth/drive.appdata",
      callback: (r: any) => { clearTimeout(timer); if (r.access_token) { cache = { id: clientId, token: r.access_token, exp: Date.now() + (Number(r.expires_in) || 3600) * 1000 }; ok(r.access_token); } else fail(r.error_description || r.error || "Google no dio permiso"); },
      error_callback: (e: any) => { clearTimeout(timer); fail(e?.message || e?.type || "Google no dio permiso"); } }).requestAccessToken({ prompt: silent ? "none" : "" });
  });
}

/** `f` es inyectable para poder probarlo sin red. */
export function driveProvider(token: string, f: typeof fetch = fetch): CloudProvider {
  const H = { Authorization: `Bearer ${token}` };
  const find = async () => {
    const r = await f(`${API}/drive/v3/files?spaces=appDataFolder&q=${encodeURIComponent(`name='${FILE}'`)}&fields=files(id)`, { headers: H });
    if (!r.ok) throw new Error(`Drive ${r.status}`); return ((await r.json()).files?.[0]?.id as string | undefined) ?? null;
  };
  return {
    name: "Google Drive",
    async read() { const id = await find(); if (!id) return null; const r = await f(`${API}/drive/v3/files/${id}?alt=media`, { headers: H }); if (!r.ok) throw new Error(`Drive ${r.status}`); return r.text(); },
    async write(text) {
      const id = await find();
      if (id) { const r = await f(`${API}/upload/drive/v3/files/${id}?uploadType=media`, { method: "PATCH", headers: { ...H, "Content-Type": "text/plain" }, body: text }); if (!r.ok) throw new Error(`Drive ${r.status}`); return; }
      const b = "finanzas-boundary";
      const body = `--${b}\r\nContent-Type: application/json\r\n\r\n${JSON.stringify({ name: FILE, parents: ["appDataFolder"] })}\r\n--${b}\r\nContent-Type: text/plain\r\n\r\n${text}\r\n--${b}--`;
      const r = await f(`${API}/upload/drive/v3/files?uploadType=multipart`, { method: "POST", headers: { ...H, "Content-Type": `multipart/related; boundary=${b}` }, body }); if (!r.ok) throw new Error(`Drive ${r.status}`);
    },
  };
}
