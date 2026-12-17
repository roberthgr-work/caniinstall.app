import { randomBytes, randomInt } from "node:crypto";
import { getKV } from "./kv";
import { organizerMail, resultMail, sendMail } from "./mail";
import { seal, unseal } from "./seal";

export type Game = {
  id: string;
  title: string;
  date?: string;
  budget?: string;
  note?: string;
  ownerEmail: string;
  createdAt: number;
  drawnAt?: number;
};

export type Status = "pending" | "confirmed";

export type Participant = {
  id: string;
  order: number;
  name: string;
  inviteToken: string;
  status: Status;
  email?: string;
  confirmedAt?: number;
  /** id de la persona a la que regala, cifrado (ver lib/seal.ts). */
  giftToSealed?: string;
  resultSentAt?: number;
};

export class UserError extends Error {}
export class OwnerLimitError extends UserError {
  constructor() {
    super("Como organizador solo puedes confirmar tu propia plaza. Así nadie puede conocer el resultado de otra persona.");
  }
}

export const EMAIL_RE = /^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']{2,}$/;

const token = (bytes = 18) => randomBytes(bytes).toString("base64url");
const kGame = (id: string) => `g:${id}`;
const kPeople = (id: string) => `g:${id}:p`;
const kInvite = (t: string) => `inv:${t}`;
const kOwner = (email: string) => `owner:${email.toLowerCase()}`;

const clean = (s: unknown, max: number) => (typeof s === "string" ? s.trim().slice(0, max) : "");
const lower = (s: string) => s.toLowerCase();

/** ¿Puede este correo crear grupos? Con ORGANIZER_EMAILS se limita a una lista. */
export function canOrganize(email: string | null): boolean {
  if (!email) return false;
  const list = (process.env.ORGANIZER_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
  return !list.length || list.includes(lower(email));
}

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

/** El juego, solo si quien pregunta es su organizador. */
export async function loadOwned(id: string, email: string | null) {
  const data = await loadGame(id);
  if (!data || !email || lower(data.game.ownerEmail) !== lower(email)) return null;
  return data;
}

async function owned(id: string, email: string | null) {
  const data = await loadOwned(id, email);
  if (!data) throw new UserError("Este grupo no es tuyo o ya no existe.");
  return data;
}

export async function listOwned(email: string) {
  const all = await getKV().hgetall(kOwner(email));
  return Object.entries(all)
    .map(([id, v]) => ({ id, ...(JSON.parse(v) as { title: string; createdAt: number }) }))
    .sort((a, b) => b.createdAt - a.createdAt);
}

export type CreateInput = {
  title: unknown;
  names: unknown;
  date?: unknown;
  budget?: unknown;
  note?: unknown;
};

export async function createGame(input: CreateInput, ownerEmail: string, origin: string, notifyOwner = false) {
  const title = clean(input.title, 80);
  if (!title) throw new UserError("Ponle un nombre al grupo.");
  if (!EMAIL_RE.test(ownerEmail)) throw new UserError("Falta el correo del organizador.");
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
    ownerEmail: lower(ownerEmail),
    createdAt: Date.now(),
  };
  const people = uniqueNames(list).map((n, i) => newParticipant(n, i));

  const kv = getKV();
  await kv.set(kGame(game.id), JSON.stringify(game));
  await savePeople(game.id, people);
  for (const p of people) await kv.set(kInvite(p.inviteToken), `${game.id}:${p.id}`);
  await kv.hset(kOwner(game.ownerEmail), { [game.id]: JSON.stringify({ title, createdAt: game.createdAt }) });

  const panelUrl = `${origin}/o/${game.id}`;
  if (notifyOwner) await sendMail(organizerMail(game, game.ownerEmail, panelUrl)).catch((e) => console.error(e));
  return { game, people, panelUrl };
}

export async function updateDetails(id: string, email: string | null, input: { title?: unknown; date?: unknown; budget?: unknown; note?: unknown }) {
  const { game: g } = await owned(id, email);
  const date = clean(input.date, 10);
  const game: Game = {
    ...g,
    title: clean(input.title, 80) || g.title,
    date: /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : undefined,
    budget: clean(input.budget, 30) || undefined,
    note: clean(input.note, 300) || undefined,
  };
  await getKV().set(kGame(id), JSON.stringify(game));
  await getKV().hset(kOwner(game.ownerEmail), { [id]: JSON.stringify({ title: game.title, createdAt: game.createdAt }) });
}

export async function addParticipant(id: string, email: string | null, name: unknown) {
  const data = await owned(id, email);
  if (data.game.drawnAt) throw new UserError("El sorteo ya se hizo.");
  const n = clean(name, 40);
  if (!n) throw new UserError("Escribe un nombre.");
  const [label] = uniqueNames([n], data.people.map((p) => p.name));
  const p = newParticipant(label, Math.max(-1, ...data.people.map((x) => x.order)) + 1);
  await savePeople(id, [p]);
  await getKV().set(kInvite(p.inviteToken), `${id}:${p.id}`);
}

