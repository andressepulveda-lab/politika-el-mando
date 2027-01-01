import { useEffect, useRef } from "react";
import type { EmergencyPlan, EmergencyCrisis } from "../types";
import { isDrivable, metersBetween, type UrbanMap, type UrbanPoi } from "../game/osmUrban";

interface Camera {
  x: number;
  y: number;
  zoom: number;
}

export function UrbanIsoMap({
  map,
  crisis,
  plan,
  night,
  rain,
  paused,
  speed,
  routeCut,
  families,
  focusRisk,
  onRoad,
  onSchool,
  onPoi,
}: {
  map: UrbanMap;
  crisis: EmergencyCrisis | null;
  plan: EmergencyPlan;
  night: boolean;
  rain: boolean;
  paused: boolean;
  speed: number;
  routeCut: boolean;
  families: number;
  focusRisk: boolean;
  onRoad: (point: { lat: number; lng: number }) => void;
  onSchool: (school: UrbanPoi) => void;
  onPoi?: (poi: UrbanPoi) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const cam = useRef<Camera>({ x: 0, y: 0, zoom: 1 });
  const fitRef = useRef(1);
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const tick = useRef(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let frame = 0;
    let last = performance.now();

    const project = (lat: number, lng: number) => {
      const kx = 111320 * Math.cos((map.center.lat * Math.PI) / 180);
      const x = (lng - map.center.lng) * kx;
      const y = (lat - map.center.lat) * 110540;
      const s = fitRef.current;
      return { x: (x - y) * 0.86 * s, y: (x + y) * 0.5 * s };
    };

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const span = Math.max(900, map.radiusM * 2.15);
      fitRef.current = Math.min(rect.width || 1, rect.height || 1) / span;
    };
    resize();

    if (focusRisk && crisis) {
      const p = project(crisis.riskLat, crisis.riskLng);
      cam.current.x = -p.x * 0.35;
      cam.current.y = -p.y * 0.35 + 12;
      cam.current.zoom = 1.05;
    }

    const draw = (now: number) => {
      const dt = Math.min(48, now - last);
      last = now;
      if (!paused) tick.current += dt * speed;
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = night ? "#0b1724" : "#1d3a2a";
      ctx.fillRect(0, 0, w, h);

      ctx.save();
      ctx.translate(w / 2 + cam.current.x, h / 2 + cam.current.y);
      ctx.scale(cam.current.zoom, cam.current.zoom);

      const blockScale = Math.max(0.45, fitRef.current * 18);
      for (const block of map.blocks) {
        const p = project(block.lat, block.lng);
        const shade = night ? 28 + block.tone * 18 : 70 + block.tone * 40;
        const bw = block.w * blockScale;
        const bh = block.h * blockScale;
        ctx.fillStyle = `rgb(${shade + 20}, ${shade + 8}, ${shade - 6})`;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y - bh * 0.35);
        ctx.lineTo(p.x + bw * 0.55, p.y);
        ctx.lineTo(p.x, p.y + bh * 0.35);
        ctx.lineTo(p.x - bw * 0.55, p.y);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = night ? "#243044" : "#8a6a45";
        ctx.fillRect(p.x - 3, p.y - bh * 0.7, 6, bh * 0.45);
        if (night) {
          ctx.fillStyle = "rgba(250, 204, 21, 0.7)";
          ctx.fillRect(p.x - 1, p.y - bh * 0.55, 2, 2);
        }
      }

      for (const water of map.waters) {
        if (water.coords.length < 2) continue;
        ctx.beginPath();
        water.coords.forEach(([lng, lat], i) => {
          const p = project(lat, lng);
          if (i === 0) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
        });
        ctx.strokeStyle = crisis?.kind === "inundacion" ? "#38bdf8" : "#1d4ed8";
        ctx.lineWidth = water.waterway === "river" ? 7 : 3.5;
        ctx.lineJoin = "round";
        ctx.stroke();
        if (water.name && water.waterway === "river") {
          const mid = water.coords[Math.floor(water.coords.length / 2)];
          if (mid) {
            const label = project(mid[1], mid[0]);
            ctx.lineWidth = 3;
            ctx.strokeStyle = "rgba(7, 16, 24, 0.85)";
            ctx.font = "12px IBM Plex Sans, sans-serif";
            ctx.strokeText(water.name, label.x + 8, label.y - 8);
            ctx.fillStyle = "#e0f2fe";
            ctx.fillText(water.name, label.x + 8, label.y - 8);
          }
        }
      }

      const ranks: Record<string, { color: string; width: number }> = {
        trunk: { color: "#f8e7b0", width: 4.2 },
        primary: { color: "#f3dd9a", width: 3.6 },
        secondary: { color: "#e8d7a2", width: 3 },
        tertiary: { color: "#d6c48a", width: 2.4 },
      };
      for (const road of map.roads) {
        if (!isDrivable(road.highway) || road.coords.length < 2) continue;
        ctx.beginPath();
        road.coords.forEach(([lng, lat], i) => {
          const p = project(lat, lng);
          if (i === 0) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
        });
        const style = ranks[road.highway] ?? { color: night ? "#64748b" : "#c4b48a", width: 1.6 };
        ctx.strokeStyle = road.bridge ? "#f59e0b" : style.color;
        ctx.lineWidth = road.bridge ? style.width + 1.2 : style.width;
        ctx.stroke();
      }

      if (crisis && (crisis.kind === "inundacion" || routeCut)) {
        const p = project(crisis.riskLat, crisis.riskLng);
        ctx.fillStyle = "rgba(14, 165, 233, 0.28)";
        ctx.beginPath();
        ctx.ellipse(p.x, p.y + 8, 46, 22, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      if (plan.route.length > 1) {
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
      }

      const cars = map.roads.filter((road) => isDrivable(road.highway) && road.coords.length > 2).slice(0, 18);
      cars.forEach((road, idx) => {
        const span = road.coords.length - 1;
        const t = ((tick.current / 1800) * (0.4 + (idx % 5) * 0.08) + idx * 0.13) % 1;
        const i = Math.min(span - 1, Math.floor(t * span));
        const a = road.coords[i];
        const b = road.coords[i + 1];
        if (!a || !b) return;
        const lat = a[1] + (b[1] - a[1]) * ((t * span) % 1);
        const lng = a[0] + (b[0] - a[0]) * ((t * span) % 1);
        const p = project(lat, lng);
        ctx.fillStyle = idx % 4 === 0 ? "#f8fafc" : "#38bdf8";
        ctx.fillRect(p.x - 2, p.y - 1.5, 5, 3);
      });

      if (plan.route.length > 1 && families >= 0) {
        const t = paused ? 0.35 : (tick.current / 2400) % 1;
        const i = Math.min(plan.route.length - 2, Math.floor(t * (plan.route.length - 1)));
        const a = plan.route[i];
        const b = plan.route[i + 1];
        if (!a || !b) return;
        const p = project(a.lat + (b.lat - a.lat) * 0.5, a.lng + (b.lng - a.lng) * 0.5);
        ctx.fillStyle = "#ef4444";
        ctx.fillRect(p.x - 4, p.y - 3, 9, 5);
      }

      for (const poi of map.pois) {
        const p = project(poi.lat, poi.lng);
        const marked = plan.marks.some((item) => item.id === poi.id) || plan.shelterId === poi.id;
        if (poi.kind === "school") {
          ctx.fillStyle = marked ? "#22c55e" : "#86efac";
          ctx.beginPath();
          ctx.arc(p.x, p.y, marked ? 7 : 5, 0, Math.PI * 2);
          ctx.fill();
          if (marked) {
            ctx.fillStyle = "#052e16";
            ctx.font = "10px IBM Plex Sans, sans-serif";
            ctx.fillText("Marcado", p.x + 8, p.y - 6);
          }
        } else if (poi.kind === "hospital" || poi.kind === "clinic") {
          ctx.fillStyle = marked ? "#fb7185" : "#f87171";
          ctx.fillRect(p.x - 4, p.y - 4, 8, 8);
        } else if (poi.kind === "police" || poi.kind === "square" || poi.kind === "park") {
          ctx.fillStyle = marked ? "#facc15" : "#93c5fd";
          ctx.fillRect(p.x - 3, p.y - 3, 6, 6);
        }
      }

      for (const item of plan.marks) {
        const p = project(item.lat, item.lng);
        ctx.strokeStyle = "#facc15";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 10, 0, Math.PI * 2);
        ctx.stroke();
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
        ctx.fillStyle = "#fff7ed";
        ctx.font = "11px IBM Plex Sans, sans-serif";
        ctx.fillText(routeCut ? "Situación agravada" : "Punto de la situación", p.x + 10, p.y - 10);
      }

      ctx.restore();

      if (rain) {
        ctx.strokeStyle = "rgba(186, 230, 253, 0.45)";
        ctx.lineWidth = 1;
        for (let i = 0; i < 70; i++) {
          const x = (i * 47 + tick.current * 0.2) % w;
          const y = (i * 89 + tick.current * 0.55) % h;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x - 3, y + 9);
          ctx.stroke();
        }
      }

      frame = window.requestAnimationFrame(draw);
    };
    frame = window.requestAnimationFrame(draw);
    const onResize = () => resize();
    window.addEventListener("resize", onResize);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("resize", onResize);
    };
  }, [map, crisis, plan, night, rain, paused, speed, routeCut, families, focusRisk]);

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
      className="urban-iso"
      data-testid="urban-iso"
      onPointerDown={(event) => {
        drag.current = { x: event.clientX, y: event.clientY, moved: false };
        (event.target as HTMLCanvasElement).setPointerCapture(event.pointerId);
      }}
      onPointerMove={(event) => {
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
        const moved = drag.current?.moved;
        drag.current = null;
        if (moved) return;
        const point = toLatLng(event.clientX, event.clientY);
        if (!point) return;
        const poi = [...map.pois].sort((a, b) => metersBetween(a, point) - metersBetween(b, point))[0];
        if (poi && metersBetween(poi, point) < 100) {
          if (poi.kind === "school") onSchool(poi);
          else onPoi?.(poi);
          return;
        }
        onRoad(point);
      }}
      onWheel={(event) => {
        event.preventDefault();
        cam.current.zoom = Math.max(0.55, Math.min(2.4, cam.current.zoom + (event.deltaY > 0 ? -0.08 : 0.08)));
      }}
    />
  );
}
