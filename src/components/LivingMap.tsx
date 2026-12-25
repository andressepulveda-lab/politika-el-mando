import { useMemo, useState } from "react";
import { cop } from "../format";
import {
  LIVING_BUILDINGS,
  buildingCost,
  harvestReadyCount,
  seatLabel,
  specOf,
  townLevelLabel,
} from "../game/living";
import type { GameState, LivingBuildingId, LivingPlot, Territory } from "../types";

const TILE_W = 92;
const TILE_H = 46;

const BIOME: Record<Territory["region"], { ground: string; edge: string; water: string; sky: string; hill: string }> = {
  andino: { ground: "#3f8f55", edge: "#2f6b40", water: "#3b82a0", sky: "#8ec5e8", hill: "#2f5d3a" },
  cafetero: { ground: "#4c9448", edge: "#356b34", water: "#2f7f8a", sky: "#9fd0ef", hill: "#3b6b38" },
  ciudad: { ground: "#5b9156", edge: "#3f6d45", water: "#3d7ea6", sky: "#93c5e8", hill: "#3f6d45" },
  caribe: { ground: "#d2b15c", edge: "#b0893d", water: "#1d9bb5", sky: "#7dd3fc", hill: "#c4a15a" },
  pacifico: { ground: "#1f6b45", edge: "#145c3a", water: "#1f6f78", sky: "#86c5b0", hill: "#0f5132" },
  llano: { ground: "#c4b15a", edge: "#a16207", water: "#4f8f78", sky: "#fde68a", hill: "#a8944a" },
  amazonia: { ground: "#166534", edge: "#14532d", water: "#0f766e", sky: "#6ee7b7", hill: "#14532d" },
};

export function LivingMap({
  territory,
  game,
  night,
  expanded = false,
  onBuild,
  onUpgrade,
  onHarvest,
  onRescue,
}: {
  territory: Territory;
  game: GameState;
  night: boolean;
  expanded?: boolean;
  onBuild: (plotId: string, building: LivingBuildingId) => void;
  onUpgrade: (plotId: string) => void;
  onHarvest: (plotId: string | "all") => void;
  onRescue: (plotId: string) => void;
}) {
  const town = game.living;
  const [picked, setPicked] = useState<string | null>(null);
  const biome = BIOME[territory.region] ?? BIOME.andino;
  const plot = town?.plots.find((item) => item.id === picked) ?? null;
  const ready = harvestReadyCount(game);
  const ordered = useMemo(
    () => (town?.plots ?? []).slice().sort((a, b) => a.col + a.row - (b.col + b.row) || a.col - b.col),
    [town],
  );

  if (!town) return null;

  return (
    <div className={`living-map ${night ? "night" : "day"} ${expanded ? "expanded" : ""}`} data-testid="living-map">
      <div className="living-toolbar">
        <strong data-testid="living-level">{townLevelLabel(territory.kind, town.level)}</strong>
        <button className="ghost" data-testid="living-harvest-all" disabled={!ready} onClick={() => onHarvest("all")}>
          Cosechar todo{ready ? ` · ${ready}` : ""}
        </button>
      </div>
      <svg viewBox="150 8 480 340" className="living-svg" role="img" aria-label={`Territorio Vivo de ${territory.name}`}>
        <defs>
          <linearGradient id={`sky-${territory.id}`} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor={night ? "#0b1b3a" : biome.sky} />
            <stop offset="100%" stopColor={night ? "#13233f" : biome.ground} />
          </linearGradient>
        </defs>
        <rect x="150" y="8" width="480" height="340" rx="16" fill={`url(#sky-${territory.id})`} />
        <ellipse cx="230" cy="48" rx="70" ry="20" fill={biome.hill} opacity={night ? 0.45 : 0.8} />
        <ellipse cx="560" cy="44" rx="78" ry="22" fill={biome.hill} opacity={night ? 0.4 : 0.75} />
        {territory.region === "caribe" && <Palm x={86} y={118} night={night} />}
        {territory.region === "caribe" && <Palm x={680} y={126} night={night} />}
        {(territory.region === "pacifico" || territory.region === "amazonia") && (
          <path d="M20 250 C 80 210, 90 300, 40 340" fill="none" stroke={biome.water} strokeWidth="18" opacity="0.85" />
        )}
        {ordered.map((item) => (
          <PlotTile
            key={item.id}
            plot={item}
            biome={biome}
            night={night}
            selected={picked === item.id}
            seat={seatLabel(territory.kind)}
            onPick={() => {
              if (item.harvestReady && item.stage === "lista") {
                onHarvest(item.id);
                return;
              }
              if (item.stage === "elefante") {
                onRescue(item.id);
                return;
              }
              if (item.role === "build") setPicked(item.id);
            }}
          />
        ))}
      </svg>
      {plot && plot.role === "build" && (
        <div className="living-sheet" data-testid="living-sheet">
          {plot.stage === "empty" && (
            <>
              <p className="kicker">Parcela libre</p>
              <div className="living-builds">
                {LIVING_BUILDINGS.map((spec) => (
                  <button
                    key={spec.id}
                    data-testid={`living-build-${spec.id}`}
                    onClick={() => {
                      onBuild(plot.id, spec.id);
                      setPicked(null);
                    }}
                  >
                    <span>{spec.icon} {spec.names[0]}</span>
                    <small>{cop(buildingCost(game, spec.id, 1))}</small>
                  </button>
                ))}
              </div>
            </>
          )}
          {plot.stage === "obra" && plot.building && (
            <p>{specOf(plot.building).names[Math.max(0, (plot.targetLevel || 1) - 1)]} en obra · {Math.round(plot.progress)}%</p>
          )}
          {plot.stage === "lista" && plot.building && (
            <>
              <p className="kicker">{specOf(plot.building).icon} {specOf(plot.building).names[plot.level - 1]} · Nv.{plot.level}</p>
              {plot.level < 3 ? (
                <button className="primary" data-testid="living-upgrade" onClick={() => { onUpgrade(plot.id); setPicked(null); }}>
                  Mejorar a Nivel {plot.level + 1} · {cop(buildingCost(game, plot.building, plot.level + 1))}
                </button>
              ) : (
                <p>Este edificio ya está en el nivel máximo.</p>
              )}
            </>
          )}
          <button className="ghost" onClick={() => setPicked(null)}>Cerrar</button>
        </div>
      )}
    </div>
  );
}

