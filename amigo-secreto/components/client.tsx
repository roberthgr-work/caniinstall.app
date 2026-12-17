"use client";

import { useActionState, useState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import type { FormState } from "@/app/actions";

export function Submit({ children, className = "btn", pending }: { children: ReactNode; className?: string; pending?: string }) {
  const { pending: busy } = useFormStatus();
  return (
    <button className={className} type="submit" disabled={busy}>
      {busy ? pending ?? "Un momento…" : children}
    </button>
  );
}

/** Botón que pide un segundo toque antes de enviar (para acciones sin vuelta atrás). */
export function SureSubmit({ children, sure, className = "btn" }: { children: ReactNode; sure: string; className?: string }) {
  const [armed, setArmed] = useState(false);
  const { pending } = useFormStatus();
  if (!armed)
    return (
      <button type="button" className={className} onClick={() => setArmed(true)}>
        {children}
      </button>
    );
  return (
    <span className="sure">
      <button className={className} type="submit" disabled={pending}>
        {pending ? "Un momento…" : sure}
      </button>
      {!pending && (
        <button type="button" className="btn alt sm" onClick={() => setArmed(false)}>
          Cancelar
        </button>
      )}
    </span>
  );
}

type Action = (s: FormState, fd: FormData) => Promise<FormState>;

export function ActionForm({
  action,
  hidden,
  children,
  className,
  resetOnOk,
}: {
  action: Action;
  hidden: Record<string, string>;
  children: ReactNode;
  className?: string;
  resetOnOk?: boolean;
}) {
  const [state, run] = useActionState(action, null);
  const [n, setN] = useState(0);
  return (
    <form
      key={resetOnOk ? n : undefined}
      className={className}
      action={async (fd) => {
        await run(fd);
        if (resetOnOk) setN((x) => x + 1);
      }}
    >
      {Object.entries(hidden).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      {children}
      {state && (
        <p className={`msg ${state.error ? "err" : "good"}`} role="status">
          {state.error ?? state.ok}
        </p>
      )}
    </form>
  );
}

export function CopyButton({ text, label = "Copiar enlace", className = "btn alt sm" }: { text: string; label?: string; className?: string }) {
  const [done, setDone] = useState<"" | "ok" | "fail">("");
  return (
    <button
      type="button"
      className={className}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setDone("ok");
        } catch {
          setDone("fail");
          window.prompt("Copia el texto:", text);
        }
        setTimeout(() => setDone(""), 2000);
      }}
    >
      {done === "ok" ? "✓ Copiado" : label}
    </button>
  );
}
