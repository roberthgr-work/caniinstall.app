import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { UserError, createGame } from "@/lib/game";

const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/**
 * POST /api/games — crea un juego desde un script (scripts/crear-primera-sesion.mjs).
 * Solo funciona si CREATE_SECRET está definida; el grupo queda a nombre de `organizerEmail`,
 * que entra a su panel iniciando sesión con ese correo.
 */
export async function POST(req: Request) {
  const secret = process.env.CREATE_SECRET;
  if (!secret) return NextResponse.json({ error: "API desactivada: define CREATE_SECRET para usarla." }, { status: 403 });
  if (!same(req.headers.get("x-create-secret") ?? "", secret)) return NextResponse.json({ error: "Clave incorrecta" }, { status: 401 });

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "JSON no válido" }, { status: 400 });
  }
  const origin = (process.env.APP_URL ?? new URL(req.url).origin).replace(/\/$/, "");
  try {
    const owner = String(body.organizerEmail ?? "").trim().toLowerCase();
    const { game, people, panelUrl } = await createGame(
      { title: body.title, names: body.names, date: body.date, budget: body.budget, note: body.note, exclusions: body.exclusions },
      owner,
      origin,
      true
    );
    return NextResponse.json({
      id: game.id,
      panelUrl,
      invitations: people.map((p) => ({ name: p.name, url: `${origin}/i/${p.inviteToken}` })),
    });
  } catch (e) {
    if (e instanceof UserError) return NextResponse.json({ error: e.message }, { status: 400 });
    console.error(e);
    return NextResponse.json({ error: "Error interno" }, { status: 500 });
  }
}
