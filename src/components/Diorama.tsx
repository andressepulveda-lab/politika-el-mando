import { useEffect, useState } from "react";
import { cop } from "../format";
import { plazaFor, regionalScene, resolvePlaza, type PlazaScene } from "../game/plazas";
import type { GameState, Project, ProjectStage, Territory } from "../types";

const STAGE_LABEL: Record<ProjectStage, string> = {
  licitacion: "Licitación",
  obra: "Obra en marcha",
  terminada: "Obra terminada",
  elefante: "Elefante blanco",
};

export function Diorama({ territory, game }: { territory: Territory; game: GameState }) {
  const [night, setNight] = useState(false);
  const [openPin, setOpenPin] = useState<string | null>(null);
  const [scene, setScene] = useState<PlazaScene>(() => plazaFor(territory));
  const [src, setSrc] = useState(scene.src);
  const [imgLoaded, setImgLoaded] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    let cancel = false;
    const local = plazaFor(territory);
    setScene(local);
    setSrc(local.src);
    setImgLoaded(false);
    setImgFailed(false);
    setOpenPin(null);
    resolvePlaza(territory).then((next) => {
      if (cancel) return;
      setScene(next);
      setSrc(next.src);
      setImgLoaded(false);
      setImgFailed(false);
    });
    return () => {
      cancel = true;
    };
  }, [territory]);

  const mood = game.crisis || game.mood === "paro" ? "emergencia" : game.mood;
  const moodLabel = mood === "calma" ? "Plaza en calma" : mood === "tension" ? "Tensión social" : "Emergencia";
  const protest = Boolean(game.utilities?.protest || (game.utilities?.sspd && game.utilities.sspd !== "estable") || game.indicators.aprobacion < 35);
  const photoVerified = Boolean(scene.photo) && imgLoaded && !imgFailed;
  const viewLabel = photoVerified
    ? "Foto verificada · Wikimedia Commons"
    : scene.photo
      ? regionalScene(territory).viewLabel
      : scene.viewLabel;

  function acceptPhoto(img: HTMLImageElement | null) {
    if (!img || !scene.photo) return;
    if (img.complete && img.naturalWidth > 0) {
      setImgLoaded(true);
      setImgFailed(false);
      return;
    }
    if (img.complete && img.naturalWidth === 0) {
      setImgLoaded(false);
      setImgFailed(true);
      setScene(regionalScene(territory));
    }
  }

  return (
    <section className="panel diorama-panel">
      <header className="panel-head">
        <div>
          <p className="kicker">Diorama territorial</p>
          <h2>{territory.name}</h2>
        </div>
        <div className="chip-row day-night">
          <button className={night ? "chip" : "chip on"} onClick={() => setNight(false)}>Día</button>
          <button className={night ? "chip on" : "chip"} onClick={() => setNight(true)}>Noche</button>
        </div>
      </header>

      <figure
        className={`plaza-scene ${night ? "night" : "day"} climate-${game.climate} ${photoVerified ? "photo" : ""} ${protest ? "protest" : ""} ${game.inauguration ? "inaugurated" : ""}`}
        data-photo-state={photoVerified ? "verified" : "regional"}
      >
        <img
          key={src}
          className="plaza-base"
          src={src}
          alt={scene.caption}
          width={1280}
          height={720}
          onError={() => {
            if (src !== scene.fallback) setSrc(scene.fallback);
          }}
        />
        {scene.photo && !imgFailed && (
          <img
            key={scene.photo}
            className={`plaza-photo ${photoVerified ? "ready" : ""}`}
            src={scene.photo}
            alt={photoVerified ? `Foto verificada de ${scene.caption}` : scene.caption}
            referrerPolicy="no-referrer"
            decoding="async"
            ref={acceptPhoto}
            onLoad={(event) => acceptPhoto(event.currentTarget)}
            onError={() => {
              setImgLoaded(false);
              setImgFailed(true);
              setScene(regionalScene(territory));
            }}
          />
        )}
        <div className="plaza-pictorial" aria-hidden />
        <div className="plaza-light" aria-hidden />
        {game.climate === "nina" && <div className="plaza-rain" aria-hidden />}
        {game.climate === "nino" && <div className="plaza-heat" aria-hidden />}
        {protest && (
          <div className="plaza-cacerolazo" data-testid="plaza-protest" aria-hidden>
            <i /><i /><i />
            <span>Cacerolazo</span>
          </div>
        )}
        {game.inauguration && (
          <div className="plaza-ribbon" data-testid="plaza-ribbon">
            <strong>Obra inaugurada</strong>
            <span>{game.inauguration}</span>
          </div>
        )}
        <span className={`plaza-mood mood mood-${mood}`}>{moodLabel}</span>
        {viewLabel && <span className="plaza-view">{viewLabel}</span>}
        {(game.security?.alert || game.utilities?.protest || (game.utilities?.sspd && game.utilities.sspd !== "estable")) && (
          <span className="plaza-alert">
            {game.utilities?.protest ? "Alerta tarifaria" : game.utilities?.sspd && game.utilities.sspd !== "estable" ? "Alerta de servicios" : "Alerta de orden público"}
          </span>
        )}
        <div className="plaza-pins">
          {game.projects.map((project, index) => (
            <WorkPin
              key={project.id}
              project={project}
              index={index}
              open={openPin === project.id}
              onToggle={() => setOpenPin((current) => (current === project.id ? null : project.id))}
            />
          ))}
        </div>
        <figcaption>{scene.caption}</figcaption>
      </figure>

      <ul className="stage-legend">
        <li><b>Licitación</b> valla con presupuesto</li>
        <li><b>Obra en marcha</b> maquinaria y avance</li>
        <li><b>Obra terminada</b> servicio en el paisaje</li>
        <li><b>Elefante blanco</b> obra detenida</li>
      </ul>
      <ul className="work-list">
        {game.projects.length === 0 && <li>Todavía no hay obras en el paisaje. Financie un proyecto para verlo avanzar.</li>}
        {game.projects.map((project) => (
          <li key={project.id}>
            <strong>{project.name}</strong> · {STAGE_LABEL[project.stage]} · {Math.round(project.progress)}% · {cop(project.cost)}
          </li>
        ))}
      </ul>
    </section>
  );
}

