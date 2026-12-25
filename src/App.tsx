import { useEffect, useRef, useState } from "react";
import { CabinetBoard } from "./components/CabinetBoard";
import { CausalBoard } from "./components/CausalBoard";
import { Diorama } from "./components/Diorama";
import { Hemicycle } from "./components/Hemicycle";
import { HowToPlay } from "./components/HowToPlay";
import { MandateStart, type CommandRole } from "./components/MandateStart";
import { MapView } from "./components/MapView";
import { SecurityBoard } from "./components/SecurityBoard";
import { Term } from "./components/Term";
import { UtilitiesBoard } from "./components/UtilitiesBoard";
import { findTerritory, loadCatalog } from "./data";
import { cop, num } from "./format";
import { CHARACTERS, PROJECTS, REFORMS } from "./game/content";
import {
  afterNewspaper,
  afterVote,
  answerAudience,
  answerMedia,
  caseForTerritory,
  chooseCabildo,
  closeQuarter,
  continueBriefing,
  fastForward,
  createGame,
  hydrateGame,
  resolveVote,
  seedFromCode,
  setOperating,
  skipProject,
  startProject,
  unlockReform,
} from "./game/engine";
import type { Catalog, ContractMethod, GameState, PlayMode, ProjectKind, Territory } from "./types";

const SAVE = "politika-save-v1";
const PASS = "politika-passport-v1";
const LEGACY_SAVE = "cuatrienio-save-v1";
const LEGACY_PASS = "cuatrienio-passport-v1";

type Screen = "inicio" | "mando" | "juego" | "pasaporte";
type Tab = "despacho" | "obras" | "presupuesto" | "gabinete" | "seguridad" | "servicios" | "votacion" | "medios" | "reformas" | "pasaporte";
type Layer = "poblacion" | "presupuesto" | "irca" | "mdm" | "alertas";

export function App() {
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [screen, setScreen] = useState<Screen>("inicio");
  const [mode, setMode] = useState<PlayMode>("gobernante");
  const [role, setRole] = useState<CommandRole | null>(null);
  const [startStep, setStartStep] = useState<1 | 2>(1);
  const [territory, setTerritory] = useState<Territory | null>(null);
  const [game, setGame] = useState<GameState | null>(null);
  const [tab, setTab] = useState<Tab>("despacho");
  const [howTo, setHowTo] = useState(false);
  const [layer, setLayer] = useState<Layer>("poblacion");
  const [method, setMethod] = useState<ContractMethod>("licitacion");
  const [challenge, setChallenge] = useState("");
  const [retoOpen, setRetoOpen] = useState(false);
  const [hasSave, setHasSave] = useState(false);
  const [savedFlash, setSavedFlash] = useState(false);

  useEffect(() => {
    loadCatalog().then(setCatalog).catch((err: Error) => setError(err.message));
    setHasSave(Boolean(localStorage.getItem(SAVE) || localStorage.getItem(LEGACY_SAVE)));
    document.documentElement.dataset.theme = "dark";
  }, []);

  useEffect(() => {
    if (game) {
      localStorage.setItem(SAVE, JSON.stringify(game));
      setHasSave(true);
    }
  }, [game]);

  function start(t: Territory, playMode: PlayMode, seed?: number) {
    const gameSeed = seed ?? (challenge.trim() ? seedFromCode(challenge.trim()) : Date.now() % 1_000_000_000);
    setTerritory(t);
    setMode(playMode);
    setGame(createGame(t, playMode, gameSeed, false));
    setScreen("juego");
    setTab("despacho");
    setHowTo(localStorage.getItem("politika-howto-v1") !== "seen");
    stampPassport(t);
  }

  function resume() {
    if (!catalog) return;
    const saved = readSave();
    if (!saved) return;
    const t = findTerritory(catalog, saved.territoryId);
    if (!t) return;
    setGame(hydrateGame(saved, t));
    setTerritory(t);
    setMode(saved.mode);
    setScreen("juego");
    setTab("despacho");
  }

  function saveNow() {
    if (!game) return;
    localStorage.setItem(SAVE, JSON.stringify(game));
    setSavedFlash(true);
    window.setTimeout(() => setSavedFlash(false), 1400);
  }

  if (error) return <main className="boot">No cargaron los datos oficiales: {error}</main>;
  if (!catalog) return <main className="boot">Cargando DIVIPOLA, DANE y fichas territoriales…</main>;

  if (screen === "inicio") {
    return (
      <TitleScreen
        challenge={challenge}
        retoOpen={retoOpen}
        hasSave={hasSave}
        onChallenge={setChallenge}
        onReto={() => setRetoOpen(true)}
        onStart={() => {
          setRole(null);
          setStartStep(1);
          setScreen("mando");
        }}
        onResume={resume}
        onPassport={() => setScreen("pasaporte")}
      />
    );
  }

  return (
    <div className="app">
      {screen !== "juego" && (
        <header className="command">
          <button className="brand" onClick={() => setScreen("inicio")}>
            <Emblem />
            <span>
              <strong>POLÍTIKA: EL MANDO</strong>
              <small>Sala de Situación Estratégica</small>
            </span>
          </button>
          <button className="ghost" onClick={() => setScreen("inicio")}>Inicio</button>
        </header>
      )}

      {screen === "mando" && (
        <MandateStart
          catalog={catalog}
          step={startStep}
          role={role}
          mode={mode}
          challenge={challenge}
          onMode={setMode}
          onRole={(next) => {
            setRole(next);
            setStartStep(2);
          }}
          onBackToCover={() => setScreen("inicio")}
          onBackToRole={() => setStartStep(1)}
          onStart={(t) => start(t, mode)}
        />
      )}

      {screen === "pasaporte" && (
        <main className="picker passport-screen">
          <Passport detailed />
          <button className="primary" onClick={() => setScreen("inicio")}>Volver a la portada</button>
        </main>
      )}

      {screen === "juego" && game && territory && (
        <Game
          catalog={catalog}
          territory={territory}
          game={game}
          tab={tab}
          layer={layer}
          method={method}
          challenge={challenge}
          savedFlash={savedFlash}
          howTo={howTo}
          onHowTo={setHowTo}
          onTab={setTab}
          onLayer={setLayer}
          onMethod={setMethod}
          onGame={setGame}
          onHome={() => setScreen("inicio")}
          onSave={saveNow}
          onTerritory={() => {
            /* El mapa informa el territorio; cambiar de gobierno se hace desde el inicio. */
          }}
        />
      )}
    </div>
  );
}