function PlotTile({
  plot,
  biome,
  night,
  selected,
  seat,
  onPick,
}: {
  plot: LivingPlot;
  biome: { ground: string; edge: string; water: string };
  night: boolean;
  selected: boolean;
  seat: string;
  onPick: () => void;
}) {
  const { x, y } = iso(plot.col, plot.row);
  const fill = night
    ? (plot.role === "river" ? "#164e63" : plot.role === "plaza" ? "#78716c" : plot.role === "sede" ? "#57534e" : "#1f3d2a")
    : plot.role === "river" ? biome.water : plot.role === "plaza" ? "#d6c39a" : plot.role === "sede" ? "#c4b59a" : biome.ground;
  const clickable = plot.role === "build" || plot.stage === "elefante" || plot.harvestReady;
  return (
    <g
      className={`living-plot ${selected ? "on" : ""}`}
      data-testid={`living-plot-${plot.id}`}
      data-role={plot.role}
      data-stage={plot.stage}
      transform={`translate(${x} ${y})`}
      onClick={clickable ? onPick : undefined}
      style={{ cursor: clickable ? "pointer" : "default" }}
    >
      <polygon className="living-hit" points={diamond()} fill={fill} stroke={selected ? "#fde68a" : biome.edge} strokeWidth={selected ? 2.4 : 1.2} />
      {plot.role === "plaza" && <Plaza night={night} />}
      {plot.role === "sede" && <Seat name={seat} night={night} />}
      {plot.role === "home" && <Home growth={plot.growth} night={night} />}
      {plot.role === "nature" && plot.stage !== "elefante" && <Tree growth={plot.growth} night={night} />}
      {plot.role === "river" && <path d="M-18 0 C -6 -8, 8 8, 20 0" fill="none" stroke="#e0f2fe" strokeWidth="2" opacity="0.7" />}
      {plot.role === "build" && plot.stage === "empty" && (
        <text y="6" textAnchor="middle" fill="#f8fafc" fontSize="18" fontWeight="700">+</text>
      )}
      {plot.stage === "obra" && <Scaffold progress={plot.progress} />}
      {plot.stage === "lista" && plot.building && <Building kind={plot.building} level={plot.level} night={night} />}
      {plot.stage === "elefante" && <text y="4" textAnchor="middle" fontSize="18">🐘</text>}
      {plot.harvestReady && plot.building && (
        <g transform="translate(16 -28)">
          <g className="living-bubble" data-testid={`living-harvest-${plot.id}`}>
            <circle r="13" fill="#fde68a" stroke="#b45309" strokeWidth="1.4" />
            <text y="5" textAnchor="middle" fontSize="13">{specOf(plot.building).harvestIcon}</text>
          </g>
        </g>
      )}
      {night && (plot.role === "sede" || plot.role === "plaza" || plot.role === "home" || plot.stage === "lista") && (
        <g>
          <rect x="18" y="-2" width="2" height="12" fill="#94a3b8" />
          <circle cx="19" cy="-4" r="3.4" fill="#fde68a" opacity="0.95" />
        </g>
      )}
    </g>
  );
}

function iso(col: number, row: number) {
  return {
    x: 390 + (col - row) * (TILE_W / 2),
    y: 62 + (col + row) * (TILE_H / 2),
  };
}

function diamond() {
  return `0 ${-TILE_H / 2} ${TILE_W / 2} 0 0 ${TILE_H / 2} ${-TILE_W / 2} 0`;
}

