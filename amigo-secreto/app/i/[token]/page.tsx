import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { currentEmail } from "@/auth";
import { Gift } from "@/components/Gift";
import { SignIn } from "@/components/SignIn";
import { Submit } from "@/components/client";
import { resolveInvite } from "@/lib/game";
import { formatDate } from "@/lib/format";
import { maskEmail } from "@/lib/origin";
import { changeAccountAction, confirmAction } from "@/app/actions";

export const metadata: Metadata = { title: "Te invitan al amigo secreto", referrer: "no-referrer" };

export default async function Invite({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ ok?: string }> }) {
  const { token } = await params;
  const { ok } = await searchParams;
  const r = await resolveInvite(token);
  if (!r) notFound();
  const { game, p } = r;
  const email = await currentEmail();
  const info = [game.date && `📅 ${formatDate(game.date)}`, game.budget && `💶 ${game.budget}`].filter(Boolean);
  const mine = Boolean(email && p.email === email);

  const changeAccount = (label: string) => (
    <form action={changeAccountAction}>
      <input type="hidden" name="token" value={token} />
      <Submit className="btn alt sm">{label}</Submit>
    </form>
  );

  let body: React.ReactNode;
  if (game.drawnAt) {
    body =
      p.status === "confirmed" ? (
        <section className="panel center">
          <h2>¡El sorteo ya se hizo!</h2>
          <p className="lead">Mandamos el nombre de tu amigo secreto a <b>{maskEmail(p.email)}</b>. Si no lo ves, mira en Spam o Promociones.</p>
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
          El día del sorteo te llegará a <b>{mine ? p.email : maskEmail(p.email)}</b> el nombre de la persona a la que le regalas. ¡No se lo digas a nadie! 🤫
        </p>
        {mine && <div className="actions">{changeAccount("Usar otro correo")}</div>}
      </section>
    );
  } else if (email) {
    body = (
      <section className="panel center">
        <h2>¿Confirmas, {p.name}?</h2>
        <p className="lead">
          Usaremos <b>{email}</b> para mandarte el nombre de tu amigo secreto.
        </p>
        <form action={confirmAction}>
          <input type="hidden" name="token" value={token} />
          <Submit className="btn huge block" pending="Confirmando…">✅ Sí, participo</Submit>
        </form>
        <div className="actions">{changeAccount("No, usar otro correo")}</div>
      </section>
    );
  } else {
    body = (
      <section className="panel">
        <h2><span className="step">1</span>¿Participas?</h2>
        <p className="lead">Confirma con tu correo. Ahí te llegará, el día del sorteo, el nombre de tu amigo secreto.</p>
        <SignIn next={`/i/${token}/confirmar`} emailLabel="Confirmar con mi correo" />
        <p className="note" style={{ marginTop: 18 }}>
          👨‍👩‍👧 ¿Es para un niño o niña? Usa el correo de su madre, padre o tutor.
        </p>
      </section>
    );
  }

  return (
    <>
      <header className="top">
        <div className="hero small">
          <div>
            <h1>¡Hola, {p.name}! 👋</h1>
            <p>
              Te invitan al amigo secreto <b>«{game.title}»</b>
              {info.length ? <><br />{info.join(" · ")}</> : null}
            </p>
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
