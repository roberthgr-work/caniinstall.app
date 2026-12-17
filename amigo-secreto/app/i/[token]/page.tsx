import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { currentEmail } from "@/auth";
import { Gift } from "@/components/Gift";
import { SignIn } from "@/components/SignIn";
import { Reveal, Submit } from "@/components/client";
import { resolveInvite, revealFor } from "@/lib/game";
import { formatDate } from "@/lib/format";
import { maskEmail } from "@/lib/origin";
import { changeAccountAction, confirmAction, signOutAction } from "@/app/actions";

export const metadata: Metadata = { title: "Te invitan al amigo secreto", referrer: "no-referrer" };

export default async function Invite({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ ok?: string; e?: string }> }) {
  const { token } = await params;
  const { ok, e } = await searchParams;
  const r = await resolveInvite(token);
  if (!r) notFound();
  const { game, p } = r;
  const email = await currentEmail();
  const info = [game.date && `📅 ${formatDate(game.date)}`, game.budget && `💶 ${game.budget}`].filter(Boolean);
  const mine = Boolean(email && p.email === email);
  // Solo se calcula (y solo llega al navegador) si quien mira es quien confirmó.
  const friend = game.drawnAt && mine ? await revealFor(token, email) : null;
  const ERR: Record<string, string> = {
    organizador: "Como organizador solo puedes confirmar tu propia plaza. Así nadie puede conocer el resultado de otra persona.",
    ocupada: "Esta plaza ya la confirmó otra persona. Si no fuiste tú, avisa a quien organiza para que la libere.",
    error: "Algo salió mal. Inténtalo de nuevo.",
  };
  const errorNote = e && ERR[e] ? <p className="note warn">{ERR[e]}</p> : null;

  const changeAccount = (label: string) => (
    <form action={changeAccountAction}>
      <input type="hidden" name="token" value={token} />
      <Submit className="btn alt sm">{label}</Submit>
    </form>
  );

  let body: React.ReactNode;
  if (game.drawnAt) {
    if (p.status !== "confirmed") {
      body = (
        <section className="panel center">
          <h2>El sorteo ya se hizo</h2>
          <p className="lead">Esta vez no llegaste a confirmar. Habla con quien organiza.</p>
        </section>
      );
    } else if (friend) {
      body = (
        <section className="panel center">
          <h2>¡Ya se hizo el sorteo! 🎄</h2>
          <p className="lead">Solo tú puedes ver esto. ¡No se lo digas a nadie! 🤫</p>
          <Reveal name={friend} />
          {(game.date || game.budget) && (
            <p className="note" style={{ marginTop: 18 }}>{info.join(" · ")}</p>
          )}
        </section>
      );
    } else if (email) {
      body = (
        <section className="panel center">
          <h2>Esta invitación es de otra persona</h2>
          <p className="lead">
            Entraste como <b>{email}</b>, pero {p.name} confirmó con otro correo ({maskEmail(p.email)}). Solo esa cuenta puede ver su resultado.
          </p>
          <form action={signOutAction}>
            <input type="hidden" name="next" value={`/i/${token}`} />
            <Submit className="btn alt">Entrar con otra cuenta</Submit>
          </form>
        </section>
      );
    } else {
      body = (
        <section className="panel">
          <h2>¡Ya se hizo el sorteo! 🎄</h2>
          <p className="lead">
            Te lo mandamos a <b>{maskEmail(p.email)}</b>. También puedes verlo aquí entrando con ese mismo correo:
          </p>
          <SignIn next={`/i/${token}`} emailLabel="Enviarme el enlace para entrar" />
        </section>
      );
    }
  } else if (p.status === "confirmed" && email && !mine) {
    body = (
      <section className="panel center">
        <h2>Esta plaza ya está confirmada</h2>
        <p className="lead">
          {p.name} confirmó con otro correo ({maskEmail(p.email)}). Si no fue {p.name}, avisa a quien organiza para que libere la plaza.
        </p>
        <form action={signOutAction}>
          <input type="hidden" name="next" value={`/i/${token}`} />
          <Submit className="btn alt">Entrar con otra cuenta</Submit>
        </form>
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
        {errorNote}
        {body}
        <p className="center" style={{ color: "var(--mute)", fontSize: 15, margin: 0 }}>
          ¿No eres {p.name}? Este enlace es personal: pide el tuyo a quien organiza.
        </p>
      </main>
    </>
  );
}
