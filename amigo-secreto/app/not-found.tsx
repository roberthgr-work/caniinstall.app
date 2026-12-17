import Link from "next/link";

export default function NotFound() {
  return (
    <main>
      <section className="panel center">
        <h2>Este enlace no funciona</h2>
        <p className="lead">Puede que esté incompleto o que el juego ya no exista. Pide a quien organiza que te lo vuelva a enviar.</p>
        <Link className="btn alt" href="/">Ir al inicio</Link>
      </section>
    </main>
  );
}
