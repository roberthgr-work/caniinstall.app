import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

/**
 * Cifra quién le regala a quién (AES-256-GCM) para que la base de datos no lo
 * muestre en claro. La clave sale de RESULTS_SECRET (o AUTH_SECRET).
 * Cada valor va atado a su juego y participante: no se puede copiar a otra plaza.
 */
function key(): Buffer {
  const secret = process.env.RESULTS_SECRET ?? process.env.AUTH_SECRET;
  if (!secret) {
    if (process.env.NODE_ENV === "production") throw new Error("Falta RESULTS_SECRET o AUTH_SECRET para cifrar el sorteo.");
    return createHash("sha256").update("solo-para-desarrollo-local").digest();
  }
  return createHash("sha256").update(`amigo-secreto:${secret}`).digest();
}

export function seal(plain: string, context: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key(), iv);
  c.setAAD(Buffer.from(context));
  const body = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]).toString("base64url");
}

export function unseal(sealed: string, context: string): string {
  const raw = Buffer.from(sealed, "base64url");
  const d = createDecipheriv("aes-256-gcm", key(), raw.subarray(0, 12));
  d.setAAD(Buffer.from(context));
  d.setAuthTag(raw.subarray(12, 28));
  return Buffer.concat([d.update(raw.subarray(28)), d.final()]).toString("utf8");
}