function WorkPin({
  project,
  index,
  open,
  onToggle,
}: {
  project: Project;
  index: number;
  open: boolean;
  onToggle: () => void;
}) {
  const left = 10 + (index % 4) * 22;
  const top = 58 + Math.floor(index / 4) * 16;
  return (
    <button
      type="button"
      className={`plaza-pin stage-${project.stage} ${open ? "open" : ""} ${left < 28 ? "tip-end" : left > 68 ? "tip-start" : ""}`}
      style={{ left: `${left}%`, top: `${Math.min(top, 78)}%` }}
      onClick={onToggle}
      aria-expanded={open}
      aria-label={`${project.name}: ${STAGE_LABEL[project.stage]}, ${Math.round(project.progress)}%`}
    >
      <StageIcon stage={project.stage} />
      <span className="plaza-pin-bar" aria-hidden>
        <i style={{ width: `${Math.max(8, Math.min(100, project.progress))}%` }} />
      </span>
      <span className="plaza-tip" role="tooltip">
        <strong>{project.name}</strong>
        <em>{STAGE_LABEL[project.stage]} · {Math.round(project.progress)}%</em>
        <small>{cop(project.cost)}</small>
      </span>
    </button>
  );
}

function StageIcon({ stage }: { stage: ProjectStage }) {
  if (stage === "licitacion") {
    return (
      <svg viewBox="0 0 24 24" aria-hidden>
        <rect x="5" y="3" width="14" height="18" rx="2" fill="none" stroke="currentColor" strokeWidth="1.8" />
        <path d="M8 8h8M8 12h8M8 16h5" stroke="currentColor" strokeWidth="1.8" />
      </svg>
    );
  }
  if (stage === "obra") {
    return (
      <svg viewBox="0 0 24 24" aria-hidden>
        <path d="M4 19h16M7 19V9l5-4 5 4v10" fill="none" stroke="currentColor" strokeWidth="1.8" />
        <path d="M12 5v4" stroke="currentColor" strokeWidth="1.8" />
      </svg>
    );
  }
  if (stage === "terminada") {
    return (
      <svg viewBox="0 0 24 24" aria-hidden>
        <circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" strokeWidth="1.8" />
        <path d="M8 12.5 11 15.5 16.5 9" fill="none" stroke="currentColor" strokeWidth="1.8" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" aria-hidden>
      <path d="M12 4 21 20H3Z" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path d="M12 10v5M12 17.5v.5" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  );
}
