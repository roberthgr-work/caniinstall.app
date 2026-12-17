/**
 * Lógica pura del sorteo (sin base de datos ni correo), para poder probarla sola.
 * Una asignación es un Map «quien regala» → «a quién le regala».
 */

export type Pair = [string, string];
export type Assignment = Map<string, string>;
export type Rand = (n: number) => number; // entero en [0, n)
export type Valid = (giver: string, receiver: string) => boolean;

export const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);

/** Nadie se regala a sí mismo, y las parejas excluidas no se regalan entre sí (en ninguna dirección). */
export function makeValid(exclusions: Pair[] = []): Valid {
  const banned = new Set(exclusions.map(([a, b]) => pairKey(a, b)));
  return (g, r) => g !== r && !banned.has(pairKey(g, r));
}

const defaultRand: Rand = (n) => Math.floor(Math.random() * n);

function shuffled<T>(xs: T[], rand: Rand): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = rand(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Sorteo nuevo. Prefiere un único círculo (A→B→C→…→A: nadie se regala «en pareja»);
 * si las exclusiones lo hacen muy difícil, acepta cualquier reparto válido.
 * Devuelve null si no existe ninguno.
 */
export function drawAssignment(ids: string[], valid: Valid, rand: Rand = defaultRand): Assignment | null {
  if (ids.length < 2) return null;
  for (let t = 0; t < 4000; t++) {
    const order = shuffled(ids, rand);
    if (order.every((g, i) => valid(g, order[(i + 1) % order.length]))) {
      return new Map(order.map((g, i) => [g, order[(i + 1) % order.length]]));
    }
  }
  // Plan B: búsqueda con vuelta atrás (orden aleatorio para que siga siendo justo).
  const givers = shuffled(ids, rand);
  const used = new Set<string>();
  const out: Assignment = new Map();
  let steps = 0;
  const go = (i: number): boolean => {
    if (i === givers.length) return true;
    if (++steps > 200_000) return false;
    const g = givers[i];
    for (const r of shuffled(ids, rand)) {
      if (used.has(r) || !valid(g, r)) continue;
      used.add(r);
      out.set(g, r);
      if (go(i + 1)) return true;
      used.delete(r);
      out.delete(g);
    }
    return false;
  };
  return go(0) ? out : null;
}

export type Change = { map: Assignment; changed: string[]; redraw: boolean };

/**
 * Alguien (w) deja el juego después del sorteo. Se toca lo mínimo:
 *  1. quien le regalaba a w pasa a regalar a quien w regalaba (1 persona cambia);
 *  2. si eso choca con una exclusión, se intercambia con otra persona (2 cambian);
 *  3. si no hay forma, se vuelve a sortear entre los que quedan (todos cambian).
 * Devuelve null si quedan menos de 2 personas o ningún reparto es posible.
 */
export function removeFromAssignment(current: Assignment, w: string, valid: Valid, rand: Rand = defaultRand): Change | null {
  if (!current.has(w)) return { map: new Map(current), changed: [], redraw: false };
  const m: Assignment = new Map(current);
  const target = m.get(w)!;
  const giver = [...m].find(([, r]) => r === w)![0];
  m.delete(w);
  if (m.size < 2) return null;

  if (giver === target) {
    // w y giver se regalaban entre sí: giver se queda sin nadie; lo metemos en otro hueco.
    m.delete(giver);
    const slot = shuffled([...m], rand).find(([x, y]) => valid(x, giver) && valid(giver, y));
    if (slot) {
      m.set(slot[0], giver);
      m.set(giver, slot[1]);
      return { map: m, changed: [slot[0], giver], redraw: false };
    }
  } else if (valid(giver, target)) {
    m.set(giver, target);
    return { map: m, changed: [giver], redraw: false };
  } else {
    const swap = shuffled([...m], rand).find(([x, y]) => x !== giver && valid(giver, y) && valid(x, target));
    if (swap) {
      m.set(giver, swap[1]);
      m.set(swap[0], target);
      return { map: m, changed: [giver, swap[0]], redraw: false };
    }
  }
  const ids = [...new Set([...current.keys()])].filter((id) => id !== w);
  const fresh = drawAssignment(ids, valid, rand);
  return fresh ? { map: fresh, changed: ids, redraw: true } : null;
}

/**
 * Alguien (n) se une después del sorteo: se mete entre dos personas X→Y,
 * que pasan a ser X→n→Y. Solo cambia X (y n recibe su resultado).
 */
export function insertIntoAssignment(current: Assignment, n: string, valid: Valid, rand: Rand = defaultRand): Change | null {
  if (current.has(n)) return { map: new Map(current), changed: [], redraw: false };
  const m: Assignment = new Map(current);
  const slot = shuffled([...m], rand).find(([x, y]) => valid(x, n) && valid(n, y));
  if (!slot) return null;
  m.set(slot[0], n);
  m.set(n, slot[1]);
  return { map: m, changed: [slot[0], n], redraw: false };
}

/** Comprobación de que un reparto es correcto (todos dan y reciben una vez, y se cumplen las reglas). */
export function isValidAssignment(m: Assignment, valid: Valid): boolean {
  const receivers = [...m.values()];
  return (
    new Set(receivers).size === m.size &&
    receivers.every((r) => m.has(r)) &&
    [...m].every(([g, r]) => valid(g, r))
  );
}
