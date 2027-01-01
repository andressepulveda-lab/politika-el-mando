import { geoMercator, geoPath } from "d3-geo";
import { useEffect, useMemo, useState } from "react";
import { Term } from "./Term";
import type { GameState, Territory } from "../types";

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

  useEffect(() => {
    fetch("/data/play/geo-departments.json")
      .then((r) => r.json())
      .then((g) => setDeptGeo(g.features));
  }, []);

  useEffect(() => {
    const dept = active.kind === "nacion" ? null : active.departmentId;
    if (!dept) {
      setMuniGeo([]);
      return;
    }
    let cancel = false;
    fetch(`/data/play/geo/${dept}.json`)
      .then((r) => r.json())
      .then((g) => {
        if (!cancel) setMuniGeo(g.features);
      });
    return () => {
      cancel = true;
    };
  }, [active.departmentId, active.kind]);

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
          [18, 18],
          [522, 548],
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
    const local = id === active.id
      ? (game?.security?.alert ? 30 : 0) + (game?.utilities?.protest ? 25 : 0) + (game?.utilities?.sspd && game.utilities.sspd !== "estable" ? 25 : 0)
      : 0;
    return (t.pdet ? 40 : 0) + ((t.facts.irca?.value ?? 0) > 35 ? 40 : 0) + (t.border ? 10 : 0) + local;
  }

  const values = features.map((f) => valueOf(f.properties.id));
  const max = Math.max(1, ...values);
  const crisis = Boolean(game?.crisis) || active.pdet;
  const works = game?.projects.some((p) => p.stage === "obra" || p.stage === "terminada") ?? false;

  return (
    <section className="panel map-panel">
      <header className="panel-head">
        <div>
          <p className="kicker">Mapa táctico</p>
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
      <svg viewBox="0 0 540 566" className="map-svg" role="img" aria-label="Mapa táctico de Colombia">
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
              strokeWidth={selected ? 1.8 : 0.55}
              filter={selected ? "url(#mapGlow)" : undefined}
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
          <Pin path={path} lon={active.lon} lat={active.lat} crisis={crisis} works={works} />
        )}
      </svg>
      <ul className="map-legend">
        <li><i className="lg-crisis" /> Alerta en curso</li>
        <li><i className="lg-work" /> Obra pública</li>
        <li><i className="lg-plan" /> Inversión planificada</li>
      </ul>
      <p className="fine">
        {picked ? `Seleccionado: ${byId.get(picked)?.name ?? picked}. ` : ""}
        Geometría simplificada geoBoundaries, fuente IGAC/DANE. El color usa el indicador oficial; si falta, la ficha lo marca como estimado.
      </p>
    </section>
  );
}

function Pin({
  path,
  lon,
  lat,
  crisis,
  works,
}: {
  path: ReturnType<typeof geoPath>;
  lon: number;
  lat: number;
  crisis: boolean;
  works: boolean;
}) {
  const projection = path.projection();
  const point = typeof projection === "function" ? projection([lon, lat]) : null;
  if (!point || !Number.isFinite(point[0]) || !Number.isFinite(point[1])) return null;
  const color = crisis ? "#EF4444" : works ? "#22C55E" : "#EAB308";
  return (
    <g className="pin" transform={`translate(${point[0]} ${point[1]})`}>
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
