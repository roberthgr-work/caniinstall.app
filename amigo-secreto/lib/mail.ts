import type { Game } from "./game";
import { formatDate } from "./format";

export const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

type Mail = { to: string; subject: string; html: string; text: string };

/** Envía con Resend. Sin RESEND_API_KEY (desarrollo) solo lo muestra en la consola. */
export async function sendMail(mail: Mail): Promise<void> {
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    if (process.env.NODE_ENV === "production") throw new Error("Falta RESEND_API_KEY para enviar correos.");
    console.log(`\n📧 [correo de prueba] Para: ${mail.to}\nAsunto: ${mail.subject}\n${mail.text}\n`);
    return;
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: process.env.EMAIL_FROM ?? "Amigo secreto <onboarding@resend.dev>",
      to: [mail.to],
      subject: mail.subject,
      html: mail.html,
      text: mail.text,
    }),
  });
  if (!res.ok) throw new Error(`Resend respondió ${res.status}: ${await res.text()}`);
}

function wrap(title: string, inner: string) {
  return `<div style="background:#fff8f0;padding:24px 12px"><div style="font-family:Arial,Helvetica,sans-serif;max-width:520px;margin:auto;background:#fff;border:3px solid #c8102e;border-radius:18px;overflow:hidden">
<div style="background:#c8102e;color:#fff;padding:20px 24px;font-size:24px;font-weight:bold">🎁 ${title}</div>
<div style="padding:22px 24px;font-size:17px;line-height:1.5;color:#2a1215">${inner}</div></div></div>`;
}

function details(game: Game) {
  const rows = [
    game.date && `<b>Fecha:</b> ${esc(formatDate(game.date))}`,
    game.budget && `<b>Presupuesto:</b> ${esc(game.budget)}`,
  ].filter(Boolean);
  return (rows.length ? `<p>${rows.join("<br>")}</p>` : "") + (game.note ? `<p>${esc(game.note)}</p>` : "");
}

const button = (url: string, label: string) =>
  `<p style="text-align:center;margin:26px 0"><a href="${esc(url)}" style="background:#c8102e;color:#fff;text-decoration:none;font-weight:bold;font-size:20px;padding:16px 28px;border-radius:14px;display:inline-block">${label}</a></p>
<p style="font-size:14px;color:#6d5357">Si el botón no funciona, copia este enlace en tu navegador:<br>${esc(url)}</p>`;

export function loginMail(to: string, url: string): Mail {
  return {
    to,
    subject: "Tu enlace para entrar al amigo secreto",
    html: wrap(
      "Tu enlace para entrar",
      `<p>¡Hola! Pulsa el botón para entrar y confirmar tu participación. Así sabemos que este correo es tuyo.</p>${button(url, "✅ Entrar y confirmar")}<p style="font-size:14px;color:#6d5357">El enlace sirve una sola vez y caduca en 24 horas. Si no lo pediste tú, ignora este correo.</p>`
    ),
    text: `Para entrar y confirmar tu participación en el amigo secreto, abre este enlace (caduca en 24 horas): ${url}`,
  };
}

export function resultMail(game: Game, name: string, to: string, friend: string): Mail {
  return {
    to,
    subject: `🤫 Tu amigo secreto de «${game.title}»`,
    html: wrap(
      "¡Ya se hizo el sorteo!",
      `<p>Hola <b>${esc(name)}</b>:</p><p>Tu amigo secreto es…</p>
<p style="font-size:34px;font-weight:bold;color:#c8102e;text-align:center;background:#fff3cc;border-radius:14px;padding:18px;margin:16px 0">${esc(friend)}</p>
${details(game)}<p>Guarda el secreto hasta el día del intercambio. 🎄</p>`
    ),
    text: `Hola ${name}: tu amigo secreto de «${game.title}» es ${friend}. ¡Guarda el secreto!`,
  };
}

export function changeMail(game: Game, name: string, to: string, friend: string): Mail {
  return {
    to,
    subject: `🔄 Cambio en tu amigo secreto de «${game.title}»`,
    html: wrap(
      "Hubo un cambio en el grupo",
      `<p>Hola <b>${esc(name)}</b>:</p><p>Alguien del grupo ya no participa, así que tuvimos que ajustar el sorteo. <b>Olvida el nombre anterior</b>: tu amigo secreto ahora es…</p>
<p style="font-size:34px;font-weight:bold;color:#c8102e;text-align:center;background:#fff3cc;border-radius:14px;padding:18px;margin:16px 0">${esc(friend)}</p>
${details(game)}<p>Como siempre, guarda el secreto. 🤫</p>`
    ),
    text: `Hola ${name}: hubo un cambio en el amigo secreto «${game.title}». Olvida el nombre anterior: ahora le regalas a ${friend}.`,
  };
}

/** Aviso al organizador (nunca incluye quién le regala a quién). */
export function noticeMail(game: Game, to: string, subject: string, lines: string[], url: string): Mail {
  return {
    to,
    subject,
    html: wrap(esc(subject), `${lines.map((l) => `<p>${esc(l)}</p>`).join("")}${button(url, "Abrir mi panel")}`),
    text: `${lines.join("\n")}\n${url}`,
  };
}

export function organizerMail(game: Game, to: string, url: string): Mail {
  return {
    to,
    subject: `Tu panel del amigo secreto «${game.title}»`,
    html: wrap(
      "Tu panel de organizador",
      `<p>Creaste el amigo secreto <b>${esc(game.title)}</b>. Desde tu panel compartes las invitaciones, ves quién confirmó y haces el sorteo. Entra con este mismo correo:</p><p>💡 Antes de sortear, indica en <b>«Parejas que no se regalan»</b> quién no debe tocarle a quién (por ejemplo, madre e hija). Solo tú puedes verlo y cambiarlo.</p>${button(url, "Abrir mi panel")}`
    ),
    text: `Tu panel del amigo secreto «${game.title}»: ${url} (entra con este correo). Antes de sortear, indica en «Parejas que no se regalan» quién no debe tocarle a quién.`,
  };
}
