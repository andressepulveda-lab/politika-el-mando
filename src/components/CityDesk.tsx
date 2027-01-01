import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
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
  type TraceKind,
} from "../game/citySim";
import type { SpriteKind } from "../game/citySprites";
import { fundFor, fundLabel } from "../game/hacienda";
import { LANDMARKS, landmarkCredits } from "../game/cityLandmarks";
import { civicFocus, fabricPoint, footprintsNear } from "../game/cityScene";
import { loadUrbanMap, metersBetween, type UrbanMap } from "../game/osmUrban";
import { loadMuniMaps } from "../game/territorio";
import { loadIdentidad, type Identidad } from "../game/identidad";
import { armAlert, chooseFestival, chooseHarvest, ensurePueblo, evacuateSector, tickAlert } from "../game/pueblo";
import { climateFor, setBoardClimate, type Climate } from "../game/cityPaint";
import { playSound } from "../audio";
import { facturaMandato } from "../game/factura";
import { misionLocal } from "../game/mision";
import type { GameState, Territory } from "../types";
import { CityCanvas, type CityHandle } from "./CityCanvas";
import { DialogoLocal } from "./DialogoLocal";
import { buscarBarrio, type BarrioHit } from "../game/barrio";
import { loadVeredas, type VeredaSitio } from "../game/veredas";

const DroneFlight = lazy(() => import("./DroneFlight").then((mod) => ({ default: mod.DroneFlight })));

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
  { id: "pot", label: "POT" },
  { id: "aprobacion", label: "Aprobación" },
];

const TRACE_TOOLS: { id: TraceKind; label: string }[] = [
  { id: "via", label: "Trazar vía" },
  { id: "anden", label: "Andén" },
  { id: "ciclo", label: "Ciclorruta" },
];

