export interface MayorLook {
  face: "redonda" | "alargada";
  skin: string;
  cloth: string;
  hat: "ninguno" | "vueltiao" | "aguadeno";
}

const KEY = "politika-mayor-v1";

export const SKINS = ["#f6d7b0", "#e0ac69", "#c68642", "#8d5524", "#5c3317"];
export const CLOTHES = ["#1d4ed8", "#b45309", "#047857", "#7f1d1d", "#334155"];

export function readMayor(): MayorLook {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw) as MayorLook;
  } catch {
    /* el aspecto se queda en este navegador */
  }
  return { face: "redonda", skin: SKINS[1], cloth: CLOTHES[0], hat: "vueltiao" };
}

export function saveMayor(look: MayorLook) {
  localStorage.setItem(KEY, JSON.stringify(look));
}
