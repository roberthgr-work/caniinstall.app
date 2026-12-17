"use client";

import { useActionState, useEffect, useRef, useState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { AlertDialog } from "radix-ui";
import type { FormState } from "@/app/actions";
import { useToast } from "@/components/ui";

export function Submit({ children, className = "btn", pending }: { children: ReactNode; className?: string; pending?: string }) {
  const { pending: busy } = useFormStatus();
  return (
    <button className={className} type="submit" disabled={busy} aria-busy={busy}>
      {busy ? (
        <>
          <span className="spinner" aria-hidden="true" />
          {pending ?? "Un momento…"}
        </>
      ) : (
        children
      )}
    </button>
  );
}

/**
 * Acción sin vuelta atrás: pide confirmación en un diálogo (Radix AlertDialog).
 * El diálogo vive en un portal, fuera del <form>, así que al confirmar se envía
 * el formulario del botón que lo abrió. Ese botón muestra el «Un momento…».
 */
export function SureSubmit({
  children,
  sure,
  title = "¿Seguro?",
  text,
  className = "btn",
}: {
  children: ReactNode;
  sure: string;
  title?: string;
  text?: ReactNode;
  className?: string;
}) {
  const { pending } = useFormStatus();
  const trigger = useRef<HTMLButtonElement>(null);
  return (
    <AlertDialog.Root>
      <AlertDialog.Trigger asChild>
        <button ref={trigger} type="button" className={className} disabled={pending} aria-busy={pending}>
          {pending ? (
            <>
              <span className="spinner" aria-hidden="true" />
              Un momento…
            </>
          ) : (
            children
          )}
        </button>
      </AlertDialog.Trigger>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="dlg-overlay" />
        <AlertDialog.Content className="dlg" {...(text ? {} : { "aria-describedby": undefined })}>
          <AlertDialog.Title className="dlg-title">{title}</AlertDialog.Title>
          {text && <AlertDialog.Description className="dlg-text">{text}</AlertDialog.Description>}
          <div className="dlg-actions">
            <AlertDialog.Cancel className="btn alt">Cancelar</AlertDialog.Cancel>
            <AlertDialog.Action className="btn gold" onClick={() => trigger.current?.form?.requestSubmit()}>
              {sure}
            </AlertDialog.Action>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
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

async function copy(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    window.prompt("Copia el texto:", text);
    return false;
  }
}

export function CopyButton({ text, label = "Copiar enlace", className = "btn alt sm" }: { text: string; label?: string; className?: string }) {
  const show = useToast();
  return (
    <button type="button" className={className} onClick={async () => (await copy(text)) && show("✓ Copiado")}>
      {label}
    </button>
  );
}

/** ¿El dispositivo tiene menú nativo de compartir? Se decide tras montar para no romper la hidratación. */
function useCanShare() {
  const [can, setCan] = useState(false);
  useEffect(() => setCan(typeof navigator !== "undefined" && typeof navigator.share === "function"), []);
  return can;
}

/**
 * Compartir: en el móvil abre el menú nativo (WhatsApp, SMS, Telegram…);
 * si no existe, copia el texto.
 */
export function ShareButton({ text, label, className = "btn" }: { text: string; label: string; className?: string }) {
  const can = useCanShare();
  const show = useToast();
  return (
    <button
      type="button"
      className={className}
      onClick={async () => {
        if (can) {
          try {
            await navigator.share({ text });
            return;
          } catch (e) {
            if ((e as Error).name === "AbortError") return; // la persona cerró el menú
          }
        }
        if (await copy(text)) show("✓ Copiado. Pégalo en WhatsApp");
      }}
    >
      {label}
    </button>
  );
}

/** Acciones de cada invitación: un solo botón en móvil, copiar + WhatsApp en escritorio. */
export function InviteActions({
  text,
  shareLabel,
  copyLabel = "Copiar invitación",
  className = "btn alt sm",
  waClassName = className,
}: {
  text: string;
  shareLabel: string;
  copyLabel?: string;
  className?: string;
  waClassName?: string;
}) {
  const can = useCanShare();
  if (can) return <ShareButton text={text} label={shareLabel} className={className} />;
  return (
    <>
      <CopyButton text={text} label={copyLabel} className={className} />
      <a className={waClassName} href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer">
        WhatsApp
      </a>
    </>
  );
}

/** Revela el nombre solo al tocar, para que no lo vea quien esté mirando la pantalla. */
export function Reveal({ name }: { name: string }) {
  const [shown, setShown] = useState(false);
  return shown ? (
    <div className="reveal" role="status">
      <p>Le regalas a…</p>
      <strong>{name}</strong>
      <button type="button" className="btn alt sm" onClick={() => setShown(false)}>
        🙈 Ocultar
      </button>
    </div>
  ) : (
    <button type="button" className="btn gold huge block" onClick={() => setShown(true)}>
      🎁 Ver a quién le regalo
    </button>
  );
}