export async function removeParticipant(id: string, email: string | null, pid: string) {
  const data = await owned(id, email);
  if (data.game.drawnAt) throw new UserError("El sorteo ya se hizo.");
  const p = data.people.find((x) => x.id === pid);
  if (!p) return;
  await getKV().hdel(kPeople(id), pid);
  await getKV().del(kInvite(p.inviteToken));
}

/** Deja libre una plaza confirmada (p. ej. si la confirmó quien no era). No revela nada. */
export async function releaseSlot(id: string, email: string | null, pid: string) {
  const data = await owned(id, email);
  if (data.game.drawnAt) throw new UserError("El sorteo ya se hizo.");
  const p = data.people.find((x) => x.id === pid);
  if (!p) throw new UserError("Esa persona ya no está en la lista.");
  await savePeople(id, [{ ...p, email: undefined, status: "pending", confirmedAt: undefined }]);
}

export async function resolveInvite(t: string) {
  const ref = await getKV().get(kInvite(t));
  if (!ref) return null;
  const [gameId, pid] = ref.split(":");
  const data = await loadGame(gameId);
  const p = data?.people.find((x) => x.id === pid);
  return data && p ? { ...data, p } : null;
}

/**
 * Confirma la participación con el correo de la sesión: haber entrado con
 * Google o con el enlace mágico demuestra que ese correo es suyo.
 * Un mismo correo puede confirmar a varias personas (p. ej. madre e hijo).
 */
export async function confirmInvite(inviteToken: string, sessionEmail: string) {
  const r = await resolveInvite(inviteToken);
  if (!r) throw new UserError("Esta invitación ya no es válida.");
  if (r.game.drawnAt) throw new UserError("El sorteo ya se hizo.");
  const email = lower(sessionEmail);
  if (r.p.status === "confirmed" && r.p.email && r.p.email !== email) {
    throw new UserError("Esta plaza ya está confirmada por otra persona.");
  }
  // El organizador tiene todos los enlaces: solo puede ocupar una plaza,
  // para que no pueda recibir el resultado de nadie más.
  if (email === lower(r.game.ownerEmail) && r.people.some((x) => x.id !== r.p.id && x.email === email)) {
    throw new OwnerLimitError();
  }
  await savePeople(r.game.id, [{ ...r.p, email, status: "confirmed", confirmedAt: Date.now() }]);
}

/** Dejar la plaza libre para confirmar con otro correo. */
export async function unconfirmInvite(inviteToken: string, sessionEmail: string) {
  const r = await resolveInvite(inviteToken);
  if (!r || r.game.drawnAt) return;
  if (r.p.email && lower(r.p.email) !== lower(sessionEmail)) throw new UserError("Solo puede cambiarlo quien confirmó.");
  await savePeople(r.game.id, [{ ...r.p, email: undefined, status: "pending", confirmedAt: undefined }]);
}

const sealContext = (gameId: string, pid: string) => `${gameId}:${pid}`;

/** A quién le regala esta persona, solo si quien pregunta es ella (sesión con su correo). */
export async function revealFor(inviteToken: string, sessionEmail: string | null): Promise<string | null> {
  if (!sessionEmail) return null;
  const r = await resolveInvite(inviteToken);
  if (!r || !r.game.drawnAt || !r.p.giftToSealed || r.p.email !== lower(sessionEmail)) return null;
  const friendId = unseal(r.p.giftToSealed, sealContext(r.game.id, r.p.id));
  return r.people.find((x) => x.id === friendId)?.name ?? null;
}

const sleep = (ms: number) => new Promise((res) => setTimeout(res, ms));

async function sendResults(game: Game, people: Participant[]) {
  const byId = new Map(people.map((p) => [p.id, p]));
  let failed = 0;
  for (const p of people) {
    if (!p.giftToSealed || p.resultSentAt || !p.email) continue;
    const friend = byId.get(unseal(p.giftToSealed, sealContext(game.id, p.id)));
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
export async function drawGame(id: string, email: string | null) {
  const data = await owned(id, email);
  if (data.game.drawnAt) throw new UserError("El sorteo ya se hizo.");
  const players = data.people.filter((p) => p.status === "confirmed" && p.email);
  if (players.length < 3) throw new UserError("Hacen falta al menos 3 personas confirmadas.");

  for (let i = players.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [players[i], players[j]] = [players[j], players[i]];
  }
  players.forEach((p, i) => (p.giftToSealed = seal(players[(i + 1) % players.length].id, sealContext(id, p.id))));

  const game = { ...data.game, drawnAt: Date.now() };
  await savePeople(id, players);
  await getKV().set(kGame(id), JSON.stringify(game));
  return sendResults(game, data.people);
}

export async function resendMissing(id: string, email: string | null) {
  const data = await owned(id, email);
  if (!data.game.drawnAt) throw new UserError("Todavía no se hizo el sorteo.");
  return sendResults(data.game, data.people);
}