const KIND_LABEL: Partial<Record<SpriteKind, string>> = {
  house: "Casa",
  shop: "Local",
  tower: "Edificio",
  church: "Iglesia",
  school: "Colegio",
  hospital: "Hospital",
  alcaldia: "Alcaldía",
  mercado: "Plaza de mercado",
  coliseo: "Coliseo",
  parque: "Parque",
  boat: "Lancha",
  block: "Manzana",
  tree: "Árbol",
};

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
  const [board, setBoard] = useState(true);
  const [paused, setPaused] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [drawTool, setDrawTool] = useState<TraceKind | null>(null);
  const [inspect, setInspect] = useState<{ lat: number; lng: number; kind: SpriteKind; id: string; name?: string | null; levels?: number; approx?: boolean; source?: "osm" | "google" | "microsoft"; heightEstimated?: boolean } | null>(null);
  const [identity, setIdentity] = useState<Identidad | null>(null);
  const [party, setParty] = useState<string | null>(null);
  const [drone, setDrone] = useState(false);
  const [talk, setTalk] = useState(false);
  const [cine, setCine] = useState(false);
  const [veredas, setVeredas] = useState<VeredaSitio[] | null>(null);
  const [veredaOpen, setVeredaOpen] = useState(false);
  const [barrioOpen, setBarrioOpen] = useState(false);
  const [barrioQ, setBarrioQ] = useState("");
  const [barrioHits, setBarrioHits] = useState<BarrioHit[]>([]);
  const [barrioNote, setBarrioNote] = useState("");
  const seenWork = useRef<string>("");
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
        const local = await loadIdentidad(territory.id);
        if (!cancel) {
          setMap(urban);
          setIdentity(local);
        }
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

  const city = game.city?.divipola === territory.id
    ? game.city
    : map
      ? ensureCity({ ...game, city: null }, map).city
      : null;

  useEffect(() => {
    if (!map || !onGame || readOnly) return;
    if (game.pueblo?.divipola === territory.id && game.pueblo.quarter === game.quarter) return;
    onGame(ensurePueblo(game, territory, identity, map));
  }, [map, identity, game, onGame, readOnly, territory]);

  useEffect(() => {
    if (!identity) {
      setBoardClimate(null);
      return;
    }
    const piso = identity.piso;
    setBoardClimate(null);
    const base = climateFor(territory.id);
    const next: Climate = piso === "páramo" || piso === "frío" ? "montana" : piso === "cálido" && base === "montana" ? "caliente" : base;
    setBoardClimate(next);
    return () => setBoardClimate(null);
  }, [identity, territory.id]);

  useEffect(() => {
    const alert = game.pueblo?.alert;
    if (!alert?.open || game.pueblo?.festival?.open || !map || !onGame || readOnly || paused) return;
    if (!alert.endsAt) {
      onGame(armAlert(gameRef.current));
      return;
    }
    const timer = window.setInterval(() => {
      const current = gameRef.current;
      const live = current.pueblo?.alert;
      if (!live?.endsAt) return;
      const left = Math.max(0, Math.ceil((live.endsAt - Date.now()) / 1000));
      if (left === live.left && left > 0) return;
      const sectors = current.city?.sectors.map((sector) => sector.id) ?? [];
      onGame(tickAlert(current, territory, sectors));
    }, 250);
    return () => window.clearInterval(timer);
  }, [game.pueblo?.alert?.open, game.pueblo?.alert?.endsAt, game.pueblo?.festival?.open, map, onGame, readOnly, paused, territory]);

  useEffect(() => {
    const pueblo = game.pueblo;
    if (!pueblo || pueblo.divipola !== territory.id) return;
    if (pueblo.festival?.open) {
      playSound("fiesta");
      const plaza = map?.pois.find((poi) => poi.kind === "square") ?? map?.center;
      if (plaza) canvasRef.current?.lookAt(plaza.lat, plaza.lng);
    } else if (pueblo.alert?.open) {
      playSound("crisis");
      playSound("sirena");
      setCine(true);
      window.setTimeout(() => setCine(false), 2400);
      if (map) {
        let best = map.center;
        let bestD = Infinity;
        for (const water of map.waters) {
          for (const coord of water.coords) {
            const d = metersBetween({ lat: coord[1], lng: coord[0] }, map.center);
            if (d < bestD) {
              bestD = d;
              best = { lat: coord[1], lng: coord[0] };
            }
          }
        }
        canvasRef.current?.lookAt(best.lat, best.lng, 1.35);
      }
    }
  }, [game.pueblo?.festival?.open, game.pueblo?.alert?.open, territory.id, map]);

  useEffect(() => {
    if (!game.pueblo?.jump) return;
    playSound("salto");
    const timer = window.setTimeout(() => {
      const current = gameRef.current;
      if (!current.pueblo?.jump || !onGame) return;
      const next = structuredClone(current);
      next.city = current.city;
      if (next.pueblo) next.pueblo.jump = null;
      onGame(next);
    }, 1600);
    return () => window.clearTimeout(timer);
  }, [game.pueblo?.jump?.text, onGame]);

  useEffect(() => {
    const open = city?.works.find((work) => work.stage === "apertura" && work.openedQuarter && !work.celebrated);
    if (!open || seenWork.current === open.id) return;
    seenWork.current = open.id;
    playSound("obra");
    canvasRef.current?.lookAt(open.lat, open.lng);
    setParty(open.name);
    window.setTimeout(() => setParty(null), 2800);
    if (onGame && !readOnly) {
      const next = structuredClone(gameRef.current);
      const work = next.city?.works.find((item) => item.id === open.id);
      if (work) work.celebrated = true;
      onGame(next);
    }
  }, [city, onGame, readOnly]);
  const sector = city?.sectors.find((item) => item.id === sectorId) ?? null;
  const preview = map && workKind && lot ? previewWork(game, map, workKind, lot.lat, lot.lng) : null;
  const fabricHint = useMemo(() => {
    if (!map || map.buildingsApprox) return null;
    const focus = civicFocus(map).focus;
    const fabric = fabricPoint(map);
    return {
      focus,
      fabric,
      near: footprintsNear(map, focus, 280),
      fabricNear: footprintsNear(map, fabric, 280),
      apart: metersBetween(fabric, focus),
    };
  }, [map]);
  const rainy = game.climate === "nina" || game.mood === "tension" || Boolean(game.pueblo?.alert?.open);
  const nightOn = onNight ? night : boardNight;
  const adult = game.mode !== "explorador";
  const factura = adult ? facturaMandato(game) : null;
  const mision = adult ? misionLocal(territory, identity, game.pueblo ?? null) : null;

  useEffect(() => {
    if (!map || !adult || readOnly) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) return;
    setDrone(true);
  }, [map, adult, readOnly, territory.id]);

  if (!board) {
    return <button type="button" className="primary" data-testid="city-reopen" onClick={() => setBoard(true)}>Abrir ciudad</button>;
  }

  return (
    <section className={`city-desk city-board ${cine ? "cine-crisis" : ""}`} data-testid="city-desk">
      {drone && map && (
        <Suspense fallback={null}>
          <DroneFlight map={map} name={territory.name} onDone={() => setDrone(false)} />
        </Suspense>
      )}
      {(cine || game.pueblo?.alert?.open) && <div className="cine-lluvia" data-testid="cine-lluvia" aria-hidden="true" />}
      <header className="city-board-bar">
        <strong>{territory.name}</strong>
        <button type="button" className={nightOn ? "chip" : "chip on"} onClick={() => { setBoardNight(false); onNight?.(false); }}>Día</button>
        <button type="button" className={nightOn ? "chip on" : "chip"} data-testid="city-night" onClick={() => { setBoardNight(true); onNight?.(true); }}>Noche</button>
        <button type="button" className={paused ? "chip on" : "chip"} data-testid="city-pause" onClick={() => setPaused((value) => !value)}>{paused ? "Seguir" : "Pausa"}</button>
        {[1, 2, 3].map((value) => (
          <button key={value} type="button" className={speed === value && !paused ? "chip on" : "chip"} data-testid={`city-speed-${value}`} onClick={() => { setSpeed(value); setPaused(false); }}>x{value}</button>
        ))}
        <button type="button" className="chip" data-testid="city-zoom-out" onClick={() => canvasRef.current?.zoomBy(-0.28)}>−</button>
        <button type="button" className="chip" data-testid="city-zoom-in" onClick={() => canvasRef.current?.zoomBy(0.28)}>+</button>
        <button type="button" className="chip" data-testid="city-center" onClick={() => map && canvasRef.current?.lookAt(map.center.lat, map.center.lng, 1)}>Centro</button>
        <button type="button" className="chip" data-testid="city-panel-toggle" onClick={() => setPanel((value) => !value)}>{panel ? "Plegar" : "Capas"}</button>
        <button type="button" className="chip" data-testid="city-source" onClick={() => setSourceOpen((value) => !value)}>Qué es real</button>
        {fabricHint && fabricHint.near < 18 && fabricHint.fabricNear >= 18 && fabricHint.apart >= 140 && (
          <button type="button" className="chip" data-testid="city-fabric" onClick={() => canvasRef.current?.lookAt(fabricHint.fabric.lat, fabricHint.fabric.lng)}>Huellas mapeadas</button>
        )}
        {adult && !readOnly && <button type="button" className="chip" data-testid="hablar-pueblo" onClick={() => setTalk(true)}>Hablar</button>}
        {adult && <button type="button" className="chip" data-testid="abrir-veredas" onClick={() => {
          setVeredaOpen((value) => !value);
          if (!map || veredas) return;
          void loadVeredas(map, identity).then(setVeredas).catch(() => setVeredas([]));
        }}>Veredas</button>}
        {adult && <button type="button" className="chip" data-testid="abrir-barrio" onClick={() => setBarrioOpen((value) => !value)}>Mi barrio</button>}
        <button type="button" className="chip" data-testid="city-exit" onClick={() => { setBoard(false); onExit?.(); }}>Salir</button>
      </header>
      {panel && (
        <div className="city-toolbar city-float-tools">
          {LAYERS.map((item) => (
            <button key={item.id} type="button" className={layer === item.id ? "chip on" : "chip"} data-testid={`city-layer-${item.id}`} onClick={() => setLayer(item.id)}>
              {item.label}
            </button>
          ))}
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
          {sourceOpen && map && <p className="fine city-panel-note" data-testid="city-source-note">{layerNote(layer, map)} {landmarkCredits(territory.id).join(" ")}</p>}
          {map?.buildingsApprox && <p className="fine city-panel-note" data-testid="city-approx">OSM trajo pocas huellas. Se dibujan las que sí llegaron y solo se rellenan con casas aproximadas los lotes sin huella. La malla vial sí es la cargada.</p>}
        </div>
      )}
      {!panel && sourceOpen && map && <p className="fine city-float-note" data-testid="city-source-note">{layerNote(layer, map)} {landmarkCredits(territory.id).join(" ")}</p>}
      {!panel && map?.buildingsApprox && <p className="fine city-float-note" data-testid="city-approx">OSM trajo pocas huellas. Se dibujan las que sí llegaron y solo se rellenan con casas aproximadas los lotes sin huella. La malla vial sí es la cargada.</p>}
      {!panel && fabricHint && fabricHint.near < 18 && <p className="fine city-float-note" data-testid="city-partial">En este centro OSM tiene pocas huellas. Las calles y los hitos sí están en su sitio; no se rellenó con casas inventadas. El botón Huellas mapeadas lleva a donde OSM sí dibujó edificios.</p>}
      {!panel && map?.centerSource === "osm" && <p className="fine city-float-note" data-testid="city-center-note">Centro urbano OSM. La cabecera DANE queda a {Math.round(Math.hypot((map.center.lat - map.dane.lat) * 110540, (map.center.lng - map.dane.lng) * 111320 * Math.cos(map.center.lat * Math.PI / 180)))} m.</p>}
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
            paused={paused}
            speed={cine ? 0.35 : speed}
            drawTool={readOnly ? null : drawTool}
            kid={game.mode === "explorador"}
            population={territory.facts.population.cabecera ?? territory.facts.population.value ?? 0}
            live={{
              festival: game.pueblo?.festival ? {
                lat: (map.pois.find((poi) => poi.kind === "square") ?? map.center).lat,
                lng: (map.pois.find((poi) => poi.kind === "square") ?? map.center).lng,
                choice: game.pueblo.festival.choice,
              } : null,
              crop: game.pueblo?.harvest?.tipo ?? identity?.producto?.tipo ?? null,
              alert: game.pueblo?.alert?.open && !game.pueblo.festival?.open ? { tipo: game.pueblo.alert.tipo, left: game.pueblo.alert.left, evacuated: game.pueblo.alert.evacuated } : null,
              paramo: identity?.piso === "páramo",
              celebrate: Boolean(party),
              sectors: city?.sectors.map((sector) => ({ id: sector.id, lat: sector.lat, lng: sector.lng, name: sector.name })) ?? [],
            }}
            layer={layer}
            readOnly={readOnly}
            cofinanced={cofinanced}
            placing={Boolean(workKind) && !readOnly}
            ghost={ghost}
            ghostKind={workKind}
            onInspect={(hit) => {
              setInspect(hit);
              if (!city) return;
              setSectorId(nearestSector(city, hit.lat, hit.lng).id);
            }}
            onTrace={(points) => {
              if (!onGame || !map || !drawTool || readOnly) return;
              onGame(addTrace(game, map, drawTool, points));
            }}
            onTap={(point) => {
              if (!city) return;
              if (workKind && !readOnly) {
                setLot(point);
                return;
              }
              const hit = nearestSector(city, point.lat, point.lng);
              setSectorId(hit.id);
              if (game.pueblo?.alert?.open && onGame && !readOnly) onGame(evacuateSector(game, territory, hit.id, hit.name));
            }}
          />
        )}
      </div>
      {!readOnly && (
        <div className={`city-works city-tray ${trayOpen || workKind ? "open" : ""}`} data-testid="city-works">
          <p className="kicker">Obras del mapa · mismo sistema que SECOP</p>
          <div className="chip-row">
            {TRACE_TOOLS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={drawTool === item.id ? "chip on" : "chip"}
                data-testid={`city-trace-${item.id}`}
                onClick={() => {
                  setDrawTool((current) => current === item.id ? null : item.id);
                  setWorkKind(null);
                  setLot(null);
                }}
              >
                {item.label}
              </button>
            ))}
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
                  setDrawTool(null);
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
          <p className="fine">Arrastre para trazar vía, andén o ciclorruta. La obra se ubica con un fantasma verde si el lote sirve, o rojo si cae en protección.</p>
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
      {party && <p className="obra-fiesta" data-testid="obra-fiesta">¡Obra abierta! {party}</p>}
      {game.pueblo?.alert?.open && !game.pueblo.festival?.open && (
        <div className="pueblo-alerta-fija" data-testid="pueblo-alerta">
          <strong>{game.pueblo.alert.label} · {game.pueblo.alert.left} s</strong>
          <span>Toque los barrios marcados para evacuar. Van {game.pueblo.alert.evacuated.length}.</span>
        </div>
      )}
      {factura && (
        <p className="factura-viva" data-testid="factura-viva">
          Factura · invertido {cop(factura.invertido)} · perdido en obras paradas {cop(factura.perdidoParadas)} · crisis {cop(factura.costoCrisis)}
          <span> Cifras de obra parada y de crisis: estimación del juego.</span>
        </p>
      )}
      {mision && !game.pueblo?.festival?.open && (
        <aside className="mision-local" data-testid="mision-local">
          <strong>{mision.hecha ? "Misión cumplida" : "Misión"} · {mision.titulo}</strong>
          <span>{mision.historia}</span>
        </aside>
      )}
      {talk && <DialogoLocal pueblo={territory.name} onClose={() => setTalk(false)} />}
      {veredaOpen && (
        <aside className="rural-panel" data-testid="panel-veredas">
          <strong>Veredas y corregimientos</strong>
          {!veredas && <span>Buscando lugares con nombre en OpenStreetMap…</span>}
          {veredas && veredas.length === 0 && <span>OSM no publicó una vereda o un corregimiento con nombre cerca de esta cabecera. No se inventó ninguno.</span>}
          {veredas?.map((sitio) => (
            <article key={sitio.id} className="rural-card">
              <button type="button" onClick={() => canvasRef.current?.lookAt(sitio.lat, sitio.lng, 1.2)}>{sitio.name}</button>
              <span>Escuela: {sitio.escuela ?? "sin escuela nombrada cerca en OSM"}</span>
              <span>Vía: {sitio.via ?? "sin vía destapada mapeada cerca"}</span>
              <span>Cultivo: {sitio.cultivo ?? "sin dato de cultivo publicado"}</span>
              <span className="fine">{sitio.fuente}</span>
              {!readOnly && onGame && (
                <div className="choice-row wrap">
                  <button type="button" disabled={!sitio.escuela} onClick={() => {
                    const next = structuredClone(game);
                    next.indicators.educacion = Math.min(100, next.indicators.educacion + 2);
                    next.log.unshift(`Visita a la escuela de ${sitio.name}. El efecto es del juego.`);
                    onGame(next);
                  }}>Ir a la escuela</button>
                  <button type="button" disabled={!sitio.via} onClick={() => {
                    const next = structuredClone(game);
                    next.indicators.vias = Math.min(100, next.indicators.vias + 2);
                    next.log.unshift(`Recorrido de la vía de ${sitio.name}. El efecto es del juego.`);
                    onGame(next);
                  }}>Recorrer la vía</button>
                  <button type="button" disabled={!sitio.cultivo} onClick={() => {
                    const next = structuredClone(game);
                    next.indicators.empleo = Math.min(100, next.indicators.empleo + 1);
                    next.log.unshift(`Visita a los cultivos de ${sitio.name}. El efecto es del juego.`);
                    onGame(next);
                  }}>Ver cultivos</button>
                </div>
              )}
            </article>
          ))}
        </aside>
      )}
      {barrioOpen && (
        <aside className="rural-panel" data-testid="panel-barrio">
          <strong>Mi barrio</strong>
          <span>Busca un barrio, una cuadra o una dirección. El punto sale de OpenStreetMap.</span>
          <input data-testid="barrio-q" value={barrioQ} onChange={(event) => setBarrioQ(event.target.value)} placeholder="Barrio o dirección" />
          <button type="button" data-testid="barrio-buscar" onClick={() => {
            const local = [
              ...(map?.places ?? []).map((place) => ({ name: place.name, lat: place.lat, lng: place.lng, fuente: "Lugar OSM ya cargado" })),
              ...(map?.pois ?? []).map((poi) => ({ name: poi.name, lat: poi.lat, lng: poi.lng, fuente: "Punto OSM ya cargado" })),
              ...(city?.sectors ?? []).filter((sector) => !sector.approx).map((sector) => ({ name: sector.name, lat: sector.lat, lng: sector.lng, fuente: "Sector del mapa" })),
            ].filter((item) => item.name.toLowerCase().includes(barrioQ.trim().toLowerCase()));
            setBarrioHits(local.slice(0, 5));
            setBarrioNote(local.length ? "" : "Buscando la dirección…");
            void buscarBarrio(barrioQ, territory.name).then((hits) => {
              if (hits.length) {
                setBarrioHits(hits);
                setBarrioNote("");
              } else if (!local.length) setBarrioNote("No apareció ese barrio ni esa dirección. No se inventó un punto.");
            }).catch(() => {
              if (!local.length) setBarrioNote("No se pudo consultar la dirección. Prueba con un barrio que ya esté en el mapa.");
            });
          }}>Buscar</button>
          {barrioNote && <span className="fine">{barrioNote}</span>}
          {barrioHits.map((hit) => (
            <button key={`${hit.lat}-${hit.lng}-${hit.name}`} type="button" onClick={() => canvasRef.current?.lookAt(hit.lat, hit.lng, 1.45)}>{hit.name} · {hit.fuente}</button>
          ))}
        </aside>
      )}
      {game.pueblo?.divipola === territory.id && (
        <aside className="pueblo-live" data-testid="pueblo-live">
          {identity && !game.pueblo.festival?.open && !game.pueblo.alert?.open && (
            <p className="fine" data-testid="pueblo-ficha">
              {identity.altitudM != null ? `${Math.round(identity.altitudM)} m` : "altitud sin dato"} · piso {identity.piso ?? "sin dato"}{identity.pisoEstimado ? " estimado" : ""}
              {identity.temperaturaC != null ? ` · ${identity.temperaturaC} °C` : ""}
              {identity.producto ? ` · ${identity.producto.nombre}` : ""}
              {identity.rios.length ? ` · ${identity.rios.join(", ")}` : ""}
            </p>
          )}
          {identity?.plaza.foto && identity.plaza.tipo === "plaza_o_parque_principal" && !game.pueblo.festival?.open && !game.pueblo.alert?.open && (
            <img className="pueblo-plaza" src={identity.plaza.foto} alt={`Plaza de ${territory.name}`} />
          )}
          {game.pueblo.voice && <p className="pueblo-voice" data-testid="pueblo-voice"><strong>{game.pueblo.voice.who}.</strong> {game.pueblo.voice.text}</p>}
          {game.pueblo.jump && <p className={`pueblo-jump ${game.pueblo.jump.tone}`} data-testid="pueblo-jump">{game.pueblo.jump.text}</p>}
          {game.pueblo.festival?.open && !readOnly && (
            <div className="pueblo-event" data-testid="pueblo-fiesta">
              <strong>{game.pueblo.festival.nombre} en la plaza</strong>
              <span>{game.pueblo.festival.mesEstimado ? "El mes no está en la fuente; la fiesta entra este trimestre del juego." : game.pueblo.festival.fuente}</span>
              <div className="choice-row">
                <button type="button" onClick={() => onGame && onGame(chooseFestival(game, territory, "banos"))}>Poner baños</button>
                <button type="button" onClick={() => onGame && onGame(chooseFestival(game, territory, "seguridad"))}>Reforzar seguridad</button>
                <button type="button" onClick={() => onGame && onGame(chooseFestival(game, territory, "pasar"))}>Dejarlo pasar</button>
              </div>
            </div>
          )}
          {game.pueblo.festival?.result && !game.pueblo.festival.open && <p className="fine">{game.pueblo.festival.result}</p>}
          {game.pueblo.harvest && !game.pueblo.harvest.choice && !readOnly && !game.pueblo.festival?.open && !game.pueblo.alert?.open && (
            <div className="pueblo-event" data-testid="pueblo-cosecha">
              <strong>Cosecha de {game.pueblo.harvest.producto}</strong>
              <span>Precio del juego {game.pueblo.harvest.price}, antes {game.pueblo.harvest.prev}. {game.pueblo.harvest.price > game.pueblo.harvest.prev ? "Subió." : game.pueblo.harvest.price < game.pueblo.harvest.prev ? "Bajó." : "Quedó igual."} Producto: {game.pueblo.harvest.fuente}.</span>
              <div className="choice-row">
                <button type="button" onClick={() => onGame && onGame(chooseHarvest(game, territory, "vender"))}>Vender ahora</button>
                <button type="button" onClick={() => onGame && onGame(chooseHarvest(game, territory, "guardar"))}>Guardar</button>
                <button type="button" onClick={() => onGame && onGame(chooseHarvest(game, territory, "fiar"))}>Apoyar productores</button>
              </div>
            </div>
          )}
          {game.pueblo.alert?.result && <p className="fine">{game.pueblo.alert.result}</p>}
        </aside>
      )}
      <div className="city-dock">
        <button type="button" onClick={() => { setBoard(false); onExit?.(); document.querySelectorAll<HTMLButtonElement>("[data-testid='thumb-nav'] button").forEach((button) => { if (button.textContent === "Gabinete") button.click(); }); }}>Gabinete</button>
        <button type="button" data-testid="city-dock-obras" onClick={() => setTrayOpen((value) => !value)}>Obras</button>
        <button type="button" onClick={() => { setBoard(false); onExit?.(); document.querySelectorAll<HTMLButtonElement>("[data-testid='thumb-nav'] button").forEach((button) => { if (button.textContent === "Política") button.click(); }); }}>Prensa</button>
      </div>
      {sector && city && !trayOpen && !panel && !game.pueblo?.alert?.open && !game.pueblo?.festival?.open && (
        <article className="city-sector city-float-sector" data-testid="city-sector">
          <strong>{inspect?.name ? `${inspect.name} · ` : inspect ? `${KIND_LABEL[inspect.kind] ?? "Lugar"} · ` : ""}{sector.name}{sector.approx ? " · sector aproximado" : ""}</strong>
          {inspect && <span>{inspect.approx ? "Casa aproximada: aquí no hubo huella OSM ni satelital." : inspect.id === "cartago-peada" || inspect.id === "cartago-peada-masa" || inspect.name?.startsWith("Edificio Peada") ? `Edificio Peada · ${inspect.levels ?? 9} pisos${inspect.heightEstimated ? " · altura estimada, OSM no trae building:levels" : ""}` : LANDMARKS.some((item) => item.id === inspect.id) ? "Hito pintado en su coordenada OSM." : inspect.id.startsWith("poi-") ? "Ubicación OSM del lugar, con su nombre." : `Huella ${inspect.source === "google" ? "Google Open Buildings" : inspect.source === "microsoft" ? "Microsoft" : "OSM"} · ${inspect.levels ?? 1} ${inspect.levels === 1 ? "piso" : "pisos"}${inspect.heightEstimated ? " · altura estimada" : ""}`}</span>}
          {inspect && <span>Estado del lugar: {sectorNeed(game, sector)}</span>}
          <span>Necesidad: {sectorNeed(game, sector)}</span>
          <span>Nivel {sector.level} · casas {sector.houses} · negocios {sector.shops} · cerrados {sector.closed}</span>
          <span>Huecos {sector.potholes} · basuras {sector.trash} · informales {sector.informal} · aprobación {sector.approval}</span>
          <span>Promesas pendientes: {(game.promises ?? []).filter((item) => !item.kept && !item.broken).map((item) => item.text).join(" · ") || "ninguna"}</span>
          <span>{neighborVoice(game, sector)}</span>
          {!readOnly && onGame && (
            <button type="button" data-testid="city-compare" onClick={() => onGame(compareNeighborhood(game, sector.id))}>Comparar antes y después</button>
          )}
          {!readOnly && (
            <button type="button" data-testid="city-act-obra" onClick={() => { setTrayOpen(true); setWorkKind(inspect?.kind === "hospital" ? "hospital" : inspect?.kind === "school" ? "colegio" : inspect?.kind === "mercado" ? "mercado" : "parque"); }}>
              Actuar en este lugar
            </button>
          )}
          {city.compare?.sectorId === sector.id && (
            <p data-testid="city-compare-note">{city.compare.before} {city.compare.after}</p>
          )}
        </article>
      )}
    </section>
  );
}

function addTrace(game: GameState, map: UrbanMap, kind: TraceKind, points: { lat: number; lng: number }[]) {
  const next = ensureCity(game, map);
  const cloned = structuredClone(next);
  const city = cloned.city!;
  city.traces = [...(city.traces ?? []), { id: `trazo-${cloned.quarter}-${city.traces?.length ?? 0}`, kind, points }];
  cloned.log.unshift("El trazo quedó dibujado sobre las calles del mapa.");
  return cloned;
}

export function cityTerritory(base: Territory, id: string, name: string, lat: number, lng: number): Territory {
  return { ...base, id, name, lat, lon: lng, kind: "municipio" };
}
