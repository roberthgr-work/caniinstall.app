import { randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { getKV } from "./kv";
import { confirmMail, organizerMail, resultMail, sendMail } from "./mail";

export type Game = {
  id: string;
  title: string;
  date?: string;
  budget?: string;
  note?: string;
  adminKey: string;
  createdAt: number;
  drawnAt?: number;
};

export type Status = "pending" | "awaiting" | "confirmed";

export type Participant = {
  id: string;
  order: number;
  name: string;
  inviteToken: string;
  status: Status;
  email?: string;
  pendingEmail?: string;
  confirmToken?: string;
  confirmExpires?: number;
  sends?: number[];
  confirmedAt?: number;
  giftTo?: string;
  resultSentAt?: number;
};

export class UserError extends Error {}

const CONFIRM_TTL = 3 * 24 * 3600; // 3 días
const MAX_SENDS_PER_HOUR = 3;
export const EMAIL_RE = /^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']{2,}$/;

const token = (bytes = 18) => randomBytes(bytes).toString("base64url");
const kGame = (id: string) => `g:${id}`;
const kPeople = (id: string) => `g:${id}:p`;
const kInvite = (t: string) => `inv:${t}`;
const kConfirm = (t: string) => `cf:${t}`;

const clean = (s: unknown, max: number) => (typeof s === "string" ? s.trim().slice(0, max) : "");

/** Nombres únicos y legibles: un segundo «María» pasa a ser «María (2)». */
function uniqueNames(names: string[], taken: string[] = []): string[] {
  const low = (s: string) => s.toLocaleLowerCase("es");
  const used = new Set(taken.map(low));
  return names.map((n) => {
    let label = n;
    for (let i = 2; used.has(low(label)); i++) label = `${n} (${i})`;
    used.add(low(label));
    return label;
  });
}

function newParticipant(name: string, order: number): Participant {
  return { id: token(6), order, name, inviteToken: token(), status: "pending" };
}

async function savePeople(gameId: string, people: Participant[]) {
  if (!people.length) return;
  await getKV().hset(kPeople(gameId), Object.fromEntries(people.map((p) => [p.id, JSON.stringify(p)])));
}

export async function loadGame(id: string): Promise<{ game: Game; people: Participant[] } | null> {
  const kv = getKV();
  const raw = await kv.get(kGame(id));
  if (!raw) return null;
  const all = await kv.hgetall(kPeople(id));
  const people = Object.values(all)
    .map((v) => (typeof v === "string" ? JSON.parse(v) : v) as Participant)
    .sort((a, b) => a.order - b.order);
  return { game: JSON.parse(raw) as Game, people };
}

export async function loadAdmin(id: string, key: string | undefined) {
  const data = await loadGame(id);
  if (!data || !key) return null;
  const a = Buffer.from(data.game.adminKey);
  const b = Buffer.from(key);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  return data;
}

export type CreateInput = {
  title: unknown;
  names: unknown;
  date?: unknown;
  budget?: unknown;
  note?: unknown;
  organizerEmail?: unknown;
  secret?: unknown;
};

export async function createGame(input: CreateInput, origin: string) {
  const required = process.env.CREATE_SECRET;
  if (required && input.secret !== required) throw new UserError("La clave para crear juegos no es correcta.");

  const title = clean(input.title, 80);
  if (!title) throw new UserError("Ponle un nombre al grupo.");
  const list = (Array.isArray(input.names) ? input.names : String(input.names ?? "").split(/\r?\n|,/))
    .map((n) => clean(n, 40))
    .filter(Boolean);
  if (list.length < 3) throw new UserError("Hacen falta al menos 3 participantes.");
  if (list.length > 100) throw new UserError("Máximo 100 participantes.");

  const date = clean(input.date, 10);
  const game: Game = {
    id: token(6),
    title,
    date: /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : undefined,
    budget: clean(input.budget, 30) || undefined,
    note: clean(input.note, 300) || undefined,
    adminKey: token(),
    createdAt: Date.now(),
  };
  const people = uniqueNames(list).map((n, i) => newParticipant(n, i));

  const kv = getKV();
  await kv.set(kGame(game.id), JSON.stringify(game));
  await savePeople(game.id, people);
  for (const p of people) await kv.set(kInvite(p.inviteToken), `${game.id}:${p.id}`);

  const adminUrl = `${origin}/o/${game.id}?k=${game.adminKey}`;
  const orgEmail = clean(input.organizerEmail, 120);
  if (orgEmail && EMAIL_RE.test(orgEmail)) {
    await sendMail(organizerMail(game, orgEmail, adminUrl)).catch((e) => console.error(e));
  }
  return { game, people, adminUrl };
}

export async function updateDetails(id: string, key: string, input: { title?: unknown; date?: unknown; budget?: unknown; note?: unknown }) {
  const data = await loadAdmin(id, key);
  if (!data) throw new UserError("Enlace de organizador no válido.");
  const date = clean(input.date, 10);
  const game: Game = {
    ...data.game,
    title: clean(input.title, 80) || data.game.title,
    date: /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : undefined,
    budget: clean(input.budget, 30) || undefined,
    note: clean(input.note, 300) || undefined,
  };
  await getKV().set(kGame(id), JSON.stringify(game));
}

export async function addParticipant(id: string, key: string, name: unknown) {
  const data = await loadAdmin(id, key);
  if (!data) throw new UserError("Enlace de organizador no válido.");
  if (data.game.drawnAt) throw new UserError("El sorteo ya se hizo.");
  const n = clean(name, 40);
  if (!n) throw new UserError("Escribe un nombre.");
  const [label] = uniqueNames([n], data.people.map((p) => p.name));
  const p = newParticipant(label, Math.max(-1, ...data.people.map((x) => x.order)) + 1);
  await savePeople(id, [p]);
  await getKV().set(kInvite(p.inviteToken), `${id}:${p.id}`);
}

export async function removeParticipant(id: string, key: string, pid: string) {
  const data = await loadAdmin(id, key);
  if (!data) throw new UserError("Enlace de organizador no válido.");
  if (data.game.drawnAt) throw new UserError("El sorteo ya se hizo.");
  const p = data.people.find((x) => x.id === pid);
  if (!p) return;
  const kv = getKV();
  await kv.hdel(kPeople(id), pid);
  await kv.del(kInvite(p.inviteToken));
  if (p.confirmToken) await kv.del(kConfirm(p.confirmToken));
}

/** Confirmación manual del organizador (alguien sin acceso a su correo en ese momento). */
export async function setManualEmail(id: string, key: string, pid: string, email: unknown) {
  const data = await loadAdmin(id, key);
  if (!data) throw new UserError("Enlace de organizador no válido.");
  const p = data.people.find((x) => x.id === pid);
  if (!p) throw new UserError("Esa persona ya no está en la lista.");
  const e = clean(email, 120).toLowerCase();
  if (!EMAIL_RE.test(e)) throw new UserError("Ese correo no parece válido.");
  Object.assign(p, { email: e, status: "confirmed", confirmedAt: Date.now(), pendingEmail: undefined });
  await savePeople(id, [p]);
}

async function byToken(key: string) {
  const ref = await getKV().get(key);
  if (!ref) return null;
  const [gameId, pid] = ref.split(":");
  const data = await loadGame(gameId);
  const p = data?.people.find((x) => x.id === pid);
  return data && p ? { ...data, p } : null;
}

export const resolveInvite = (t: string) => byToken(kInvite(t));
export const resolveConfirm = async (t: string) => {
  const r = await byToken(kConfirm(t));
  if (!r || r.p.confirmToken !== t || (r.p.confirmExpires ?? 0) < Date.now()) return null;
  return r;
};

/** El participante escribe su correo: le mandamos el enlace para confirmar. */
export async function requestConfirmation(inviteToken: string, emailRaw: unknown, origin: string) {
  const r = await resolveInvite(inviteToken);
  if (!r) throw new UserError("Esta invitación ya no es válida.");
  if (r.game.drawnAt) throw new UserError("El sorteo ya se hizo.");
  const email = clean(emailRaw, 120).toLowerCase();
  if (!EMAIL_RE.test(email)) throw new UserError("Revisa el correo: parece que falta algo.");

  const now = Date.now();
  const sends = (r.p.sends ?? []).filter((t) => now - t < 3600_000);
  if (sends.length >= MAX_SENDS_PER_HOUR) throw new UserError("Ya enviamos varios correos. Espera un rato y vuelve a intentarlo.");

  const kv = getKV();
  if (r.p.confirmToken) await kv.del(kConfirm(r.p.confirmToken));
  const t = token();
  const p: Participant = {
    ...r.p,
    pendingEmail: email,
    confirmToken: t,
    confirmExpires: now + CONFIRM_TTL * 1000,
    sends: [...sends, now],
    status: r.p.status === "confirmed" ? "confirmed" : "awaiting",
  };
  await kv.set(kConfirm(t), `${r.game.id}:${p.id}`, CONFIRM_TTL);
  await savePeople(r.game.id, [p]);
  await sendMail(confirmMail(r.game, p.name, email, `${origin}/c/${t}`));
  return email;
}

/** El participante pulsa «Sí, participo» desde el correo. */
export async function confirmParticipation(confirmToken: string) {
  const r = await resolveConfirm(confirmToken);
  if (!r) throw new UserError("Este enlace caducó o ya se usó. Pide uno nuevo desde tu invitación.");
  const p: Participant = {
    ...r.p,
    email: r.p.pendingEmail ?? r.p.email,
    pendingEmail: undefined,
    confirmToken: undefined,
    confirmExpires: undefined,
    status: "confirmed",
    confirmedAt: Date.now(),
  };
  await savePeople(r.game.id, [p]);
  await getKV().del(kConfirm(confirmToken));
  return r.p.inviteToken;
}

const sleep = (ms: number) => new Promise((res) => setTimeout(res, ms));

async function sendResults(game: Game, people: Participant[]) {
  const byId = new Map(people.map((p) => [p.id, p]));
  let failed = 0;
  for (const p of people) {
    if (!p.giftTo || p.resultSentAt || !p.email) continue;
    const friend = byId.get(p.giftTo);
    if (!friend) continue;
    try {
      await sendMail(resultMail(game, p.name, p.email, friend.name));
      p.resultSentAt = Date.now();
      await savePeople(game.id, [p]);
    } catch (e) {
      console.error(e);
      failed++;
    }
    await sleep(550); // Resend admite ~2 correos por segundo
  }
  return failed;
}

/** Sorteo: baraja a los confirmados y cada uno regala al siguiente (nadie se toca a sí mismo). */
export async function drawGame(id: string, key: string) {
  const data = await loadAdmin(id, key);
  if (!data) throw new UserError("Enlace de organizador no válido.");
  if (data.game.drawnAt) throw new UserError("El sorteo ya se hizo.");
  const players = data.people.filter((p) => p.status === "confirmed" && p.email);
  if (players.length < 3) throw new UserError("Hacen falta al menos 3 personas confirmadas.");

  for (let i = players.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [players[i], players[j]] = [players[j], players[i]];
  }
  players.forEach((p, i) => (p.giftTo = players[(i + 1) % players.length].id));

  const game = { ...data.game, drawnAt: Date.now() };
  await savePeople(id, players);
  await getKV().set(kGame(id), JSON.stringify(game));
  return sendResults(game, data.people);
}

export async function resendMissing(id: string, key: string) {
  const data = await loadAdmin(id, key);
  if (!data) throw new UserError("Enlace de organizador no válido.");
  if (!data.game.drawnAt) throw new UserError("Todavía no se hizo el sorteo.");
  return sendResults(data.game, data.people);
}
