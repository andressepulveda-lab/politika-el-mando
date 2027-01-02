import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import type { EmergencyCrisis, EmergencyPlan, GameState } from "../types";
import { sectorNeed, soilAt, type CityLayer, type CityState, type CityWorkKind, type TraceKind } from "../game/citySim";
import { buildScene, civicFocus, type SceneBuilding } from "../game/cityScene";
import { climateFor, drawPainted, loadFondo, loadPaint, paintImage, type PaintPack } from "../game/cityPaint";
import { drawMass, massStyle, pointInMass } from "../game/cityMass";
import { civicLandmark, loadLandmarks, type LandmarkSprite } from "../game/cityLandmarks";
import { buildAtlas, SPRITE_FOOT_M, spriteSlot, type SpriteAtlas, type SpriteKind } from "../game/citySprites";
import { isDrivable, metersBetween, type UrbanMap } from "../game/osmUrban";
import { alignVia, pointAlong, prefixPoints, traceProgress } from "../game/roadTrace";
import {
  igacComplement,
  lineMid,
  loadIgac,
  matchVia,
  nearestRoad,
  viaSufreLluvia,
  type IgacPack,
  type ViaFicha,
} from "../game/igac";

export interface CityHandle {
  capture: () => string | null;
  dropAt: (clientX: number, clientY: number) => { lat: number; lng: number } | null;
  zoomBy: (delta: number) => void;
  lookAt: (lat: number, lng: number, zoom?: number) => void;
  fitFull: () => void;
}

interface Camera {
  x: number;
  y: number;
  zoom: number;
}

interface FleetCar {
  road: number;
  dist: number;
  speed: number;
  cruise: number;
  kind: string;
}

const CRUISE_MPS: Record<string, number> = {
  moto: 9.4,
  carro: 8.1,
  taxi: 8.4,
  bus: 6.3,
  chiva: 5.7,
  camion: 6.1,
  patrulla: 9.1,
  ambulancia: 9.6,
  bomberos: 8.7,
};

function roadMeasure(coords: [number, number][]) {
  const cum = [0];
  for (let i = 1; i < coords.length; i++) {
    cum.push(cum[i - 1] + metersBetween({ lng: coords[i - 1][0], lat: coords[i - 1][1] }, { lng: coords[i][0], lat: coords[i][1] }));
  }
  return { cum, length: cum[cum.length - 1] ?? 0 };
}

function pointOnRoad(coords: [number, number][], cum: number[], dist: number) {
  const length = cum[cum.length - 1] ?? 0;
  const at = length <= 0 ? 0 : ((dist % length) + length) % length;
  let i = 1;
  while (i < cum.length - 1 && cum[i] < at) i += 1;
  const a = coords[i - 1];
  const b = coords[i] ?? a;
  const span = Math.max(0.001, (cum[i] ?? at) - (cum[i - 1] ?? 0));
  const t = Math.max(0, Math.min(1, (at - (cum[i - 1] ?? 0)) / span));
  return { lng: a[0] + (b[0] - a[0]) * t, lat: a[1] + (b[1] - a[1]) * t };
}

function cornerFactor(coords: [number, number][], cum: number[], dist: number) {
  const length = cum[cum.length - 1] ?? 0;
  if (length < 8 || coords.length < 3) return 1;
  const at = ((dist % length) + length) % length;
  let next = 1;
  while (next < cum.length - 1 && cum[next] <= at + 0.4) next += 1;
  const ahead = cum[next] - at;
  if (ahead > 26 || next >= coords.length - 1) return 1;
  const prev = coords[next - 1];
  const corner = coords[next];
  const after = coords[next + 1];
  const inHead = Math.atan2(corner[1] - prev[1], corner[0] - prev[0]);
  const outHead = Math.atan2(after[1] - corner[1], after[0] - corner[0]);
  let turn = Math.abs(outHead - inHead);
  if (turn > Math.PI) turn = Math.PI * 2 - turn;
  if (turn < 0.55) return 1;
  const closeness = 1 - ahead / 26;
  return Math.max(0.38, 1 - closeness * Math.min(0.62, turn / 1.7));
}

interface LabelItem {
  text: string;
  x: number;
  y: number;
  priority: number;
}

const ROAD_M: Record<string, number> = {
  trunk: 14,
  primary: 12,
  secondary: 10,
  tertiary: 8.5,
        residential: 6.2,
};

function centroid(coords: [number, number][]) {
  const n = Math.max(1, coords.length);
  return {
    lng: coords.reduce((s, p) => s + p[0], 0) / n,
    lat: coords.reduce((s, p) => s + p[1], 0) / n,
  };
}

function groundTile(dark: boolean, flood: boolean, climate: string) {
  const tile = document.createElement("canvas");
  tile.width = 96;
  tile.height = 96;
  const g = tile.getContext("2d");
  if (!g) return tile;
  const day = climate === "pacifico" ? "#6d7d4e" : climate === "costa" ? "#c2a36a" : climate === "llano" ? "#c4a45a" : climate === "montana" ? "#8a8458" : "#b0894e";
  g.fillStyle = dark ? "#243024" : flood ? "#6d7348" : day;
  g.fillRect(0, 0, 96, 96);
  for (let i = 0; i < 220; i++) {
    const x = (i * 37) % 96;
    const y = (i * 53) % 96;
      g.fillStyle = i % 5 === 0 ? "rgba(255, 214, 140, 0.2)" : i % 5 === 1 ? "rgba(92, 118, 52, 0.12)" : i % 5 === 2 ? "rgba(156, 104, 48, 0.16)" : "rgba(120, 96, 52, 0.12)";
    g.fillRect(x, y, 2 + (i % 3), 2);
  }
  return tile;
}

function workSprite(kind: CityWorkKind | null | undefined): SpriteKind {
  if (kind === "hospital") return "hospital";
  if (kind === "colegio") return "school";
  if (kind === "parque") return "parque";
  if (kind === "mercado") return "mercado";
  if (kind === "cai") return "alcaldia";
  return "tower";
}

