"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { currentEmail, googleEnabled, safePath, signIn, signOut } from "@/auth";
import {
  EMAIL_RE,
  OwnerLimitError,
  UserError,
  addExclusion,
  addParticipant,
  includeLate,
  removeExclusion,
  withdrawByOrganizer,
  withdrawSelf,
  canOrganize,
  confirmInvite,
  createGame,
  drawGame,
  releaseSlot,
  removeParticipant,
  resendMissing,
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
  let err = "";
  try {
    await confirmInvite(t, email, await getOrigin());
  } catch (e) {
    err = e instanceof OwnerLimitError ? "organizador" : e instanceof UserError ? "ocupada" : "error";
    if (!(e instanceof UserError)) console.error(e);
  }
  if (err) redirect(`/i/${t}?e=${err}`);
  redirect(`/i/${t}?ok=1`);
}

export async function withdrawAction(fd: FormData) {
  const t = s(fd, "token");
  const email = await currentEmail();
  if (!email) redirect(`/i/${t}`);
  let err = "";
  try {
    await withdrawSelf(t, email, await getOrigin());
  } catch (e) {
    err = e instanceof UserError ? "salida" : "error";
    if (!(e instanceof UserError)) console.error(e);
  }
  redirect(err ? `/i/${t}?e=${err}` : `/i/${t}?bye=1`);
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
  let flash = "";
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
      case "release":
        await releaseSlot(id, email, s(fd, "pid"));
        ok = "Plaza liberada. Vuelve a mandarle su enlace.";
        break;
      case "exclude-add":
        await addExclusion(id, email, s(fd, "a"), s(fd, "b"));
        ok = "Listo: esas dos personas no se tocarán entre sí.";
        break;
      case "exclude-remove":
        await removeExclusion(id, email, s(fd, "key"));
        ok = "Pareja quitada.";
        break;
      case "kick": {
        const r = await withdrawByOrganizer(id, email, s(fd, "pid"));
        flash = r.redraw ? "resorteo" : r.reassigned ? `salida-${r.reassigned}` : "salida-0";
        break;
      }
      case "include": {
        const r = await includeLate(id, email, s(fd, "pid"));
        flash = r.failed ? "incluida-fallo" : "incluida";
        break;
      }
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
    if (!flash) return { ok };
  } catch (e) {
    return fail(e);
  }
  // El botón desaparece tras sacar/incluir: el aviso se muestra arriba del panel.
  redirect(`/o/${id}?hecho=${flash}#aviso`);
}
