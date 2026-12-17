import type { Metadata } from "next";
import { Gift } from "@/components/Gift";

export const metadata: Metadata = { title: "Revisa tu correo · Amigo secreto" };

export default function Revisa() {
  return (
    <main style={{ maxWidth: 560 }}>
      <section className="panel center">
        <Gift mark="✉" className="giftbig" />
        <h2>¡Revisa tu correo!</h2>
        <p className="lead">
          Te enviamos un correo con el botón <b>«✅ Entrar y confirmar»</b>. Ábrelo en este mismo teléfono u ordenador.
        </p>
        <p className="note">¿No llega? Espera un minuto y mira en <b>Spam</b> o <b>Promociones</b>.</p>
      </section>
    </main>
  );
}
