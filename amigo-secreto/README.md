# Amigo secreto

App de Next.js para organizar un amigo secreto. Cada participante:

1. recibe **su propio enlace de invitación** (por WhatsApp, SMS, etc.),
2. escribe su correo y **confirma desde el email** que le llega («✅ Sí, participo»),
3. tras el sorteo, recibe **por correo** el nombre de su amigo secreto.

El organizador tiene un panel privado (`/o/<id>?k=<clave>`) para copiar las invitaciones, ver quién confirmó y sortear. El resultado no se muestra en ninguna pantalla.

## Desplegar en Vercel

1. **Importa el repositorio** en Vercel → *Add New… → Project*.
   - **Root Directory:** `amigo-secreto`
   - Framework: Next.js (se detecta solo). Instala con pnpm.
2. **Base de datos:** en el proyecto, *Storage → Create → Upstash (Redis)* y conéctala. Vercel crea `KV_REST_API_URL` y `KV_REST_API_TOKEN`.
3. **Correo:** crea una cuenta en [Resend](https://resend.com), verifica tu dominio y añade en *Settings → Environment Variables*:
   - `RESEND_API_KEY`
   - `EMAIL_FROM` — p. ej. `Amigo secreto <amigo@tudominio.com>`
   > Sin dominio verificado, Resend solo deja enviar a tu propio correo (útil para probar, no para el juego).
4. **Opcional:**
   - `APP_URL` — la URL pública (p. ej. `https://amigo-secreto.vercel.app`). Si no está, se usa la de producción de Vercel.
   - `CREATE_SECRET` — si la defines, hace falta para crear juegos (evita que extraños usen tu app para mandar correos).
5. *Deploy*.

## Crear la primera sesión

Con la app desplegada:

```bash
cd amigo-secreto
CREATE_SECRET=tu-clave pnpm primera-sesion https://tu-app.vercel.app
```

Imprime el enlace de tu panel y los 17 enlaces de invitación. Variables opcionales: `FECHA=2026-12-24`, `PRESUPUESTO="20 €"`, `ORGANIZADOR_EMAIL=tu@correo.com` (te manda el enlace del panel por correo). También puedes crear el grupo desde la página de inicio pegando los nombres.

## Desarrollo local

```bash
cd amigo-secreto
pnpm install
pnpm dev
```

Sin variables de entorno funciona con una base de datos en memoria, y los correos se muestran en la consola (incluido el enlace de confirmación).

## Detalles

- La confirmación se hace con un botón y no al abrir el enlace, para que los antivirus de correo no confirmen solos.
- El enlace de confirmación caduca a los 3 días. Se permiten como mucho 3 correos por persona y hora.
- Los nombres repetidos se distinguen solos: «María» y «María (2)».
- El sorteo baraja a los confirmados en un único círculo: nadie se regala a sí mismo.
- Datos en Redis: `g:<id>` (juego), `g:<id>:p` (hash de participantes), `inv:<token>` e `cf:<token>` (enlaces).
