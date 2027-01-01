import type { MayorLook } from "../game/mayor";

export function MayorFace({ look, size = 72 }: { look: MayorLook; size?: number }) {
  const ry = look.face === "alargada" ? 16 : 14;
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" role="img" aria-label="Alcalde o alcaldesa">
      <circle cx="32" cy="34" r="28" fill="#0b1220" />
      <ellipse cx="32" cy="30" rx="14" ry={ry} fill={look.skin} />
      <circle cx="27" cy="28" r="1.6" fill="#1f2937" />
      <circle cx="37" cy="28" r="1.6" fill="#1f2937" />
      <path d="M27 36c2 2 8 2 10 0" stroke="#7c2d12" strokeWidth="1.4" fill="none" />
      <path d="M16 58c4-12 10-16 16-16s12 4 16 16" fill={look.cloth} />
      {look.hat === "vueltiao" && (
        <g>
          <ellipse cx="32" cy="16" rx="18" ry="4" fill="#f8fafc" stroke="#111827" strokeWidth="1" />
          <path d="M20 16c2-8 22-8 24 0" fill="#f8fafc" stroke="#111827" />
          <path d="M22 14h20" stroke="#111827" strokeWidth="1.2" />
        </g>
      )}
      {look.hat === "aguadeno" && (
        <g>
          <ellipse cx="32" cy="17" rx="16" ry="3.5" fill="#e7d3a1" stroke="#7c5a2b" />
          <path d="M22 17c1-9 19-9 20 0" fill="#f3e2b8" stroke="#7c5a2b" />
        </g>
      )}
    </svg>
  );
}