function TitleScreen({
  challenge,
  retoOpen,
  hasSave,
  onChallenge,
  onReto,
  onStart,
  onResume,
  onPassport,
}: {
  challenge: string;
  retoOpen: boolean;
  hasSave: boolean;
  onChallenge: (value: string) => void;
  onReto: () => void;
  onStart: () => void;
  onResume: () => void;
  onPassport: () => void;
}) {
  return (
    <main className="title-screen">
      <div className="title-stage">
        <picture>
          <source media="(max-width: 720px)" type="image/webp" srcSet="/images/politika-cover-vertical.webp" />
          <source media="(max-width: 720px)" type="image/jpeg" srcSet="/images/politika-cover-vertical.jpg" />
          <source type="image/webp" srcSet="/images/politika-cover-hero.webp" />
          <img
            className="title-art"
            src="/images/politika-cover-hero.jpg"
            alt="Polítika: El Mando. Presidenta, gobernador, alcaldesa y alcalde frente a la Casa de Nariño."
          />
        </picture>
      </div>
      <div className="title-dock">
        <div className="title-actions">
          <button className="cta-gold" onClick={onStart}>Nuevo Mandato</button>
          {hasSave && <button className="cta-ghost" onClick={onResume}>Continuar</button>}
          <button className="cta-ghost" onClick={onReto}>Reto comparativo</button>
          <button className="cta-ghost" onClick={onPassport}>Pasaporte</button>
        </div>
        {retoOpen && (
          <label className="reto-field">
            Código de reto
            <input value={challenge} onChange={(e) => onChallenge(e.target.value)} placeholder="Aula-Cartago-01" />
            <span>El mismo código y el mismo territorio repiten las mismas crisis. Luego elija el cargo y el territorio.</span>
          </label>
        )}
      </div>
    </main>
  );
}

