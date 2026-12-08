# Instalar Finanzas en tu móvil

## Camino A (recomendado): como app instalable desde el navegador — Android e iPhone, gratis
Necesitas una cuenta de GitHub (gratis) y subir esta carpeta a un repositorio nuevo llamado `finanzas`.

1. github.com → **New repository** → nombre `finanzas` → Public (Pages gratis lo exige) → Create. *Tus datos no van al repositorio: solo el programa.*
2. En el repositorio: **Add file → Upload files** → arrastra TODO el contenido de esta carpeta (incluida `.github`; si el navegador no deja subir carpetas ocultas, usa GitHub Desktop) → Commit.
3. **Settings → Pages → Source: GitHub Actions**. Espera 2 minutos (pestaña Actions, “Publicar web” en verde).
4. Tu dirección será `https://TU-USUARIO.github.io/finanzas/`. Ábrela en el móvil:
   - **Android (Chrome):** menú ⋮ → *Instalar app* / *Añadir a pantalla de inicio*.
   - **iPhone (Safari):** botón Compartir → *Añadir a pantalla de inicio*.
5. Ya funciona sin conexión y con tu icono. Los datos se guardan en ese móvil.
6. En Ajustes, pon un PIN y activa copias (archivo cifrado o Google Drive; ver README para el ID de cliente de Google, con tu dirección del paso 4 como origen autorizado).

Nota iPhone: si no usas la app durante varias semanas, iOS puede borrar los datos de una web instalada. Haz una copia cifrada de vez en cuando o activa Drive.

## Camino B: archivo APK para Android
Repositorio → **Actions → Compilar Android → Run workflow**. Al terminar, descarga `finanzas-apk` (zip con `app-debug.apk`), pásalo al móvil e instálalo (Android pedirá permitir instalar apps desconocidas). Es una versión de pruebas; para Play Store hará falta firmarla y una cuenta de desarrollador (25 € una sola vez).
