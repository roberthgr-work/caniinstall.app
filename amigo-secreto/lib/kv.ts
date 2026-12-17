import { Redis } from "@upstash/redis";

/** Almacén clave-valor mínimo: Upstash Redis en Vercel, memoria en desarrollo local. */
export interface KV {
  get(key: string): Promise<string | null>;
  set(key: string, value: string, ttlSeconds?: number): Promise<void>;
  del(key: string): Promise<void>;
  hset(key: string, fields: Record<string, string>): Promise<void>;
  hgetall(key: string): Promise<Record<string, string>>;
  hdel(key: string, field: string): Promise<void>;
}

function redisKV(url: string, token: string): KV {
  const r = new Redis({ url, token, automaticDeserialization: false });
  return {
    get: (k) => r.get<string>(k),
    async set(k, v, ttl) {
      if (ttl) await r.set(k, v, { ex: ttl });
      else await r.set(k, v);
    },
    async del(k) {
      await r.del(k);
    },
    async hset(k, f) {
      await r.hset(k, f);
    },
    async hgetall(k) {
      return ((await r.hgetall<Record<string, string>>(k)) ?? {}) as Record<string, string>;
    },
    async hdel(k, f) {
      await r.hdel(k, f);
    },
  };
}

type Mem = { kv: Map<string, { v: string; exp?: number }>; h: Map<string, Map<string, string>> };
const g = globalThis as unknown as { __amigoMem?: Mem };

function memoryKV(): KV {
  const m = (g.__amigoMem ??= { kv: new Map(), h: new Map() });
  return {
    async get(k) {
      const e = m.kv.get(k);
      if (!e) return null;
      if (e.exp && e.exp < Date.now()) {
        m.kv.delete(k);
        return null;
      }
      return e.v;
    },
    async set(k, v, ttl) {
      m.kv.set(k, { v, exp: ttl ? Date.now() + ttl * 1000 : undefined });
    },
    async del(k) {
      m.kv.delete(k);
      m.h.delete(k);
    },
    async hset(k, f) {
      const h = m.h.get(k) ?? new Map();
      for (const [a, b] of Object.entries(f)) h.set(a, b);
      m.h.set(k, h);
    },
    async hgetall(k) {
      return Object.fromEntries(m.h.get(k) ?? []);
    },
    async hdel(k, f) {
      m.h.get(k)?.delete(f);
    },
  };
}

let kv: KV | undefined;

export function getKV(): KV {
  if (kv) return kv;
  const url = process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN;
  if (url && token) return (kv = redisKV(url, token));
  if (process.env.NODE_ENV === "production" && !process.env.ALLOW_MEMORY_STORE) {
    throw new Error(
      "Falta la base de datos: conecta Upstash Redis al proyecto en Vercel (Storage → Upstash Redis) para que se creen KV_REST_API_URL y KV_REST_API_TOKEN."
    );
  }
  return (kv = memoryKV());
}
