import { notFound, redirect } from "next/navigation";
import { currentEmail } from "@/auth";
import type { Metadata } from "next";
import { Avatar, Gift } from "@/components/Gift";
import { ActionForm, InviteActions, ShareButton, Submit, SureSubmit } from "@/components/client";
import { Disclosure, Picker } from "@/components/ui";
import { drawIsPossible, inDraw, loadOwned, type Status } from "@/lib/game";
import { pairKey } from "@/lib/assign";
import { formatDate, inviteMessage } from "@/lib/format";
import { getOrigin } from "@/lib/origin";
import { adminAction } from "@/app/actions";

export const metadata: Metadata = { title: "Panel del amigo secreto", referrer: "no-referrer" };

const LABEL: Record<Status, string> = { pending: "Sin confirmar", confirmed: "Confirmado", declined: "No participa" };

export default async function Organizer({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ nuevo?: string; hecho?: string }> }) {
  const { id } = await params;
  const { nuevo, hecho } = await searchParams;
  const email = await currentEmail();
  if (!email) redirect(`/entrar?next=${encodeURIComponent(`/o/${id}`)}`);
  const data = await loadOwned(id, email);
  if (!data) notFound();
  const { game, people } = data;
  const origin = await getOrigin();
  const hidden = { id };
  const link = (t: string) => `${origin}/i/${t}`;
  const msgFor = (name: string, t: string) => inviteMessage({ title: game.title, date: game.date, budget: game.budget, name, url: link(t) });

  const active = people.filter((p) => p.status !== "declined");
  const confirmed = active.filter((p) => p.status === "confirmed");
  const pct = active.length ? (confirmed.length / active.length) * 100 : 0;
  const missing = active.filter((p) => p.status === "pending");
  const nameOf = new Map(people.map((p) => [p.id, p.name]));
  const exclusions = game.exclusions ?? [];
  const possible = drawIsPossible(game, people);
  const late = confirmed.filter((p) => !inDraw(p));
  const options = people.map((p) => ({ value: p.id, label: p.name }));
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

        {hecho && (
          <div className="note" id="aviso" role="status">
            {hecho === "incluida"
              ? "✅ Incluida en el sorteo. Recibió su correo, y solo a una persona le cambió su amigo secreto (también avisada). Tú no ves a quién."
              : hecho === "incluida-fallo"
                ? "⚠️ Incluida en el sorteo, pero algún correo no salió. Pulsa «Reenviar correos pendientes»."
                : hecho === "resorteo"
                  ? "✅ Hecho. No había otra forma de cumplir las parejas, así que se volvió a sortear entre los que quedan y todos recibieron un correo nuevo."
                  : hecho === "salida-0"
                    ? "✅ Hecho. Ya no participa."
                    : hecho === "salida-1"
                      ? "✅ Hecho. Reasignamos solo a 1 persona, que ya recibió su correo. Nadie ve quién regala a quién, tampoco tú."
                      : `✅ Hecho. Reasignamos solo a ${hecho.replace("salida-", "")} personas, que ya recibieron su correo. Nadie ve quién regala a quién, tampoco tú.`}
          </div>
        )}

        <section className="panel progress" aria-label="Progreso">
          <div className="count">
            <span className="big">
              {confirmed.length} de {active.length}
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
            {late.length > 0 && (
              <p className="note warn" style={{ textAlign: "left" }}>
                ⏳ <b>{late.map((p) => p.name).join(", ")}</b> {late.length === 1 ? "confirmó" : "confirmaron"} después del sorteo. Pulsa «Incluir en el sorteo»: solo a una persona le cambiará su amigo secreto y le avisamos por correo.
              </p>
            )}
            <ul className="people" style={{ textAlign: "left" }}>
              {people.map((p, i) => {
                const drawn = inDraw(p);
                const tag = drawn
                  ? p.resultSentAt
                    ? ["t-confirmed", "Correo enviado"]
                    : ["t-awaiting", "Correo pendiente"]
                  : p.status === "confirmed"
                    ? ["t-awaiting", "Confirmó tarde"]
                    : p.status === "declined"
                      ? ["t-declined", "Se retiró"]
                      : ["t-pending", "Sin confirmar"];
                return (
                  <li key={p.id}>
                    <Avatar name={p.name} i={i} />
                    <div className="who">
                      <span className="name">
                        <b>{p.name}</b>
                        <span className={`tag ${tag[0]}`}>{tag[1]}</span>
                      </span>
                      {p.email && p.status !== "declined" && <span className="mail">{p.email}</span>}
                      {!drawn && p.status === "confirmed" && (
                        <ActionForm action={adminAction} hidden={{ ...hidden, op: "include", pid: p.id }}>
                          <div className="actions" style={{ marginTop: 8 }}>
                            <Submit className="btn gold sm" pending="Incluyendo…">➕ Incluir en el sorteo</Submit>
                          </div>
                        </ActionForm>
                      )}
                      {p.status === "pending" && (
                        <span className="tools">
                          <InviteActions text={msgFor(p.name, p.inviteToken)} shareLabel="📤 Enviar su invitación" />
                        </span>
                      )}
                      {drawn && (
                        <Disclosure summary="¿Ya no puede participar?">
                          <ActionForm action={adminAction} hidden={{ ...hidden, op: "kick", pid: p.id }}>
                            <p style={{ margin: "4px 0 0", fontSize: 15, color: "var(--mute)" }}>
                              Sacamos a {p.name} y reasignamos solo a quien le tocaba regalarle. Esa persona recibe un correo nuevo. Nadie ve quién era, tampoco tú.
                            </p>
                            <div className="actions" style={{ marginTop: 8 }}>
                              <SureSubmit
                                className="btn alt sm"
                                title={`¿Sacar a ${p.name} del sorteo?`}
                                text="Solo cambia el amigo secreto de quien le regalaba, y le llega un correo."
                                sure="Sí, sacar del sorteo"
                              >
                                Sacar del sorteo
                              </SureSubmit>
                            </div>
                          </ActionForm>
                        </Disclosure>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
            {confirmed.some((p) => inDraw(p) && !p.resultSentAt) && (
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
              <ActionForm action={adminAction} hidden={{ ...hidden, op: "add" }} className="inline" resetOnOk>
                <div style={{ flex: "1 1 220px" }}>
                  <label htmlFor="add-name">Añadir a alguien más</label>
                  <input id="add-name" name="name" required maxLength={40} autoCapitalize="words" autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="done" placeholder="Nombre" />
                </div>
                <Submit className="btn gold">+ Añadir</Submit>
              </ActionForm>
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
                      {p.status === "pending" && (
                        <span className="tools">
                          <InviteActions text={msgFor(p.name, p.inviteToken)} shareLabel="📤 Enviar su invitación" />
                        </span>
                      )}
                      <Disclosure summary="Más opciones">
                        {p.status === "confirmed" && (
                          <ActionForm action={adminAction} hidden={{ ...hidden, op: "release", pid: p.id }}>
                            <p style={{ margin: "4px 0 0", fontSize: 15, color: "var(--mute)" }}>
                              ¿No fue {p.name} quien confirmó? Libera la plaza y vuelve a mandarle su enlace.
                            </p>
                            <div className="actions" style={{ marginTop: 8 }}>
                              <SureSubmit className="btn alt sm" title={`¿Liberar la plaza de ${p.name}?`} text="La cuenta que confirmó deja de estar dentro. Vuelve a mandarle su enlace." sure="Sí, liberar plaza">
                                Liberar plaza
                              </SureSubmit>
                            </div>
                          </ActionForm>
                        )}
                        <ActionForm action={adminAction} hidden={{ ...hidden, op: "remove", pid: p.id }}>
                          <div className="actions" style={{ marginTop: 8 }}>
                            <SureSubmit className="btn alt sm" title={`¿Quitar a ${p.name}?`} text="Su enlace dejará de funcionar." sure="Sí, quitar">
                              Quitar de la lista
                            </SureSubmit>
                          </div>
                        </ActionForm>
                      </Disclosure>
                    </div>
                  </li>
                ))}
              </ul>
            </section>

            <section className="panel">
              <h2><span className="step">2</span>Parejas que no se regalan</h2>
              <p className="lead">
                Por ejemplo madre e hija, o una pareja que ya se hace regalos. Funciona en los dos sentidos: ninguna de las dos le tocará a la otra. 🔒 Solo tú ves y cambias esta lista.
              </p>
              {exclusions.length > 0 && (
                <ul className="pairs">
                  {exclusions.map(([a, b]) => (
                    <li key={pairKey(a, b)}>
                      <span>
                        <b>{nameOf.get(a)}</b> ↔ <b>{nameOf.get(b)}</b>
                      </span>
                      <ActionForm action={adminAction} hidden={{ ...hidden, op: "exclude-remove", key: pairKey(a, b) }}>
                        <Submit className="btn alt sm" pending="…">Quitar</Submit>
                      </ActionForm>
                    </li>
                  ))}
                </ul>
              )}
              {people.length >= 2 && (
                <ActionForm action={adminAction} hidden={{ ...hidden, op: "exclude-add" }} className="inline" resetOnOk>
                  <div style={{ flex: "1 1 140px" }}>
                    <label htmlFor="ex-a">Persona</label>
                    <Picker id="ex-a" name="a" required options={options} />
                  </div>
                  <div style={{ flex: "1 1 140px" }}>
                    <label htmlFor="ex-b">No le toca a / de</label>
                    <Picker id="ex-b" name="b" required options={options} />
                  </div>
                  <Submit className="btn gold">+ Añadir pareja</Submit>
                </ActionForm>
              )}
            </section>

            <section className="panel center" id="sorteo">
              <h2><span className="step">3</span>¡Hora del sorteo!</h2>
              <p className="lead">
                Participan las <b>{confirmed.length} personas confirmadas</b>. Cada una recibirá por correo a quién le regala. 🔒 Nadie más lo verá, ni tú.
              </p>
              {missing.length > 0 && confirmed.length >= 3 && (
                <p className="note warn">⚠️ {missing.length} persona(s) aún no confirmaron. Si confirman después, podrás incluirlas sin repetir el sorteo.</p>
              )}
              {confirmed.length >= 3 && !possible && (
                <p className="note warn">⚠️ Con estas parejas excluidas no hay forma de sortear. Quita alguna pareja o espera a que confirme más gente.</p>
              )}
              {confirmed.length < 3 ? (
                <p className="note">Hacen falta al menos 3 personas confirmadas.</p>
              ) : !possible ? null : (
                <ActionForm action={adminAction} hidden={{ ...hidden, op: "draw" }}>
                  <div className="actions">
                    <SureSubmit
                      className="btn gold huge"
                      title="¿Hacemos el sorteo?"
                      text={`Entran las ${confirmed.length} personas confirmadas y cada una recibe su correo. Si alguien confirma después, podrás incluirle.`}
                      sure="Sí, sortear y enviar correos"
                    >
                      🎲 Sortear
                    </SureSubmit>
                  </div>
                </ActionForm>
              )}
            </section>
          </>
        )}

        <section className="panel">
          <Disclosure summary="Datos del grupo (fecha, presupuesto, mensaje)">
            <ActionForm action={adminAction} hidden={{ ...hidden, op: "update" }}>
              <label htmlFor="g-title">Nombre del grupo</label>
              <input id="g-title" name="title" defaultValue={game.title} maxLength={80} autoComplete="off" enterKeyHint="next" />
              <div className="row">
                <div>
                  <label htmlFor="g-date">Día de los regalos</label>
                  <input id="g-date" name="date" type="date" defaultValue={game.date} />
                </div>
                <div>
                  <label htmlFor="g-budget">Presupuesto</label>
                  <input id="g-budget" name="budget" defaultValue={game.budget} maxLength={30} autoComplete="off" enterKeyHint="next" placeholder="Ej.: 20 €" />
                </div>
              </div>
              <label htmlFor="g-note">Mensaje para todos</label>
              <input id="g-note" name="note" defaultValue={game.note} maxLength={300} autoComplete="off" autoCapitalize="sentences" enterKeyHint="done" />
              <div className="actions">
                <Submit className="btn alt">Guardar</Submit>
              </div>
            </ActionForm>
          </Disclosure>
        </section>
      </main>
      {!game.drawnAt && (confirmed.length >= 3 || missing.length > 0) && (
        <nav className="dock" aria-label="Acción principal">
          <span className="hint">
            {confirmed.length}/{active.length} ✓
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
