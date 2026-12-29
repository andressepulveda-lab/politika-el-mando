import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import type { EmergencyCrisis, EmergencyPlan, GameState } from "../types";
import { nearestSector, soilAt, type CityLayer, type CityState } from "../game/citySim";
import { isDrivable, metersBetween, type UrbanBuilding, type UrbanMap } from "../game/osmUrban";

export interface CityHandle {
  capture: () => string | null;
}

interface Camera {
  x: number;
  y: number;
  zoom: number;
}

interface DrawBuilding {
  id: string;
  lat: number;
  lng: number;
  w: number;
  d: number;
  h: number;
  use: UrbanBuilding["use"];
  roof: boolean;
}

function hash(text: string) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function centroid(coords: [number, number][]) {
  const n = Math.max(1, coords.length);
  return {
    lng: coords.reduce((s, p) => s + p[0], 0) / n,
    lat: coords.reduce((s, p) => s + p[1], 0) / n,
  };
}

function footprint(coords: [number, number][], centerLat: number) {
  const kx = 111320 * Math.cos((centerLat * Math.PI) / 180);
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const [lng, lat] of coords) {
    const x = lng * kx;
    const y = lat * 110540;
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
  }
  return { w: Math.max(6, maxX - minX), d: Math.max(6, maxY - minY) };
}

