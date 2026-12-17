export function Gift({ mark = "?", className }: { mark?: string; className?: string }) {
  return (
    <svg viewBox="0 0 260 220" className={className} role="img" aria-label="Caja de regalo con lazo dorado">
      <ellipse cx="130" cy="205" rx="100" ry="10" fill="#000" opacity=".18" />
      <rect x="40" y="95" width="180" height="110" rx="10" fill="#ffe3e3" />
      <rect x="28" y="70" width="204" height="40" rx="10" fill="#fff" />
      <rect x="116" y="70" width="28" height="135" fill="#f2b632" />
      <path d="M130 70 C 95 20, 50 35, 75 62 C 90 75, 120 72, 130 70Z" fill="#f2b632" />
      <path d="M130 70 C 165 20, 210 35, 185 62 C 170 75, 140 72, 130 70Z" fill="#f2b632" />
      <circle cx="130" cy="68" r="12" fill="#d99a10" />
      <text x="130" y="165" textAnchor="middle" fontFamily="var(--font-title),sans-serif" fontWeight="700" fontSize="44" fill="#c8102e">
        {mark}
      </text>
      <circle cx="62" cy="130" r="5" fill="#c8102e" opacity=".4" />
      <circle cx="196" cy="180" r="5" fill="#c8102e" opacity=".4" />
      <circle cx="190" cy="125" r="4" fill="#f2b632" />
      <circle cx="70" cy="185" r="4" fill="#f2b632" />
    </svg>
  );
}

const COLORS = ["#c8102e", "#1f8a4c", "#d99a10", "#2a6fdb", "#8e3bc7", "#e0610e", "#0f8a8a", "#b5176b"];

/** Primera letra «visible» (un emoji compuesto como 👩‍👧‍👦 cuenta como una sola). */
function initial(name: string) {
  const first = new Intl.Segmenter("es", { granularity: "grapheme" }).segment(name.trim())[Symbol.iterator]().next().value;
  return first ? first.segment.toLocaleUpperCase("es") : "?";
}

export function Avatar({ name, i }: { name: string; i: number }) {
  return (
    <span className="av" style={{ background: COLORS[i % COLORS.length] }} aria-hidden="true">
      {initial(name)}
    </span>
  );
}
