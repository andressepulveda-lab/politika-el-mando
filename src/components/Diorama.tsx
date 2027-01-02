import { lazy, Suspense, useState } from "react";
import { playSound, unlockAudio } from "../audio";
import { cop } from "../format";
import { assistPotMunicipality, cofinanceMunicipality, pactGovernor } from "../game/engine";
import { buildLiving, filePotReview, harvestLiving, harvestReadyCount, paintZone, rescueLiving, specOf, upgradeLiving } from "../game/living";
import type { GameState, LivingBuildingId, ProjectStage, SoilClass, Territory } from "../types";
const LivingMap = lazy(() => import("./LivingMap").then((mod) => ({ default: mod.LivingMap })));

const STAGE_LABEL: Record<ProjectStage, string> = {
  licitacion: "Licitación",
  obra: "Obra en marcha",
  terminada: "Obra terminada",
  elefante: "Elefante blanco",
};

export function Diorama({
  territory,
  game,
  onGame,
}: {
  territory: Territory;
  game: GameState;
  onGame: (game: GameState) => void;
}) {
  const [night, setNight] = useState(false);
  const [vivo, setVivo] = useState(true);
  const [harvestNote, setHarvestNote] = useState<string | null>(null);
  const ready = harvestReadyCount(game);

  function harvest(plotId: string | "all") {
    unlockAudio();
    const result = harvestLiving(game, territory, plotId);
    if (!result.note) return;
    playSound("harvest");
    onGame(result.state);
    setHarvestNote(result.note);
    window.setTimeout(() => setHarvestNote(null), 1800);
  }

  return (
    <section className={`panel diorama-panel ${vivo ? "living-on" : ""}`}>
      <header className="panel-head">
        <div>
          <p className="kicker">Ciudad viva</p>
          <h2>{territory.name}</h2>
        </div>
        <div className="chip-row day-night">
          <button className={vivo ? "chip on" : "chip"} data-testid="view-vivo" onClick={() => setVivo(true)}>
            Ciudad viva{ready ? " · ¡Cosecha!" : ""}
          </button>
          <button className={night ? "chip" : "chip on"} onClick={() => setNight(false)}>Día</button>
          <button className={night ? "chip on" : "chip"} data-testid="view-night" onClick={() => setNight(true)}>Noche</button>
        </div>
      </header>

      {vivo ? (
        <div className="living-stage">
          <Suspense fallback={<p className="fine">Cargando el mapa de este territorio…</p>}>
          <LivingMap
            territory={territory}
            game={game}
            night={night}
            onBuild={(plotId, building: LivingBuildingId, force?: boolean) => { playSound("build"); onGame(buildLiving(game, territory, plotId, building, force)); }}
            onUpgrade={(plotId) => onGame(upgradeLiving(game, territory, plotId))}
            onHarvest={harvest}
            onRescue={(plotId) => onGame(rescueLiving(game, territory, plotId))}
            onPaint={(plotId, zone: SoilClass) => onGame(paintZone(game, territory, plotId, zone))}
            onFilePot={() => onGame(filePotReview(game, territory))}
            onCofinance={(muniId, name, kind) => onGame(cofinanceMunicipality(game, territory, muniId, name, kind))}
            onAssistPot={(muniId, name) => onGame(assistPotMunicipality(game, territory, muniId, name))}
            onPact={(muniId, name, department) => onGame(pactGovernor(game, territory, muniId, name, department))}
            onGame={onGame}
            onNight={setNight}
            onExit={() => setVivo(false)}
          />
          </Suspense>
          {harvestNote && <div className="living-float" data-testid="living-harvest-note">{harvestNote}</div>}
        </div>
      ) : (
        <div className="mapa-cerrado" data-testid="mapa-cerrado">
          <p>El mapa quedó cerrado. Las obras del mandato siguen en la lista. Vuelve a la ciudad viva para ver el territorio.</p>
          <button type="button" className="primary" data-testid="city-reopen-map" onClick={() => setVivo(true)}>Volver al mapa</button>
          <ul className="work-list" data-testid="photo-works">
            {game.projects.length === 0 && livingWorks(game).length === 0 && <li>Todavía no hay obras en el territorio. Financie un proyecto para verlo avanzar.</li>}
            {game.projects.map((project) => (
              <li key={project.id}>
                <strong>{project.name}</strong> · {STAGE_LABEL[project.stage]} · {Math.round(project.progress)}% · {cop(project.cost)}
              </li>
            ))}
            {livingWorks(game).map((work) => (
              <li key={work.id}>
                <strong>{work.name}</strong> · {work.stage} · {work.progress}% · Territorio Vivo
              </li>
            ))}
          </ul>
        </div>
      )}
      {vivo && (
        <p className="fine">Toque una parcela con + para construir, una burbuja para cosechar y un edificio terminado para mejorarlo.</p>
      )}
    </section>
  );
}

function livingWorks(game: GameState) {
  return (game.living?.plots ?? [])
    .filter((plot) => plot.building && (plot.stage === "obra" || plot.stage === "lista"))
    .map((plot) => ({
      id: plot.id,
      name: specOf(plot.building!).names[Math.max(0, (plot.stage === "lista" ? plot.level : plot.targetLevel || 1) - 1)],
      stage: plot.stage === "lista" ? "Obra terminada" : "Obra en marcha",
      progress: Math.round(plot.stage === "lista" ? 100 : plot.progress),
    }));
}
