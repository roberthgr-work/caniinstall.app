import Link from "next/link";
import { currentEmail } from "@/auth";
import { signOutAction } from "@/app/actions";

export async function UserBar() {
  const email = await currentEmail();
  return (
    <div className="userbar">
      <Link href="/" className="brand" aria-label="Amigo secreto, inicio">🎁 <span className="brand-text">Amigo secreto</span></Link>
      {email ? (
        <form action={signOutAction} className="who-am-i">
          <span title={email}>{email}</span>
          <input type="hidden" name="next" value="/" />
          <button className="linkish" type="submit">Salir</button>
        </form>
      ) : (
        <Link href="/entrar" className="linkish">Entrar</Link>
      )}
    </div>
  );
}
