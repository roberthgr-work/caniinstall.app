import { randomUUID } from "node:crypto";
import type { Adapter, AdapterUser, VerificationToken } from "next-auth/adapters";
import { getKV } from "./kv";

/**
 * Adaptador mínimo de Auth.js sobre nuestro KV (Upstash Redis o memoria).
 * Las sesiones van en JWT; aquí solo guardamos usuarios, cuentas vinculadas
 * y los tokens de los enlaces mágicos por correo.
 */
const kUser = (id: string) => `auth:user:${id}`;
const kEmail = (e: string) => `auth:email:${e.toLowerCase()}`;
const kAccount = (provider: string, id: string) => `auth:account:${provider}:${id}`;
const kToken = (identifier: string, token: string) => `auth:vt:${identifier.toLowerCase()}:${token}`;

type Stored = Omit<AdapterUser, "emailVerified"> & { emailVerified: string | null };
const revive = (s: string | null): AdapterUser | null => {
  if (!s) return null;
  const u = JSON.parse(s) as Stored;
  return { ...u, emailVerified: u.emailVerified ? new Date(u.emailVerified) : null };
};

export function KVAdapter(): Adapter {
  const kv = () => getKV();
  const save = async (u: AdapterUser) => {
    await kv().set(kUser(u.id), JSON.stringify(u));
    await kv().set(kEmail(u.email), u.id);
    return u;
  };
  const getUser = async (id: string) => revive(await kv().get(kUser(id)));

  return {
    async createUser(user) {
      return save({ ...user, id: randomUUID(), email: user.email.toLowerCase() });
    },
    getUser,
    async getUserByEmail(email) {
      const id = await kv().get(kEmail(email));
      return id ? getUser(id) : null;
    },
    async getUserByAccount({ provider, providerAccountId }) {
      const id = await kv().get(kAccount(provider, providerAccountId));
      return id ? getUser(id) : null;
    },
    async updateUser(user) {
      const current = await getUser(user.id);
      if (!current) throw new Error("Usuario no encontrado");
      return save({ ...current, ...user } as AdapterUser);
    },
    async linkAccount(account) {
      await kv().set(kAccount(account.provider, account.providerAccountId), account.userId);
      return account;
    },
    async createVerificationToken(vt) {
      const ttl = Math.max(60, Math.ceil((vt.expires.getTime() - Date.now()) / 1000));
      await kv().set(kToken(vt.identifier, vt.token), JSON.stringify(vt), ttl);
      return vt;
    },
    async useVerificationToken({ identifier, token }) {
      const key = kToken(identifier, token);
      const raw = await kv().get(key);
      if (!raw) return null;
      await kv().del(key); // un solo uso
      const vt = JSON.parse(raw) as VerificationToken & { expires: string };
      return { ...vt, expires: new Date(vt.expires) };
    },
  };
}
