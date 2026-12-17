/** "2026-12-24" → "jueves, 24 de diciembre" (sin desfases de zona horaria). */
export function formatDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return iso;
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("es-ES", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });
}

export function inviteMessage(opts: { title: string; date?: string; budget?: string; name: string; url: string }) {
  const extra = [opts.date && `el ${formatDate(opts.date)}`, opts.budget && `presupuesto ${opts.budget}`]
    .filter(Boolean)
    .join(", ");
  return `🎁 ¡Hola ${opts.name}! Te invito al amigo secreto «${opts.title}»${extra ? ` (${extra})` : ""}.\nConfirma aquí con tu correo: ${opts.url}`;
}
