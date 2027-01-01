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
import { landmarkCredits, loadLandmarks, paintedLandmark, type LandmarkSprite } from "../game/cityLandmarks";
import { civicFocus, fabricPoint, footprintsNear } from "../game/cityScene";
import { loadUrbanMap, metersBetween, type UrbanMap } from "../game/osmUrban";
import { alignVia } from "../game/roadTrace";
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
import {
  buscarSubdivision,
  decidirEnLugar,
  elegirLugar,
  etiquetaLugar,
  loadSubdivisiones,
  lugarDe,
  type LugarElegido,
  type SubdivisionFeature,
  type SubdivisionPack,
} from "../game/subdivisiones";
import { MuniSubdivMap } from "./MuniSubdivMap";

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
  const boardKey = `politika-city-open:${territory.id}`;
  const [board, setBoard] = useState(() => {
    if (game.phase !== "briefing" && game.phase !== "obra") return false;
    try { return sessionStorage.getItem(boardKey) !== "0"; } catch { return true; }
  });
  const [loadSlow, setLoadSlow] = useState(false);
  const [paused, setPaused] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [drawTool, setDrawTool] = useState<TraceKind | null>(null);
  const [inspect, setInspect] = useState<{ lat: number; lng: number; kind: SpriteKind; id: string; name?: string | null; levels?: number; approx?: boolean; source?: "osm" | "google" | "microsoft"; heightEstimated?: boolean } | null>(null);
  const [identity, setIdentity] = useState<Identidad | null>(null);
  const [marks, setMarks] = useState<LandmarkSprite[]>([]);
  const [party, setParty] = useState<string | null>(null);
  const [drone, setDrone] = useState(false);
  const droneSeen = useRef("");
  const phaseSeen = useRef(game.phase);
  const [talk, setTalk] = useState(false);
  const [cine, setCine] = useState(false);
  const [pack, setPack] = useState<SubdivisionPack | null>(null);
  const [veredaOpen, setVeredaOpen] = useState(false);
  const [barrioOpen, setBarrioOpen] = useState(false);
  const [barrioQ, setBarrioQ] = useState("");
  const [barrioHits, setBarrioHits] = useState<SubdivisionFeature[]>([]);
  const [barrioNote, setBarrioNote] = useState("");
  const [subdivOpen, setSubdivOpen] = useState(false);
  const [subdivFocus, setSubdivFocus] = useState<string | null>(null);
  const [lugar, setLugar] = useState<LugarElegido | null>(game.lugar ?? null);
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
    setPack(null);
    setError(null);
    setLoadSlow(false);
    void loadSubdivisiones(territory.id).then((next) => { if (!cancel) setPack(next); }).catch(() => { if (!cancel) setPack(null); });
    const slow = window.setTimeout(() => {
      if (!cancel) setLoadSlow(true);
    }, 7000);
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
      } finally {
        window.clearTimeout(slow);
      }
    });
    return () => {
      cancel = true;
      window.clearTimeout(slow);
    };
  }, [territory.id, territory.lat, territory.lon, territory.name]);

  useEffect(() => {
    let cancel = false;
    setMarks([]);
    void loadLandmarks(territory.id).then((rows) => {
      if (!cancel) setMarks(rows);
    }).catch(() => {
      if (!cancel) setMarks([]);
    });
    return () => { cancel = true; };
  }, [territory.id]);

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
    if (game.pueblo?.divipola === territory.id && game.pueblo.quarter === game.quarter) {
      if (game.pueblo.held && game.tutorialDone && game.mode !== "explorador") onGame(ensurePueblo(game, territory, identity, map));
      return;
    }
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
    if (!alert?.open || game.pueblo?.festival?.open || !map || !onGame || readOnly || paused || party) return;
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
  }, [game.pueblo?.alert?.open, game.pueblo?.alert?.endsAt, game.pueblo?.festival?.open, map, onGame, readOnly, paused, party, territory]);

  useEffect(() => {
    const pueblo = game.pueblo;
    if (!pueblo || pueblo.divipola !== territory.id) return;
    if (pueblo.festival?.open) {
      playSound("fiesta");
      const civic = map ? civicFocus(map, marks).focus : null;
      const plaza = civic ?? map?.pois.find((poi) => poi.kind === "square") ?? map?.center;
      if (plaza) canvasRef.current?.lookAt(plaza.lat, plaza.lng);
    } else if (pueblo.alert?.open) {
      playSound("crisis");
      playSound("sirena");
      setCine(true);
      window.setTimeout(() => setCine(false), 2400);
      if (map) {
        const civic = civicFocus(map, marks).focus;
        canvasRef.current?.lookAt(civic.lat, civic.lng, 1.05);
      }
    }
  }, [game.pueblo?.festival?.open, game.pueblo?.alert?.open, territory.id, map, marks]);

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
    try { sessionStorage.setItem(boardKey, "1"); } catch { /* private mode */ }
    setBoard(true);
    window.setTimeout(() => canvasRef.current?.lookAt(open.lat, open.lng, 1.35), 120);
    setParty(open.name);
    window.setTimeout(() => setParty(null), 2800);
    if (onGame && !readOnly) {
      const next = structuredClone(gameRef.current);
      const work = next.city?.works.find((item) => item.id === open.id);
      if (work) work.celebrated = true;
      onGame(next);
    }
  }, [city, onGame, readOnly, boardKey]);
  const partyWas = useRef(false);
  useEffect(() => {
    if (partyWas.current && !party && onGame && !readOnly) {
      const current = gameRef.current;
      const alert = current.pueblo?.alert;
      if (alert?.open && alert.endsAt) {
        const next = structuredClone(current);
        next.pueblo!.alert!.endsAt = Date.now() + Math.max(1, alert.left) * 1000;
        onGame(next);
      }
    }
    partyWas.current = Boolean(party);
  }, [party, onGame, readOnly]);
  const sector = city?.sectors.find((item) => item.id === sectorId) ?? null;
  const preview = map && workKind && lot ? previewWork(game, map, workKind, lot.lat, lot.lng) : null;
  const fabricHint = useMemo(() => {
    if (!map || map.buildingsApprox) return null;
    const focus = civicFocus(map, marks).focus;
    const fabric = fabricPoint(map);
    return {
      focus,
      fabric,
      near: footprintsNear(map, focus, 280),
      fabricNear: footprintsNear(map, fabric, 280),
      apart: metersBetween(fabric, focus),
    };
  }, [map, marks]);
  const rainy = game.climate === "nina" || game.mood === "tension" || Boolean(game.pueblo?.alert?.open);
  const nightOn = onNight ? night : boardNight;
  const adult = game.mode !== "explorador";
  const factura = adult ? facturaMandato(game) : null;
  const mision = adult ? misionLocal(territory, identity, game.pueblo ?? null) : null;

  useEffect(() => {
    if (!map || !adult || readOnly || map.buildings.length < 12) return;
    const droneKey = `politika-drone:${territory.id}`;
    if (droneSeen.current === territory.id) return;
    try {
      if (sessionStorage.getItem(droneKey) === "1") {
        droneSeen.current = territory.id;
        return;
      }
    } catch { /* private mode */ }
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    droneSeen.current = territory.id;
    try { sessionStorage.setItem(droneKey, "1"); } catch { /* private mode */ }
    if (reduce) return;
    setDrone(true);
  }, [map, adult, readOnly, territory.id]);

  useEffect(() => {
    if (readOnly || phaseSeen.current === game.phase) return;
    phaseSeen.current = game.phase;
    if (game.phase === "obra") {
      try { sessionStorage.setItem(boardKey, "0"); } catch { /* private mode */ }
      setBoard(false);
      return;
    }
    const opening = game.city?.works.some((work) => work.stage === "apertura" && work.openedQuarter === game.quarter);
    if (opening) {
      try { sessionStorage.setItem(boardKey, "1"); } catch { /* private mode */ }
      setBoard(true);
      return;
    }
    try { sessionStorage.setItem(boardKey, "0"); } catch { /* private mode */ }
    setBoard(false);
  }, [game.phase, readOnly, boardKey]);

  const closeBoard = () => {
    try { sessionStorage.setItem(boardKey, "0"); } catch { /* private mode */ }
    setBoard(false);
    onExit?.();
  };

  if (!board) {
    return <button type="button" className="primary" data-testid="city-reopen" onClick={() => { try { sessionStorage.setItem(boardKey, "1"); } catch { /* private mode */ } setBoard(true); }}>Abrir ciudad</button>;
  }

  return (
    <section className={`city-desk city-board ${cine ? "cine-crisis" : ""}`} data-testid="city-desk">
      {drone && map && (
        <Suspense fallback={null}>
          <DroneFlight map={map} name={territory.name} onDone={() => setDrone(false)} />
        </Suspense>
      )}
      {(cine || (game.pueblo?.alert?.open && (game.mode === "explorador" || game.tutorialDone))) && <div className="cine-lluvia" data-testid="cine-lluvia" aria-hidden="true" />}
      <header className="city-board-bar">
        <strong>{territory.name}</strong>
        {game.mode !== "explorador" && !game.tutorialDone ? null : <>
        <button type="button" className={nightOn ? "chip" : "chip on"} onClick={() => { setBoardNight(false); onNight?.(false); }}>Día</button>
        <button type="button" className={nightOn ? "chip on" : "chip"} data-testid="city-night" onClick={() => { setBoardNight(true); onNight?.(true); }}>Noche</button>
        <button type="button" className={paused ? "chip on" : "chip"} data-testid="city-pause" onClick={() => setPaused((value) => !value)}>{paused ? "Seguir" : "Pausa"}</button>
        {[1, 2, 3].map((value) => (
          <button key={value} type="button" className={speed === value && !paused ? "chip on" : "chip"} data-testid={`city-speed-${value}`} onClick={() => { setSpeed(value); setPaused(false); }}>x{value}</button>
        ))}
        <button type="button" className="chip" data-testid="city-zoom-out" onClick={() => canvasRef.current?.zoomBy(-0.28)}>−</button>
        <button type="button" className="chip" data-testid="city-zoom-in" onClick={() => canvasRef.current?.zoomBy(0.28)}>+</button>
        <button type="button" className="chip" data-testid="city-center" onClick={() => {
          if (!map) return;
          const focus = civicFocus(map, marks).focus;
          canvasRef.current?.lookAt(focus.lat, focus.lng, 1);
        }}>Centro</button>
        <button type="button" className="chip" data-testid="city-vista-completa" onClick={() => canvasRef.current?.fitFull()}>Vista completa</button>
        {marks.map((mark) => (
          <button key={mark.id} type="button" className="chip" data-testid={`city-hito-${mark.id}`} onClick={() => canvasRef.current?.lookAt(mark.lat, mark.lng, 1.2)}>
            {mark.name.split("·")[0].trim().slice(0, 28)}
          </button>
        ))}
        <button type="button" className="chip" data-testid="city-panel-toggle" onClick={() => setPanel((value) => !value)}>{panel ? "Plegar" : "Capas"}</button>
        <button type="button" className="chip" data-testid="city-source" onClick={() => setSourceOpen((value) => !value)}>Qué es real</button>
        {fabricHint && fabricHint.near < 18 && fabricHint.fabricNear >= 18 && fabricHint.apart >= 140 && (
          <button type="button" className="chip" data-testid="city-fabric" onClick={() => canvasRef.current?.lookAt(fabricHint.fabric.lat, fabricHint.fabric.lng)}>Huellas mapeadas</button>
        )}
        {adult && !readOnly && <button type="button" className="chip" data-testid="hablar-pueblo" onClick={() => setTalk(true)}>Hablar</button>}
        {adult && <button type="button" className="chip" data-testid="abrir-municipio" onClick={() => { setSubdivOpen(true); setSubdivFocus(null); setVeredaOpen(false); setBarrioOpen(false); }}>Municipio</button>}
        {adult && <button type="button" className="chip" data-testid="abrir-veredas" onClick={() => { setVeredaOpen((value) => !value); setBarrioOpen(false); }}>Veredas</button>}
        {adult && <button type="button" className="chip" data-testid="abrir-barrio" onClick={() => { setBarrioOpen((value) => !value); setVeredaOpen(false); }}>Mi barrio</button>}
        <button type="button" className="chip" data-testid="city-exit" onClick={closeBoard}>Salir</button>
        </>}
        <button type="button" className="chip on" data-testid="city-seguir" onClick={closeBoard}>Seguir el mandato</button>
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
      {!panel && territory.id === "99001" && !map?.buildingsApprox && <p className="fine city-float-note" data-testid="city-approx">Puerto Carreño: las huellas satelitales llenan el casco. Donde no hubo huella, la casa es aproximada.</p>}
      {!panel && fabricHint && fabricHint.near < 18 && <p className="fine city-float-note" data-testid="city-partial">En este centro OSM tiene pocas huellas. Las calles y los hitos sí están en su sitio; no se rellenó con casas inventadas. El botón Huellas mapeadas lleva a donde OSM sí dibujó edificios.</p>}
      {sourceOpen && map?.centerSource === "osm" && <p className="fine city-panel-note" data-testid="city-center-note">Centro urbano OSM. La cabecera DANE queda a {Math.round(Math.hypot((map.center.lat - map.dane.lat) * 110540, (map.center.lng - map.dane.lng) * 111320 * Math.cos(map.center.lat * Math.PI / 180)))} m.</p>}
      <div
        className="city-stage"
        ref={stageRef}
        onPointerMove={(event) => {
          if (workKind) setGhost({ x: event.clientX, y: event.clientY });
        }}
      >
        {!map && !error && <div className="emergency-loading">{loadSlow ? "La cabecera real está tardando. Siguen cargando calles y huellas." : "Cargando la cabecera…"}</div>}
        {error && <div className="emergency-loading">{error}</div>}
        {map && (
          <div className="city-zoom-tools">
            <button type="button" className="chip" data-testid="city-zoom-in-float" onClick={() => canvasRef.current?.zoomBy(0.28)}>+</button>
            <button type="button" className="chip" data-testid="city-zoom-out-float" onClick={() => canvasRef.current?.zoomBy(-0.28)}>−</button>
            <button type="button" className="chip" data-testid="city-vista-completa-float" onClick={() => canvasRef.current?.fitFull()}>Vista</button>
          </div>
        )}
        {map && (
          <CityCanvas
            ref={canvasRef}
            map={map}
            game={game}
            city={city}
            night={nightOn}
            rain={rainy}
            paused={paused || drone}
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
              alert: game.pueblo?.alert?.open && !game.pueblo.festival?.open && !party ? { tipo: game.pueblo.alert.tipo, left: game.pueblo.alert.left, evacuated: game.pueblo.alert.evacuated } : null,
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
        <div className="city-hud">
          {game.pueblo?.alert?.open && !game.pueblo.festival?.open && !party && (game.mode === "explorador" || game.tutorialDone) && (
            <div className="pueblo-alerta-fija" data-testid="pueblo-alerta">
              <strong>{game.pueblo.alert.label} · {game.pueblo.alert.left} s</strong>
              <span>Toque los barrios marcados para evacuar. Van {game.pueblo.alert.evacuated.length}.</span>
            </div>
          )}
          {factura && (game.mode === "explorador" || game.tutorialDone) && (
            <p className="factura-viva" data-testid="factura-viva">
              Factura · invertido {cop(factura.invertido)} · perdido en obras paradas {cop(factura.perdidoParadas)} · crisis {cop(factura.costoCrisis)}
              <span> Cifras de obra parada y de crisis: estimación del juego.</span>
            </p>
          )}
          {mision && (game.mode === "explorador" || game.tutorialDone) && !game.pueblo?.festival?.open && !party && (
            <aside className="mision-local" data-testid="mision-local">
              <strong>{mision.hecha ? "Misión cumplida" : "Misión"} · {mision.titulo}</strong>
              <span>{mision.historia}</span>
            </aside>
          )}
        </div>
      </div>
      {!readOnly && (
        <div className={`city-works city-tray ${trayOpen || workKind ? "open" : ""} ${workKind && !lot ? "placing" : ""}`} data-testid="city-works">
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
          <p className="fine">{workKind ? "Toque el mapa para ubicar la obra. El fantasma se pone verde si el lote sirve y rojo si cae en protección." : "Arrastre para trazar vía, andén o ciclorruta. Elija una obra y toque el mapa para ubicarla."}</p>
          {preview && workKind && lot && map && (
            <article className="city-preview" data-testid="city-work-preview">
              <strong>Antes de aprobar</strong>
              <span>Cobertura estimada: {preview.coverage}% de la cabecera</span>
              <span>Costo: {cop(preview.cost)}</span>
              <span>Fuente: {fundLabel(fundFor(CITY_WORKS.find((item) => item.kind === workKind)?.project ?? "parque"))}</span>
              <span>Plazo: {game.mandateSpan === 4 ? 2 : 4} trimestres · licitación pública</span>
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
      {party && <p className="obra-fiesta" data-testid="obra-fiesta">¡Obra abierta! {party}. La gente ya puede usarla.</p>}
      {talk && <DialogoLocal pueblo={territory.name} onClose={() => setTalk(false)} />}
      {veredaOpen && (
        <aside className="rural-panel" data-testid="panel-veredas">
          <strong>Veredas</strong>
          {!pack && <span>Cargando las veredas del DANE de este municipio…</span>}
          {pack && pack.veredas.length === 0 && <span>El DANE no publicó una vereda para este municipio. No se inventó ninguna.</span>}
          {pack?.nota && <span className="fine" data-testid="nota-veredas">{pack.nota}</span>}
          {pack?.veredas.map((sitio) => (
            <article key={sitio.id} className="rural-card">
              <button type="button" data-testid={`vereda-${sitio.codigo ?? sitio.id}`} onClick={() => {
                const chosen = lugarDe(sitio);
                setLugar(chosen);
                setSubdivFocus(sitio.id);
                setSubdivOpen(true);
                setVeredaOpen(false);
                if (onGame) onGame(elegirLugar(game, chosen));
              }}>{sitio.name}</button>
              <span>{sitio.categoria ?? "VEREDA"} · DANE, Nivel de referencia de veredas 2025</span>
            </article>
          ))}
        </aside>
      )}
      {barrioOpen && (
        <aside className="rural-panel" data-testid="panel-barrio">
          <strong>Mi barrio</strong>
          {!pack && <span>Cargando los barrios de este municipio…</span>}
          {pack?.barriosEstado === "sin_datos" && (
            <span data-testid="sin-datos-barrios-panel">sin datos de barrios. Puede aportar el barrio en <a href="https://www.openstreetmap.org" target="_blank" rel="noreferrer">OpenStreetMap</a>. No se inventó un polígono.</span>
          )}
          {pack && pack.barrios.length > 0 && <span>Busca un barrio de este municipio. {pack.nombresFuente ? `La lista oficial trae ${pack.barrios.filter((feature) => feature.id.startsWith("barrio-nombre-")).length} nombres. ` : ""}Si hay polígono o punto, sale de la fuente cargada. Si el barrio no tiene geometría, se ubica en su comuna cuando la lista la trae, o en el municipio, y no se dibuja un límite.</span>}
          {pack && pack.barrios.length > 0 && (
            <>
              <input data-testid="barrio-q" value={barrioQ} onChange={(event) => setBarrioQ(event.target.value)} placeholder="Barrio" />
              <button type="button" data-testid="barrio-buscar" onClick={() => {
                const query = barrioQ.trim();
                if (query.length < 2) {
                  setBarrioHits([]);
                  setBarrioNote("Escribe al menos 2 letras.");
                  return;
                }
                const hits = buscarSubdivision(pack, query).filter((feature) => feature.kind === "barrio");
                setBarrioHits(hits);
                setBarrioNote(hits.length ? "" : "Ese barrio no está en los datos de este municipio. No se inventó un punto.");
                const first = hits.length === 1 ? hits[0] : null;
                if (first) {
                  const chosen = lugarDe(first);
                  setLugar(chosen);
                  setSubdivFocus(first.id);
                  setSubdivOpen(true);
                  setBarrioOpen(false);
                  if (onGame) onGame(elegirLugar(game, chosen));
                }
              }}>Buscar</button>
            </>
          )}
          {barrioNote && <span className="fine">{barrioNote}</span>}
          {barrioHits.map((hit) => (
            <button key={hit.id} type="button" data-testid={`barrio-hit-${hit.id}`} onClick={() => {
              const chosen = lugarDe(hit);
              setLugar(chosen);
              setSubdivFocus(hit.id);
              setSubdivOpen(true);
              setBarrioOpen(false);
              if (onGame) onGame(elegirLugar(game, chosen));
            }}>{hit.name}{hit.comuna ? ` · ${hit.comuna}` : ""}{hit.tipo === "sin_geometria" ? " · sin geometría" : hit.tipo === "punto" ? " · punto" : ""}</button>
          ))}
        </aside>
      )}
      {lugar && !subdivOpen && (
        <aside className="rural-panel lugar-activo" data-testid="lugar-activo">
          <strong>{etiquetaLugar(lugar)}</strong>
          <span className="fine">{lugar.fuente}{lugar.tipo === "sin_geometria" ? (lugar.comuna ? " · sin geometría publicada; ubicado en su comuna" : " · sin geometría publicada; ubicado en el municipio") : ""}</span>
          {!readOnly && onGame && (
            <div className="choice-row wrap">
              <button type="button" data-testid="lugar-decision" onClick={() => onGame(decidirEnLugar(elegirLugar(game, lugar), "escuchar"))}>Decidir aquí</button>
              <button type="button" data-testid="lugar-obra" disabled={!map} onClick={() => { if (!map) return; onGame(placeCityWork(decidirEnLugar(elegirLugar(game, lugar), "obra"), territory, map, lugar.kind === "vereda" ? "acueducto" : "parque", lugar.lat, lugar.lng)); }}>Obra aquí</button>
              <button type="button" data-testid="lugar-problema" onClick={() => onGame(decidirEnLugar(elegirLugar(game, lugar), "problema"))}>Problema aquí</button>
            </div>
          )}
        </aside>
      )}
      {subdivOpen && (
        <MuniSubdivMap
          divipola={territory.id}
          name={territory.name}
          focusId={subdivFocus}
          selected={lugar}
          onSelect={(chosen) => {
            setLugar(chosen);
            if (onGame) onGame(elegirLugar(game, chosen));
          }}
          onClose={() => setSubdivOpen(false)}
        />
      )}
      {game.pueblo?.divipola === territory.id && (
        <aside className={`pueblo-live${game.pueblo.festival?.open ? " con-fiesta" : ""}`} data-testid="pueblo-live">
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
          {game.pueblo.voice && !game.pueblo.festival?.open && <p className="pueblo-voice" data-testid="pueblo-voice"><strong>{game.pueblo.voice.who}.</strong> {game.pueblo.voice.text}</p>}
          {game.pueblo.jump && <p className={`pueblo-jump ${game.pueblo.jump.tone}`} data-testid="pueblo-jump">{game.pueblo.jump.text}</p>}
          {game.pueblo.festival?.result && !game.pueblo.festival.open && <p className="fine">{game.pueblo.festival.result}</p>}
          {game.pueblo.harvest && !game.pueblo.harvest.choice && !readOnly && !game.pueblo.festival?.open && !game.pueblo.alert?.open && (game.mode === "explorador" || game.tutorialDone) && (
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
          {inspect && <span>{inspect.approx ? "Casa aproximada: aquí no hubo huella OSM ni satelital." : inspect.id === "cartago-peada" || inspect.id === "cartago-peada-masa" || inspect.name?.startsWith("Edificio Peada") ? `Edificio Peada · ${inspect.levels ?? 9} pisos${inspect.heightEstimated ? " · altura estimada, OSM no trae building:levels" : ""}` : paintedLandmark(inspect.id) ? "Hito pintado en su coordenada." : inspect.id.startsWith("poi-") ? "Ubicación OSM del lugar, con su nombre." : `Huella ${inspect.source === "google" ? "Google Open Buildings" : inspect.source === "microsoft" ? "Microsoft" : "OSM"} · ${inspect.levels ?? 1} ${inspect.levels === 1 ? "piso" : "pisos"}${inspect.heightEstimated ? " · altura estimada" : ""}`}</span>}
          {inspect && <span>Estado del lugar: {sectorNeed(game, sector)}</span>}
          <span>Necesidad: {game.lugar ? `En ${etiquetaLugar(game.lugar)}. ` : ""}{sectorNeed(game, sector)}</span>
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
  if (kind === "via") {
    const aligned = alignVia(map, points, city.traces ?? []);
    city.traces = [...(city.traces ?? []), {
      id: `trazo-${cloned.quarter}-${city.traces?.length ?? 0}`,
      kind,
      points: aligned.points,
      highway: aligned.highway,
      startedAt: Date.now(),
      durationMs: 3200,
    }];
    cloned.log.unshift("La cuadrilla está pavimentando la vía. En unos segundos queda unida a las calles.");
    return cloned;
  }
  city.traces = [...(city.traces ?? []), { id: `trazo-${cloned.quarter}-${city.traces?.length ?? 0}`, kind, points }];
  cloned.log.unshift("El trazo quedó dibujado sobre las calles del mapa.");
  return cloned;
}

export function cityTerritory(base: Territory, id: string, name: string, lat: number, lng: number): Territory {
  return { ...base, id, name, lat, lon: lng, kind: "municipio" };
}
