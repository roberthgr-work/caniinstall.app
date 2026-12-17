# Amigo secreto

App de Next.js con Auth.js (NextAuth v5) para organizar un amigo secreto.

1. El organizador **entra** (Google o enlace por correo) y crea el grupo con los nombres.
2. Cada participante recibe **su propio enlace de invitación** (por WhatsApp, SMS…).
3. Al abrirlo, **confirma entrando con Google o con el enlace que le llega a su correo**. Así queda comprobado que el correo es suyo.
4. Tras el sorteo, cada uno recibe **por correo** el nombre de su amigo secreto. El resultado no aparece en ninguna pantalla.

Los niños pueden usar el correo de su madre, padre o tutor: un mismo correo puede confirmar a varias personas.

## Desplegar en Vercel

1. **Importa el repositorio** en Vercel (*Add New… → Project*).
   - **Root Directory:** `amigo-secreto`
   - Framework: Next.js (se detecta solo). Instala con pnpm.
2. **Base de datos:** *Storage → Create → Upstash (Redis)* y conéctala al proyecto. Vercel crea `KV_REST_API_URL` y `KV_REST_API_TOKEN`.
3. **Auth.js:** añade `AUTH_SECRET` (genéralo con `npx auth secret` o `openssl rand -base64 33`).
4. **Correo:** crea una cuenta en [Resend](https://resend.com), verifica tu dominio y añade `RESEND_API_KEY` y `EMAIL_FROM` (p. ej. `Amigo secreto <amigo@tudominio.com>`).
   > Sin dominio verificado, Resend solo deja enviar a tu propio correo. Sirve para probar, pero no para el juego.
5. **Google (opcional):** en [Google Cloud Console](https://console.cloud.google.com/apis/credentials) crea un *OAuth client ID* de tipo *Web application*:
   - *Authorized redirect URI:* `https://TU-APP.vercel.app/api/auth/callback/google`
   - Copia los valores en `AUTH_GOOGLE_ID` y `AUTH_GOOGLE_SECRET`. Si no los pones, solo aparece el acceso por correo.
6. **Opcional:**
   - `APP_URL` — URL pública de la app.
   - `ORGANIZER_EMAILS` — lista de correos que pueden crear grupos. Vacía = cualquiera que entre.
   - `CREATE_SECRET` — activa la API que usa el script de la primera sesión.
7. *Deploy*.

## Crear la primera sesión

Puedes crearla desde la web (entra y pega los nombres) o con el script, que ya trae los 17 participantes:

```bash
cd amigo-secreto
CREATE_SECRET=tu-clave ORGANIZADOR_EMAIL=tu@correo.com FECHA=2026-12-24 PRESUPUESTO="20 €" \
  pnpm primera-sesion https://tu-app.vercel.app
```

El grupo queda a nombre de `ORGANIZADOR_EMAIL`, que además recibe un correo con el enlace a su panel. Entra con ese correo (Google o enlace) y lo verás en **Mis grupos**. `FECHA` y `PRESUPUESTO` son opcionales y se pueden cambiar desde el panel.

## Desarrollo local

```bash
cd amigo-secreto
pnpm install
pnpm dev
```

Sin variables de entorno funciona con una base de datos en memoria. Los correos (también los enlaces para entrar) se muestran en la consola.

## Detalles

- **Sesiones:** JWT en cookie. Un adaptador propio de Auth.js (`lib/auth-adapter.ts`) guarda en Redis los usuarios, las cuentas vinculadas y los tokens de un solo uso de los enlaces por correo.
- **Panel del organizador:** `/o/<id>`. Solo lo abre quien creó el grupo, con la sesión iniciada.
- **Google y correo** se unen en una sola cuenta si comparten dirección (Google verifica el correo).
- **Nombres repetidos** se distinguen solos: «María» y «María (2)».
- **El sorteo** baraja a los confirmados en un único círculo: nadie se regala a sí mismo.
- **Datos en Redis:** `g:<id>` (juego), `g:<id>:p` (participantes), `inv:<token>` (invitaciones), `owner:<correo>` (grupos de cada organizador), `auth:*` (Auth.js).
