import { geoMercator, geoPath } from "d3-geo";
import { useEffect, useMemo, useRef, useState } from "react";
import { atribucionSubdivision, etiquetaPrecision, loadSubdivisiones, pointInFeature, type SubdivisionPack } from "../game/subdivisiones";
import { Term } from "./Term";
import type { GameState, Territory } from "../types";

type Layer = "poblacion" | "presupuesto" | "irca" | "mdm" | "alertas";

interface GeoFeature {
  type: "Feature";
  properties: { id?: string; name: string; departmentId?: string };
  geometry: { type: string; coordinates: unknown };
}

interface LabelBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

const COMUNA_SPAN = 150;
const BARRIO_SPAN = 220;
const NOMBRE_SPAN = 320;
const COMUNA_ZOOM = 2.2;
const BARRIO_ZOOM = 3.4;
const NOMBRE_ZOOM = 4.8;

function overlaps(a: LabelBox, b: LabelBox) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function pointInRing(lng: number, lat: number, ring: [number, number][]) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    const hit = yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / ((yj - yi) || 1e-12) + xi;
    if (hit) inside = !inside;
  }
  return inside;
}

function pointInGeo(feature: GeoFeature, lng: number, lat: number) {
  const polygons = feature.geometry.type === "Polygon"
    ? [feature.geometry.coordinates as [number, number][][]]
    : feature.geometry.type === "MultiPolygon"
      ? feature.geometry.coordinates as [number, number][][][]
      : [];
  return polygons.some((polygon) => polygon[0] && pointInRing(lng, lat, polygon[0]) && !polygon.slice(1).some((hole) => pointInRing(lng, lat, hole)));
}

