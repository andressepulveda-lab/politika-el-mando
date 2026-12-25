import { useState } from "react";
import { GROUPS, INDICATORS } from "../game/content";
import type { GameState, GroupId, IndicatorId } from "../types";

const SHORT_GROUP: Record<GroupId, string> = {
  campesinos: "Campesinos",
  comerciantes: "Comerciantes",
  transportadores: "Transporte",
  docentes: "Docentes",
  jovenes: "Jóvenes",
  empresarios: "Gremios",
  hogares: "Hogares",
  ambientalistas: "Ambiente",
  victimas: "Víctimas",
};

const SHORT_IND: Record<IndicatorId, string> = {
  agua: "Agua",
  salud: "Salud",
  educacion: "Educación",
  vias: "Vías",
  seguridad: "Seguridad",
  empleo: "Empleo",
  ambiente: "Ambiente",
  finanzas: "Finanzas",
  transparencia: "Transparencia",
  confianza: "Confianza",
  equidad: "Equidad",
  clima: "Riesgo",
  aprobacion: "Aprobación",
};

type Node = {
  id: string;
  label: string;
  value: number;
  x: number;
  y: number;
  kind: "grupo" | "indicador" | "mando";
  weight?: number;
};

export function CausalBoard({ game }: { game: GameState }) {
  const [picked, setPicked] = useState<string | null>(null);
  const groups: Node[] = GROUPS.map((g, i) => ({
    id: g.id,
    label: SHORT_GROUP[g.id] ?? g.label,
    value: game.groups[g.id],
    weight: game.groupWeight[g.id],
    x: 168,
    y: 36 + i * 48,
    kind: "grupo",
  }));
  const indicators: Node[] = INDICATORS.map((ind, i) => ({
    id: ind.id,
    label: SHORT_IND[ind.id] ?? ind.label,
    value: game.indicators[ind.id],
    x: 552,
    y: 28 + i * 34,
    kind: "indicador",
  }));
  const hub: Node = { id: "mando", label: "Mando", value: game.indicators.aprobacion, x: 360, y: 230, kind: "mando" };
  const selected = [...groups, ...indicators, hub].find((n) => n.id === picked) ?? null;

  return (
    <section className="panel causal-panel">
      <header className="panel-head">
        <div>
          <p className="kicker">Red de causalidad</p>
          <h2>Impacto político</h2>
        </div>
      </header>
      <svg viewBox="0 0 720 470" className="causal" role="img" aria-label="Tablero causal">
        <rect width="720" height="470" rx="12" fill="#0b1422" />
        {groups.map((g) => {
          const good = g.value >= 50;
          const width = 1.4 + (g.weight ?? 0.1) * 10;
          const d = `M${g.x + 22} ${g.y} C 250 ${g.y}, 280 ${hub.y}, ${hub.x - 28} ${hub.y}`;
          return <Flow key={`g-${g.id}`} d={d} good={good} width={width} />;
        })}
        {indicators.map((ind) => {
          const good = ind.value >= 50;
          const d = `M${hub.x + 28} ${hub.y} C 470 ${hub.y}, 520 ${ind.y}, ${ind.x - 22} ${ind.y}`;
          return <Flow key={`i-${ind.id}`} d={d} good={good} width={2.2} />;
        })}
        {[...groups, ...indicators, hub].map((node) => (
          <NodeMark key={node.id} node={node} active={picked === node.id} onPick={() => setPicked(node.id)} />
        ))}
      </svg>
      <div className="causal-legend">
        <span><i className="lg-work" /> Positivo / refuerzo</span>
        <span><i className="lg-crisis" /> Negativo / riesgo</span>
        <span>Grosor = peso del grupo en este territorio</span>
      </div>
      {selected && (
        <p className="causal-inspect">
          <strong>{selected.label}</strong>
          {" · "}
          {Math.round(selected.value)}
          {selected.weight != null ? ` · peso territorial ${(selected.weight * 100).toFixed(0)}%` : ""}
          {selected.kind === "grupo" ? " · grupo ciudadano" : selected.kind === "indicador" ? " · indicador de gestión" : " · aprobación del mando"}
        </p>
      )}
      <p className="fine">Los nueve grupos se ponderan con el perfil real del territorio: ruralidad, PDET y región. Pulse un nodo para inspeccionarlo.</p>
    </section>
  );
}

function Flow({ d, good, width }: { d: string; good: boolean; width: number }) {
  const color = good ? "#22C55E" : "#EF4444";
  return (
    <g>
      <path d={d} fill="none" stroke={color} strokeWidth={width} opacity="0.85" className="flow" />
      <circle r={Math.max(2.2, width * 0.7)} fill={color}>
        <animateMotion dur={good ? "2.6s" : "3.2s"} repeatCount="indefinite" path={d} />
      </circle>
    </g>
  );
}

function NodeMark({ node, active, onPick }: { node: Node; active: boolean; onPick: () => void }) {
  const ring = node.value >= 55 ? "#22C55E" : node.value >= 42 ? "#EAB308" : "#EF4444";
  const r = node.kind === "mando" ? 26 : 16;
  return (
    <g transform={`translate(${node.x} ${node.y})`} className="causal-node" onClick={onPick} style={{ cursor: "pointer" }}>
      <circle r={r + 4} fill="none" stroke={ring} strokeWidth={active ? 3 : 1.6} opacity="0.95" />
      <circle r={r} fill="#122033" stroke="#38BDF8" strokeWidth="1" />
      <circle r={r + 10} fill="transparent" />
      <text textAnchor="middle" y="4" fill="#F8FAFC" fontSize={node.kind === "mando" ? 12 : 11} fontWeight="700">
        {Math.round(node.value)}
      </text>
      <text
        textAnchor={node.kind === "indicador" ? "start" : node.kind === "grupo" ? "end" : "middle"}
        x={node.kind === "indicador" ? 26 : node.kind === "grupo" ? -26 : 0}
        y={node.kind === "mando" ? 44 : 4}
        fill="#E2E8F0"
        fontSize="12"
      >
        {node.label}
      </text>
    </g>
  );
}
