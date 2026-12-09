# Conseguir el «ID de cliente» de Google (una sola vez, gratis, ~10 minutos)

Sirve para que la app guarde tu copia **cifrada** en una carpeta privada de tu Google Drive. Nadie más la ve y la app no puede tocar nada más de tu Drive.
Los nombres de los menús de Google cambian de vez en cuando; si algo no se llama igual, busca el equivalente.

1. Entra en **console.cloud.google.com** con tu cuenta de Google. Acepta los términos si es la primera vez.
2. Arriba, junto al logo, pulsa el selector de proyecto → **Proyecto nuevo** → nombre `finanzas` → **Crear**. Asegúrate de que queda seleccionado.
3. Menú ☰ → **APIs y servicios** → **Biblioteca** → busca **Google Drive API** → **Habilitar**.
4. Menú ☰ → **Google Auth Platform** (antes «Pantalla de consentimiento de OAuth») → **Comenzar**:
   - Nombre de la aplicación: `Finanzas`; correo de asistencia: el tuyo.
   - Público: **Externo**. Correo de contacto: el tuyo. Acepta y **Crear**.
5. En esa misma sección, **Acceso a los datos** (Data access) → **Añadir o quitar permisos** → busca `drive.appdata` y marca
   *«Ver y gestionar sus propios datos de configuración en Google Drive»* (`.../auth/drive.appdata`) → **Actualizar** → **Guardar**.
6. **Público** (Audience): si pone «Pruebas», añade tu correo (y el de tu familia) en **Usuarios de prueba**.
   Alternativa: pulsa **Publicar aplicación**; este permiso no es sensible, así que no suele pedir verificación y evitas la lista de usuarios de prueba.
7. **Clientes** (Clients) → **Crear cliente** → tipo **Aplicación web** → nombre `finanzas-web`.
   En **Orígenes de JavaScript autorizados** → **Añadir URI** → pega la dirección que te muestra la app en ⚙️ Ajustes (sin barra final), por ejemplo
   `https://tu-usuario.github.io`. Déjalo vacío en «URI de redirección». **Crear**.
8. Copia el **ID de cliente** (acaba en `.apps.googleusercontent.com`) y pégalo en la app: ⚙️ Ajustes → *Sincronizar con Google Drive*.
9. Pon tu contraseña de cifrado (mínimo 8 caracteres) y pulsa **Sincronizar ahora**. Google te pedirá permiso; si avisa de «aplicación no verificada» es normal en una app propia:
   *Avanzado → Ir a Finanzas*. En el segundo dispositivo, repite 8 y 9 con el **mismo ID** y la **misma contraseña**.

Si Google dice «redirect_uri_mismatch» / «origin_mismatch», el origen del paso 7 no coincide exactamente con la dirección desde la que abres la app.
Aviso: si olvidas la contraseña de cifrado, nadie puede recuperar la copia.

---

## Para que nadie tenga que escribir el ID (tú, tu familia…)

El ID de cliente **no es un secreto**: es público por diseño. Puedes dejarlo escrito en la propia app y así nadie tendrá que
pegarlo: solo elegirán su cuenta de Google.

1. Abre en GitHub el archivo `src/config.ts` → lápiz ✏️ (Edit).
2. Pega tu ID entre las comillas: `export const GOOGLE_CLIENT_ID = "1234-abc.apps.googleusercontent.com";`
3. Guarda con «Commit changes». Espera al tick verde en la pestaña Actions.

**Para que tu familia pueda entrar con sus cuentas de Google** (si no, solo entran las que añadiste como «usuarios de prueba»):
en Google Cloud → «APIs y servicios» → «Pantalla de consentimiento de OAuth» → **Publicar la aplicación** (pasarla de «Prueba» a «En producción»).
Como la app solo pide el permiso `drive.appdata` (una carpeta privada de la app, que ni aparece en tu Drive), Google no exige verificación.
Puede que la primera vez vean un aviso de «app no verificada»: se pulsa «Configuración avanzada» → «Ir a …» y ya no vuelve a salir.

Cada persona usa **su propia cuenta de Google**: sus datos van a su carpeta privada y no se mezclan con los de otra persona
(salvo que dos dispositivos usen la misma cuenta, que es justo lo que quieres para tu PC y tu móvil).
