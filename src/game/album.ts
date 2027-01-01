import type { GameState, Territory } from "../types";
import { landmarkAlbumSprite } from "./cityLandmarks";
import { fiscalOver } from "./fiscal";
import { plazaFor } from "./plazas";
import { mandateScore } from "./score";

const KEY = "politika-album-v1";

export interface AlbumCard {
  id: string;
  name: string;
  departmentName: string;
  photo: string | null;
  fact: string;
  source: string;
  at: number;
}

export function readAlbum(): Record<string, AlbumCard> {
  try {
    return JSON.parse(localStorage.getItem(KEY) || "{}") as Record<string, AlbumCard>;
  } catch {
    return {};
  }
}

export function albumCount() {
  return Object.keys(readAlbum()).length;
}

export function governedWell(game: GameState) {
  const score = mandateScore(game).total;
  return game.phase === "fin" && score >= 500 && game.treasury >= 0 && !fiscalOver(game);
}

export function curiousFact(territory: Territory) {
  const pop = territory.facts.population;
  const mdm = territory.facts.mdm;
  const bits = [
    `${territory.name} queda en ${territory.departmentName}.`,
    pop.value != null ? `Población ${pop.year ?? ""}: ${pop.value.toLocaleString("es-CO")}.` : "La población oficial no está en la ficha.",
    mdm?.value != null ? `Desempeño municipal ${mdm.value}.` : "",
  ].filter(Boolean);
  return {
    fact: bits.join(" "),
    source: [pop.source, mdm?.source].filter(Boolean).join(" · "),
  };
}

export async function albumArt(territory: Territory) {
  const sprite = await landmarkAlbumSprite(territory.id);
  if (sprite) return sprite;
  return plazaFor(territory).src;
}

export function awardAlbum(territory: Territory, game: GameState) {
  if (territory.kind !== "municipio" || !governedWell(game)) return null;
  const album = readAlbum();
  if (album[territory.id]) {
    if (album[territory.id].photo) {
      album[territory.id] = { ...album[territory.id], photo: null };
      localStorage.setItem(KEY, JSON.stringify(album));
    }
    return album[territory.id];
  }
  const curious = curiousFact(territory);
  const card: AlbumCard = {
    id: territory.id,
    name: territory.name,
    departmentName: territory.departmentName,
    photo: null,
    fact: curious.fact,
    source: curious.source,
    at: Date.now(),
  };
  album[territory.id] = card;
  localStorage.setItem(KEY, JSON.stringify(album));
  return card;
}
