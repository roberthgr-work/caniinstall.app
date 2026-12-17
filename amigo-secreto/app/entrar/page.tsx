import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { auth, safePath } from "@/auth";
import { Gift } from "@/components/Gift";
import { SignIn } from "@/components/SignIn";

export const metadata: Metadata = { title: "Entrar · Amigo secreto" };

const ERRORS: Record<string, string> = {
  Verification: "Ese enlace ya se usó o caducó. Pide uno nuevo.",
  OAuthAccountNotLinked: "Ese correo ya entró de otra forma. Usa el enlace por correo.",
  AccessDenied: "No se pudo entrar con esa cuenta.",
};

export default async function Entrar({ searchParams }: { searchParams: Promise<{ next?: string; callbackUrl?: string; error?: string }> }) {
  const sp = await searchParams;
  const next = safePath(sp.next ?? sp.callbackUrl);
  if ((await auth())?.user) redirect(next);
  return (
    <main style={{ maxWidth: 560 }}>
      <section className="panel">
        <div className="center">
          <Gift className="giftbig" />
          <h2>Entrar</h2>
          <p className="lead">Sin contraseñas: entra con Google o te mandamos un enlace a tu correo.</p>
        </div>
        {sp.error && <p className="note warn">{ERRORS[sp.error] ?? "No se pudo entrar. Inténtalo otra vez."}</p>}
        <SignIn next={next} />
      </section>
    </main>
  );
}
