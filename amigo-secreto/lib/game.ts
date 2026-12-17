import { randomBytes, randomInt } from "node:crypto";
import { type Assignment, type Pair, drawAssignment, insertIntoAssignment, makeValid, pairKey, removeFromAssignment } from "./assign";
import { getKV } from "./kv";
import { changeMail, noticeMail, organizerMail, resultMail, sendMail } from "./mail";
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
  /** Parejas (ids) que no se regalan entre sí, p. ej. madre e hija. */
  exclusions?: Pair[];
};

/** declined: dijo que no participa o se retiró. */
export type Status = "pending" | "confirmed" | "declined";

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
  /** El correo pendiente es un aviso de cambio (y no el primer resultado). */
  mailKind?: "change";
  withdrawnAt?: number;
};

/** ¿Está dentro del sorteo ya hecho? */
export const inDraw = (p: Participant) => Boolean(p.giftToSealed);

export class UserError extends Error {}
export class OwnerLimitError extends UserError {
  constructor() {
    super("Como organizador solo puedes confirmar tu propia plaza. Así nadie puede conocer el resultado de otra persona.");
  }
}

export const EMAIL_RE = /^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']{2,}$/;

const rand = (n: number) => randomInt(n);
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

async function saveGame(game: Game) {
  await getKV().set(kGame(game.id), JSON.stringify(game));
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
  /** Parejas por nombre: [["Elisa", "Larisa"]]. */
  exclusions?: unknown;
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
  const byName = (n: unknown) => people.find((p) => lower(p.name) === lower(clean(n, 40)))?.id;
  game.exclusions = [];
  for (const pair of Array.isArray(input.exclusions) ? input.exclusions : []) {
    const [a, b] = Array.isArray(pair) ? pair.map(byName) : [];
    if (!a || !b) throw new UserError(`No encuentro a esas personas para excluir: ${JSON.stringify(pair)}`);
    if (a !== b && !game.exclusions.some(([x, y]) => pairKey(x, y) === pairKey(a, b))) game.exclusions.push([a, b]);
  }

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
  const exclusions = (data.game.exclusions ?? []).filter(([a, b]) => a !== pid && b !== pid);
  await saveGame({ ...data.game, exclusions });
}

/* ---------- parejas que no se regalan entre sí ---------- */

export async function addExclusion(id: string, email: string | null, a: string, b: string) {
  const data = await owned(id, email);
  if (data.game.drawnAt) throw new UserError("El sorteo ya se hizo: las parejas se eligen antes.");
  const ids = new Set(data.people.map((p) => p.id));
  if (!ids.has(a) || !ids.has(b)) throw new UserError("Elige dos personas de la lista.");
  if (a === b) throw new UserError("Elige dos personas distintas.");
  const exclusions = data.game.exclusions ?? [];
  if (exclusions.some(([x, y]) => pairKey(x, y) === pairKey(a, b))) throw new UserError("Esa pareja ya está.");
  await saveGame({ ...data.game, exclusions: [...exclusions, [a, b]] });
}

export async function removeExclusion(id: string, email: string | null, key: string) {
  const data = await owned(id, email);
  if (data.game.drawnAt) throw new UserError("El sorteo ya se hizo.");
  await saveGame({ ...data.game, exclusions: (data.game.exclusions ?? []).filter(([a, b]) => pairKey(a, b) !== key) });
}

