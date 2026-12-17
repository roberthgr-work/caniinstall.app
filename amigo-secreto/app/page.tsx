import Link from "next/link";
import { currentEmail } from "@/auth";
import { Gift } from "@/components/Gift";
import { ActionForm, Submit } from "@/components/client";
import { canOrganize, listOwned } from "@/lib/game";
import { createAction } from "./actions";

export default async function Home() {
  const email = await currentEmail();
  const groups = email ? await listOwned(email) : [];
  const allowed = canOrganize(email);

  return (
    <>
      <header className="top">
        <div className="hero">
          <div>
            <h1>Amigo secreto</h1>
            <p>Escribe los nombres, manda a cada uno su enlace por WhatsApp y que confirme con Google o su correo. El sorteo llega por email: ni tú sabrás quién le regala a quién.</p>
            {!email && (
              <div className="actions">
                <Link className="btn gold" href="/entrar">Entrar para crear un grupo</Link>
              </div>
            )}
          </div>
          <Gift />
        </div>
      </header>
      <main>
        {groups.length > 0 && (
          <section className="panel">
            <h2>Mis grupos</h2>
            <ul className="groups">
              {groups.map((g) => (
                <li key={g.id}>
                  <Link href={`/o/${g.id}`}>
                    <b>{g.title}</b>
                    <span>{new Date(g.createdAt).toLocaleDateString("es-ES", { day: "numeric", month: "short", year: "numeric" })} ›</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        {email && allowed && (
          <section className="panel">
            <h2>Crea un grupo</h2>
            <p className="lead">Solo hace falta un nombre y la lista de participantes.</p>
            <ActionForm action={createAction} hidden={{}}>
              <label htmlFor="title">Nombre del grupo</label>
              <input id="title" name="title" required maxLength={80} autoCapitalize="sentences" autoComplete="off" enterKeyHint="next" placeholder="Ej.: Navidad en familia 2026" />
              <label htmlFor="names">Participantes (uno por línea)</label>
              <textarea id="names" name="names" required rows={8} autoCapitalize="words" autoComplete="off" autoCorrect="off" spellCheck={false} placeholder={"Abuela Rosa\nPablo\nLucía"} />
              <div className="row">
                <div>
                  <label htmlFor="date">¿Qué día se dan los regalos?</label>
                  <input id="date" name="date" type="date" />
                </div>
                <div>
                  <label htmlFor="budget">Presupuesto por regalo</label>
                  <input id="budget" name="budget" maxLength={30} autoComplete="off" enterKeyHint="next" placeholder="Ej.: 20 €" />
                </div>
              </div>
              <label htmlFor="note">Mensaje para todos (opcional)</label>
              <input id="note" name="note" maxLength={300} autoComplete="off" autoCapitalize="sentences" enterKeyHint="done" placeholder="Ej.: Nos vemos en casa de la abuela a las 18:00" />
              <div className="actions">
                <Submit pending="Creando…">Crear grupo →</Submit>
              </div>
            </ActionForm>
          </section>
        )}
        {email && !allowed && <p className="note warn">Tu cuenta ({email}) no tiene permiso para crear grupos en esta app.</p>}

        <section className="panel">
          <h2>Así funciona</h2>
          <ol className="lead" style={{ paddingLeft: "1.2em", marginBottom: 0 }}>
            <li>Entras y creas el grupo con los nombres.</li>
            <li>Mandas a cada persona su enlace (por WhatsApp, SMS o como quieras).</li>
            <li>Cada una confirma con Google o con el enlace que le llega a su correo.</li>
            <li>Cuando estén todos, pulsas «Sortear»: cada uno recibe por correo a quién le regala.</li>
          </ol>
        </section>
      </main>
    </>
  );
}
