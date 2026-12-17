#!/usr/bin/env node
// Crea la primera sesión del amigo secreto en la app ya desplegada.
// Uso:  CREATE_SECRET=... ORGANIZADOR_EMAIL=tu@correo.com node scripts/crear-primera-sesion.mjs https://tu-app.vercel.app
// El grupo queda a nombre de ORGANIZADOR_EMAIL: entra a la app con ese correo (Google o enlace) para ver tu panel.

const base = (process.argv[2] ?? "http://localhost:3000").replace(/\/$/, "");

if (!process.env.ORGANIZADOR_EMAIL) {
  console.error("Falta ORGANIZADOR_EMAIL (el correo con el que entrarás a tu panel).");
  process.exit(1);
}

const sesion = {
  title: "Amigo secreto 2026",
  // Las dos «María» se distinguen solas como «María» y «María (2)». Cámbialas aquí si prefieres otro nombre.
  names: [
    "Larisa", "Dorin", "Elisa", "Ruben", "Sami", "Gabi", "María", "Rafael", "María",
    "Rafael pequeño", "Jhon", "Sara", "Gigi", "Roberth", "Irene", "Irela", "Alex",
  ],
  date: process.env.FECHA ?? "",        // AAAA-MM-DD, opcional
  budget: process.env.PRESUPUESTO ?? "", // ej. "20 €", opcional
  // Madre e hija: no se tocan entre sí (en ningún sentido).
  exclusions: [["Elisa", "Larisa"]],
  organizerEmail: process.env.ORGANIZADOR_EMAIL,
};

const res = await fetch(`${base}/api/games`, {
  method: "POST",
  headers: { "Content-Type": "application/json", "x-create-secret": process.env.CREATE_SECRET ?? "" },
  body: JSON.stringify(sesion),
});
const data = await res.json().catch(() => ({}));
if (!res.ok) {
  console.error("No se pudo crear:", data.error ?? res.status);
  process.exit(1);
}
console.log(`\n✅ Juego creado: «${sesion.title}»\n`);
console.log(`Tu panel de organizador (entra con ${sesion.organizerEmail}):\n  ${data.panelUrl}\n`);
console.log("Enlaces de invitación:");
for (const i of data.invitations) console.log(`  ${i.name.padEnd(16)} ${i.url}`);
console.log("");