/** ¿Se puede sortear con estas personas y parejas? (para avisar antes de pulsar). */
export function drawIsPossible(game: Game, people: Participant[]) {
  const ids = people.filter((p) => p.status === "confirmed" && p.email).map((p) => p.id);
  return ids.length < 3 || drawAssignment(ids, makeValid(game.exclusions)) !== null;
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
export async function confirmInvite(inviteToken: string, sessionEmail: string, origin: string) {
  const r = await resolveInvite(inviteToken);
  if (!r) throw new UserError("Esta invitación ya no es válida.");
  const email = lower(sessionEmail);
  if (r.p.status === "confirmed" && r.p.email === email) return; // ya estaba
  if (r.p.status === "confirmed" && r.p.email && r.p.email !== email) {
    throw new UserError("Esta plaza ya está confirmada por otra persona.");
  }
  // El organizador tiene todos los enlaces: solo puede ocupar una plaza,
  // para que no pueda recibir el resultado de nadie más.
  if (email === lower(r.game.ownerEmail) && r.people.some((x) => x.id !== r.p.id && x.email === email)) {
    throw new OwnerLimitError();
  }
  await savePeople(r.game.id, [{ ...r.p, email, status: "confirmed", confirmedAt: Date.now(), withdrawnAt: undefined }]);
  if (r.game.drawnAt) {
    // Confirma tarde: queda fuera hasta que quien organiza le incluya (solo cambia una persona).
    await sendMail(
      noticeMail(r.game, r.game.ownerEmail, `${r.p.name} se quiere unir al amigo secreto`, [
        `${r.p.name} confirmó después del sorteo.`,
        "Si quieres incluirle, entra a tu panel y pulsa «Incluir en el sorteo». Solo cambiará el amigo secreto de una persona, que recibirá un correo.",
      ], `${origin}/o/${r.game.id}`)
    ).catch((e) => console.error(e));
  }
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

function loadAssignment(game: Game, people: Participant[]): Assignment {
  return new Map(people.filter(inDraw).map((p) => [p.id, unseal(p.giftToSealed!, sealContext(game.id, p.id))]));
}

/** Manda su correo a quien aún no lo tenga. `only` limita a quién se le envía; los nombres se buscan entre todos. */
async function sendResults(game: Game, people: Participant[], only?: Participant[]) {
  const byId = new Map(people.map((p) => [p.id, p]));
  let failed = 0;
  for (const p of only ?? people) {
    if (!p.giftToSealed || p.resultSentAt || !p.email || p.status !== "confirmed") continue;
    const friend = byId.get(unseal(p.giftToSealed, sealContext(game.id, p.id)));
    if (!friend) continue;
    try {
      const mail = p.mailKind === "change" ? changeMail(game, p.name, p.email, friend.name) : resultMail(game, p.name, p.email, friend.name);
      await sendMail(mail);
      p.resultSentAt = Date.now();
      p.mailKind = undefined;
      await savePeople(game.id, [p]);
    } catch (e) {
      console.error(e);
      failed++;
    }
    await sleep(550); // Resend admite ~2 correos por segundo
  }
  return failed;
}

/** Guarda un reparto nuevo para quienes cambian y les manda su correo. */
async function applyChanges(game: Game, people: Participant[], map: Assignment, changed: string[], kind: "change" | "new") {
  const touched: Participant[] = [];
  for (const pid of changed) {
    const p = people.find((x) => x.id === pid);
    const to = map.get(pid);
    if (!p || !to) continue;
    // Quien ya tenía resultado recibe un aviso de cambio; quien entra nuevo, su resultado.
    const hadResult = inDraw(p);
    p.giftToSealed = seal(to, sealContext(game.id, pid));
    p.resultSentAt = undefined;
    p.mailKind = kind === "change" || hadResult ? "change" : undefined;
    touched.push(p);
  }
  await savePeople(game.id, touched);
  return sendResults(game, people, touched);
}

/** Sorteo: respeta las parejas excluidas y, si puede, forma un único círculo. */
export async function drawGame(id: string, email: string | null) {
  const data = await owned(id, email);
  if (data.game.drawnAt) throw new UserError("El sorteo ya se hizo.");
  const players = data.people.filter((p) => p.status === "confirmed" && p.email);
  if (players.length < 3) throw new UserError("Hacen falta al menos 3 personas confirmadas.");

  const map = drawAssignment(players.map((p) => p.id), makeValid(data.game.exclusions), rand);
  if (!map) throw new UserError("Con las parejas que no se pueden tocar no hay forma de hacer el sorteo. Quita alguna pareja o espera a que confirme más gente.");
  for (const p of players) p.giftToSealed = seal(map.get(p.id)!, sealContext(id, p.id));

  const game = { ...data.game, drawnAt: Date.now() };
  await savePeople(id, players);
  await saveGame(game);
  return sendResults(game, data.people);
}

export async function resendMissing(id: string, email: string | null) {
  const data = await owned(id, email);
  if (!data.game.drawnAt) throw new UserError("Todavía no se hizo el sorteo.");
  return sendResults(data.game, data.people);
}

export type WithdrawResult = { reassigned: number; redraw: boolean };

/**
 * Alguien deja el juego. Antes del sorteo solo se marca. Después, se reasigna
 * lo mínimo (normalmente 1 persona) y solo los afectados reciben un correo.
 * Nadie, tampoco el organizador, ve quién le regalaba a quién.
 */
async function withdrawCore(data: { game: Game; people: Participant[] }, p: Participant): Promise<WithdrawResult> {
  const { game, people } = data;
  if (p.status === "declined") return { reassigned: 0, redraw: false };
  let result: WithdrawResult = { reassigned: 0, redraw: false };
  if (game.drawnAt && inDraw(p)) {
    const change = removeFromAssignment(loadAssignment(game, people), p.id, makeValid(game.exclusions), rand);
    if (!change) {
      throw new UserError("Si sale esta persona quedan muy pocas para el sorteo (o las parejas excluidas lo impiden). Habla con el grupo antes.");
    }
    p.giftToSealed = undefined;
    p.status = "declined";
    p.withdrawnAt = Date.now();
    await savePeople(game.id, [p]);
    await applyChanges(game, people, change.map, change.changed, "change");
    result = { reassigned: change.changed.length, redraw: change.redraw };
  } else {
    p.status = "declined";
    p.withdrawnAt = Date.now();
    await savePeople(game.id, [p]);
  }
  return result;
}

/** El propio participante deja el juego desde su invitación. */
export async function withdrawSelf(inviteToken: string, sessionEmail: string, origin: string) {
  const r = await resolveInvite(inviteToken);
  if (!r) throw new UserError("Esta invitación ya no es válida.");
  if (r.p.email !== lower(sessionEmail)) throw new UserError("Solo puede retirarse quien confirmó esta plaza.");
  const res = await withdrawCore(r, r.p);
  await sendMail(
    noticeMail(r.game, r.game.ownerEmail, `${r.p.name} ya no participa`, [
      `${r.p.name} dejó el amigo secreto «${r.game.title}».`,
      res.redraw
        ? "No había otra forma de cumplir las reglas, así que se volvió a sortear entre los que quedan y todos recibieron un correo nuevo."
        : res.reassigned
          ? `Ya reasignamos automáticamente a ${res.reassigned === 1 ? "la persona afectada" : `las ${res.reassigned} personas afectadas`}, que recibieron un correo. Nadie más tiene que hacer nada.`
          : "Todavía no se había sorteado: no hay que hacer nada más.",
    ], `${origin}/o/${r.game.id}`)
  ).catch((e) => console.error(e));
  return res;
}

/** El organizador saca a alguien (p. ej. avisó por teléfono de que no puede). */
export async function withdrawByOrganizer(id: string, email: string | null, pid: string) {
  const data = await owned(id, email);
  const p = data.people.find((x) => x.id === pid);
  if (!p) throw new UserError("Esa persona ya no está en la lista.");
  return withdrawCore(data, p);
}

/** Incluir a alguien que confirmó después del sorteo: se mete en el círculo y solo cambia una persona. */
export async function includeLate(id: string, email: string | null, pid: string) {
  const data = await owned(id, email);
  if (!data.game.drawnAt) throw new UserError("Todavía no se hizo el sorteo.");
  const p = data.people.find((x) => x.id === pid);
  if (!p || p.status !== "confirmed" || !p.email) throw new UserError("Esa persona aún no ha confirmado.");
  if (inDraw(p)) return { reassigned: 0 };
  const change = insertIntoAssignment(loadAssignment(data.game, data.people), p.id, makeValid(data.game.exclusions), rand);
  if (!change) throw new UserError("Con las parejas excluidas no hay un hueco válido para esta persona.");
  const failed = await applyChanges(data.game, data.people, change.map, change.changed, "new");
  return { reassigned: change.changed.length - 1, failed };
}
