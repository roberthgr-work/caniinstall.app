import { NextResponse } from "next/server";
import { currentEmail } from "@/auth";
import { confirmInvite } from "@/lib/game";

/** Destino tras entrar desde una invitación: confirma con el correo de la sesión. */
export async function GET(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const back = (q = "") => NextResponse.redirect(new URL(`/i/${token}${q}`, req.url));
  const email = await currentEmail();
  if (!email) return back();
  try {
    await confirmInvite(token, email);
    return back("?ok=1");
  } catch {
    return back();
  }
}
