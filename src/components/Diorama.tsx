import { useState } from "react";
import { cop } from "../format";
import type { GameState, Project, Territory } from "../types";

const SKY: Record<string, [string, string]> = {
  andino: ["#7eb0c8", "#d7e7ef"],
  cafetero: ["#86b89a", "#e4f0d8"],
  caribe: ["#4eb4dc", "#f3e2b0"],
  pacifico: ["#4d8eaa", "#c5dbe4"],
  llano: ["#e0b45a", "#f6e7c2"],
  amazonia: ["#3f7a58", "#cfe3c4"],
  ciudad: ["#7f93a8", "#d5dee6"],
};

export function Diorama({ territory, game }: { territory: Territory; game: GameState }) {
  const [night, setNight] = useState(false);
  const climateSky = game.climate === "nina" ? ["#3d5164", "#6d8294"] : game.climate === "nino" ? ["#d4923a", "#f0d7a2"] : SKY[territory.region] ?? SKY.andino;
  const sky = night ? ["#07111f", "#16304d"] : climateSky;
  const ground = night ? "#1c3328" : game.climate === "nina" ? "#2f5d52" : game.climate === "nino" ? "#8a7040" : "#3f6b45";

  return (
    <section className="panel diorama-panel">
      <header className="panel-head">
        <div>
          <p className="kicker">Diorama territorial</p>
          <h2>{territory.name}</h2>
        </div>
        <div className="chip-row">
          <span className={`mood mood-${game.mood}`}>{game.mood === "calma" ? "Plaza en calma" : game.mood === "tension" ? "Tensión social" : "Paro y protesta"}</span>
          <button className="chip" onClick={() => setNight((v) => !v)}>{night ? "Día" : "Noche"}</button>
        </div>
      </header>
      <svg viewBox="0 0 720 340" className="diorama" role="img" aria-label={`Diorama de ${territory.name}`}>
        <defs>
          <linearGradient id="skyGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={sky[0]} />
            <stop offset="100%" stopColor={sky[1]} />
          </linearGradient>
          <linearGradient id="river" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#1d6f96" />
            <stop offset="100%" stopColor="#38BDF8" />
          </linearGradient>
        </defs>
        <rect width="720" height="340" fill="url(#skyGrad)" />
        {night && <Stars />}
        {!night && game.climate !== "nina" && <circle cx="640" cy="52" r="22" fill={game.climate === "nino" ? "#f6d27a" : "#ffe7a3"} />}
        {night && <circle cx="640" cy="48" r="16" fill="#e8eef8" />}
        <Hills region={territory.region} climate={game.climate} night={night} />
        {(territory.region === "caribe" || territory.region === "pacifico") && (
          <rect y="228" width="720" height="36" fill="#1d6f96" opacity="0.9" />
        )}
        <path d="M0 250 C 160 230, 280 270, 420 246 S 640 230, 720 252 L720 340 L0 340 Z" fill={ground} />
        <path d="M300 250 C 340 270, 360 300, 390 340" fill="none" stroke="url(#river)" strokeWidth="10" opacity="0.85" />
        {game.climate === "nina" && <Rain />}
        {game.climate === "nino" && !night && <Heat />}
        <Town mood={game.mood} night={night} region={territory.region} />
        {game.projects.slice(0, 4).map((project, index) => (
          <Work key={project.id} project={project} x={36 + index * 168} />
        ))}
      </svg>
      <ul className="stage-legend">
        <li><b>Licitación</b> valla con presupuesto</li>
        <li><b>Obra en marcha</b> maquinaria y avance</li>
        <li><b>Obra terminada</b> servicio en el paisaje</li>
        <li><b>Elefante blanco</b> obra detenida</li>
      </ul>
      <ul className="work-list">
        {game.projects.length === 0 && <li>Todavía no hay obras en el paisaje. Financie un proyecto para verlo avanzar.</li>}
        {game.projects.map((p) => (
          <li key={p.id}>
            <strong>{p.name}</strong> · {labelStage(p.stage)} · {Math.round(p.progress)}% · {cop(p.cost)}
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

function Stars() {
  return (
    <g fill="#e8eef8">
      {Array.from({ length: 22 }, (_, i) => (
        <circle key={i} cx={18 + ((i * 47) % 700)} cy={12 + ((i * 19) % 90)} r={i % 3 === 0 ? 1.4 : 0.8} opacity="0.85" />
      ))}
    </g>
  );
}

function Hills({ region, climate, night }: { region: string; climate: string; night: boolean }) {
  const fill = night ? "#163226" : climate === "nino" ? "#a78445" : region === "amazonia" ? "#245c3c" : region === "caribe" ? "#c4a56a" : "#2f5d45";
  const far = night ? "#10261d" : climate === "nino" ? "#c4a15a" : "#3d7354";
  return (
    <g>
      <path d="M0 250 L90 140 L190 250 Z" fill={far} />
      <path d="M140 250 L290 96 L450 250 Z" fill={fill} />
      <path d="M390 250 L530 128 L720 250 Z" fill={far} />
      {region === "ciudad" && (
        <g fill={night ? "#1b2838" : "#5c6d80"}>
          <rect x="470" y="168" width="28" height="82" />
          <rect x="504" y="142" width="34" height="108" />
          <rect x="544" y="176" width="24" height="74" />
          <rect x="574" y="154" width="30" height="96" />
        </g>
      )}
      {(region === "andino" || region === "cafetero") && (
        <g fill={night ? "#1d3b2c" : "#3f7a4c"}>
          <circle cx="120" cy="214" r="10" />
          <circle cx="148" cy="208" r="12" />
          <circle cx="176" cy="216" r="9" />
        </g>
      )}
    </g>
  );
}

function Town({ mood, night, region }: { mood: string; night: boolean; region: string }) {
  const wall = night ? "#d6deea" : "#f4efe4";
  const roof = region === "caribe" ? "#c45c32" : "#8c3a32";
  return (
    <g>
      <rect x="318" y="214" width="84" height="48" fill={wall} />
      <polygon points="310,214 360,182 410,214" fill={roof} />
      <rect x="350" y="232" width="16" height="30" fill="#1a1814" />
      <rect x="328" y="226" width="12" height="12" fill={night ? "#EAB308" : "#7eb0c8"} />
      <rect x="378" y="226" width="12" height="12" fill={night ? "#EAB308" : "#7eb0c8"} />
      {mood !== "calma" && (
        <g className="protest">
          <circle cx="286" cy="246" r="5" fill="#0f1724" />
          <circle cx="302" cy="248" r="5" fill="#0f1724" />
          <circle cx="424" cy="247" r="5" fill="#0f1724" />
          <rect x="280" y="222" width="22" height="12" fill="#EF4444" />
          <text x="283" y="231" fontSize="7" fill="#fff">NO</text>
        </g>
      )}
    </g>
  );
}

function Work({ project, x }: { project: Project; x: number }) {
  if (project.stage === "licitacion") {
    return (
      <g transform={`translate(${x} 188)`}>
        <rect x="24" y="28" width="4" height="36" fill="#3f3a32" />
        <rect width="78" height="40" rx="2" fill="#EAB308" stroke="#0F1724" />
        <text x="6" y="14" fontSize="8" fontWeight="700" fill="#0F1724">LICITACIÓN</text>
        <text x="6" y="26" fontSize="7" fill="#0F1724">{project.name.slice(0, 16)}</text>
        <text x="6" y="36" fontSize="7" fill="#0F1724">{cop(project.cost)}</text>
      </g>
    );
  }
  if (project.stage === "elefante") {
    return (
      <g transform={`translate(${x} 196)`}>
        <rect width="86" height="42" fill="#6b6258" />
        <rect x="8" y="-16" width="70" height="16" fill="#EAB308" />
        <text x="12" y="-5" fontSize="7" fontWeight="700" fill="#0F1724">ELEFANTE BLANCO</text>
        <polygon points="70,-28 82,-8 58,-8" fill="#EF4444" />
        <text x="67" y="-12" fontSize="9" fill="#fff">!</text>
        <circle cx="18" cy="50" r="4" fill="#0F1724" />
        <circle cx="30" cy="51" r="4" fill="#0F1724" />
      </g>
    );
  }
  const done = project.stage === "terminada";
  return (
    <g transform={`translate(${x} ${done ? 198 : 206})`}>
      {!done && (
        <g>
          <rect x="70" y="-8" width="3" height="46" fill="#EAB308" />
          <rect x="52" y="-8" width="28" height="3" fill="#EAB308" />
          <rect x="8" y="18" width="54" height="8" fill="#94A3B8" />
          <rect x="10" y="28" width={Math.max(8, project.progress / 2.2)} height="4" fill="#38BDF8" />
        </g>
      )}
      {project.kind === "acueducto" && (
        <g>
          <rect x="8" y="8" width="18" height="28" fill={done ? "#d7eef7" : "#8aa0aa"} />
          <path d="M26 22 H78" stroke="#38BDF8" strokeWidth="5" />
        </g>
      )}
      {project.kind === "placa" && <rect y="28" width="92" height="8" fill={done ? "#e7e0d4" : "#9a9084"} />}
      {project.kind === "hospital" && (
        <g>
          <rect width="48" height="34" fill={done ? "#f8fafc" : "#cbd5e1"} stroke="#EF4444" />
          <rect x="20" y="8" width="8" height="18" fill="#EF4444" />
          <rect x="15" y="13" width="18" height="8" fill="#EF4444" />
        </g>
      )}
      {project.kind === "colegio" && (
        <g>
          <rect width="56" height="30" fill={done ? "#f3e2b0" : "#c4b48a"} />
          <polygon points="-4,0 28,-16 60,0" fill="#8c3a32" />
        </g>
      )}
      {project.kind === "solar" && (
        <g>
          <rect width="18" height="12" fill="#1d4e89" />
          <rect x="22" width="18" height="12" fill="#1d4e89" />
          <rect x="44" width="18" height="12" fill="#38BDF8" />
        </g>
      )}
      {project.kind === "camaras" && (
        <g>
          <rect x="20" width="4" height="40" fill="#0F1724" />
          <rect x="14" y="2" width="16" height="8" rx="2" fill="#38BDF8" />
        </g>
      )}
      {project.kind === "ptar" && (
        <g>
          <ellipse cx="28" cy="24" rx="24" ry="12" fill={done ? "#7dd3fc" : "#64748b"} />
          <ellipse cx="58" cy="26" rx="16" ry="9" fill={done ? "#38BDF8" : "#475569"} />
        </g>
      )}
      {done && <circle cx="78" cy="4" r="4" fill="#22C55E" />}
    </g>
  );
}

function Rain() {
  return (
    <g className="rain" stroke="#d7e6ef" strokeWidth="1.4">
      {Array.from({ length: 22 }, (_, i) => (
        <line key={i} x1={16 + i * 32} y1="8" x2={8 + i * 32} y2="34" />
      ))}
    </g>
  );
}

function Heat() {
  return (
    <g opacity="0.45" stroke="#f6d27a" fill="none">
      <path d="M40 70 q 20 -10 40 0" />
      <path d="M120 86 q 20 -10 40 0" />
      <path d="M200 64 q 20 -10 40 0" />
    </g>
  );
}
