import { geoMercator, geoPath } from "d3-geo";
import { useEffect, useRef, useState } from "react";
import {
  atribucionSubdivision,
  etiquetaPrecision,
  loadSubdivisiones,
  lugarDe,
  pointInFeature,
  rewindRings,
  type LugarElegido,
  type SubdivisionFeature,
  type SubdivisionPack,
} from "../game/subdivisiones";
import { loadMuniMaps } from "../game/territorio";
import { IGAC_CREDIT, IGAC_NOTE, loadIgac, type IgacPack } from "../game/igac";

const BARRIO_ZOOM = 1.7;
const NOMBRE_ZOOM = 2.45;

interface LabelBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

function overlaps(a: LabelBox, b: LabelBox) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function geometryOf(feature: SubdivisionFeature) {
  return { type: "MultiPolygon" as const, coordinates: feature.polygons };
}

function cercaDeBarrios(k: number) {
  return k >= BARRIO_ZOOM;
}

function cercaDeNombres(k: number) {
  return k >= NOMBRE_ZOOM;
}

export function MuniSubdivMap({
  divipola,
  name,
  focusId,
  selected,
  onSelect,
  onClose,
}: {
  divipola: string;
  name: string;
  focusId?: string | null;
  selected: LugarElegido | null;
  onSelect: (lugar: LugarElegido) => void;
  onClose: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const drawRef = useRef<() => void>(() => undefined);
  const [pack, setPack] = useState<SubdivisionPack | null>(null);
  const [igac, setIgac] = useState<IgacPack | null>(null);
  const [rings, setRings] = useState<[number, number][][]>([]);
  const [error, setError] = useState<string | null>(null);
  const [showVeredas, setShowVeredas] = useState(true);
  const [showComunas, setShowComunas] = useState(true);
  const [showBarrios, setShowBarrios] = useState(true);
  const view = useRef({ k: 1, x: 0, y: 0 });
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ dist: number; k: number } | null>(null);
  const packRef = useRef(pack);
  const igacRef = useRef(igac);
  const ringsRef = useRef(rings);
  const selectedRef = useRef(selected);
  const showRef = useRef({ veredas: true, comunas: true, barrios: true });
  packRef.current = pack;
  igacRef.current = igac;
  ringsRef.current = rings;
  selectedRef.current = selected;
  showRef.current = { veredas: showVeredas, comunas: showComunas, barrios: showBarrios };

  useEffect(() => {
    let cancel = false;
    setPack(null);
    setIgac(null);
    setError(null);
    view.current = { k: 1, x: 0, y: 0 };
    Promise.all([loadSubdivisiones(divipola), loadMuniMaps({ kind: "municipio", id: divipola }), loadIgac(divipola)]).then(([next, maps, carto]) => {
      if (cancel) return;
      setPack(next);
      setIgac(carto);
      setRings(maps[divipola]?.rings ?? []);
    }).catch(() => {
      if (!cancel) setError("No cargaron las veredas, las comunas y los barrios de este municipio.");
    });
    return () => { cancel = true; };
  }, [divipola]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap || !pack) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const outlineOf = () => ringsRef.current.length
      ? { type: "Feature" as const, properties: {}, geometry: { type: "Polygon" as const, coordinates: rewindRings(ringsRef.current) } }
      : {
          type: "FeatureCollection" as const,
          features: [...(packRef.current?.veredas ?? []), ...(packRef.current?.comunas ?? []), ...(packRef.current?.barrios ?? [])]
            .filter((feature) => feature.tipo === "poligono")
            .map((feature) => ({ type: "Feature" as const, properties: {}, geometry: geometryOf(feature) })),
        };

    const comunaElegida = (current: SubdivisionPack) => {
      const selectedNow = selectedRef.current;
      if (!selectedNow) return null;
      if (selectedNow.kind === "comuna") return current.comunas.find((feature) => feature.id === selectedNow.id) ?? null;
      if (selectedNow.kind === "barrio" && selectedNow.tipo === "sin_geometria" && selectedNow.comuna) {
        const key = selectedNow.comuna.toLocaleLowerCase("es-CO");
        return current.comunas.find((feature) => feature.rawName.toLocaleLowerCase("es-CO") === key || feature.name.toLocaleLowerCase("es-CO") === key) ?? null;
      }
      return null;
    };

    const draw = () => {
      const width = wrap.clientWidth;
      const height = wrap.clientHeight;
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.max(1, Math.floor(width * ratio));
      canvas.height = Math.max(1, Math.floor(height * ratio));
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.clearRect(0, 0, width, height);
      ctx.fillStyle = "#d7c4a3";
      ctx.fillRect(0, 0, width, height);

      const current = packRef.current;
      if (!current) return;
      const outline = outlineOf();
      const projection = geoMercator().fitExtent([[18, 18], [width - 18, height - 36]], outline as never);
      const path = geoPath(projection, ctx);
      const boundsPath = geoPath(projection);
      const { k, x, y } = view.current;
      const barriosCerca = cercaDeBarrios(k);
      const nombresCerca = cercaDeNombres(k);
      const comunaHit = comunaElegida(current);
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(k, k);

      const paint = (features: SubdivisionFeature[], fill: string, stroke: string, highlightId?: string | null) => {
        for (const feature of features) {
          if (feature.tipo !== "poligono") continue;
          const selectedHere = selectedRef.current?.id === feature.id || highlightId === feature.id;
          ctx.beginPath();
          path(geometryOf(feature) as never);
          ctx.fillStyle = selectedHere ? "rgba(250, 204, 21, 0.42)" : fill;
          ctx.fill();
          ctx.lineWidth = (selectedHere ? 1.8 : 0.7) / k;
          ctx.strokeStyle = selectedHere ? "#854d0e" : stroke;
          ctx.stroke();
        }
      };
      if (showRef.current.veredas) paint(current.veredas, "rgba(63, 122, 74, 0.34)", "rgba(22, 74, 40, 0.95)");
      if (showRef.current.comunas && current.comunas.length) {
        paint(
          current.comunas,
          barriosCerca ? "rgba(61, 111, 212, 0.08)" : "rgba(61, 111, 212, 0.22)",
          "rgba(28, 64, 150, 0.98)",
          comunaHit?.id,
        );
      }
      if (showRef.current.barrios && barriosCerca) paint(current.barrios, "rgba(196, 122, 58, 0.36)", "rgba(112, 52, 16, 0.95)");

      if (ringsRef.current.length) {
        ctx.beginPath();
        path(outline as never);
        ctx.lineWidth = 1.6 / k;
        ctx.strokeStyle = "#1c1917";
        ctx.stroke();
      }
      const carto = igacRef.current;
      if (carto) {
        const paintRing = (ring: [number, number][], fill: string) => {
          if (ring.length < 4) return;
          ctx.beginPath();
          ring.forEach(([lng, lat], index) => {
            const point = projection([lng, lat]);
            if (!point) return;
            if (index === 0) ctx.moveTo(point[0], point[1]);
            else ctx.lineTo(point[0], point[1]);
          });
          ctx.closePath();
          ctx.fillStyle = fill;
          ctx.fill();
        };
        for (const body of carto.a) {
          for (const ring of body.r) paintRing(ring, body.t === "Pantano" ? "rgba(36, 122, 112, 0.78)" : "rgba(47, 134, 181, 0.86)");
        }
        for (const body of carto.dd) {
          for (const ring of body.r) paintRing(ring, "rgba(36, 122, 168, 0.88)");
        }
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.strokeStyle = "#1d6f9a";
        const onMap = (lng: number, lat: number) => {
          const point = projection([lng, lat]);
          if (!point) return false;
          const sx = point[0] * k + x;
          const sy = point[1] * k + y;
          return sx > -40 && sy > -40 && sx < width + 40 && sy < height + 40;
        };
        const strokeDrains = (named: boolean) => {
          ctx.beginPath();
          let any = false;
          for (const drain of carto.d) {
            if (Boolean(drain.n) !== named || drain.c.length < 2) continue;
            const mid = drain.c[Math.floor(drain.c.length / 2)];
            if (!onMap(drain.c[0][0], drain.c[0][1]) && !onMap(mid[0], mid[1]) && !onMap(drain.c[drain.c.length - 1][0], drain.c[drain.c.length - 1][1])) continue;
            drain.c.forEach(([lng, lat], index) => {
              const point = projection([lng, lat]);
              if (!point) return;
              if (index === 0) ctx.moveTo(point[0], point[1]);
              else ctx.lineTo(point[0], point[1]);
            });
            any = true;
          }
          if (!any) return;
          ctx.lineWidth = (named ? 1.7 : 1.15) / k;
          ctx.stroke();
        };
        strokeDrains(false);
        strokeDrains(true);
      }
      ctx.restore();

      const labels: { text: string; x: number; y: number; priority: number }[] = [];
      const project = (lng: number, lat: number) => {
        const point = projection([lng, lat]);
        if (!point) return null;
        return { x: point[0] * k + x, y: point[1] * k + y };
      };
      const consider = (feature: SubdivisionFeature, minSpan: number, priority: number) => {
        const at = project(feature.lng, feature.lat);
        if (!at) return;
        const chosen = selectedRef.current?.id === feature.id || comunaHit?.id === feature.id;
        if (feature.tipo === "poligono") {
          const bounds = boundsPath.bounds(geometryOf(feature) as never);
          const span = Math.max(bounds[1][0] - bounds[0][0], bounds[1][1] - bounds[0][1]) * k;
          if (span < minSpan && !chosen) return;
        } else if (feature.tipo === "punto" && k < 1.7 && !chosen) {
          return;
        } else if (feature.tipo === "sin_geometria") {
          return;
        }
        labels.push({ text: feature.name, x: at.x, y: at.y, priority: chosen ? 100 : priority });
      };
      if (showRef.current.veredas && !(showRef.current.comunas && current.comunas.length && !barriosCerca)) {
        for (const feature of current.veredas) consider(feature, k < 1.15 ? 54 : 28, 2);
      }
      if (showRef.current.comunas && current.comunas.length && !nombresCerca) {
        for (const feature of current.comunas) consider(feature, 36, 4);
      }
      if (showRef.current.barrios && nombresCerca) {
        for (const feature of current.barrios) consider(feature, feature.tipo === "punto" ? 0 : 22, feature.tipo === "punto" ? 1 : 3);
      } else if (selectedRef.current?.kind === "barrio") {
        const chosen = current.barrios.find((feature) => feature.id === selectedRef.current?.id);
        if (chosen) consider(chosen, 0, 100);
      }
      if (k >= 2.35 && igacRef.current) {
        const carto = igacRef.current;
        const named = carto.d.filter((line) => line.n);
        const drainCap = k >= 4 ? 6 : 3;
        let drainsNamed = 0;
        const seenDrain = new Set<string>();
        for (const line of named) {
          if (drainsNamed >= drainCap) break;
          const name = line.n ?? "";
          if (!name || seenDrain.has(name)) continue;
          const mid = line.c[Math.floor(line.c.length / 2)];
          const at = project(mid[0], mid[1]);
          if (!at || at.x < 8 || at.y < 8 || at.x > width - 8 || at.y > height - 36) continue;
          labels.push({ text: name, x: at.x, y: at.y, priority: 1 });
          seenDrain.add(name);
          drainsNamed += 1;
        }
        const ruralCap = k >= 5 ? 4 : 2;
        let rural = 0;
        for (const place of carto.g) {
          if (rural >= ruralCap) break;
          const at = project(place.p[0], place.p[1]);
          if (!at || at.x < 8 || at.y < 8 || at.x > width - 8 || at.y > height - 36) continue;
          labels.push({ text: place.n, x: at.x, y: at.y - 10, priority: 0 });
          rural += 1;
        }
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
        if (box.x < 2 || box.y < 2 || box.x + box.w > width - 2 || box.y + box.h > height - 28) continue;
        if (placed.some((other) => overlaps(box, other))) continue;
        placed.push(box);
        ctx.lineWidth = 3.4;
        ctx.strokeStyle = "rgba(255, 251, 235, 0.96)";
        ctx.strokeText(label.text, label.x, label.y);
        ctx.fillStyle = "#1c1917";
        ctx.fillText(label.text, label.x, label.y);
        shown += 1;
      }

      if (showRef.current.barrios && barriosCerca) {
        for (const feature of current.barrios) {
          if (feature.tipo !== "punto") continue;
          const at = project(feature.lng, feature.lat);
          if (!at) continue;
          ctx.beginPath();
          ctx.arc(at.x, at.y, selectedRef.current?.id === feature.id ? 4.5 : 3, 0, Math.PI * 2);
          ctx.fillStyle = selectedRef.current?.id === feature.id ? "#854d0e" : "#7c2d12";
          ctx.fill();
        }
      }

      canvas.dataset.veredas = String(current.veredas.length);
      canvas.dataset.comunas = String(current.comunas.length);
      canvas.dataset.barrios = String(current.barrios.length);
      canvas.dataset.barriosPoligonos = String(current.barrios.filter((feature) => feature.tipo === "poligono").length);
      canvas.dataset.barriosPuntos = String(current.barrios.filter((feature) => feature.tipo === "punto").length);
      canvas.dataset.barriosSinGeometria = String(current.barrios.filter((feature) => feature.tipo === "sin_geometria").length);
      canvas.dataset.nombres = String(shown);
      canvas.dataset.sinBarrios = current.barriosEstado === "sin_datos" ? "1" : "0";
      canvas.dataset.selected = selectedRef.current?.name ?? "";
      canvas.dataset.zoom = k.toFixed(2);
      canvas.dataset.igacDrenajes = String(igacRef.current?.d.length ?? 0);
      canvas.dataset.igacAgua = String(igacRef.current?.a.length ?? 0);
      canvas.dataset.igacDoble = String(igacRef.current?.dd.length ?? 0);
      canvas.dataset.igacNombres = String(igacRef.current?.g.length ?? 0);
      canvas.dataset.nivel = nombresCerca ? "nombres" : barriosCerca ? "barrios" : current.comunas.length ? "comunas" : "municipio";
      canvas.dataset.precision = current.barriosPrecision ?? "";
    };
    drawRef.current = draw;

    const hit = (clientX: number, clientY: number) => {
      const current = packRef.current;
      const rect = canvas.getBoundingClientRect();
      if (!current) return null;
      const projection = geoMercator().fitExtent([[18, 18], [rect.width - 18, rect.height - 36]], outlineOf() as never);
      const { k, x, y } = view.current;
      const sx = (clientX - rect.left - x) / k;
      const sy = (clientY - rect.top - y) / k;
      const ll = projection.invert?.([sx, sy]);
      if (!ll) return null;
      const [lng, lat] = ll;
      const barriosCerca = cercaDeBarrios(k);
      if (showRef.current.barrios && barriosCerca) {
        const point = current.barrios.find((feature) => {
          if (feature.tipo !== "punto") return false;
          const at = projection([feature.lng, feature.lat]);
          if (!at) return false;
          const px = at[0] * k + x + rect.left;
          const py = at[1] * k + y + rect.top;
          return Math.hypot(px - clientX, py - clientY) < 12;
        });
        if (point) return point;
        const barrio = current.barrios.find((feature) => pointInFeature(feature, lng, lat));
        if (barrio) return barrio;
      }
      if (showRef.current.comunas) {
        const comuna = current.comunas.find((feature) => pointInFeature(feature, lng, lat));
        if (comuna) return comuna;
      }
      if (!showRef.current.veredas) return null;
      return current.veredas.find((feature) => pointInFeature(feature, lng, lat)) ?? null;
    };

    draw();
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const mx = event.clientX - rect.left;
      const my = event.clientY - rect.top;
      const next = Math.max(1, Math.min(12, view.current.k * (event.deltaY < 0 ? 1.12 : 0.9)));
      const scale = next / view.current.k;
      view.current.x = mx - (mx - view.current.x) * scale;
      view.current.y = my - (my - view.current.y) * scale;
      view.current.k = next;
      draw();
    };
    const onDown = (event: PointerEvent) => {
      pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
      canvas.setPointerCapture(event.pointerId);
      if (pointers.current.size === 2) {
        const [a, b] = [...pointers.current.values()];
        pinch.current = { dist: Math.hypot(a.x - b.x, a.y - b.y), k: view.current.k };
        drag.current = { x: event.clientX, y: event.clientY, moved: true };
        return;
      }
      drag.current = { x: event.clientX, y: event.clientY, moved: false };
    };
    const onMove = (event: PointerEvent) => {
      if (pointers.current.has(event.pointerId)) pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (pinch.current && pointers.current.size === 2) {
        const [a, b] = [...pointers.current.values()];
        const dist = Math.hypot(a.x - b.x, a.y - b.y);
        const rect = canvas.getBoundingClientRect();
        const mx = (a.x + b.x) / 2 - rect.left;
        const my = (a.y + b.y) / 2 - rect.top;
        const next = Math.max(1, Math.min(12, pinch.current.k * (dist / Math.max(1, pinch.current.dist))));
        const scale = next / view.current.k;
        view.current.x = mx - (mx - view.current.x) * scale;
        view.current.y = my - (my - view.current.y) * scale;
        view.current.k = next;
        draw();
        return;
      }
      if (!drag.current) return;
      const dx = event.clientX - drag.current.x;
      const dy = event.clientY - drag.current.y;
      if (Math.hypot(dx, dy) > 3) drag.current.moved = true;
      view.current.x += dx;
      view.current.y += dy;
      drag.current.x = event.clientX;
      drag.current.y = event.clientY;
      draw();
    };
    const onUp = (event: PointerEvent) => {
      pointers.current.delete(event.pointerId);
      if (pointers.current.size < 2) pinch.current = null;
      const moved = drag.current?.moved;
      drag.current = null;
      if (moved) return;
      const feature = hit(event.clientX, event.clientY);
      if (feature) onSelect(lugarDe(feature));
    };
    canvas.addEventListener("wheel", onWheel, { passive: false });
    canvas.addEventListener("pointerdown", onDown);
    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerup", onUp);
    const observer = new ResizeObserver(() => draw());
    observer.observe(wrap);
    return () => {
      canvas.removeEventListener("wheel", onWheel);
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", onUp);
      observer.disconnect();
    };
  }, [pack, igac, rings, showVeredas, showComunas, showBarrios, selected, onSelect]);

  useEffect(() => {
    if (!focusId || !pack) return;
    const feature = [...pack.veredas, ...pack.comunas, ...pack.barrios].find((item) => item.id === focusId);
    if (!feature) return;
    const wrap = wrapRef.current;
    if (!wrap) return;
    const anchor = feature.tipo === "sin_geometria"
      ? pack.comunas.find((item) => item.rawName === feature.comuna || item.name === feature.comuna)
        ?? pack.veredas.find((item) => (feature.comuna ?? "").toLocaleLowerCase("es-CO").includes(item.name.toLocaleLowerCase("es-CO")))
        ?? null
      : feature;
    if (feature.tipo === "sin_geometria" && !anchor) {
      view.current = { k: 1, x: 0, y: 0 };
      drawRef.current();
      return;
    }
    const zoom = feature.tipo === "sin_geometria" || feature.kind === "comuna" ? 2.15 : feature.tipo === "punto" ? 3.4 : 2.6;
    view.current = { k: zoom, x: 0, y: 0 };
    const outline = rings.length
      ? { type: "Feature" as const, properties: {}, geometry: { type: "Polygon" as const, coordinates: rewindRings(rings) } }
      : null;
    if (outline) {
      const projection = geoMercator().fitExtent([[18, 18], [wrap.clientWidth - 18, wrap.clientHeight - 36]], outline as never);
      const at = anchor ? projection([anchor.lng, anchor.lat]) : null;
      if (at) {
        view.current.x = wrap.clientWidth / 2 - at[0] * view.current.k;
        view.current.y = wrap.clientHeight / 2 - at[1] * view.current.k;
      }
    }
    drawRef.current();
  }, [focusId, pack, rings]);

  const zoomBy = (factor: number) => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const next = Math.max(1, Math.min(12, view.current.k * factor));
    const scale = next / view.current.k;
    let mx = wrap.clientWidth / 2;
    let my = wrap.clientHeight / 2;
    const current = packRef.current;
    if (factor > 1 && current?.barrios.length) {
      const outline = rings.length
        ? { type: "Feature" as const, properties: {}, geometry: { type: "Polygon" as const, coordinates: rewindRings(rings) } }
        : {
            type: "FeatureCollection" as const,
            features: [...current.veredas, ...current.comunas, ...current.barrios]
              .filter((feature) => feature.tipo === "poligono")
              .map((feature) => ({ type: "Feature" as const, properties: {}, geometry: geometryOf(feature) })),
          };
      const projection = geoMercator().fitExtent([[18, 18], [wrap.clientWidth - 18, wrap.clientHeight - 36]], outline as never);
      const lng = current.barrios.reduce((sum, feature) => sum + feature.lng, 0) / current.barrios.length;
      const lat = current.barrios.reduce((sum, feature) => sum + feature.lat, 0) / current.barrios.length;
      const at = projection([lng, lat]);
      if (at) {
        mx = at[0] * view.current.k + view.current.x;
        my = at[1] * view.current.k + view.current.y;
      }
    }
    view.current.x = mx - (mx - view.current.x) * scale;
    view.current.y = my - (my - view.current.y) * scale;
    view.current.k = next;
    if (next === 1) {
      view.current.x = 0;
      view.current.y = 0;
    }
    drawRef.current();
  };

  return (
    <div className="muni-subdiv" data-testid="muni-subdiv">
      <div className="muni-subdiv-bar">
        <strong>{name}</strong>
        <button type="button" className={showVeredas ? "chip on" : "chip"} data-testid="capa-veredas" onClick={() => setShowVeredas((value) => !value)}>Veredas</button>
        {pack && pack.comunas.length > 0 && <button type="button" className={showComunas ? "chip on" : "chip"} data-testid="capa-comunas" onClick={() => setShowComunas((value) => !value)}>Comunas</button>}
        <button type="button" className={showBarrios ? "chip on" : "chip"} data-testid="capa-barrios" onClick={() => setShowBarrios((value) => !value)}>Barrios</button>
        <button type="button" className="chip" data-testid="muni-zoom-in" onClick={() => zoomBy(1.25)}>+</button>
        <button type="button" className="chip" data-testid="muni-zoom-out" onClick={() => zoomBy(0.8)}>−</button>
        <button type="button" className="chip" data-testid="muni-subdiv-cerrar" onClick={onClose}>Cerrar mapa</button>
      </div>
      <div className="muni-subdiv-stage" ref={wrapRef}>
        <canvas ref={canvasRef} data-testid="muni-subdiv-map" />
        {!pack && !error && <p className="muni-subdiv-status">Cargando veredas, comunas y barrios de este municipio…</p>}
        {error && <p className="muni-subdiv-status">{error}</p>}
      </div>
      <ul className="muni-legend" data-testid="muni-leyenda">
        <li><i className="lg-vereda" /> Vereda</li>
        <li><i className="lg-comuna" /> Comuna</li>
        <li><i className="lg-barrio" /> Barrio</li>
        <li><i className="lg-rio" /> Río o drenaje</li>
      </ul>
      {pack && pack.comunas.length > 0 && (
        <p className="muni-subdiv-note" data-testid="nivel-subdivision">Al alejar se ven las comunas o localidades. Al acercar aparecen los límites de barrio y, más cerca, sus nombres.</p>
      )}
      {pack && pack.comunas.length === 0 && pack.barrios.length > 0 && (
        <p className="muni-subdiv-note" data-testid="nivel-subdivision">Al acercar aparecen los límites de barrio y, más cerca, sus nombres.</p>
      )}
      {pack?.nota && <p className="muni-subdiv-note" data-testid="nota-subdivision">{pack.nota}</p>}
      {selected && (
        <p className="muni-subdiv-note" data-testid="lugar-elegido">
          {selected.kind === "barrio" && selected.precision === "sector_dane"
            ? selected.name
            : `${selected.kind === "vereda" ? "Vereda" : selected.kind === "comuna" ? (selected.comunaTipo === "localidad" ? "Localidad" : selected.comunaTipo === "corregimiento" ? "Corregimiento" : "Comuna") : "Barrio"} ${selected.kind === "barrio" ? selected.name.replace(/^barrio\s+/i, "") : selected.name}`}
          {selected.kind === "barrio" && selected.comuna ? ` · ${selected.comuna}` : ""}
          {selected.kind === "barrio" && etiquetaPrecision(selected.precision) ? ` · ${etiquetaPrecision(selected.precision)}` : ""}
          {selected.tipo === "punto" ? " · punto, sin polígono" : ""}
          {" · "}{selected.fuente}
        </p>
      )}
      {pack && <p className="muni-subdiv-attr" data-testid="atribucion-subdivision">{atribucionSubdivision(pack)} {igac ? `${IGAC_CREDIT}. ${IGAC_NOTE}` : ""}</p>}
    </div>
  );
}