export function MapView({
  territories,
  departments,
  active,
  layer,
  game,
  onLayer,
  onSelect,
}: {
  territories: Territory[];
  departments: Territory[];
  active: Territory;
  layer: Layer;
  game?: GameState;
  onLayer: (layer: Layer) => void;
  onSelect: (id: string) => void;
}) {
  const [deptGeo, setDeptGeo] = useState<GeoFeature[]>([]);
  const [muniGeo, setMuniGeo] = useState<GeoFeature[]>([]);
  const [scope, setScope] = useState<"pais" | "territorio">(active.kind === "nacion" ? "pais" : "territorio");
  const [picked, setPicked] = useState<string | null>(null);
  const [pack, setPack] = useState<SubdivisionPack | null>(null);
  const [barrioNote, setBarrioNote] = useState("");
  const svgRef = useRef<SVGSVGElement | null>(null);
  const groupRef = useRef<SVGGElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const view = useRef({ k: 1, x: 0, y: 0 });
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ dist: number; k: number } | null>(null);
  const packRef = useRef<SubdivisionPack | null>(null);
  const focusRef = useRef<string | null>(null);
  const loadingRef = useRef<string | null>(null);
  const anchorRef = useRef<{ x: number; y: number } | null>(null);
  const geoCache = useRef(new Map<string, GeoFeature[]>());
  const [frame, setFrame] = useState(0);

  useEffect(() => {
    fetch("/data/play/geo-departments.json")
      .then((r) => r.json())
      .then((g) => setDeptGeo(g.features));
  }, []);

  const zoomDept = scope === "territorio" && active.kind !== "nacion" ? active.departmentId : null;

  useEffect(() => {
    if (!zoomDept) {
      setMuniGeo([]);
      return;
    }
    let cancel = false;
    const cached = geoCache.current.get(zoomDept);
    if (cached) {
      setMuniGeo(cached);
      return;
    }
    fetch(`/data/play/geo/${zoomDept}.json`)
      .then((r) => r.json())
      .then((g) => {
        geoCache.current.set(zoomDept, g.features);
        if (!cancel) setMuniGeo(g.features);
      });
    return () => {
      cancel = true;
    };
  }, [zoomDept]);

  const byId = useMemo(() => {
    const map = new Map<string, Territory>();
    for (const t of [...departments, ...territories]) map.set(t.id, t);
    return map;
  }, [departments, territories]);

  const showMunis = Boolean(zoomDept) || view.current.k >= 2.4;
  const features = showMunis && muniGeo.length ? muniGeo : deptGeo;
  const fitFeatures = zoomDept && muniGeo.length ? muniGeo : deptGeo;

  const projection = useMemo(() => {
    const next = geoMercator();
    if (fitFeatures.length) {
      next.fitExtent([[18, 18], [522, 548]], { type: "FeatureCollection", features: fitFeatures as never[] } as never);
    }
    return next;
  }, [fitFeatures]);
  const path = useMemo(() => geoPath(projection), [projection]);

  function valueOf(id: string | undefined): number {
    if (!id) return 0;
    const t = byId.get(id);
    if (!t) return 0;
    if (layer === "poblacion") return t.facts.population.value ?? 0;
    if (layer === "presupuesto") return t.facts.oec?.ingresosTotales ?? 0;
    if (layer === "irca") return t.facts.irca?.value ?? 0;
    if (layer === "mdm") return t.facts.mdm?.value ?? 0;
    const local = id === active.id
      ? (game?.security?.alert ? 30 : 0) + (game?.utilities?.protest ? 25 : 0) + (game?.utilities?.sspd && game.utilities.sspd !== "estable" ? 25 : 0)
      : 0;
    return (t.pdet ? 40 : 0) + ((t.facts.irca?.value ?? 0) > 35 ? 40 : 0) + (t.border ? 10 : 0) + local;
  }

  const values = features.map((f) => valueOf(f.properties.id));
  const max = Math.max(1, ...values);
  const crisis = Boolean(game?.crisis) || active.pdet;
  const works = game?.projects.some((p) => p.stage === "obra" || p.stage === "terminada") ?? false;

  function viewPoint(clientX: number, clientY: number) {
    const svg = svgRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * 540,
      y: ((clientY - rect.top) / rect.height) * 566,
    };
  }

  function worldPoint(clientX: number, clientY: number) {
    const point = viewPoint(clientX, clientY);
    if (!point) return null;
    return {
      x: (point.x - view.current.x) / view.current.k,
      y: (point.y - view.current.y) / view.current.k,
    };
  }

  function spanOf(feature: GeoFeature) {
    const bounds = path.bounds(feature as never);
    return Math.max(bounds[1][0] - bounds[0][0], bounds[1][1] - bounds[0][1]) * view.current.k;
  }

  function visibleSpan(feature: GeoFeature) {
    const bounds = path.bounds(feature as never);
    const { k, x, y } = view.current;
    const x0 = Math.min(bounds[0][0], bounds[1][0]) * k + x;
    const y0 = Math.min(bounds[0][1], bounds[1][1]) * k + y;
    const x1 = Math.max(bounds[0][0], bounds[1][0]) * k + x;
    const y1 = Math.max(bounds[0][1], bounds[1][1]) * k + y;
    const ix0 = Math.max(0, x0);
    const iy0 = Math.max(0, y0);
    const ix1 = Math.min(540, x1);
    const iy1 = Math.min(566, y1);
    if (ix1 <= ix0 || iy1 <= iy0) return 0;
    return Math.max(ix1 - ix0, iy1 - iy0);
  }

  function municipalityInView() {
    const list = muniGeo.length ? muniGeo : [];
    if (!list.length) return null;
    const anchor = anchorRef.current ?? { x: 270, y: 283 };
    const lngLat = projection.invert?.([(anchor.x - view.current.x) / view.current.k, (anchor.y - view.current.y) / view.current.k]);
    if (lngLat) {
      const hit = list.find((feature) => pointInGeo(feature, lngLat[0], lngLat[1]));
      if (hit?.properties.id) return hit;
    }
    let best: GeoFeature | null = null;
    let bestSpan = 0;
    for (const feature of list) {
      const span = visibleSpan(feature);
      if (span > bestSpan) {
        best = feature;
        bestSpan = span;
      }
    }
    return bestSpan >= COMUNA_SPAN ? best : null;
  }

  function applyView() {
    const group = groupRef.current;
    if (group) group.setAttribute("transform", `translate(${view.current.x} ${view.current.y}) scale(${view.current.k})`);
  }

  function redraw() {
    applyView();
    setFrame((value) => value + 1);
  }

  useEffect(() => {
    const focus = municipalityInView();
    const id = focus?.properties.id ?? null;
    const span = focus ? spanOf(focus) : 0;
    if (!id || span < COMUNA_SPAN || view.current.k < COMUNA_ZOOM) {
      if (focusRef.current || packRef.current) {
        focusRef.current = null;
        loadingRef.current = null;
        packRef.current = null;
        setPack(null);
        setBarrioNote("");
      }
      return;
    }
    if (focusRef.current === id && (packRef.current?.divipola === id || loadingRef.current === id)) return;
    focusRef.current = id;
    let started = false;
    const timer = window.setTimeout(() => {
      if (focusRef.current !== id) return;
      started = true;
      loadingRef.current = id;
      void loadSubdivisiones(id).then((next) => {
        if (focusRef.current !== id) return;
        loadingRef.current = null;
        packRef.current = next;
        setPack(next);
      }).catch(() => {
        if (focusRef.current !== id) return;
        loadingRef.current = null;
        setBarrioNote("No cargaron los barrios de este municipio.");
      });
    }, 180);
    return () => {
      window.clearTimeout(timer);
      if (!started && loadingRef.current === id) loadingRef.current = null;
    };
  }, [frame, muniGeo, projection, path]);

  useEffect(() => {
    if (zoomDept || view.current.k < 2.4 || !deptGeo.length) return;
    const anchor = anchorRef.current ?? { x: 270, y: 283 };
    const cx = (anchor.x - view.current.x) / view.current.k;
    const cy = (anchor.y - view.current.y) / view.current.k;
    const ll = projection.invert?.([cx, cy]);
    if (!ll) return;
    const dept = deptGeo.find((feature) => pointInGeo(feature, ll[0], ll[1]));
    const id = dept?.properties.id;
    if (!id || geoCache.current.get(id) === muniGeo) return;
    const cached = geoCache.current.get(id);
    if (cached) {
      setMuniGeo(cached);
      return;
    }
    let cancel = false;
    fetch(`/data/play/geo/${id}.json`)
      .then((r) => r.json())
      .then((g) => {
        geoCache.current.set(id, g.features);
        if (!cancel) setMuniGeo(g.features);
      });
    return () => {
      cancel = true;
    };
  }, [frame, zoomDept, deptGeo, muniGeo, projection]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const svg = svgRef.current;
    if (!canvas || !svg) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const rect = svg.getBoundingClientRect();
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.max(1, Math.floor(rect.width * ratio));
    canvas.height = Math.max(1, Math.floor(rect.height * ratio));
    canvas.style.width = `${rect.width}px`;
    canvas.style.height = `${rect.height}px`;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, rect.width, rect.height);
    const current = packRef.current;
    const focus = municipalityInView();
    const span = focus ? spanOf(focus) : 0;
    canvas.dataset.municipio = focus?.properties.id ?? "";
    canvas.dataset.span = span.toFixed(1);
    canvas.dataset.zoom = view.current.k.toFixed(2);
    if (!current || !focus || current.divipola !== focus.properties.id || span < COMUNA_SPAN) {
      canvas.dataset.nivel = "municipio";
      canvas.dataset.barrios = "0";
      canvas.dataset.nombres = "0";
      return;
    }
    const sx = rect.width / 540;
    const sy = rect.height / 566;
    const { k, x, y } = view.current;
    const project = (lng: number, lat: number) => {
      const point = projection([lng, lat]);
      if (!point) return null;
      return { x: (point[0] * k + x) * sx, y: (point[1] * k + y) * sy };
    };
    const drawFeature = (feature: SubdivisionPack["barrios"][number], fill: string, stroke: string) => {
      if (feature.tipo !== "poligono") return;
      ctx.beginPath();
      for (const polygon of feature.polygons) {
        for (const ring of polygon) {
          ring.forEach(([lng, lat], index) => {
            const at = project(lng, lat);
            if (!at) return;
            if (index === 0) ctx.moveTo(at.x, at.y);
            else ctx.lineTo(at.x, at.y);
          });
          ctx.closePath();
        }
      }
      ctx.fillStyle = fill;
      ctx.fill("evenodd");
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1;
      ctx.stroke();
    };
    const zoom = view.current.k;
    const showComunas = current.comunas.length > 0 && span >= COMUNA_SPAN && zoom >= COMUNA_ZOOM;
    const showBarrios = span >= BARRIO_SPAN && zoom >= BARRIO_ZOOM;
    const showNames = span >= NOMBRE_SPAN && zoom >= NOMBRE_ZOOM;
    if (showComunas && !showBarrios) {
      for (const feature of current.comunas) drawFeature(feature, "rgba(61, 111, 212, 0.28)", "rgba(186, 214, 255, 0.98)");
    }
    if (showBarrios) {
      if (showComunas) {
        for (const feature of current.comunas) drawFeature(feature, "rgba(61, 111, 212, 0.08)", "rgba(186, 214, 255, 0.85)");
      }
      for (const feature of current.barrios) drawFeature(feature, "rgba(196, 122, 58, 0.38)", "rgba(255, 214, 160, 0.95)");
    }
    const labels: { text: string; x: number; y: number; priority: number }[] = [];
    const consider = (feature: SubdivisionPack["barrios"][number], priority: number, minSpan: number) => {
      const at = project(feature.lng, feature.lat);
      if (!at) return;
      if (feature.tipo === "poligono") {
        let minX = Infinity;
        let minY = Infinity;
        let maxX = -Infinity;
        let maxY = -Infinity;
        for (const polygon of feature.polygons) {
          for (const ring of polygon) {
            for (const [lng, lat] of ring) {
              const point = project(lng, lat);
              if (!point) continue;
              minX = Math.min(minX, point.x);
              minY = Math.min(minY, point.y);
              maxX = Math.max(maxX, point.x);
              maxY = Math.max(maxY, point.y);
            }
          }
        }
        if (Math.max(maxX - minX, maxY - minY) < minSpan) return;
      }
      labels.push({ text: feature.name, x: at.x, y: at.y, priority });
    };
    if (showComunas && !showNames) {
      for (const feature of current.comunas) consider(feature, 4, 28);
    }
    if (showNames) {
      for (const feature of current.barrios) consider(feature, 3, 22);
    }
    labels.sort((a, b) => b.priority - a.priority);
    const placed: LabelBox[] = [];
      ctx.font = "600 12px IBM Plex Sans, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";
    let shown = 0;
    for (const label of labels) {
      const w = ctx.measureText(label.text).width + 8;
      const box = { x: label.x - w / 2, y: label.y - 8, w, h: 16 };
      if (box.x < 2 || box.y < 2 || box.x + box.w > rect.width - 2 || box.y + box.h > rect.height - 2) continue;
      if (placed.some((other) => overlaps(box, other))) continue;
      placed.push(box);
      ctx.lineWidth = 3.2;
      ctx.strokeStyle = "rgba(8, 14, 26, 0.92)";
      ctx.strokeText(label.text, label.x, label.y);
      ctx.fillStyle = "#f6f3ea";
      ctx.fillText(label.text, label.x, label.y);
      shown += 1;
    }
    canvas.dataset.nivel = showNames ? "nombres" : showBarrios ? "barrios" : showComunas ? "comunas" : "municipio";
    canvas.dataset.barrios = String(showBarrios ? current.barrios.length : 0);
    canvas.dataset.comunas = String(showComunas ? current.comunas.length : 0);
    canvas.dataset.nombres = String(shown);
    canvas.dataset.precision = current.barriosPrecision ?? "";
  }, [frame, pack, muniGeo, projection, path]);

  function zoomAt(clientX: number, clientY: number, nextK: number) {
    const point = viewPoint(clientX, clientY);
    if (!point) return;
    anchorRef.current = point;
    const next = Math.max(1, Math.min(80, nextK));
    const scale = next / view.current.k;
    view.current.x = point.x - (point.x - view.current.x) * scale;
    view.current.y = point.y - (point.y - view.current.y) * scale;
    view.current.k = next;
    redraw();
  }

  function zoomBy(factor: number) {
    const svg = svgRef.current;
    if (!svg) return;
    const next = Math.max(1, Math.min(80, view.current.k * factor));
    if (active.kind === "municipio") {
      const point = projection([active.lon, active.lat]);
      if (point) {
        view.current.k = next;
        view.current.x = 270 - point[0] * next;
        view.current.y = 283 - point[1] * next;
        anchorRef.current = { x: 270, y: 283 };
        redraw();
        return;
      }
    }
    const rect = svg.getBoundingClientRect();
    zoomAt(rect.left + rect.width / 2, rect.top + rect.height / 2, next);
  }

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      zoomAt(event.clientX, event.clientY, view.current.k * (event.deltaY < 0 ? 1.12 : 0.9));
    };
    svg.addEventListener("wheel", onWheel, { passive: false });
    return () => svg.removeEventListener("wheel", onWheel);
  }, []);

  return (
    <section className="panel map-panel">
      <header className="panel-head">
        <div>
          <p className="kicker">Mapa táctico</p>
          <h2>{zoomDept ? active.departmentName : "Colombia"}</h2>
        </div>
        <div className="chip-row">
          <button className={scope === "pais" ? "chip on" : "chip"} onClick={() => { setScope("pais"); anchorRef.current = null; view.current = { k: 1, x: 0, y: 0 }; redraw(); }}>País</button>
          {active.kind !== "nacion" && (
            <button className={scope === "territorio" ? "chip on" : "chip"} onClick={() => { setScope("territorio"); anchorRef.current = null; view.current = { k: 1, x: 0, y: 0 }; redraw(); }}>
              {active.departmentName}
            </button>
          )}
          <button type="button" className="chip" data-testid="mapa-zoom-in" onClick={() => zoomBy(1.35)}>+</button>
          <button type="button" className="chip" data-testid="mapa-zoom-out" onClick={() => zoomBy(0.75)}>−</button>
        </div>
      </header>
      <div className="chip-row layer-row">
        {(
          [
            ["poblacion", "Población"],
            ["presupuesto", "Presupuesto"],
            ["irca", "IRCA"],
            ["mdm", "Desempeño"],
            ["alertas", "Alertas"],
          ] as [Layer, string][]
        ).map(([id, label]) => (
          <button key={id} className={layer === id ? "chip on" : "chip"} onClick={() => onLayer(id)}>
            {label}
          </button>
        ))}
        <Term id="irca" />
        <Term id="mdm" />
      </div>
      <div className="map-stage">
        <svg
          ref={svgRef}
          viewBox="0 0 540 566"
          className="map-svg"
          role="img"
          aria-label="Mapa táctico de Colombia"
          data-testid="mapa-tactico"
          onPointerDown={(event) => {
            pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
            event.currentTarget.setPointerCapture(event.pointerId);
            if (pointers.current.size === 2) {
              const [a, b] = [...pointers.current.values()];
              pinch.current = { dist: Math.hypot(a.x - b.x, a.y - b.y), k: view.current.k };
              drag.current = { x: event.clientX, y: event.clientY, moved: true };
              return;
            }
            const point = viewPoint(event.clientX, event.clientY);
            if (point) anchorRef.current = point;
            drag.current = { x: event.clientX, y: event.clientY, moved: false };
          }}
          onPointerMove={(event) => {
            if (pointers.current.has(event.pointerId)) pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
            if (pinch.current && pointers.current.size === 2) {
              const [a, b] = [...pointers.current.values()];
              const dist = Math.hypot(a.x - b.x, a.y - b.y);
              zoomAt((a.x + b.x) / 2, (a.y + b.y) / 2, pinch.current.k * (dist / Math.max(1, pinch.current.dist)));
              return;
            }
            if (!drag.current) return;
            const from = viewPoint(drag.current.x, drag.current.y);
            const to = viewPoint(event.clientX, event.clientY);
            if (!from || !to) return;
            if (Math.hypot(event.clientX - drag.current.x, event.clientY - drag.current.y) > 3) drag.current.moved = true;
            view.current.x += to.x - from.x;
            view.current.y += to.y - from.y;
            drag.current.x = event.clientX;
            drag.current.y = event.clientY;
            applyView();
            setFrame((value) => value + 1);
          }}
          onPointerUp={(event) => {
            pointers.current.delete(event.pointerId);
            if (pointers.current.size < 2) pinch.current = null;
            const moved = drag.current?.moved;
            drag.current = null;
            if (moved) return;
            const world = worldPoint(event.clientX, event.clientY);
            if (!world) return;
            const ll = projection.invert?.([world.x, world.y]);
            if (!ll) return;
            const current = packRef.current;
            const focus = municipalityInView();
            if (current && focus && current.divipola === focus.properties.id && spanOf(focus) >= BARRIO_SPAN && view.current.k >= BARRIO_ZOOM) {
              const barrio = current.barrios.find((feature) => pointInFeature(feature, ll[0], ll[1]));
              if (barrio) {
                const precision = etiquetaPrecision(barrio.precision);
                setBarrioNote(`${barrio.name}${precision ? ` · ${precision}` : ""} · ${barrio.fuente}`);
                setPicked(focus.properties.id ?? null);
                return;
              }
            }
            const pool = muniGeo.length && (zoomDept || view.current.k >= 2.4) ? muniGeo : features;
            const hit = pool.find((feature) => pointInGeo(feature, ll[0], ll[1]));
            const id = hit?.properties.id;
            if (!id) return;
            setPicked(id);
            setBarrioNote("");
            onSelect(id);
          }}
        >
          <defs>
            <filter id="mapGlow" x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="1.4" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>
          <rect width="540" height="566" fill="#0b1422" />
          <g ref={groupRef} transform={`translate(${view.current.x} ${view.current.y}) scale(${view.current.k})`}>
            {features.map((feature, index) => {
              const id = feature.properties.id;
              const v = valueOf(id) / max;
              const selected = id === active.id || (active.kind === "departamento" && id === active.id);
              return (
                <path
                  key={`${feature.properties.name}-${index}`}
                  d={path(feature as never) ?? ""}
                  fill={colorFor(layer, v)}
                  stroke={selected ? "#EAB308" : "rgba(56, 189, 248, 0.72)"}
                  strokeWidth={(selected ? 1.8 : 0.55) / view.current.k}
                  filter={selected ? "url(#mapGlow)" : undefined}
                  className="map-shape"
                >
                  <title>{feature.properties.name}</title>
                </path>
              );
            })}
            {active.kind !== "nacion" && (
              <Pin path={path} lon={active.lon} lat={active.lat} crisis={crisis} works={works} scale={view.current.k} />
            )}
          </g>
        </svg>
        <canvas ref={canvasRef} className="map-barrios" data-testid="mapa-barrios" />
      </div>
      <ul className="map-legend">
        <li><i className="lg-crisis" /> Alerta en curso</li>
        <li><i className="lg-work" /> Obra pública</li>
        <li><i className="lg-plan" /> Inversión planificada</li>
        <li><i className="lg-comuna" /> Comuna o localidad</li>
        <li><i className="lg-barrio" /> Barrio</li>
      </ul>
      {picked && <p className="fine">Seleccionado: {byId.get(picked)?.name ?? picked}.</p>}
      {barrioNote && <p className="fine" data-testid="mapa-barrio-ficha">{barrioNote}</p>}
      <details className="fine">
        <summary>Fuentes del mapa</summary>
        <p>Al acercarse a un municipio se cargan solo sus barrios. Al alejar se ven las comunas o localidades, si existen.</p>
        {pack && spanNote(pack)}
        {pack && <p data-testid="mapa-barrios-attr">{atribucionSubdivision(pack)}</p>}
        <p>Geometría simplificada geoBoundaries, fuente IGAC/DANE. El color usa el indicador oficial; si falta, la ficha lo marca como estimado. Cartografía base 1:100.000 © IGAC, CC BY 4.0.</p>
      </details>
    </section>
  );
}

