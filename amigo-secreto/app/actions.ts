"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import {
  UserError,
  addParticipant,
  confirmParticipation,
  createGame,
  drawGame,
  removeParticipant,
  requestConfirmation,
  resendMissing,
  setManualEmail,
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

export async function createAction(_: FormState, fd: FormData): Promise<FormState> {
  let url: string;
  try {
    const origin = await getOrigin();
    const r = await createGame(
      {
        title: s(fd, "title"),
        names: s(fd, "names"),
        date: s(fd, "date"),
        budget: s(fd, "budget"),
        note: s(fd, "note"),
        organizerEmail: s(fd, "organizerEmail"),
        secret: s(fd, "secret"),
      },
      origin
    );
    url = `/o/${r.game.id}?k=${r.game.adminKey}&nuevo=1`;
  } catch (e) {
    return fail(e);
  }
  redirect(url);
}

export async function inviteAction(_: FormState, fd: FormData): Promise<FormState> {
  try {
    const email = await requestConfirmation(s(fd, "token"), s(fd, "email"), await getOrigin());
    revalidatePath(`/i/${s(fd, "token")}`);
    return { ok: email };
  } catch (e) {
    return fail(e);
  }
}

export async function confirmAction(fd: FormData) {
  const t = s(fd, "token");
  let invite: string;
  try {
    invite = await confirmParticipation(t);
  } catch {
    redirect(`/c/${t}?e=1`);
  }
  redirect(`/i/${invite}?ok=1`);
}

export async function adminAction(_: FormState, fd: FormData): Promise<FormState> {
  const id = s(fd, "id");
  const k = s(fd, "k");
  try {
    let ok = "Guardado.";
    switch (s(fd, "op")) {
      case "update":
        await updateDetails(id, k, { title: s(fd, "title"), date: s(fd, "date"), budget: s(fd, "budget"), note: s(fd, "note") });
        break;
      case "add":
        await addParticipant(id, k, s(fd, "name"));
        ok = "Añadido. Ya puedes compartir su enlace.";
        break;
      case "remove":
        await removeParticipant(id, k, s(fd, "pid"));
        ok = "Quitado de la lista.";
        break;
      case "manual":
        await setManualEmail(id, k, s(fd, "pid"), s(fd, "email"));
        ok = "Marcado como confirmado.";
        break;
      case "draw": {
        const failed = await drawGame(id, k);
        ok = failed ? `Sorteo hecho, pero ${failed} correo(s) no salieron. Pulsa «Reenviar».` : "¡Sorteo hecho! Todos recibieron su correo.";
        break;
      }
      case "resend": {
        const failed = await resendMissing(id, k);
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
