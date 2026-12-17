import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import Resend from "next-auth/providers/resend";
import type { Provider } from "next-auth/providers";
import { KVAdapter } from "@/lib/auth-adapter";
import { loginMail, sendMail } from "@/lib/mail";

export const googleEnabled = Boolean(process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET);

const providers: Provider[] = [
  Resend({
    apiKey: process.env.RESEND_API_KEY ?? "dev",
    from: process.env.EMAIL_FROM ?? "Amigo secreto <onboarding@resend.dev>",
    maxAge: 24 * 60 * 60,
    // Correo propio (en español y con el mismo estilo); en local se muestra en la consola.
    async sendVerificationRequest({ identifier, url }) {
      await sendMail(loginMail(identifier, url));
    },
  }),
];
if (googleEnabled) {
  // Google ya verifica el correo, así que se puede unir con una cuenta creada por email.
  providers.push(Google({ allowDangerousEmailAccountLinking: true }));
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  adapter: KVAdapter(),
  providers,
  session: { strategy: "jwt" },
  trustHost: true,
  secret: process.env.AUTH_SECRET ?? (process.env.NODE_ENV === "production" ? undefined : "solo-para-desarrollo-local"),
  pages: { signIn: "/entrar", verifyRequest: "/entrar/revisa-tu-correo", error: "/entrar" },
});

/** Correo de la sesión actual, en minúsculas, o null. */
export async function currentEmail(): Promise<string | null> {
  const s = await auth();
  return s?.user?.email?.toLowerCase() ?? null;
}

/** Solo rutas internas, para no redirigir fuera de la app. */
export function safePath(p: unknown, fallback = "/"): string {
  return typeof p === "string" && p.startsWith("/") && !p.startsWith("//") && !p.startsWith("/\\") ? p : fallback;
}