function spanNote(pack: SubdivisionPack) {
  const precision = etiquetaPrecision(pack.barriosPrecision);
  return (
    <p className="fine" data-testid="mapa-barrios-carga">
      Barrios de {pack.divipola}: {pack.barrios.length}{precision ? ` · ${precision}` : ""}.
    </p>
  );
}

function Pin({
  path,
  lon,
  lat,
  crisis,
  works,
  scale,
}: {
  path: ReturnType<typeof geoPath>;
  lon: number;
  lat: number;
  crisis: boolean;
  works: boolean;
  scale: number;
}) {
  const projection = path.projection();
  const point = typeof projection === "function" ? projection([lon, lat]) : null;
  if (!point || !Number.isFinite(point[0]) || !Number.isFinite(point[1])) return null;
  const color = crisis ? "#EF4444" : works ? "#22C55E" : "#EAB308";
  return (
    <g className="pin" transform={`translate(${point[0]} ${point[1]}) scale(${1 / scale})`}>
      <circle r="5.5" fill={color} />
      <circle r="11" fill="none" stroke={color} className="pin-ring" />
      {crisis && <circle r="16" fill="none" stroke="#EF4444" className="pin-ring delay" />}
    </g>
  );
}

function colorFor(layer: Layer, t: number): string {
  const x = Math.max(0, Math.min(1, t));
  if (layer === "irca" || layer === "alertas") {
    const r = Math.round(48 + x * 170);
    const g = Math.round(90 - x * 40);
    const b = Math.round(70 - x * 20);
    return `rgb(${r},${g},${b})`;
  }
  if (layer === "mdm") {
    const r = Math.round(20 + (1 - x) * 40);
    const g = Math.round(70 + x * 110);
    const b = Math.round(90 + x * 40);
    return `rgb(${r},${g},${b})`;
  }
  const r = Math.round(18 + x * 28);
  const g = Math.round(42 + x * 90);
  const b = Math.round(78 + x * 120);
  return `rgb(${r},${g},${b})`;
}
