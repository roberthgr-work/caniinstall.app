import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { Gift } from "@/components/Gift";
import { ActionForm, Submit } from "@/components/client";
import { resolveInvite } from "@/lib/game";
import { formatDate } from "@/lib/format";
import { maskEmail } from "@/lib/origin";
import { inviteAction } from "@/app/actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Te invitan al amigo secreto" };

export default async function Invite({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ ok?: string }> }) {
  const { token } = await params;
  const { ok } = await searchParams;
  const r = await resolveInvite(token);
  if (!r) notFound();
  const { game, p } = r;
  const info = [game.date && `📅 ${formatDate(game.date)}`, game.budget && `💶 ${game.budget}`].filter(Boolean);

  const emailForm = (label: string) => (
    <ActionForm action={inviteAction} hidden={{ token }}>
      <label htmlFor="email">Tu correo electrónico</label>
      <input id="email" name="email" type="email" required autoComplete="email" inputMode="email" placeholder="nombre@correo.com" />
      <div className="actions">
        <Submit className="btn block" pending="Enviando…">{label}</Submit>
      </div>
    </ActionForm>
  );

  let body: React.ReactNode;
  if (game.drawnAt) {
    body =
      p.status === "confirmed" ? (
        <section className="panel center">
          <h2>¡El sorteo ya se hizo!</h2>
          <p className="lead">Te mandamos el nombre de tu amigo secreto a <b>{maskEmail(p.email)}</b>. Si no lo ves, mira en Spam o Promociones.</p>
        </section>
      ) : (
        <section className="panel center">
          <h2>El sorteo ya se hizo</h2>
          <p className="lead">Esta vez no llegaste a confirmar. Habla con quien organiza.</p>
        </section>
      );
  } else if (p.status === "confirmed") {
    body = (
      <section className="panel center">
        <Gift mark="✓" className="giftbig" />
        <h2>{ok ? "¡Confirmado!" : "Ya estás dentro"} ✅</h2>
        <p className="lead">
          Cuando se haga el sorteo te llegará a <b>{maskEmail(p.email)}</b> el nombre de la persona a la que le regalas. ¡No se lo digas a nadie! 🤫
        </p>
        <details style={{ textAlign: "left" }}>
          <summary>¿Quieres usar otro correo?</summary>
          {emailForm("Cambiar mi correo")}
        </details>
      </section>
    );
  } else if (p.status === "awaiting" && p.pendingEmail) {
    body = (
      <section className="panel">
        <h2><span className="step">2</span>Revisa tu correo</h2>
        <p className="lead">
          Te enviamos un correo a <b>{p.pendingEmail}</b>. Ábrelo y pulsa el botón <b>«✅ Sí, participo»</b>.
        </p>
        <div className="note">¿No llega? Espera un minuto y mira en <b>Spam</b> o <b>Promociones</b>. Si el correo estaba mal, escríbelo otra vez:</div>
        {emailForm("Enviar de nuevo")}
      </section>
    );
  } else {
    body = (
      <section className="panel">
        <h2><span className="step">1</span>¿Participas?</h2>
        <p className="lead">Escribe tu correo. Te mandaremos un email para confirmar y, el día del sorteo, el nombre de tu amigo secreto.</p>
        {emailForm("Quiero participar")}
      </section>
    );
  }

  return (
    <>
      <header className="top">
        <div className="hero small">
          <div>
            <h1>¡Hola, {p.name}! 👋</h1>
            <p>Te invitan al amigo secreto <b>«{game.title}»</b>{info.length ? <><br />{info.join(" · ")}</> : null}</p>
            {game.note && <p>{game.note}</p>}
          </div>
          <Gift />
        </div>
      </header>
      <main>
        {body}
        <p className="center" style={{ color: "var(--mute)", fontSize: 15, margin: 0 }}>
          ¿No eres {p.name}? Este enlace es personal: pide el tuyo a quien organiza.
        </p>
      </main>
    </>
  );
}