export const CityCanvas = forwardRef<CityHandle, {
  map: UrbanMap;
  game?: GameState | null;
  city?: CityState | null;
  night?: boolean;
  rain?: boolean;
  paused?: boolean;
  layer?: CityLayer;
  crisis?: EmergencyCrisis | null;
  plan?: EmergencyPlan | null;
  routeCut?: boolean;
  focusRisk?: boolean;
  readOnly?: boolean;
  cofinanced?: boolean;
  placing?: boolean;
  ghost?: { x: number; y: number } | null;
  ghostKind?: CityWorkKind | null;
  speed?: number;
  drawTool?: TraceKind | null;
  kid?: boolean;
  showFps?: boolean;
  population?: number;
  live?: {
    festival?: { lat: number; lng: number; choice: "banos" | "seguridad" | "pasar" | null } | null;
    crop?: string | null;
    alert?: { tipo: string; left: number; evacuated: string[] } | null;
    paramo?: boolean;
    celebrate?: boolean;
    sectors?: { id: string; lat: number; lng: number; name: string }[];
  } | null;
  onTap?: (point: { lat: number; lng: number }) => void;
  onInspect?: (hit: { lat: number; lng: number; kind: SpriteKind; id: string; name?: string | null; levels?: number; approx?: boolean; source?: "osm" | "google" | "microsoft"; heightEstimated?: boolean }) => void;
  onTrace?: (points: { lat: number; lng: number }[]) => void;
  onRoad?: (point: { lat: number; lng: number }) => void;
  onVia?: (ficha: ViaFicha | null) => void;
  onSchool?: (school: UrbanMap["pois"][number]) => void;
  onPoi?: (poi: UrbanMap["pois"][number]) => void;
}>(function CityCanvas({
  map,
  game,
  city,
  night = false,
  rain = false,
  paused = false,
  layer = "ciudad",
  crisis = null,
  plan = null,
  routeCut = false,
  focusRisk = false,
  readOnly = false,
  cofinanced = false,
  placing = false,
  ghost = null,
  ghostKind = null,
  speed = 1,
  drawTool = null,
  kid = false,
  showFps = false,
  population = 0,
  live = null,
  onTap,
  onInspect,
  onTrace,
  onRoad,
  onVia,
  onSchool,
  onPoi,
}, ref) {
  const [paintReady, setPaintReady] = useState(0);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const cam = useRef<Camera>({ x: 0, y: 0, zoom: 1 });
  const fitRef = useRef(1);
  const zoomMinRef = useRef(0.08);
  const zoomMaxRef = useRef(12);
  const zoomAtRef = useRef<(clientX: number, clientY: number, factor: number) => void>(() => undefined);
  const fitFullRef = useRef<() => void>(() => undefined);
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<number | null>(null);
  const tick = useRef(0);
  const fpsRef = useRef(0);
  const sceneRef = useRef<ReturnType<typeof buildScene> | null>(null);
  const atlasRef = useRef<SpriteAtlas | null>(null);
  const paintRef = useRef<PaintPack | null>(null);
  const landmarkRef = useRef<LandmarkSprite[]>([]);
  const framed = useRef<string | null>(null);
  const userMoved = useRef(false);
  const spanRef = useRef(360);
  const framedRiver = useRef(false);
  const lotsRef = useRef<{ lat: number; lng: number }[]>([]);
  const fleetRoadsRef = useRef<UrbanMap["roads"]>([]);
  const fleetRef = useRef<FleetCar[]>([]);
  const fleetMeasureRef = useRef<{ cum: number[]; length: number }[]>([]);
  const fadeRef = useRef<HTMLCanvasElement | null>(null);
  const gameRef = useRef(game);
  const cityRef = useRef(city);
  const ghostRef = useRef(ghost);
  const ghostKindRef = useRef(ghostKind);
  const placingRef = useRef(placing);
  const mapRef = useRef(map);
  const speedRef = useRef(speed);
  const drawToolRef = useRef(drawTool);
  const kidRef = useRef(kid);
  const liveRef = useRef(live);
  const rainRef = useRef(rain);
  const alertOriginRef = useRef<{ lat: number; lng: number } | null>(null);
  const traceRef = useRef<{ lat: number; lng: number }[]>([]);
  const onTraceRef = useRef(onTrace);
  const onInspectRef = useRef(onInspect);
  const onViaRef = useRef(onVia);
  const igacRef = useRef<IgacPack | null>(null);
  const viaMatchRef = useRef(new Map<string, boolean>());
  gameRef.current = game;
  cityRef.current = city;
  ghostRef.current = ghost;
  ghostKindRef.current = ghostKind;
  placingRef.current = placing;
  mapRef.current = map;
  speedRef.current = speed;
  drawToolRef.current = drawTool;
  kidRef.current = kid;
  liveRef.current = live;
  rainRef.current = rain;
  if (alertOriginRef.current && mapRef.current !== map) alertOriginRef.current = null;
  onTraceRef.current = onTrace;
  onInspectRef.current = onInspect;
  onViaRef.current = onVia;

  useEffect(() => {
    let cancel = false;
    const climate = climateFor(map.divipola);
    const coastal = map.waters.some((water) => water.waterway === "coastline" || water.waterway === "bay");
    void climate;
    landmarkRef.current = [];
    userMoved.current = false;
    igacRef.current = null;
    viaMatchRef.current = new Map();
    loadIgac(map.divipola).then((pack) => {
      if (cancel || !pack) return;
      igacRef.current = pack;
      const matched = new Map<string, boolean>();
      for (const road of map.roads) {
        const via = matchVia(road, pack.v);
        if (viaSufreLluvia(via)) matched.set(road.id, true);
      }
      viaMatchRef.current = matched;
      setPaintReady((value) => value + 1);
    }).catch(() => undefined);
    loadLandmarks(map.divipola).then((marks) => {
      if (!cancel) {
        landmarkRef.current = marks;
        if (!userMoved.current && !liveRef.current?.alert && !liveRef.current?.festival) framed.current = null;
        setPaintReady((value) => value + 1);
      }
    }).catch(() => undefined);
    loadPaint(climate).then(async (pack) => {
      if (cancel) return;
      if (climate === "pacifico" && !coastal) {
        const fondo = await loadFondo("fondo-montana");
        if (cancel) return;
        paintRef.current = { ...pack, fondo: fondo ?? pack.fondo };
      } else {
        paintRef.current = pack;
      }
      setPaintReady((value) => value + 1);
    }).catch(() => undefined);
    return () => {
      cancel = true;
    };
  }, [map.divipola, map.waters, climateFor(map.divipola)]);

  const toLatLng = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    const current = mapRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const sx = clientX - rect.left - rect.width / 2 - cam.current.x;
    const sy = clientY - rect.top - rect.height / 2 - cam.current.y;
    const s = fitRef.current || 1;
    const x = sx / cam.current.zoom / s;
    const y = sy / cam.current.zoom / s;
    const wx = y + x / 1.72;
    const wy = y - x / 1.72;
    const lat = current.center.lat + wy / 110540;
    const lng = current.center.lng + wx / (111320 * Math.cos((current.center.lat * Math.PI) / 180));
    return { lat, lng };
  };
  const toLatLngRef = useRef(toLatLng);
  toLatLngRef.current = toLatLng;

  useImperativeHandle(ref, () => ({
    capture: () => {
      const canvas = canvasRef.current;
      if (!canvas) return null;
      try {
        return canvas.toDataURL("image/jpeg", 0.42);
      } catch {
        return null;
      }
    },
    dropAt: (clientX: number, clientY: number) => {
      const point = toLatLngRef.current(clientX, clientY);
      if (!point) return null;
      let best = point;
      let bestD = 62;
      for (const lot of lotsRef.current) {
        const d = metersBetween(point, lot);
        if (d < bestD) {
          bestD = d;
          best = lot;
        }
      }
      return best;
    },
    zoomBy: (delta: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      zoomAtRef.current(rect.left + rect.width / 2, rect.top + rect.height / 2, delta > 0 ? 1.18 : 0.84);
    },
    fitFull: () => fitFullRef.current(),
    lookAt: (lat: number, lng: number, zoom?: number) => {
      const canvas = canvasRef.current;
      const current = mapRef.current;
      if (!canvas) return;
      const kx = 111320 * Math.cos((current.center.lat * Math.PI) / 180);
      const x = (lng - current.center.lng) * kx;
      const y = (lat - current.center.lat) * 110540;
      const s = fitRef.current || 1;
      const px = (x - y) * 0.86 * s;
      const py = (x + y) * 0.5 * s;
      const viewH = canvas.getBoundingClientRect().height || 640;
      const cityY = viewH * 0.1 + (viewH * 0.9) * 0.5;
      cam.current.zoom = Math.max(zoomMinRef.current, Math.min(zoomMaxRef.current, zoom ?? Math.max(cam.current.zoom, 1.16)));
      cam.current.x = -px * cam.current.zoom;
      cam.current.y = cityY - viewH / 2 - py * cam.current.zoom;
    },
  }));

  useEffect(() => {
    sceneRef.current = buildScene(map, city, population);
  }, [map, city?.divipola, city?.works.length, city?.tickedQuarter, population]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    if (!atlasRef.current) atlasRef.current = buildAtlas();
    const atlas = atlasRef.current;
    let frame = 0;
    let last = performance.now();
    let frames = 0;
    let fpsAt = last;
    const climate = climateFor(map.divipola);
    const groundDay = groundTile(false, false, climate);
    const groundNight = groundTile(true, false, climate);
    const groundFlood = groundTile(false, true, climate);

    const project = (lat: number, lng: number) => {
      const kx = 111320 * Math.cos((map.center.lat * Math.PI) / 180);
      const x = (lng - map.center.lng) * kx;
      const y = (lat - map.center.lat) * 110540;
      const s = fitRef.current;
      return { x: (x - y) * 0.86 * s, y: (x + y) * 0.5 * s };
    };

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const mobile = rect.width < 520;
      const dpr = mobile ? 1 : Math.min(1.5, window.devicePixelRatio || 1);
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      fitRef.current = Math.min(rect.width || 1, rect.height || 1) / (spanRef.current * 0.72);
      const view = Math.min(rect.width || 1, rect.height || 1);
      zoomMinRef.current = Math.max(0.045, Math.min(0.9, (view * 0.46) / Math.max(1, map.radiusM * fitRef.current)));
      zoomMaxRef.current = 12;
    };
    const clampZoom = (zoom: number) => Math.max(zoomMinRef.current, Math.min(zoomMaxRef.current, zoom));
    const zoomAt = (clientX: number, clientY: number, factor: number) => {
      const rect = canvas.getBoundingClientRect();
      const cx = clientX - rect.left;
      const cy = clientY - rect.top;
      const zoom = cam.current.zoom;
      const mapX = (cx - rect.width / 2 - cam.current.x) / zoom;
      const mapY = (cy - rect.height / 2 - cam.current.y) / zoom;
      const next = clampZoom(zoom * factor);
      cam.current.x = cx - rect.width / 2 - mapX * next;
      cam.current.y = cy - rect.height / 2 - mapY * next;
      cam.current.zoom = next;
      userMoved.current = true;
    };
    const fitFull = () => {
      resize();
      const rect = canvas.getBoundingClientRect();
      const center = project(map.center.lat, map.center.lng);
      cam.current.zoom = zoomMinRef.current;
      cam.current.x = -center.x * cam.current.zoom;
      cam.current.y = -center.y * cam.current.zoom;
      userMoved.current = true;
      void rect;
    };
    zoomAtRef.current = zoomAt;
    fitFullRef.current = fitFull;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      zoomAt(event.clientX, event.clientY, event.deltaY > 0 ? 0.92 : 1.08);
    };
    canvas.addEventListener("wheel", onWheel, { passive: false });
    resize();
    const cache = document.createElement("canvas");
    const cacheCtx = cache.getContext("2d");
    let cacheKey = "";

    const frameKey = `${map.divipola}:${focusRisk && crisis ? `risk:${crisis.kind}:${crisis.riskLat.toFixed(5)}:${crisis.riskLng.toFixed(5)}` : "core"}`;
    const frameCamera = () => {
    if (framed.current !== frameKey) {
      const scene = sceneRef.current ?? buildScene(map, cityRef.current, population);
      sceneRef.current = scene;
      const town = scene.civic ?? scene.focus;
      const mobileFrame = (canvas.getBoundingClientRect().width || 800) < 520;
      const largeFrame = map.buildings.length > 1100;
      const landmarkFocus = civicFocus(map, landmarkRef.current).focus;
      const civicMark = civicLandmark(landmarkRef.current);
      let focus = civicMark && metersBetween(civicMark, town) > 280 ? landmarkFocus : town;
      framedRiver.current = false;
      spanRef.current = largeFrame ? (mobileFrame ? 360 : 460) : mobileFrame ? 340 : 440;
      let civicNear = 0;
      for (const building of map.buildings) {
        const point = building.coords[0];
        if (!point) continue;
        if (metersBetween({ lat: point[1], lng: point[0] }, map.center) < 280) civicNear += 1;
        if (civicNear >= 220) break;
      }
      if (civicNear < 220) spanRef.current = Math.max(spanRef.current, mobileFrame ? 560 : 680);
      if (!focusRisk) {
        let best: [number, number] | null = null;
        let bestD = Infinity;
        const rivers = map.waters.filter((water) => water.waterway === "river" || water.waterway === "coastline" || water.waterway === "canal" || water.waterway === "water");
        for (const water of rivers) {
          for (const coord of water.coords) {
            const d = metersBetween(town, { lat: coord[1], lng: coord[0] });
            if (d < bestD) {
              bestD = d;
              best = coord;
            }
          }
        }
        const shoreReach = climateFor(map.divipola) === "costa" || climateFor(map.divipola) === "pacifico" ? 520 : 280;
        if (best && bestD > 90 && bestD < shoreReach) {
          focus = {
            lat: town.lat * 0.9 + best[1] * 0.1,
            lng: town.lng * 0.9 + best[0] * 0.1,
          };
          spanRef.current = Math.max(spanRef.current, Math.min(mobileFrame ? 380 : 480, bestD + 90));
          framedRiver.current = true;
        }
      }
      if (focusRisk && crisis) {
        const risk = { lat: crisis.riskLat, lng: crisis.riskLng };
        const near = [...scene.buildings]
          .sort((a, b) => metersBetween(a, risk) - metersBetween(b, risk))
          .slice(0, 48);
        const local = near.length
          ? {
              lat: near.reduce((sum, item) => sum + item.lat, 0) / near.length,
              lng: near.reduce((sum, item) => sum + item.lng, 0) / near.length,
            }
          : town;
        const gap = metersBetween(risk, local);
        focus = {
          lat: risk.lat * 0.62 + local.lat * 0.38,
          lng: risk.lng * 0.62 + local.lng * 0.38,
        };
        spanRef.current = Math.max(mobileFrame ? 340 : 420, Math.min(mobileFrame ? 500 : 580, gap * 0.8 + 250));
      }
      resize();
      const fp = project(focus.lat, focus.lng);
      const viewH = canvas.getBoundingClientRect().height || 640;
      const cityY = viewH * 0.1 + (viewH * 0.9) * 0.5;
      cam.current.zoom = 1;
      cam.current.x = -fp.x * cam.current.zoom;
      cam.current.y = cityY - viewH / 2 - fp.y * cam.current.zoom - (focusRisk ? 28 : 0);
      framed.current = frameKey;
    }
    };
    frameCamera();

    const lots: { lat: number; lng: number }[] = [];
    const drivable = map.roads.filter((road) => isDrivable(road.highway) && road.coords.length > 1);
    const stride = Math.max(1, Math.floor(drivable.length / 320));
    for (let index = 0; index < drivable.length && lots.length < 320; index += stride) {
      const road = drivable[index];
      const mid = road.coords[Math.floor(road.coords.length / 2)];
      const lat = mid[1] + ((index % 2) * 2 - 1) * 0.00016;
      const lng = mid[0] + 0.0001;
      if (soilAt(map, lat, lng) === "proteccion") continue;
      lots.push({ lat, lng });
    }
    lotsRef.current = lots;
    const townForFleet = sceneRef.current?.civic ?? map.center;
    fleetRoadsRef.current = map.roads
      .filter((road) => isDrivable(road.highway) && road.coords.length > 2)
      .map((road) => {
        const mid = road.coords[Math.floor(road.coords.length / 2)];
        return { road, dist: metersBetween(townForFleet, { lat: mid[1], lng: mid[0] }) };
      })
      .sort((a, b) => a.dist - b.dist)
      .slice(0, 48)
      .map((item) => item.road);
    fleetMeasureRef.current = fleetRoadsRef.current.map((road) => roadMeasure(road.coords));
    const fleetKinds = ["carro", "moto", "bus", "chiva", "taxi", "camion", "patrulla", "ambulancia", "bomberos"];
    fleetRef.current = fleetRoadsRef.current.map((_road, idx) => {
      const kind = fleetKinds[idx % fleetKinds.length];
      const measure = fleetMeasureRef.current[idx];
      const cruise = (CRUISE_MPS[kind] ?? 8) * (0.86 + (idx % 5) * 0.055);
      return {
        road: idx,
        dist: measure.length > 0 ? (idx * 37) % measure.length : 0,
        speed: cruise,
        cruise,
        kind,
      };
    });

    const drawSprite = (kind: SpriteKind, variant: number, x: number, y: number, scale: number, dark: boolean, maxSize = Infinity, shore = false) => {
      const ppm = fitRef.current * 0.86;
      const size = Math.min(maxSize, (SPRITE_FOOT_M[kind] * scale * ppm) / (kind === "house" || kind === "shop" ? 0.78 : 0.64));
      const painted = paintImage(paintRef.current, kind, variant, shore);
      if (painted) {
        drawPainted(ctx, painted, x, y, size);
        return;
      }
      const slot = spriteSlot(atlas, kind, dark, variant);
      const col = slot % 3;
      const row = Math.floor(slot / 3);
      ctx.drawImage(atlas.canvas, col * atlas.cell, row * atlas.cell, atlas.cell, atlas.cell, x - size * 0.5, y - size * 0.78, size, size);
    };

    const strokePath = (coords: [number, number][]) => {
      ctx.beginPath();
      coords.forEach(([lng, lat], i) => {
        const p = project(lat, lng);
        if (i === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      });
    };

    const paintStreet = (coords: [number, number][], highway: string, dark: boolean, raining: boolean, flood: boolean, zoom: number, ppm: number, destapada = false) => {
      if (coords.length < 2) return;
      const asphalt = highway === "service" ? 3.2 : (ROAD_M[highway] ?? 6.4);
      strokePath(coords);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.strokeStyle = dark ? "#5c564c" : "#e6dccb";
      ctx.lineWidth = Math.max(3.4 / zoom, (asphalt + 4.4) * ppm);
      ctx.stroke();
      ctx.strokeStyle = destapada && (raining || flood) ? "#6b4a2b" : dark ? "#c4b49a" : raining || flood ? "#3a4550" : "#4a453e";
      ctx.lineWidth = Math.max(2.2 / zoom, asphalt * ppm);
      ctx.stroke();
      if (raining || flood) {
        strokePath(coords);
        ctx.strokeStyle = destapada ? "rgba(120, 78, 36, 0.45)" : "rgba(186, 214, 230, 0.28)";
        ctx.lineWidth = Math.max(1.2, asphalt * ppm * 0.45);
        ctx.stroke();
      }
      if (highway === "primary" || highway === "secondary" || highway === "trunk" || highway === "tertiary") {
        strokePath(coords);
        ctx.strokeStyle = dark ? "rgba(253, 230, 138, 0.7)" : "rgba(246, 237, 216, 0.85)";
        ctx.lineWidth = Math.max(0.7, 1.1 * ppm);
        ctx.setLineDash([6 * ppm + 2, 5 * ppm + 2]);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    };

    const drawWater = (flood: boolean, dark: boolean, mode: "full" | "channel" | "shimmer") => {
      const ppm = fitRef.current * 0.86;
      const zoom = cam.current.zoom;
      for (const water of map.waters) {
        if (water.coords.length < 2 || water.waterway === "drain" || water.waterway === "stream") continue;
        if (water.waterway === "water") {
          if (mode === "shimmer") continue;
          ctx.beginPath();
          water.coords.forEach(([lng, lat], i) => {
            const p = project(lat, lng);
            if (i === 0) ctx.moveTo(p.x, p.y);
            else ctx.lineTo(p.x, p.y);
          });
          ctx.closePath();
          ctx.fillStyle = dark ? "#163e5c" : flood ? "#2f74a4" : "#2f86b5";
          ctx.fill();
          ctx.strokeStyle = dark ? "#6a5438" : "#e0cba0";
          ctx.lineWidth = Math.max(2, 4 * ppm);
          ctx.stroke();
          continue;
        }
        if (water.waterway === "coastline") {
          if (mode === "shimmer") continue;
          const sea = dark ? "#1a4d6e" : flood ? "#3d7ea6" : "#3d8eb8";
          for (let i = 1; i < water.coords.length; i++) {
            const [alng, alat] = water.coords[i - 1];
            const [blng, blat] = water.coords[i];
            const a = project(alat, alng);
            const b = project(blat, blng);
            const dx = blng - alng;
            const dy = blat - alat;
            const len = Math.hypot(dx, dy) || 1;
            const reach = flood ? 0.0024 : 0.0018;
            const a2 = project(alat - dx * reach / len, alng + dy * reach / len);
            const b2 = project(blat - dx * reach / len, blng + dy * reach / len);
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.lineTo(b2.x, b2.y);
            ctx.lineTo(a2.x, a2.y);
            ctx.closePath();
            ctx.fillStyle = sea;
            ctx.fill();
          }
          strokePath(water.coords);
          ctx.strokeStyle = dark ? "#d7c4a0" : "#f0e2c4";
          ctx.lineWidth = Math.max(2, 5 * ppm);
          ctx.stroke();
          continue;
        }
        const river = water.waterway === "river";
        const channel = (flood ? (river ? 36 : 14) : river ? 18 : 8) * ppm;
        strokePath(water.coords);
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        if (mode === "full") {
          ctx.strokeStyle = dark ? "#6a5438" : flood ? "#b08958" : "#e0cba0";
          ctx.lineWidth = Math.max((river ? 8 : 5) / zoom, channel + 8 * ppm);
          ctx.stroke();
        }
        if (mode !== "shimmer") {
          ctx.strokeStyle = dark ? "#163e5c" : flood ? "#2f74a4" : "#2f86b5";
          ctx.lineWidth = Math.max((river ? 5 : 3) / zoom, channel);
          ctx.stroke();
        }
        if (mode === "shimmer") {
          ctx.strokeStyle = dark ? "rgba(186, 230, 253, 0.38)" : "rgba(255,255,255,0.62)";
          ctx.lineWidth = Math.max(1.2, 1.8 * ppm);
          ctx.setLineDash([8, 12]);
          ctx.lineDashOffset = -tick.current / 34;
          ctx.stroke();
          ctx.setLineDash([]);
        }
      }
    };

    const draw = (now: number) => {
      const dt = Math.min(48, now - last);
      last = now;
      if (document.querySelector("[data-testid='emergency-pilot']") && !canvas.closest("[data-testid='emergency-pilot']")) {
        frame = window.requestAnimationFrame(draw);
        return;
      }
      if (!paused) tick.current += dt * Math.max(0.25, speedRef.current);
      frames += 1;
      if (now - fpsAt > 500) {
        fpsRef.current = Math.round((frames * 1000) / (now - fpsAt));
        canvas.dataset.fps = String(fpsRef.current);
        frames = 0;
        fpsAt = now;
      }
      const rect = canvas.getBoundingClientRect();
      const w = rect.width;
      const h = rect.height;
      const dark = night;
      const zoom = cam.current.zoom;
      const cityNow = cityRef.current;
      const raining = rainRef.current;
      const flood = Boolean(crisis && (crisis.kind === "inundacion" || routeCut)) || raining;
      const scene = sceneRef.current;
      canvas.dataset.built = String(scene?.buildings.length ?? 0);
      canvas.dataset.osm = String(map.buildings.length);
      canvas.dataset.google = String(map.footprints?.google ?? 0);
      canvas.dataset.microsoft = String(map.footprints?.microsoft ?? 0);
      canvas.dataset.osmFoot = String(map.footprints?.osm ?? map.buildings.filter((building) => !building.source || building.source === "osm").length);
      canvas.dataset.paint = paintRef.current ? "1" : "0";
      canvas.dataset.cam = `${cam.current.x.toFixed(2)},${cam.current.y.toFixed(2)},${cam.current.zoom.toFixed(3)},${fitRef.current.toFixed(4)}`;
      canvas.dataset.origin = `${map.center.lat},${map.center.lng}`;
      canvas.dataset.fill = String(scene?.buildings.filter((item) => item.approx).length ?? 0);
      canvas.dataset.centro = String(scene?.buildings.filter((item) => !item.approx && metersBetween(item, map.center) < 280).length ?? 0);
      const cacheId = [
        cam.current.x.toFixed(1),
        cam.current.y.toFixed(1),
        zoom.toFixed(3),
        dark ? 1 : 0,
        layer,
        flood ? 1 : 0,
        w,
        h,
        scene?.buildings.length ?? 0,
        placingRef.current ? 1 : 0,
        cityNow?.works.length ?? 0,
        cityNow?.traces?.length ?? 0,
        cityNow?.traces?.some((trace) => trace.kind === "via" && traceProgress(trace) < 1) ? Math.floor(performance.now() / 60) : 0,
        paintRef.current ? 1 : 0,
        ghostRef.current ? `${Math.round(ghostRef.current.x)},${Math.round(ghostRef.current.y)},${ghostKindRef.current ?? ""}` : "",
        ghostKindRef.current ?? "",
        crisis?.kind ?? "",
      ].join("|");

      const fondo = paintRef.current?.fondo;
      const horizon = h * 0.1;
      const groundLine = horizon + 18;
      const paintLive = () => {
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, groundLine, w, h - groundLine);
        ctx.clip();
        ctx.translate(w / 2 + cam.current.x, h / 2 + cam.current.y);
        ctx.scale(zoom, zoom);
        drawWater(flood, dark, "shimmer");
        const roadsLive = fleetRoadsRef.current;
        const traffic = gameRef.current?.indicators.vias ?? 60;
        const fleetLive = Math.min(fleetRef.current.length, zoom < 0.8 ? 8 : traffic < 50 ? 18 : 14);
        let speedSum = 0;
        for (let idx = 0; idx < fleetLive; idx++) {
          const car = fleetRef.current[idx];
          const road = roadsLive[car.road];
          const measure = fleetMeasureRef.current[car.road];
          if (!road || !measure || measure.length < 4) continue;
          if (!paused) {
            const target = car.cruise * cornerFactor(road.coords, measure.cum, car.dist) * Math.max(0.25, speedRef.current);
            car.speed += (target - car.speed) * (1 - Math.exp(-dt / 320));
            car.dist = (car.dist + car.speed * (dt / 1000)) % measure.length;
          }
          speedSum += car.speed;
          const at = pointOnRoad(road.coords, measure.cum, car.dist);
          const p = project(at.lat, at.lng);
          const sy = p.y * zoom + h / 2 + cam.current.y;
          if (sy < groundLine + 8) continue;
          const vehicle = paintRef.current?.vehicles[car.kind];
          if (vehicle && zoom > 0.62) drawPainted(ctx, vehicle, p.x, p.y, Math.max(11, 12 * fitRef.current));
          else {
            ctx.fillStyle = idx % 5 === 0 ? "#f8fafc" : idx % 5 === 1 ? "#f59e0b" : "#38bdf8";
            ctx.fillRect(p.x - 2, p.y - 1.4, idx % 5 === 0 ? 6 : 4.5, 2.6);
          }
        }
        canvas.dataset.traffic = fleetLive ? (speedSum / fleetLive).toFixed(2) : "0";
        canvas.dataset.trafficN = String(fleetLive);
        const walkers = paintRef.current?.people ?? [];
        const walkerCount = zoom < 0.85 ? 0 : Math.min(walkers.length, 8);
        for (let idx = 0; idx < walkerCount; idx++) {
          const road = roadsLive[idx % Math.max(1, roadsLive.length)];
          if (!road) continue;
          const span = road.coords.length - 1;
          const t = ((tick.current / 5200) + idx * 0.17) % 1;
          const i = Math.min(span - 1, Math.floor(t * span));
          const a = road.coords[i];
          const b = road.coords[i + 1];
          if (!a || !b) continue;
          const p = project(a[1] + (b[1] - a[1]) * ((t * span) % 1), a[0] + (b[0] - a[0]) * ((t * span) % 1));
          const sy = p.y * zoom + h / 2 + cam.current.y;
          if (sy < groundLine + 8) continue;
          drawPainted(ctx, walkers[idx % walkers.length], p.x + 6, p.y + 4, Math.max(10, 9 * fitRef.current));
        }
        if (cityNow) {
          for (const work of cityNow.works) {
            if (work.stage === "apertura") continue;
            const p = project(work.lat, work.lng);
            const obra = paintRef.current?.obra ?? [];
            const dirt = obra[2];
            const frame = obra[1];
            const crane = obra[0];
            const dust = obra[3];
            if (dirt) drawPainted(ctx, dirt, p.x, p.y, 34);
            if (work.stage === "estructura" && frame) drawPainted(ctx, frame, p.x, p.y - 4, 40);
            if (crane && work.stage !== "parada") {
              const bob = Math.sin(tick.current / 280) * 3;
              drawPainted(ctx, crane, p.x + 16, p.y - 8 + bob, 46);
            }
            if (dust && (work.stage === "maquinaria" || work.stage === "estructura")) {
              ctx.globalAlpha = 0.55 + Math.sin(tick.current / 180) * 0.2;
              drawPainted(ctx, dust, p.x - 10, p.y - 16, 28);
              ctx.globalAlpha = 1;
            }
          }
          const voices = [...cityNow.sectors].sort((a, b) => a.approval - b.approval).slice(0, 3);
          ctx.font = "600 14px IBM Plex Sans, sans-serif";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          const spoken: { x: number; y: number; w: number; h: number }[] = [];
          for (const sector of voices) {
            const gameNow = gameRef.current;
            if (!gameNow) continue;
            const p = project(sector.lat, sector.lng);
            const text = sectorNeed(gameNow, sector);
            const bob = Math.sin(tick.current / 420 + sector.lat) * 2;
            const maxW = Math.min(280, w - 24);
            const words = text.split(" ");
            const lines: string[] = [];
            let line = "";
            for (const word of words) {
              const next = line ? `${line} ${word}` : word;
              if (ctx.measureText(next).width > maxW - 16 && line) {
                lines.push(line);
                line = word;
              } else line = next;
            }
            if (line) lines.push(line);
            const tw = Math.min(maxW, Math.max(...lines.map((item) => ctx.measureText(item).width)) + 16);
            const box = {
              x: Math.max(8, Math.min(w - tw - 8, p.x - tw / 2)),
              y: Math.max(48, p.y - 36 - lines.length * 18 + bob),
              w: tw,
              h: lines.length * 18 + 8,
            };
            const clash = spoken.some((item) => box.x < item.x + item.w + 6 && box.x + box.w + 6 > item.x && box.y < item.y + item.h + 4 && box.y + box.h + 4 > item.y);
            if (clash) continue;
            spoken.push(box);
            ctx.fillStyle = "rgba(255, 248, 236, 0.96)";
            ctx.beginPath();
            ctx.roundRect(box.x, box.y, box.w, box.h, 8);
            ctx.fill();
            ctx.fillStyle = "#1c1917";
            lines.forEach((item, index) => ctx.fillText(item, box.x + box.w / 2, box.y + 14 + index * 18));
          }
          ctx.textAlign = "start";
          ctx.textBaseline = "alphabetic";
        }
        const drawing = traceRef.current;
        if (drawing.length > 1) {
          const preview = drawToolRef.current === "via" ? alignVia(map, drawing, cityRef.current?.traces ?? []).points : drawing;
          ctx.beginPath();
          preview.forEach((pt, i) => {
            const p = project(pt.lat, pt.lng);
            if (i === 0) ctx.moveTo(p.x, p.y);
            else ctx.lineTo(p.x, p.y);
          });
          ctx.strokeStyle = drawToolRef.current === "ciclo" ? "#22c55e" : drawToolRef.current === "anden" ? "#f8fafc" : "#f59e0b";
          ctx.lineWidth = 3;
          ctx.setLineDash(drawToolRef.current === "via" ? [8, 6] : []);
          ctx.stroke();
          ctx.setLineDash([]);
        }
        if (kidRef.current && paintRef.current?.condor) {
          const town = sceneRef.current?.civic ?? map.center;
          const p = project(town.lat, town.lng);
          const bob = Math.sin(tick.current / 360) * 6;
          drawPainted(ctx, paintRef.current.condor, p.x + 48, p.y - 52 + bob, 112);
          ctx.fillStyle = "rgba(255, 248, 236, 0.95)";
          ctx.beginPath();
          ctx.roundRect(p.x - 78, p.y - 78 + bob, 150, 20, 8);
          ctx.fill();
          ctx.fillStyle = "#3f2a1d";
          ctx.font = "11px IBM Plex Sans, sans-serif";
          ctx.fillText("Toca la iglesia o un barrio", p.x - 70, p.y - 64 + bob);
        }
        const live = liveRef.current;
        if (live?.crop) {
          const tone = live.crop === "cafe" ? "#3f6b32" : live.crop === "cana" ? "#7ea33a" : live.crop === "ganaderia" ? "#c4b07a" : live.crop === "arroz" ? "#d6c36a" : "#6f8f3e";
          for (let i = 0; i < 7; i++) {
            const ang = (i / 7) * Math.PI * 2;
            const lat = map.center.lat + Math.sin(ang) * 0.0042;
            const lng = map.center.lng + Math.cos(ang) * 0.0048;
            const p = project(lat, lng);
            ctx.fillStyle = tone;
            ctx.globalAlpha = 0.55;
            ctx.fillRect(p.x - 16, p.y - 8, 32, 16);
            ctx.globalAlpha = 1;
          }
        }
        if (live?.festival) {
          const plaza = live.festival;
          if (plaza.choice === "pasar") {
            for (let i = 0; i < 9; i++) {
              const ang = (i / 9) * Math.PI * 2;
              const p = project(plaza.lat + Math.sin(ang) * 0.00028, plaza.lng + Math.cos(ang) * 0.00028);
              ctx.fillStyle = "#6b4f2a";
              ctx.fillRect(p.x - 4, p.y - 3, 8, 5);
            }
          } else {
            for (let i = 0; i < 18; i++) {
              const ang = (i / 18) * Math.PI * 2 + tick.current / 1800;
              const p = project(plaza.lat + Math.sin(ang) * 0.00038, plaza.lng + Math.cos(ang) * 0.00038);
              ctx.fillStyle = i % 2 ? "#f4d27a" : "#f7f1e4";
              ctx.beginPath();
              ctx.arc(p.x, p.y - 8, 6, 0, Math.PI * 2);
              ctx.fill();
            }
            const note = project(plaza.lat, plaza.lng);
            ctx.fillStyle = "#7c2d12";
            ctx.font = "22px IBM Plex Sans, sans-serif";
            ctx.fillText("♪", note.x + 14, note.y - 24 - Math.sin(tick.current / 240) * 6);
            ctx.fillText("♪", note.x - 22, note.y - 16 - Math.cos(tick.current / 260) * 5);
          }
        }
        if (live?.alert) {
          if (!alertOriginRef.current) {
            let best = Infinity;
            let lat = map.center.lat;
            let lng = map.center.lng;
            for (const water of map.waters) {
              for (const coord of water.coords) {
                const d = metersBetween({ lat: coord[1], lng: coord[0] }, map.center);
                if (d < best) {
                  best = d;
                  lat = coord[1];
                  lng = coord[0];
                }
              }
            }
            alertOriginRef.current = { lat, lng };
          }
          const front = live.alert.tipo === "sequia" ? 0.28 : Math.max(0.18, (16 - live.alert.left) / 16);
          const lat = alertOriginRef.current.lat;
          const lng = alertOriginRef.current.lng;
          const p = project(lat, lng);
          const radius = 70 + front * 280;
          ctx.beginPath();
          ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
          ctx.fillStyle = live.alert.tipo === "sequia" ? "rgba(196, 154, 74, 0.5)" : live.alert.tipo === "inundacion" ? "rgba(37, 99, 168, 0.58)" : "rgba(120, 78, 42, 0.58)";
          ctx.fill();
          ctx.strokeStyle = live.alert.tipo === "inundacion" ? "rgba(224, 242, 254, 0.95)" : "rgba(254, 243, 199, 0.95)";
          ctx.lineWidth = 4;
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(p.x, p.y, Math.max(24, radius - 28), 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = "#f8fafc";
          ctx.font = "700 14px IBM Plex Sans, sans-serif";
          ctx.fillText(live.alert.tipo === "inundacion" ? "Agua" : live.alert.tipo === "sequia" ? "Polvo" : "Lodo", p.x - 16, p.y - radius - 8);
          for (const sector of live.sectors ?? []) {
            const s = project(sector.lat, sector.lng);
            const safe = live.alert.evacuated.includes(sector.id);
            ctx.strokeStyle = safe ? "#86efac" : "#fde68a";
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(s.x, s.y, safe ? 20 : 14, 0, Math.PI * 2);
            ctx.stroke();
          }
        }
        ctx.restore();
        if (live?.celebrate) {
          for (let i = 0; i < 14; i++) {
            const x = (w * ((i * 47) % 100)) / 100;
            const y = 36 + ((tick.current / 8 + i * 28) % Math.max(80, h * 0.45));
            ctx.fillStyle = i % 2 ? "#facc15" : "#f8fafc";
            ctx.fillRect(x, y, 5, 9);
          }
        }
        if (!dark && !flood) {
          ctx.fillStyle = "rgba(255, 248, 240, 0.3)";
          for (let i = 0; i < 3; i++) {
            const x = ((tick.current / 42) + i * 240) % (w + 100) - 50;
            ctx.beginPath();
            ctx.ellipse(x, 26 + i * 16, 42, 12, 0, 0, Math.PI * 2);
            ctx.ellipse(x + 24, 30 + i * 16, 26, 10, 0, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        const fogLive = ctx.createRadialGradient(w / 2, h * 0.48, Math.min(w, h) * 0.34, w / 2, h * 0.52, Math.max(w, h) * 0.78);
        fogLive.addColorStop(0, "rgba(255,255,255,0)");
        fogLive.addColorStop(1, dark ? "rgba(6, 12, 22, 0.42)" : flood ? "rgba(40, 52, 64, 0.26)" : "rgba(120, 72, 32, 0.18)");
        ctx.fillStyle = fogLive;
        ctx.fillRect(0, 0, w, h);
        if (liveRef.current?.paramo) {
          ctx.fillStyle = "rgba(236, 242, 246, 0.28)";
          ctx.fillRect(0, 0, w, h);
        }
        if (!dark && !flood) {
          const dusk = ctx.createLinearGradient(0, 0, 0, h);
          dusk.addColorStop(0, "rgba(255, 142, 48, 0.28)");
          dusk.addColorStop(0.45, "rgba(255, 124, 52, 0.12)");
          dusk.addColorStop(1, "rgba(120, 64, 28, 0.08)");
          ctx.fillStyle = dusk;
          ctx.fillRect(0, 0, w, h);
        }
        if (raining || flood) {
          ctx.strokeStyle = "rgba(186, 230, 253, 0.55)";
          ctx.lineWidth = 1;
          for (let i = 0; i < 42; i++) {
            const x = (i * 47 + tick.current * 0.22) % w;
            const y = (i * 89 + tick.current * 0.58) % h;
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.lineTo(x - 3, y + 9);
            ctx.stroke();
          }
        }
      if (showFps) {
        ctx.fillStyle = "rgba(15, 23, 36, 0.72)";
        ctx.fillRect(8, h - 28, 74, 18);
        ctx.fillStyle = "#f6f3ea";
        ctx.font = "12px IBM Plex Sans, sans-serif";
        ctx.fillText(`${fpsRef.current || "…"} fps`, 14, h - 15);
      }
      };

      if (cacheCtx && cacheKey === cacheId && cache.width === canvas.width && cache.height === canvas.height) {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.drawImage(cache, 0, 0);
        const dpr = canvas.width / Math.max(1, w);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        paintLive();
        frame = window.requestAnimationFrame(draw);
        return;
      }

      const sky = ctx.createLinearGradient(0, 0, 0, h);
      if (dark) {
        sky.addColorStop(0, "#152033");
        sky.addColorStop(1, "#1c2834");
      } else if (flood) {
        sky.addColorStop(0, "#8aa0b5");
        sky.addColorStop(1, "#6d7f62");
      } else {
        sky.addColorStop(0, "#f0c27a");
        sky.addColorStop(0.45, "#e4bc86");
        sky.addColorStop(1, "#c5d39a");
      }
      const groundFill = dark ? "#1a2830" : flood ? "#5d6848" : climate === "pacifico" ? "#6a7a4c" : climate === "costa" ? "#c4a56c" : climate === "llano" ? "#c2a45c" : climate === "montana" ? "#8d865c" : "#b08c52";
      ctx.fillStyle = groundFill;
      ctx.fillRect(0, 0, w, h);
      if (fondo) {
        const scale = Math.max(w / fondo.width, (h * 0.58) / fondo.height);
        const dw = fondo.width * scale;
        const dh = fondo.height * scale;
        ctx.globalAlpha = dark ? 0.55 : 1;
        ctx.drawImage(fondo, (w - dw) / 2, 0, dw, dh);
        ctx.globalAlpha = 1;
        const fade = ctx.createLinearGradient(0, h * 0.08, 0, h * 0.2);
        fade.addColorStop(0, "rgba(196, 165, 116, 0)");
        fade.addColorStop(1, groundFill);
        ctx.fillStyle = fade;
        ctx.fillRect(0, h * 0.08, w, h * 0.12);
      } else {
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, w, h * 0.1);
      }
      ctx.fillStyle = sky;
      ctx.globalAlpha = dark ? 0.22 : 0.16;
      ctx.fillRect(0, 0, w, h * 0.16);
      ctx.globalAlpha = 1;

      ctx.save();
      ctx.beginPath();
      ctx.rect(0, horizon, w, h - horizon);
      ctx.clip();
      ctx.translate(w / 2 + cam.current.x, h / 2 + cam.current.y);
      ctx.scale(zoom, zoom);

      const visible = (x: number, y: number) => {
        const sx = x * zoom + w / 2 + cam.current.x;
        const sy = y * zoom + h / 2 + cam.current.y;
        return sx > -120 && sy > -120 && sx < w + 120 && sy < h + 120;
      };

      const ppm = fitRef.current * 0.86;
      const ground = project(map.center.lat, map.center.lng);
      const pattern = ctx.createPattern(dark ? groundNight : flood ? groundFlood : groundDay, "repeat");
      ctx.fillStyle = pattern ?? (dark ? "#243024" : "#8a9454");
      const groundLeft = (-w / 2 - cam.current.x) / zoom - 120;
      const groundTop = (-h / 2 - cam.current.y) / zoom - 120;
      ctx.fillRect(groundLeft, groundTop, w / zoom + 240, h / zoom + 240);
      ctx.beginPath();
      ctx.ellipse(ground.x, ground.y, map.radiusM * fitRef.current * 1.45, map.radiusM * fitRef.current * 0.84, 0, 0, Math.PI * 2);
      ctx.fill();

      const town = scene?.civic ?? scene?.focus ?? map.center;
      const townP = project(town.lat, town.lng);
      ctx.fillStyle = dark ? "rgba(92, 84, 70, 0.28)" : "rgba(188, 184, 174, 0.34)";
      ctx.beginPath();
      ctx.ellipse(townP.x, townP.y, Math.min(150, 120 * ppm), Math.min(78, 64 * ppm), 0, 0, Math.PI * 2);
      ctx.fill();

      for (const land of map.landuses) {
        if (land.coords.length < 3) continue;
        const c = centroid(land.coords);
        const p = project(c.lat, c.lng);
        if (!visible(p.x, p.y)) continue;
        ctx.beginPath();
        land.coords.forEach(([lng, lat], i) => {
          const q = project(lat, lng);
          if (i === 0) ctx.moveTo(q.x, q.y);
          else ctx.lineTo(q.x, q.y);
        });
        ctx.closePath();
        ctx.fillStyle = land.kind === "park"
          ? (dark ? "rgba(34, 84, 48, 0.72)" : "rgba(62, 132, 64, 0.5)")
          : land.kind === "commercial"
            ? (dark ? "rgba(90, 78, 62, 0.32)" : "rgba(214, 206, 190, 0.42)")
            : land.kind === "farmland"
              ? (dark ? "rgba(92, 74, 42, 0.28)" : "rgba(176, 146, 84, 0.28)")
              : (dark ? "rgba(70, 78, 58, 0.22)" : "rgba(168, 160, 124, 0.22)");
        ctx.fill();
      }

      if (layer !== "ciudad" && cityNow) {
        for (const sector of cityNow.sectors) {
          const p = project(sector.lat, sector.lng);
          ctx.fillStyle = layer === "pot" || layer === "suelo"
            ? soilTone(soilAt(map, sector.lat, sector.lng))
            : layerTone(layer, sector, gameRef.current ?? null);
          ctx.beginPath();
          ctx.ellipse(p.x, p.y, 78, 40, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      const bridges: typeof map.roads = [];
      for (const road of map.roads) {
        if (!isDrivable(road.highway) || road.coords.length < 2) continue;
        if (road.bridge) {
          bridges.push(road);
          continue;
        }
        const mid = road.coords[Math.floor(road.coords.length / 2)];
        const mp = project(mid[1], mid[0]);
        const a = project(road.coords[0][1], road.coords[0][0]);
        const b = project(road.coords[road.coords.length - 1][1], road.coords[road.coords.length - 1][0]);
        if (!visible(mp.x, mp.y) && !visible(a.x, a.y) && !visible(b.x, b.y)) continue;
        paintStreet(road.coords, road.highway, dark, raining, flood, zoom, ppm, viaMatchRef.current.get(road.id) === true);
      }
      for (const trace of cityNow?.traces ?? []) {
        if (trace.kind !== "via" || trace.points.length < 2 || traceProgress(trace) < 1) continue;
        paintStreet(trace.points.map((point) => [point.lng, point.lat]), trace.highway ?? "residential", dark, raining, flood, zoom, ppm);
      }

      drawWater(flood, dark, "full");
      // El cauce queda debajo de casas y puentes. El brillo vivo se pinta después.
      const igac = igacRef.current;
      let igacDrawn = 0;
      if (igac) {
        const extra = igacComplement(igac, map.waters, false);
        const fillPoly = (rings: [number, number][][], fill: string) => {
          for (const ring of rings) {
            if (ring.length < 4) continue;
            ctx.beginPath();
            ring.forEach(([lng, lat], index) => {
              const point = project(lat, lng);
              if (index === 0) ctx.moveTo(point.x, point.y);
              else ctx.lineTo(point.x, point.y);
            });
            ctx.closePath();
            ctx.fillStyle = fill;
            ctx.fill();
            ctx.strokeStyle = dark ? "#6a5438" : "#e0cba0";
            ctx.lineWidth = Math.max(1.2, 2.2 * ppm);
            ctx.stroke();
          }
        };
        for (const body of extra.agua) {
          fillPoly(body.r, body.t === "Pantano" ? (dark ? "#1d4a45" : "#3d7f78") : dark ? "#163e5c" : flood ? "#2f74a4" : "#2f86b5");
        }
        for (const body of extra.doble) {
          fillPoly(body.r, dark ? "#1a4d6e" : flood ? "#3d7ea6" : "#3d8eb8");
        }
        const drains = extra.drains;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        const strokeDrains = (named: boolean) => {
          ctx.beginPath();
          let any = false;
          for (const drain of drains) {
            if (Boolean(drain.n) !== named || drain.c.length < 2) continue;
            const mid = drain.c[Math.floor(drain.c.length / 2)];
            const at = project(mid[1], mid[0]);
            const start = project(drain.c[0][1], drain.c[0][0]);
            const end = project(drain.c[drain.c.length - 1][1], drain.c[drain.c.length - 1][0]);
            if (!visible(at.x, at.y) && !visible(start.x, start.y) && !visible(end.x, end.y)) continue;
            drain.c.forEach(([lng, lat], index) => {
              const point = project(lat, lng);
              if (index === 0) ctx.moveTo(point.x, point.y);
              else ctx.lineTo(point.x, point.y);
            });
            any = true;
            igacDrawn += 1;
          }
          if (!any) return;
          ctx.strokeStyle = dark ? "#6aa4c4" : "#2f86b5";
          ctx.lineWidth = Math.max(1.15, (named ? 2.4 : 1.6) * ppm);
          ctx.stroke();
        };
        strokeDrains(false);
        strokeDrains(true);
        canvas.dataset.igacDrenajes = String(drains.length);
        canvas.dataset.igacAgua = String(extra.agua.length);
        canvas.dataset.igacDoble = String(extra.doble.length);
      } else {
        canvas.dataset.igacDrenajes = "0";
        canvas.dataset.igacAgua = "0";
        canvas.dataset.igacDoble = "0";
      }
      canvas.dataset.igacTrazos = String(igacDrawn);

      const squares = map.pois.filter((poi) => poi.kind === "square");
      const plaza = [...squares].sort((a, b) => metersBetween(a, town) - metersBetween(b, town))[0];
      const plazaAt = plaza && metersBetween(plaza, town) < 180 ? plaza : town;
      const plazaP = project(plazaAt.lat, plazaAt.lng);
      const plazaRx = Math.min(42, Math.max(18, 30 * ppm));
      ctx.fillStyle = dark ? "#5a5348" : "#e4d8c4";
      ctx.beginPath();
      ctx.ellipse(plazaP.x, plazaP.y + 6, plazaRx, plazaRx * 0.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = dark ? "#8a8174" : "#f7f1e6";
      ctx.beginPath();
      ctx.ellipse(plazaP.x, plazaP.y + 6, Math.max(3, plazaRx * 0.12), Math.max(2, plazaRx * 0.06), 0, 0, Math.PI * 2);
      ctx.fill();

      const large = map.buildings.length > 700;
      const far = zoom < Math.max(0.62, zoomMinRef.current * 2.4) || zoom < (large ? 0.72 : 0.55);
      if (scene) {
        const cap = far ? (w < 520 ? 640 : 1200) : zoom > 2.6 ? (w < 520 ? 800 : 1500) : w < 520 ? 1400 : 2800;
        const ranked: { item: SceneBuilding; y: number; dist: number }[] = [];
        const camX = -cam.current.x / zoom;
        const camY = -cam.current.y / zoom;
        for (const building of scene.buildings) {
          const p = project(building.lat, building.lng);
          if (!visible(p.x, p.y)) continue;
          ranked.push({ item: building, y: p.y, dist: (p.x - camX) ** 2 + (p.y - camY) ** 2 });
        }
        ranked.sort((a, b) => a.dist - b.dist);
        const drawn = ranked.slice(0, cap).sort((a, b) => a.y - b.y);
        const flat = far || zoom < 0.58;
        const windows = !flat && zoom > 0.82 && w >= 520;
        const stamp = (ground: { x: number; y: number }[]) => {
          if (!far || ground.length < 3) return ground;
          let minX = Infinity;
          let maxX = -Infinity;
          let minY = Infinity;
          let maxY = -Infinity;
          for (const point of ground) {
            minX = Math.min(minX, point.x);
            maxX = Math.max(maxX, point.x);
            minY = Math.min(minY, point.y);
            maxY = Math.max(maxY, point.y);
          }
          const minW = 5.4 / zoom;
          const minH = 3.8 / zoom;
          if (maxX - minX >= minW && maxY - minY >= minH) return ground;
          const cx = (minX + maxX) / 2;
          const cy = (minY + maxY) / 2;
          const sx = Math.max(maxX - minX, minW);
          const sy = Math.max(maxY - minY, minH);
          return [
            { x: cx - sx / 2, y: cy - sy / 2 },
            { x: cx + sx / 2, y: cy - sy / 2 },
            { x: cx + sx / 2, y: cy + sy / 2 },
            { x: cx - sx / 2, y: cy + sy / 2 },
          ];
        };
        for (const row of drawn) {
          const building = row.item;
          if (!building.coords.length) continue;
          const ground = stamp(building.coords.map(([lng, lat]) => project(lat, lng)));
          const lift = building.heightM * ppm * 0.72;
          const style = massStyle(climate, building.use, building.kind, dark, building.variant);
          drawMass(ctx, ground, lift, style, dark, windows, building.variant + building.levels, flat);
        }
        if (ranked.length > drawn.length) {
          for (const row of ranked.slice(drawn.length)) {
            const building = row.item;
            if (building.coords.length < 3) continue;
            const ground = stamp(building.coords.map(([lng, lat]) => project(lat, lng)));
            const style = massStyle(climate, building.use, building.kind, dark, building.variant);
            drawMass(ctx, ground, 0, style, dark, false, building.variant, true);
          }
        }
        const marks = landmarkRef.current;
        if (marks.length && zoom > 0.7) {
          for (const mark of marks) {
            if (mark.id === "cartago-peada") continue;
            const p = project(mark.lat, mark.lng);
            if (!visible(p.x, p.y)) continue;
            const nearPlaza = metersBetween(mark, plazaAt) < 90;
            const size = Math.max(nearPlaza ? 28 : 36, mark.spanM * ppm * (nearPlaza ? 0.92 : 1.45));
            let shiftX = 0;
            let shiftY = 0;
            if (nearPlaza) {
              const vx = p.x - plazaP.x;
              const vy = p.y - plazaP.y;
              const len = Math.hypot(vx, vy);
              if (len < size * 0.42) shiftY = -size * 0.28;
              else {
                shiftX = (vx / len) * size * 0.2;
                shiftY = (vy / len) * size * 0.12;
              }
            }
            ctx.drawImage(mark.image, p.x - size * 0.5 + shiftX, p.y - size * 0.92 + shiftY, size, size);
          }
        }
        if (!far && zoom > 0.85) {
          for (const tree of scene.trees) {
            const p = project(tree.lat, tree.lng);
            if (!visible(p.x, p.y)) continue;
            drawSprite("tree", tree.variant, p.x, p.y, tree.scale, dark);
          }
        }
        if (zoom > 0.82) {
          for (const poi of map.pois) {
            if (poi.kind !== "pharmacy" && poi.kind !== "bank" && poi.kind !== "supermarket" && poi.kind !== "station") continue;
            const p = project(poi.lat, poi.lng);
            if (!visible(p.x, p.y)) continue;
            ctx.fillStyle = dark ? "#1b2834" : "#f7f1e6";
            ctx.beginPath();
            ctx.ellipse(p.x, p.y - 2, 7, 4.2, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = poi.kind === "pharmacy" ? "#c2413a" : poi.kind === "bank" ? "#1d4e89" : poi.kind === "supermarket" ? "#2f6b3a" : "#8a5a2b";
            ctx.fillRect(p.x - 3.2, p.y - 9, 6.4, 6.4);
          }
        }
      }

      for (const road of map.roads) {
        if (!isDrivable(road.highway) || road.coords.length < 2) continue;
        if (road.highway !== "primary" && road.highway !== "secondary" && road.highway !== "tertiary" && road.highway !== "trunk") continue;
        const mid = road.coords[Math.floor(road.coords.length / 2)];
        const mp = project(mid[1], mid[0]);
        if (!visible(mp.x, mp.y)) continue;
        strokePath(road.coords);
        ctx.strokeStyle = dark ? "rgba(253, 230, 138, 0.55)" : "rgba(246, 237, 216, 0.72)";
        ctx.lineWidth = Math.max(0.8, 1.15 * ppm);
        ctx.setLineDash([6 * ppm + 2, 5 * ppm + 2]);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      for (const road of bridges) {
        const asphalt = ROAD_M[road.highway] ?? 8;
        strokePath(road.coords);
        ctx.lineCap = "round";
        ctx.strokeStyle = "#8a6236";
        ctx.lineWidth = Math.max(3, (asphalt + 3) * ppm);
        ctx.stroke();
        ctx.strokeStyle = "#d7b07a";
        ctx.lineWidth = Math.max(2, asphalt * ppm);
        ctx.stroke();
        ctx.strokeStyle = "#6b4a2a";
        ctx.lineWidth = Math.max(0.8, 0.7 * ppm);
        ctx.stroke();
      }

      if (crisis && (crisis.kind === "inundacion" || routeCut)) {
        const river = [...map.waters].sort((a, b) => {
          const da = a.coords.length ? Math.min(...a.coords.map(([lng, lat]) => metersBetween({ lat, lng }, { lat: crisis.riskLat, lng: crisis.riskLng }))) : Infinity;
          const db = b.coords.length ? Math.min(...b.coords.map(([lng, lat]) => metersBetween({ lat, lng }, { lat: crisis.riskLat, lng: crisis.riskLng }))) : Infinity;
          return da - db;
        })[0];
        if (river && river.coords.length > 1) {
          strokePath(river.coords);
          ctx.strokeStyle = "rgba(92, 64, 36, 0.42)";
          ctx.lineWidth = Math.max(28, 128 * ppm);
          ctx.stroke();
          ctx.strokeStyle = "rgba(48, 108, 156, 0.72)";
          ctx.lineWidth = Math.max(18, 92 * ppm);
          ctx.stroke();
          for (const [lng, lat] of river.coords) {
            if (metersBetween({ lat, lng }, { lat: crisis.riskLat, lng: crisis.riskLng }) > 420) continue;
            const wet = project(lat, lng);
            ctx.fillStyle = "rgba(62, 118, 158, 0.4)";
            ctx.beginPath();
            ctx.ellipse(wet.x, wet.y + 6 * ppm, 110 * ppm, 48 * ppm, 0, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        const p = project(crisis.riskLat, crisis.riskLng);
        ctx.fillStyle = "rgba(52, 104, 148, 0.55)";
        ctx.beginPath();
        ctx.ellipse(p.x, p.y + 4, 150 * ppm, 68 * ppm, 0, 0, Math.PI * 2);
        ctx.fill();
        for (const road of map.roads) {
          if (!isDrivable(road.highway) || road.coords.length < 2) continue;
          const mid = road.coords[Math.floor(road.coords.length / 2)];
          if (metersBetween({ lat: mid[1], lng: mid[0] }, { lat: crisis.riskLat, lng: crisis.riskLng }) > 280) continue;
          strokePath(road.coords);
          ctx.strokeStyle = "rgba(62, 108, 128, 0.62)";
          ctx.lineWidth = Math.max(5, 12 * ppm);
          ctx.stroke();
          const wet = project(mid[1], mid[0]);
          if (!visible(wet.x, wet.y)) continue;
          ctx.fillStyle = "rgba(125, 186, 214, 0.5)";
          ctx.beginPath();
          ctx.ellipse(wet.x, wet.y + 2, 22 * ppm, 8 * ppm, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        for (let i = 0; i < 16; i++) {
          ctx.fillStyle = "rgba(186, 230, 253, 0.52)";
          ctx.beginPath();
          ctx.ellipse(p.x - 52 * ppm + i * 7 * ppm, p.y + 18 * ppm + (i % 3) * 4, 8 * ppm, 2.6 * ppm, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.strokeStyle = "#ef4444";
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(p.x - 12, p.y - 5);
        ctx.lineTo(p.x + 12, p.y + 5);
        ctx.stroke();
      }

      if (cityNow) {
        let building = 0;
        let paved = 0;
        for (const trace of cityNow.traces ?? []) {
          if (trace.points.length < 2) continue;
          if (trace.kind === "via") {
            const progress = traceProgress(trace);
            if (progress >= 1) {
              paved += 1;
              continue;
            }
            building += 1;
            const coords = trace.points.map((point) => [point.lng, point.lat] as [number, number]);
            strokePath(coords);
            ctx.lineCap = "round";
            ctx.lineJoin = "round";
            ctx.strokeStyle = "rgba(120, 92, 58, 0.9)";
            ctx.lineWidth = Math.max(3.2 / zoom, 9 * ppm);
            ctx.stroke();
            const laid = prefixPoints(trace.points, progress).map((point) => [point.lng, point.lat] as [number, number]);
            if (laid.length > 1) paintStreet(laid, trace.highway ?? "residential", dark, raining, flood, zoom, ppm);
            const front = pointAlong(trace.points, progress);
            const fp = project(front.lat, front.lng);
            const machine = paintRef.current?.obra[0] ?? paintRef.current?.vehicles.camion;
            if (machine) drawPainted(ctx, machine, fp.x, fp.y, Math.max(16, 18 * fitRef.current));
            else {
              ctx.fillStyle = "#f59e0b";
              ctx.fillRect(fp.x - 7, fp.y - 4, 14, 8);
            }
            continue;
          }
          ctx.beginPath();
          trace.points.forEach((pt, i) => {
            const p = project(pt.lat, pt.lng);
            if (i === 0) ctx.moveTo(p.x, p.y);
            else ctx.lineTo(p.x, p.y);
          });
          ctx.lineCap = "round";
          ctx.strokeStyle = trace.kind === "ciclo" ? "#16a34a" : "#f4efe6";
          ctx.lineWidth = Math.max(2.4, 4 * ppm);
          ctx.stroke();
        }
        canvas.dataset.vias = String(paved);
        canvas.dataset.obraVia = String(building);
        for (const work of cityNow.works) {
          const p = project(work.lat, work.lng);
          if (!visible(p.x, p.y)) continue;
          if (work.stage === "apertura") drawSprite(workSprite(work.kind), 1, p.x, p.y, 1.05, dark);
        }
        for (const sector of cityNow.sectors) {
          if (sector.trash <= 0 && sector.closed <= 0) continue;
          const p = project(sector.lat, sector.lng);
          ctx.fillStyle = "rgba(68, 48, 28, 0.7)";
          for (let i = 0; i < Math.min(5, sector.trash + sector.closed); i++) {
            ctx.fillRect(p.x - 10 + i * 5, p.y + 8, 3.2, 2.4);
          }
        }
        const hospital = map.pois.find((poi) => poi.kind === "hospital" || poi.kind === "clinic");
        if (hospital && (gameRef.current?.indicators.salud ?? 60) < 55 && paintRef.current?.people.length) {
          for (let i = 0; i < 4; i++) {
            const p = project(hospital.lat - i * 0.00005, hospital.lng + 0.00004);
            drawPainted(ctx, paintRef.current.people[i % paintRef.current.people.length], p.x, p.y, 16);
          }
        }
        const shoreClimate = climateFor(map.divipola);
        const riverTown = map.waters.some((water) => water.waterway === "river" || water.waterway === "coastline" || water.waterway === "water");
        if ((shoreClimate === "costa" || shoreClimate === "pacifico" || riverTown) && paintRef.current?.boats.length) {
          const river = map.waters.find((water) => water.waterway === "coastline" || water.waterway === "river" || water.waterway === "water") ?? map.waters[0];
          if (river) {
            for (let i = 0; i < Math.min(3, river.coords.length); i += 1) {
              const coord = river.coords[Math.min(river.coords.length - 1, i * 3)];
              const p = project(coord[1], coord[0]);
              drawSprite("boat", i, p.x, p.y, 1.1, dark);
            }
          }
        }
      }

      const crowdAt = plaza ?? town;
      const crowd = gameRef.current?.mood === "paro" || crisis?.kind === "paro" ? 10 : 4;
      const crowdPeople = paintRef.current?.people ?? [];
      for (let i = 0; i < crowd; i++) {
        const ang = (i / crowd) * Math.PI * 2 + tick.current / 4000;
        const p = project(crowdAt.lat + Math.sin(ang) * 0.00012, crowdAt.lng + Math.cos(ang) * 0.00012);
        if (crowdPeople.length) drawPainted(ctx, crowdPeople[i % crowdPeople.length], p.x, p.y, 15);
        else {
          ctx.fillStyle = "#7c2d12";
          ctx.fillRect(p.x, p.y - 4, 2, 4);
        }
      }

      if (dark) {
        const roads = map.roads.filter((road) => isDrivable(road.highway) && road.coords.length > 2);
        for (let i = 0; i < Math.min(36, roads.length); i++) {
          const mid = roads[i].coords[Math.floor(roads[i].coords.length / 2)];
          const p = project(mid[1], mid[0]);
          if (!visible(p.x, p.y)) continue;
          const glow = ctx.createRadialGradient(p.x, p.y - 4, 1, p.x, p.y - 4, 18);
          glow.addColorStop(0, "rgba(253, 224, 71, 0.55)");
          glow.addColorStop(1, "rgba(253, 224, 71, 0)");
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(p.x, p.y - 4, 18, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = "#fde68a";
          ctx.fillRect(p.x - 1, p.y - 8, 2, 6);
        }
      }

      if (plan && plan.route.length > 1) {
        ctx.beginPath();
        plan.route.forEach((pt, i) => {
          const p = project(pt.lat, pt.lng);
          if (i === 0) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
        });
        ctx.setLineDash([7, 6]);
        ctx.strokeStyle = "#facc15";
        ctx.lineWidth = 2.4;
        ctx.stroke();
        ctx.setLineDash([]);
      }

      if (placingRef.current) {
        for (const lot of lots) {
          const lotP = project(lot.lat, lot.lng);
          if (!visible(lotP.x, lotP.y)) continue;
          ctx.fillStyle = "rgba(234, 179, 8, 0.5)";
          ctx.beginPath();
          ctx.ellipse(lotP.x, lotP.y, 12 * ppm, 6.5 * ppm, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = "#fde68a";
          ctx.lineWidth = Math.max(1.4, 1.1 * ppm);
          ctx.stroke();
        }
      }

      ctx.restore();

      if (fondo) {
        const band = horizon + 46;
        const dpr = canvas.width / Math.max(1, w);
        const fade = fadeRef.current ?? document.createElement("canvas");
        fadeRef.current = fade;
        const fadeH = Math.max(1, Math.ceil(band * dpr));
        if (fade.width !== canvas.width || fade.height !== fadeH) {
          fade.width = canvas.width;
          fade.height = fadeH;
        }
        const fadeCtx = fade.getContext("2d");
        if (fadeCtx) {
          fadeCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
          fadeCtx.clearRect(0, 0, w, band);
          const scale = Math.max(w / fondo.width, band / (fondo.height * 0.52));
          const dw = fondo.width * scale;
          const dh = fondo.height * scale;
          fadeCtx.globalAlpha = dark ? 0.72 : 1;
          fadeCtx.drawImage(fondo, (w - dw) / 2, band - dh * 0.98, dw, dh);
          fadeCtx.globalAlpha = 1;
          fadeCtx.globalCompositeOperation = "destination-out";
          const seam = fadeCtx.createLinearGradient(0, horizon + 2, 0, band);
          seam.addColorStop(0, "rgba(0,0,0,0)");
          seam.addColorStop(0.42, "rgba(0,0,0,0.28)");
          seam.addColorStop(1, "rgba(0,0,0,1)");
          fadeCtx.fillStyle = seam;
          fadeCtx.fillRect(0, horizon + 2, w, band - horizon - 2);
          fadeCtx.globalCompositeOperation = "source-over";
          ctx.drawImage(fade, 0, 0, w, band);
        }
      }

      const ghostNow = ghostRef.current;
      if (ghostNow) {
        const gx = ghostNow.x - rect.left;
        const gy = ghostNow.y - rect.top;
        const spot = toLatLngRef.current(ghostNow.x, ghostNow.y);
        const blocked = spot ? soilAt(map, spot.lat, spot.lng) === "proteccion" : false;
        ctx.fillStyle = blocked ? "rgba(239, 68, 68, 0.38)" : "rgba(34, 197, 94, 0.38)";
        ctx.beginPath();
        ctx.ellipse(gx, gy + 8, 22, 10, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 0.88;
        drawSprite(workSprite(ghostKindRef.current), 0, gx, gy, 1.2, dark);
        ctx.globalAlpha = 1;
        ctx.strokeStyle = blocked ? "#fecaca" : "#bbf7d0";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(gx, gy + 6, 20, 9, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      if (!dark && !paintRef.current?.fondo) {
        ctx.fillStyle = flood ? "rgba(42, 62, 58, 0.62)" : "rgba(42, 74, 48, 0.58)";
        ctx.beginPath();
        ctx.moveTo(0, h * 0.18);
        ctx.lineTo(w * 0.16, h * 0.07);
        ctx.lineTo(w * 0.33, h * 0.15);
        ctx.lineTo(w * 0.5, h * 0.05);
        ctx.lineTo(w * 0.68, h * 0.14);
        ctx.lineTo(w * 0.84, h * 0.06);
        ctx.lineTo(w, h * 0.17);
        ctx.lineTo(w, 0);
        ctx.lineTo(0, 0);
        ctx.closePath();
        ctx.fill();
      }
      if (!dark) {
        const dusk = ctx.createLinearGradient(0, 0, 0, h * 0.55);
        dusk.addColorStop(0, "rgba(255, 146, 64, 0.22)");
        dusk.addColorStop(1, "rgba(255, 146, 64, 0)");
        ctx.fillStyle = dusk;
        ctx.fillRect(0, 0, w, h * 0.55);
      }

      const labels: LabelItem[] = [];
      const pushLabel = (text: string, lat: number, lng: number, priority: number, minZoom: number) => {
        if (!text || zoom < minZoom) return;
        const p = project(lat, lng);
        const sx = p.x * zoom + w / 2 + cam.current.x;
        const sy = p.y * zoom + h / 2 + cam.current.y;
        if (sx < -12 || sy < -12 || sx > w + 12 || sy > h + 12) return;
        labels.push({
          text,
          x: sx,
          y: sy - (priority <= 0 ? 92 : priority <= 1 ? 40 : 22),
          priority,
        });
      };
      const civicChurch = map.pois
        .filter((poi) => poi.kind === "church")
        .sort((a, b) => metersBetween(a, town) - metersBetween(b, town))[0];
      if (civicChurch) pushLabel(civicChurch.name || "Iglesia", civicChurch.lat, civicChurch.lng, 0, 0.55);
      if (plaza && metersBetween(plaza, town) < 420) pushLabel(plaza.name || "Plaza", plaza.lat, plaza.lng, 1, 0.55);
      else if (!civicChurch) pushLabel("Plaza", town.lat, town.lng, 1, 0.55);
      let hospitals = 0;
      let churches = 0;
      let schools = 0;
      for (const poi of map.pois) {
        if (poi.kind === "hospital" && hospitals < (zoom > 1.35 ? 3 : zoom < 0.7 ? 0 : 1)) {
          pushLabel(poi.name || "Hospital", poi.lat, poi.lng, 1, 0.85);
          hospitals += 1;
        }
        if (poi.kind === "school" && schools < (zoom > 1.45 ? 2 : 1)) {
          pushLabel(poi.name || "Colegio", poi.lat, poi.lng, 2, 1.05);
          schools += 1;
        }
        if (poi.kind === "church" && churches < (zoom > 1.25 ? 2 : 1) && poi.id !== civicChurch?.id) {
          pushLabel(poi.name || "Iglesia", poi.lat, poi.lng, 3, 0.9);
          churches += 1;
        }
        if ((poi.kind === "market" || poi.kind === "townhall") && zoom > 0.8) {
          pushLabel(poi.name, poi.lat, poi.lng, 1, 0.8);
        }
        if (poi.kind === "park" && poi.name && zoom > 0.95) {
          pushLabel(poi.name, poi.lat, poi.lng, 3, 0.95);
        }
        if ((poi.kind === "pharmacy" || poi.kind === "bank" || poi.kind === "supermarket" || poi.kind === "station") && poi.name && zoom > 0.9) {
          pushLabel(poi.name, poi.lat, poi.lng, 2, 0.9);
        }
      }
      let riverLabel: { name: string; lat: number; lng: number } | null = null;
      let riverLabelD = Infinity;
      for (const water of map.waters) {
        for (const coord of water.coords) {
          const d = metersBetween(town, { lat: coord[1], lng: coord[0] });
          if (d < riverLabelD) {
            riverLabelD = d;
            riverLabel = { name: water.name || "Río", lat: coord[1], lng: coord[0] };
          }
        }
      }
      if (riverLabel) pushLabel(riverLabel.name, riverLabel.lat, riverLabel.lng, 4, 0.7);
      if (igacRef.current && zoom >= 1.05) {
        const named = igacComplement(igacRef.current, map.waters, false).drains.filter((line) => line.n);
        const cap = zoom > 2.2 ? 4 : 2;
        let added = 0;
        for (const line of named) {
          if (added >= cap) break;
          const mid = lineMid(line.c);
          const at = project(mid.lat, mid.lng);
          if (!visible(at.x, at.y)) continue;
          pushLabel(line.n ?? "", mid.lat, mid.lng, 4, 1.05);
          added += 1;
        }
      }
      if (igacRef.current && zoom >= 1.85) {
        let added = 0;
        for (const place of igacRef.current.g) {
          if (added >= 2) break;
          const at = project(place.p[1], place.p[0]);
          if (!visible(at.x, at.y)) continue;
          pushLabel(place.n, place.p[1], place.p[0], 6, 1.85);
          added += 1;
        }
      }
      if (cityNow && zoom >= 1.45) {
        for (const sector of cityNow.sectors.slice(0, 3)) {
          pushLabel(sector.approx ? `${sector.name} · aprox.` : sector.name, sector.lat, sector.lng, 5, 1.45);
        }
      }
      if (crisis) pushLabel("Cierre", crisis.riskLat, crisis.riskLng, 0, 0.5);
      labels.sort((a, b) => a.priority - b.priority);
      const placed: { x: number; y: number; w: number; h: number }[] = [];
      ctx.font = "600 13px IBM Plex Sans, sans-serif";
      const maxLabels = zoom < 0.7 ? (w < 520 ? 3 : 4) : zoom > 2.4 ? (w < 520 ? 5 : 8) : w < 520 ? 4 : 6;
      const hits = (box: { x: number; y: number; w: number; h: number }) => placed.some((item) => box.x < item.x + item.w + 8 && box.x + box.w + 8 > item.x && box.y < item.y + item.h + 6 && box.y + box.h + 6 > item.y);
      for (const label of labels) {
        if (placed.length >= maxLabels) break;
        const raw = label.text.replace(/^Torre\s+/i, "");
        const limit = label.priority <= 0 ? 48 : 42;
        const text = raw.length > limit ? `${raw.slice(0, limit - 1)}…` : raw;
        const tw = ctx.measureText(text).width + 16;
        const x = Math.max(8, Math.min(w - tw - 8, label.x - tw / 2));
        let placedBox: { x: number; y: number; w: number; h: number } | null = null;
        for (const dy of [0, -26, 26, -50, 48]) {
          const y = Math.max(58, Math.min(h - 92, label.y + dy));
          const box = { x, y: y - 15, w: tw, h: 22 };
          if (!hits(box)) {
            placedBox = box;
            break;
          }
        }
        if (!placedBox) continue;
        placed.push(placedBox);
        ctx.fillStyle = "rgba(8, 14, 26, 0.92)";
        ctx.beginPath();
        ctx.roundRect(placedBox.x, placedBox.y, placedBox.w, placedBox.h, 8);
        ctx.fill();
        ctx.lineJoin = "round";
        ctx.lineWidth = 3;
        ctx.strokeStyle = "rgba(8, 14, 26, 0.95)";
        ctx.strokeText(text, placedBox.x + 8, placedBox.y + 16);
        ctx.fillStyle = "#f6f3ea";
        ctx.fillText(text, placedBox.x + 8, placedBox.y + 16);
      }

      if (cacheCtx) {
        if (cache.width !== canvas.width || cache.height !== canvas.height) {
          cache.width = canvas.width;
          cache.height = canvas.height;
        }
        cacheCtx.setTransform(1, 0, 0, 1, 0, 0);
        cacheCtx.drawImage(canvas, 0, 0);
        cacheKey = cacheId;
      }

      paintLive();

      if (cofinanced) {
        ctx.fillStyle = "#eab308";
        ctx.fillRect(w - 128, 10, 116, 18);
        ctx.fillStyle = "#0f1724";
        ctx.font = "11px IBM Plex Sans, sans-serif";
        ctx.fillText("Obra cofinanciada", w - 122, 23);
      }

      frame = window.requestAnimationFrame(draw);
    };
    frame = window.requestAnimationFrame(draw);
    const onResize = () => {
      framed.current = null;
      resize();
      frameCamera();
    };
    window.addEventListener("resize", onResize);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("resize", onResize);
      canvas.removeEventListener("wheel", onWheel);
    };
  }, [map, city?.divipola, city?.works.length, city?.tickedQuarter, city?.traces?.length, night, paused, layer, crisis, plan, routeCut, focusRisk, readOnly, cofinanced, paintReady, showFps]);

  return (
    <canvas
      ref={canvasRef}
      className="urban-iso city-canvas"
      data-testid="city-canvas"
      data-approx={map.buildingsApprox ? "1" : "0"}
      data-center={map.centerSource}
      data-readonly={readOnly ? "1" : "0"}
      onPointerDown={(event) => {
        pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
        if (pointers.current.size === 2) {
          const pts = [...pointers.current.values()];
          pinch.current = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        }
        drag.current = { x: event.clientX, y: event.clientY, moved: false };
        if (drawToolRef.current) {
          const point = toLatLngRef.current(event.clientX, event.clientY);
          traceRef.current = point ? [point] : [];
        }
        (event.target as HTMLCanvasElement).setPointerCapture(event.pointerId);
      }}
      onPointerMove={(event) => {
        if (pointers.current.has(event.pointerId)) pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
        if (drawToolRef.current && drag.current) {
          const point = toLatLngRef.current(event.clientX, event.clientY);
          const last = traceRef.current[traceRef.current.length - 1];
          if (point && (!last || metersBetween(last, point) > 12)) traceRef.current.push(point);
          drag.current.moved = true;
          return;
        }
        if (pointers.current.size === 2 && pinch.current) {
          const pts = [...pointers.current.values()];
          const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
          const midX = (pts[0].x + pts[1].x) / 2;
          const midY = (pts[0].y + pts[1].y) / 2;
          zoomAtRef.current(midX, midY, dist / pinch.current);
          pinch.current = dist;
          userMoved.current = true;
          if (drag.current) drag.current.moved = true;
          return;
        }
        if (!drag.current) return;
        const dx = event.clientX - drag.current.x;
        const dy = event.clientY - drag.current.y;
        if (Math.hypot(dx, dy) > 4) {
          drag.current.moved = true;
          userMoved.current = true;
        }
        cam.current.x += dx;
        cam.current.y += dy;
        drag.current.x = event.clientX;
        drag.current.y = event.clientY;
      }}
      onPointerUp={(event) => {
        pointers.current.delete(event.pointerId);
        pinch.current = null;
        const moved = drag.current?.moved;
        drag.current = null;
        if (drawToolRef.current) {
          const points = traceRef.current;
          traceRef.current = [];
          if (points.length > 1) onTraceRef.current?.(points);
          return;
        }
        if (moved) return;
        const point = toLatLngRef.current(event.clientX, event.clientY);
        if (!point) return;
        const scene = sceneRef.current;
        const mark = landmarkRef.current
          .map((item) => ({ item, d: metersBetween(item, point) }))
          .sort((a, b) => a.d - b.d)[0];
        const namedPoi = [...map.pois]
          .filter((poi) => poi.name && metersBetween(poi, point) < 26)
          .sort((a, b) => metersBetween(a, point) - metersBetween(b, point))[0];
        if (mark && mark.d < 42) {
          const peada = mark.item.id === "cartago-peada";
          onInspectRef.current?.({ lat: mark.item.lat, lng: mark.item.lng, kind: peada ? "tower" : "church", id: mark.item.id, name: mark.item.name, levels: peada ? 9 : 2, approx: false, heightEstimated: peada });
        } else if (namedPoi) {
          const kind = namedPoi.kind === "hospital" || namedPoi.kind === "clinic" ? "hospital"
            : namedPoi.kind === "school" ? "school"
            : namedPoi.kind === "market" ? "mercado"
            : namedPoi.kind === "townhall" ? "alcaldia"
            : namedPoi.kind === "church" ? "church"
            : namedPoi.kind === "park" || namedPoi.kind === "square" ? "parque"
            : "shop";
          onInspectRef.current?.({ lat: namedPoi.lat, lng: namedPoi.lng, kind, id: `poi-${namedPoi.id}`, name: namedPoi.name, levels: 1, approx: false });
        } else if (scene) {
          let best: SceneBuilding | null = null;
          let bestD = 28;
          for (const building of scene.buildings) {
            if (building.coords.length >= 3 && pointInMass(point.lng, point.lat, building.coords)) {
              best = building;
              bestD = 0;
              break;
            }
            const d = metersBetween(building, point);
            if (d < bestD) {
              bestD = d;
              best = building;
            }
          }
          if (best) onInspectRef.current?.({ lat: best.lat, lng: best.lng, kind: best.kind, id: best.id, name: best.name, levels: best.levels, approx: best.approx, source: best.source, heightEstimated: best.heightEstimated });
        }
        const poi = [...map.pois].sort((a, b) => metersBetween(a, point) - metersBetween(b, point))[0];
        if (poi && metersBetween(poi, point) < 90) {
          if (poi.kind === "school") onSchool?.(poi);
          else onPoi?.(poi);
        }
        onRoad?.(point);
        const road = nearestRoad(map.roads, point.lat, point.lng);
        if (road) {
          const via = igacRef.current ? matchVia(road, igacRef.current.v) : null;
          onViaRef.current?.({ name: road.name ?? "", highway: road.highway, igac: via });
        } else {
          onViaRef.current?.(null);
        }
        onTap?.(point);
      }}
    />
  );
});

function layerTone(layer: CityLayer, sector: { approval: number; potholes: number; informal: number }, game: GameState | null) {
  const value = layer === "aprobacion" ? sector.approval
    : layer === "trafico" ? 70 - sector.potholes * 8
    : layer === "riesgo" ? 40 + sector.informal * 10
    : layer === "agua" ? game?.indicators.agua ?? 50
    : layer === "salud" ? game?.indicators.salud ?? 50
    : layer === "educacion" ? game?.indicators.educacion ?? 50
    : layer === "seguridad" ? game?.indicators.seguridad ?? 50
    : layer === "energia" ? game?.indicators.ambiente ?? 50
    : layer === "pot" || layer === "suelo" ? 60
    : 50;
  if (value >= 62) return "rgba(34, 197, 94, 0.28)";
  if (value >= 48) return "rgba(234, 179, 8, 0.28)";
  return "rgba(239, 68, 68, 0.30)";
}

function soilTone(soil: ReturnType<typeof soilAt>) {
  if (soil === "urbano") return "rgba(234, 179, 8, 0.32)";
  if (soil === "expansion") return "rgba(56, 189, 248, 0.30)";
  if (soil === "proteccion") return "rgba(34, 197, 94, 0.34)";
  return "rgba(168, 162, 158, 0.28)";
}

export function lotSoil(map: UrbanMap, lat: number, lng: number) {
  return soilAt(map, lat, lng);
}
