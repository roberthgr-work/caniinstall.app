# Amigo secreto

App de Next.js con Auth.js (NextAuth v5) para organizar un amigo secreto.

1. El organizador **entra** (Google o enlace por correo) y crea el grupo con los nombres.
2. Cada participante recibe **su propio enlace de invitación** (por WhatsApp, SMS…).
3. Al abrirlo, **confirma entrando con Google o con el enlace que le llega a su correo**. Así queda comprobado que el correo es suyo.
4. Tras el sorteo, cada uno recibe **por correo** el nombre de su amigo secreto. También puede verlo en su invitación, pero **solo entrando con el correo con el que confirmó**.

Los niños pueden usar el correo de su madre, padre o tutor: un mismo correo puede confirmar a varias personas.

## Privacidad: solo cada persona sabe a quién le tocó

- El resultado se manda solo al correo de cada persona, y en la web solo lo ve quien entra con ese mismo correo. El navegador de cualquier otra persona nunca recibe el nombre.
- El panel del organizador no muestra las parejas en ningún momento.
- **El organizador solo puede confirmar una plaza** (la suya). Como tiene todos los enlaces, así no puede confirmar a nombre de otros para recibir su resultado.
- No existe la confirmación manual: cada persona confirma ella misma.
- Si alguien confirma una plaza que no es suya, quien debía ocuparla lo ve al abrir su enlace. El organizador puede **liberar la plaza** sin ver nada.
- En la base de datos, las parejas se guardan **cifradas** (AES-256-GCM con `RESULTS_SECRET` o `AUTH_SECRET`). Ver la base de datos no basta para saberlas; haría falta además la clave del servidor.
- Límite: un correo compartido (por ejemplo, el de una madre para su hijo) recibe los resultados de todas las personas que confirmó.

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
   - `RESULTS_SECRET` — clave para cifrar el sorteo. Si no la pones, se usa `AUTH_SECRET`. No la cambies después de sortear: los resultados ya no se podrían leer.
7. *Deploy*.

## Crear la primera sesión

Puedes crearla desde la web (entra y pega los nombres) o con el script, que ya trae los 17 participantes:

```bash
cd amigo-secreto
CREATE_SECRET=tu-clave ORGANIZADOR_EMAIL=tu@correo.com FECHA=2026-12-24 PRESUPUESTO="20 €" \
  pnpm primera-sesion https://tu-app.vercel.app
```

El grupo queda a nombre de `ORGANIZADOR_EMAIL`, que además recibe un correo con el enlace a su panel. Entra con ese correo (Google o enlace) y lo verás en **Mis grupos**. `FECHA` y `PRESUPUESTO` son opcionales y se pueden cambiar desde el panel.

**Quién no debe tocarle a quién** lo configura solo quien organiza, desde su panel («Parejas que no se regalan»), antes del sorteo. Por ejemplo, Elisa ↔ Larisa (madre e hija): ninguna de las dos le tocará a la otra, en ningún sentido. Nadie más ve ni puede cambiar esas parejas.

## Casos especiales

| Qué pasa | Qué hace la app |
| --- | --- |
| Alguien no puede ir **antes** del sorteo | Pulsa «Dejar el juego» en su invitación (o quien organiza lo quita de la lista). No entra en el sorteo. |
| Alguien se retira **después** del sorteo (p. ej. Alex) | Quien regalaba a Alex pasa a regalarle a quien le tocaba a Alex. Solo esa persona recibe un correo «🔄 Cambio en tu amigo secreto». Si eso rompería una pareja excluida, se intercambia con otra persona (2 correos). Solo si no hay otra salida se vuelve a sortear entre los que quedan. |
| Quien organiza se entera por teléfono | En el panel, «¿Ya no puede participar?» → «Sacar del sorteo». Mismo arreglo mínimo. |
| Alguien confirma **tarde** | Se le avisa de que el sorteo ya se hizo y a quien organiza le llega un correo. En el panel aparece «Confirmó tarde» → «Incluir en el sorteo»: entra en el círculo y solo a una persona le cambia su amigo secreto. |
| Las parejas excluidas hacen imposible el sorteo | El panel lo avisa y no deja sortear hasta que se quite una pareja o confirme más gente. |
| Quedarían menos de 3 personas | No se permite la salida: hay que hablarlo con el grupo. |

En todos los casos nadie, tampoco quien organiza, ve quién le regala a quién: el panel solo muestra a quién se le envió el correo.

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
