import { notFound, redirect } from "next/navigation";
import { currentEmail } from "@/auth";
import type { Metadata } from "next";
import { Avatar, Gift } from "@/components/Gift";
import { ActionForm, InviteActions, ShareButton, Submit, SureSubmit } from "@/components/client";
import { loadOwned, type Status } from "@/lib/game";
import { formatDate, inviteMessage } from "@/lib/format";
import { getOrigin } from "@/lib/origin";
import { adminAction } from "@/app/actions";

export const metadata: Metadata = { title: "Panel del amigo secreto", referrer: "no-referrer" };

const LABEL: Record<Status, string> = { pending: "Sin confirmar", confirmed: "Confirmado" };

export default async function Organizer({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ nuevo?: string }> }) {
  const { id } = await params;
  const { nuevo } = await searchParams;
  const email = await currentEmail();
  if (!email) redirect(`/entrar?next=${encodeURIComponent(`/o/${id}`)}`);
  const data = await loadOwned(id, email);
  if (!data) notFound();
  const { game, people } = data;
  const origin = await getOrigin();
  const hidden = { id };
  const link = (t: string) => `${origin}/i/${t}`;
  const msgFor = (name: string, t: string) => inviteMessage({ title: game.title, date: game.date, budget: game.budget, name, url: link(t) });

  const confirmed = people.filter((p) => p.status === "confirmed");
  const pct = people.length ? (confirmed.length / people.length) * 100 : 0;
  const missing = people.filter((p) => p.status !== "confirmed");
  const groupMsg =
    `🎁 ¡Amigo secreto «${game.title}»!` +
    (game.date ? `\n📅 ${formatDate(game.date)}` : "") +
    (game.budget ? `\n💶 Presupuesto: ${game.budget}` : "") +
    `\n\nBusca tu nombre, abre TU enlace y confirma con tu correo:\n\n` +
    missing.map((p) => `• ${p.name}: ${link(p.inviteToken)}`).join("\n");

  return (
    <>
      <header className="top">
        <div className="hero small">
          <div>
            <h1>{game.title}</h1>
            <p>
              Panel de organizador
              {game.date ? ` · ${formatDate(game.date)}` : ""}
              {game.budget ? ` · ${game.budget}` : ""}
            </p>
          </div>
          <Gift mark={game.drawnAt ? "✓" : "?"} />
        </div>
      </header>
      <main>
        {nuevo && (
          <div className="note">
            ✅ <b>¡Grupo creado!</b> Este es tu panel. Lo encontrarás siempre en <b>Mis grupos</b> al entrar con <b>{email}</b>.
          </div>
        )}

        <section className="panel progress" aria-label="Progreso">
          <div className="count">
            <span className="big">
              {confirmed.length} de {people.length}
            </span>
            <span style={{ color: "var(--mute)", fontWeight: 700 }}>confirmadas</span>
          </div>
          <div className="meter" aria-hidden="true">
            <i style={{ transform: `scaleX(${pct / 100})` }} />
          </div>
        </section>

        {game.drawnAt ? (
          <section className="panel center">
            <Gift mark="✓" className="giftbig" />
            <h2>¡Sorteo hecho!</h2>
            <p className="lead">
              Cada persona recibió por correo el nombre de su amigo secreto y puede verlo en su invitación entrando con su cuenta. 🔒 Nadie más puede verlo, tampoco tú.
            </p>
            <ul className="people" style={{ textAlign: "left" }}>
              {confirmed.map((p, i) => (
                <li key={p.id}>
                  <Avatar name={p.name} i={i} />
                  <div className="who">
                    <span className="name">
                      <b>{p.name}</b>
                      <span className={`tag ${p.resultSentAt ? "t-confirmed" : "t-awaiting"}`}>{p.resultSentAt ? "Correo enviado" : "Correo pendiente"}</span>
                    </span>
                    <span className="mail">{p.email}</span>
                  </div>
                </li>
              ))}
            </ul>
            {confirmed.some((p) => !p.resultSentAt) && (
              <ActionForm action={adminAction} hidden={{ ...hidden, op: "resend" }}>
                <div className="actions">
                  <Submit pending="Enviando…">✉️ Reenviar correos pendientes</Submit>
                </div>
              </ActionForm>
            )}
          </section>
        ) : (
          <>
            <section className="panel">
              <h2><span className="step">1</span>Manda las invitaciones</h2>
              <p className="lead">
                Cada persona tiene <b>su propio enlace</b>. Al abrirlo confirma con Google o con el enlace que le llega al correo.
              </p>
              {missing.length > 0 && (
                <div className="actions" style={{ marginTop: 0 }}>
                  <InviteActions
                    text={groupMsg}
                    shareLabel={`📤 Mandar todas al grupo (${missing.length})`}
                    copyLabel={`📋 Copiar mensaje para el grupo (${missing.length})`}
                    className="btn gold"
                    waClassName="btn wa"
                  />
                </div>
              )}
              <ul className="people">
                {people.map((p, i) => (
                  <li key={p.id}>
                    <Avatar name={p.name} i={i} />
                    <div className="who">
                      <span className="name">
                        <b>{p.name}</b>
                        <span className={`tag t-${p.status}`}>{LABEL[p.status]}</span>
                      </span>
                      {p.email && <span className="mail">{p.email}</span>}
                      {p.status !== "confirmed" && (
                        <span className="tools">
                          <InviteActions text={msgFor(p.name, p.inviteToken)} shareLabel={`📤 Enviar a ${p.name}`} />
                        </span>
                      )}
                      <details>
                        <summary>Más opciones</summary>
                        {p.status === "confirmed" && (
                          <ActionForm action={adminAction} hidden={{ ...hidden, op: "release", pid: p.id }}>
                            <p style={{ margin: "4px 0 0", fontSize: 15, color: "var(--mute)" }}>
                              ¿No fue {p.name} quien confirmó? Libera la plaza y vuelve a mandarle su enlace.
                            </p>
                            <div className="actions" style={{ marginTop: 8 }}>
                              <SureSubmit className="btn alt sm" sure="Sí, liberar plaza">Liberar plaza</SureSubmit>
                            </div>
                          </ActionForm>
                        )}
                        <ActionForm action={adminAction} hidden={{ ...hidden, op: "remove", pid: p.id }}>
                          <div className="actions" style={{ marginTop: 8 }}>
                            <SureSubmit className="btn alt sm" sure={`Sí, quitar a ${p.name}`}>Quitar de la lista</SureSubmit>
                          </div>
                        </ActionForm>
                      </details>
                    </div>
                  </li>
                ))}
              </ul>
              <ActionForm action={adminAction} hidden={{ ...hidden, op: "add" }} className="inline" resetOnOk>
                <div style={{ flex: "1 1 220px" }}>
                  <label htmlFor="add-name">Añadir a alguien más</label>
                  <input id="add-name" name="name" required maxLength={40} autoCapitalize="words" enterKeyHint="done" placeholder="Nombre" />
                </div>
                <Submit className="btn gold">+ Añadir</Submit>
              </ActionForm>
            </section>

            <section className="panel center" id="sorteo">
              <h2><span className="step">2</span>¡Hora del sorteo!</h2>
              <p className="lead">
                Participan las <b>{confirmed.length} personas confirmadas</b>. Cada una recibirá por correo a quién le regala. 🔒 Nadie más lo verá, ni tú.
              </p>
              {missing.length > 0 && confirmed.length >= 3 && (
                <p className="note warn">⚠️ {missing.length} persona(s) aún no confirmaron y <b>no entrarán</b> si sorteas ahora.</p>
              )}
              {confirmed.length < 3 ? (
                <p className="note">Hacen falta al menos 3 personas confirmadas.</p>
              ) : (
                <ActionForm action={adminAction} hidden={{ ...hidden, op: "draw" }}>
                  <div className="actions">
                    <SureSubmit className="btn gold huge" sure="Sí, sortear y enviar correos">🎲 Sortear</SureSubmit>
                  </div>
                </ActionForm>
              )}
            </section>
          </>
        )}

        <section className="panel">
          <details>
            <summary>Datos del grupo (fecha, presupuesto, mensaje)</summary>
            <ActionForm action={adminAction} hidden={{ ...hidden, op: "update" }}>
              <label htmlFor="g-title">Nombre del grupo</label>
              <input id="g-title" name="title" defaultValue={game.title} maxLength={80} />
              <div className="row">
                <div>
                  <label htmlFor="g-date">Día de los regalos</label>
                  <input id="g-date" name="date" type="date" defaultValue={game.date} />
                </div>
                <div>
                  <label htmlFor="g-budget">Presupuesto</label>
                  <input id="g-budget" name="budget" defaultValue={game.budget} maxLength={30} placeholder="Ej.: 20 €" />
                </div>
              </div>
              <label htmlFor="g-note">Mensaje para todos</label>
              <input id="g-note" name="note" defaultValue={game.note} maxLength={300} />
              <div className="actions">
                <Submit className="btn alt">Guardar</Submit>
              </div>
            </ActionForm>
          </details>
        </section>
      </main>
      {!game.drawnAt && (confirmed.length >= 3 || missing.length > 0) && (
        <nav className="dock" aria-label="Acción principal">
          <span className="hint">
            {confirmed.length}/{people.length} ✓
          </span>
          {confirmed.length >= 3 && missing.length === 0 ? (
            <a className="btn gold" href="#sorteo">🎲 Ir al sorteo</a>
          ) : (
            <ShareButton text={groupMsg} label={`📤 Invitar a ${missing.length} más`} className="btn" />
          )}
        </nav>
      )}
    </>
  );
}