function buildingsFor(map: UrbanMap, city: CityState | null | undefined): DrawBuilding[] {
  const out: DrawBuilding[] = [];
  if (!map.buildingsApprox && map.buildings.length >= 36) {
    for (const building of map.buildings) {
      const c = centroid(building.coords);
      const size = footprint(building.coords, map.center.lat);
      const sector = city ? nearestSector(city, c.lat, c.lng) : null;
      const levelBoost = sector ? sector.level : 1;
      out.push({
        id: building.id,
        lat: c.lat,
        lng: c.lng,
        w: Math.min(28, size.w),
        d: Math.min(28, size.d),
        h: 6 + building.levels * 3 + levelBoost,
        use: building.use,
        roof: building.use === "residential" || building.use === "church",
      });
    }
    return out;
  }
  let n = hash(map.divipola);
  const next = () => {
    n ^= n << 13;
    n ^= n >>> 17;
    n ^= n << 5;
    return (n >>> 0) / 4294967296;
  };
  for (const block of map.blocks) {
    const count = 2 + Math.floor(next() * 3);
    for (let i = 0; i < count; i++) {
      const sector = city ? nearestSector(city, block.lat, block.lng) : null;
      out.push({
        id: `${block.id}-${i}`,
        lat: block.lat + (next() - 0.5) * 0.00018,
        lng: block.lng + (next() - 0.5) * 0.00018,
        w: 8 + next() * 8,
        d: 8 + next() * 8,
        h: 7 + (sector?.level ?? 1) * 3 + next() * 4,
        use: next() > 0.82 ? "commercial" : "residential",
        roof: true,
      });
    }
  }
  return out;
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
  onTap,
  onRoad,
  onSchool,
  onPoi,
}, ref) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const cam = useRef<Camera>({ x: 0, y: 0, zoom: 2.35 });
  const fitRef = useRef(1);
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<number | null>(null);
  const tick = useRef(0);
  const fpsRef = useRef(0);
  const buildingsRef = useRef<DrawBuilding[]>([]);
  const gameRef = useRef(game);
  const cityRef = useRef(city);
  gameRef.current = game;
  cityRef.current = city;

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
  }));

  useEffect(() => {
    buildingsRef.current = buildingsFor(map, city);
  }, [map, city]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let frame = 0;
    let last = performance.now();
    let frames = 0;
    let fpsAt = last;
    let snap: ImageData | null = null;
    let snapKey = "";
    let snapDpr = 1;

    const project = (lat: number, lng: number) => {
      const kx = 111320 * Math.cos((map.center.lat * Math.PI) / 180);
      const x = (lng - map.center.lng) * kx;
      const y = (lat - map.center.lat) * 110540;
      const s = fitRef.current;
      return { x: (x - y) * 0.86 * s, y: (x + y) * 0.5 * s };
    };

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = rect.width < 520 ? 1 : Math.min(1.5, window.devicePixelRatio || 1);
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      snap = null;
      snapKey = "";
      snapDpr = dpr;
      const span = Math.max(900, map.radiusM * 2.05);
      fitRef.current = Math.min(rect.width || 1, rect.height || 1) / span;
    };
    resize();

    const built = map.buildings.length >= 12 ? map.buildings : [];
    const focus = focusRisk && crisis
      ? { lat: crisis.riskLat, lng: crisis.riskLng }
      : built.length
        ? {
            lat: built.reduce((sum, item) => sum + item.coords.reduce((s, p) => s + p[1], 0) / item.coords.length, 0) / built.length,
            lng: built.reduce((sum, item) => sum + item.coords.reduce((s, p) => s + p[0], 0) / item.coords.length, 0) / built.length,
          }
        : map.pois.find((poi) => poi.kind === "square") ?? map.center;
    const fp = project(focus.lat, focus.lng);
    cam.current.x = -fp.x * cam.current.zoom;
    cam.current.y = -fp.y * cam.current.zoom;
    if (focusRisk && crisis) cam.current.zoom = 2.1;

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
      const hour = night ? 21 : 8 + ((tick.current / 18000) % 12);
      const dark = night || hour >= 18.2 || hour < 6.2;
      const cityNow = cityRef.current;
      const key = `${cam.current.x.toFixed(1)}|${cam.current.y.toFixed(1)}|${cam.current.zoom.toFixed(2)}|${dark ? 1 : 0}|${layer}|${w}|${h}|${cityNow?.tickedQuarter ?? 0}|${cityNow?.works.map((item) => item.stage).join(",") ?? ""}|${cityNow?.sectors.map((item) => `${item.houses}.${item.potholes}.${item.closed}`).join(",") ?? ""}`;
      const reuse = Boolean(snap && snapKey === key);
      const viewPad = 80;
      const visible = (x: number, y: number) => {
        const sx = x * cam.current.zoom + w / 2 + cam.current.x;
        const sy = y * cam.current.zoom + h / 2 + cam.current.y;
        return sx > -viewPad && sy > -viewPad && sx < w + viewPad && sy < h + viewPad;
      };
      const flood = Boolean(crisis && (crisis.kind === "inundacion" || routeCut)) || rain;
      const zoom = cam.current.zoom;
      const detail = zoom >= 0.85;
      if (reuse && snap) {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.putImageData(snap, 0, 0);
        ctx.setTransform(snapDpr, 0, 0, snapDpr, 0, 0);
      } else {
      ctx.fillStyle = dark ? "#1c2834" : "#8fbc6a";
      ctx.fillRect(0, 0, w, h);
      ctx.save();
      ctx.translate(w / 2 + cam.current.x, h / 2 + cam.current.y);
      ctx.scale(cam.current.zoom, cam.current.zoom);

      for (const land of map.landuses) {
        if (map.buildings.length > 280 && land.kind !== "park") continue;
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
        ctx.fillStyle = land.kind === "park" ? "rgba(74, 140, 62, 0.55)" : land.kind === "farmland" ? "rgba(196, 168, 74, 0.35)" : land.kind === "industrial" ? "rgba(120, 113, 108, 0.28)" : land.kind === "commercial" ? "rgba(214, 164, 92, 0.28)" : "rgba(232, 196, 140, 0.18)";
        ctx.fill();
      }

      if (layer !== "ciudad" && city) {
        for (const sector of city.sectors) {
          const p = project(sector.lat, sector.lng);
          const tone = layerTone(layer, sector, gameRef.current ?? null);
          ctx.fillStyle = tone;
          ctx.beginPath();
          ctx.ellipse(p.x, p.y, 54, 28, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      for (const water of map.waters) {
        if (water.coords.length < 2) continue;
        ctx.beginPath();
        water.coords.forEach(([lng, lat], i) => {
          const p = project(lat, lng);
          const wave = Math.sin(tick.current / 280 + i) * (flood ? 2.2 : 1.1);
          if (i === 0) ctx.moveTo(p.x, p.y + wave);
          else ctx.lineTo(p.x, p.y + wave);
        });
        ctx.strokeStyle = dark ? "#1d4e89" : "#3b82c4";
        ctx.lineWidth = flood ? 7 : water.waterway === "river" ? 5 : 3;
        ctx.stroke();
      }

      const ranks: Record<string, number> = { trunk: 5.2, primary: 4.4, secondary: 3.6, tertiary: 2.8, residential: 2.1 };
      for (const road of map.roads) {
        if (!isDrivable(road.highway) || road.coords.length < 2) continue;
        const mid = road.coords[Math.floor(road.coords.length / 2)];
        const mp = project(mid[1], mid[0]);
        if (!visible(mp.x, mp.y)) continue;
        ctx.beginPath();
        road.coords.forEach(([lng, lat], i) => {
          const p = project(lat, lng);
          if (i === 0) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
        });
        ctx.strokeStyle = road.bridge ? "#d6a15c" : dark ? "#c4b48a" : "#e7d3a1";
        ctx.lineWidth = ranks[road.highway] ?? 1.8;
        ctx.stroke();
      }

      if (crisis && (crisis.kind === "inundacion" || routeCut)) {
        const p = project(crisis.riskLat, crisis.riskLng);
        ctx.fillStyle = "rgba(37, 99, 235, 0.38)";
        ctx.beginPath();
        ctx.ellipse(p.x, p.y + 6, 62, 28, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#ef4444";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(p.x - 16, p.y - 8);
        ctx.lineTo(p.x + 16, p.y + 8);
        ctx.stroke();
        ctx.setLineDash([6, 5]);
        ctx.strokeStyle = "#facc15";
        ctx.beginPath();
        ctx.moveTo(p.x - 40, p.y + 18);
        ctx.quadraticCurveTo(p.x, p.y + 46, p.x + 48, p.y + 10);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = "#fff7ed";
        ctx.font = "10px IBM Plex Sans, sans-serif";
        ctx.fillText("Cierre", p.x + 12, p.y - 8);
        ctx.fillText("Desvío", p.x + 28, p.y + 28);
      }

      const buildings = buildingsRef.current;
      const ordered = detail ? buildings : buildings.filter((_, i) => i % 2 === 0);
      const drawn: DrawBuilding[] = [];
      for (const building of ordered) {
        const p = project(building.lat, building.lng);
        if (!visible(p.x, p.y)) continue;
        drawn.push(building);
        if (drawn.length > (w < 520 ? 150 : detail ? 420 : 180)) break;
      }
      drawn.sort((a, b) => (a.lat + a.lng) - (b.lat + b.lng));
      for (const building of drawn) {
        const p = project(building.lat, building.lng);
        const dense = map.buildings.length > 280;
        const hw = Math.max(dense ? 1.8 : 3.4, building.w * fitRef.current * 0.72);
        const hd = Math.max(dense ? 1.4 : 2.6, building.d * fitRef.current * 0.52);
        const hh = Math.max(dense ? 4.2 : 8, building.h * fitRef.current * 1.8);
        const wall = building.use === "commercial" ? "#e7c9a0" : building.use === "industrial" ? "#c4b5a5" : building.use === "church" ? "#f3e6c8" : "#f0d7b0";
        ctx.fillStyle = shade(wall, dark ? 0.72 : 0.86);
        ctx.beginPath();
        ctx.moveTo(p.x - hw, p.y);
        ctx.lineTo(p.x, p.y + hd);
        ctx.lineTo(p.x, p.y + hd - hh);
        ctx.lineTo(p.x - hw, p.y - hh);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = shade(wall, dark ? 0.58 : 0.74);
        ctx.beginPath();
        ctx.moveTo(p.x + hw, p.y);
        ctx.lineTo(p.x, p.y + hd);
        ctx.lineTo(p.x, p.y + hd - hh);
        ctx.lineTo(p.x + hw, p.y - hh);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = building.roof ? (dark ? "#7f3b2e" : "#c4654a") : "#d6d3d1";
        ctx.beginPath();
        ctx.moveTo(p.x, p.y - hh - hd * 0.35);
        ctx.lineTo(p.x + hw, p.y - hh);
        ctx.lineTo(p.x, p.y - hh + hd);
        ctx.lineTo(p.x - hw, p.y - hh);
        ctx.closePath();
        ctx.fill();
        if (dark && detail) {
          ctx.fillStyle = "rgba(250, 204, 21, 0.85)";
          ctx.fillRect(p.x - 1.5, p.y - hh * 0.45, 2.2, 2.2);
        }
      }

      if (city) {
        for (const sector of city.sectors) {
          const p = project(sector.lat, sector.lng);
          if (!visible(p.x, p.y)) continue;
          for (let i = 0; i < Math.min(4, sector.houses - 3); i++) {
            const q = project(sector.lat + i * 0.00012, sector.lng - i * 0.0001);
            ctx.fillStyle = "#f6e7c1";
            ctx.fillRect(q.x, q.y - 8, 7, 6);
            ctx.fillStyle = "#c4654a";
            ctx.fillRect(q.x, q.y - 11, 7, 3);
          }
          for (let i = 0; i < sector.closed; i++) {
            const q = project(sector.lat - 0.00015 * i, sector.lng + 0.00012);
            ctx.fillStyle = "#57534e";
            ctx.fillRect(q.x, q.y, 8, 5);
          }
          for (let i = 0; i < Math.min(3, sector.trash); i++) {
            const q = project(sector.lat + 0.0002, sector.lng + i * 0.00008);
            ctx.fillStyle = "#78716c";
            ctx.fillRect(q.x, q.y, 3, 2);
          }
          for (let i = 0; i < Math.min(3, sector.potholes); i++) {
            const q = project(sector.lat - 0.00008, sector.lng - i * 0.0001);
            ctx.fillStyle = "#44403c";
            ctx.beginPath();
            ctx.ellipse(q.x, q.y, 3, 1.6, 0, 0, Math.PI * 2);
            ctx.fill();
          }
          for (let i = 0; i < Math.min(3, sector.informal); i++) {
            const q = project(sector.lat + 0.00028, sector.lng - i * 0.00014);
            ctx.fillStyle = "#a8a29e";
            ctx.fillRect(q.x, q.y - 4, 6, 4);
          }
          if (zoom >= 2.8) {
            ctx.fillStyle = dark ? "#fde68a" : "#3f2a1d";
            ctx.font = "10px IBM Plex Sans, sans-serif";
            ctx.fillText(sector.approx ? `${sector.name} · aprox.` : sector.name, p.x + 8, p.y - 10);
          }
        }
        for (const work of city.works) {
          const p = project(work.lat, work.lng);
          if (!visible(p.x, p.y)) continue;
          ctx.strokeStyle = work.stage === "parada" ? "#ef4444" : "#eab308";
          ctx.strokeRect(p.x - 10, p.y - 16, 20, 16);
          if (work.stage === "maquinaria" || work.stage === "estructura") {
            ctx.fillStyle = "#a8a29e";
            ctx.fillRect(p.x - 4, p.y - 22, 8, 6);
            ctx.fillStyle = "rgba(120, 113, 108, 0.45)";
            ctx.beginPath();
            ctx.arc(p.x + 8, p.y - 26 - (tick.current / 80) % 8, 4, 0, Math.PI * 2);
            ctx.fill();
          }
          if (work.stage === "estructura") {
            ctx.fillStyle = "#d6d3d1";
            ctx.fillRect(p.x - 6, p.y - 28, 12, 12);
          }
          if (work.stage === "apertura") {
            ctx.fillStyle = "#f0d7b0";
            ctx.fillRect(p.x - 7, p.y - 24, 14, 14);
            ctx.fillStyle = "#c4654a";
            ctx.fillRect(p.x - 7, p.y - 28, 14, 4);
          }
          ctx.fillStyle = "#fff7ed";
          ctx.font = "9px IBM Plex Sans, sans-serif";
          ctx.fillText(work.stage === "parada" ? "Obra parada" : work.stage, p.x + 12, p.y - 8);
        }
      }

      const parks = map.landuses.filter((land) => land.kind === "park").slice(0, 12);
      for (const park of parks) {
        const c = centroid(park.coords);
        const p = project(c.lat, c.lng);
        if (!visible(p.x, p.y)) continue;
        for (let i = 0; i < 4; i++) {
          ctx.fillStyle = "#3f7d3a";
          ctx.beginPath();
          ctx.arc(p.x + i * 5 - 8, p.y - 4, 3.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
      snap = ctx.getImageData(0, 0, canvas.width, canvas.height);
      snapKey = key;
      }

      ctx.save();
      ctx.translate(w / 2 + cam.current.x, h / 2 + cam.current.y);
      ctx.scale(cam.current.zoom, cam.current.zoom);
      const roads = map.roads.filter((road) => isDrivable(road.highway) && road.coords.length > 2);
      const jam = (city?.sectors ?? []).some((sector) => sector.potholes > 0) || Boolean(crisis);
      const fleet = Math.min(roads.length, detail ? 16 : 8);
      for (let idx = 0; idx < fleet; idx++) {
        const road = roads[idx];
        const span = road.coords.length - 1;
        const slow = jam && idx % 3 === 0 ? 0.35 : 1;
        const t = ((tick.current / 2200) * slow * (0.45 + (idx % 4) * 0.08) + idx * 0.11) % 1;
        const i = Math.min(span - 1, Math.floor(t * span));
        const a = road.coords[i];
        const b = road.coords[i + 1];
        if (!a || !b) continue;
        const lat = a[1] + (b[1] - a[1]) * ((t * span) % 1);
        const lng = a[0] + (b[0] - a[0]) * ((t * span) % 1);
        const p = project(lat, lng);
        if (!visible(p.x, p.y)) continue;
        ctx.fillStyle = idx % 5 === 0 ? "#f8fafc" : idx % 5 === 1 ? "#f59e0b" : "#38bdf8";
        const bus = idx % 5 === 0;
        ctx.fillRect(p.x - (bus ? 4 : 2), p.y - 1.5, bus ? 9 : 5, bus ? 4 : 3);
      }

      const plaza = map.pois.find((poi) => poi.kind === "square") ?? { lat: map.center.lat, lng: map.center.lng };
      const crowd = gameRef.current?.mood === "paro" || crisis?.kind === "paro" ? 14 : 6;
      for (let i = 0; i < crowd; i++) {
        const ang = (i / crowd) * Math.PI * 2 + tick.current / 4000;
        const p = project(plaza.lat + Math.sin(ang) * 0.00018, plaza.lng + Math.cos(ang) * 0.00018);
        ctx.fillStyle = "#7c2d12";
        ctx.fillRect(p.x, p.y - 4, 2, 4);
      }

      if (crisis) {
        const road = roads[0];
        if (road) {
          const a = road.coords[0];
          const p = project(a[1], a[0]);
          ctx.fillStyle = crisis.kind === "inundacion" ? "#ef4444" : "#1d4ed8";
          ctx.fillRect(p.x, p.y, 8, 4);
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
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.setLineDash([]);
        const t = paused ? 0.35 : (tick.current / 2400) % 1;
        const i = Math.min(plan.route.length - 2, Math.floor(t * (plan.route.length - 1)));
        const a = plan.route[i];
        const b = plan.route[i + 1];
        if (a && b) {
          const p = project((a.lat + b.lat) / 2, (a.lng + b.lng) / 2);
          ctx.fillStyle = "#ef4444";
          ctx.fillRect(p.x - 4, p.y - 3, 9, 5);
        }
      }

      const labeled: { x: number; y: number }[] = [];
      const pois = [...map.pois].sort((a, b) => {
        const rank = (kind: string) => kind === "church" || kind === "square" ? 0 : kind === "hospital" ? 1 : kind === "school" ? 2 : 3;
        return rank(a.kind) - rank(b.kind);
      });
      for (const poi of pois) {
        if (poi.kind !== "school" && poi.kind !== "hospital" && poi.kind !== "clinic" && poi.kind !== "church" && poi.kind !== "square") continue;
        const p = project(poi.lat, poi.lng);
        if (!visible(p.x, p.y)) continue;
        if (poi.kind === "church") {
          ctx.fillStyle = "#f8f1de";
          ctx.fillRect(p.x - 5, p.y - 16, 10, 16);
          ctx.fillStyle = "#c4654a";
          ctx.beginPath();
          ctx.moveTo(p.x, p.y - 24);
          ctx.lineTo(p.x + 7, p.y - 16);
          ctx.lineTo(p.x - 7, p.y - 16);
          ctx.fill();
        } else if (poi.kind === "square") {
          ctx.fillStyle = "#e7e5e4";
          ctx.fillRect(p.x - 10, p.y - 6, 20, 12);
        } else {
          ctx.fillStyle = poi.kind === "school" ? "#86efac" : "#fca5a5";
          ctx.fillRect(p.x - 4, p.y - 4, 8, 8);
        }
        const wantsLabel = poi.kind === "church" || poi.kind === "square" || poi.kind === "hospital" || poi.kind === "school";
        const crowded = labeled.some((item) => Math.hypot(item.x - p.x, item.y - p.y) < 46);
        if (wantsLabel && !crowded && labeled.length < 5) {
          labeled.push(p);
          ctx.fillStyle = dark ? "#fde68a" : "#1c1917";
          ctx.font = "10px IBM Plex Sans, sans-serif";
          ctx.fillText(poi.name.slice(0, 22), p.x + 8, p.y - 8);
        }
      }

      if (crisis) {
        const p = project(crisis.riskLat, crisis.riskLng);
        ctx.fillStyle = "#ef4444";
        ctx.beginPath();
        ctx.moveTo(p.x, p.y - 16);
        ctx.lineTo(p.x + 7, p.y - 4);
        ctx.lineTo(p.x, p.y);
        ctx.lineTo(p.x - 7, p.y - 4);
        ctx.closePath();
        ctx.fill();
      }

      if (cofinanced) {
        const p = project(map.center.lat, map.center.lng);
        ctx.fillStyle = "#eab308";
        ctx.fillRect(p.x - 6, p.y - 18, 12, 12);
        ctx.fillStyle = "#0f1724";
        ctx.font = "10px IBM Plex Sans, sans-serif";
        ctx.fillText("Obra cofinanciada", p.x + 10, p.y - 10);
      }

      ctx.restore();

      if (rain || flood) {
        ctx.strokeStyle = "rgba(186, 230, 253, 0.5)";
        ctx.lineWidth = 1;
        for (let i = 0; i < 48; i++) {
          const x = (i * 47 + tick.current * 0.22) % w;
          const y = (i * 89 + tick.current * 0.58) % h;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x - 3, y + 9);
          ctx.stroke();
        }
      }

      ctx.fillStyle = "rgba(15, 23, 36, 0.72)";
      ctx.fillRect(8, 8, 74, 18);
      ctx.fillStyle = "#eab308";
      ctx.font = "11px IBM Plex Sans, sans-serif";
      ctx.fillText(`${fpsRef.current || "…"} fps`, 14, 21);

      frame = window.requestAnimationFrame(draw);
    };
    frame = window.requestAnimationFrame(draw);
    const onResize = () => resize();
    window.addEventListener("resize", onResize);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("resize", onResize);
    };
  }, [map, city, night, rain, paused, layer, crisis, plan, routeCut, focusRisk, readOnly, cofinanced]);

  function toLatLng(clientX: number, clientY: number) {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const sx = clientX - rect.left - rect.width / 2 - cam.current.x;
    const sy = clientY - rect.top - rect.height / 2 - cam.current.y;
    const s = fitRef.current || 1;
    const x = sx / cam.current.zoom / s;
    const y = sy / cam.current.zoom / s;
    const wx = y + x / 1.72;
    const wy = y - x / 1.72;
    const lat = map.center.lat + wy / 110540;
    const lng = map.center.lng + wx / (111320 * Math.cos((map.center.lat * Math.PI) / 180));
    return { lat, lng };
  }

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
          cam.current.zoom = Math.max(0.55, Math.min(2.8, cam.current.zoom * (dist / pinch.current)));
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
        const point = toLatLng(event.clientX, event.clientY);
        if (!point) return;
        const poi = [...map.pois].sort((a, b) => metersBetween(a, point) - metersBetween(b, point))[0];
        if (poi && metersBetween(poi, point) < 90) {
          cam.current.zoom = Math.min(2.4, cam.current.zoom + 0.15);
          if (poi.kind === "school") onSchool?.(poi);
          else onPoi?.(poi);
        }
        onRoad?.(point);
        onTap?.(point);
      }}
      onWheel={(event) => {
        event.preventDefault();
        cam.current.zoom = Math.max(0.55, Math.min(2.8, cam.current.zoom + (event.deltaY > 0 ? -0.08 : 0.08)));
      }}
    />
  );
});

