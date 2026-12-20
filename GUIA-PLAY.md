# Llevar Finanzas a Google Play (con Capacitor)

La app de Android es **la misma web empaquetada**: mismo código, pero con su **almacenamiento propio** (no usa el de Chrome). Se compila gratis en GitHub, sin instalar nada en tu ordenador.

## 0 · Antes de nada: el identificador de la app
En `capacitor.config.json` pone `"appId": "app.finanzas.personal"`. **Una vez subida a Google Play no se puede cambiar.** Si quieres otro (por ejemplo `es.tunombre.finanzas`), cámbialo ahora, antes de la primera compilación.

## 1 · Probar en móviles (sin Google Play)
1. En GitHub: **Actions → Compilar Android → Run workflow**, tipo `apk`.
2. Cuando termine (unos 5-10 min), entra en la ejecución y descarga **finanzas-apk** (un .zip con `app-debug.apk`).
3. Pásalo al móvil e instálalo (Android pedirá permitir «instalar apps desconocidas»).
- **Muy importante:** cada APK de prueba se firma con una clave distinta. Para actualizar hay que **desinstalar la anterior, y se pierden sus datos**. Haz antes «Guardar copia cifrada» (Ajustes → Copia de seguridad) y restáurala después.
- En la app de Android **no funcionan** «Compartir → Finanzas» (eso es solo de la web instalada) ni la sincronización con Google Drive (Google no permite iniciar sesión dentro de apps así). Usa «Importar» y las copias cifradas.

## 2 · Cuenta de Google Play (una vez)
1. Crea la cuenta de desarrollador (pago único de 25 $) en https://play.google.com/console.
2. Si es cuenta **personal** creada después del 13/11/2023: necesitas **12 personas** probando la app en una **prueba cerrada durante 14 días seguidos** antes de poder publicarla. Tu familia y amigos sirven.

## 3 · Clave de subida (una vez, la guardas tú)
En un ordenador con Java (`keytool`):

    keytool -genkeypair -v -keystore subida.jks -alias subida -keyalg RSA -keysize 2048 -validity 10000

Te pedirá una contraseña. **Guarda `subida.jks` y la contraseña en un sitio seguro (no en GitHub).**
Luego, en GitHub: **Settings → Secrets and variables → Actions → New repository secret**, crea 4:

| Nombre | Valor |
|---|---|
| `UPLOAD_KEYSTORE_BASE64` | el contenido de `subida.jks` en base64 (Linux/Mac: `base64 -w0 subida.jks`; Windows PowerShell: `[Convert]::ToBase64String([IO.File]::ReadAllBytes("subida.jks"))`) |
| `UPLOAD_KEYSTORE_PASSWORD` | la contraseña del almacén |
| `UPLOAD_KEY_ALIAS` | `subida` |
| `UPLOAD_KEY_PASSWORD` | la contraseña de la clave (la misma si no te pidió otra) |

## 4 · Compilar el paquete para Google Play
**Actions → Compilar Android → Run workflow**, tipo `aab`. Descarga **finanzas-aab** (`app-release.aab`).
Cada subida necesita un número de versión mayor: se pone solo (número de ejecución).

## 5 · Subirla
1. Play Console → **Crear app** → rellena nombre, idioma, «App», «Gratuita».
2. **Pruebas cerradas** → crea una lista con los 12+ correos de tus probadores → sube el `.aab` → envía a revisión.
3. Rellena **Contenido de la app**: política de privacidad (URL pública), formulario de **seguridad de los datos**, **declaración de funciones financieras** (es obligatoria aunque no ofrezcas ninguna) y clasificación de contenido.
4. Pasados 14 días con 12 probadores: **Solicitar acceso a producción**.

## Datos y privacidad en la app de Android
- Los datos están en el almacenamiento privado de la app. Se pierden si **desinstalas** o **borras los datos** de la app: guarda copias cifradas.
- La copia automática de Android a la nube de Google está **desactivada** a propósito (`allowBackup=false`): tus datos solo salen del móvil si tú exportas una copia.
