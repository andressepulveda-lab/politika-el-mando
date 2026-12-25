import { useEffect, useMemo, useState } from "react";
import { CausalBoard } from "./components/CausalBoard";
import { Diorama } from "./components/Diorama";
import { Hemicycle } from "./components/Hemicycle";
import { MapView } from "./components/MapView";
import { FEATURED, findTerritory, loadCatalog } from "./data";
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

type Screen = "inicio" | "territorio" | "juego" | "pasaporte";
type Tab = "mapa" | "politicas" | "presupuesto" | "hemiciclo" | "medios" | "reformas" | "pasaporte";
type Layer = "poblacion" | "presupuesto" | "irca" | "mdm" | "alertas";

export function App() {
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [screen, setScreen] = useState<Screen>("inicio");
  const [mode, setMode] = useState<PlayMode>("gobernante");
  const [query, setQuery] = useState("");
  const [territory, setTerritory] = useState<Territory | null>(null);
  const [game, setGame] = useState<GameState | null>(null);
  const [tab, setTab] = useState<Tab>("mapa");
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

  const results = useMemo(() => {
    if (!catalog || query.trim().length < 2) return [];
    const q = query.trim().toLowerCase();
    return [...catalog.departments, ...catalog.territories]
      .filter((t) => t.name.toLowerCase().includes(q) || t.departmentName.toLowerCase().includes(q) || t.id.includes(q))
      .slice(0, 12);
  }, [catalog, query]);

  function start(t: Territory, playMode: PlayMode, seed?: number) {
    const gameSeed = seed ?? (challenge.trim() ? seedFromCode(challenge.trim()) : Date.now() % 1_000_000_000);
    setTerritory(t);
    setMode(playMode);
    setGame(createGame(t, playMode, gameSeed, false));
    setScreen("juego");
    setTab("mapa");
    stampPassport(t);
  }

  function resume() {
    if (!catalog) return;
    const saved = readSave();
    if (!saved) return;
    const t = findTerritory(catalog, saved.territoryId);
    if (!t) return;
    setGame(saved);
    setTerritory(t);
    setMode(saved.mode);
    setScreen("juego");
    setTab("mapa");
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
        mode={mode}
        challenge={challenge}
        retoOpen={retoOpen}
        hasSave={hasSave}
        onMode={setMode}
        onChallenge={setChallenge}
        onReto={() => setRetoOpen(true)}
        onStart={() => setScreen("territorio")}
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

      {screen === "territorio" && (
        <main className="picker">
          <p className="kicker">Elegir territorio</p>
          <h1>¿Dónde empieza el cuatrienio?</h1>
          <p>Inicio rápido o búsqueda entre los 1.103 municipios, los departamentos, Bogotá D.C. y la Presidencia.</p>
          <div className="mode-toggle" role="group" aria-label="Modo de juego">
            <button className={mode === "ciudadano" ? "on" : ""} onClick={() => setMode("ciudadano")}>Modo Ciudadano</button>
            <button className={mode === "gobernante" ? "on" : ""} onClick={() => setMode("gobernante")}>Modo Gobernante</button>
          </div>
          {challenge.trim() && <ShareCard code={challenge.trim()} mode={mode} />}
          <div className="featured">
            {FEATURED.map((item) => {
              const t = findTerritory(catalog, item.id);
              if (!t) return null;
              return (
                <button key={item.id} className="feature" onClick={() => start(t, mode)}>
                  <strong>{item.label}</strong>
                  <span>{item.note}</span>
                </button>
              );
            })}
          </div>
          <input className="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar municipio o departamento" />
          <ul className="results">
            {results.map((t) => (
              <li key={`${t.kind}-${t.id}`}>
                <button onClick={() => start(t, mode)}>
                  <strong>{t.name}</strong>
                  <span>{t.kind === "departamento" ? "Gobernación" : t.departmentName} · {t.id}</span>
                </button>
              </li>
            ))}
          </ul>
        </main>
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
  mode,
  challenge,
  retoOpen,
  hasSave,
  onMode,
  onChallenge,
  onReto,
  onStart,
  onResume,
  onPassport,
}: {
  mode: PlayMode;
  challenge: string;
  retoOpen: boolean;
  hasSave: boolean;
  onMode: (mode: PlayMode) => void;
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
        <div className="mode-toggle" role="group" aria-label="Modo de juego">
          <button className={mode === "ciudadano" ? "on" : ""} onClick={() => onMode("ciudadano")}>Modo Ciudadano</button>
          <button className={mode === "gobernante" ? "on" : ""} onClick={() => onMode("gobernante")}>Modo Gobernante</button>
        </div>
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
            <span>El mismo código y el mismo territorio repiten las mismas crisis. Luego elija el territorio.</span>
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
  const risks = (game.crisis ? 1 : 0) + game.projects.filter((p) => p.stage === "elefante").length + (over ? 1 : 0) + (game.mood === "paro" ? 1 : 0);
  const seats = territory.kind === "nacion" ? 102 : territory.seats;
  const chamber = territory.kind === "nacion" ? "Congreso" : territory.kind === "departamento" ? "Asamblea" : "Concejo municipal";
  const year = 2026 + Math.ceil(game.quarter / 4) - 1;

  return (
    <div className="mando">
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
              ["mapa", "Mapa táctico"],
              ["politicas", "Políticas"],
              ["presupuesto", "Presupuesto"],
              ["hemiciclo", "Hemiciclo"],
              ["medios", "Medios"],
              ["reformas", "Reformas"],
              ["pasaporte", "Pasaporte"],
            ] as [Tab, string][]
          ).map(([id, label]) => (
            <button key={id} className={tab === id ? "on" : ""} onClick={() => onTab(id)}>
              {label}
            </button>
          ))}
        </nav>
        <div className="command-meta">
          <span className="quarter-badge">T{game.quarter} · {year}</span>
          <span className="territory-pill">{territory.name}</span>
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

      <main className="game">
        {tab === "mapa" && (
          <div className="sala">
            <MapView
              territories={catalog.territories}
              departments={catalog.departments}
              active={territory}
              layer={layer}
              game={game}
              onLayer={onLayer}
              onSelect={onTerritory}
            />
            <div className="sala-center">
              <Diorama territory={territory} game={game} />
              <CausalBoard game={game} />
            </div>
            <div className="sala-side">
              <Hemicycle vote={game.vote} seats={seats} chamber={chamber} />
              <PhaseCard territory={territory} game={game} civic={civic} method={method} onMethod={onMethod} onGame={onGame} />
              {game.headlines[0] && (
                <article className="news-card">
                  <p className="kicker">{game.headlines[0].outlet}</p>
                  <strong>{game.headlines[0].text}</strong>
                </article>
              )}
            </div>
          </div>
        )}
        {tab === "politicas" && (
          <div className="stack">
            <PhaseCard territory={territory} game={game} civic={civic} method={method} onMethod={onMethod} onGame={onGame} />
            <Secop territory={territory} game={game} method={method} onMethod={onMethod} onGame={onGame} />
            <Cabinet game={game} />
          </div>
        )}
        {tab === "presupuesto" && <Budget territory={territory} game={game} onGame={onGame} />}
        {tab === "hemiciclo" && (
          <div className="stack">
            <Hemicycle vote={game.vote} seats={seats} chamber={chamber} />
            {game.phase === "voto" && game.vote && (
              <PhaseCard territory={territory} game={game} civic={civic} method={method} onMethod={onMethod} onGame={onGame} />
            )}
          </div>
        )}
        {tab === "medios" && <Media game={game} onGame={onGame} />}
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
          <strong>{game.phase === "fin" ? "Rendición de cuentas" : "En ejecución"}</strong>
        </div>
        <div>
          <span>Aprobación</span>
          <strong>{Math.round(game.indicators.aprobacion)}%</strong>
        </div>
        <div>
          <span>Ley 617</span>
          <strong className={over ? "bad" : "good"}>{ratio.toFixed(1)}% / {game.operatingCap}%</strong>
        </div>
        <div>
          <span>Riesgos activos</span>
          <strong className={risks ? "bad" : "good"}>{String(risks).padStart(2, "0")}</strong>
        </div>
        <div>
          <span>Caja</span>
          <strong>{cop(game.treasury)}</strong>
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
      <button className="primary" onClick={() => onGame(closeQuarter(game, territory))}>Cerrar trimestre</button>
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
        <Fact label="Predial" value={cop(oec?.predial)} note="DNP OEC 2024" status={oec?.predial != null ? "oficial" : "faltante"} />
        <Fact label="ICA" value={cop(oec?.ica)} note="DNP OEC 2024" status={oec?.ica != null ? "oficial" : "faltante"} />
        <Fact label="Regalías" value={cop(oec?.regalias)} note="DNP OEC 2024, destinación SGR" status={oec?.regalias != null ? "oficial" : "faltante"} />
        <Fact label="Fondos atados" value={cop(game.tied)} note="Destinación específica de juego, anclada al ingreso oficial" status="estimado" />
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
          <p className="kicker">Semáforo SECOP II</p>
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
        <Fact label="IRCA" value={f.irca?.value == null ? "Sin dato" : String(f.irca.value)} note={f.irca?.source ?? ""} status={f.irca?.status ?? "faltante"} />
        <Fact label="MDM" value={f.mdm?.value == null ? "Sin dato" : String(f.mdm.value)} note={f.mdm?.source ?? ""} status={f.mdm?.status ?? "faltante"} />
        <Fact label="Categoría Ley 617" value={f.ley617?.categoria ?? "Sin dato"} note={`${f.ley617?.source ?? ""} · vigencia ${f.ley617?.year ?? "n.d."}`} status={f.ley617?.status ?? "faltante"} />
        <Fact label="Curules" value={String(territory.seats)} note={territory.kind === "municipio" ? "Ley 136 de 1994, art. 22" : "Rango constitucional"} status="oficial" />
        <Fact label="PDET" value={territory.pdet ? "Sí" : "No"} note="ART, listado de 170 municipios" status="oficial" />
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

function Emblem() {
  return (
    <svg className="emblem" viewBox="0 0 64 64" aria-hidden>
      <path d="M32 4 L56 15 V32 C56 47 45 57 32 61 C19 57 8 47 8 32 V15 Z" fill="none" stroke="#EAB308" strokeWidth="3" />
      <path d="M32 16 L43 22 V33 C43 41 38 46 32 49 C26 46 21 41 21 33 V22 Z" fill="#EAB308" />
    </svg>
  );
}
