"use client";

/**
 * Primitivos de Radix UI con el estilo de la app.
 * Radix aporta el comportamiento accesible (teclado, foco, lectores de pantalla);
 * aquí solo se viste y se anima.
 */
import { createContext, useCallback, useContext, useState, type CSSProperties, type ReactNode } from "react";
import { Collapsible, Select, Toast } from "radix-ui";

/* ---------- Desplegable («Más opciones», «¿Ya no puede participar?»…) ---------- */

export function Disclosure({
  summary,
  children,
  className,
  style,
}: {
  summary: ReactNode;
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <Collapsible.Root className={`disclosure${className ? ` ${className}` : ""}`} style={style}>
      <Collapsible.Trigger className="disclosure-trigger">
        {summary}
        <span className="chev" aria-hidden="true" />
      </Collapsible.Trigger>
      <Collapsible.Content className="disclosure-content">{children}</Collapsible.Content>
    </Collapsible.Root>
  );
}

/* ---------- Selector (funciona dentro de <form>: Radix crea el <select> oculto) ---------- */

export function Picker({
  id,
  name,
  options,
  placeholder = "Elige…",
  required,
}: {
  id: string;
  name: string;
  options: { value: string; label: string }[];
  placeholder?: string;
  required?: boolean;
}) {
  return (
    <Select.Root name={name} required={required}>
      <Select.Trigger id={id} className="select-trigger">
        <Select.Value placeholder={placeholder} />
        <span className="chev" aria-hidden="true" />
      </Select.Trigger>
      <Select.Portal>
        <Select.Content className="select-content" position="popper" sideOffset={6} collisionPadding={12}>
          <Select.Viewport className="select-viewport">
            {options.map((o) => (
              <Select.Item key={o.value} value={o.value} className="select-item">
                <Select.ItemText>{o.label}</Select.ItemText>
                <Select.ItemIndicator className="select-check">✓</Select.ItemIndicator>
              </Select.Item>
            ))}
          </Select.Viewport>
        </Select.Content>
      </Select.Portal>
    </Select.Root>
  );
}

/* ---------- Avisos efímeros («✓ Copiado») ---------- */

const ToastCtx = createContext<(msg: string) => void>(() => {});

export function Toaster({ children }: { children: ReactNode }) {
  const [msg, setMsg] = useState("");
  const [open, setOpen] = useState(false);
  const [n, setN] = useState(0);
  // Si ya hay un aviso visible, se cambia el texto en su sitio (sin volver a animar
  // la entrada ni parpadear) y se reinicia su temporizador: Radix lo reinicia al
  // cambiar `duration`, de ahí el ±1 ms.
  const show = useCallback((m: string) => {
    setMsg(m);
    setN((x) => x + 1);
    setOpen(true);
  }, []);
  return (
    <ToastCtx.Provider value={show}>
      <Toast.Provider swipeDirection="down" label="Avisos">
        {children}
        <Toast.Root className="toast" open={open} onOpenChange={setOpen} duration={1800 + (n % 2)}>
          <Toast.Title>{msg}</Toast.Title>
        </Toast.Root>
        <Toast.Viewport className="toast-viewport" />
      </Toast.Provider>
    </ToastCtx.Provider>
  );
}

export const useToast = () => useContext(ToastCtx);
