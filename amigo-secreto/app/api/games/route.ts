import { NextResponse } from "next/server";
import { UserError, createGame } from "@/lib/game";

/** POST /api/games — crea un juego. Lo usa scripts/crear-primera-sesion.mjs. */
export async function POST(req: Request) {
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "JSON no válido" }, { status: 400 });
  }
  const origin = (process.env.APP_URL ?? new URL(req.url).origin).replace(/\/$/, "");
  try {
    const secret = req.headers.get("x-create-secret") ?? body.secret;
    const { game, people, adminUrl } = await createGame({ ...body, title: body.title, names: body.names, secret }, origin);
    return NextResponse.json({
      id: game.id,
      adminUrl,
      invitations: people.map((p) => ({ name: p.name, url: `${origin}/i/${p.inviteToken}` })),
    });
  } catch (e) {
    if (e instanceof UserError) return NextResponse.json({ error: e.message }, { status: 400 });
    console.error(e);
    return NextResponse.json({ error: "Error interno" }, { status: 500 });
  }
}
