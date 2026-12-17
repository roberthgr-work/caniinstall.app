import type { Metadata } from "next";
import Link from "next/link";
import { Gift } from "@/components/Gift";
import { Submit } from "@/components/client";
import { resolveConfirm } from "@/lib/game";
import { confirmAction } from "@/app/actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Confirma tu participación" };

export default async function Confirm({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ e?: string }> }) {
  const { token } = await params;
  const { e } = await searchParams;
  const r = await resolveConfirm(token);

  return (
    <main style={{ maxWidth: 620 }}>
      <section className="panel center">
        <Gift className="giftbig" />
        {r && !e ? (
          <>
            <h2>¡Hola, {r.p.name}!</h2>
            <p className="lead">
              ¿Confirmas que participas en el amigo secreto <b>«{r.game.title}»</b> con el correo <b>{r.p.pendingEmail}</b>?
            </p>
            {/* Confirmar con un botón (POST) evita que los antivirus de correo confirmen solos al abrir el enlace. */}
            <form action={confirmAction}>
              <input type="hidden" name="token" value={token} />
              <Submit className="btn huge block" pending="Confirmando…">✅ Sí, participo</Submit>
            </form>
          </>
        ) : (
          <>
            <h2>Este enlace ya no sirve</h2>
            <p className="lead">Caducó o ya se usó. Si ya confirmaste, no tienes que hacer nada más. Si no, abre otra vez tu invitación y pide un correo nuevo.</p>
            <Link className="btn alt" href="/">Ir al inicio</Link>
          </>
        )}
      </section>
    </main>
  );
}
