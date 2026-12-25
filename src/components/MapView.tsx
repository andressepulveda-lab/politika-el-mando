import { geoMercator, geoPath } from "d3-geo";
import { useEffect, useMemo, useState } from "react";
import type { Territory } from "../types";

type Layer = "poblacion" | "presupuesto" | "irca" | "mdm" | "alertas";

interface GeoFeature {
  type: "Feature";
  properties: { id?: string; name: string; departmentId?: string };
  geometry: { type: string; coordinates: unknown };
}

export function MapView({
  territories,
  departments,
  active,
  layer,
  onLayer,
  onSelect,
}: {
  territories: Territory[];
  departments: Territory[];
  active: Territory;
  layer: Layer;
  onLayer: (layer: Layer) => void;
  onSelect: (id: string) => void;
}) {
  const [deptGeo, setDeptGeo] = useState<GeoFeature[]>([]);
  const [muniGeo, setMuniGeo] = useState<GeoFeature[]>([]);

  useEffect(() => {
    fetch("/data/departments.geojson")
      .then((r) => r.json())
      .then((g) => setDeptGeo(g.features));
    fetch("/data/municipalities.geojson")
      .then((r) => r.json())
      .then((g) => setMuniGeo(g.features));
  }, []);

  const byId = useMemo(() => {
    const map = new Map<string, Territory>();
    for (const t of [...departments, ...territories]) map.set(t.id, t);
    return map;
  }, [departments, territories]);

  const [scope, setScope] = useState<"pais" | "territorio">(active.kind === "nacion" ? "pais" : "territorio");
  const [picked, setPicked] = useState<string | null>(null);
  const zoomDept = scope === "territorio" && active.kind !== "nacion" ? active.departmentId : null;
  const features = zoomDept ? muniGeo.filter((f) => f.properties.departmentId === zoomDept) : deptGeo;

  const path = useMemo(() => {
    const collection = { type: "FeatureCollection" as const, features: features as never[] };
    const projection = geoMercator();
    if (features.length) {
      projection.fitExtent(
        [
          [16, 16],
          [520, 560],
        ],
        collection as never,
      );
    }
    return geoPath(projection);
  }, [features]);

  function valueOf(id: string | undefined): number {
    if (!id) return 0;
    const t = byId.get(id);
    if (!t) return 0;
    if (layer === "poblacion") return t.facts.population.value ?? 0;
    if (layer === "presupuesto") return t.facts.oec?.ingresosTotales ?? 0;
    if (layer === "irca") return t.facts.irca?.value ?? 0;
    if (layer === "mdm") return t.facts.mdm?.value ?? 0;
    return (t.pdet ? 40 : 0) + ((t.facts.irca?.value ?? 0) > 35 ? 40 : 0) + (t.border ? 10 : 0);
  }

  const values = features.map((f) => valueOf(f.properties.id ?? (zoomDept ? undefined : f.properties.id)));
  const max = Math.max(1, ...values);

  return (
    <section className="panel map-panel">
      <header className="panel-head">
        <div>
          <p className="kicker">Mapa</p>
          <h2>{zoomDept ? active.departmentName : "Colombia"}</h2>
        </div>
        <div className="chip-row">
          <button className={scope === "pais" ? "chip on" : "chip"} onClick={() => setScope("pais")}>País</button>
          {active.kind !== "nacion" && (
            <button className={scope === "territorio" ? "chip on" : "chip"} onClick={() => setScope("territorio")}>
              {active.departmentName}
            </button>
          )}
        </div>
        <div className="chip-row">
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
        </div>
      </header>
      <svg viewBox="0 0 540 580" className="map-svg" role="img" aria-label="Mapa de Colombia">
        {features.map((feature, index) => {
          const id = feature.properties.id;
          const v = valueOf(id) / max;
          const fill = colorFor(layer, v);
          const selected = id === active.id || (active.kind === "municipio" && id === active.id);
          return (
            <path
              key={`${feature.properties.name}-${index}`}
              d={path(feature as never) ?? ""}
              fill={fill}
              stroke={selected ? "#f4efe4" : "#1a1814"}
              strokeWidth={selected ? 1.6 : 0.4}
              className="map-shape"
              onClick={() => {
                if (!id) return;
                setPicked(id);
                onSelect(id);
              }}
            >
              <title>{feature.properties.name}</title>
            </path>
          );
        })}
        {active.kind !== "nacion" && (
          <Pin path={path} lon={active.lon} lat={active.lat} crisis={Boolean(active.pdet)} />
        )}
      </svg>
      <p className="fine">
        {picked ? `Seleccionado: ${byId.get(picked)?.name ?? picked}. ` : ""}
        Geometría simplificada geoBoundaries, fuente IGAC/DANE. El color usa el indicador oficial del territorio; si falta, el valor estimado queda marcado en la ficha.
      </p>
    </section>
  );
}

function Pin({ path, lon, lat, crisis }: { path: ReturnType<typeof geoPath>; lon: number; lat: number; crisis: boolean }) {
  const projection = path.projection();
  const point = typeof projection === "function" ? projection([lon, lat]) : null;
  if (!point || !Number.isFinite(point[0]) || !Number.isFinite(point[1])) return null;
  return (
    <g className="pin" transform={`translate(${point[0]} ${point[1]})`}>
      <circle r="7" fill={crisis ? "#b42318" : "#c4a35a"} />
      <circle r="12" fill="none" stroke={crisis ? "#b42318" : "#c4a35a"} className="pin-ring" />
    </g>
  );
}

function colorFor(layer: Layer, t: number): string {
  const x = Math.max(0, Math.min(1, t));
  if (layer === "irca" || layer === "alertas") {
    const r = Math.round(40 + x * 160);
    const g = Math.round(120 - x * 70);
    return `rgb(${r},${g},70)`;
  }
  const r = Math.round(232 - x * 140);
  const g = Math.round(214 - x * 70);
  const b = Math.round(170 - x * 90);
  return `rgb(${r},${g},${b})`;
}
