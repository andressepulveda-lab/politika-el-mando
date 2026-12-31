import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import type { EmergencyCrisis, EmergencyPlan, GameState } from "../types";
import { soilAt, type CityLayer, type CityState, type CityWorkKind } from "../game/citySim";
import { buildScene, type SceneBuilding } from "../game/cityScene";
import { buildAtlas, SPRITE_FOOT_M, spriteSlot, type SpriteAtlas, type SpriteKind } from "../game/citySprites";
import { isDrivable, metersBetween, type UrbanMap } from "../game/osmUrban";

export interface CityHandle {
  capture: () => string | null;
  dropAt: (clientX: number, clientY: number) => { lat: number; lng: number } | null;
  zoomBy: (delta: number) => void;
}

interface Camera {
  x: number;
  y: number;
  zoom: number;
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

function groundTile(dark: boolean, flood: boolean) {
  const tile = document.createElement("canvas");
  tile.width = 96;
  tile.height = 96;
  const g = tile.getContext("2d");
  if (!g) return tile;
  g.fillStyle = dark ? "#243024" : flood ? "#6d7348" : "#9a8a4c";
  g.fillRect(0, 0, 96, 96);
  for (let i = 0; i < 220; i++) {
    const x = (i * 37) % 96;
    const y = (i * 53) % 96;
    g.fillStyle = i % 5 === 0 ? "rgba(255, 206, 120, 0.22)" : i % 5 === 1 ? "rgba(62, 108, 42, 0.2)" : i % 5 === 2 ? "rgba(156, 104, 48, 0.18)" : "rgba(86, 124, 52, 0.16)";
    g.fillRect(x, y, 2 + (i % 3), 2);
  }
  return tile;
}

function workSprite(kind: CityWorkKind | null | undefined): SpriteKind {
  if (kind === "hospital") return "hospital";
  if (kind === "colegio") return "school";
  if (kind === "parque") return "tree";
  if (kind === "mercado") return "shop";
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
  onTap?: (point: { lat: number; lng: number }) => void;
  onRoad?: (point: { lat: number; lng: number }) => void;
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
  onTap,
  onRoad,
  onSchool,
  onPoi,
}, ref) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const cam = useRef<Camera>({ x: 0, y: 0, zoom: 1 });
  const fitRef = useRef(1);
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<number | null>(null);
  const tick = useRef(0);
  const fpsRef = useRef(0);
  const sceneRef = useRef<ReturnType<typeof buildScene> | null>(null);
  const atlasRef = useRef<SpriteAtlas | null>(null);
  const framed = useRef<string | null>(null);
  const spanRef = useRef(360);
  const framedRiver = useRef(false);
  const lotsRef = useRef<{ lat: number; lng: number }[]>([]);
  const gameRef = useRef(game);
  const cityRef = useRef(city);
  const ghostRef = useRef(ghost);
  const ghostKindRef = useRef(ghostKind);
  const placingRef = useRef(placing);
  const mapRef = useRef(map);
  gameRef.current = game;
  cityRef.current = city;
  ghostRef.current = ghost;
  ghostKindRef.current = ghostKind;
  placingRef.current = placing;
  mapRef.current = map;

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
      cam.current.zoom = Math.max(0.42, Math.min(3.6, cam.current.zoom * (delta > 0 ? 1.22 : 0.82)));
    },
  }));

  useEffect(() => {
    sceneRef.current = buildScene(map, city);
  }, [map, city]);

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
    const groundDay = groundTile(false, false);
    const groundNight = groundTile(true, false);
    const groundFlood = groundTile(false, true);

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
    };
    resize();
    const cache = document.createElement("canvas");
    const cacheCtx = cache.getContext("2d");
    let cacheKey = "";

    const frameKey = `${map.divipola}:${focusRisk && crisis ? `risk:${crisis.kind}:${crisis.riskLat.toFixed(5)}:${crisis.riskLng.toFixed(5)}` : "core"}`;
    const frameCamera = () => {
    if (framed.current !== frameKey) {
      const scene = sceneRef.current ?? buildScene(map, city);
      sceneRef.current = scene;
      const town = scene.civic ?? scene.focus;
      const mobileFrame = (canvas.getBoundingClientRect().width || 800) < 520;
      const largeFrame = map.buildings.length > 700;
      let focus = town;
      framedRiver.current = false;
      spanRef.current = largeFrame ? (mobileFrame ? 400 : 540) : mobileFrame ? 300 : 390;
      if (!focusRisk) {
        let best: [number, number] | null = null;
        let bestD = Infinity;
        const rivers = map.waters.filter((water) => water.waterway === "river");
        const pool = rivers.length ? rivers : map.waters;
        for (const water of pool) {
          for (const coord of water.coords) {
            const d = metersBetween(town, { lat: coord[1], lng: coord[0] });
            if (d < bestD) {
              bestD = d;
              best = coord;
            }
          }
        }
        if (best && bestD > 500 && bestD < 1000) {
          focus = {
            lat: town.lat * 0.7 + best[1] * 0.3,
            lng: town.lng * 0.7 + best[0] * 0.3,
          };
          spanRef.current = Math.max(spanRef.current, Math.min(mobileFrame ? 560 : 760, bestD + 180));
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
      cam.current.zoom = 1;
      cam.current.x = -fp.x * cam.current.zoom;
      cam.current.y = -fp.y * cam.current.zoom - (focusRisk ? 28 : 0) + (framedRiver.current ? (mobileFrame ? 36 : -18) : 0);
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

    const drawSprite = (kind: SpriteKind, variant: number, x: number, y: number, scale: number, dark: boolean, maxSize = Infinity) => {
      const slot = spriteSlot(atlas, kind, dark, variant);
      const col = slot % 3;
      const row = Math.floor(slot / 3);
      const ppm = fitRef.current * 0.86;
      const size = Math.min(maxSize, (SPRITE_FOOT_M[kind] * scale * ppm) / 0.33);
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

    const drawWater = (flood: boolean, dark: boolean, mode: "full" | "channel" | "shimmer") => {
      const ppm = fitRef.current * 0.86;
      const zoom = cam.current.zoom;
      for (const water of map.waters) {
        if (water.coords.length < 2) continue;
        const river = water.waterway === "river";
        const channel = (flood ? (river ? 42 : 18) : river ? 26 : 10) * ppm;
        strokePath(water.coords);
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        if (mode === "full") {
          ctx.strokeStyle = dark ? "#6a5438" : flood ? "#b08958" : "#e0cba0";
          ctx.lineWidth = Math.max((river ? 10 : 6) / zoom, channel + 12 * ppm);
          ctx.stroke();
        }
        if (mode !== "shimmer") {
          ctx.strokeStyle = dark ? "#163e5c" : flood ? "#2f74a4" : "#2f86b5";
          ctx.lineWidth = Math.max((river ? 6 : 3.4) / zoom, channel);
          ctx.stroke();
        }
        ctx.strokeStyle = dark ? "rgba(186, 230, 253, 0.38)" : "rgba(255,255,255,0.62)";
        ctx.lineWidth = Math.max(1.2, 1.8 * ppm);
        ctx.setLineDash([8, 12]);
        ctx.lineDashOffset = -tick.current / 34;
        ctx.stroke();
        ctx.setLineDash([]);
      }
    };

    const draw = (now: number) => {
      const dt = Math.min(48, now - last);
      last = now;
      if (document.querySelector("[data-testid='emergency-pilot']") && !canvas.closest("[data-testid='emergency-pilot']")) {
        frame = window.requestAnimationFrame(draw);
        return;
      }
      if (!paused) tick.current += dt;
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
      const flood = Boolean(crisis && (crisis.kind === "inundacion" || routeCut)) || rain;
      const scene = sceneRef.current;
      canvas.dataset.built = String(scene?.buildings.length ?? 0);
      canvas.dataset.osm = String(map.buildings.length);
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
        ghostRef.current ? `${Math.round(ghostRef.current.x)},${Math.round(ghostRef.current.y)},${ghostKindRef.current ?? ""}` : "",
        ghostKindRef.current ?? "",
        crisis?.kind ?? "",
      ].join("|");

      const paintLive = () => {
        ctx.save();
        ctx.translate(w / 2 + cam.current.x, h / 2 + cam.current.y);
        ctx.scale(zoom, zoom);
        drawWater(flood, dark, "shimmer");
        const roadsLive = map.roads.filter((road) => isDrivable(road.highway) && road.coords.length > 2);
        const fleetLive = Math.min(roadsLive.length, zoom < 0.8 ? 5 : 10);
        for (let idx = 0; idx < fleetLive; idx++) {
          const road = roadsLive[idx];
          const span = road.coords.length - 1;
          const t = ((tick.current / 2400) * (0.4 + (idx % 4) * 0.08) + idx * 0.11) % 1;
          const i = Math.min(span - 1, Math.floor(t * span));
          const a = road.coords[i];
          const b = road.coords[i + 1];
          if (!a || !b) continue;
          const p = project(a[1] + (b[1] - a[1]) * ((t * span) % 1), a[0] + (b[0] - a[0]) * ((t * span) % 1));
          ctx.fillStyle = idx % 5 === 0 ? "#f8fafc" : idx % 5 === 1 ? "#f59e0b" : "#38bdf8";
          ctx.fillRect(p.x - 2, p.y - 1.4, idx % 5 === 0 ? 6 : 4.5, 2.6);
        }
        ctx.restore();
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
        if (!dark && !flood) {
          const dusk = ctx.createLinearGradient(0, 0, 0, h);
          dusk.addColorStop(0, "rgba(255, 142, 48, 0.5)");
          dusk.addColorStop(0.45, "rgba(255, 124, 52, 0.24)");
          dusk.addColorStop(1, "rgba(120, 64, 28, 0.16)");
          ctx.fillStyle = dusk;
          ctx.fillRect(0, 0, w, h);
        }
        if (rain || flood) {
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
      ctx.fillStyle = "rgba(15, 23, 36, 0.72)";
      ctx.fillRect(8, h - 28, 74, 18);
        ctx.fillStyle = "#eab308";
        ctx.font = "11px IBM Plex Sans, sans-serif";
        ctx.fillText(`${fpsRef.current || "…"} fps`, 14, h - 15);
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
      ctx.fillStyle = dark ? "#1a2830" : flood ? "#5d6848" : "#8d7d46";
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = sky;
      ctx.globalAlpha = dark ? 0.28 : 0.42;
      ctx.fillRect(0, 0, w, h * 0.34);
      ctx.globalAlpha = 1;
      if (!dark) {
        ctx.fillStyle = flood ? "rgba(62, 82, 74, 0.55)" : "rgba(58, 86, 62, 0.42)";
        ctx.beginPath();
        ctx.moveTo(0, h * 0.16);
        ctx.lineTo(w * 0.18, h * 0.08);
        ctx.lineTo(w * 0.34, h * 0.14);
        ctx.lineTo(w * 0.52, h * 0.06);
        ctx.lineTo(w * 0.7, h * 0.13);
        ctx.lineTo(w * 0.86, h * 0.07);
        ctx.lineTo(w, h * 0.15);
        ctx.lineTo(w, 0);
        ctx.lineTo(0, 0);
        ctx.closePath();
        ctx.fill();
      }

      ctx.save();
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
      ctx.beginPath();
      ctx.ellipse(ground.x, ground.y, map.radiusM * fitRef.current * 1.45, map.radiusM * fitRef.current * 0.84, 0, 0, Math.PI * 2);
      ctx.fill();

      const town = scene?.civic ?? scene?.focus ?? map.center;
      const townP = project(town.lat, town.lng);
      ctx.fillStyle = dark ? "rgba(92, 84, 70, 0.42)" : "rgba(188, 184, 174, 0.62)";
      ctx.beginPath();
      ctx.ellipse(townP.x, townP.y, 260 * ppm, 140 * ppm, 0, 0, Math.PI * 2);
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
          ctx.fillStyle = layerTone(layer, sector, gameRef.current ?? null);
          ctx.beginPath();
          ctx.ellipse(p.x, p.y, 42, 22, 0, 0, Math.PI * 2);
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
        const asphalt = road.highway === "service" ? 3.2 : (ROAD_M[road.highway] ?? 6.4);
        strokePath(road.coords);
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.strokeStyle = dark ? "#5c564c" : "#e6dccb";
        ctx.lineWidth = Math.max(3.4 / zoom, (asphalt + 4.4) * ppm);
        ctx.stroke();
        ctx.strokeStyle = dark ? "#2a2724" : "#4a453e";
        ctx.lineWidth = Math.max(2.2 / zoom, asphalt * ppm);
        ctx.stroke();
        if (road.highway === "primary" || road.highway === "secondary" || road.highway === "trunk" || road.highway === "tertiary") {
          ctx.strokeStyle = dark ? "rgba(253, 230, 138, 0.7)" : "rgba(246, 237, 216, 0.85)";
          ctx.lineWidth = Math.max(0.7, 1.1 * ppm);
          ctx.setLineDash([6 * ppm + 2, 5 * ppm + 2]);
          ctx.stroke();
          ctx.setLineDash([]);
        }
      }

      drawWater(flood, dark, "full");

      const squares = map.pois.filter((poi) => poi.kind === "square");
      const plaza = [...squares].sort((a, b) => metersBetween(a, town) - metersBetween(b, town))[0];
      const plazaAt = plaza && metersBetween(plaza, town) < 180 ? plaza : town;
      const plazaP = project(plazaAt.lat, plazaAt.lng);
      ctx.fillStyle = dark ? "#5a5348" : "#e4d8c4";
      ctx.beginPath();
      ctx.ellipse(plazaP.x, plazaP.y + 8 * ppm, 52 * ppm, 26 * ppm, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = dark ? "#8a8174" : "#f7f1e6";
      ctx.beginPath();
      ctx.ellipse(plazaP.x, plazaP.y + 8 * ppm, 5 * ppm, 2.8 * ppm, 0, 0, Math.PI * 2);
      ctx.fill();

      const large = map.buildings.length > 700;
      const far = zoom < (large ? 0.88 : 0.62);
      const sprites: { x: number; y: number; kind: SpriteKind; variant: number; scale: number }[] = [];
      if (scene && far) {
        for (const cell of scene.blocks) {
          const p = project(cell.lat, cell.lng);
          if (!visible(p.x, p.y)) continue;
          const kind = cell.kind === "church" || cell.kind === "hospital" || cell.kind === "school" ? cell.kind : "block";
          sprites.push({ x: p.x, y: p.y, kind, variant: cell.n % 3, scale: Math.min(1.85, cell.scale) });
          if (kind === "block" && cell.n >= 7) {
            const extra = project(cell.lat + 0.00028, cell.lng - 0.00022);
            if (visible(extra.x, extra.y)) sprites.push({ x: extra.x, y: extra.y, kind: "block", variant: (cell.n + 1) % 3, scale: Math.min(1.55, cell.scale * 0.86) });
          }
        }
      } else if (scene) {
        const cap = w < 520 ? 640 : 1100;
        const ranked: { item: SceneBuilding; x: number; y: number; dist: number }[] = [];
        const camX = -cam.current.x / zoom;
        const camY = -cam.current.y / zoom;
        for (const building of scene.buildings) {
          const p = project(building.lat, building.lng);
          if (!visible(p.x, p.y)) continue;
          ranked.push({ item: building, x: p.x, y: p.y, dist: (p.x - camX) ** 2 + (p.y - camY) ** 2 });
        }
        ranked.sort((a, b) => a.dist - b.dist);
        for (const row of ranked.slice(0, cap)) {
          sprites.push({ x: row.x, y: row.y, kind: row.item.kind, variant: row.item.variant, scale: row.item.scale });
        }
        if (zoom > 0.72) {
          for (const tree of scene.trees) {
            const p = project(tree.lat, tree.lng);
            if (!visible(p.x, p.y)) continue;
            sprites.push({ x: p.x, y: p.y, kind: "tree", variant: tree.variant, scale: tree.scale });
          }
        }
      }
      sprites.sort((a, b) => a.y - b.y);
      for (const sprite of sprites) {
        if (sprite.kind !== "tree") {
          ctx.fillStyle = dark ? "rgba(8, 10, 8, 0.38)" : "rgba(62, 42, 18, 0.28)";
          ctx.beginPath();
          ctx.ellipse(sprite.x + 8 * ppm, sprite.y + 6 * ppm, (far ? 18 : 11) * ppm, (far ? 8 : 4.8) * ppm, -0.4, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = dark ? "rgba(62, 54, 42, 0.55)" : "rgba(168, 154, 128, 0.55)";
          ctx.beginPath();
          ctx.ellipse(sprite.x, sprite.y + 2, (far ? 16 : 9) * ppm, (far ? 8 : 4.6) * ppm, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        const maxSize = far ? (sprite.kind === "block" ? 118 : 96) / zoom : Infinity;
        drawSprite(sprite.kind, sprite.variant, sprite.x, sprite.y, sprite.scale, dark, maxSize);
      }

      drawWater(flood, dark, "channel");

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
        for (const work of cityNow.works) {
          const p = project(work.lat, work.lng);
          if (!visible(p.x, p.y)) continue;
          drawSprite(workSprite(work.kind), 1, p.x, p.y, work.stage === "apertura" ? 1.05 : 0.86, dark);
        }
      }

      const crowdAt = plaza ?? town;
      const crowd = gameRef.current?.mood === "paro" || crisis?.kind === "paro" ? 10 : 4;
      for (let i = 0; i < crowd; i++) {
        const ang = (i / crowd) * Math.PI * 2 + tick.current / 4000;
        const p = project(crowdAt.lat + Math.sin(ang) * 0.00012, crowdAt.lng + Math.cos(ang) * 0.00012);
        ctx.fillStyle = "#7c2d12";
        ctx.fillRect(p.x, p.y - 4, 2, 4);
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

      const ghostNow = ghostRef.current;
      if (ghostNow) {
        const gx = ghostNow.x - rect.left;
        const gy = ghostNow.y - rect.top;
        ctx.fillStyle = "rgba(234, 179, 8, 0.34)";
        ctx.beginPath();
        ctx.ellipse(gx, gy + 8, 22, 10, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 0.88;
        drawSprite(workSprite(ghostKindRef.current), 0, gx, gy, 1.2, dark);
        ctx.globalAlpha = 1;
        ctx.strokeStyle = "#fde68a";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(gx, gy + 6, 20, 9, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      if (!dark) {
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
        if (poi.kind === "hospital" && hospitals < (zoom > 1.35 ? 3 : 1)) {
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
      if (cityNow && zoom >= 1.45) {
        for (const sector of cityNow.sectors.slice(0, 3)) {
          pushLabel(sector.approx ? `${sector.name} · aprox.` : sector.name, sector.lat, sector.lng, 5, 1.45);
        }
      }
      if (crisis) pushLabel("Cierre", crisis.riskLat, crisis.riskLng, 0, 0.5);
      labels.sort((a, b) => a.priority - b.priority);
      const placed: { x: number; y: number; w: number; h: number }[] = [];
      ctx.font = "11px IBM Plex Sans, sans-serif";
      const maxLabels = w < 520 ? 5 : 8;
      const hits = (box: { x: number; y: number; w: number; h: number }) => placed.some((item) => box.x < item.x + item.w + 6 && box.x + box.w + 6 > item.x && box.y < item.y + item.h + 4 && box.y + box.h + 4 > item.y);
      for (const label of labels) {
        if (placed.length >= maxLabels) break;
        const raw = label.text.replace(/^Torre\s+/i, "");
        const limit = label.priority <= 0 ? 40 : 26;
        const text = raw.length > limit ? `${raw.slice(0, limit - 1)}…` : raw;
        const tw = ctx.measureText(text).width + 14;
        const x = Math.max(8, Math.min(w - tw - 8, label.x - tw / 2));
        let placedBox: { x: number; y: number; w: number; h: number } | null = null;
        for (const dy of [0, -22, 22, -42, 40]) {
          const y = Math.max(54, Math.min(h - 86, label.y + dy));
          const box = { x, y: y - 13, w: tw, h: 18 };
          if (!hits(box)) {
            placedBox = box;
            break;
          }
        }
        if (!placedBox) continue;
        placed.push(placedBox);
        ctx.fillStyle = "rgba(15, 23, 36, 0.84)";
        ctx.beginPath();
        ctx.roundRect(placedBox.x, placedBox.y, placedBox.w, placedBox.h, 9);
        ctx.fill();
        ctx.fillStyle = "#fde68a";
        ctx.fillText(text, placedBox.x + 7, placedBox.y + 13);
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
    };
  }, [map, city, night, rain, paused, layer, crisis, plan, routeCut, focusRisk, readOnly, cofinanced]);

  return (
    <canvas
      ref={canvasRef}
      className="urban-iso city-canvas"
      data-testid="city-canvas"
      data-approx={map.buildingsApprox ? "1" : "0"}
      data-readonly={readOnly ? "1" : "0"}
      onPointerDown={(event) => {
        pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
        if (pointers.current.size === 2) {
          const pts = [...pointers.current.values()];
          pinch.current = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        }
        drag.current = { x: event.clientX, y: event.clientY, moved: false };
        (event.target as HTMLCanvasElement).setPointerCapture(event.pointerId);
      }}
      onPointerMove={(event) => {
        if (pointers.current.has(event.pointerId)) pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
        if (pointers.current.size === 2 && pinch.current) {
          const pts = [...pointers.current.values()];
          const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
          cam.current.zoom = Math.max(0.42, Math.min(3.6, cam.current.zoom * (dist / pinch.current)));
          pinch.current = dist;
          if (drag.current) drag.current.moved = true;
          return;
        }
        if (!drag.current) return;
        const dx = event.clientX - drag.current.x;
        const dy = event.clientY - drag.current.y;
        if (Math.hypot(dx, dy) > 4) drag.current.moved = true;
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
        if (moved) return;
        const point = toLatLngRef.current(event.clientX, event.clientY);
        if (!point) return;
        const poi = [...map.pois].sort((a, b) => metersBetween(a, point) - metersBetween(b, point))[0];
        if (poi && metersBetween(poi, point) < 90) {
          if (poi.kind === "school") onSchool?.(poi);
          else onPoi?.(poi);
        }
        onRoad?.(point);
        onTap?.(point);
      }}
      onWheel={(event) => {
        event.preventDefault();
        cam.current.zoom = Math.max(0.42, Math.min(3.6, cam.current.zoom * (event.deltaY > 0 ? 0.9 : 1.1)));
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
    : 50;
  if (value >= 62) return "rgba(34, 197, 94, 0.28)";
  if (value >= 48) return "rgba(234, 179, 8, 0.28)";
  return "rgba(239, 68, 68, 0.30)";
}

export function lotSoil(map: UrbanMap, lat: number, lng: number) {
  return soilAt(map, lat, lng);
}
