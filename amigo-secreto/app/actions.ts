"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { currentEmail, googleEnabled, safePath, signIn, signOut } from "@/auth";
import {
  EMAIL_RE,
  UserError,
  addParticipant,
  canOrganize,
  confirmInvite,
  createGame,
  drawGame,
  removeParticipant,
  resendMissing,
  setManualEmail,
  unconfirmInvite,
  updateDetails,
} from "@/lib/game";
import { getOrigin } from "@/lib/origin";

export type FormState = { error?: string; ok?: string } | null;

const s = (fd: FormData, k: string) => String(fd.get(k) ?? "");

function fail(e: unknown): FormState {
  if (e instanceof UserError) return { error: e.message };
  console.error(e);
  return { error: "Algo salió mal. Inténtalo de nuevo en un momento." };
}

/* ---------- acceso ---------- */

export async function emailSignInAction(_: FormState, fd: FormData): Promise<FormState> {
  const email = s(fd, "email").trim().toLowerCase();
  if (!EMAIL_RE.test(email)) return { error: "Revisa el correo: parece que falta algo." };
  try {
    // Envía el enlace mágico sin redirigir; luego mostramos nuestra pantalla «Revisa tu correo».
    await signIn("resend", { email, redirectTo: safePath(s(fd, "next")), redirect: false });
  } catch (e) {
    console.error(e);
    return { error: "No pudimos enviar el correo. Inténtalo de nuevo en un momento." };
  }
  redirect("/entrar/revisa-tu-correo");
}

export async function googleSignInAction(fd: FormData) {
  if (!googleEnabled) redirect("/entrar");
  await signIn("google", { redirectTo: safePath(s(fd, "next")) });
}

export async function signOutAction(fd: FormData) {
  await signOut({ redirectTo: safePath(s(fd, "next")) });
}

/* ---------- participantes ---------- */

export async function confirmAction(fd: FormData) {
  const t = s(fd, "token");
  const email = await currentEmail();
  if (!email) redirect(`/entrar?next=${encodeURIComponent(`/i/${t}/confirmar`)}`);
  try {
    await confirmInvite(t, email);
  } catch (e) {
    console.error(e);
    redirect(`/i/${t}`);
  }
  redirect(`/i/${t}?ok=1`);
}

export async function changeAccountAction(fd: FormData) {
  const t = s(fd, "token");
  const email = await currentEmail();
  if (email) await unconfirmInvite(t, email).catch(() => {});
  await signOut({ redirectTo: `/i/${t}` });
}

/* ---------- organizador ---------- */

export async function createAction(_: FormState, fd: FormData): Promise<FormState> {
  const email = await currentEmail();
  if (!email) redirect("/entrar?next=/");
  if (!canOrganize(email)) return { error: "Tu cuenta no tiene permiso para crear grupos en esta app." };
  let id: string;
  try {
    const r = await createGame(
      { title: s(fd, "title"), names: s(fd, "names"), date: s(fd, "date"), budget: s(fd, "budget"), note: s(fd, "note") },
      email,
      await getOrigin()
    );
    id = r.game.id;
  } catch (e) {
    return fail(e);
  }
  redirect(`/o/${id}?nuevo=1`);
}

export async function adminAction(_: FormState, fd: FormData): Promise<FormState> {
  const id = s(fd, "id");
  const email = await currentEmail();
  if (!email) redirect(`/entrar?next=${encodeURIComponent(`/o/${id}`)}`);
  try {
    let ok = "Guardado.";
    switch (s(fd, "op")) {
      case "update":
        await updateDetails(id, email, { title: s(fd, "title"), date: s(fd, "date"), budget: s(fd, "budget"), note: s(fd, "note") });
        break;
      case "add":
        await addParticipant(id, email, s(fd, "name"));
        ok = "Añadido. Ya puedes compartir su enlace.";
        break;
      case "remove":
        await removeParticipant(id, email, s(fd, "pid"));
        ok = "Quitado de la lista.";
        break;
      case "manual":
        await setManualEmail(id, email, s(fd, "pid"), s(fd, "email"));
        ok = "Marcado como confirmado.";
        break;
      case "draw": {
        const failed = await drawGame(id, email);
        ok = failed ? `Sorteo hecho, pero ${failed} correo(s) no salieron. Pulsa «Reenviar».` : "¡Sorteo hecho! Todos recibieron su correo.";
        break;
      }
      case "resend": {
        const failed = await resendMissing(id, email);
        ok = failed ? `Aún fallan ${failed} correo(s).` : "Correos enviados.";
        break;
      }
      default:
        return { error: "Acción desconocida." };
    }
    revalidatePath(`/o/${id}`);
    return { ok };
  } catch (e) {
    return fail(e);
  }
}
