const SKIN: Record<string, { bg: string; accent: string; mark: string }> = {
  jac: { bg: "#7c2d12", accent: "#fdba74", mark: "JAC" },
  concejo: { bg: "#1e3a5f", accent: "#fde68a", mark: "CON" },
  policia: { bg: "#14532d", accent: "#86efac", mark: "PNC" },
  prensa: { bg: "#1e293b", accent: "#7dd3fc", mark: "PRE" },
  contratista: { bg: "#3f3f46", accent: "#fbbf24", mark: "SEC" },
  gremio: { bg: "#3f2a14", accent: "#fcd34d", mark: "GRE" },
  ambiente: { bg: "#064e3b", accent: "#6ee7b7", mark: "AMB" },
  hacienda: { bg: "#312e81", accent: "#c4b5fd", mark: "HAC" },
  enlace: { bg: "#0f3d4c", accent: "#67e8f9", mark: "ENL" },
  citante: { bg: "#4c1d95", accent: "#ddd6fe", mark: "CIT" },
};

export function CharacterAvatar({ id, size = 64 }: { id: string; size?: number }) {
  const tone = SKIN[id] ?? SKIN.enlace;
  return (
    <svg className="character-avatar" width={size} height={size} viewBox="0 0 64 64" role="img" aria-label={tone.mark} data-avatar={id}>
      <circle cx="32" cy="32" r="30" fill={tone.bg} stroke={tone.accent} strokeWidth="2" />
      <circle cx="32" cy="24" r="10" fill={tone.accent} />
      <path d="M14 52c3-12 12-16 18-16s15 4 18 16" fill={tone.accent} />
      {id === "jac" && <path d="M18 16h28l-4 8H22z" fill="#fdba74" />}
      {id === "concejo" && <rect x="22" y="12" width="20" height="6" rx="2" fill="#fde68a" />}
      {id === "policia" && <path d="M20 18h24v6H20z" fill="#bbf7d0" />}
      {id === "prensa" && <rect x="40" y="28" width="12" height="8" rx="2" fill="#e0f2fe" />}
      {id === "contratista" && <path d="M16 14h10v8H16zm22 0h10v8H38z" fill="#fde68a" />}
      {id === "gremio" && <circle cx="46" cy="18" r="5" fill="#f59e0b" />}
      {id === "ambiente" && <path d="M32 10c8 8 8 14 0 20-8-6-8-12 0-20z" fill="#6ee7b7" />}
      {id === "hacienda" && <rect x="24" y="12" width="16" height="10" rx="1" fill="#ddd6fe" />}
      {id === "enlace" && <path d="M18 18h28" stroke="#a5f3fc" strokeWidth="3" />}
      {id === "citante" && <path d="M20 14h24v7H20z" fill="#ddd6fe" />}
    </svg>
  );
}

export function moodOf(relation: number) {
  if (relation >= 62) return "Aliado";
  if (relation >= 42) return "Escéptico";
  return "Indignado";
}
