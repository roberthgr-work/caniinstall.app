import { Gift } from "@/components/Gift";
import { ActionForm, Submit } from "@/components/client";
import { createAction } from "./actions";

export const dynamic = "force-dynamic";

export default function Home() {
  const needsSecret = Boolean(process.env.CREATE_SECRET);
  return (
    <>
      <header className="top">
        <div className="hero">
          <div>
            <h1>Amigo secreto</h1>
            <p>Escribe los nombres, manda a cada uno su enlace por WhatsApp y que confirme con su correo. El sorteo llega por email: ni tú sabrás quién le regala a quién.</p>
          </div>
          <Gift />
        </div>
      </header>
      <main>
        <section className="panel">
          <h2>Crea tu grupo</h2>
          <p className="lead">Solo hace falta un nombre y la lista de participantes.</p>
          <ActionForm action={createAction} hidden={{}}>
            <label htmlFor="title">Nombre del grupo</label>
            <input id="title" name="title" required maxLength={80} placeholder="Ej.: Navidad en familia 2026" />
            <label htmlFor="names">Participantes (uno por línea)</label>
            <textarea id="names" name="names" required rows={8} placeholder={"Abuela Rosa\nPablo\nLucía"} />
            <div className="row">
              <div>
                <label htmlFor="date">¿Qué día se dan los regalos?</label>
                <input id="date" name="date" type="date" />
              </div>
              <div>
                <label htmlFor="budget">Presupuesto por regalo</label>
                <input id="budget" name="budget" maxLength={30} placeholder="Ej.: 20 €" />
              </div>
            </div>
            <label htmlFor="note">Mensaje para todos (opcional)</label>
            <input id="note" name="note" maxLength={300} placeholder="Ej.: Nos vemos en casa de la abuela a las 18:00" />
            <label htmlFor="organizerEmail">Tu correo, para mandarte el enlace de tu panel (opcional)</label>
            <input id="organizerEmail" name="organizerEmail" type="email" autoComplete="email" placeholder="tu@correo.com" />
            {needsSecret && (
              <>
                <label htmlFor="secret">Clave para crear juegos</label>
                <input id="secret" name="secret" type="password" required />
              </>
            )}
            <div className="actions">
              <Submit pending="Creando…">Crear grupo →</Submit>
            </div>
          </ActionForm>
        </section>
        <section className="panel">
          <h2>Así funciona</h2>
          <ol className="lead" style={{ paddingLeft: "1.2em", marginBottom: 0 }}>
            <li>Creas el grupo y recibes tu panel de organizador.</li>
            <li>Mandas a cada persona su enlace (por WhatsApp, SMS o como quieras).</li>
            <li>Cada una escribe su correo y pulsa «Sí, participo» en el email que le llega.</li>
            <li>Cuando estén todos, pulsas «Sortear»: cada uno recibe por correo a quién le regala.</li>
          </ol>
        </section>
      </main>
    </>
  );
}
