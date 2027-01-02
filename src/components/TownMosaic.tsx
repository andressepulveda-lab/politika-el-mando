import { useEffect, useRef, useState } from "react";
import { loadTerritory } from "../data";
import { climateFor, drawPainted, loadPaint, type Climate, type PaintPack } from "../game/cityPaint";
import { LANDMARKS } from "../game/cityLandmarks";
import { isDrivable, loadUrbanMap, type UrbanMap } from "../game/osmUrban";
import { IGAC_CREDIT, IGAC_NOTE, igacComplement, loadIgac, type IgacDraw, type IgacPack } from "../game/igac";
import { makeProjector, pointInMap, pointInRing, unionBbox, type MuniMap } from "../game/territorio";

const FILL: Record<Climate, string> = {
  caliente: "#c4843a",
  montana: "#4f7a52",
  costa: "#d2a24a",
  pacifico: "#3f6d58",
  llano: "#c4a04a",
};

const DEPT_FILL = ["#c4843a", "#4f7a52", "#d2a24a", "#3f6d58", "#c4a04a", "#b56a45", "#6d8a4e", "#a9783c"];
const ISLANDS = new Set(["88001", "88564"]);
const MIN_ZOOM = 0.62;
const MAX_ZOOM = 1400;
const ENTER_ZOOM = 9;
const DEPT_ZOOM = 2.4;
const ROAD_M: Record<string, number> = {
  motorway: 16,
  trunk: 14,
  primary: 12,
  secondary: 10,
  tertiary: 8.5,
  residential: 6.2,
  unclassified: 6,
  living_street: 5.4,
  service: 4.2,
};

export type MapVista = "departamentos" | "municipios";

interface DeptShape {
  id: string;
  name: string;
  rings: [number, number][][];
}

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

function isCapital(id: string) {
  return id.endsWith("001");
}

function labelRank(id: string, selected: boolean, population: number) {
  if (selected) return 1_000_000_000 + population;
  if (isCapital(id)) return 100_000_000 + population;
  return population;
}

function deptName(id: string, name: string) {
  if (id === "11") return "Bogotá D.C.";
  if (id === "88") return "San Andrés";
  return name;
}

function insetBox(width: number, height: number) {
  const w = Math.min(228, Math.max(168, width * 0.28));
  const h = Math.min(132, Math.max(108, height * 0.18));
  return { x: 12, y: 12, w, h };
}

function islandPanes(box: { x: number; y: number; w: number; h: number }) {
  const top = box.y + 22;
  const paneH = box.h - 36;
  const gap = 6;
  const paneW = (box.w - 16 - gap) / 2;
  return {
    "88001": { x: box.x + 8, y: top, w: paneW, h: paneH },
    "88564": { x: box.x + 8 + paneW + gap, y: top, w: paneW, h: paneH },
  };
}

function overlaps(a: Box, b: Box, pad = 3) {
  return a.x < b.x + b.w + pad && a.x + a.w + pad > b.x && a.y < b.y + b.h + pad && a.y + a.h + pad > b.y;
}

function civicName(name: string) {
  return /catedral|bas[ií]lica|iglesia|parroquia|templo/i.test(name);
}

async function loadHitoImages() {
  const files = new Map<string, string>();
  try {
    const res = await fetch("/sprites/hitos/manifest.json");
    if (res.ok) {
      const rows = await res.json() as { divipola?: string; file?: string; name?: string }[];
      for (const row of rows) {
        if (!row.divipola || !row.file) continue;
        const prev = files.get(row.divipola);
        if (!prev) files.set(row.divipola, row.file);
        else if (row.name && civicName(row.name)) files.set(row.divipola, row.file);
      }
    }
  } catch {
    /* el mapa sigue con el sprite genérico si el manifiesto no carga */
  }
  for (const item of LANDMARKS) {
    if (files.has(item.divipola)) continue;
    files.set(item.divipola, item.file);
  }
  const images = new Map<string, HTMLImageElement>();
  await Promise.all([...files].map(([id, file]) => new Promise<void>((resolve) => {
    const image = new Image();
    image.onload = () => {
      if (image.naturalWidth > 0) images.set(id, image);
      resolve();
    };
    image.onerror = () => resolve();
    image.src = `/sprites/hitos/${file}`;
  })));
  return images;
}

function ringsOf(geometry: { type: string; coordinates: unknown }): [number, number][][] {
  if (geometry.type === "Polygon") {
    const rings = geometry.coordinates as [number, number][][];
    return rings[0] ? [rings[0]] : [];
  }
  if (geometry.type === "MultiPolygon") {
    return (geometry.coordinates as [number, number][][][]).map((poly) => poly[0]).filter(Boolean);
  }
  return [];
}

function ringBox(rings: [number, number][][]): [number, number, number, number] {
  let minLng = 180;
  let minLat = 90;
  let maxLng = -180;
  let maxLat = -90;
  for (const ring of rings) {
    for (const [lng, lat] of ring) {
      minLng = Math.min(minLng, lng);
      minLat = Math.min(minLat, lat);
      maxLng = Math.max(maxLng, lng);
      maxLat = Math.max(maxLat, lat);
    }
  }
  return [minLng, minLat, maxLng, maxLat];
}

function ringCentroid(ring: [number, number][]): [number, number] {
  let x = 0;
  let y = 0;
  const n = Math.max(1, ring.length - 1);
  for (let i = 0; i < n; i++) {
    x += ring[i][0];
    y += ring[i][1];
  }
  return [x / n, y / n];
}

function clampZoom(zoom: number) {
  return Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, zoom));
}

