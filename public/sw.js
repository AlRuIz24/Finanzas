// Funciona sin conexión: guarda la app la primera vez y luego la sirve desde el móvil. Tus datos nunca pasan por aquí.
// También recibe los archivos que compartes desde otra app (el Excel del banco): los deja un momento en la caché de este dispositivo y abre la app para importarlos.
const V = "finanzas-v2", C = "finanzas-compartido";
self.addEventListener("install", e => { self.skipWaiting(); e.waitUntil(caches.open(V).then(c => c.addAll(["./", "./manifest.webmanifest", "./icon-192.png"]))); });
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V && k !== C).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("fetch", e => {
  const r = e.request, u = new URL(r.url);
  if (r.method === "POST" && u.origin === location.origin && u.pathname.endsWith("/compartir")) {
    e.respondWith((async () => {
      let n = 0;
      try {
        const fd = await r.formData(), files = fd.getAll("archivo").filter(f => typeof f !== "string"), c = await caches.open(C);
        for (const k of await c.keys()) await c.delete(k);
        for (const f of files) { await c.put(new Request(new URL(`compartido/${n}/${encodeURIComponent(f.name || "archivo")}`, self.registration.scope).href), new Response(f, { headers: { "content-type": f.type || "application/octet-stream" } })); n++; }
      } catch { /* si algo falla, se abre la app sin archivos */ }
      return Response.redirect(new URL("./?compartido=" + n, self.registration.scope).href, 303);
    })());
    return;
  }
  if (r.method !== "GET" || u.origin !== location.origin) return;   // Google/Drive van directos
  e.respondWith(fetch(r).then(res => { if (res.ok) { const c = res.clone(); caches.open(V).then(x => x.put(r, c)); } return res; }).catch(() => caches.match(r).then(m => m || caches.match("./"))));
});
