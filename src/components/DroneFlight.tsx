import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { Map as MapLibreMap, setWorkerUrl } from "maplibre-gl";
import maplibreWorker from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import "maplibre-gl/dist/maplibre-gl.css";
import { metersBetween, type UrbanMap } from "../game/osmUrban";

setWorkerUrl(maplibreWorker);

function droneFocus(map: UrbanMap) {
  const squares = map.pois.filter((poi) => poi.kind === "square" && Number.isFinite(poi.lat) && Number.isFinite(poi.lng));
  const scored = squares.map((poi) => {
    let near = 0;
    for (const building of map.buildings) {
      const point = building.coords[0];
      if (!point) continue;
      if (metersBetween({ lat: point[1], lng: point[0] }, poi) < 380) near += 1;
      if (near >= 18) break;
    }
    return { poi, near, dist: metersBetween(poi, map.center) };
  }).sort((a, b) => b.near - a.near || a.dist - b.dist);
  const best = scored[0];
  if (best && best.near >= 8 && best.dist < 1800) return { lat: best.poi.lat, lng: best.poi.lng };
  return map.center;
}

function ring(coords: [number, number][]) {
  if (coords.length < 3) return null;
  const closed = coords[0][0] === coords[coords.length - 1][0] && coords[0][1] === coords[coords.length - 1][1]
    ? coords
    : [...coords, coords[0]];
  return closed;
}

export function DroneFlight({ map, name, onDone }: { map: UrbanMap; name: string; onDone: () => void }) {
  const host = useRef<HTMLDivElement | null>(null);
  const done = useRef(onDone);
  done.current = onDone;

  useEffect(() => {
    if (!host.current) return;
    const focus = droneFocus(map);
    const cap = window.innerWidth < 500 ? 280 : 640;
    const near = [...map.buildings].sort((a, b) => {
      const da = Math.hypot((a.coords[0]?.[1] ?? 0) - focus.lat, (a.coords[0]?.[0] ?? 0) - focus.lng);
      const db = Math.hypot((b.coords[0]?.[1] ?? 0) - focus.lat, (b.coords[0]?.[0] ?? 0) - focus.lng);
      return da - db;
    }).slice(0, cap);
    const buildings = near.flatMap((building) => {
      const closed = ring(building.coords);
      if (!closed) return [];
      const height = building.heightM && building.heightM >= 3 ? building.heightM : Math.max(4, building.levels * 3);
      return [{
        type: "Feature" as const,
        properties: { height },
        geometry: { type: "Polygon" as const, coordinates: [closed] },
      }];
    });
    const roadDist = (coords: [number, number][]) => {
      const mid = coords[Math.floor(coords.length / 2)] ?? coords[0];
      return mid ? Math.hypot(mid[1] - focus.lat, mid[0] - focus.lng) : 99;
    };
    const roads = [...map.roads].sort((a, b) => roadDist(a.coords) - roadDist(b.coords)).slice(0, 420).flatMap((road) => road.coords.length < 2 ? [] : [{
      type: "Feature" as const,
      properties: {},
      geometry: { type: "LineString" as const, coordinates: road.coords },
    }]);
    const waters = [...map.waters].sort((a, b) => roadDist(a.coords) - roadDist(b.coords)).slice(0, 80).flatMap((water) => water.coords.length < 2 ? [] : [{
      type: "Feature" as const,
      properties: {},
      geometry: { type: "LineString" as const, coordinates: water.coords },
    }]);
    let gl: MapLibreMap;
    try {
      gl = new MapLibreMap({
        container: host.current,
        style: {
          version: 8,
          sources: {
            terrain: {
              type: "raster-dem",
              tiles: ["https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"],
              tileSize: 256,
              maxzoom: 15,
              encoding: "terrarium",
              attribution: "Terreno: Mapzen / AWS Terrain Tiles, SRTM",
            },
            huellas: { type: "geojson", data: { type: "FeatureCollection", features: buildings } },
            vias: { type: "geojson", data: { type: "FeatureCollection", features: roads } },
            aguas: { type: "geojson", data: { type: "FeatureCollection", features: waters } },
          },
          layers: [
            { id: "fondo", type: "background", paint: { "background-color": "#1c2834" } },
            { id: "relieve", type: "hillshade", source: "terrain", paint: { "hillshade-exaggeration": 0.45 } },
            { id: "aguas", type: "line", source: "aguas", paint: { "line-color": "#3b82a0", "line-width": 2 } },
            { id: "vias", type: "line", source: "vias", paint: { "line-color": "#d6c4a1", "line-width": 1.4 } },
            { id: "huellas-piso", type: "fill", source: "huellas", paint: { "fill-color": "#e7c48a", "fill-opacity": 0.92 } },
            {
              id: "huellas",
              type: "fill-extrusion",
              source: "huellas",
              paint: {
                "fill-extrusion-color": "#f0d7a4",
                "fill-extrusion-height": ["get", "height"],
                "fill-extrusion-opacity": 0.94,
              },
            },
          ],
        },
        center: [focus.lng, focus.lat],
        zoom: 14.7,
        pitch: 62,
        bearing: -28,
        attributionControl: { compact: true },
      });
    } catch {
      done.current();
      return;
    }
    const resize = () => gl.resize();
    gl.on("load", resize);
    window.setTimeout(resize, 80);
    const start = window.setTimeout(() => {
      gl.easeTo({ center: [focus.lng, focus.lat], zoom: 16.4, pitch: 52, bearing: 12, duration: 5200 });
    }, 400);
    const end = window.setTimeout(() => done.current(), 6200);
    return () => {
      window.clearTimeout(start);
      window.clearTimeout(end);
      gl.remove();
    };
  }, [map]);

  return createPortal(
    <div className="drone-flight" data-testid="drone-flight">
      <div ref={host} className="drone-map" />
      <div className="drone-caption">
        <strong>Vuelo sobre {name}</strong>
        <span>Terreno abierto y huellas del municipio. Baja hasta la plaza.</span>
        <button type="button" className="primary" data-testid="drone-skip" onClick={onDone}>Omitir vuelo</button>
      </div>
    </div>,
    document.body,
  );
}
