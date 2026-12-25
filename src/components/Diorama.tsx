import type { GameState, Territory } from "../types";

const SKY: Record<string, string> = {
  andino: "#8fb7c9",
  cafetero: "#9ec4b0",
  caribe: "#7ec8e3",
  pacifico: "#6aa0b8",
  llano: "#e2c27a",
  amazonia: "#6f9d78",
  ciudad: "#9aa7b5",
};

export function Diorama({ territory, game }: { territory: Territory; game: GameState }) {
  const sky = game.climate === "nina" ? "#5d7384" : game.climate === "nino" ? "#e0b15a" : SKY[territory.region] ?? "#8fb7c9";
  return (
    <section className="panel diorama-panel">
      <header className="panel-head">
        <div>
          <p className="kicker">Impacto visible</p>
          <h2>{territory.name}</h2>
        </div>
        <span className={`mood mood-${game.mood}`}>{game.mood === "calma" ? "Plaza en calma" : game.mood === "tension" ? "Tensión social" : "Paro y protesta"}</span>
      </header>
      <svg viewBox="0 0 640 280" className="diorama" role="img" aria-label={`Diorama de ${territory.name}`}>
        <rect width="640" height="280" fill={sky} />
        <Hills region={territory.region} climate={game.climate} />
        <rect y="210" width="640" height="70" fill={game.climate === "nina" ? "#3f6d62" : "#6d8a4e"} />
        {game.climate === "nina" && <Rain />}
        {game.climate === "nino" && <circle cx="560" cy="48" r="22" fill="#f2d48a" />}
        <Town mood={game.mood} />
        {game.projects.map((project, index) => (
          <Work key={project.id} kind={project.kind} stage={project.stage} progress={project.progress} x={70 + (index % 4) * 140} />
        ))}
      </svg>
      <ul className="work-list">
        {game.projects.length === 0 && <li>Todavía no hay obras en el paisaje. Financie un proyecto para verlo avanzar.</li>}
        {game.projects.map((p) => (
          <li key={p.id}>
            <strong>{p.name}</strong> · {labelStage(p.stage)} · {Math.round(p.progress)}%
          </li>
        ))}
      </ul>
    </section>
  );
}

function labelStage(stage: string) {
  if (stage === "licitacion") return "Licitación";
  if (stage === "obra") return "Obra en marcha";
  if (stage === "terminada") return "Obra terminada";
  return "Elefante blanco";
}

function Hills({ region, climate }: { region: string; climate: string }) {
  const fill = climate === "nino" ? "#b08948" : region === "amazonia" ? "#2f6a45" : region === "caribe" ? "#d7c08a" : "#3f6b4e";
  return (
    <g>
      <path d="M0 210 L80 120 L170 210 Z" fill={fill} />
      <path d="M120 210 L250 90 L390 210 Z" fill={fill} opacity="0.85" />
      <path d="M340 210 L470 130 L640 210 Z" fill={fill} opacity="0.75" />
      {region === "caribe" || region === "pacifico" ? <rect y="188" width="640" height="28" fill="#2f6f8f" opacity="0.85" /> : null}
    </g>
  );
}

function Town({ mood }: { mood: string }) {
  return (
    <g>
      <rect x="286" y="168" width="68" height="42" fill="#f4efe4" />
      <polygon points="280,168 320,142 360,168" fill="#8c3a32" />
      <rect x="312" y="184" width="14" height="26" fill="#1a1814" />
      {mood !== "calma" && (
        <g className="protest">
          <circle cx="250" cy="196" r="5" fill="#1a1814" />
          <circle cx="266" cy="198" r="5" fill="#1a1814" />
          <circle cx="372" cy="197" r="5" fill="#1a1814" />
          <rect x="246" y="176" width="18" height="10" fill="#b42318" />
        </g>
      )}
    </g>
  );
}

function Work({ kind, stage, progress, x }: { kind: string; stage: string; progress: number; x: number }) {
  if (stage === "licitacion") {
    return (
      <g transform={`translate(${x} 150)`}>
        <rect width="54" height="28" fill="#f4efe4" stroke="#1a1814" />
        <text x="6" y="18" fontSize="8" fill="#1a1814">
          LICITA
        </text>
      </g>
    );
  }
  if (stage === "elefante") {
    return (
      <g transform={`translate(${x} 150)`}>
        <rect width="70" height="36" fill="#8a8175" />
        <text x="4" y="22" fontSize="8" fill="#f4efe4">
          ELEFANTE
        </text>
      </g>
    );
  }
  const done = stage === "terminada";
  return (
    <g transform={`translate(${x} ${done ? 156 : 168})`} opacity={done ? 1 : 0.85}>
      {kind === "acueducto" && <path d="M0 30 H70" stroke="#d7eef7" strokeWidth="6" />}
      {kind === "placa" && <rect width="80" height="8" y="28" fill="#cfc6b8" />}
      {kind === "hospital" && <rect width="36" height="28" fill="#f7f1e6" stroke="#b42318" />}
      {kind === "colegio" && <rect width="44" height="26" fill="#efe2c4" />}
      {kind === "solar" && <rect width="40" height="16" fill="#1d4e89" />}
      {kind === "camaras" && <rect x="16" width="4" height="34" fill="#1a1814" />}
      {kind === "ptar" && <ellipse cx="24" cy="24" rx="22" ry="10" fill="#7aa0a8" />}
      {!done && <rect x="48" y="10" width="10" height={Math.max(6, progress / 4)} fill="#c4a35a" />}
    </g>
  );
}

function Rain() {
  return (
    <g className="rain" stroke="#d7e6ef" strokeWidth="1.4">
      {Array.from({ length: 18 }, (_, i) => (
        <line key={i} x1={20 + i * 34} y1="10" x2={12 + i * 34} y2="36" />
      ))}
    </g>
  );
}