export function TownMosaic({
  maps,
  selected,
  nation,
  vista = "municipios",
  seed = 1,
  population,
  onSelect,
  onVista,
}: {
  maps: [string, MuniMap][];
  selected: string | null;
  nation: boolean;
  vista?: MapVista;
  seed?: number;
  population?: Record<string, number>;
  onSelect: (id: string) => void;
  onVista?: (vista: MapVista) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const packs = useRef<Partial<Record<Climate, PaintPack>>>({});
  const view = useRef({ x: 0, y: 0, zoom: 1 });
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ dist: number; x: number; y: number } | null>(null);
  const focusDept = useRef<string | null>(null);
  const offerId = useRef<string | null>(null);
  const namesRef = useRef(new Map<string, string>());
  const urbanRef = useRef(new Map<string, UrbanMap>());
  const urbanWait = useRef(new Set<string>());
  const igacRef = useRef(new Map<string, IgacPack>());
  const igacDraw = useRef(new Map<string, IgacDraw>());
  const igacWait = useRef(new Set<string>());
  const hitosRef = useRef(new Map<string, HTMLImageElement>());
  const hitsRef = useRef<{ id: string; x: number; y: number; r: number }[]>([]);
  const fpsRef = useRef({ frames: 0, at: 0, value: 0 });
  const [ready, setReady] = useState(0);
  const [departments, setDepartments] = useState<DeptShape[]>([]);
  const [offer, setOffer] = useState<{ id: string; name: string } | null>(null);
  const [focusLabel, setFocusLabel] = useState<string | null>(null);

  useEffect(() => {
    let cancel = false;
    const climates: Climate[] = ["caliente", "montana", "costa", "pacifico", "llano"];
    Promise.all(climates.map((climate) => loadPaint(climate).then((pack) => {
      packs.current[climate] = pack;
    }))).then(() => {
      if (!cancel) setReady((value) => value + 1);
    }).catch(() => undefined);
    return () => {
      cancel = true;
    };
  }, []);

  useEffect(() => {
    let cancel = false;
    void loadHitoImages().then((images) => {
      if (cancel) return;
      hitosRef.current = images;
      setReady((value) => value + 1);
    });
    return () => {
      cancel = true;
    };
  }, []);

  useEffect(() => {
    if (!nation) return;
    let cancel = false;
    fetch("/data/play/geo-departments.json")
      .then((res) => res.json())
      .then((geo: { features: { properties: { id?: string; name: string }; geometry: { type: string; coordinates: unknown } }[] }) => {
        if (cancel) return;
        setDepartments(geo.features.flatMap((feature) => {
          const id = feature.properties.id;
          if (!id) return [];
          return [{ id, name: deptName(id, feature.properties.name), rings: ringsOf(feature.geometry) }];
        }));
      })
      .catch(() => undefined);
    return () => {
      cancel = true;
    };
  }, [nation]);

  useEffect(() => {
    focusDept.current = null;
    setFocusLabel(null);
    offerId.current = null;
    setOffer(null);
    view.current = { x: 0, y: 0, zoom: 1 };
  }, [vista, maps, nation]);

  const zoomAt = (clientX: number, clientY: number, factor: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    const next = clampZoom(view.current.zoom * factor);
    const scale = next / view.current.zoom;
    view.current.x = x - (x - view.current.x) * scale;
    view.current.y = y - (y - view.current.y) * scale;
    view.current.zoom = next;
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || maps.length === 0) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let frame = 0;
    const width = 720;
    const height = nation ? 760 : 560;
    const names = new Map(maps.map(([id, map]) => [id, map.nombre]));
    namesRef.current = names;

    const draw = (now: number) => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(1.5, window.devicePixelRatio || 1);
      if (canvas.width !== Math.floor(rect.width * dpr) || canvas.height !== Math.floor(rect.height * dpr)) {
        canvas.width = Math.max(1, Math.floor(rect.width * dpr));
        canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      canvas.dataset.zoom = view.current.zoom.toFixed(2);
      canvas.dataset.minzoom = String(MIN_ZOOM);
      canvas.dataset.maxzoom = String(MAX_ZOOM);
      canvas.dataset.vista = nation && vista === "departamentos" && !focusDept.current ? "departamentos" : "municipios";
      canvas.dataset.focus = focusDept.current ?? "";
      ctx.clearRect(0, 0, rect.width, rect.height);
      const sky = ctx.createLinearGradient(0, 0, 0, rect.height);
      sky.addColorStop(0, "#f6d7a2");
      sky.addColorStop(0.42, "#e0a15a");
      sky.addColorStop(1, "#6d7d45");
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, rect.width, rect.height);

      const focused = focusDept.current;
      const deptView = nation && vista === "departamentos" && !focused;
      const islandFocus = focused === "88";
      const scoped = focused
        ? maps.filter(([id]) => id.startsWith(focused))
        : maps;
      const land = nation && !islandFocus ? scoped.filter(([id]) => !ISLANDS.has(id)) : scoped;
      const islands = nation && !focused ? maps.filter(([id]) => ISLANDS.has(id)) : [];
      const bboxMaps = land.length ? land : scoped;
      const bbox = unionBbox(bboxMaps.map(([, map]) => map));
      const project = makeProjector(bbox, width, height, 28);
      const sx = (rect.width / width) * view.current.zoom;
      const sy = (rect.height / height) * view.current.zoom;
      const zoom = view.current.zoom;
      const mpp = (project.kmPerPx * 1000) / Math.max(0.001, sx);
      const fps = fpsRef.current;
      fps.frames += 1;
      if (!fps.at) fps.at = now;
      if (now - fps.at >= 500) {
        fps.value = Math.round((fps.frames * 1000) / (now - fps.at));
        fps.frames = 0;
        fps.at = now;
      }
      const centerGeo = () => {
        const cx = (rect.width / 2 - view.current.x) / sx;
        const cy = (rect.height / 2 - view.current.y) / sy;
        const midLat = (bbox[1] + bbox[3]) / 2;
        const kx = Math.max(0.2, Math.cos((midLat * Math.PI) / 180));
        const spanX = Math.max(0.0001, (bbox[2] - bbox[0]) * kx);
        const spanY = Math.max(0.0001, bbox[3] - bbox[1]);
        const ox = (width - spanX * project.scale) / 2;
        const oy = (height - spanY * project.scale) / 2;
        return {
          lng: bbox[0] + (cx - ox) / (kx * project.scale),
          lat: bbox[3] - (cy - oy) / project.scale,
        };
      };
      const mid = centerGeo();
      canvas.dataset.mpp = mpp.toFixed(1);
      canvas.dataset.mid = `${mid.lng.toFixed(4)},${mid.lat.toFixed(4)}`;
      canvas.dataset.fps = String(fps.value || "");
      const showDepartments = deptView && zoom < DEPT_ZOOM;
      const deptScope = !nation || Boolean(focused) || zoom >= DEPT_ZOOM;

      const onScreen = (box: [number, number, number, number]) => {
        const corners = [
          project.xy(box[0], box[1]),
          project.xy(box[0], box[3]),
          project.xy(box[2], box[1]),
          project.xy(box[2], box[3]),
        ];
        let minX = Infinity;
        let maxX = -Infinity;
        let minY = Infinity;
        let maxY = -Infinity;
        for (const [x, y] of corners) {
          const px = x * sx + view.current.x;
          const py = y * sy + view.current.y;
          minX = Math.min(minX, px);
          maxX = Math.max(maxX, px);
          minY = Math.min(minY, py);
          maxY = Math.max(maxY, py);
        }
        return maxX >= -24 && minX <= rect.width + 24 && maxY >= -24 && minY <= rect.height + 24;
      };

      const paintRing = (
        rings: [number, number][][],
        xy: (lng: number, lat: number) => [number, number],
        scaleX: number,
        scaleY: number,
      ) => {
        ctx.beginPath();
        for (const ring of rings) {
          ring.forEach(([lng, lat], index) => {
            const [x, y] = xy(lng, lat);
            if (index === 0) ctx.moveTo(x * scaleX, y * scaleY);
            else ctx.lineTo(x * scaleX, y * scaleY);
          });
          ctx.closePath();
        }
      };

      ctx.save();
      ctx.translate(view.current.x, view.current.y);
      if (showDepartments) {
        departments.filter((dept) => dept.id !== "88").forEach((dept, index) => {
          if (!onScreen(ringBox(dept.rings))) return;
          paintRing(dept.rings, project.xy, sx, sy);
          ctx.fillStyle = DEPT_FILL[index % DEPT_FILL.length];
          ctx.globalAlpha = 0.94;
          ctx.fill();
          ctx.globalAlpha = 1;
          ctx.strokeStyle = "rgba(62, 38, 16, 0.72)";
          ctx.lineWidth = 1.1;
          ctx.stroke();
        });
      } else {
        let painted = 0;
        for (const [id, map] of land) {
          if (!onScreen(map.bbox)) continue;
          paintRing(map.rings, project.xy, sx, sy);
          ctx.fillStyle = selected === id || offerId.current === id ? "#f6e2a8" : FILL[climateFor(id)];
          ctx.globalAlpha = selected === id || offerId.current === id ? 0.96 : 0.92;
          ctx.fill();
          ctx.globalAlpha = 1;
          ctx.strokeStyle = selected === id || offerId.current === id ? "#fff7d6" : "rgba(62, 38, 16, 0.62)";
          ctx.lineWidth = selected === id || offerId.current === id ? 1.8 : nation ? 0.6 : 0.9;
          ctx.stroke();
          if (!map.anm) painted += 1;
        }
        canvas.dataset.poligonos = String(land.filter(([, map]) => !map.anm).length);
        canvas.dataset.poligonosPintados = String(painted);
      }

      if (!showDepartments && mpp < 240) {
        const plot = (lng: number, lat: number): [number, number] => {
          const [x, y] = project.xy(lng, lat);
          return [x * sx, y * sy];
        };
        const seen = (px: number, py: number) => {
          const x = px + view.current.x;
          const y = py + view.current.y;
          return x > -80 && y > -80 && x < rect.width + 80 && y < rect.height + 80;
        };
        const near = land
          .filter(([, map]) => !map.anm && onScreen(map.bbox))
          .sort((a, b) => Math.hypot(a[1].lng - mid.lng, a[1].lat - mid.lat) - Math.hypot(b[1].lng - mid.lng, b[1].lat - mid.lat));
        const loadCap = mpp < 70 ? 3 : 1;
        for (const [id, map] of near.slice(0, loadCap)) {
          if (!urbanRef.current.has(id) && !urbanWait.current.has(id)) {
            urbanWait.current.add(id);
            void loadTerritory(id)
              .then((territory) => loadUrbanMap(territory, map, seed))
              .then((urban) => { urbanRef.current.set(id, urban); })
              .catch(() => undefined)
              .finally(() => { urbanWait.current.delete(id); });
          }
          if (!igacRef.current.has(id) && !igacWait.current.has(id)) {
            igacWait.current.add(id);
            void loadIgac(id)
              .then((pack) => { if (pack) igacRef.current.set(id, pack); })
              .catch(() => undefined)
              .finally(() => { igacWait.current.delete(id); });
          }
        }
        const urbanIds = near.map(([id]) => id).filter((id) => urbanRef.current.has(id)).slice(0, mpp < 36 ? 4 : 2);
        canvas.dataset.urban = urbanIds[0] ?? "";
        for (const id of urbanIds) {
          const urban = urbanRef.current.get(id);
          if (!urban) continue;
          if (mpp < 90) {
            for (const water of urban.waters) {
              if (water.coords.length < 2) continue;
              ctx.beginPath();
              water.coords.forEach(([lng, lat], index) => {
                const [px, py] = plot(lng, lat);
                if (index === 0) ctx.moveTo(px, py);
                else ctx.lineTo(px, py);
              });
              ctx.strokeStyle = "rgba(56, 132, 176, 0.85)";
              ctx.lineWidth = Math.max(1.2, 8 / Math.max(1, mpp));
              ctx.stroke();
            }
            const carto = igacRef.current.get(id);
            if (carto) {
              let extra = igacDraw.current.get(id);
              if (!extra) {
                extra = igacComplement(carto, urban.waters, true);
                igacDraw.current.set(id, extra);
              }
              const fill = (rings: [number, number][][], color: string) => {
                for (const ring of rings) {
                  if (ring.length < 4) continue;
                  ctx.beginPath();
                  ring.forEach(([lng, lat], index) => {
                    const [px, py] = plot(lng, lat);
                    if (index === 0) ctx.moveTo(px, py);
                    else ctx.lineTo(px, py);
                  });
                  ctx.closePath();
                  ctx.fillStyle = color;
                  ctx.fill();
                }
              };
              for (const body of extra.agua) fill(body.r, "rgba(47, 134, 181, 0.7)");
              for (const body of extra.doble) fill(body.r, "rgba(61, 142, 184, 0.75)");
              ctx.strokeStyle = "rgba(47, 134, 181, 0.92)";
              ctx.lineWidth = Math.max(1, 6 / Math.max(1, mpp));
              ctx.beginPath();
              for (const drain of extra.drains) {
                if (drain.c.length < 2) continue;
                drain.c.forEach(([lng, lat], index) => {
                  const [px, py] = plot(lng, lat);
                  if (index === 0) ctx.moveTo(px, py);
                  else ctx.lineTo(px, py);
                });
              }
              ctx.stroke();
              canvas.dataset.igac = id;
            }
          }
          const roads = urban.roads.filter((road) => {
            if (mpp > 120) return road.highway === "motorway" || road.highway === "trunk" || road.highway === "primary" || road.highway === "secondary";
            if (mpp > 48) return isDrivable(road.highway) && road.highway !== "service";
            return road.coords.length > 1;
          });
          const roadCap = mpp < 18 ? 900 : mpp < 48 ? 520 : 220;
          for (const road of roads.slice(0, roadCap)) {
            if (road.coords.length < 2) continue;
            const [x0, y0] = plot(road.coords[0][0], road.coords[0][1]);
            const [x1, y1] = plot(road.coords[road.coords.length - 1][0], road.coords[road.coords.length - 1][1]);
            if (!seen(x0, y0) && !seen(x1, y1)) continue;
            ctx.beginPath();
            road.coords.forEach(([lng, lat], index) => {
              const [px, py] = plot(lng, lat);
              if (index === 0) ctx.moveTo(px, py);
              else ctx.lineTo(px, py);
            });
            const widthM = ROAD_M[road.highway] ?? 5.5;
            ctx.strokeStyle = mpp < 14 ? "#6b5340" : "rgba(74, 52, 32, 0.88)";
            ctx.lineWidth = Math.max(mpp < 30 ? 1.1 : 0.8, widthM / Math.max(0.6, mpp));
            ctx.lineCap = "round";
            ctx.lineJoin = "round";
            ctx.stroke();
          }
          if (mpp < 42) {
            const buildings = urban.buildings;
            const cap = mpp < 8 ? 1400 : mpp < 18 ? 900 : 480;
            let drawn = 0;
            for (const building of buildings) {
              if (drawn >= cap || building.coords.length < 3) continue;
              const [px, py] = plot(building.coords[0][0], building.coords[0][1]);
              if (!seen(px, py)) continue;
              ctx.beginPath();
              building.coords.forEach(([lng, lat], index) => {
                const [x, y] = plot(lng, lat);
                if (index === 0) ctx.moveTo(x, y);
                else ctx.lineTo(x, y);
              });
              ctx.closePath();
              ctx.fillStyle = building.use === "church" || building.use === "civic" ? "#f0e2c4" : building.use === "commercial" ? "#e0c48a" : building.use === "industrial" ? "#b7a48c" : "#d08962";
              ctx.fill();
              if (mpp < 10) {
                ctx.strokeStyle = "rgba(62, 38, 16, 0.55)";
                ctx.lineWidth = 0.8;
                ctx.stroke();
              }
              drawn += 1;
            }
          }
        }
      } else {
        canvas.dataset.urban = "";
      }

      const placed: Box[] = [];
      const hits: { id: string; x: number; y: number; r: number }[] = [];
      const size = Math.max(8, Math.min(34, (nation ? 10 : 16) * Math.pow(zoom, 0.55)));
      const font = Math.max(11, Math.min(16, 10 + zoom * 0.35));
      ctx.font = `${font}px IBM Plex Sans, sans-serif`;

      const drawTownIcon = (id: string, px: number, py: number, scale: number) => {
        const hito = hitosRef.current.get(id);
        if (hito && hito.naturalWidth > 0) {
          const h = scale;
          const w = scale * (hito.naturalWidth / Math.max(1, hito.naturalHeight));
          ctx.drawImage(hito, px - w * 0.5, py - h * 0.92, w, h);
          return true;
        }
        const pack = packs.current[climateFor(id)];
        const house = pack?.street[0] ?? pack?.houses[id.charCodeAt(id.length - 1) % Math.max(1, pack?.houses.length ?? 1)];
        if (house) drawPainted(ctx, house, px, py + 2, scale);
        return false;
      };

      const mark = (id: string, lng: number, lat: number, label: string, capital: boolean) => {
        const [x, y] = project.xy(lng, lat);
        const px = x * sx;
        const py = y * sy;
        const screenX = px + view.current.x;
        const screenY = py + view.current.y;
        if (screenX < -40 || screenY < -40 || screenX > rect.width + 40 || screenY > rect.height + 40) return;
        const forced = selected === id || offerId.current === id;
        const hideSprite = mpp < 55 && urbanRef.current.has(id) && zoom > 4;
        let scale = forced ? size * 1.25 : size;
        if (!hideSprite) {
          const steps = [1, 0.82, 0.66, 0.52, 0.4];
          let chosen = scale;
          let sprite: Box = { x: px - chosen * 0.5, y: py - chosen * 0.92, w: chosen, h: chosen };
          let fits = forced || !placed.some((box) => overlaps(sprite, box, 2));
          if (!fits) {
            for (const step of steps) {
              chosen = Math.max(6, scale * step);
              sprite = { x: px - chosen * 0.5, y: py - chosen * 0.92, w: chosen, h: chosen };
              if (!placed.some((box) => overlaps(sprite, box, 1))) {
                fits = true;
                break;
              }
            }
          }
          if (!fits && !capital && !forced && !deptScope) return;
          scale = chosen;
          placed.push(sprite);
          drawTownIcon(id, px, py, scale);
          hits.push({ id, x: screenX, y: screenY - scale * 0.35, r: Math.max(10, scale * 0.62) });
        }
        const showLabel = forced || capital || deptScope || zoom >= (nation ? 2.1 : 1.35) || maps.length <= 12 || mpp < 90;
        if (!showLabel) return;
        const fonts = deptScope ? [font, font - 1, font - 2, 9, 8].filter((value, index, all) => value >= 8 && all.indexOf(value) === index) : [font];
        let labelBox: Box | null = null;
        let usedFont = font;
        for (const nextFont of fonts) {
          ctx.font = `${nextFont}px IBM Plex Sans, sans-serif`;
          const tw = ctx.measureText(label).width;
          const baseY = py - scale - nextFont - 6;
          for (const dy of [0, -nextFont - 4, nextFont + 6, -2 * nextFont - 8, nextFont + 16]) {
            const candidate: Box = { x: px - tw / 2 - 4, y: baseY + dy, w: tw + 8, h: nextFont + 4 };
            if (forced || !placed.some((box) => overlaps(candidate, box, 1))) {
              labelBox = candidate;
              usedFont = nextFont;
              break;
            }
          }
          if (labelBox) break;
        }
        if (!labelBox) {
          if (!deptScope && !forced && !capital) return;
          ctx.font = `8px IBM Plex Sans, sans-serif`;
          const tw = ctx.measureText(label).width;
          labelBox = { x: px - tw / 2 - 4, y: py - scale - 14, w: tw + 8, h: 12 };
          usedFont = 8;
        }
        placed.push(labelBox);
        ctx.font = `${usedFont}px IBM Plex Sans, sans-serif`;
        ctx.fillStyle = "rgba(12, 10, 8, 0.92)";
        ctx.fillRect(labelBox.x, labelBox.y, labelBox.w, labelBox.h);
        ctx.lineJoin = "round";
        ctx.lineWidth = 3;
        ctx.strokeStyle = "rgba(12, 10, 8, 0.95)";
        ctx.strokeText(label, labelBox.x + 4, labelBox.y + usedFont);
        ctx.fillStyle = "#f6f3ea";
        ctx.fillText(label, labelBox.x + 4, labelBox.y + usedFont);
      };

      if (showDepartments) {
        const capitals = departments
          .filter((dept) => dept.id !== "88")
          .map((dept) => {
            const capital = maps.find(([id]) => id === `${dept.id}001`);
            const ring = [...dept.rings].sort((a, b) => b.length - a.length)[0] ?? [];
            const [clng, clat] = ringCentroid(ring);
            const [lng, lat] = capital ? [capital[1].lng, capital[1].lat] : [clng, clat];
            return { dept, lng, lat, clng, clat, capitalId: capital?.[0] ?? `${dept.id}001` };
          })
          .sort((a, b) => b.dept.rings.reduce((sum, ring) => sum + ring.length, 0) - a.dept.rings.reduce((sum, ring) => sum + ring.length, 0));
        for (const item of capitals) mark(item.capitalId, item.lng, item.lat, item.dept.name, true);
        for (const item of capitals) {
          const [x, y] = project.xy(item.clng, item.clat);
          const px = x * sx;
          const py = y * sy;
          const screenX = px + view.current.x;
          const screenY = py + view.current.y;
          if (screenX < -20 || screenY < -20 || screenX > rect.width + 20 || screenY > rect.height + 20) continue;
          const tw = ctx.measureText(item.dept.name).width;
          const labelBox: Box = { x: px - tw / 2 - 6, y: py - font - 4, w: tw + 12, h: font + 6 };
          if (placed.some((box) => overlaps(labelBox, box, 1))) continue;
          placed.push(labelBox);
          ctx.fillStyle = "rgba(12, 10, 8, 0.92)";
          ctx.fillRect(labelBox.x, labelBox.y, labelBox.w, labelBox.h);
          ctx.fillStyle = "#f6f3ea";
          ctx.fillText(item.dept.name, labelBox.x + 6, labelBox.y + font);
        }
        canvas.dataset.poligonos = "";
        canvas.dataset.marcadores = "";
        canvas.dataset.nombres = "";
      } else {
        const towns = land
          .filter(([, map]) => !map.anm)
          .filter(([id]) => {
            if (selected === id || offerId.current === id || isCapital(id) || deptScope) return true;
            return zoom >= 1.55;
          });
        const townFont = deptScope
          ? Math.round(Math.max(8, Math.min(13, 8 + Math.max(0, zoom - 1) * 1.3)))
          : font;
        const townSize = deptScope
          ? Math.max(7, Math.min(22, (towns.length > 80 ? 8 : towns.length > 28 ? 11 : 14) * Math.pow(Math.max(1, zoom), 0.35)))
          : size;
        const markerIds: string[] = [];
        const labelIds: string[] = [];
        const labelBoxes: { id: string; x: number; y: number; w: number; h: number }[] = [];
        const anchors = new Map<string, { px: number; py: number; scale: number; label: string; forced: boolean }>();
        let own = 0;
        let generic = 0;
        let onScreenTowns = 0;
        for (const [id, map] of towns) {
          const [x, y] = project.xy(map.lng, map.lat);
          const px = x * sx;
          const py = y * sy;
          const screenX = px + view.current.x;
          const screenY = py + view.current.y;
          if (screenX < -40 || screenY < -40 || screenX > rect.width + 40 || screenY > rect.height + 40) continue;
          onScreenTowns += 1;
          const forced = selected === id || offerId.current === id;
          const hideSprite = mpp < 55 && urbanRef.current.has(id) && zoom > 4;
          let scale = forced ? townSize * 1.2 : townSize;
          if (!hideSprite) {
            let sprite: Box = { x: px - scale * 0.5, y: py - scale * 0.92, w: scale, h: scale };
            let fits = forced || !placed.some((box) => overlaps(sprite, box, 1));
            if (!fits) {
              for (const step of [0.82, 0.66, 0.52, 0.4]) {
                scale = Math.max(6, townSize * step);
                sprite = { x: px - scale * 0.5, y: py - scale * 0.92, w: scale, h: scale };
                if (!placed.some((box) => overlaps(sprite, box, 1))) {
                  fits = true;
                  break;
                }
              }
            }
            if (!fits) scale = Math.max(6, townSize * 0.4);
            sprite = { x: px - scale * 0.5, y: py - scale * 0.92, w: scale, h: scale };
            placed.push(sprite);
            if (drawTownIcon(id, px, py, scale)) own += 1;
            else generic += 1;
            hits.push({ id, x: screenX, y: screenY - scale * 0.35, r: Math.max(12, scale * 0.7) });
            markerIds.push(id);
          } else {
            hits.push({ id, x: screenX, y: screenY, r: 14 });
            markerIds.push(id);
          }
          anchors.set(id, { px, py, scale, label: names.get(id) ?? map.nombre ?? id, forced });
        }
        const ranked = [...anchors.keys()].sort((a, b) => {
          const popA = population?.[a] ?? 0;
          const popB = population?.[b] ?? 0;
          return labelRank(b, anchors.get(b)?.forced ?? false, popB) - labelRank(a, anchors.get(a)?.forced ?? false, popA);
        });
        const onCanvas = (box: Box) => {
          const left = box.x + view.current.x;
          const top = box.y + view.current.y;
          return left >= 2 && top >= 2 && left + box.w <= rect.width - 2 && top + box.h <= rect.height - 2;
        };
        const labelPlaced: Box[] = [];
        const labelPad = zoom < 1.05 ? 5 : zoom < 1.8 ? 4 : 2;
        const findLabelSpot = (anchor: { px: number; py: number; scale: number; label: string }, avoidSprites: boolean) => {
          const fonts = [townFont, townFont - 1, 8].filter((value, index, all) => value >= 8 && all.indexOf(value) === index);
          for (const nextFont of fonts) {
            ctx.font = `${Math.round(nextFont)}px IBM Plex Sans, sans-serif`;
            const tw = ctx.measureText(anchor.label).width;
            const baseY = anchor.py - anchor.scale - nextFont - 5;
            const spots: [number, number][] = [
              [0, 0],
              [0, -nextFont - 3],
              [0, nextFont + 6],
              [-(tw * 0.42), 0],
              [tw * 0.42, 0],
              [0, -2 * nextFont - 6],
              [-(tw * 0.42), -nextFont - 3],
              [tw * 0.42, -nextFont - 3],
              [0, 2 * nextFont + 10],
              [-(tw * 0.7), nextFont + 4],
              [tw * 0.7, nextFont + 4],
              [-(tw * 0.7), -2 * nextFont - 4],
              [tw * 0.7, -2 * nextFont - 4],
            ];
            for (const [dx, dy] of spots) {
              const candidate: Box = { x: anchor.px - tw / 2 - 3 + dx, y: baseY + dy, w: tw + 6, h: nextFont + 3 };
              if (!onCanvas(candidate)) continue;
              if (labelPlaced.some((box) => overlaps(candidate, box, labelPad))) continue;
              if (avoidSprites && placed.some((box) => overlaps(candidate, box, 1))) continue;
              return { box: candidate, font: nextFont, shifted: dx !== 0 || dy !== 0 };
            }
          }
          return null;
        };
        const clampLabel = (anchor: { px: number; py: number; scale: number; label: string }) => {
          const font = 8;
          ctx.font = "8px IBM Plex Sans, sans-serif";
          const tw = ctx.measureText(anchor.label).width;
          const width = tw + 6;
          const height = 11;
          const tries: [number, number][] = [
            [anchor.px - width / 2, anchor.py - anchor.scale - 16],
            [anchor.px - width / 2, anchor.py + 4],
            [anchor.px + 8, anchor.py - anchor.scale - 8],
            [anchor.px - width - 8, anchor.py - anchor.scale - 8],
          ];
          for (const [rawX, rawY] of tries) {
            const left = Math.max(2 - view.current.x, Math.min(rect.width - width - 2 - view.current.x, rawX));
            const top = Math.max(2 - view.current.y, Math.min(rect.height - height - 2 - view.current.y, rawY));
            const candidate: Box = { x: left, y: top, w: width, h: height };
            if (!labelPlaced.some((box) => overlaps(candidate, box, 2))) {
              return { box: candidate, font, shifted: true };
            }
          }
          return null;
        };
        for (const id of ranked) {
          const anchor = anchors.get(id);
          if (!anchor) continue;
          const priority = anchor.forced || isCapital(id);
          let spot = findLabelSpot(anchor, true) ?? findLabelSpot(anchor, false) ?? (zoom >= 1.8 ? clampLabel(anchor) : null);
          let labelBox: Box | null = spot?.box ?? null;
          let usedFont = spot?.font ?? townFont;
          let shifted = spot?.shifted ?? false;
          if (!labelBox && priority) {
            usedFont = 8;
            ctx.font = "8px IBM Plex Sans, sans-serif";
            const tw = ctx.measureText(anchor.label).width;
            const width = tw + 6;
            const height = 11;
            const left = Math.max(2 - view.current.x, Math.min(rect.width - width - 2 - view.current.x, anchor.px - width / 2));
            const top = Math.max(2 - view.current.y, Math.min(rect.height - height - 2 - view.current.y, anchor.py - anchor.scale - 16));
            labelBox = { x: left, y: top, w: width, h: height };
            shifted = true;
            for (let i = labelBoxes.length - 1; i >= 0; i--) {
              const other = labelBoxes[i];
              const otherBox: Box = {
                x: other.x - view.current.x,
                y: other.y - view.current.y,
                w: other.w,
                h: other.h,
              };
              if (!overlaps(labelBox, otherBox, 1)) continue;
              if (anchors.get(other.id)?.forced || (isCapital(other.id) && !anchor.forced)) continue;
              labelBoxes.splice(i, 1);
              labelIds.splice(labelIds.indexOf(other.id), 1);
              const labelAt = labelPlaced.findIndex((box) => box.x === otherBox.x && box.y === otherBox.y && box.w === otherBox.w && box.h === otherBox.h);
              if (labelAt >= 0) labelPlaced.splice(labelAt, 1);
            }
            const priorityBox = labelBox;
            if (priorityBox && labelPlaced.some((box) => overlaps(priorityBox, box, 1)) && !anchor.forced) labelBox = null;
          }
          if (!labelBox) continue;
          if (shifted) {
            const tx = Math.max(labelBox.x, Math.min(labelBox.x + labelBox.w, anchor.px));
            const ty = Math.max(labelBox.y, Math.min(labelBox.y + labelBox.h, anchor.py - anchor.scale * 0.4));
            const lead = Math.hypot(tx - anchor.px, ty - (anchor.py - anchor.scale * 0.35));
            if (lead > 2 && lead < 42) {
              ctx.beginPath();
              ctx.moveTo(anchor.px, anchor.py - anchor.scale * 0.35);
              ctx.lineTo(tx, ty);
              ctx.strokeStyle = "rgba(253, 230, 138, 0.85)";
              ctx.lineWidth = 1;
              ctx.stroke();
            }
          }
          placed.push(labelBox);
          labelPlaced.push(labelBox);
          ctx.font = `${Math.round(usedFont)}px IBM Plex Sans, sans-serif`;
          ctx.fillStyle = anchor.forced ? "rgba(92, 48, 12, 0.96)" : "rgba(12, 10, 8, 0.92)";
          ctx.fillRect(labelBox.x, labelBox.y, labelBox.w, labelBox.h);
          ctx.fillStyle = "#f6f3ea";
          ctx.fillText(anchor.label, labelBox.x + 3, labelBox.y + Math.round(usedFont));
          labelIds.push(id);
          labelBoxes.push({
            id,
            x: labelBox.x + view.current.x,
            y: labelBox.y + view.current.y,
            w: labelBox.w,
            h: labelBox.h,
          });
        }
        canvas.dataset.marcadores = String(markerIds.length);
        canvas.dataset.enPantalla = String(onScreenTowns);
        canvas.dataset.nombres = String(labelIds.length);
        canvas.dataset.hitos = String(own);
        canvas.dataset.genericos = String(generic);
        canvas.dataset.marcadorIds = markerIds.join(",");
        canvas.dataset.nombreIds = labelIds.join(",");
        canvas.dataset.etiquetas = JSON.stringify(labelBoxes);
        canvas.dataset.hitosListos = hitosRef.current.size > 0 ? "1" : "0";
      }
      hitsRef.current = hits;
      ctx.restore();

      if (nation && islands.length && departments.length) {
        const box = insetBox(rect.width, rect.height);
        ctx.fillStyle = "#1d4e6b";
        ctx.strokeStyle = "#f6e2a8";
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.roundRect(box.x, box.y, box.w, box.h, 8);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = "#f6f3ea";
        ctx.font = "12px IBM Plex Sans, sans-serif";
        ctx.fillText("San Andrés y Providencia", box.x + 8, box.y + 16);
        const panes = islandPanes(box);
        for (const id of ["88001", "88564"] as const) {
          const pane = panes[id];
          const island = islands.find(([islandId]) => islandId === id);
          if (!island) continue;
          const islandProject = makeProjector(island[1].bbox, pane.w, pane.h, 6);
          ctx.save();
          ctx.beginPath();
          ctx.rect(pane.x, pane.y, pane.w, pane.h);
          ctx.clip();
          ctx.beginPath();
          for (const ring of island[1].rings) {
            ring.forEach(([lng, lat], index) => {
              const [x, y] = islandProject.xy(lng, lat);
              const px = pane.x + x;
              const py = pane.y + y;
              if (index === 0) ctx.moveTo(px, py);
              else ctx.lineTo(px, py);
            });
            ctx.closePath();
          }
          ctx.fillStyle = FILL.costa;
          ctx.fill();
          ctx.strokeStyle = "rgba(62, 38, 16, 0.7)";
          ctx.lineWidth = 1;
          ctx.stroke();
          const [x, y] = islandProject.xy(island[1].lng, island[1].lat);
          const pack = packs.current.costa;
          const house = pack?.street[0] ?? pack?.houses[0];
          if (house) drawPainted(ctx, house, pane.x + x, pane.y + y + 2, 14);
          ctx.restore();
          ctx.fillStyle = "#f6f3ea";
          ctx.font = "12px IBM Plex Sans, sans-serif";
          ctx.fillText(id === "88001" ? "San Andrés" : "Providencia", pane.x + 2, pane.y + pane.h - 2);
        }
      }

      if (nation && zoom >= ENTER_ZOOM && !showDepartments) {
        const hit = land.find(([, map]) => !map.anm && pointInMap(mid.lng, mid.lat, map));
        const nextId = hit?.[0] ?? null;
        if (nextId !== offerId.current) {
          offerId.current = nextId;
          setOffer(nextId ? { id: nextId, name: names.get(nextId) ?? nextId } : null);
        }
      }

      frame = window.requestAnimationFrame(draw);
    };
    frame = window.requestAnimationFrame(draw);
    return () => window.cancelAnimationFrame(frame);
  }, [maps, selected, nation, vista, departments, ready, seed, population]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      zoomAt(event.clientX, event.clientY, event.deltaY > 0 ? 0.92 : 1.09);
    };
    canvas.addEventListener("wheel", onWheel, { passive: false });
    return () => canvas.removeEventListener("wheel", onWheel);
  }, []);

  const locate = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas || maps.length === 0) return null;
    const rect = canvas.getBoundingClientRect();
    const width = 720;
    const height = nation ? 760 : 560;
    const focused = focusDept.current;
    const deptView = nation && vista === "departamentos" && !focused;
    const islandFocus = focused === "88";
    const scoped = focused ? maps.filter(([id]) => id.startsWith(focused)) : maps;
    const land = nation && !islandFocus ? scoped.filter(([id]) => !ISLANDS.has(id)) : scoped;
    const islands = nation && !focused ? maps.filter(([id]) => ISLANDS.has(id)) : [];
    const localX = clientX - rect.left;
    const localY = clientY - rect.top;

    if (nation && islands.length) {
      const box = insetBox(rect.width, rect.height);
      if (localX >= box.x && localX <= box.x + box.w && localY >= box.y && localY <= box.y + box.h) {
        if (deptView) return { kind: "dept" as const, id: "88" };
        const panes = islandPanes(box);
        for (const id of ["88001", "88564"] as const) {
          const pane = panes[id];
          if (localX < pane.x || localX > pane.x + pane.w || localY < pane.y || localY > pane.y + pane.h) continue;
          return { kind: "muni" as const, id };
        }
        return { kind: "muni" as const, id: "88001" };
      }
    }

    const bboxMaps = land.length ? land : scoped;
    const bbox = unionBbox(bboxMaps.map(([, map]) => map));
    const project = makeProjector(bbox, width, height, 28);
    const sx = (rect.width / width) * view.current.zoom;
    const sy = (rect.height / height) * view.current.zoom;
    const cx = (localX - view.current.x) / sx;
    const cy = (localY - view.current.y) / sy;
    const midLat = (bbox[1] + bbox[3]) / 2;
    const kx = Math.max(0.2, Math.cos((midLat * Math.PI) / 180));
    const spanX = Math.max(0.0001, (bbox[2] - bbox[0]) * kx);
    const spanY = Math.max(0.0001, bbox[3] - bbox[1]);
    const ox = (width - spanX * project.scale) / 2;
    const oy = (height - spanY * project.scale) / 2;
    const lng = bbox[0] + (cx - ox) / (kx * project.scale);
    const lat = bbox[3] - (cy - oy) / project.scale;

    if (deptView) {
      const hit = departments.find((dept) => dept.id !== "88" && dept.rings.some((ring) => pointInRing(lng, lat, ring)));
      return hit ? { kind: "dept" as const, id: hit.id } : null;
    }
    let icon: { id: string; d: number } | null = null;
    for (const hit of hitsRef.current) {
      const d = Math.hypot(localX - hit.x, localY - hit.y);
      if (d <= hit.r && (!icon || d < icon.d)) icon = { id: hit.id, d };
    }
    if (icon && land.some(([id, map]) => id === icon.id && !map.anm)) return { kind: "muni" as const, id: icon.id };
    const hit = land.find(([, map]) => pointInMap(lng, lat, map));
    if (!hit || hit[1].anm) return null;
    return { kind: "muni" as const, id: hit[0] };
  };

  const pick = (clientX: number, clientY: number) => {
    const hit = locate(clientX, clientY);
    if (!hit) {
      offerId.current = null;
      setOffer(null);
      return;
    }
    if (hit.kind === "dept") {
      const dept = departments.find((item) => item.id === hit.id);
      if (!dept) return;
      focusDept.current = dept.id;
      setFocusLabel(dept.name);
      view.current = { x: 0, y: 0, zoom: 1 };
      offerId.current = null;
      setOffer(null);
      return;
    }
    offerId.current = hit.id;
    setOffer({ id: hit.id, name: namesRef.current.get(hit.id) ?? hit.id });
  };

  return (
    <div className="mosaic-stage">
      <canvas
        ref={canvasRef}
        data-testid="town-mosaic"
        data-zoom={view.current.zoom.toFixed(2)}
        aria-label="Mapa animado de Colombia"
        style={{ display: "block", width: "100%", height: "100%", minHeight: 340, background: "#c9844a", cursor: "grab", touchAction: "none" }}
        onPointerDown={(event) => {
          pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
          if (pointers.current.size === 2) {
            const pts = [...pointers.current.values()];
            pinch.current = {
              dist: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y),
              x: (pts[0].x + pts[1].x) / 2,
              y: (pts[0].y + pts[1].y) / 2,
            };
          }
          drag.current = { x: event.clientX, y: event.clientY, moved: false };
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={(event) => {
          if (pointers.current.has(event.pointerId)) pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
          if (pointers.current.size === 2 && pinch.current) {
            const pts = [...pointers.current.values()];
            const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
            const midX = (pts[0].x + pts[1].x) / 2;
            const midY = (pts[0].y + pts[1].y) / 2;
            if (pinch.current.dist > 0) zoomAt(midX, midY, dist / pinch.current.dist);
            view.current.x += midX - pinch.current.x;
            view.current.y += midY - pinch.current.y;
            pinch.current = { dist, x: midX, y: midY };
            if (drag.current) drag.current.moved = true;
            return;
          }
          if (!drag.current) return;
          const dx = event.clientX - drag.current.x;
          const dy = event.clientY - drag.current.y;
          if (Math.hypot(dx, dy) > 4) drag.current.moved = true;
          view.current.x += dx;
          view.current.y += dy;
          drag.current.x = event.clientX;
          drag.current.y = event.clientY;
        }}
        onPointerUp={(event) => {
          pointers.current.delete(event.pointerId);
          pinch.current = null;
          const moved = drag.current?.moved;
          drag.current = null;
          if (!moved) pick(event.clientX, event.clientY);
        }}
        onPointerCancel={() => {
          pointers.current.clear();
          pinch.current = null;
          drag.current = null;
        }}
      />
      <div className="mosaic-zoom">
        <button type="button" className="chip" data-testid="mapa-zoom-in" onClick={() => {
          const canvas = canvasRef.current;
          if (!canvas) return;
          const rect = canvas.getBoundingClientRect();
          zoomAt(rect.left + rect.width / 2, rect.top + rect.height / 2, 1.22);
        }}>+</button>
        <button type="button" className="chip" data-testid="mapa-zoom-out" onClick={() => {
          const canvas = canvasRef.current;
          if (!canvas) return;
          const rect = canvas.getBoundingClientRect();
          zoomAt(rect.left + rect.width / 2, rect.top + rect.height / 2, 0.82);
        }}>−</button>
        <button type="button" className="chip" data-testid="mapa-vista-completa" onClick={() => {
          view.current = { x: 0, y: 0, zoom: 1 };
        }}>Vista</button>
      </div>
      <ul className="mosaic-legend" data-testid="mosaic-leyenda">
        <li><i className="lg-rio" /> Río</li>
        <li><i className="lg-via" /> Vía</li>
      </ul>
      <p className="fine mosaic-igac" data-testid="mosaic-igac-credit">{IGAC_CREDIT}. {IGAC_NOTE}</p>
      {nation && onVista && (
        <div className="mosaic-vista" data-testid="mapa-vista-flotante">
          <button type="button" className={vista === "departamentos" ? "chip on" : "chip"} data-testid="mapa-departamentos-flotante" onClick={() => onVista("departamentos")}>Departamentos</button>
          <button type="button" className={vista === "municipios" ? "chip on" : "chip"} data-testid="mapa-municipios-flotante" onClick={() => onVista("municipios")}>Municipios</button>
        </div>
      )}
      {focusLabel && (
        <button
          type="button"
          className="chip mosaic-back"
          data-testid="mapa-volver-departamentos"
          onClick={() => {
            focusDept.current = null;
            setFocusLabel(null);
            view.current = { x: 0, y: 0, zoom: 1 };
            offerId.current = null;
            setOffer(null);
          }}
        >
          Ver {focusLabel} · volver
        </button>
      )}
      {offer && (
        <button
          type="button"
          className="primary mosaic-offer"
          data-testid="mapa-entrar"
          onClick={() => onSelect(offer.id)}
        >
          Entrar a {offer.name}
        </button>
      )}
    </div>
  );
}
