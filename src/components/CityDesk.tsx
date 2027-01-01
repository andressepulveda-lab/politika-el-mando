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
import { fundFor, fundLabel } from "../game/hacienda";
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
  onNight,
  onExit,
}: {
  territory: Territory;
  game: GameState;
  night: boolean;
  readOnly?: boolean;
  cofinanced?: boolean;
  onGame?: (game: GameState) => void;
  onNight?: (night: boolean) => void;
  onExit?: () => void;
}) {
  const [map, setMap] = useState<UrbanMap | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [layer, setLayer] = useState<CityLayer>("ciudad");
  const [sourceOpen, setSourceOpen] = useState(false);
  const [sectorId, setSectorId] = useState<string | null>(null);
  const [workKind, setWorkKind] = useState<CityWorkKind | null>(null);
  const [lot, setLot] = useState<{ lat: number; lng: number } | null>(null);
  const [panel, setPanel] = useState(false);
  const [trayOpen, setTrayOpen] = useState(false);
  const [ghost, setGhost] = useState<{ x: number; y: number } | null>(null);
  const [boardNight, setBoardNight] = useState(night);
  const [board, setBoard] = useState(false);
  const canvasRef = useRef<CityHandle | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const gameRef = useRef(game);
  const dragRef = useRef<{ kind: CityWorkKind; pointerId: number } | null>(null);
  const droppedRef = useRef(false);
  gameRef.current = game;

  useEffect(() => {
    let cancel = false;
    setMap(null);
    setError(null);
    loadMuniMaps(territory).then(async (maps) => {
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
    const move = (event: PointerEvent) => {
      if (!dragRef.current && !workKind) return;
      setGhost({ x: event.clientX, y: event.clientY });
    };
    const touchMove = (event: TouchEvent) => {
      const touch = event.touches[0];
      if (!touch || (!dragRef.current && !workKind)) return;
      setGhost({ x: touch.clientX, y: touch.clientY });
    };
    const finishAt = (clientX: number, clientY: number, pointerId?: number) => {
      const drag = dragRef.current;
      if (!drag) return;
      if (pointerId != null && drag.pointerId !== pointerId) return;
      dragRef.current = null;
      setGhost(null);
      const tray = document.querySelector<HTMLElement>("[data-testid='city-works']")?.getBoundingClientRect();
      if (tray && clientX >= tray.left && clientX <= tray.right && clientY >= tray.top && clientY <= tray.bottom) return;
      const stage = stageRef.current?.getBoundingClientRect();
      if (!stage) return;
      if (clientX < stage.left || clientX > stage.right || clientY < stage.top || clientY > stage.bottom) return;
      const point = canvasRef.current?.dropAt(clientX, clientY);
      if (!point) return;
      droppedRef.current = true;
      setWorkKind(drag.kind);
      setLot(point);
      setTrayOpen(true);
    };
    const finish = (event: PointerEvent) => finishAt(event.clientX, event.clientY, event.pointerId);
    const touchEnd = (event: TouchEvent) => {
      const touch = event.changedTouches[0];
      if (!touch) return;
      finishAt(touch.clientX, touch.clientY);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", finish);
    window.addEventListener("pointercancel", finish);
    window.addEventListener("touchmove", touchMove, { passive: true });
    window.addEventListener("touchend", touchEnd);
    window.addEventListener("touchcancel", touchEnd);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", finish);
      window.removeEventListener("pointercancel", finish);
      window.removeEventListener("touchmove", touchMove);
      window.removeEventListener("touchend", touchEnd);
      window.removeEventListener("touchcancel", touchEnd);
    };
  }, [workKind]);

  useEffect(() => {
    if (!map || !onGame || readOnly) return;
    if (game.city?.divipola === map.divipola && game.city.sectors.length > 0) return;
    onGame(ensureCity(game, map));
  }, [map, game, onGame, readOnly]);

  const city = game.city?.divipola === territory.id ? game.city : null;
  const sector = city?.sectors.find((item) => item.id === sectorId) ?? null;
  const preview = map && workKind && lot ? previewWork(game, map, workKind, lot.lat, lot.lng) : null;
  const rainy = game.climate === "nina" || game.mood === "tension";
  const nightOn = onNight ? night : boardNight;

  if (!board) {
    return <button type="button" className="primary" data-testid="city-reopen" onClick={() => setBoard(true)}>Abrir ciudad</button>;
  }

  return (
    <section className="city-desk city-board" data-testid="city-desk">
      <header className="city-board-bar">
        <strong>{territory.name}</strong>
        <button type="button" className={nightOn ? "chip" : "chip on"} onClick={() => { setBoardNight(false); onNight?.(false); }}>Día</button>
        <button type="button" className={nightOn ? "chip on" : "chip"} data-testid="city-night" onClick={() => { setBoardNight(true); onNight?.(true); }}>Noche</button>
        <button type="button" className="chip" data-testid="city-zoom-out" onClick={() => canvasRef.current?.zoomBy(-0.28)}>−</button>
        <button type="button" className="chip" data-testid="city-zoom-in" onClick={() => canvasRef.current?.zoomBy(0.28)}>+</button>
        <button type="button" className="chip" data-testid="city-panel-toggle" onClick={() => setPanel((value) => !value)}>{panel ? "Plegar" : "Capas"}</button>
        <button type="button" className="chip" data-testid="city-exit" onClick={() => { setBoard(false); onExit?.(); }}>Salir</button>
      </header>
      {panel && (
        <div className="city-toolbar city-float-tools">
          {LAYERS.map((item) => (
            <button key={item.id} type="button" className={layer === item.id ? "chip on" : "chip"} data-testid={`city-layer-${item.id}`} onClick={() => setLayer(item.id)}>
              {item.label}
            </button>
          ))}
          <button type="button" className="chip" data-testid="city-source" onClick={() => setSourceOpen((value) => !value)}>Qué es real</button>
          <p className="city-legend" data-testid="city-legend">
            <span><i style={{ background: "#38bdf8" }} />Agua</span>
            <span><i style={{ background: "#facc15" }} />Energía</span>
            <span><i style={{ background: "#f87171" }} />Salud</span>
            <span><i style={{ background: "#a78bfa" }} />Educación</span>
            <span><i style={{ background: "#fb923c" }} />Seguridad</span>
            <span><i style={{ background: "#94a3b8" }} />Tráfico</span>
            <span><i style={{ background: "#ef4444" }} />Riesgo</span>
            <span><i style={{ background: "#84cc16" }} />Suelo</span>
            <span><i style={{ background: "#22c55e" }} />Aprobación alta</span>
          </p>
          {sourceOpen && map && <p className="fine city-panel-note" data-testid="city-source-note">{layerNote(layer, map)}</p>}
          {map?.buildingsApprox && <p className="fine city-panel-note" data-testid="city-approx">Edificios y barrios aproximados: OSM trajo poca huella. La malla vial sí es la cargada.</p>}
        </div>
      )}
      {!panel && sourceOpen && map && <p className="fine city-float-note" data-testid="city-source-note">{layerNote(layer, map)}</p>}
      {!panel && map?.buildingsApprox && <p className="fine city-float-note" data-testid="city-approx">Edificios y barrios aproximados: OSM trajo poca huella. La malla vial sí es la cargada.</p>}
      <div
        className="city-stage"
        ref={stageRef}
        onPointerMove={(event) => {
          if (workKind) setGhost({ x: event.clientX, y: event.clientY });
        }}
      >
        {!map && !error && <div className="emergency-loading">Cargando la cabecera…</div>}
        {error && <div className="emergency-loading">{error}</div>}
        {map && (
          <CityCanvas
            ref={canvasRef}
            map={map}
            game={game}
            city={city}
            night={nightOn}
            rain={rainy}
            layer={layer}
            readOnly={readOnly}
            cofinanced={cofinanced}
            placing={Boolean(workKind) && !readOnly}
            ghost={ghost}
            ghostKind={workKind}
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
        <div className={`city-works city-tray ${trayOpen || workKind ? "open" : ""}`} data-testid="city-works">
          <p className="kicker">Obras del mapa · mismo sistema que SECOP</p>
          <div className="chip-row">
            {CITY_WORKS.map((item) => (
              <button
                key={item.kind}
                type="button"
                className={workKind === item.kind ? "chip on" : "chip"}
                data-testid={`city-work-${item.kind}`}
                onClick={() => {
                  if (droppedRef.current) {
                    droppedRef.current = false;
                    return;
                  }
                  setWorkKind(item.kind);
                  setLot(null);
                  setTrayOpen(true);
                }}
                onPointerDown={(event) => {
                  droppedRef.current = false;
                  dragRef.current = { kind: item.kind, pointerId: event.pointerId };
                  event.currentTarget.setPointerCapture(event.pointerId);
                  setWorkKind(item.kind);
                  setLot(null);
                  setTrayOpen(true);
                  setGhost({ x: event.clientX, y: event.clientY });
                }}
              >
                {item.label}
              </button>
            ))}
          </div>
          <p className="fine">Arrastre la obra hasta un lote marcado, o tóquela y luego toque el lote.</p>
          {preview && workKind && lot && map && (
            <article className="city-preview" data-testid="city-work-preview">
              <strong>Antes de aprobar</strong>
              <span>Cobertura estimada: {preview.coverage}% de la cabecera</span>
              <span>Costo: {cop(preview.cost)}</span>
              <span>Fuente: {fundLabel(fundFor(CITY_WORKS.find((item) => item.kind === workKind)?.project ?? "parque"))}</span>
              <span>Plazo: 4 trimestres · licitación pública</span>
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
      <div className="city-dock">
        <button type="button" onClick={() => { setBoard(false); onExit?.(); document.querySelectorAll<HTMLButtonElement>("[data-testid='thumb-nav'] button").forEach((button) => { if (button.textContent === "Gabinete") button.click(); }); }}>Gabinete</button>
        <button type="button" data-testid="city-dock-obras" onClick={() => setTrayOpen((value) => !value)}>Obras</button>
        <button type="button" onClick={() => { setBoard(false); onExit?.(); document.querySelectorAll<HTMLButtonElement>("[data-testid='thumb-nav'] button").forEach((button) => { if (button.textContent === "Política") button.click(); }); }}>Prensa</button>
      </div>
      {sector && city && !trayOpen && !panel && (
        <article className="city-sector city-float-sector" data-testid="city-sector">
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
