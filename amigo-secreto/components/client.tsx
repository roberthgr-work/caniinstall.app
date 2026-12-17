"use client";

import { useActionState, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { AlertDialog } from "radix-ui";
import type { FormState } from "@/app/actions";
import { useToast } from "@/components/ui";

/**
 * Contenido de un botón que puede estar «ocupado». La etiqueta se queda (invisible)
 * para que el botón no cambie de tamaño; encima aparece el spinner.
 */
function BusyLabel({ busy, children, pending }: { busy: boolean; children: ReactNode; pending?: string }) {
  return (
    <>
      <span className="btn-label">{children}</span>
      {busy && (
        <span className="btn-busy" role="status">
          <span className="spinner" aria-hidden="true" />
          {pending ? <span className="btn-busy-text">{pending}</span> : <span className="sr-only">Un momento…</span>}
        </span>
      )}
    </>
  );
}

export function Submit({ children, className = "btn", pending }: { children: ReactNode; className?: string; pending?: string }) {
  const { pending: busy } = useFormStatus();
  return (
    <button className={className} type="submit" disabled={busy} aria-busy={busy}>
      <BusyLabel busy={busy} pending={pending}>
        {children}
      </BusyLabel>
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
  const [open, setOpen] = useState(false);
  const drag = useSheetDrag(() => setOpen(false));
  return (
    <AlertDialog.Root open={open} onOpenChange={setOpen}>
      <AlertDialog.Trigger asChild>
        <button ref={trigger} type="button" className={className} disabled={pending} aria-busy={pending}>
          <BusyLabel busy={pending}>{children}</BusyLabel>
        </button>
      </AlertDialog.Trigger>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="dlg-overlay" />
        <AlertDialog.Content className="dlg" {...drag} {...(text ? {} : { "aria-describedby": undefined })}>
          <div className="grabber" aria-hidden="true" />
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

/**
 * Hoja inferior arrastrable (solo en el móvil): se cierra al bajarla un poco o con
 * un gesto rápido, como las hojas nativas. Hacia arriba ofrece resistencia.
 */
function useSheetDrag(onClose: () => void) {
  const start = useRef<{ y: number; t: number; id: number } | null>(null);
  const reset = (el: HTMLElement) => {
    el.style.transition = "transform 200ms var(--ease-out)";
    el.style.transform = "";
  };
  return {
    onPointerDown(e: ReactPointerEvent<HTMLElement>) {
      if (start.current || e.pointerType === "mouse" || !matchMedia("(max-width: 600px)").matches) return; // un solo dedo
      if ((e.target as HTMLElement).closest("button, a")) return; // los botones se pulsan, no se arrastran
      start.current = { y: e.clientY, t: performance.now(), id: e.pointerId };
      e.currentTarget.setPointerCapture(e.pointerId);
      e.currentTarget.style.transition = "none";
    },
    onPointerMove(e: ReactPointerEvent<HTMLElement>) {
      const s = start.current;
      if (!s || e.pointerId !== s.id) return;
      const dy = e.clientY - s.y;
      // Hacia abajo sigue al dedo; hacia arriba, cada vez cuesta más.
      const y = dy > 0 ? dy : -Math.sqrt(-dy) * 2;
      e.currentTarget.style.transform = `translateY(${y}px)`;
    },
    onPointerUp(e: ReactPointerEvent<HTMLElement>) {
      const s = start.current;
      if (!s || e.pointerId !== s.id) return;
      start.current = null;
      const dy = e.clientY - s.y;
      const velocity = dy / (performance.now() - s.t);
      if (dy > 90 || (dy > 10 && velocity > 0.11)) onClose();
      else reset(e.currentTarget);
    },
    onPointerCancel(e: ReactPointerEvent<HTMLElement>) {
      start.current = null;
      reset(e.currentTarget);
    },
  };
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
  const toast = useToast();
  // El éxito va en un aviso flotante (no empuja nada); el error se queda junto al formulario.
  useEffect(() => {
    if (!state?.ok) return;
    toast(state.ok);
    if (resetOnOk) setN((x) => x + 1); // vacía los campos tras guardar
  }, [state, toast, resetOnOk]);
  return (
    <form
      key={resetOnOk ? n : undefined}
      className={className}
      action={run}
    >
      {Object.entries(hidden).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      {children}
      {state?.error && (
        <p className="msg err" role="alert">
          {state.error}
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

/**
 * Acciones de cada invitación. En pantallas táctiles, un solo botón «Compartir»
 * (menú nativo); con ratón, copiar + WhatsApp. Lo decide el CSS (pointer: coarse)
 * desde el primer pintado, así no hay salto al hidratar.
 */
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
  return (
    <>
      <span className="on-touch">
        <ShareButton text={text} label={shareLabel} className={className} />
      </span>
      <span className="on-mouse">
        <CopyButton text={text} label={copyLabel} className={className} />
        <a className={waClassName} href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer">
          WhatsApp
        </a>
      </span>
    </>
  );
}

/** Revela el nombre solo al tocar, para que no lo vea quien esté mirando la pantalla. */
export function Reveal({ name }: { name: string }) {
  const [shown, setShown] = useState(false);
  return shown ? (
    <div className="reveal" role="status">
      <p className="reveal-in">Le regalas a…</p>
      <strong className="reveal-in">{name}</strong>
      <button type="button" className="btn alt sm" onClick={() => setShown(false)}>
        🙈 Ocultar
      </button>
    </div>
  ) : (
    <button
      type="button"
      className="btn gold huge block"
      onClick={() => {
        navigator.vibrate?.(12); // toque háptico donde existe (Android)
        setShown(true);
      }}
    >
      🎁 Ver a quién le regalo
    </button>
  );
}