function shade(hex: string, amount: number) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.round(((n >> 16) & 255) * amount);
  const g = Math.round(((n >> 8) & 255) * amount);
  const b = Math.round((n & 255) * amount);
  return `rgb(${r}, ${g}, ${b})`;
}

function layerTone(layer: CityLayer, sector: { approval: number; potholes: number; informal: number }, game: GameState | null) {
  const value = layer === "aprobacion" ? sector.approval
    : layer === "trafico" ? 70 - sector.potholes * 8
    : layer === "riesgo" ? 40 + sector.informal * 10
    : layer === "agua" ? game?.indicators.agua ?? 50
    : layer === "salud" ? game?.indicators.salud ?? 50
    : layer === "educacion" ? game?.indicators.educacion ?? 50
    : layer === "seguridad" ? game?.indicators.seguridad ?? 50
    : layer === "energia" ? game?.indicators.ambiente ?? 50
    : layer === "suelo" ? 60
    : 50;
  if (value >= 62) return "rgba(34, 197, 94, 0.28)";
  if (value >= 48) return "rgba(234, 179, 8, 0.28)";
  return "rgba(239, 68, 68, 0.30)";
}

export function lotSoil(map: UrbanMap, lat: number, lng: number) {
  return soilAt(map, lat, lng);
}
