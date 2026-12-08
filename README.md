# Finanzas (app móvil)
`npm install` · `npm run dev` (verla) · `npm test` · `npm run build`.

Hecho: lectura/categorización (verificada contra la versión Python), pantallas Resumen/Inversión/Movimientos, ciclos de tarjeta,
pagos de tarjeta, inversión (mínimo entre invertido y valor), datos locales, cifrado AES-256-GCM, sincronización con Google Drive
(carpeta privada de la app), copia cifrada en archivo (válida para iCloud Drive / Archivos) y PIN.

## Activar Google Drive (una sola vez, gratis)
1. console.cloud.google.com → proyecto nuevo → «APIs y servicios» → habilitar **Google Drive API**.
2. «Pantalla de consentimiento OAuth» → Externo → añade tu correo como usuario de prueba.
3. «Credenciales» → Crear ID de cliente OAuth → **Aplicación web** → «Orígenes JavaScript autorizados»: la dirección donde alojes la app.
4. Copia el ID (`xxxx.apps.googleusercontent.com`) en Ajustes → Sincronizar con Google Drive.

## Pendiente
Biometría y cifrado en reposo con SQLCipher (requieren Capacitor), iCloud automático (requiere plugin nativo y cuenta Apple Developer),
publicación en Play Store. Ya incluido: bonificaciones, tramos de interés y optimizador de saldos/traspasos.
Guía de Google: GUIA-GOOGLE.md