function Game({
  catalog,
  territory,
  game,
  tab,
  layer,
  method,
  challenge,
  savedFlash,
  howTo,
  onHowTo,
  onTab,
  onLayer,
  onMethod,
  onGame,
  onHome,
  onSave,
  onTerritory,
}: {
  catalog: Catalog;
  territory: Territory;
  game: GameState;
  tab: Tab;
  layer: Layer;
  method: ContractMethod;
  challenge: string;
  savedFlash: boolean;
  howTo: boolean;
  onHowTo: (open: boolean) => void;
  onTab: (tab: Tab) => void;
  onLayer: (layer: Layer) => void;
  onMethod: (method: ContractMethod) => void;
  onGame: (game: GameState) => void;
  onHome: () => void;
  onSave: () => void;
  onTerritory: (id: string) => void;
}) {
  const civic = caseForTerritory(territory);
  const ratio = (game.operatingSpend / Math.max(1, game.icld)) * 100;
  const over = ratio > game.operatingCap;
  const risks = (game.crisis ? 1 : 0)
    + game.projects.filter((p) => p.stage === "elefante").length
    + (over ? 1 : 0)
    + (game.mood === "paro" ? 1 : 0)
    + (game.security?.alert ? 1 : 0)
    + (game.utilities?.protest ? 1 : 0)
    + (game.utilities?.sspd && game.utilities.sspd !== "estable" ? 1 : 0)
    + ((game.utilities?.fsriBalance ?? 0) < 0 ? 1 : 0);
  const seats = territory.kind === "nacion" ? 102 : territory.seats;
  const chamber = territory.kind === "nacion" ? "Congreso" : territory.kind === "departamento" ? "Asamblea" : "Concejo municipal";
  const year = 2026 + Math.ceil(game.quarter / 4) - 1;
  const stability = Math.round((game.indicators.seguridad + game.indicators.confianza) / 2);
  const pending = pendingTabs(game.phase, over);
  const [guideOn, setGuideOn] = useState(() => game.quarter === 1 && localStorage.getItem("politika-guide-v1") !== "done");
  const [guideAck, setGuideAck] = useState(false);
  const guideStep = guideAck ? guideStepFor(game) : 1;
  const previousPhase = useRef(game.phase);

  useEffect(() => {
    if (previousPhase.current === "voto" && game.phase === "briefing") {
      onTab("despacho");
      window.scrollTo({ top: 0 });
    }
    previousPhase.current = game.phase;
  }, [game.phase, onTab]);

  useEffect(() => {
    if (tab !== "votacion" || game.phase !== "voto") {
      window.scrollTo({ top: 0 });
      return;
    }
    const frame = window.requestAnimationFrame(() => {
      document.querySelector(".vote-decision .decision .primary")?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [tab, game.phase, game.vote?.done]);

  function closeHowTo() {
    localStorage.setItem("politika-howto-v1", "seen");
    onHowTo(false);
  }

  function dismissGuide() {
    localStorage.setItem("politika-guide-v1", "done");
    setGuideOn(false);
  }

  return (
    <div className="mando">
      {howTo && <HowToPlay onClose={closeHowTo} />}
      <header className="command">
        <button className="brand" onClick={onHome}>
          <Emblem />
          <span>
            <strong>POLÍTIKA: EL MANDO</strong>
            <small>Sala de Situación Estratégica</small>
          </span>
        </button>
        <nav className="command-nav" aria-label="Secciones">
          {(
            [
              ["despacho", "1. Despacho y Crisis"],
              ["obras", "2. Obras y Contratos"],
              ["presupuesto", "3. Presupuesto"],
              ...(territory.kind === "nacion" ? [] : [["gabinete", "Gabinete y Entidades"] as [Tab, string]]),
              ["seguridad", "Seguridad y Fuerza"],
              ["servicios", "Servicios y Tarifas"],
              ["votacion", "4. Votación"],
              ["medios", "5. Medios y Mapa"],
              ["reformas", "Reformas"],
              ["pasaporte", "Pasaporte"],
            ] as [Tab, string][]
          ).map(([id, label]) => (
            <button key={id} className={`${tab === id ? "on" : ""} ${pending.includes(id) ? "pending" : ""}`} onClick={() => onTab(id)}>
              {label}
              {pending.includes(id) && <i className="pending-dot" aria-label="Decisión pendiente" />}
            </button>
          ))}
        </nav>
        <div className="command-meta">
          <span className="quarter-badge">T{game.quarter} · {year}</span>
          <span className="territory-pill">{territory.name}</span>
          <button className="ghost" onClick={() => onHowTo(true)}>? Cómo jugar</button>
          <button className="ghost" onClick={onSave}>{savedFlash ? "Guardado" : "Guardar"}</button>
          <button className="ghost" onClick={() => onGame(fastForward(game, territory))}>Avance rápido</button>
          <button className="ghost" onClick={onHome}>Inicio</button>
        </div>
      </header>

      {game.crisis && (
        <div className="breaking" role="status">
          <strong>NOTICIA DE ÚLTIMA HORA</strong>
          <span>{game.crisis}</span>
        </div>
      )}

      <section className={`key-bars ${guideOn && game.quarter === 1 && guideStep === 1 ? "guide-target" : ""}`} aria-label="Indicadores clave">
        <div><span>Aprobación ciudadana</span><strong>{Math.round(game.indicators.aprobacion)}%</strong></div>
        <div><span>Finanzas / Presupuesto</span><strong className={over ? "bad" : "good"}>{cop(game.treasury)}</strong></div>
        <div><span>Estabilidad / Orden</span><strong>{stability}%</strong></div>
        <div><span><Term id="capital" /></span><strong>{game.politicalCapital ?? 4} puntos</strong></div>
      </section>

      {guideOn && game.quarter === 1 && !howTo && (
        <aside className="guide-banner">
          <p className="kicker">Guía {guideStep}/4</p>
          <strong>{guideCopy(guideStep, game.phase).title}</strong>
          <p>{guideCopy(guideStep, game.phase).body}</p>
          <div className="choice-row">
            <button
              className="primary"
              onClick={() => {
                if (guideStep === 1) setGuideAck(true);
                onTab(guideCopy(guideStep, game.phase).tab);
                window.setTimeout(() => {
                  const target = guideStep === 1 ? document.querySelector(".key-bars") : document.querySelector(".decision");
                  target?.scrollIntoView({ behavior: "smooth", block: "center" });
                }, 40);
              }}
            >
              {guideCopy(guideStep, game.phase).action}
            </button>
            <button className="ghost" onClick={dismissGuide}>Omitir</button>
          </div>
        </aside>
      )}

      <main className={`game ${guideOn && game.quarter === 1 && guideStep > 1 ? "guiding" : ""}`}>
        <p className="now-hint">Ahora: {phaseHint(game)}</p>
        {tab === "despacho" && (
          <div className="stack">
            <PhaseCard territory={territory} game={game} civic={civic} method={method} onMethod={onMethod} onGame={onGame} />
            <Cabinet game={game} />
          </div>
        )}
        {tab === "obras" && (
          <div className="stack">
            <Diorama territory={territory} game={game} />
            {game.phase === "obra" && (
              <PhaseCard territory={territory} game={game} civic={civic} method={method} onMethod={onMethod} onGame={onGame} />
            )}
            <Secop territory={territory} game={game} method={method} onMethod={onMethod} onGame={onGame} />
          </div>
        )}
        {tab === "presupuesto" && <Budget territory={territory} game={game} onGame={onGame} />}
        {tab === "gabinete" && territory.kind !== "nacion" && <CabinetBoard territory={territory} game={game} onGame={onGame} />}
        {tab === "seguridad" && <SecurityBoard territory={territory} game={game} onGame={onGame} />}
        {tab === "servicios" && <UtilitiesBoard territory={territory} game={game} onGame={onGame} />}
        {tab === "votacion" && (
          <div className="stack vote-decision">
            <Hemicycle vote={game.vote} seats={seats} chamber={chamber} />
            {game.phase === "voto" && game.vote && (
              <PhaseCard territory={territory} game={game} civic={civic} method={method} onMethod={onMethod} onGame={onGame} />
            )}
          </div>
        )}
        {tab === "medios" && (
          <div className="stack">
            <Media game={game} onGame={onGame} />
            <MapView
              territories={catalog.territories}
              departments={catalog.departments}
              active={territory}
              layer={layer}
              game={game}
              onLayer={onLayer}
              onSelect={onTerritory}
            />
            <CausalBoard game={game} />
          </div>
        )}
        {tab === "reformas" && <Reforms game={game} onGame={onGame} />}
        {tab === "pasaporte" && <FactSheet territory={territory} civic={civic} learned={game.learned} challenge={challenge} mode={game.mode} />}

        {game.capsules[0] && (
          <aside className="capsule">
            <p className="kicker">¿Por qué pasó esto?</p>
            <strong>{game.capsules[0].title}</strong>
            <p>{game.capsules[0].body}</p>
          </aside>
        )}
      </main>

      <footer className="status-strip">
        <div>
          <span>Estado del cuatrienio</span>
          <strong>{game.phase === "fin" ? "Rendición de cuentas" : `Trimestre ${game.quarter} de 16`}</strong>
        </div>
        <div>
          <span>Aprobación</span>
          <strong>{Math.round(game.indicators.aprobacion)}%</strong>
        </div>
        <div>
          <span><Term id="ley617" /></span>
          <strong className={over ? "bad" : "good"}>{ratio.toFixed(1)}% / {game.operatingCap}%</strong>
        </div>
        <div>
          <span>Riesgos activos</span>
          <strong className={risks ? "bad" : "good"}>{String(risks).padStart(2, "0")}</strong>
        </div>
        <div>
          <span><Term id="capital" /></span>
          <strong>{game.politicalCapital ?? 4}</strong>
        </div>
      </footer>
    </div>
  );
}

function PhaseCard({
  territory,
  game,
  civic,
  method,
  onMethod,
  onGame,
}: {
  territory: Territory;
  game: GameState;
  civic: { title: string; fact: string; competence: string };
  method: ContractMethod;
  onMethod: (method: ContractMethod) => void;
  onGame: (game: GameState) => void;
}) {
  if (game.phase === "fin") {
    return (
      <article className="decision">
        <p className="kicker">Rendición de cuentas</p>
        <h2>Cierra el cuatrienio en {territory.name}</h2>
        <p>Puntaje final {Math.round(game.score)}. La Constitución no permite la reelección inmediata de alcaldes y gobernadores, ni la reelección presidencial.</p>
        <Passport />
      </article>
    );
  }
  if (game.phase === "voto" && game.vote) {
    return (
      <article className="decision">
        <p className="kicker">Votación</p>
        <h2>{game.vote.title}</h2>
        {!game.vote.done ? (
          <button className="primary" onClick={() => onGame(resolveVote(game))}>Abrir votación</button>
        ) : (
          <button className="primary" onClick={() => onGame(afterVote(game, territory))}>Seguir al trimestre</button>
        )}
      </article>
    );
  }
  if (game.phase === "cabildo") {
    return (
      <article className="decision">
        <p className="kicker">Cabildo abierto · Ley 1757 de 2015</p>
        <h2>Presupuesto participativo</h2>
        <div className="choice-row">
          <button onClick={() => onGame(chooseCabildo(game, "agua"))}>Agua veredal</button>
          <button onClick={() => onGame(chooseCabildo(game, "vias"))}>Vías terciarias</button>
          <button onClick={() => onGame(chooseCabildo(game, "jovenes"))}>Jóvenes y educación</button>
        </div>
      </article>
    );
  }
  if (game.phase === "periodico" && game.newspaper) {
    return <Newspaper game={game} territory={territory} onNext={() => onGame(afterNewspaper(game, territory))} />;
  }
  if (game.phase === "briefing") {
    return (
      <article className="decision">
        <p className="kicker">Trimestre {game.quarter}</p>
        <h2>{game.crisis ?? "El despacho abre sin crisis mayor"}</h2>
        {game.mode === "ciudadano" && (
          <div className="factcard">
            <strong>Pasó en Colombia · {civic.title}</strong>
            <p>{civic.fact}</p>
            <p><em>Qué competencia aplica.</em> {civic.competence}</p>
          </div>
        )}
        <button className="primary" onClick={() => onGame(continueBriefing(game))}>Recibir audiencias</button>
      </article>
    );
  }
  if (game.phase === "audience") {
    const card = game.audiences[game.audienceIndex];
    if (!card) return null;
    const person = CHARACTERS.find((c) => c.id === card.character);
    return (
      <article className="decision">
        <p className="kicker">Audiencia · {person?.name}</p>
        <h2>{card.title}</h2>
        <p>{card.body}</p>
        <div className="choice-row">
          <button onClick={() => onGame(answerAudience(game, "left"))}>{card.left}</button>
          <button onClick={() => onGame(answerAudience(game, "right"))}>{card.right}</button>
        </div>
      </article>
    );
  }
  if (game.phase === "obra") {
    return (
      <article className="decision">
        <p className="kicker">Obra del trimestre</p>
        <h2>Contratar o esperar</h2>
        <div className="chip-row">
          {(["licitacion", "abreviada", "directa"] as ContractMethod[]).map((m) => (
            <button key={m} className={method === m ? "chip on" : "chip"} onClick={() => onMethod(m)}>
              {m === "licitacion" ? "Licitación" : m === "abreviada" ? "Selección abreviada" : "Contratación directa"}
            </button>
          ))}
        </div>
        <div className="project-grid">
          {PROJECTS.map((p) => (
            <button key={p.kind} onClick={() => onGame(startProject(game, territory, p.kind as ProjectKind, method))}>
              {p.name}
            </button>
          ))}
        </div>
        <button className="ghost" onClick={() => onGame(skipProject(game))}>No abrir obra este trimestre</button>
      </article>
    );
  }
  if (game.phase === "medios") {
    return <Media game={game} onGame={onGame} decide />;
  }
  return (
    <article className="decision">
      <p className="kicker">Cierre</p>
      <h2>Ejecutar el trimestre</h2>
      <p>La simulación mueve obras, caja, grupos e indicadores. El tope de la Ley 617 se verifica aquí.</p>
      <button className="primary" onClick={() => onGame(closeQuarter(game, territory))}>Avanzar trimestre</button>
      <button className="ghost" onClick={() => onGame(fastForward(game, territory))}>Avance rápido</button>
    </article>
  );
}

function Budget({ territory, game, onGame }: { territory: Territory; game: GameState; onGame: (g: GameState) => void }) {
  const oec = territory.facts.oec;
  const ley = territory.facts.ley617;
  return (
    <section className="panel">
      <header className="panel-head">
        <div>
          <p className="kicker">Presupuesto real</p>
          <h2>{territory.kind === "nacion" ? "Presupuesto General de la Nación" : territory.kind === "departamento" ? "Gobernación" : "Alcaldía"}</h2>
        </div>
      </header>
      <div className="budget-grid">
        <Fact label="Ingresos de referencia" value={cop(game.annualIncome)} note={oec?.source ?? territory.facts.pgn?.source ?? ""} status={oec?.status ?? "oficial"} />
        <Fact label="ICLD de referencia" value={cop(game.icld)} note={ley?.source ?? "Base de juego"} status={ley?.status ?? "estimado"} />
        <article className="fact"><span><Term id="ley617" /></span><strong>{game.operatingCap}%</strong><small>Tope de funcionamiento sobre ICLD</small></article>
        <article className="fact"><span><Term id="sgr" /></span><strong>{cop(oec?.regalias)}</strong><small>Regalías de la ficha territorial</small></article>
        <article className="fact"><span><Term id="sgp" /></span><strong>Destinación específica</strong><small>Educación, salud y agua no son caja libre</small></article>
        <Fact label="Predial" value={cop(oec?.predial)} note="DNP OEC 2024" status={oec?.predial != null ? "oficial" : "faltante"} />
        <Fact label="ICA" value={cop(oec?.ica)} note="DNP OEC 2024" status={oec?.ica != null ? "oficial" : "faltante"} />
        <Fact label="Regalías" value={cop(oec?.regalias)} note="DNP OEC 2024, destinación SGR" status={oec?.regalias != null ? "oficial" : "faltante"} />
        <Fact label="Fondos atados" value={cop(game.tied)} note="Destinación específica de juego, anclada al ingreso oficial" status="estimado" />
        <article className="fact"><span><Term id="fonset" /></span><strong>{cop(game.security?.fonset)}</strong><small>Saldo del Fondo de Seguridad Territorial</small></article>
        <article className="fact"><span><Term id="fsri" /></span><strong className={(game.utilities?.fsriBalance ?? 0) < 0 ? "bad" : "good"}>{cop(game.utilities?.fsriBalance)}</strong><small>Balance anual del fondo de subsidios. El déficit se cobra al cerrar el trimestre.</small></article>
        <Fact label="Gabinete y entidades" value={cop(game.cabinet?.spent ?? 0)} note="Refuerzos de secretarías y gestión de entidades en este mandato" status="estimado" />
      </div>
      {territory.kind === "nacion" && territory.facts.pgn && (
        <p className="fine">
          PGN 2026: funcionamiento {cop(territory.facts.pgn.funcionamiento)}, deuda {cop(territory.facts.pgn.deuda)}, inversión {cop(territory.facts.pgn.inversion)}.
          Deuda bruta GNC {territory.facts.deudaPib?.value}% del PIB en 2025. Regla fiscal: ancla 55% y techo 71% de deuda sobre PIB.
          El Congreso tramita el presupuesto con hitos del 20 de julio y el 20 de octubre.
        </p>
      )}
      {territory.kind === "nacion" && territory.facts.sgpNacional && (
        <p className="fine">SGP 2026 SICODIS: {cop(territory.facts.sgpNacional.total)}. Educación {cop(territory.facts.sgpNacional.educacion)}, salud {cop(territory.facts.sgpNacional.salud)}, agua {cop(territory.facts.sgpNacional.agua)}.</p>
      )}
      <label className="slider">
        Gasto de funcionamiento anual
        <input
          type="range"
          min={Math.round(game.icld * 0.3)}
          max={Math.round(game.icld * 0.95)}
          value={game.operatingSpend}
          onChange={(e) => onGame(setOperating(game, Number(e.target.value)))}
        />
        <span>{cop(game.operatingSpend)} · tope {game.operatingCap}% de ICLD</span>
      </label>
      <p className={((game.operatingSpend / game.icld) * 100) > game.operatingCap ? "bad" : "good"}>
        {((game.operatingSpend / game.icld) * 100) > game.operatingCap
          ? `Supera el tope de la Ley 617: ${((game.operatingSpend / Math.max(1, game.icld)) * 100).toFixed(1)}% frente al máximo de ${game.operatingCap}%.`
          : `Semáforo Ley 617: ${((game.operatingSpend / Math.max(1, game.icld)) * 100).toFixed(1)}% frente al tope de ${game.operatingCap}%.`}
      </p>
    </section>
  );
}

function Media({ game, onGame, decide }: { game: GameState; onGame: (g: GameState) => void; decide?: boolean }) {
  return (
    <section className="panel">
      <header className="panel-head">
        <div>
          <p className="kicker">Termómetro mediático</p>
          <h2>Percepción y realidad</h2>
        </div>
      </header>
      <ul className="headlines">
        {game.headlines.map((h) => (
          <li key={h.id}>
            <span>{h.outlet}</span>
            <strong>{h.text}</strong>
            <em>{h.fake ? "Cadena sin verificar" : "Hecho de la simulación"} · calor {h.heat}</em>
          </li>
        ))}
      </ul>
      <p className="fine">Brecha percepción-realidad: la cadena de WhatsApp no es un dato oficial. La aprobación real del juego es {Math.round(game.indicators.aprobacion)}.</p>
      {(decide || game.phase === "medios") && (
        <div className="choice-row wrap">
          <button onClick={() => onGame(answerMedia(game, "rueda"))}>Rueda de prensa</button>
          <button onClick={() => onGame(answerMedia(game, "datos"))}>Desmentir con datos abiertos</button>
          <button onClick={() => onGame(answerMedia(game, "pedagogia"))}>Campaña pedagógica</button>
          <button onClick={() => onGame(answerMedia(game, "silencio"))}>Silencio estratégico</button>
          <button onClick={() => onGame(answerMedia(game, "pauta"))}>Pauta regulada</button>
        </div>
      )}
    </section>
  );
}

function Secop({
  territory,
  game,
  method,
  onMethod,
  onGame,
}: {
  territory: Territory;
  game: GameState;
  method: ContractMethod;
  onMethod: (m: ContractMethod) => void;
  onGame: (g: GameState) => void;
}) {
  const secop = territory.facts.secop;
  return (
    <section className="panel">
      <header className="panel-head">
        <div>
          <p className="kicker"><Term id="secop" /></p>
          <h2>Contratación y control</h2>
        </div>
      </header>
      {secop ? (
        <p>
          Desde 2024 la entidad registra {num(secop.contratosDesde2024)} contratos por {cop(secop.valorDesde2024)}. Fuente: {secop.source}.
        </p>
      ) : (
        <p>No hay contratos SECOP II agregados para esta entidad desde 2024. El semáforo de juego sigue disponible; no se inventa un conteo oficial.</p>
      )}
      <div className="chip-row">
        {(["licitacion", "abreviada", "directa"] as ContractMethod[]).map((m) => (
          <button key={m} className={method === m ? "chip on" : "chip"} onClick={() => onMethod(m)}>{m}</button>
        ))}
      </div>
      <p className="fine">Licitación: más lenta y más transparente. Directa: más rápida y con más riesgo de Contraloría, Procuraduría y veeduría (Ley 850 de 2003). Adiciones: tope del 50% del valor inicial.</p>
      <ul className="work-list">
        {game.projects.map((p) => (
          <li key={p.id}>{p.name} · {p.method} · riesgo {Math.round(p.risk * 100)}%</li>
        ))}
      </ul>
      {game.phase === "obra" && (
        <button className="primary" onClick={() => onGame(startProject(game, territory, "placa", method))}>Contratar placa huella con este método</button>
      )}
    </section>
  );
}

function Cabinet({ game }: { game: GameState }) {
  return (
    <section className="panel">
      <header className="panel-head"><div><p className="kicker">Gabinete</p><h2>Personajes con agenda</h2></div></header>
      <div className="cast">
        {CHARACTERS.map((c) => {
          const rel = game.relations[c.id] ?? 50;
          return (
            <article key={c.id} className="person">
              <div className={`face ${rel > 60 ? "good" : rel < 40 ? "bad" : ""}`} aria-hidden />
              <strong>{c.name}</strong>
              <span>{c.role}</span>
              <meter min={0} max={100} value={rel} />
            </article>
          );
        })}
      </div>
    </section>
  );
}

function Reforms({ game, onGame }: { game: GameState; onGame: (g: GameState) => void }) {
  return (
    <section className="panel">
      <header className="panel-head"><div><p className="kicker">Árbol de reformas</p><h2>Dependencias</h2></div></header>
      <div className="tree">
        {REFORMS.map((r) => {
          const locked = !r.req.every((id) => game.reforms.includes(id));
          const done = game.reforms.includes(r.id);
          return (
            <button key={r.id} disabled={locked || done} onClick={() => onGame(unlockReform(game, r.id))}>
              <strong>{r.name}</strong>
              <span>{done ? "Adoptada" : locked ? `Requiere ${r.req.join(", ")}` : r.text}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

function FactSheet({
  territory,
  civic,
  learned,
  challenge,
  mode,
}: {
  territory: Territory;
  civic: { title: string; fact: string; competence: string };
  learned: string[];
  challenge: string;
  mode: PlayMode;
}) {
  const f = territory.facts;
  return (
    <section className="panel">
      <header className="panel-head"><div><p className="kicker">Ficha territorial</p><h2>{territory.name}</h2></div></header>
      <div className="budget-grid">
        <Fact label="Población 2026" value={num(f.population.value)} note={f.population.source} status={f.population.status} />
        <article className="fact"><span><Term id="irca" /></span><strong>{f.irca?.value == null ? "Sin dato" : String(f.irca.value)}</strong><em className={f.irca?.status ?? "faltante"}>{f.irca?.status ?? "faltante"}</em><small>{f.irca?.source ?? ""}</small></article>
        <article className="fact"><span><Term id="mdm" /></span><strong>{f.mdm?.value == null ? "Sin dato" : String(f.mdm.value)}</strong><em className={f.mdm?.status ?? "faltante"}>{f.mdm?.status ?? "faltante"}</em><small>{f.mdm?.source ?? ""}</small></article>
        <article className="fact"><span><Term id="ley617" /></span><strong>{f.ley617?.categoria ?? "Sin dato"}</strong><em className={f.ley617?.status ?? "faltante"}>{f.ley617?.status ?? "faltante"}</em><small>{`${f.ley617?.source ?? ""} · vigencia ${f.ley617?.year ?? "n.d."}`}</small></article>
        <Fact label="Curules" value={String(territory.seats)} note={territory.kind === "municipio" ? "Ley 136 de 1994, art. 22" : "Rango constitucional"} status="oficial" />
        <article className="fact"><span><Term id="pdet" /></span><strong>{territory.pdet ? "Sí" : "No"}</strong><em className="oficial">oficial</em><small>ART, listado de 170 municipios</small></article>
      </div>
      <div className="factcard">
        <strong>Pasó en Colombia · {civic.title}</strong>
        <p>{civic.fact}</p>
        <p>{civic.competence}</p>
      </div>
      <p className="fine">Cápsulas aprendidas: {learned.length ? learned.join(", ") : "ninguna todavía"}.</p>
      {challenge.trim() && <ShareCard code={challenge.trim()} mode={mode} territory={territory.name} />}
      <Passport detailed />
    </section>
  );
}

function Fact({ label, value, note, status }: { label: string; value: string; note: string; status: string }) {
  return (
    <article className="fact">
      <span>{label}</span>
      <strong>{value}</strong>
      <em className={status}>{status}</em>
      <small>{note}</small>
    </article>
  );
}

function Newspaper({ game, territory, onNext }: { game: GameState; territory: Territory; onNext: () => void }) {
  const paper = game.newspaper!;
  function download() {
    const canvas = document.createElement("canvas");
    canvas.width = 900;
    canvas.height = 1200;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#0F1724";
    ctx.fillRect(0, 0, 900, 1200);
    ctx.fillStyle = "#EAB308";
    ctx.font = "28px Cinzel, serif";
    ctx.fillText("POLÍTIKA: EL MANDO", 48, 78);
    ctx.fillStyle = "#CBD5E1";
    ctx.font = "18px sans-serif";
    ctx.fillText(`${territory.name} · Año ${paper.year}`, 48, 112);
    ctx.fillStyle = "#F8FAFC";
    ctx.font = "42px serif";
    wrap(ctx, paper.headline, 48, 190, 800, 50);
    ctx.font = "22px sans-serif";
    wrap(ctx, paper.deck, 48, 360, 800, 32);
    ctx.fillStyle = "#EAB308";
    ctx.fillText(`Puntaje ${paper.score}`, 48, 540);
    const a = document.createElement("a");
    a.href = canvas.toDataURL("image/png");
    a.download = `politika-${territory.id}-ano-${paper.year}.png`;
    a.click();
  }
  return (
    <article className="decision paper">
      <p className="kicker">Portada anual · Polítika: El Mando</p>
      <h2>{paper.headline}</h2>
      <p>{paper.deck}</p>
      <div className="choice-row">
        <button onClick={download}>Descargar portada</button>
        <button className="primary" onClick={onNext}>Seguir</button>
      </div>
    </article>
  );
}

function wrap(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, width: number, line: number) {
  const words = text.split(" ");
  let lineText = "";
  let yy = y;
  for (const word of words) {
    const test = `${lineText}${word} `;
    if (ctx.measureText(test).width > width) {
      ctx.fillText(lineText, x, yy);
      lineText = `${word} `;
      yy += line;
    } else lineText = test;
  }
  ctx.fillText(lineText, x, yy);
}

function readSave(): GameState | null {
  const raw = localStorage.getItem(SAVE) ?? localStorage.getItem(LEGACY_SAVE);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as GameState;
  } catch {
    return null;
  }
}

function readPassport(): string[] {
  const raw = localStorage.getItem(PASS) ?? localStorage.getItem(LEGACY_PASS);
  if (!raw) return [];
  try {
    return (JSON.parse(raw) as { stamps: string[] }).stamps ?? [];
  } catch {
    return [];
  }
}

function stampPassport(t: Territory) {
  const stamps = readPassport();
  if (!stamps.includes(t.id)) stamps.push(t.id);
  localStorage.setItem(PASS, JSON.stringify({ stamps }));
}

function Passport({ detailed }: { detailed?: boolean }) {
  const stamps = readPassport();
  return (
    <div className="passport">
      {detailed && (
        <picture>
          <source type="image/webp" srcSet="/images/politika-cover-vertical.webp" />
          <img className="passport-cover" src="/images/politika-cover-vertical.jpg" alt="Portada de Polítika: El Mando" />
        </picture>
      )}
      <p className="kicker">Pasaporte de Colombia</p>
      <div className="passport-badge">POLÍTIKA · EL MANDO</div>
      <p>{stamps.length} territorios sellados en este navegador.</p>
      {detailed && <p className="fine">Cada territorio gobernado deja un sello. Las cifras oficiales de la ficha conservan su fuente.</p>}
    </div>
  );
}

function ShareCard({ code, mode, territory }: { code: string; mode: PlayMode; territory?: string }) {
  return (
    <article className="share-card">
      <picture>
        <source type="image/webp" srcSet="/images/politika-cover-vertical.webp" />
        <img src="/images/politika-cover-vertical.jpg" alt="" />
      </picture>
      <div>
        <p className="kicker">Reto comparativo</p>
        <strong>Polítika: El Mando</strong>
        <p>Código {code} · {mode === "ciudadano" ? "Modo Ciudadano" : "Modo Gobernante"}{territory ? ` · ${territory}` : ""}</p>
        <p className="fine">Comparta el código y el territorio para que otra sala gobierne las mismas crisis.</p>
      </div>
    </article>
  );
}

const GUIDE: { title: string; body: string; action: string; tab: Tab }[] = [
  { title: "Mira tus tres indicadores", body: "Arriba están Aprobación, Finanzas y Estabilidad. También ves la caja y el Capital Político con el que arrancas.", action: "Ya vi los indicadores", tab: "despacho" },
  { title: "Atiende la primera audiencia o crisis", body: "En Despacho y Crisis lee lo que pasa y elige una respuesta. Esa decisión gasta Capital Político.", action: "Ir al despacho", tab: "despacho" },
  { title: "Lanza tu primera obra", body: "En Obras y Contratos elige un proyecto. Verás la licitación arrancar en el diorama.", action: "Ir a obras", tab: "obras" },
  { title: "Avanza el trimestre", body: "Cuando no queden decisiones pendientes, pulsa Avanzar trimestre y mira el efecto en el territorio y los medios.", action: "Ir a avanzar", tab: "despacho" },
];

function guideStepFor(game: GameState): number {
  if (game.phase === "briefing" || game.phase === "audience") return 2;
  if (game.phase === "obra") return 3;
  return 4;
}

function pendingTabs(phase: GameState["phase"], over: boolean): Tab[] {
  const tabs: Tab[] = [];
  if (over) tabs.push("presupuesto");
  if (phase === "obra") tabs.push("obras");
  else if (phase === "voto") tabs.push("votacion");
  else if (phase === "medios") tabs.push("medios");
  else if (phase !== "fin") tabs.push("despacho");
  return tabs;
}

function guideCopy(step: number, phase: GameState["phase"]): { title: string; body: string; action: string; tab: Tab } {
  if (step === 4 && phase === "medios") {
    return {
      title: "Mira la reacción de los medios",
      body: "Responde a los titulares. Después pulsa Avanzar trimestre para ver el efecto real de tus decisiones.",
      action: "Ir a medios",
      tab: "medios",
    };
  }
  return GUIDE[step - 1];
}

function phaseHint(game: GameState): string {
  const phase = game.phase;
  if (phase === "briefing") return "lee la crisis y recibe las audiencias.";
  if (phase === "audience") return "elige una respuesta en la audiencia.";
  if (phase === "obra") return "lanza una obra o decide esperar.";
  if (phase === "medios") return "responde a los titulares y las redes.";
  if (phase === "cierre") return "pulsa Avanzar trimestre.";
  if (phase === "voto") return game.vote?.done ? "sigue al nuevo trimestre." : "abre la votación del hemiciclo.";
  if (phase === "cabildo") return "elige la prioridad del cabildo abierto.";
  if (phase === "periodico") return "lee la portada del año.";
  return "revisa la rendición de cuentas.";
}

function Emblem() {
  return (
    <svg className="emblem" viewBox="0 0 64 64" aria-hidden>
      <path d="M32 4 L56 15 V32 C56 47 45 57 32 61 C19 57 8 47 8 32 V15 Z" fill="none" stroke="#EAB308" strokeWidth="3" />
      <path d="M32 16 L43 22 V33 C43 41 38 46 32 49 C26 46 21 41 21 33 V22 Z" fill="#EAB308" />
    </svg>
  );
}
