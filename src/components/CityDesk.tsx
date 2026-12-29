import { useEffect, useRef, useState } from "react";
import { cop } from "../format";
import {
  CITY_WORKS,
  STAGE_LABEL,
  compareNeighborhood,
  ensureCity,
  layerNote,
  nearestSector,
  neighborVoice,
  placeCityWork,
  previewWork,
  sectorNeed,
  type CityLayer,
  type CityWorkKind,
} from "../game/citySim";
import { loadUrbanMap, type UrbanMap } from "../game/osmUrban";
import { loadMuniMaps } from "../game/territorio";
import type { GameState, Territory } from "../types";
import { CityCanvas, type CityHandle } from "./CityCanvas";

const LAYERS: { id: CityLayer; label: string }[] = [
  { id: "ciudad", label: "Ciudad" },
  { id: "agua", label: "Agua" },
  { id: "energia", label: "Energía" },
  { id: "salud", label: "Salud" },
  { id: "educacion", label: "Educación" },
  { id: "seguridad", label: "Seguridad" },
  { id: "trafico", label: "Tráfico" },
  { id: "riesgo", label: "Riesgo" },
  { id: "suelo", label: "Suelo y predial" },
  { id: "aprobacion", label: "Aprobación" },
];

export function CityDesk({
  territory,
  game,
  night,
  readOnly = false,
  cofinanced = false,
  onGame,
}: {
  territory: Territory;
  game: GameState;
  night: boolean;
  readOnly?: boolean;
  cofinanced?: boolean;
  onGame?: (game: GameState) => void;
}) {
  const [map, setMap] = useState<UrbanMap | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [layer, setLayer] = useState<CityLayer>("ciudad");
  const [sourceOpen, setSourceOpen] = useState(false);
  const [sectorId, setSectorId] = useState<string | null>(null);
  const [workKind, setWorkKind] = useState<CityWorkKind | null>(null);
  const [lot, setLot] = useState<{ lat: number; lng: number } | null>(null);
  const canvasRef = useRef<CityHandle | null>(null);
  const gameRef = useRef(game);
  gameRef.current = game;

  useEffect(() => {
    let cancel = false;
    setMap(null);
    setError(null);
    loadMuniMaps().then(async (maps) => {
      try {
        const urban = await loadUrbanMap(territory, maps[territory.id], gameRef.current.seed);
        if (!cancel) setMap(urban);
      } catch (err) {
        if (!cancel) setError(err instanceof Error ? err.message : "No cargó la ciudad");
      }
    });
    return () => {
      cancel = true;
    };
  }, [territory]);

  useEffect(() => {
    if (!map || !onGame || readOnly) return;
    if (game.city?.divipola === map.divipola && game.city.sectors.length > 0) return;
    onGame(ensureCity(game, map));
  }, [map, game, onGame, readOnly]);

  const city = game.city?.divipola === territory.id ? game.city : null;
  const sector = city?.sectors.find((item) => item.id === sectorId) ?? null;
  const preview = map && workKind && lot ? previewWork(game, map, workKind, lot.lat, lot.lng) : null;
  const rainy = game.climate === "nina" || game.mood === "tension";

  return (
    <section className="city-desk" data-testid="city-desk">
      <div className="city-toolbar">
        {LAYERS.map((item) => (
          <button key={item.id} type="button" className={layer === item.id ? "chip on" : "chip"} data-testid={`city-layer-${item.id}`} onClick={() => setLayer(item.id)}>
            {item.label}
          </button>
        ))}
        <button type="button" className="chip" data-testid="city-source" onClick={() => setSourceOpen((value) => !value)}>Qué es real</button>
      </div>
      {sourceOpen && map && <p className="fine" data-testid="city-source-note">{layerNote(layer, map)}</p>}
      {map?.buildingsApprox && <p className="fine" data-testid="city-approx">Edificios y barrios aproximados: OSM trajo poca huella. La malla vial sí es la cargada.</p>}
      <div className="city-stage">
        {!map && !error && <div className="emergency-loading">Cargando la cabecera…</div>}
        {error && <div className="emergency-loading">{error}</div>}
        {map && (
          <CityCanvas
            ref={canvasRef}
            map={map}
            game={game}
            city={city}
            night={night}
            rain={rainy}
            layer={layer}
            readOnly={readOnly}
            cofinanced={cofinanced}
            onTap={(point) => {
              if (!city) return;
              if (workKind && !readOnly) {
                setLot(point);
                return;
              }
              const hit = nearestSector(city, point.lat, point.lng);
              setSectorId(hit.id);
            }}
          />
        )}
      </div>
      {!readOnly && (
        <div className="city-works" data-testid="city-works">
          <p className="kicker">Obras del mapa · mismo sistema que SECOP</p>
          <div className="chip-row">
            {CITY_WORKS.map((item) => (
              <button
                key={item.kind}
                type="button"
                draggable
                className={workKind === item.kind ? "chip on" : "chip"}
                data-testid={`city-work-${item.kind}`}
                onClick={() => { setWorkKind(item.kind); setLot(null); }}
                onDragStart={() => setWorkKind(item.kind)}
              >
                {item.label}
              </button>
            ))}
          </div>
          <p className="fine">Elija una obra y toque un lote. Arrastrar también sirve en escritorio.</p>
          {preview && workKind && lot && map && (
            <article className="city-preview" data-testid="city-work-preview">
              <strong>Antes de aprobar</strong>
              <span>Cobertura estimada: {preview.coverage}</span>
              <span>Costo: {cop(preview.cost)}</span>
              <span>Acceso vial: {preview.road ? "hay vía cerca" : "lejos de una vía"}</span>
              <span>Suelo: {preview.soil}{preview.risk ? " · riesgo en protección" : ""}</span>
              <button
                type="button"
                className="primary"
                data-testid="city-approve-work"
                onClick={() => {
                  if (!onGame || !map) return;
                  onGame(placeCityWork(game, territory, map, workKind, lot.lat, lot.lng));
                  setLot(null);
                  setWorkKind(null);
                }}
              >
                Aprobar obra
              </button>
            </article>
          )}
          {city?.works.map((work) => (
            <p key={work.id} className="fine" data-testid={`city-stage-${work.stage}`}>{work.name}: {STAGE_LABEL[work.stage]}</p>
          ))}
        </div>
      )}
      {readOnly && cofinanced && <p className="pot-ok" data-testid="city-cofinanced">Esta ciudad muestra la obra cofinanciada. Vista de solo lectura.</p>}
      {sector && city && (
        <article className="city-sector" data-testid="city-sector">
          <strong>{sector.name}{sector.approx ? " · sector aproximado" : ""}</strong>
          <span>Necesidad: {sectorNeed(game, sector)}</span>
          <span>Nivel {sector.level} · casas {sector.houses} · negocios {sector.shops} · cerrados {sector.closed}</span>
          <span>Huecos {sector.potholes} · basuras {sector.trash} · informales {sector.informal} · aprobación {sector.approval}</span>
          <span>Promesas pendientes: {(game.promises ?? []).filter((item) => !item.kept && !item.broken).map((item) => item.text).join(" · ") || "ninguna"}</span>
          <span>{neighborVoice(game, sector)}</span>
          {!readOnly && onGame && (
            <button type="button" data-testid="city-compare" onClick={() => onGame(compareNeighborhood(game, sector.id))}>Comparar antes y después</button>
          )}
          {city.compare?.sectorId === sector.id && (
            <p data-testid="city-compare-note">{city.compare.before} {city.compare.after}</p>
          )}
        </article>
      )}
    </section>
  );
}

export function cityTerritory(base: Territory, id: string, name: string, lat: number, lng: number): Territory {
  return { ...base, id, name, lat, lon: lng, kind: "municipio" };
}
