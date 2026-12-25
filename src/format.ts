export function cop(value: number | null | undefined): string {
  if (value == null || Number.isNaN(value)) return "Sin dato";
  const abs = Math.abs(value);
  const sign = value < 0 ? "-" : "";
  if (abs >= 1_000_000_000_000) return `${sign}$${(abs / 1_000_000_000_000).toFixed(2)} billones`;
  if (abs >= 1_000_000_000) return `${sign}$${(abs / 1_000_000_000).toFixed(1)} mil millones`;
  if (abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(0)} millones`;
  return `${sign}$${Math.round(abs).toLocaleString("es-CO")}`;
}

export function num(value: number | null | undefined, digits = 0): string {
  if (value == null || Number.isNaN(value)) return "Sin dato";
  return value.toLocaleString("es-CO", { maximumFractionDigits: digits, minimumFractionDigits: digits });
}

export function journalLine(text: string) {
  return text.replace(/\b\d{1,3}(?:\.\d{3}){2,}\b(?:\s*pesos)?/gi, (match) => {
    const value = Number(match.replace(/[^\d]/g, ""));
    if (!Number.isFinite(value)) return match;
    return cop(value);
  });
}

export function pct(value: number | null | undefined): string {
  if (value == null || Number.isNaN(value)) return "Sin dato";
  return `${value.toLocaleString("es-CO", { maximumFractionDigits: 1 })}%`;
}

export function clamp(value: number, min = 0, max = 100): number {
  return Math.max(min, Math.min(max, value));
}