function Plaza({ night }: { night: boolean }) {
  return (
    <g>
      <ellipse cy="2" rx="20" ry="10" fill={night ? "#334155" : "#efe6cf"} />
      <rect x="-3" y="-18" width="6" height="16" fill="#f8fafc" />
      <circle cy="-20" r="5" fill="#eab308" />
      <text y="16" textAnchor="middle" fill={night ? "#fde68a" : "#0f1724"} fontSize="8">Plaza</text>
    </g>
  );
}

function Seat({ name, night }: { name: string; night: boolean }) {
  return (
    <g>
      <polygon points="-20 2 0 -14 20 2 20 14 0 24 -20 14" fill={night ? "#1e3a5f" : "#f8fafc"} stroke="#eab308" strokeWidth="1.2" />
      <rect x="-5" y="4" width="10" height="10" fill={night ? "#fde68a" : "#7dd3fc"} />
      <text y="30" textAnchor="middle" fill={night ? "#fde68a" : "#422006"} fontSize="9" fontWeight="700">{name}</text>
    </g>
  );
}

function Home({ growth, night }: { growth: number; night: boolean }) {
  const roof = growth >= 3 ? "#b45309" : growth >= 2 ? "#c2410c" : "#78716c";
  return (
    <g>
      <polygon points="-12 4 0 -6 12 4 12 12 0 18 -12 12" fill={night ? "#334155" : "#f5f0e6"} />
      <polygon points="-13 4 0 -10 13 4" fill={roof} />
      {night && <rect x="-3" y="6" width="5" height="5" fill="#fde68a" />}
      {growth >= 2 && <circle cx="14" cy="10" r="4" fill="#166534" />}
      {growth >= 3 && <rect x="-18" y="8" width="6" height="8" fill={night ? "#1e293b" : "#fef3c7"} />}
    </g>
  );
}

function Tree({ growth, night }: { growth: number; night: boolean }) {
  return (
    <g>
      <rect x="-1.5" y="2" width="3" height="10" fill="#7c4a1e" />
      <circle cy="-2" r={growth >= 2 ? 9 : 7} fill={night ? "#14532d" : "#15803d"} />
    </g>
  );
}

function Scaffold({ progress }: { progress: number }) {
  return (
    <g>
      <rect x="-14" y="-8" width="28" height="18" fill="#f8fafc" stroke="#b45309" />
      <path d="M-14 -8h28M-8 -8v18M8 -8v18" stroke="#b45309" />
      <rect x="-16" y="12" width="32" height="4" rx="2" fill="#1e293b" />
      <rect x="-16" y="12" width={Math.max(4, 32 * (progress / 100))} height="4" rx="2" fill="#eab308" />
    </g>
  );
}

function Building({ kind, level, night }: { kind: LivingBuildingId; level: number; night: boolean }) {
  const spec = specOf(kind);
  const h = 14 + level * 6;
  const wall = night ? "#1e293b" : "#f8fafc";
  const roof = kind === "salud" ? "#ef4444" : kind === "colegio" ? "#2563eb" : kind === "agua" ? "#0284c7" : kind === "cai" ? "#1d4ed8" : kind === "mercado" ? "#d97706" : kind === "solar" ? "#eab308" : kind === "parque" ? "#16a34a" : "#64748b";
  return (
    <g>
      {kind === "solar" ? (
        <>
          <polygon points="-16 8 0 -2 16 8 0 16" fill={night ? "#334155" : "#1d4ed8"} />
          <path d="M-10 6h8M-2 8h8M6 6h8" stroke="#fde68a" strokeWidth="1.4" />
        </>
      ) : kind === "parque" ? (
        <>
          <ellipse cy="6" rx="16" ry="8" fill={night ? "#14532d" : "#22c55e"} />
          <circle cy="2" r="4" fill="#f8fafc" />
        </>
      ) : kind === "via" ? (
        <polygon points="-18 8 0 -2 18 8 0 16" fill="#334155" stroke="#eab308" strokeWidth="1.2" />
      ) : (
        <>
          <polygon points={`-16 6 0 ${6 - h} 16 6 16 ${12} 0 ${20} -16 12`} fill={wall} stroke="#0f1724" strokeWidth="0.8" />
          <polygon points={`-17 6 0 ${1 - h} 17 6`} fill={roof} />
        </>
      )}
      {night && kind !== "via" && <rect x="-3" y="5" width="6" height="5" fill="#fde68a" />}
      <text y={kind === "solar" || kind === "parque" || kind === "via" ? -8 : -h - 2} textAnchor="middle" fontSize="13">{spec.icon}</text>
    </g>
  );
}

function Palm({ x, y, night }: { x: number; y: number; night: boolean }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path d="M0 28 C 2 12, -2 8, 0 0" stroke="#7c4a1e" strokeWidth="3" fill="none" />
      <path d="M0 2 C -16 -6, -18 8, -4 6 C -10 -10, 8 -12, 6 2 C 16 -8, 18 6, 4 6" fill={night ? "#14532d" : "#16a34a"} />
    </g>
  );
}
