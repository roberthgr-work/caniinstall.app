import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { currentEmail } from "@/auth";
import { Gift } from "@/components/Gift";
import { SignIn } from "@/components/SignIn";
import { Reveal, Submit, SureSubmit } from "@/components/client";
import { Disclosure } from "@/components/ui";
import { inDraw, resolveInvite, revealFor } from "@/lib/game";
import { formatDate } from "@/lib/format";
import { maskEmail } from "@/lib/origin";
import { changeAccountAction, confirmAction, signOutAction, withdrawAction } from "@/app/actions";

export const metadata: Metadata = { title: "Te invitan al amigo secreto", referrer: "no-referrer" };

const ERR: Record<string, string> = {
  organizador: "Como organizador solo puedes confirmar tu propia plaza. Así nadie puede conocer el resultado de otra persona.",
  ocupada: "Esta plaza ya la confirmó otra persona. Si no fuiste tú, avisa a quien organiza para que la libere.",
  salida: "No se pudo hacer el cambio: quedarían muy pocas personas para el sorteo. Habla con quien organiza.",
  error: "Algo salió mal. Inténtalo de nuevo.",
};

export default async function Invite({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ ok?: string; e?: string; bye?: string }>;
}) {
  const { token } = await params;
  const { ok, e, bye } = await searchParams;
  const r = await resolveInvite(token);
  if (!r) notFound();
  const { game, p } = r;
  const email = await currentEmail();
  const info = [game.date && `📅 ${formatDate(game.date)}`, game.budget && `💶 ${game.budget}`].filter(Boolean);
  const mine = Boolean(email && p.email === email);
  const drawn = Boolean(game.drawnAt);
  // Solo se calcula (y solo llega al navegador) si quien mira es quien confirmó.
  const friend = drawn && mine && inDraw(p) ? await revealFor(token, email) : null;

  const hidden = <input type="hidden" name="token" value={token} />;
  const switchAccount = (label: string) => (
    <form action={signOutAction}>
      <input type="hidden" name="next" value={`/i/${token}`} />
      <Submit className="btn alt">{label}</Submit>
    </form>
  );
  const leave = (
    <Disclosure summary="¿Ya no puedes participar?" style={{ textAlign: "left", marginTop: 18 }}>
      <p style={{ margin: "4px 0 0", color: "var(--mute)", fontSize: 16 }}>
        {drawn
          ? "No pasa nada: reasignamos solo a quien haga falta, sin que nadie vea nada, y avisamos a quien organiza."
          : "Avisaremos a quien organiza. Si cambias de idea, podrás volver con este mismo enlace."}
      </p>
      <form action={withdrawAction}>
        {hidden}
        <div className="actions" style={{ marginTop: 10 }}>
          <SureSubmit
            className="btn alt sm"
            title="¿Dejas el juego?"
            text={drawn ? "Quien te tenía como amigo secreto recibirá otro nombre por correo." : "Podrás volver con este mismo enlace si cambias de idea."}
            sure="Sí, dejo el juego"
          >
            Dejar el juego
          </SureSubmit>
        </div>
      </form>
    </Disclosure>
  );

  let body: React.ReactNode;

  if (p.status === "confirmed" && email && !mine) {
    // Otra cuenta mirando una plaza ajena.
    body = (
      <section className="panel center">
        <h2>{drawn ? "Esta invitación es de otra persona" : "Esta plaza ya está confirmada"}</h2>
        <p className="lead">
          Entraste como <b>{email}</b>, pero {p.name} confirmó con otro correo ({maskEmail(p.email)}).{" "}
          {drawn ? "Solo esa cuenta puede ver su resultado." : `Si no fue ${p.name}, avisa a quien organiza para que libere la plaza.`}
        </p>
        <div className="actions">{switchAccount("Entrar con otra cuenta")}</div>
      </section>
    );
  } else if (p.status === "confirmed" && !email) {
    body = (
      <section className="panel">
        <h2>{drawn && inDraw(p) ? "¡Ya se hizo el sorteo! 🎄" : `${p.name} ya confirmó ✅`}</h2>
        <p className="lead">
          {drawn && inDraw(p) ? (
            <>Te lo mandamos a <b>{maskEmail(p.email)}</b>. También puedes verlo aquí entrando con ese mismo correo:</>
          ) : (
            <>Confirmado con <b>{maskEmail(p.email)}</b>. Entra con ese correo para ver tu plaza o cambiar algo:</>
          )}
        </p>
        <SignIn next={`/i/${token}`} emailLabel="Enviarme el enlace para entrar" />
      </section>
    );
  } else if (p.status === "confirmed" && friend) {
    body = (
      <section className="panel center">
        <h2>¡Ya se hizo el sorteo! 🎄</h2>
        <p className="lead">Solo tú puedes ver esto. ¡No se lo digas a nadie! 🤫</p>
        <Reveal name={friend} />
        {info.length > 0 && <p className="note" style={{ marginTop: 18 }}>{info.join(" · ")}</p>}
        {leave}
      </section>
    );
  } else if (p.status === "confirmed" && drawn) {
    // Confirmó después del sorteo: espera a que le incluyan.
    body = (
      <section className="panel center">
        <Gift mark="⏳" className="giftbig" />
        <h2>¡Confirmado!</h2>
        <p className="lead">
          El sorteo ya se había hecho, así que avisamos a quien organiza para que te incluya. Te llegará un correo a <b>{p.email}</b> con tu amigo secreto.
        </p>
        {leave}
      </section>
    );
  } else if (p.status === "confirmed") {
    body = (
      <section className="panel center">
        <Gift mark="✓" className="giftbig" />
        <h2>{ok ? "¡Confirmado!" : "Ya estás dentro"} ✅</h2>
        <p className="lead">
          El día del sorteo te llegará a <b>{p.email}</b> el nombre de la persona a la que le regalas. ¡No se lo digas a nadie! 🤫
        </p>
        <form action={changeAccountAction}>
          {hidden}
          <Submit className="btn alt sm">Usar otro correo</Submit>
        </form>
        {leave}
      </section>
    );
  } else {
    // Pendiente o retirada: puede (volver a) confirmar.
    const late = drawn ? (
      <p className="note warn" style={{ textAlign: "left" }}>
        El sorteo ya se hizo. Si confirmas, avisamos a quien organiza para que te incluya.
      </p>
    ) : null;
    const leftNote =
      p.status === "declined" ? (
        <p className="note" style={{ textAlign: "left" }}>
          {bye ? "Listo, dejaste el juego. Avisamos a quien organiza." : `${p.name} dejó el juego.`} Si cambias de idea, puedes volver a confirmar aquí.
        </p>
      ) : null;
    body = email ? (
      <section className="panel center">
        {leftNote}
        <h2 style={{ marginTop: leftNote ? 16 : 0 }}>¿Confirmas, {p.name}?</h2>
        <p className="lead">
          Usaremos <b>{email}</b> para mandarte el nombre de tu amigo secreto.
        </p>
        {late}
        <form action={confirmAction} style={{ marginTop: late ? 14 : 0 }}>
          {hidden}
          <Submit className="btn huge block" pending="Confirmando…">✅ Sí, participo</Submit>
        </form>
        <div className="actions">
          <form action={changeAccountAction}>
            {hidden}
            <Submit className="btn alt sm">No, usar otro correo</Submit>
          </form>
        </div>
      </section>
    ) : (
      <section className="panel">
        {leftNote}
        <h2 style={{ marginTop: leftNote ? 16 : 0 }}>
          <span className="step">1</span>¿Participas?
        </h2>
        <p className="lead">Confirma con tu correo. Ahí te llegará el nombre de tu amigo secreto.</p>
        {late}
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
              {info.length ? (
                <>
                  <br />
                  {info.join(" · ")}
                </>
              ) : null}
            </p>
            {game.note && <p>{game.note}</p>}
          </div>
          <Gift />
        </div>
      </header>
      <main>
        {e && ERR[e] && <p className="note warn">{ERR[e]}</p>}
        {body}
        <p className="center" style={{ color: "var(--mute)", fontSize: 15, margin: 0 }}>
          ¿No eres {p.name}? Este enlace es personal: pide el tuyo a quien organiza.
        </p>
      </main>
    </>
  );
}
