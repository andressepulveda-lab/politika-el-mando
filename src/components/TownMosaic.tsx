import { useEffect, useRef, useState } from "react";
import { climateFor, drawPainted, loadPaint, type Climate, type PaintPack } from "../game/cityPaint";
import { makeProjector, pointInMap, unionBbox, type MuniMap } from "../game/territorio";

const FILL: Record<Climate, string> = {
  caliente: "#c4843a",
  montana: "#4f7a52",
  costa: "#d2a24a",
  pacifico: "#3f6d58",
  llano: "#c4a04a",
};

export function TownMosaic({
  maps,
  selected,
  nation,
  onSelect,
}: {
  maps: [string, MuniMap][];
  selected: string | null;
  nation: boolean;
  onSelect: (id: string) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const packs = useRef<Partial<Record<Climate, PaintPack>>>({});
  const view = useRef({ x: 0, y: 0, zoom: 1 });
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<number | null>(null);
  const [ready, setReady] = useState(0);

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
    const canvas = canvasRef.current;
    if (!canvas || maps.length === 0) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let frame = 0;
    const width = 720;
    const height = nation ? 760 : 560;
    const bbox = unionBbox(maps.map(([, map]) => map));
    const project = makeProjector(bbox, width, height, 28);
    const names = new Map(maps.map(([id, map]) => [id, map.nombre]));

    const draw = (now: number) => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(1.5, window.devicePixelRatio || 1);
      if (canvas.width !== Math.floor(rect.width * dpr) || canvas.height !== Math.floor(rect.height * dpr)) {
        canvas.width = Math.max(1, Math.floor(rect.width * dpr));
        canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, rect.width, rect.height);
      const sky = ctx.createLinearGradient(0, 0, 0, rect.height);
      sky.addColorStop(0, "#f6d7a2");
      sky.addColorStop(0.42, "#e0a15a");
      sky.addColorStop(1, "#6d7d45");
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, rect.width, rect.height);
      const sx = (rect.width / width) * view.current.zoom;
      const sy = (rect.height / height) * view.current.zoom;
      ctx.save();
      ctx.translate(view.current.x, view.current.y);
      for (const [id, map] of maps) {
        const climate = climateFor(id);
        ctx.beginPath();
        for (const ring of map.rings) {
          ring.forEach(([lng, lat], index) => {
            const [x, y] = project.xy(lng, lat);
            if (index === 0) ctx.moveTo(x * sx, y * sy);
            else ctx.lineTo(x * sx, y * sy);
          });
          ctx.closePath();
        }
        ctx.fillStyle = selected === id ? "#f6e2a8" : FILL[climate];
        ctx.globalAlpha = selected === id ? 0.96 : 0.92;
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.strokeStyle = selected === id ? "#fff7d6" : "rgba(62, 38, 16, 0.62)";
        ctx.lineWidth = selected === id ? 1.8 : nation ? 0.6 : 0.9;
        ctx.stroke();
      }
      const placed: { x: number; y: number }[] = [];
      const placedLabels: { x: number; y: number; w: number; h: number }[] = [];
      const base = nation ? 11 : maps.length <= 4 ? 42 : maps.length > 80 ? 16 : 26;
      const size = base * Math.min(1.8, Math.max(0.7, view.current.zoom));
      for (const [id, map] of maps) {
        const [x, y] = project.xy(map.lng, map.lat);
        const px = x * sx;
        const py = y * sy;
        const crowded = placed.some((spot) => (spot.x - px) ** 2 + (spot.y - py) ** 2 < (size * 0.72) ** 2);
        if (!crowded || selected === id) placed.push({ x: px, y: py });
        const pack = packs.current[climateFor(id)];
        const house = pack?.street[0] ?? pack?.houses[id.charCodeAt(id.length - 1) % Math.max(1, pack?.houses.length ?? 1)];
        const church = pack?.civic.church?.[0];
        const scale = selected === id ? size * 1.35 : size;
        if (house) drawPainted(ctx, house, px, py + 2, scale);
        if (church && (!nation || selected === id || view.current.zoom > 1.4)) {
          drawPainted(ctx, church, px + scale * 0.38, py - scale * 0.04, scale * 0.86);
        }
        const car = pack?.vehicles.carro;
        if (car && (!nation || view.current.zoom > 1.3)) {
          const t = (now / 1800 + id.length) % 1;
          drawPainted(ctx, car, px - 12 + t * 24, py + 8, Math.max(8, scale * 0.34));
        }
        const reveal = selected === id || maps.length <= 12 || view.current.zoom >= (nation ? 1.7 : 1.28);
        if (reveal) {
          ctx.font = "12px IBM Plex Sans, sans-serif";
          const label = names.get(id) ?? id;
          const tw = ctx.measureText(label).width;
          const box = { x: px - tw / 2 - 6, y: py - scale - 18, w: tw + 12, h: 16 };
          const hit = placedLabels.some((item) => box.x < item.x + item.w + 4 && box.x + box.w + 4 > item.x && box.y < item.y + item.h + 3 && box.y + box.h + 3 > item.y);
          if (!hit || selected === id) {
            placedLabels.push(box);
            ctx.fillStyle = "rgba(20, 14, 10, 0.78)";
            ctx.fillRect(box.x, box.y, box.w, box.h);
            ctx.fillStyle = "#fde68a";
            ctx.fillText(label, box.x + 6, box.y + 12);
          }
        }
      }
      ctx.restore();
      frame = window.requestAnimationFrame(draw);
    };
    frame = window.requestAnimationFrame(draw);
    return () => window.cancelAnimationFrame(frame);
  }, [maps, selected, nation, ready]);

  const pick = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas || maps.length === 0) return;
    const rect = canvas.getBoundingClientRect();
    const width = 720;
    const height = nation ? 760 : 560;
    const bbox = unionBbox(maps.map(([, map]) => map));
    const project = makeProjector(bbox, width, height, 28);
    const sx = (rect.width / width) * view.current.zoom;
    const sy = (rect.height / height) * view.current.zoom;
    const cx = (clientX - rect.left - view.current.x) / sx;
    const cy = (clientY - rect.top - view.current.y) / sy;
    const midLat = (bbox[1] + bbox[3]) / 2;
    const kx = Math.max(0.2, Math.cos((midLat * Math.PI) / 180));
    const spanX = Math.max(0.0001, (bbox[2] - bbox[0]) * kx);
    const spanY = Math.max(0.0001, bbox[3] - bbox[1]);
    const ox = (width - spanX * project.scale) / 2;
    const oy = (height - spanY * project.scale) / 2;
    const lng = bbox[0] + (cx - ox) / (kx * project.scale);
    const lat = bbox[3] - (cy - oy) / project.scale;
    const hit = maps.find(([, map]) => pointInMap(lng, lat, map));
    if (hit) {
      onSelect(hit[0]);
      return;
    }
    let best = maps[0][0];
    let bestD = Infinity;
    for (const [id, map] of maps) {
      const [x, y] = project.xy(map.lng, map.lat);
      const d = (x - cx) ** 2 + (y - cy) ** 2;
      if (d < bestD) {
        bestD = d;
        best = id;
      }
    }
    onSelect(best);
  };

  return (
    <canvas
      ref={canvasRef}
      data-testid="town-mosaic"
      aria-label="Municipios animados"
      style={{ display: "block", width: "100%", height: "100%", minHeight: 340, background: "#c9844a", cursor: "pointer", touchAction: "none" }}
      onPointerDown={(event) => {
        pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
        if (pointers.current.size === 2) {
          const pts = [...pointers.current.values()];
          pinch.current = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        }
        drag.current = { x: event.clientX, y: event.clientY, moved: false };
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerMove={(event) => {
        if (pointers.current.has(event.pointerId)) pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
        if (pointers.current.size === 2 && pinch.current) {
          const pts = [...pointers.current.values()];
          const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
          view.current.zoom = Math.max(0.7, Math.min(4.2, view.current.zoom * (dist / pinch.current)));
          pinch.current = dist;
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
      onWheel={(event) => {
        event.preventDefault();
        view.current.zoom = Math.max(0.7, Math.min(4.2, view.current.zoom * (event.deltaY > 0 ? 0.9 : 1.1)));
      }}
    />
  );
}
