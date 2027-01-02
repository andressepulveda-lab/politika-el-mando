import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { isMuted, playSound, setMuted, startRegionMusic, unlockAudio } from "./audio";
import { CabinetBoard } from "./components/CabinetBoard";
import { CausalBoard } from "./components/CausalBoard";
import { CharacterAvatar, moodOf } from "./components/CharacterAvatar";
import { DebateCard } from "./components/DebateCard";
const Diorama = lazy(() => import("./components/Diorama").then((mod) => ({ default: mod.Diorama })));
const LivingMap = lazy(() => import("./components/LivingMap").then((mod) => ({ default: mod.LivingMap })));
import { Hemicycle } from "./components/Hemicycle";
import { downloadScoreCard, ScoreBoard } from "./components/ScoreBoard";
import { HowToPlay } from "./components/HowToPlay";
import { MiniTest } from "./components/MiniTest";
import { DesafiosDesk } from "./components/DesafiosDesk";
import { WhatsAppShare } from "./components/WhatsAppShare";
import { MedalCase } from "./components/MedalCase";
import { QuarterChallenge, StreetFeed } from "./components/StreetDesk";
import { MandateStart, type CommandRole } from "./components/MandateStart";
const MapView = lazy(() => import("./components/MapView").then((mod) => ({ default: mod.MapView })));
import { SecurityBoard } from "./components/SecurityBoard";
import { Term } from "./components/Term";
import { UtilitiesBoard } from "./components/UtilitiesBoard";
const EmergencyPilot = lazy(() => import("./components/EmergencyPilot").then((mod) => ({ default: mod.EmergencyPilot })));
import { openEmergency } from "./game/emergency";
import { neighborTable } from "./game/pueblo";
import { loadCatalog, loadTerritory } from "./data";
import { awardAlbum } from "./game/album";
import { CABINET_LINES, kidFund, kidText, missionFor, modeLabel, WORK_KID } from "./game/ages";
import { speak } from "./voice";
import { AlbumBook } from "./components/AlbumBook";
import { DailyChallenge } from "./components/DailyChallenge";
import { AtascoAyuda } from "./components/AtascoAyuda";
import { LeaderBoard } from "./components/LeaderBoard";
import { MayorFace } from "./components/MayorFace";
import { ClassroomDesk, classroomCode, downloadClassGuide, friendCode, parsePlayCode } from "./components/ClassroomGuide";
import { CLOTHES, readMayor, saveMayor, SKINS } from "./game/mayor";
import { cop, journalLine, num } from "./format";
import { CHARACTERS, MEDALS, PROJECTS, REFORMS } from "./game/content";
import { answerDebate } from "./game/debate";
import { buildLiving, ensureProtectionAccess, filePotReview, harvestLiving, paintZone, rescueLiving, seedLivingZones, upgradeLiving } from "./game/living";
import { loadMuniMaps, loadPotRecords } from "./game/territorio";
import { challengeCodeFor, mandateScore, parseChallengeCode } from "./game/score";
import {
  afterNewspaper,
  afterVote,
  answerAudience,
  answerMedia,
  caseForTerritory,
  chooseCabildo,
  closeQuarter,
  previewQuarterTreasury,
  continueBriefing,
  assistPotMunicipality,
  cofinanceMunicipality,
  decideExterior,
  fastForward,
  createGame,
  hydrateGame,
  pactGovernor,
  resolveVote,
  retryVote,
  seedFromCode,
  setFiscalDeficit,
  setOperating,
  skipProject,
  startProject,
  unlockReform,
  resubmitPlan,
} from "./game/engine";
import { fundFor, fundLabel, fundSheet, icldExplanation, methodLabel, workCost, workTerm } from "./game/hacienda";
import { acceptRescue, chooseCard, nearMissText, rankGapText } from "./game/agenda";
import { applyFirstDecision, firstChoices, firstDecisionCopy, waterAtRisk } from "./game/primera";
import { applyComeback } from "./game/remontada";
import { facturaMandato } from "./game/factura";
import { readRacha } from "./game/racha";
import { bumpAttempts, closeShortfalls, deliverReadyWorks, markSeen, pactPending, readAttempts, readWeek, rememberRival, readRival } from "./game/enganche";
import { ComboFlash, PactPicker, RealWorkClock, RealWaitButtons, StreakNote, WeekEventCard } from "./components/EnganchePanels";
import { applyCarreraStart, carreraProgress, openCongresoAgenda, recordCarrera } from "./game/carrera";
import { claimDiario, diarioRewardReady, readDiario, spendDiarioReward } from "./game/diario";
import { REGLA_META, deficitOf, fiscalLabel, fiscalOver, fiscalRatio } from "./game/fiscal";
import type { Catalog, ChallengeMode, ContractMethod, GameState, PlayMode, ProjectKind, Territory } from "./types";

const SAVE = "politika-save-v1";
const PASS = "politika-passport-v1";
const LEGACY_SAVE = "cuatrienio-save-v1";
const LEGACY_PASS = "cuatrienio-passport-v1";

type Screen = "inicio" | "mando" | "juego" | "pasaporte" | "diario" | "album" | "aula" | "test" | "desafios";
type Tab = "despacho" | "gabinete" | "presupuesto" | "obras" | "seguridad" | "servicios" | "politica";
type PoliticaPane = "votacion" | "reformas" | "medios" | "pasaporte";
type Layer = "poblacion" | "presupuesto" | "irca" | "mdm" | "alertas";

export function App() {
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [screen, setScreen] = useState<Screen>("inicio");
  const [mode, setMode] = useState<PlayMode>("ciudadano");
  const [bigType] = useState(() => localStorage.getItem("politika-type-v1") === "grande");
  const [challengeMode, setChallengeMode] = useState<ChallengeMode>("estandar");
  const [span, setSpan] = useState<4 | 16>(4);
  const [testWhich, setTestWhich] = useState<"before" | "after">("before");
  const [role, setRole] = useState<CommandRole | null>(null);
  const [startStep, setStartStep] = useState<1 | 2>(1);
  const [territory, setTerritory] = useState<Territory | null>(null);
  const [game, setGame] = useState<GameState | null>(null);
  const [tab, setTab] = useState<Tab>("despacho");
  const [howTo, setHowTo] = useState(false);
  const [layer, setLayer] = useState<Layer>("poblacion");
  const [method, setMethod] = useState<ContractMethod>("licitacion");
  const [challenge, setChallenge] = useState("");
  const [hasSave, setHasSave] = useState(false);
  const [savedFlash, setSavedFlash] = useState(false);

  useEffect(() => {
    setHasSave(Boolean(localStorage.getItem(SAVE) || localStorage.getItem(LEGACY_SAVE)));
    document.documentElement.dataset.theme = "dark";
    document.documentElement.dataset.type = bigType ? "grande" : "normal";
    document.documentElement.dataset.contrast = localStorage.getItem("politika-contrast-v1") === "alto" ? "alto" : "normal";
  }, [bigType]);

  function ensureCatalog() {
    if (catalog) return Promise.resolve(catalog);
    return loadCatalog().then((next) => {
      setCatalog(next);
      return next;
    }).catch((err: Error) => {
      setError(err.message);
      throw err;
    });
  }

  useEffect(() => {
    if (game) {
      localStorage.setItem(SAVE, JSON.stringify(game));
      setHasSave(true);
    }
  }, [game]);

  function start(t: Territory, playMode: PlayMode, seed?: number, spanOverride?: 4 | 16) {
    const pasted = challenge.trim();
    const play = pasted ? parsePlayCode(pasted) : null;
    const parsed = pasted ? parseChallengeCode(pasted) : null;
    const id = play?.territoryId ?? parsed?.territoryId ?? t.id;
    void loadTerritory(id).then((chosen) => {
      const code = pasted ? pasted.toUpperCase() : challengeCodeFor(chosen.id);
      const gameSeed = seed ?? play?.seed ?? (pasted ? seedFromCode(pasted) : Date.now() % 1_000_000_000);
      const spanNow = spanOverride ?? span;
      setTerritory(chosen);
      setMode(playMode);
      setSpan(spanNow);
      const started = spendDiarioReward(applyCarreraStart(createGame(chosen, playMode, gameSeed, false, challengeMode, code, playMode === "explorador" ? 16 : spanNow)));
      setGame(started);
      stampPassport(chosen);
      markSeen(chosen.id);
      setScreen("juego");
      setTab("despacho");
      setHowTo(false);
      startRegionMusic(chosen.region);
    }).catch((err: Error) => setError(err.message));
  }

  function resume() {
    const saved = readSave();
    if (!saved) return;
    void ensureCatalog().then(() => loadTerritory(saved.territoryId)).then((t) => {
      const hydrated = hydrateGame(saved, t);
      setGame(hydrated);
      setTerritory(t);
      setMode(hydrated.mode);
      setSpan(hydrated.mandateSpan === 4 ? 4 : 16);
      setScreen("juego");
      setTab("despacho");
      startRegionMusic(t.region);
    }).catch((err: Error) => setError(err.message));
  }

  function saveNow() {
    if (!game) return;
    localStorage.setItem(SAVE, JSON.stringify(game));
    setSavedFlash(true);
    window.setTimeout(() => setSavedFlash(false), 1400);
  }

  if (error) return <main className="boot">No cargaron los datos oficiales: {error}</main>;

  if (screen === "inicio") {
    return (
      <TitleScreen
        challenge={challenge}
        hasSave={hasSave}
        onChallenge={setChallenge}
        onStart={() => {
          void ensureCatalog().then(() => {
            setRole(null);
            setStartStep(1);
            setScreen("mando");
          });
        }}
        onResume={resume}
        onPassport={() => {
          void ensureCatalog().then(() => setScreen("pasaporte"));
        }}
        onDaily={() => {
          setScreen("diario");
        }}
        onTest={() => {
          setTestWhich("before");
          setScreen("test");
        }}
        onDesafios={() => setScreen("desafios")}
        onAlbum={() => {
          void ensureCatalog().then(() => setScreen("album"));
        }}
        onClass={() => {
          void ensureCatalog().then(() => setScreen("aula"));
        }}
      />
    );
  }

  if (screen === "diario") return <DailyChallenge onBack={() => setScreen("inicio")} />;
  if (screen === "test") return <MiniTest which={testWhich} onClose={() => setScreen(testWhich === "after" && game ? "juego" : "inicio")} />;
  if (screen === "desafios") return <DesafiosDesk onBack={() => setScreen("inicio")} />;
  if (!catalog) return <main className="boot">Cargando el índice de municipios…</main>;
  if (screen === "album") return <AlbumBook catalog={catalog} onBack={() => setScreen("inicio")} />;
  if (screen === "aula") return <ClassroomDesk catalog={catalog} onBack={() => setScreen("inicio")} />;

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
          challengeMode={challengeMode}
          span={span}
          onSpan={setSpan}
          onChallenge={setChallenge}
          onMode={setMode}
          onChallengeMode={setChallengeMode}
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
          onRetry={() => {
            bumpAttempts(territory.id);
            start(territory, game.mode, undefined, game.mandateSpan === 4 ? 4 : 16);
          }}
          onAfterTest={() => {
            setTestWhich("after");
            setScreen("test");
          }}
          onSave={saveNow}
          onTerritory={() => {
            /* El mapa informa el territorio; cambiar de gobierno se hace desde el inicio. */
          }}
        />
      )}
    </div>
  );
}

function MayorPicker() {
  const [look, setLook] = useState(() => readMayor());
  function update(next: typeof look) {
    setLook(next);
    saveMayor(next);
  }
  return (
    <section className="mayor-picker" aria-label="Tu personaje">
      <MayorFace look={look} />
      <div className="choice-row wrap">
        <button className={look.face === "redonda" ? "on" : ""} onClick={() => update({ ...look, face: "redonda" })}>Cara redonda</button>
        <button className={look.face === "alargada" ? "on" : ""} onClick={() => update({ ...look, face: "alargada" })}>Cara alargada</button>
        <button className={look.hat === "vueltiao" ? "on" : ""} onClick={() => update({ ...look, hat: "vueltiao" })}>Sombrero vueltiao</button>
        <button className={look.hat === "aguadeno" ? "on" : ""} onClick={() => update({ ...look, hat: "aguadeno" })}>Sombrero aguadeño</button>
        <button className={look.hat === "ninguno" ? "on" : ""} onClick={() => update({ ...look, hat: "ninguno" })}>Sin sombrero</button>
      </div>
      <div className="choice-row">
        {SKINS.map((skin) => (
          <button key={skin} className={`swatch ${look.skin === skin ? "on" : ""}`} style={{ background: skin }} aria-label="Color de piel" onClick={() => update({ ...look, skin })} />
        ))}
      </div>
      <div className="choice-row">
        {CLOTHES.map((cloth) => (
          <button key={cloth} className={`swatch ${look.cloth === cloth ? "on" : ""}`} style={{ background: cloth }} aria-label="Color de ropa" onClick={() => update({ ...look, cloth })} />
        ))}
      </div>
    </section>
  );
}

function TitleScreen({
  challenge,
  hasSave,
  onChallenge,
  onStart,
  onResume,
  onPassport,
  onDaily,
  onAlbum,
  onClass,
  onTest,
  onDesafios,
}: {
  challenge: string;
  hasSave: boolean;
  onChallenge: (value: string) => void;
  onStart: () => void;
  onResume: () => void;
  onPassport: () => void;
  onDaily: () => void;
  onAlbum: () => void;
  onClass: () => void;
  onTest: () => void;
  onDesafios: () => void;
}) {
  const racha = readRacha();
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
        <p className="title-hook">Todos critican al gobierno. ¿Tú lo harías mejor?</p>
        <p className="fine" data-testid="racha-diaria">{racha.days > 0 ? `Racha: ${racha.days}` : "Racha del reto"}</p>
        <DiarioPortada onDaily={onDaily} />
        <p className="fine" data-testid="evento-semana-portada">{readWeek().title}{readWeek().done ? " · cerrado" : ""}</p>
        <CarreraPortada />
        <div className="title-actions">
          <button className="cta-gold" onClick={onStart}>Nuevo Mandato</button>
          {hasSave && <button className="cta-ghost" onClick={onResume}>Continuar</button>}
          <button className="cta-ghost" data-testid="abrir-reto-diario" onClick={onDaily}>Reto diario</button>
        </div>
        <details className="reto-fold" data-testid="portada-mas">
          <summary>Más opciones</summary>
          <div className="title-actions">
            <button className="cta-ghost" onClick={onPassport}>Pasaporte</button>
            <button className="cta-ghost" onClick={onDaily}>Reto diario</button>
            <button className="cta-ghost" onClick={onAlbum}>Álbum</button>
            <button className="cta-ghost" onClick={onClass}>Modo aula</button>
            <button className="cta-ghost" onClick={onTest}>Mini test</button>
            <button className="cta-ghost" data-testid="abrir-desafios" onClick={onDesafios}>Desafíos</button>
          </div>
          <LeaderBoard />
          <MayorPicker />
          <label className="reto-field" data-testid="start-challenge-code">
            Código de reto (opcional)
            <input value={challenge} onChange={(e) => onChallenge(e.target.value)} placeholder="RET-76147-2026" />
            <span>El mismo código repite las mismas crisis. Luego pulse Nuevo Mandato.</span>
          </label>
        </details>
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
  onAfterTest,
  onRetry,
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
  onAfterTest: () => void;
  onRetry: () => void;
}) {
  const civic = caseForTerritory(territory);
  const ratio = fiscalRatio(game);
  const over = fiscalOver(game);
  const nation = territory.kind === "nacion";
  const risks = (game.crisis ? 1 : 0)
    + game.projects.filter((p) => p.stage === "elefante").length
    + (over ? 1 : 0)
    + (game.mood === "paro" ? 1 : 0)
    + (game.security?.alert ? 1 : 0)
    + (game.utilities?.protest ? 1 : 0)
    + (game.utilities?.sspd && game.utilities.sspd !== "estable" ? 1 : 0)
    + ((game.utilities?.fsriBalance ?? 0) < 0 ? 1 : 0)
    + (game.treasury < 0 ? 1 : 0);
  const seats = territory.kind === "nacion" ? 102 : territory.seats;
  const chamber = territory.kind === "nacion" ? "Congreso" : territory.kind === "departamento" ? "Asamblea" : "Concejo municipal";
  const span = game.mandateSpan === 4 ? 4 : 16;
  const year = 2026 + Math.ceil(game.quarter / 4) - 1;
  const stability = Math.round((game.indicators.seguridad + game.indicators.confianza) / 2);
  const pending = pendingTabs(game, over);
  const [guideOn, setGuideOn] = useState(() => game.quarter === 1 && localStorage.getItem("politika-guide-v1") !== "done");
  const [guideAck, setGuideAck] = useState(false);
  const [politica, setPolitica] = useState<PoliticaPane>("votacion");
  const [toast, setToast] = useState<ImpactToast | null>(null);
  const [medalToast, setMedalToast] = useState<string | null>(null);
  const [audioOff, setAudioOff] = useState(() => isMuted());
  const [voteReady, setVoteReady] = useState(true);
  const [closeAsk, setCloseAsk] = useState(false);
  const [closeHint, setCloseHint] = useState("");
  const [vecinos, setVecinos] = useState<null | { quarter: number; score: number; approval: number }>(null);
  const vecinosPlace = useRef<number | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [crisisOpen, setCrisisOpen] = useState(false);
  useEffect(() => {
    let cancel = false;
    Promise.all([loadMuniMaps(territory), loadPotRecords(territory)]).then(([maps, pots]) => {
      if (cancel || !game.living) return;
      const focusId = territory.kind === "municipio" ? territory.id : territory.kind === "nacion" ? "11001" : `${territory.id}001`;
      const map = maps[focusId];
      const pot = pots[focusId];
      const next = structuredClone(game);
      const seeded = seedLivingZones(next.living!, territory, map?.area_km2, pot?.tipo_instrumento || pot?.tipo_legal_ley_388, map);
      const patched = map ? ensureProtectionAccess(next.living!, map) : false;
      if (seeded || patched || next.living?.zoneSeed !== game.living.zoneSeed) onGame(next);
    }).catch(() => undefined);
    return () => {
      cancel = true;
    };
  }, [territory, game, onGame]);
  useEffect(() => {
    startRegionMusic(territory.region);
    if (game.mode !== "explorador" || localStorage.getItem("politika-voice-v1") === "off") return;
    const mission = missionFor(game.indicators);
    const line = game.phase === "briefing"
      ? `${game.crisis ?? "El despacho abre."} ${mission.title}.`
      : game.phase === "audience"
        ? "Alguien quiere hablar contigo. Elige una respuesta."
        : game.phase === "obra"
          ? `${mission.title}. Mira el costo y confirma.`
          : game.phase === "fin"
            ? "Terminó el mandato. Mira cómo quedó el pueblo."
            : "";
    if (line) speak(line, true);
  }, [game.phase, game.quarter, game.mode, game.crisis, game.indicators, territory.region]);

  const carreraCerrada = useRef("");
  const [carreraTick, setCarreraTick] = useState(0);
  useEffect(() => {
    if (game.phase !== "fin") return;
    setToast(null);
    setMedalToast(null);
    awardAlbum(territory, game);
    const cierre = `${territory.id}:${game.challengeCode ?? ""}:${game.quarter}:${mandateScore(game).total}`;
    if (carreraCerrada.current !== cierre) {
      carreraCerrada.current = cierre;
      recordCarrera(territory, game);
      setCarreraTick((value) => value + 1);
    }
  }, [game, territory]);

  const toastTimer = useRef<number | null>(null);
  const guideStep = guideAck ? guideStepFor(game) : 1;
  const previousPhase = useRef(game.phase);
  const nextStep = nextStepFor(game);

  function commit(next: GameState) {
    unlockAudio();
    const message = impactToast(game, next);
    onGame(next);
    if (next.vote?.done && !game.vote?.done) playSound("gavel");
    else if (next.quarter !== game.quarter || (next.phase === "fin" && game.phase !== "fin") || next.phase === "cabildo" && game.phase === "cierre") playSound("seal");
    if (next.phase !== "fin" && territory.kind === "municipio" && game.phase !== "cierre" && (next.quarter !== game.quarter || (next.phase === "cabildo" && game.phase !== "cabildo"))) {
      setVecinos({ quarter: game.quarter, score: next.score, approval: next.indicators.aprobacion });
    }
    else if (next.crisis && next.crisis !== game.crisis) playSound("crisis");
    else if (next.projects.length > game.projects.length) playSound("build");
    else playSound("click");
    if (next.phase !== "fin" && next.medalFlash && next.medalFlash !== game.medalFlash) {
      const medal = MEDALS.find((item) => item.id === next.medalFlash);
      setMedalToast(medal?.name ?? "Medalla desbloqueada");
      playSound("medal");
      window.setTimeout(() => setMedalToast(null), 3400);
    }
    if (!message || next.phase === "fin") return;
    setToast(message);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2200);
  }

  function goNext() {
    onTab(nextStep.tab);
    if (nextStep.pane) setPolitica(nextStep.pane);
    window.setTimeout(() => {
      document.querySelector(".decision, .module-board, .panel")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 40);
  }

  function closeTurn() {
    const missing = quarterChecks(game).filter((item) => !item.done);
    const pending = missing.length > 0 || Boolean(game.debate?.active);
    if (game.mode === "explorador") {
      if (pending && !closeAsk) {
        setCloseAsk(true);
        return;
      }
      setCloseAsk(false);
      if (pending) {
        const skipped = fastForward(game, territory);
        skipped.log.unshift("Cerró el trimestre con pasos pendientes. El juego resolvió lo que faltaba, sin un segundo castigo de Capital Político.");
        commit(skipped);
        return;
      }
    } else if (pending && !closeAsk) {
      setCloseHint(missing.map((item) => item.label).join(", ") || "Debate");
      goNext();
      return;
    } else if (pending && closeAsk) {
      setCloseAsk(false);
      setCloseHint("");
      const skipped = fastForward(game, territory);
      const steps = missing.map((item) => item.label).join(", ") || "Debate";
      skipped.log.unshift(`Cerraste sin terminar ${steps}. El juego resolvió esos pasos y no cobró Capital Político otra vez.`);
      commit(skipped);
      return;
    } else {
      setCloseAsk(false);
      setCloseHint("");
    }
    if (game.debate?.active) {
      onTab("politica");
      setPolitica("votacion");
      return;
    }
    if (game.phase === "cierre") {
      commit(closeQuarter(game, territory));
      return;
    }
    if (game.phase === "voto" && game.vote?.done) {
      commit(afterVote(game, territory));
      onTab("despacho");
      return;
    }
    if (game.phase === "periodico") {
      commit(afterNewspaper(game, territory));
      return;
    }
    goNext();
  }

  useEffect(() => {
    if (previousPhase.current === "voto" && game.phase === "briefing") {
      onTab("despacho");
      window.scrollTo({ top: 0 });
    }
    if (game.phase === "briefing" && previousPhase.current !== "briefing") onTab("despacho");
    if (game.phase === "voto") {
      onTab("politica");
      setPolitica("votacion");
    }
    if (game.phase === "obra") onTab("obras");
    if (game.phase === "medios") {
      onTab("politica");
      setPolitica("medios");
    }
    if (game.phase === "cabildo" || game.phase === "periodico") onTab(game.phase === "cabildo" ? "presupuesto" : "despacho");
    if (game.phase === "fin") {
      onTab("despacho");
      window.setTimeout(() => {
        document.querySelector("[data-testid='tarjeta-cierre']")?.scrollIntoView({ block: "center", behavior: "smooth" });
      }, 120);
    }
    previousPhase.current = game.phase;
  }, [game.phase, onTab]);

  const debateActive = Boolean(game.debate?.active);
  const debateWas = useRef(debateActive);
  useEffect(() => {
    if (debateWas.current && !debateActive) onTab("despacho");
    debateWas.current = debateActive;
  }, [debateActive, onTab]);

  useEffect(() => {
    if (game.phase === "voto" && game.vote?.done) setVoteReady(false);
    else setVoteReady(true);
  }, [game.phase, game.vote?.done, game.vote?.title]);

  useEffect(() => {
    const tick = () => {
      const delivered = deliverReadyWorks(game);
      if (delivered !== game) onGame(delivered);
    };
    tick();
    const timer = window.setInterval(tick, 15000);
    const onShow = () => { if (document.visibilityState === "visible") tick(); };
    document.addEventListener("visibilitychange", onShow);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onShow);
    };
  }, [game, onGame]);

  useEffect(() => {
    if (tab !== "politica" || politica !== "votacion" || game.phase !== "voto") {
      window.scrollTo({ top: 0 });
      return;
    }
    const frame = window.requestAnimationFrame(() => {
      document.querySelector(".vote-decision .decision .primary")?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [tab, politica, game.phase, game.vote?.done]);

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
      {howTo && <HowToPlay onClose={closeHowTo} child={game.mode === "explorador"} />}
      {game.mode === "explorador" && (
        <aside className="guide-friend" aria-live="polite">
          <span className="condor" aria-hidden>🦅</span>
          <div>
            <strong>Cóndor guía</strong>
            <p>{missionFor(game.indicators).title}. {missionFor(game.indicators).detail}</p>
          </div>
          <MayorFace look={readMayor()} size={48} />
        </aside>
      )}
      <header className="command">
        <div className="command-compact">
          <span className="territory-pill">{territory.name}</span>
          <span className="quarter-badge">T{game.quarter}/{span}</span>
          <button className="ghost mobile-menu-btn" aria-expanded={menuOpen} aria-label="Menú" onClick={() => setMenuOpen((open) => !open)}>Menú</button>
        </div>
        <div className="command-wide">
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
              ["despacho", "Despacho"],
              ["gabinete", "Gabinete"],
              ["presupuesto", "Presupuesto"],
              ["obras", game.mode === "explorador" ? "Obras" : game.mode === "ciudadano" ? "Obras" : "Obras y SECOP"],
              ["seguridad", "Seguridad"],
              ["servicios", "Servicios"],
              ["politica", "Política"],
            ] as [Tab, string][]
          ).map(([id, label]) => (
            <button key={id} className={`${tab === id ? "on" : ""} ${pending.includes(id) ? "pending" : ""} ${game.debate?.active && (id === "despacho" || id === "politica") ? "debate-alert" : ""}`} onClick={() => onTab(id)}>
              <NavIcon id={id} />
              {label}
              {pending.includes(id) && <i className={`pending-dot ${pendingTone(game, id)}`} aria-label="Decisión pendiente" />}
              {game.debate?.active && (id === "despacho" || id === "politica") && <i className="debate-pulse" aria-label="Debate en vivo" />}
            </button>
          ))}
        </nav>
        <div className="command-meta">
          <span className="quarter-badge">T{game.quarter} · {year}</span>
          <span className="territory-pill">{territory.name}</span>
          <CarreraChip territory={territory} />
          <span hidden>{carreraTick}</span>
          <span className="medal-count" data-testid="medal-count">🏆 {MEDALS.filter((medal) => (game.medals ?? []).includes(medal.id)).length}/{MEDALS.length}</span>
          <button
            className="ghost audio-toggle"
            aria-label={audioOff ? "Activar sonido" : "Silenciar sonido"}
            onClick={() => {
              unlockAudio();
              const next = !audioOff;
              setMuted(next);
              setAudioOff(next);
              if (!next) {
                playSound("click");
                startRegionMusic(territory.region);
              }
            }}
          >
            {audioOff ? "🔇" : "🔊"}
          </button>
          <button className="ghost howto-btn" onClick={() => onHowTo(true)}>? Cómo jugar</button>
          <button className="ghost" onClick={() => {
            const next = localStorage.getItem("politika-type-v1") !== "grande";
            localStorage.setItem("politika-type-v1", next ? "grande" : "normal");
            document.documentElement.dataset.type = next ? "grande" : "normal";
          }}>Letra grande</button>
          <button className="ghost" onClick={() => {
            const next = document.documentElement.dataset.contrast !== "alto";
            document.documentElement.dataset.contrast = next ? "alto" : "normal";
            localStorage.setItem("politika-contrast-v1", next ? "alto" : "normal");
          }}>Contraste</button>
          <button className="ghost" onClick={onSave}>{savedFlash ? "Guardado" : "Guardar"}</button>
          <button className="ghost meta-fast" onClick={() => commit(fastForward(game, territory))}>Avance rápido</button>
          <button className="ghost" onClick={onHome}>Inicio</button>
        </div>
        </div>
      </header>

      {menuOpen && (
        <div className="mobile-sheet" data-testid="mobile-menu" role="dialog" aria-label="Menú del mando">
          <button className="ghost" onClick={() => {
            unlockAudio();
            const next = !audioOff;
            setMuted(next);
            setAudioOff(next);
            if (!next) playSound("click");
          }}>{audioOff ? "Activar sonido" : "Silenciar sonido"}</button>
          <button className="ghost" onClick={() => { setMenuOpen(false); onHowTo(true); }}>Cómo jugar</button>
          <button className="ghost" onClick={() => {
            const next = localStorage.getItem("politika-type-v1") !== "grande";
            localStorage.setItem("politika-type-v1", next ? "grande" : "normal");
            document.documentElement.dataset.type = next ? "grande" : "normal";
          }}>Letra grande</button>
          <button className="ghost" onClick={() => {
            const off = localStorage.getItem("politika-voice-v1") !== "off";
            localStorage.setItem("politika-voice-v1", off ? "off" : "on");
          }}>Voz del guía</button>
          <button className="ghost" onClick={() => {
            const next = document.documentElement.dataset.contrast !== "alto";
            document.documentElement.dataset.contrast = next ? "alto" : "normal";
            localStorage.setItem("politika-contrast-v1", next ? "alto" : "normal");
          }}>Contraste alto</button>
          <button className="ghost" onClick={() => { onSave(); setMenuOpen(false); }}>{savedFlash ? "Guardado" : "Guardar"}</button>
          {game.mode !== "explorador" && <button className="ghost" data-testid="avance-rapido" onClick={() => { setMenuOpen(false); commit(fastForward(game, territory)); }}>Avance rápido</button>}
          <button className="ghost" onClick={() => { setMenuOpen(false); onHome(); }}>Inicio</button>
        </div>
      )}

      {game.crisis && (
        <div className={`breaking ${crisisOpen ? "open" : ""}`} role="status">
          <button type="button" className="breaking-pill" onClick={() => setCrisisOpen((open) => !open)}>
            {crisisOpen ? "Cerrar alerta" : "Alerta"}
          </button>
          <strong>NOTICIA DE ÚLTIMA HORA</strong>
          <span>{game.mode === "explorador" ? kidText(game.crisis) : game.crisis}</span>
        </div>
      )}

      <section className={`key-bars ${guideOn && game.quarter === 1 && guideStep === 1 ? "guide-target" : ""}`} aria-label="Indicadores clave">
        <div className="kpi-aprobacion"><span>{game.mode === "explorador" ? "Gente contenta" : "Aprobación"}</span><strong>{Math.round(game.indicators.aprobacion)}%</strong></div>
        <div className="kpi-caja"><span>{game.mode === "explorador" ? "Plata" : "Caja"}</span><strong className={over ? "bad" : "good"}>{cop(game.treasury)}</strong></div>
        <div><span>Orden</span><strong>{stability}%</strong></div>
        <div className="kpi-capital"><span>{game.mode === "explorador" ? "Decisiones" : <Term id="capital" />}</span><strong>{game.politicalCapital ?? 4}</strong></div>
        <div data-testid="fiscal-hud">
          <span>{game.mode === "explorador" ? "Cuentas" : nation ? <Term id="regla" /> : <Term id="ley617" />}</span>
          <strong className={over ? "bad" : "good"}>{nation ? fiscalLabel(game) : `${ratio.toFixed(1)}%`}</strong>
          {nation && <small className="fiscal-meta">meta &lt; {REGLA_META}% · PGN</small>}
        </div>
        <div><span>{game.mode === "explorador" ? "Alertas" : "Riesgos"}</span><strong className={risks ? "bad" : "good"}>{String(risks).padStart(2, "0")}</strong></div>
        <div data-testid="streak-count"><span>Racha</span><strong>{(game.streak ?? 0) > 0 ? `Racha x${game.streak}` : "—"}</strong></div>
        <div data-testid="mandate-score"><span>Puntaje</span><strong>{mandateScore(game).total}</strong></div>
        {game.mode !== "explorador" && (
          <div data-testid="factura-hud">
            <span>Factura</span>
            <strong>{cop(facturaMandato(game).invertido)}</strong>
            <small className="fiscal-meta">paradas {cop(facturaMandato(game).perdidoParadas)} · crisis {cop(facturaMandato(game).costoCrisis)}</small>
          </div>
        )}
      </section>

      {game.mode !== "explorador" && !game.tutorialDone && (
        <aside className="guide-banner first-decision" data-testid="primera-decision">
          <p className="kicker">Primera decisión</p>
          <strong>{firstDecisionCopy(territory).title}</strong>
          <p>{waterLead(territory)}</p>
          <details>
            <summary>Ver ficha</summary>
            <p>{firstDecisionCopy(territory).body}{game.lugar ? ` La atención queda en ${game.lugar.kind === "vereda" ? "la vereda" : game.lugar.kind === "comuna" ? "la comuna" : game.lugar.precision === "sector_dane" ? "" : "el barrio "}${game.lugar.name}${game.lugar.comuna && game.lugar.kind === "barrio" ? `, ${game.lugar.comuna}` : ""}.` : ""}</p>
          </details>
          <div className="choice-row wrap">
            {firstChoices(territory).map((choice) => (
              <button key={choice.id} className="primary" title={choice.hint} onClick={() => onGame(applyFirstDecision(game, choice.id, territory))}>
                {choice.label}
                <small>{choice.id === "escuchar" ? "+ aprobación" : choice.id === "obra" ? "− caja" : "− confianza"}</small>
              </button>
            ))}
          </div>
        </aside>
      )}

      {game.phase !== "fin" && (
        <AtascoAyuda game={game} hint={`Siguiente paso: ${nextStep.label}.`} onHelp={goNext} onGame={commit} />
      )}

      {game.comebackOffer && game.phase !== "fin" && (
        <aside className="guide-banner comeback-banner" data-testid="remontada">
          <p className="kicker">Remontada</p>
          <strong>Todavía se puede recuperar</strong>
          <p>Una decisión visible puede devolverte aire.</p>
          <div className="choice-row wrap">
            <button className="primary" onClick={() => onGame(applyComeback(game, territory, "barrios"))}>Recorrer barrios y cumplir</button>
            <button onClick={() => onGame(applyComeback(game, territory, "concejo"))}>Pactar una agenda corta</button>
            <button className="ghost" onClick={() => onGame(applyComeback(game, territory, "seguir"))}>Seguir sin remontada</button>
          </div>
        </aside>
      )}

      {guideOn && game.mode === "explorador" && game.quarter === 1 && !howTo && (
        <aside className="guide-banner">
          <p className="kicker">Guía {guideStep}/4</p>
          <strong>{guideCopy(guideStep, game.phase, game.mode).title}</strong>
          <p>{guideCopy(guideStep, game.phase, game.mode).body}</p>
          <div className="choice-row">
            <button
              className="primary"
              onClick={() => {
                if (guideStep === 1) setGuideAck(true);
                onTab(guideCopy(guideStep, game.phase, game.mode).tab);
                if (guideCopy(guideStep, game.phase, game.mode).pane) setPolitica(guideCopy(guideStep, game.phase, game.mode).pane!);
                window.setTimeout(() => {
                  const target = guideStep === 1 ? document.querySelector(".key-bars") : document.querySelector(".decision");
                  target?.scrollIntoView({ behavior: "smooth", block: "center" });
                }, 40);
              }}
            >
              {guideCopy(guideStep, game.phase, game.mode).action}
            </button>
            <button className="ghost" onClick={dismissGuide}>Omitir</button>
          </div>
        </aside>
      )}

      <main className={`game ${guideOn && game.quarter === 1 && guideStep > 1 ? "guiding" : ""}`}>
        {game.phase !== "fin" && <button type="button" className="next-step" onClick={goNext}>→ {nextStep.label}</button>}
        {game.phase !== "fin" && <StreakNote game={game} />}
        {game.phase !== "fin" && tab === "despacho" && <WeekEventCard game={game} onGame={commit} />}
        {game.phase !== "fin" && <PactPicker game={game} territory={territory} onGame={commit} />}
        <ComboFlash game={game} onGame={commit} />
        {game.phase !== "fin" && <RealWorkClock game={game} onGame={commit} />}
        {game.log.some((line) => line.includes("Premio del reto diario")) && (
          <p className="fine" data-testid="premio-diario">Premio del reto diario: +1 Capital Político para gastar en este mandato.</p>
        )}
        {tab === "despacho" && (
          <div className="stack">
            <div className={`despacho-board ${game.phase === "fin" ? "cierre" : ""}`}>
              <div className="despacho-decision">
                {game.debate?.active && (
                  <article className="decision debate-banner" data-testid="debate-banner">
                    <p className="kicker">Debate de control político · EN VIVO</p>
                    <h2>La oposición lo citó al {chamber}</h2>
                    <p>{game.debate.line}</p>
                    <button className="primary" onClick={() => { onTab("politica"); setPolitica("votacion"); }}>Ir al debate en vivo</button>
                  </article>
                )}
                {game.phase !== "obra" && game.phase !== "medios" && game.phase !== "voto" && game.phase !== "cabildo" && (
                  <PhaseCard territory={territory} game={game} civic={civic} method={method} voteReady={voteReady} onMethod={onMethod} onGame={commit} onAfterTest={onAfterTest} onHome={onHome} onRetry={onRetry} />
                )}
                {(game.phase === "obra" || game.phase === "medios" || game.phase === "voto" || game.phase === "cabildo") && (
                  <article className="decision">
                    <p className="kicker">Decisión pendiente</p>
                    <h2>{nextStep.label}</h2>
                    <button className="primary" onClick={goNext}>Ir a la decisión</button>
                  </article>
                )}
              </div>
              {game.phase !== "fin" && <div className="despacho-plaza">
                {territory.kind === "municipio" && (
                  <button
                    type="button"
                    className="cta-gold emergency-launch"
                    data-testid="emergency-launch"
                    onClick={() => onGame(openEmergency(game, territory))}
                  >
                    {game.mode === "explorador" ? "Hay una emergencia" : "Emergencia en tu municipio"}
                  </button>
                )}
                <Suspense fallback={<p className="fine">Cargando la plaza…</p>}>
                  <Diorama territory={territory} game={game} onGame={commit} />
                </Suspense>
              </div>}
              {game.phase !== "fin" && <details className="despacho-reto">
                <summary>Reto del trimestre</summary>
                <QuarterChallenge game={game} />
              </details>}
              {game.cashClose && <CashCloseBoard game={game} />}
              {game.phase !== "fin" && <details className="despacho-redes">
                <summary>Prensa</summary>
                <StreetFeed game={game} />
              </details>}
            </div>
            {game.phase !== "fin" && <details>
              <summary>Gabinete</summary>
              <Cabinet game={game} territory={territory} />
            </details>}
          </div>
        )}
        {tab === "obras" && (
          <div className="stack">
            {game.projects.filter((project) => project.stage !== "terminada" && project.stage !== "elefante").map((project) => (
              <RealWaitButtons key={project.id} game={game} kind={project.kind} projectId={project.id} onGame={commit} />
            ))}
            {game.phase === "obra" && (
              <PhaseCard territory={territory} game={game} civic={civic} method={method} voteReady={voteReady} onMethod={onMethod} onGame={commit} onAfterTest={onAfterTest} onHome={onHome} onRetry={onRetry} />
            )}
            {game.mode !== "explorador" && <Secop territory={territory} game={game} method={method} onMethod={onMethod} onGame={commit} />}
            <section className="panel living-obras" data-testid="obras-vivo">
              <header className="panel-head">
                <div>
                  <p className="kicker">Territorio Vivo</p>
                  <h2>Constructor del territorio</h2>
                </div>
              </header>
              <Suspense fallback={<p className="fine">Cargando el mapa de este territorio…</p>}>
              <LivingMap
                territory={territory}
                game={game}
                night={false}
                expanded
                onBuild={(plotId, building, force) => commit(buildLiving(game, territory, plotId, building, force))}
                onUpgrade={(plotId) => commit(upgradeLiving(game, territory, plotId))}
                onHarvest={(plotId) => {
                  const result = harvestLiving(game, territory, plotId);
                  if (result.note) commit(result.state);
                }}
                onRescue={(plotId) => commit(rescueLiving(game, territory, plotId))}
                onPaint={(plotId, zone) => commit(paintZone(game, territory, plotId, zone))}
                onFilePot={() => commit(filePotReview(game, territory))}
                onCofinance={(muniId, name, kind) => commit(cofinanceMunicipality(game, territory, muniId, name, kind))}
                onAssistPot={(muniId, name) => commit(assistPotMunicipality(game, territory, muniId, name))}
                onPact={(muniId, name, department) => commit(pactGovernor(game, territory, muniId, name, department))}
                onGame={commit}
              />
              </Suspense>
            </section>
          </div>
        )}
        {tab === "presupuesto" && (
          <div className="stack">
            {game.phase === "cabildo" && (
              <PhaseCard territory={territory} game={game} civic={civic} method={method} voteReady={voteReady} onMethod={onMethod} onGame={commit} onAfterTest={onAfterTest} onHome={onHome} onRetry={onRetry} />
            )}
            <Budget territory={territory} game={game} onGame={commit} />
            <PlanBoard territory={territory} game={game} onGame={commit} />
            <CashCloseBoard game={game} />
          </div>
        )}
        {tab === "gabinete" && <CabinetBoard territory={territory} game={game} onGame={commit} />}
        {tab === "seguridad" && <SecurityBoard territory={territory} game={game} onGame={commit} />}
        {tab === "servicios" && <UtilitiesBoard territory={territory} game={game} onGame={commit} />}
        {tab === "politica" && (
          <div className="stack">
            <div className="chip-row" role="tablist" aria-label="Política">
              {([
                ["votacion", "Votación"],
                ["reformas", "Reformas"],
                ["medios", "Medios y Mapa"],
                ["pasaporte", "Pasaporte"],
              ] as [PoliticaPane, string][]).map(([id, label]) => (
                <button key={id} className={politica === id ? "chip on" : "chip"} onClick={() => setPolitica(id)}>{label}</button>
              ))}
            </div>
            {politica === "votacion" && (
              <div className="stack vote-decision">
                {game.debate && (
                  <DebateCard
                    game={game}
                    territory={territory}
                    onAnswer={(replyId) => commit(answerDebate(game, territory, replyId))}
                  />
                )}
                {game.phase === "voto" && game.vote && (
                  <PhaseCard territory={territory} game={game} civic={civic} method={method} voteReady={voteReady} onMethod={onMethod} onGame={commit} onAfterTest={onAfterTest} onHome={onHome} onRetry={onRetry} />
                )}
                {(game.carreraUnlocks ?? []).includes("congreso") && (
                  <article className="decision" data-testid="agenda-congreso">
                    <p className="kicker">Desbloqueo de carrera</p>
                    <h2>Agenda de Congreso</h2>
                    <p>Cerraste la Presidencia. Esta agenda se radica una vez por mandato y no crea una ley nueva.</p>
                    <button className="primary" disabled={Boolean(game.congresoAgenda)} onClick={() => commit(openCongresoAgenda(game))}>
                      {game.congresoAgenda ? "Agenda ya radicada" : "Radicar agenda de Congreso"}
                    </button>
                  </article>
                )}
                <Hemicycle
                  vote={game.vote}
                  seats={seats}
                  chamber={chamber}
                  pendingProject={game.phase === "obra"}
                  debateMood={game.debate ? game.debate.independentMood : null}
                  debateLive={Boolean(game.debate?.active)}
                  onPresentProject={() => onTab("obras")}
                  onOpenReforms={() => setPolitica("reformas")}
                  onRevealDone={() => setVoteReady(true)}
                />
                {territory.kind === "nacion" && (
                  <article className="decision">
                    <p className="kicker">Política exterior · art. 189</p>
                    <h2>Cancillería y frontera</h2>
                    <p>Dirigir las relaciones internacionales es competencia del Presidente. Cada decisión gasta 1 de Capital Político.</p>
                    <div className="choice-row wrap">
                      <button onClick={() => commit(decideExterior(game, "comercio"))}>Abrir ronda comercial</button>
                      <button onClick={() => commit(decideExterior(game, "frontera"))}>Coordinar la frontera</button>
                      <button onClick={() => commit(decideExterior(game, "cooperacion"))}>Firmar cooperación</button>
                    </div>
                  </article>
                )}
              </div>
            )}
            {politica === "reformas" && <Reforms game={game} territory={territory} onGame={commit} />}
            {politica === "medios" && (
              <div className="stack">
                <Media game={game} territory={territory} onGame={commit} />
                <Suspense fallback={<p className="fine">Cargando el mapa del departamento…</p>}>
                <MapView
                  territories={catalog.territories}
                  departments={catalog.departments}
                  active={territory}
                  layer={layer}
                  game={game}
                  onLayer={onLayer}
                  onSelect={onTerritory}
                />
                </Suspense>
                <CausalBoard game={game} />
              </div>
            )}
            {politica === "pasaporte" && <FactSheet territory={territory} game={game} civic={civic} learned={game.learned} challenge={challenge} mode={game.mode} medals={game.medals ?? []} />}
          </div>
        )}

        {game.capsules[0] && (
          <aside className="capsule">
            <p className="kicker">¿Por qué pasó esto?</p>
            <strong>{game.mode === "explorador" ? kidCapsuleTitle(game.capsules[0].title) : game.capsules[0].title}</strong>
            <p>{game.mode === "explorador" ? kidCapsule(game.capsules[0].title, game.capsules[0].body) : game.capsules[0].body}</p>
            {game.mode === "explorador" && <p className="fine">Fuente: {game.capsules[0].title}.</p>}
          </aside>
        )}
      </main>

      {medalToast && (
        <div className="medal-toast" role="status" data-testid="medal-toast">
          <strong>Logro desbloqueado</strong>
          <span>{medalToast}</span>
        </div>
      )}

      {toast && (
        <div className="toast" role="status">
          <strong>{toast.lead}</strong>
          <span>
            {toast.bits.map((bit) => (
              <em key={bit.text} className={bit.tone}>{bit.text}</em>
            ))}
          </span>
        </div>
      )}

      <footer className="status-strip turn-strip">
        <div>
          <span>Turno</span>
          <strong>{game.phase === "fin" ? "Siguiente paso: volver a la portada" : game.mode === "explorador" ? `Turno ${game.quarter} de 16` : `Trimestre ${game.quarter} de ${span} · ${year}`}</strong>
        </div>
        <ul className="turn-check">
          {quarterChecks(game).map((item) => (
            <li key={item.label} className={item.done ? "done" : ""}>{item.done ? "✓" : "○"} {item.label}</li>
          ))}
        </ul>
        {game.phase === "fin"
          ? <button className="primary" data-testid="cierre-portada" onClick={onHome}>Volver a la portada</button>
          : <button className="primary" onClick={closeTurn}>{game.mode === "explorador" ? "Cerrar el turno →" : "Cerrar Trimestre →"}</button>}
        {game.mode !== "explorador" && game.phase !== "fin" && previewQuarterTreasury(game, territory).closing < 0 && (
          <p className="bad" data-testid="caja-alerta">Si cierras ahora, la caja queda en {cop(previewQuarterTreasury(game, territory).closing)}. El trimestre puede terminar bajo cero.</p>
        )}
        {game.mode !== "explorador" && game.phase !== "fin" && quarterChecks(game).some((item) => !item.done) && (
          <button className="ghost" data-testid="close-skip" onClick={() => setCloseAsk(true)}>Cerrar sin terminar</button>
        )}
        {closeHint && game.mode !== "explorador" && <p className="fine" data-testid="close-hint">Falta: {closeHint}. El trimestre sigue abierto y no se cobra Capital Político.</p>}
      </footer>
      <nav className="thumb-nav" aria-label="Navegación principal" data-testid="thumb-nav">
        {([
          ["despacho", "Despacho"],
          ["obras", "Obras"],
          ["politica", "Política"],
          ["presupuesto", "Presupuesto"],
        ] as [Tab, string][]).map(([id, label]) => (
          <button key={id} className={tab === id ? "on" : ""} onClick={() => { setMoreOpen(false); onTab(id); }}>
            {label}
            {pending.includes(id) && <i className={`pending-dot ${pendingTone(game, id)}`} />}
          </button>
        ))}
        <button className={moreOpen || tab === "gabinete" || tab === "seguridad" || tab === "servicios" ? "on" : ""} data-testid="thumb-more" onClick={() => setMoreOpen((open) => !open)}>Más</button>
      </nav>
      {game.emergency?.open && territory.kind === "municipio" && (
        <Suspense fallback={<p className="fine">Abriendo la emergencia…</p>}>
          <EmergencyPilot territory={territory} game={game} onGame={onGame} />
        </Suspense>
      )}

      {moreOpen && (
        <div className="more-sheet" data-testid="more-sheet" role="dialog" aria-label="Más secciones">
          <button onClick={() => { setMoreOpen(false); onTab("gabinete"); }}>Gabinete</button>
          <button onClick={() => { setMoreOpen(false); onTab("seguridad"); }}>Seguridad</button>
          <button onClick={() => { setMoreOpen(false); onTab("servicios"); }}>Servicios</button>
          {game.mode !== "explorador" && game.phase !== "fin" && previewQuarterTreasury(game, territory).closing < 0 && (
            <p className="bad" data-testid="caja-alerta">Si cierras ahora, la caja queda en {cop(previewQuarterTreasury(game, territory).closing)}. El trimestre puede terminar bajo cero.</p>
          )}
          {game.phase !== "fin" && <button className="primary" data-testid="more-close-quarter" onClick={() => { setMoreOpen(false); closeTurn(); }}>{game.mode === "explorador" ? "Cerrar el turno" : "Cerrar Trimestre"}</button>}
        </div>
      )}
      {vecinos && territory.kind === "municipio" && (
        <aside className="vecinos-aviso" data-testid="vecinos-modal" role="status" aria-label="Contra los vecinos">
          <VecinosCierre
            territory={territory}
            game={game}
            quarter={vecinos.quarter}
            score={vecinos.score}
            approval={vecinos.approval}
            onPlace={(place) => {
              if (vecinosPlace.current !== null && vecinosPlace.current === place) setVecinos(null);
              else vecinosPlace.current = place;
            }}
          />
          <button className="ghost" data-testid="vecinos-seguir" onClick={() => setVecinos(null)}>Cerrar aviso</button>
        </aside>
      )}
      {closeAsk && (
        <div className="protect-modal" data-testid="close-confirm" role="dialog" aria-modal="true">
          <div className="protect-card">
            <p>{game.mode === "explorador"
              ? "Todavía faltan pasos. Si cierras ahora, pierdes 2 decisiones. ¿Cerrar de todas formas?"
              : closeConfirmText(game)}</p>
            <div className="choice-row">
              <button className="ghost" onClick={() => setCloseAsk(false)}>Seguir el trimestre</button>
              <button className="danger" data-testid="close-anyway" onClick={closeTurn}>Cerrar de todas formas</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function PhaseCard({
  territory,
  game,
  civic,
  method,
  voteReady,
  onMethod,
  onGame,
  onAfterTest,
  onHome,
  onRetry,
}: {
  territory: Territory;
  game: GameState;
  civic: { title: string; fact: string; competence: string };
  method: ContractMethod;
  voteReady: boolean;
  onMethod: (method: ContractMethod) => void;
  onGame: (game: GameState) => void;
  onAfterTest?: () => void;
  onHome: () => void;
  onRetry: () => void;
}) {
  if (game.phase === "fin") {
    return (
      <article className="decision">
        <p className="kicker">{game.mode === "explorador" ? "Fin del mandato" : game.mandateSpan === 4 ? "Balance del mandato corto" : "Balance del cuatrienio · Fin de mandato"}</p>
        <h2>{game.mode === "explorador" ? `Así quedó ${territory.name}` : game.mandateSpan === 4 ? `Así cerraste ${territory.name}` : `Cierra el cuatrienio en ${territory.name}`}</h2>
        <p>{mandateScore(game).total} / 1.000 · {Math.round(game.indicators.aprobacion)}%</p>
        {game.mode !== "explorador" && <WhatsAppShare game={game} territory={territory} />}
        <ScoreBoard game={game} territory={territory} />
        {territory.kind === "municipio" && <VecinosCierre territory={territory} game={game} />}
        <CarreraCierre territory={territory} />
        <p className="fine" data-testid="cierre-siguiente-paso">Siguiente paso: volver a la portada.</p>
        <div data-testid="casi-lo-logras">
          {closeShortfalls(game).map((line) => <p key={line} className="fine">{line}</p>)}
        </div>
        <button className="primary" data-testid="intentar-de-nuevo" onClick={onRetry}>Intentar de nuevo</button>
        <p className="fine" data-testid="intentos">Intentos en {territory.name}: {readAttempts(territory.id) + 1}</p>
        <button className="ghost" data-testid="cierre-siguiente" onClick={onHome}>Volver a la portada</button>
        {game.mode !== "explorador" && onAfterTest && <button className="ghost" data-testid="test-despues" onClick={onAfterTest}>Mini test después de jugar</button>}
        {game.comebackWon && <p className="fine" data-testid="remontada-lograda">Hubo remontada: el mandato se recuperó después de ir abajo.</p>}
        {game.mode !== "explorador" && (
          <details className="fine" data-testid="mdm-comparar">
            <summary>MDM {territory.facts.mdm?.value ?? "sin dato"}</summary>
            <p>
              Desempeño real de {territory.name}: MDM {territory.facts.mdm?.value ?? "sin dato"}
              {territory.facts.mdm?.year ? ` (${territory.facts.mdm.year})` : ""}.
              Fuente: {territory.facts.mdm?.source ?? "DNP, Medición de Desempeño Municipal"}.{" "}
              {territory.kind === "municipio" ? "El DNP publica la Medición de Desempeño Municipal. No hay un IDM aparte en datos abiertos; no se inventó." : "La MDM es municipal. La Presidencia y el departamento no tienen un IDM aparte en datos abiertos; no se inventó."}
              Tu cierre de juego: aprobación {Math.round(game.indicators.aprobacion)}, educación {Math.round(game.indicators.educacion)}, vías {Math.round(game.indicators.vias)}. Esas cifras son del mandato, no el MDM.
            </p>
          </details>
        )}
        {game.mode !== "explorador" && (
          <details className="fine" data-testid="factura-final">
            <summary>Factura {cop(facturaMandato(game).invertido)}</summary>
            <p>
              Factura del mandato: invertido {cop(facturaMandato(game).invertido)}, perdido en obras paradas {cop(facturaMandato(game).perdidoParadas)}, crisis {cop(facturaMandato(game).costoCrisis)}. Lo de obras paradas y crisis es estimación del juego.
            </p>
          </details>
        )}
        <EndExtras game={game} territory={territory} />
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
          <button className="primary" onClick={() => onGame(resolveVote(game, territory))}>Abrir votación</button>
        ) : (
          <>
            {nearMissText(game) && <p className="alert-line" data-testid="near-miss">{nearMissText(game)}</p>}
            {game.vote.passed === false && (
              <button className="primary" data-testid="voto-reintento" onClick={() => onGame(retryVote(game, territory))}>Intentar de nuevo</button>
            )}
            {game.vote.passed === false && <p className="fine" data-testid="voto-intentos">Intentos de esta votación: {(game.voteAttempts ?? 0) + 1}</p>}
            <button className="primary" disabled={!voteReady} onClick={() => onGame(afterVote(game, territory))}>
              {voteReady ? (game.potReview?.returnPhase || game.reformVote?.returnPhase ? "Volver al territorio" : "Seguir al trimestre") : "Contando curules…"}
            </button>
          </>
        )}
      </article>
    );
  }
  if (game.phase === "cabildo") {
    return (
      <article className="decision">
        <p className="kicker">{game.mode === "explorador" ? "La gente propone" : "Cabildo abierto · Ley 1757 de 2015"}</p>
        <h2>{game.mode === "explorador" ? "¿Qué arreglamos primero?" : "Presupuesto participativo"}</h2>
        <div className="choice-row">
          <button onClick={() => onGame(chooseCabildo(game, "agua"))}>{game.mode === "explorador" ? "💧 Agua de la vereda" : "Agua veredal"}</button>
          <button onClick={() => onGame(chooseCabildo(game, "vias"))}>{game.mode === "explorador" ? "🛣️ Caminos de la vereda" : "Vías terciarias"}</button>
          <button onClick={() => onGame(chooseCabildo(game, "jovenes"))}>{game.mode === "explorador" ? "🏫 Escuela y jóvenes" : "Jóvenes y educación"}</button>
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
        <p className="kicker">{game.mode === "explorador" ? `Turno ${game.quarter}` : `Trimestre ${game.quarter}`}</p>
        {game.mandateSpan === 4 && game.mode !== "explorador" && (
          <p className="fine" data-testid="ritmo-corto">
            {game.quarter === 1 && "Arranque: la plaza ya está mirando. Decide ya y deja una obra en marcha."}
            {game.quarter === 2 && "Sube la tensión: lo que dejaste quieto vuelve en titulares."}
            {game.quarter === 3 && "Si la obra abre, hay alivio. Si no, el último trimestre llega sin nada que mostrar."}
            {game.quarter >= 4 && "Último trimestre. Lo que se vea hoy es lo que la gente va a contar, y la tarjeta se puede compartir."}
          </p>
        )}
        <h2>{game.mode === "explorador" ? kidText(game.crisis ?? "Hoy el pueblo abre sin un problema grande") : (game.crisis ?? "El despacho abre sin crisis mayor")}</h2>
        {!game.cardPick && (game.cards?.length ?? 0) > 0 && (
          <p className="fine" data-testid="elige-tarjeta">Elige una tarjeta.</p>
        )}
        {game.forecastNote && (
          <details className="alert-line" data-testid="forecast-note">
            <summary>Pronóstico del trimestre</summary>
            <p>{game.mode === "explorador" ? kidText(game.forecastNote).replaceAll("IDEAM", "el pronóstico del clima") : game.forecastNote}</p>
          </details>
        )}
        {game.rescueOffer && (
          <div className="factcard" data-testid="rescue-offer">
            <strong>{game.mode === "explorador" ? (game.rescueOffer === "findeter" ? "Un préstamo para salir del apuro" : "Una ayuda para una obra chica") : game.rescueOffer === "findeter" ? "Crédito Findeter de rescate" : "Cofinanciación de rescate"}</strong>
            <p>{game.rescueOffer === "findeter" ? "Entra caja ahora. Se paga después." : "Alcanza para una obra chica."}</p>
            <button className="primary" onClick={() => onGame(acceptRescue(game, territory))}>Aceptar el rescate</button>
          </div>
        )}
        {!game.cardPick && (game.cards?.length ?? 0) > 0 && (
          <div className="policy-cards" data-testid="policy-cards">
            {game.cards!.map((card) => (
              <article key={card.id} className="policy-card">
                <button type="button" onClick={() => onGame(chooseCard(game, card.id))}>
                  <strong>{game.mode === "explorador" ? kidText(card.title) : card.title}</strong>
                </button>
                <details>
                  <summary>Ver más</summary>
                  <small>{game.mode === "explorador" ? kidText(card.detail) : card.detail}</small>
                </details>
              </article>
            ))}
          </div>
        )}
        {game.cardPick && <p className="fine">Programa elegido: {game.mode === "explorador" ? kidText(game.cards?.find((card) => card.id === game.cardPick)?.title ?? "") : game.cards?.find((card) => card.id === game.cardPick)?.title}.</p>}
        {game.mode !== "mando" && game.mode !== "explorador" && (
          <div className="factcard">
            <strong>Pasó en Colombia · {civic.title}</strong>
            <details>
              <summary>Ver el hecho</summary>
              <p>{civic.fact}</p>
              <p><em>Qué competencia aplica.</em> {civic.competence}</p>
            </details>
          </div>
        )}
        {game.mode === "explorador" && (
          <div className="factcard mission-card">
            <strong>{missionFor(game.indicators).icon} {missionFor(game.indicators).title}</strong>
            <p>{missionFor(game.indicators).detail}</p>
          </div>
        )}
        <button className="primary" disabled={Boolean((game.cards?.length && !game.cardPick) || pactPending(game))} onClick={() => onGame(continueBriefing(game))}>{(game.cards?.length && !game.cardPick) ? "Elige una tarjeta para seguir" : pactPending(game) ? "Elige una de las tres mejoras" : game.mode === "explorador" ? "Escuchar a la gente" : "Recibir audiencias"}</button>
      </article>
    );
  }
  if (game.phase === "audience") {
    const card = game.audiences[game.audienceIndex];
    if (!card) return null;
    const person = CHARACTERS.find((c) => c.id === card.character);
    const mood = moodOf(game.relations[card.character] ?? 50);
    return (
      <article className="decision audience-card" data-testid="audience-card">
        <div className="audience-head">
          <CharacterAvatar id={card.character} />
          <div>
            <p className="kicker">Audiencia · {person?.role}</p>
            <h2>{person?.name}</h2>
            <span className={`mood-chip mood-${mood.toLowerCase()}`}>{mood}</span>
          </div>
        </div>
        <h3>{card.title}</h3>
        <p>{game.mode === "explorador" ? kidText(card.body) : card.body}</p>
        {game.mode !== "mando" && <p className="fine">{CABINET_LINES[card.character]}</p>}
        {game.mode !== "explorador" && <p className="fine" data-testid="audiencia-capital">Esta audiencia: comprometer la respuesta gasta 1 de Capital Político. Quedan {game.politicalCapital ?? 0}. Aplazar no gasta capital y baja aprobación y confianza.</p>}
        <div className="choice-row audience-choices">
          {(game.quarter + card.id.length) % 2 === 1 ? (
            <>
              <button onClick={() => onGame(answerAudience(game, territory, "right"))}>
                <strong>{game.mode === "explorador" ? `✋ ${kidText(card.right)}` : card.right}</strong>
                {game.mode !== "explorador" && <small>{card.rightHint ? `${card.rightHint} ` : ""}No gasta Capital Político. Baja aprobación y confianza.</small>}
              </button>
              <button disabled={game.mode !== "explorador" && (game.politicalCapital ?? 0) < 1} onClick={() => onGame(answerAudience(game, territory, "left"))}>
                <strong>{game.mode === "explorador" ? `👂 ${kidText(card.left)}` : card.left}</strong>
                {game.mode !== "explorador" && <small>{(game.politicalCapital ?? 0) < 1 ? "Sin Capital Político. " : ""}{card.leftHint ? `${card.leftHint} ` : ""}Gasta 1 de Capital Político.</small>}
              </button>
            </>
          ) : (
            <>
              <button disabled={game.mode !== "explorador" && (game.politicalCapital ?? 0) < 1} onClick={() => onGame(answerAudience(game, territory, "left"))}>
                <strong>{game.mode === "explorador" ? `👂 ${kidText(card.left)}` : card.left}</strong>
                {game.mode !== "explorador" && <small>{(game.politicalCapital ?? 0) < 1 ? "Sin Capital Político. " : ""}{card.leftHint ? `${card.leftHint} ` : ""}Gasta 1 de Capital Político.</small>}
              </button>
              <button onClick={() => onGame(answerAudience(game, territory, "right"))}>
                <strong>{game.mode === "explorador" ? `✋ ${kidText(card.right)}` : card.right}</strong>
                {game.mode !== "explorador" && <small>{card.rightHint ? `${card.rightHint} ` : ""}No gasta Capital Político. Baja aprobación y confianza.</small>}
              </button>
            </>
          )}
        </div>
      </article>
    );
  }
  if (game.phase === "obra") {
    const planBlocked = game.plan?.status === "rechazado";
    const canOpenWork = PROJECTS.some((project) => (!project.unlock || game.reforms.includes(project.unlock)) && game.treasury >= workCost(game, project.kind));
    const skipLabel = game.mode === "explorador" ? "Seguir sin obra este turno" : "No abrir obra este trimestre";
    const skipFirst = game.mode !== "explorador" && !planBlocked && !canOpenWork;
    return (
      <article className="decision">
        <p className="kicker">{game.mode === "explorador" ? "Misión de obra" : "Obra del trimestre"}</p>
        <h2>{game.mode === "explorador" ? "Elige qué vas a arreglar" : planBlocked ? "El Concejo no dejó abrir obra" : skipFirst ? "Este trimestre la caja no alcanza" : "Elige una obra y confírmala"}</h2>
        {game.mode !== "explorador" && !planBlocked && <p className="fine">Toca una obra disponible. Las que dicen «falta» todavía no se pueden abrir. Si no abres obra, el trimestre sigue sin esa mejora.</p>}
        {(game.quarterFlags?.licensed || game.quarterFlags?.mandated || game.quarterFlags?.emergency) && (
          <div className="factcard" data-testid="obra-ya-cuenta">
            <strong>La obra, el refuerzo o la emergencia de este trimestre ya cuenta</strong>
            <p>No hace falta abrir otra obra para marcar Gabinete/Obras.</p>
            <button className="primary" data-testid="obra-seguir-ya-cuenta" onClick={() => onGame(skipProject(game, territory))}>Seguir a los medios</button>
          </div>
        )}
        {skipFirst && <p className="bad" data-testid="obra-sin-caja-trimestre">Ninguna obra cabe en la caja de {cop(game.treasury)}. Sigue sin obra o espera el próximo trimestre.</p>}
        {skipFirst && <button className="primary" data-testid="obra-seguir-sin-caja" onClick={() => onGame(skipProject(game, territory))}>{skipLabel}</button>}
        <div className="chip-row">
          {(["licitacion", "abreviada", "directa"] as ContractMethod[]).map((m) => (
            <button key={m} className={method === m ? "chip on" : "chip"} onClick={() => onMethod(m)}>
              {game.mode === "explorador" ? (m === "licitacion" ? "Concurso abierto" : m === "abreviada" ? "Compra corta" : "Atajo rápido") : methodLabel(m)}
            </button>
          ))}
        </div>
        {game.mode === "explorador" && method === "directa" && <p className="fine">El atajo es más rápido. Después puede salir caro y la gente se entera.</p>}
        {planBlocked ? (
          <div className="factcard" data-testid="plan-rejected">
            <strong>{game.mode === "explorador" ? "El concejo no aprobó el plan" : "El Concejo rechazó el Plan de Desarrollo"}</strong>
            <p>{game.mode === "explorador" ? "Hasta que aprueben el plan, no se puede abrir una obra nueva. Puedes pedir que lo miren otra vez." : "No se pueden abrir obras nuevas hasta radicar y aprobar un plan ajustado."}</p>
            <button className="primary" data-testid="resubmit-plan" onClick={() => onGame(resubmitPlan(game, territory))}>{game.mode === "explorador" ? "Pedir que miren el plan otra vez" : "Radicar plan ajustado"}</button>
            <button className="ghost" data-testid="obra-seguir-sin-plan" onClick={() => onGame(skipProject(game, territory))}>{skipLabel}</button>
          </div>
        ) : (
          <WorkSheet game={game} territory={territory} method={method} onGame={onGame} />
        )}
        {!skipFirst && !planBlocked && <button className="ghost" onClick={() => onGame(skipProject(game, territory))}>{skipLabel}</button>}
      </article>
    );
  }
  if (game.phase === "medios") {
    return <Media game={game} territory={territory} onGame={onGame} decide />;
  }
  return (
    <article className="decision">
      <p className="kicker">Cierre</p>
      <h2>Ejecutar el trimestre</h2>
      <p>{game.mode === "explorador" ? "Al cerrar el turno ves qué cambió en el pueblo, en la plata y en la gente." : `La simulación mueve obras, caja, grupos e indicadores. ${territory.kind === "nacion" ? "La regla fiscal y el déficit se verifican aquí." : "El tope de la Ley 617 se verifica aquí."}`}</p>
      {game.mode !== "explorador" && previewQuarterTreasury(game, territory).closing < 0 && (
        <p className="bad" data-testid="caja-alerta">Si cierras ahora, la caja queda en {cop(previewQuarterTreasury(game, territory).closing)}. El trimestre puede terminar bajo cero.</p>
      )}
      <CashCloseBoard game={game} />
      {territory.kind === "municipio" && <VecinosCierre territory={territory} game={game} />}
      <button className="primary" onClick={() => onGame(closeQuarter(game, territory))}>{game.mode === "explorador" ? "Cerrar el turno →" : "Cerrar Trimestre →"}</button>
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
        {territory.kind === "nacion" ? (
          <>
            <article className="fact"><span><Term id="pgn" /></span><strong>{cop(territory.facts.pgn?.total ?? game.annualIncome)}</strong><small>{territory.facts.pgn?.source ?? "PGN 2026"}</small></article>
            <article className="fact" data-testid="regla-budget"><span><Term id="regla" /></span><strong>{deficitOf(game).toFixed(1)}% PIB</strong><small>Déficit de juego. Meta del mandato: menor a {REGLA_META}%. No es una serie oficial del catálogo.</small></article>
          </>
        ) : (
          <>
            <Fact label={game.mode === "explorador" ? "Plata de libre uso" : "ICLD de referencia"} value={cop(game.icld)} note={game.mode === "explorador" ? `Fuente: ${ley?.source ?? "sin certificación"}${ley?.year ? ` · ${ley.year}` : ""}${game.icldEstimated || ley?.status !== "oficial" ? " · estimado" : ""}.` : icldExplanation(territory, game.icld, Boolean(game.icldEstimated))} status={game.icldEstimated || ley?.status !== "oficial" ? "estimado" : "oficial"} />
            <article className="fact"><span>{game.mode === "explorador" ? "Tope de gastos" : <Term id="ley617" />}</span><strong>{game.operatingCap}%</strong><small>{game.mode === "explorador" ? `Cuánto se puede gastar en sueldos y cuentas del despacho. Fuente: ${ley?.source ?? "sin certificación"}${ley?.year ? ` · ${ley.year}` : ""}.` : "Tope de funcionamiento sobre ICLD"}</small></article>
          </>
        )}
        <article className="fact"><span>{game.mode === "explorador" ? "Plata con destino" : <Term id="sgp" />}</span><strong>{game.mode === "explorador" ? "Escuela, salud y agua" : "Destinación específica"}</strong><small>{game.mode === "explorador" ? "Esa plata no se puede gastar en otra cosa. El desglose del pueblo es estimado." : "Educación, salud y agua no son caja libre. El desglose municipal es estimado."}</small></article>
        <Fact label={game.mode === "explorador" ? "Impuesto de las casas" : "Predial"} value={cop(oec?.predial)} note={game.mode === "explorador" ? `Fuente: ${oec?.source ?? "DNP OEC 2024"}. No se suma para sacar la plata de libre uso.` : "DNP OEC 2024. No se suma al ICA para obtener el ICLD."} status={oec?.predial != null ? "oficial" : "faltante"} />
        <Fact label={game.mode === "explorador" ? "Impuesto de los negocios" : "ICA"} value={cop(oec?.ica)} note={game.mode === "explorador" ? `Fuente: ${oec?.source ?? "DNP OEC 2024"}. Es distinto de la plata de libre uso.` : "DNP OEC 2024. Recaudo de industria y comercio, distinto del ICLD."} status={oec?.ica != null ? "oficial" : "faltante"} />
        {territory.kind !== "municipio" && (
          <Fact label="Regalías" value={cop(oec?.regalias)} note={game.mode === "explorador" ? `Fuente: ${oec?.source ?? "DNP OEC 2024"}.` : "DNP OEC 2024, destinación SGR"} status={oec?.regalias != null ? "oficial" : "faltante"} />
        )}
        {territory.kind === "municipio" && fundSheet(game, territory).map((line) => (
          <Fact key={line.id} label={game.mode === "explorador" ? kidFund(line.label) : line.label} value={cop(line.left)} note={`${game.mode === "explorador" ? kidText(line.source) : line.source} Asignado ${cop(line.amount)}. Gastado ${cop(line.spent)}.`} status={line.status} />
        ))}
        <article className="fact"><span>{game.mode === "explorador" ? "Plata para cuidar el pueblo" : <Term id="fonset" />}</span><strong>{cop(game.security?.fonset)}</strong><small>{game.mode === "explorador" ? "Sale de un pedazo de las obras. Sirve para luces, cámaras y prevención." : "Saldo del Fondo de Seguridad Territorial"}</small></article>
        <article className="fact"><span>{game.mode === "explorador" ? "Fondo del agua" : <Term id="fsri" />}</span><strong className={(game.utilities?.fsriBalance ?? 0) < 0 ? "bad" : "good"}>{cop(game.utilities?.fsriBalance)}</strong><small>{game.mode === "explorador" ? "Si el fondo queda en rojo, el hueco se paga una sola vez al cerrar el turno." : "Saldo anual frente a la política legal de partida. Si el saldo queda negativo, el hueco se cobra una sola vez al cerrar el trimestre."}</small></article>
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
      {territory.kind === "nacion" ? (
        <>
          <label className="slider">
            Déficit fiscal de juego (% del PIB)
            <input
              type="range"
              min={2}
              max={7.5}
              step={0.1}
              value={deficitOf(game)}
              onChange={(e) => onGame(setFiscalDeficit(game, Number(e.target.value)))}
            />
            <span>{deficitOf(game).toFixed(1)}% PIB · meta menor a {REGLA_META}%</span>
          </label>
          <p className={fiscalOver(game) ? "bad" : "good"}>
            {fiscalOver(game)
              ? `Supera la meta de la regla fiscal: ${deficitOf(game).toFixed(1)}% del PIB frente a menos de ${REGLA_META}%.`
              : `Regla fiscal en meta: ${deficitOf(game).toFixed(1)}% del PIB, por debajo de ${REGLA_META}%.`}
          </p>
        </>
      ) : (
        <>
          <label className="slider">
            Gasto de funcionamiento anual
            <input
              type="range"
              min={Math.round(game.icld * 0.3)}
              max={Math.round(game.icld * 0.95)}
              step={Math.max(1_000_000, Math.round(game.icld * 0.005))}
              value={game.operatingSpend}
              onChange={(e) => onGame(setOperating(game, Number(e.target.value)))}
            />
            <span>{cop(game.operatingSpend)} · tope {game.operatingCap}% {game.mode === "explorador" ? "de la plata de libre uso" : "de ICLD"}</span>
          </label>
          <p className={fiscalOver(game) ? "bad" : "good"}>
            {game.mode === "explorador"
              ? (fiscalOver(game) ? `Las cuentas se pasaron: ${fiscalRatio(game).toFixed(1)}%. El tope es ${game.operatingCap}%.` : `Cuentas en orden: ${fiscalRatio(game).toFixed(1)}%. El tope es ${game.operatingCap}%.`)
              : fiscalOver(game)
                ? `Supera el tope de la Ley 617: ${fiscalRatio(game).toFixed(1)}% frente al máximo de ${game.operatingCap}%.`
                : `Semáforo Ley 617: ${fiscalRatio(game).toFixed(1)}% frente al tope de ${game.operatingCap}%.`}
          </p>
        </>
      )}
    </section>
  );
}

function Media({ game, territory, onGame, decide }: { game: GameState; territory: Territory; onGame: (g: GameState) => void; decide?: boolean }) {
  return (
    <section className="panel">
      <header className="panel-head">
        <div>
          <p className="kicker">{game.mode === "explorador" ? "Lo que dice la gente" : "Termómetro mediático"}</p>
          <h2>{game.mode === "explorador" ? "Noticias del pueblo" : "Percepción y realidad"}</h2>
        </div>
      </header>
      <ul className="headlines">
        {game.headlines.map((h) => (
          <li key={h.id}>
            <span>{h.outlet}</span>
            <strong>{game.mode === "explorador" ? kidText(h.text) : h.text}</strong>
            <em>{h.fake ? (game.mode === "explorador" ? "Rumor sin revisar" : "Cadena sin verificar") : (game.mode === "explorador" ? "Pasó en el juego" : "Hecho de la simulación")}{game.mode === "explorador" ? "" : ` · calor ${h.heat}`}</em>
          </li>
        ))}
      </ul>
      <p className="fine">{game.mode === "explorador" ? `Un rumor no es un dato. La gente contenta de verdad es ${Math.round(game.indicators.aprobacion)}%.` : `Brecha percepción-realidad: la cadena de WhatsApp no es un dato oficial. La aprobación real del juego es ${Math.round(game.indicators.aprobacion)}.`}</p>
      {(decide || game.phase === "medios") && (
        <div className="choice-row wrap">
          <button onClick={() => onGame(answerMedia(game, territory, "rueda"))}>{game.mode === "explorador" ? "Contar lo que pasó" : "Rueda de prensa"}</button>
          <button onClick={() => onGame(answerMedia(game, territory, "datos"))}>{game.mode === "explorador" ? "Mostrar los datos" : "Desmentir con datos abiertos"}</button>
          <button onClick={() => onGame(answerMedia(game, territory, "pedagogia"))}>{game.mode === "explorador" ? "Explicar en la radio" : "Campaña pedagógica"}</button>
          <button onClick={() => onGame(answerMedia(game, territory, "silencio"))}>{game.mode === "explorador" ? "No decir nada" : "Silencio estratégico"}</button>
          <button onClick={() => onGame(answerMedia(game, territory, "pauta"))}>{game.mode === "explorador" ? "Pagar un aviso" : "Pauta regulada"}</button>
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
      {game.mode === "ciudadano" && <p className="fine">Aquí ves cómo se contratan las obras. La licitación es más lenta y abierta. El atajo rápido puede salir caro después.</p>}
      {secop ? (
        <p>
          Desde 2024 la entidad registra {num(secop.contratosDesde2024)} contratos por {cop(secop.valorDesde2024)}. Fuente: {secop.source}.
        </p>
      ) : (
        <p>No hay contratos SECOP II agregados para esta entidad desde 2024. El semáforo de juego sigue disponible; no se inventa un conteo oficial.</p>
      )}
      <div className="chip-row">
        {(["licitacion", "abreviada", "directa"] as ContractMethod[]).map((m) => (
          <button key={m} className={method === m ? "chip on" : "chip"} onClick={() => onMethod(m)}>{methodLabel(m)}</button>
        ))}
      </div>
      <p className="fine">Licitación: más lenta y más transparente. Directa: más rápida y con más riesgo de Contraloría, Procuraduría y veeduría (Ley 850 de 2003). Adiciones: tope del 50% del valor inicial.</p>
      <ul className="work-list">
        {game.projects.map((p) => (
          <li key={p.id}>{p.name} · {methodLabel(p.method)} · {cop(p.cost)} · {fundLabel(fundFor(p.kind))} · {p.quartersLeft} trimestres · riesgo {Math.round(p.risk * 100)}%</li>
        ))}
      </ul>
      <p className="fine">Lista única de obras del mandato, incluidas las del mapa y del territorio vivo.</p>
      {game.phase === "obra" && <SecopContract game={game} territory={territory} method={method} onGame={onGame} />}
    </section>
  );
}

function SecopContract({
  game,
  territory,
  method,
  onGame,
}: {
  game: GameState;
  territory: Territory;
  method: ContractMethod;
  onGame: (g: GameState) => void;
}) {
  const [kind, setKind] = useState<ProjectKind | "">("");
  const chosen = PROJECTS.find((item) => item.kind === kind);
  return (
    <div className="secop-contract" data-testid="secop-contract">
      {game.phase === "obra" ? (
        <p className="fine">La obra de este trimestre se elige arriba. Ahí ves el costo y la fuente antes de confirmar.</p>
      ) : (
      <div className="project-grid">
        {PROJECTS.map((project) => {
          const locked = Boolean(project.unlock && !game.reforms.includes(project.unlock));
          const reform = REFORMS.find((item) => item.id === project.unlock);
          return (
            <button
              key={project.kind}
              className={kind === project.kind ? "chip on" : ""}
              data-testid={`secop-pick-${project.kind}`}
              disabled={locked}
              onClick={() => setKind(project.kind)}
            >
              {project.name}{locked ? ` · Requiere ${reform?.name ?? "reforma"}` : ""}
            </button>
          );
        })}
      </div>
      )}
      {chosen && (
        <p className="fine" data-testid="secop-preview">
          Costo {cop(workCost(game, chosen.kind))} · fuente {fundLabel(fundFor(chosen.kind))} · plazo {workTerm(method)} trimestres · riesgo de elefante {method === "directa" ? "42%" : method === "abreviada" ? "22%" : "10%"} antes de SECOP.
          {method === "directa" ? " La directa es más rápida y el riesgo queda visible antes de firmar." : " La licitación es más lenta y más segura."}
        </p>
      )}
      {game.phase !== "obra" && (
      <button
        className="primary"
        data-testid="secop-hire"
        disabled={!chosen}
        onClick={() => chosen && onGame(startProject(game, territory, chosen.kind, method))}
      >
        {chosen ? `Confirmar ${chosen.name}` : "Elija la obra que va a contratar"}
      </button>
      )}
    </div>
  );
}

function kidCapsuleTitle(title: string) {
  if (title.startsWith("Ley 617")) return "El tope de las cuentas";
  if (title.startsWith("SGP")) return "Plata con destino";
  if (title.startsWith("SECOP")) return "Obras a la vista";
  if (title.startsWith("Ley 1523")) return "Cuidar cuando hay riesgo";
  if (title.startsWith("Tutela")) return "Pedir que te protejan";
  return kidText(title);
}

function kidCapsule(title: string, body: string) {
  if (title.startsWith("Ley 617")) return "El pueblo no puede gastar en sueldos y cuentas del despacho más de un tope. Si se pasa, las cuentas se ponen en alerta.";
  if (title.startsWith("SGP")) return "Hay plata que solo sirve para la escuela, la salud y el agua. No se puede usar en otra cosa.";
  if (title.startsWith("SECOP")) return "Las obras se publican para que la gente pueda verlas. Un concurso abierto es más lento y más claro. Un atajo rápido puede salir caro después.";
  if (title.startsWith("Ley 1523")) return "Cuando hay lluvia, sequía o un riesgo, el alcalde o el gobernador tiene que cuidar a la gente y pedir ayuda.";
  if (title.startsWith("Tutela")) return "Cualquier persona puede pedir que le protejan un derecho, como la salud o el agua.";
  return kidText(body);
}

function kidRole(id: string, role: string, kind: Territory["kind"]) {
  if (id === "hacienda") return "Cuida la plata";
  if (id === "concejo") return kind === "nacion" ? "El Congreso" : kind === "departamento" ? "La Asamblea" : "El concejo";
  if (id === "jac") return "La junta del barrio";
  if (id === "prensa") return "La radio del pueblo";
  if (id === "gremio") return "Los que venden y producen";
  if (id === "enlace") return "Habla con la gobernación";
  if (id === "policia") return "Cuida la plaza";
  if (id === "contratista") return "Hace las obras";
  if (id === "ambiente") return "Cuida el agua y el monte";
  return role;
}

function Cabinet({ game, territory }: { game: GameState; territory: Territory }) {
  return (
    <section className="panel">
      <header className="panel-head"><div><p className="kicker">Gabinete</p><h2>Personajes con agenda</h2></div></header>
      <div className="cast">
        {CHARACTERS.map((c) => {
          const rel = game.relations[c.id] ?? 50;
          const name = c.id === "concejo"
            ? territory.kind === "nacion" ? "Presidente del Congreso" : territory.kind === "departamento" ? "Presidente de la Asamblea" : c.name
            : c.name;
          const role = c.id === "concejo"
            ? territory.kind === "nacion" ? "Congreso de la República" : territory.kind === "departamento" ? "Asamblea Departamental" : "Concejo municipal"
            : c.role;
          return (
            <article key={c.id} className="person">
              <CharacterAvatar id={c.id} size={48} />
              <strong>{name}</strong>
              <span>{game.mode === "explorador" ? kidRole(c.id, role, territory.kind) : role}</span>
              <small>{CABINET_LINES[c.id]}</small>
              <meter min={0} max={100} value={rel} />
            </article>
          );
        })}
      </div>
    </section>
  );
}

function WorkSheet({ game, territory, method, onGame }: { game: GameState; territory: Territory; method: ContractMethod; onGame: (g: GameState) => void }) {
  const mission = missionFor(game.indicators);
  const unlocked = (project: (typeof PROJECTS)[number]) => !project.unlock || game.reforms.includes(project.unlock);
  const affordable = PROJECTS.find((project) => unlocked(project) && game.treasury >= workCost(game, project.kind));
  const firstOpen = affordable ?? PROJECTS.find((project) => unlocked(project));
  const [kind, setKind] = useState<ProjectKind | "">(game.mode === "explorador" ? mission.work as ProjectKind : (firstOpen?.kind ?? ""));
  const [allWorks, setAllWorks] = useState(game.mode !== "explorador");
  const chosen = PROJECTS.find((item) => item.kind === kind);
  const pool = allWorks ? PROJECTS : PROJECTS.filter((project) => project.kind === mission.work || project.kind === kind || (!project.unlock && ["parque", "placa", "colegio", "mercado"].includes(project.kind)));
  const shown = [...pool].sort((a, b) => Number(!unlocked(a)) - Number(!unlocked(b)) || Number(game.treasury < workCost(game, a.kind)) - Number(game.treasury < workCost(game, b.kind)));
  const chosenCost = chosen ? workCost(game, chosen.kind) : 0;
  const shortCash = Boolean(chosen && game.treasury < chosenCost);
  return (
    <div className="work-sheet" data-testid="work-sheet">
      <div className="project-grid">
        {shown.map((project) => {
          const locked = Boolean(project.unlock && !game.reforms.includes(project.unlock));
          const reform = REFORMS.find((item) => item.id === project.unlock);
          return (
            <button key={project.kind} className={kind === project.kind ? "chip on" : ""} data-testid={`secop-pick-${project.kind}`} disabled={locked} onClick={() => setKind(project.kind)}>
              {game.mode === "explorador" ? `${WORK_KID[project.kind]?.icon ?? "🛠️"} ${WORK_KID[project.kind]?.name ?? project.name}` : project.name}{locked ? ` · ${game.mode === "explorador" ? "todavía no" : `falta ${reform?.name ?? "una reforma"}`}` : ` · ${cop(workCost(game, project.kind))}`}
            </button>
          );
        })}
      </div>
      {chosen && (
        <article className="fact" data-testid="work-sheet-preview">
          <span>Ficha previa</span>
          <strong>{game.mode === "explorador" ? (WORK_KID[chosen.kind]?.name ?? chosen.name) : chosen.name}</strong>
          <small>{game.mode === "explorador" ? `Cuesta ${cop(workCost(game, chosen.kind))} y tarda ${workTerm(method)} turnos.` : `Costo ${cop(workCost(game, chosen.kind))} · fuente ${fundLabel(fundFor(chosen.kind))} · plazo ${game.mandateSpan === 4 ? Math.min(workTerm(method), 2) : workTerm(method)} trimestres · ${methodLabel(method)}`}</small>
          {shortCash && <p className="bad" data-testid="obra-sin-caja">No alcanza la caja. Esta obra cuesta {cop(chosenCost)} y hay {cop(game.treasury)}. Elige una más barata o sigue sin obra.</p>}
          {!shortCash && game.log[0] && /caja|desbloqueado|Plan de Desarrollo|fuente/i.test(game.log[0]) && <p className="bad" data-testid="obra-bloqueo">{game.log[0]}</p>}
          <button className="primary work-confirm" data-testid="work-sheet-confirm" disabled={shortCash} onClick={() => onGame(startProject(game, territory, chosen.kind, method))}>Confirmar obra</button>
        </article>
      )}
      {game.mode === "explorador" && !allWorks && <button className="ghost" onClick={() => setAllWorks(true)}>Ver todas las obras</button>}
    </div>
  );
}

function PlanBoard({ territory, game, onGame }: { territory: Territory; game: GameState; onGame: (g: GameState) => void }) {
  if (!game.plan || territory.kind !== "municipio") return null;
  return (
    <section className="panel" data-testid="plan-board">
      <header className="panel-head"><div><p className="kicker">{game.mode === "explorador" ? "Plan del pueblo" : "Plan de Desarrollo"}</p><h2>{game.mode === "explorador" ? "Lo que queremos mejorar" : "Metas del mandato"}</h2></div></header>
      <p>{game.mode === "explorador" ? `Estado: ${game.plan.status}. Punto de partida ${game.plan.mdmBaseline}. Fuente: ${game.plan.mdmSource}.` : `Estado: ${game.plan.status}. MDM de línea base ${game.plan.mdmBaseline}. Fuente: ${game.plan.mdmSource}.`}</p>
      <ul className="work-list">
        {game.plan.goals.map((goal) => {
          const current = Math.round(game.indicators[goal.indicator as keyof typeof game.indicators] ?? goal.baseline);
          const linked = game.projects.filter((project) => project.kind === goal.work);
          const workKind = goal.work as ProjectKind;
          const workName = PROJECTS.find((item) => item.kind === workKind)?.name ?? goal.work;
          return (
            <li key={goal.id}>{game.mode === "explorador" ? `${kidText(goal.label)}: empezó en ${goal.baseline}, la meta es ${goal.target}, hoy va en ${current}. Obra: ${WORK_KID[workKind]?.name ?? workName}.` : `${goal.label}: línea base ${goal.baseline}, meta ${goal.target}, hoy ${current}. Obra ligada: ${workName}, costo de referencia ${cop(workCost(game, workKind))}. ${linked.length ? `${linked.length} en la lista de obras` : "Sin obra abierta"}`}</li>
          );
        })}
      </ul>
      {game.plan.status === "rechazado" && (
        <button className="primary" data-testid="resubmit-plan" onClick={() => onGame(resubmitPlan(game, territory))}>{game.mode === "explorador" ? "Pedir que miren el plan otra vez" : "Radicar plan ajustado"}</button>
      )}
      {game.plan.status === "pendiente" && <p className="fine">{game.mode === "explorador" ? "El concejo mira el plan al pasar al turno 2. Si no lo aprueba, no se abren obras nuevas." : "El Concejo vota el Plan de Desarrollo al pasar al trimestre 2. Si lo rechaza, no se abren obras nuevas."}</p>}
    </section>
  );
}

function DiarioPortada({ onDaily }: { onDaily: () => void }) {
  const diario = readDiario();
  const ready = diarioRewardReady();
  return (
    <aside className="diario-portada" data-testid="diario-portada">
      <strong>{diario.done ? "Reto cerrado" : "Reto de hoy"}</strong>
      <span>{diario.done ? `Puntaje ${diario.score}.` : "Tres decisiones."}</span>
      {!diario.done && <button type="button" className="primary" onClick={onDaily}>Abrir el reto</button>}
      {diario.done && !diario.claimed && <button type="button" className="primary" data-testid="diario-reclamar-portada" onClick={() => { claimDiario(); onDaily(); }}>Reclamar el premio</button>}
      {ready && <span>Premio listo: +1 Capital Político al empezar el mandato.</span>}
    </aside>
  );
}

function CarreraPortada() {
  const progress = carreraProgress();
  return (
    <aside className="carrera-chip" data-testid="carrera-portada">
      <strong>Carrera: {progress.title}</strong>
      <span>{progress.nextTitle ? `Sigue ${progress.nextTitle}` : "Mandato en curso"}</span>
      <details>
        <summary>Ver más</summary>
        <span>{progress.nextHint}</span>
        {progress.pending[0] && <span>Siguiente desbloqueo: {progress.pending[0]}.</span>}
      </details>
    </aside>
  );
}

function CarreraChip({ territory }: { territory: Territory }) {
  const progress = carreraProgress(territory);
  return (
    <span className="carrera-chip" data-testid="carrera-chip">
      {progress.title}{progress.nextTitle ? ` · sigue ${progress.nextTitle}` : ""}
    </span>
  );
}

function CarreraCierre({ territory }: { territory: Territory }) {
  const progress = carreraProgress(territory);
  return (
    <p className="fine" data-testid="carrera-cierre">
      Carrera: {progress.title}. {progress.nextTitle ? `Sigue ${progress.nextTitle}. ${progress.nextHint}` : progress.nextHint}
      {progress.unlocks.length ? ` Desbloqueos: ${progress.unlocks.join("; ")}.` : ""}
    </p>
  );
}

function CashCloseBoard({ game }: { game: GameState }) {
  const close = game.cashClose;
  const kid = game.mode === "explorador";
  if (!close) return <p className="fine">{kid ? "La cuenta del turno aparece después del primer turno." : "El cierre con flujo de caja aparece después del primer trimestre."}</p>;
  return (
    <section className="panel" data-testid="cash-close">
      <header className="panel-head"><div><p className="kicker">{kid ? "Cuenta del turno" : "Cierre trimestral"}</p><h2>{kid ? `Qué entró y qué salió en el turno ${close.quarter}` : `Flujo de caja del trimestre ${close.quarter}`}</h2></div></header>
      <p>{kid ? "Plata al empezar" : "Caja inicial"} {cop(close.opening)}</p>
      <ul className="work-list">
        {close.income.map((line) => <li key={line.label}>Entró {kid ? kidText(line.label) : line.label}: {cop(line.amount)}<details><summary>Fuente</summary>{kid ? kidText(line.source) : line.source}</details></li>)}
        {(close.detail ?? []).map((line) => <li key={line.label}>De ese giro, {kid ? kidText(line.label) : line.label}: {cop(line.amount)}<details><summary>Fuente</summary>{kid ? kidText(line.source) : line.source}</details></li>)}
        {close.expense.map((line) => <li key={line.label}>Salió {kid ? kidText(line.label) : line.label}: {cop(line.amount)}<details><summary>Fuente</summary>{kid ? kidText(line.source) : line.source}</details></li>)}
      </ul>
      <p className={close.reconciled ? "good" : "bad"}>{kid ? "Plata al final" : "Caja final"} {cop(close.closing)}. {close.reconciled ? (kid ? "La cuenta cuadra." : "Saldo conciliado con la caja.") : (kid ? "La cuenta no cuadró." : "El saldo no concilió.")}</p>
    </section>
  );
}

function Reforms({ game, territory, onGame }: { game: GameState; territory: Territory; onGame: (g: GameState) => void }) {
  return (
    <section className="panel">
      <header className="panel-head"><div><p className="kicker">Árbol de reformas</p><h2>Dependencias</h2></div></header>
      <div className="tree">
        {REFORMS.map((r) => {
          const locked = !r.req.every((id) => game.reforms.includes(id));
          const done = game.reforms.includes(r.id);
          return (
            <button key={r.id} disabled={locked || done} onClick={() => onGame(unlockReform(game, territory, r.id))}>
              <strong>{r.name}</strong>
              <span>{done ? "Adoptada" : locked ? `Requiere ${r.req.join(", ")}` : territory.kind === "departamento" ? `${r.text} Pasa por votación de la Asamblea.` : r.text}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

function FactSheet({
  territory,
  game,
  civic,
  learned,
  challenge,
  mode,
  medals,
}: {
  territory: Territory;
  game: GameState;
  civic: { title: string; fact: string; competence: string };
  learned: string[];
  challenge: string;
  mode: PlayMode;
  medals: string[];
}) {
  const f = territory.facts;
  return (
    <section className="panel">
      <ScoreBoard game={game} territory={territory} />
      <header className="panel-head"><div><p className="kicker">Ficha territorial</p><h2>{territory.name}</h2></div></header>
      <div className="budget-grid">
        <Fact label="Población 2026" value={num(f.population.value)} note={f.population.source} status={f.population.status} />
        <article className="fact"><span>{game.mode === "explorador" ? "Calidad del agua" : <Term id="irca" />}</span><strong>{f.irca?.value == null ? "Sin dato" : String(f.irca.value)}</strong><em className={f.irca?.status ?? "faltante"}>{f.irca?.status ?? "faltante"}</em><SourceNote text={f.irca?.source ?? ""} /></article>
        <article className="fact"><span>{game.mode === "explorador" ? "Cómo va el pueblo" : <Term id="mdm" />}</span><strong>{f.mdm?.value == null ? "Sin dato" : String(f.mdm.value)}</strong><em className={f.mdm?.status ?? "faltante"}>{f.mdm?.status ?? "faltante"}</em><SourceNote text={f.mdm?.source ?? ""} /></article>
        {territory.kind === "nacion" ? (
          <article className="fact"><span>{game.mode === "explorador" ? "Presupuesto del país" : <Term id="pgn" />}</span><strong>{cop(f.pgn?.total)}</strong><em className={f.pgn?.status ?? "faltante"}>{f.pgn?.status ?? "faltante"}</em><SourceNote text={f.pgn?.source ?? ""} /></article>
        ) : (
          <article className="fact"><span>{game.mode === "explorador" ? "Categoría del pueblo" : <Term id="ley617" />}</span><strong>{f.ley617?.categoria ?? "Sin dato"}</strong><em className={f.ley617?.status ?? "faltante"}>{f.ley617?.status ?? "faltante"}</em><SourceNote text={`${f.ley617?.source ?? ""} · vigencia ${f.ley617?.year ?? "n.d."}`} /></article>
        )}
        <Fact label={game.mode === "explorador" ? "Sillas para votar" : "Curules"} value={String(territory.seats)} note={territory.kind === "municipio" ? "Ley 136 de 1994, art. 22" : "Rango constitucional"} status="oficial" />
        <article className="fact"><span>{game.mode === "explorador" ? "Pueblo con programa especial" : <Term id="pdet" />}</span><strong>{territory.pdet ? "Sí" : "No"}</strong><em className="oficial">oficial</em><SourceNote text="ART, listado de 170 municipios" /></article>
      </div>
      <div className="factcard">
        <strong>Pasó en Colombia · {game.mode === "explorador" ? kidText(civic.title) : civic.title}</strong>
        <p>{game.mode === "explorador" ? kidText(civic.fact) : civic.fact}</p>
        <p>{game.mode === "explorador" ? kidText(civic.competence) : civic.competence}</p>
      </div>
      <p className="fine">Cápsulas aprendidas: {learned.length ? learned.join(", ") : "ninguna todavía"}.</p>
      {challenge.trim() && <ShareCard code={challenge.trim()} mode={mode} territory={territory.name} />}
      <Passport detailed medals={medals} nation={territory.kind === "nacion"} />
    </section>
  );
}

function waterLead(territory: Territory) {
  if (territory.kind !== "municipio") return "Elige el primer gesto.";
  return waterAtRisk(territory) ? "Agua en riesgo. Elige el primer gesto." : "Elige el primer gesto.";
}

function SourceNote({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  if (!text) return null;
  return (
    <div className={`source-note ${open ? "open" : ""}`}>
      <button type="button" className="source-toggle" aria-expanded={open} aria-label="Ver fuente" title={text} onClick={() => setOpen((value) => !value)}>ⓘ</button>
      {open && <small>{text}</small>}
    </div>
  );
}

function Fact({ label, value, note, status }: { label: string; value: string; note: string; status: string }) {
  return (
    <article className="fact">
      <span>{label}</span>
      <strong>{value}</strong>
      <em className={status}>{status}</em>
      <SourceNote text={note} />
    </article>
  );
}

function obrasTerminadasLabel(count: number) {
  if (count === 1) return "1 obra terminada";
  return `${count} obras terminadas`;
}

function editorialDeck(game: GameState, territory: Territory) {
  if (game.projects.some((project) => project.stage === "elefante")) {
    return `La obra quieta y las cuentas de ${territory.name} llegan a la primera página.`;
  }
  if (game.indicators.aprobacion >= 60 && !fiscalOver(game) && game.treasury >= 0) {
    return "El año cierra con respaldo ciudadano y una caja que todavía respira.";
  }
  if (fiscalOver(game) || game.treasury < 0) {
    return "El respaldo no alcanza si el funcionamiento o la caja se salen de la regla fiscal.";
  }
  return `Un año de cuentas estrechas, obras a medio camino y ${territory.kind === "nacion" ? "un Congreso" : territory.kind === "departamento" ? "una Asamblea" : "un concejo"} que pide resultados.`;
}

function Newspaper({ game, territory, onNext }: { game: GameState; territory: Territory; onNext: () => void }) {
  const paper = game.newspaper!;
  const editionYear = 2026 + paper.year - 1;
  const finished = game.projects.filter((project) => project.stage === "terminada").length;
  const approval = Math.round(game.indicators.aprobacion);
  const fiscalOk = !fiscalOver(game) && game.treasury >= 0;
  const fiscalSeal = game.kind === "nacion"
    ? (fiscalOk ? `Regla fiscal en meta · ${deficitOf(game).toFixed(1)}% PIB` : `Alerta regla fiscal · ${deficitOf(game).toFixed(1)}% PIB`)
    : game.mode === "explorador"
      ? (fiscalOk ? "Cuentas en orden" : "Cuentas en alerta")
      : (fiscalOk ? `Ley 617 en regla · ${fiscalRatio(game).toFixed(1)}%` : `Alerta Ley 617 · ${fiscalRatio(game).toFixed(1)}%`);
  const deck = editorialDeck(game, territory);
  const chronicle = game.log.filter((line, index, all) => all.indexOf(line) === index).slice(0, 4).map((line) => game.mode === "explorador" ? kidText(journalLine(line)) : journalLine(line));
  const masthead = `EL DIARIO DE ${territory.name.toLocaleUpperCase("es-CO")}`;

  function download() {
    const canvas = document.createElement("canvas");
    canvas.width = 900;
    canvas.height = 1200;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#f4efe4";
    ctx.fillRect(0, 0, 900, 1200);
    ctx.fillStyle = "#1a1208";
    ctx.fillRect(48, 48, 804, 4);
    ctx.font = "28px Cinzel, serif";
    ctx.fillText(masthead, 48, 96);
    ctx.font = "16px sans-serif";
    ctx.fillText(`EDICIÓN ANUAL ${editionYear}`, 48, 124);
    ctx.fillRect(48, 140, 804, 2);
    ctx.font = "42px serif";
    wrap(ctx, paper.headline, 48, 200, 800, 50);
    ctx.font = "22px serif";
    wrap(ctx, deck, 48, 340, 800, 30);
    ctx.font = "18px sans-serif";
    ctx.fillText(`Aprobación ${approval}%`, 48, 440);
    ctx.fillText(obrasTerminadasLabel(finished), 48, 472);
    ctx.fillText(`Estado fiscal ${fiscalSeal}`, 48, 504);
    ctx.font = "18px serif";
    let y = 560;
    for (const line of chronicle) {
      wrap(ctx, line, 48, y, 800, 26);
      y += 64;
    }
    const a = document.createElement("a");
    a.href = canvas.toDataURL("image/png");
    a.download = `politika-${territory.id}-ano-${paper.year}.png`;
    a.click();
  }

  return (
    <article className="decision paper paper-front">
      <header className="paper-mast">
        <p className="paper-name">{masthead}</p>
        <p className="paper-edition">EDICIÓN ANUAL {editionYear}</p>
      </header>
      <h2>{paper.headline}</h2>
      <p className="paper-deck">{deck}</p>
      <ul className="paper-seals">
        <li><span>Aprobación</span><strong>{approval}%</strong></li>
        <li><span>Obras</span><strong>{obrasTerminadasLabel(finished)}</strong></li>
        <li><span>{game.mode === "explorador" ? "Cuentas" : game.kind === "nacion" ? "Regla fiscal" : "Estado fiscal Ley 617"}</span><strong>{fiscalSeal}</strong></li>
      </ul>
      <div className="paper-chronicle">
        <p className="kicker">Crónica del año</p>
        {chronicle.length === 0 && <p>El año cerró sin un parte extraordinario en la bitácora del despacho.</p>}
        {chronicle.map((line) => <p key={line}>{line}</p>)}
      </div>
      <p className="fine" data-testid="rank-gap">{rankGapText(mandateScore(game).total)}</p>
      <ScoreBoard game={game} territory={territory} />
      <div className="choice-row">
        <button onClick={download}>Descargar portada</button>
        <button onClick={() => downloadScoreCard(game, territory)}>Descargar tarjeta de puntaje</button>
        <button className="primary" onClick={onNext}>Iniciar Año {paper.year + 1} →</button>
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

function EndExtras({ game, territory }: { game: GameState; territory: Territory }) {
  const friend = friendCode(territory.id, game.seed);
  const aula = classroomCode(territory.id, game.seed);
  const card = territory.kind === "municipio" ? awardAlbum(territory, game) : null;
  return (
    <div className="end-extras">
      {card && (
        <details>
          <summary>Lámina: {card.name}</summary>
          <p>{card.fact} Fuente: {card.source}</p>
        </details>
      )}
      {!card && territory.kind === "municipio" && <p className="fine">Lámina: 500 puntos y cuentas en regla.</p>}
      <p>Reto entre amigos: <strong>{friend}</strong></p>
      <p>Código de aula: <strong>{aula}</strong></p>
      <button className="ghost" onClick={() => downloadClassGuide(aula, territory.name)}>Descargar guía de clase</button>
    </div>
  );
}

function Passport({ detailed, medals, nation = false }: { detailed?: boolean; medals?: string[]; nation?: boolean }) {
  const stamps = readPassport();
  const earned = medals ?? readSave()?.medals ?? [];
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
      {detailed && <SourceNote text="Cada territorio gobernado deja un sello. Las cifras oficiales de la ficha conservan su fuente." />}
      {detailed && <MedalCase medals={earned} nation={nation} />}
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
        <p>Código {code} · Modo {modeLabel(mode)}{territory ? ` · ${territory}` : ""}</p>
        <p className="fine">Comparta el código y el territorio para que otra sala gobierne las mismas crisis.</p>
      </div>
    </article>
  );
}

const GUIDE: { title: string; body: string; action: string; tab: Tab; pane?: PoliticaPane }[] = [
  { title: "Mira tus indicadores", body: "Arriba están Aprobación, Caja, Orden, Capital Político, el tope fiscal del cargo y Riesgos.", action: "Ya vi los indicadores", tab: "despacho" },
  { title: "Atiende la crisis o la audiencia", body: "En Despacho lee lo que pasa y elige una respuesta. Esa decisión gasta Capital Político.", action: "Ir al despacho", tab: "despacho" },
  { title: "Lanza tu primera obra", body: "En Obras y SECOP elige un proyecto. El diorama del Despacho muestra la obra en el territorio.", action: "Ir a obras", tab: "obras" },
  { title: "Cierra el trimestre", body: "Cuando el checklist esté listo, pulsa Cerrar Trimestre y mira el efecto en el territorio y los medios.", action: "Ir a cerrar", tab: "despacho" },
];

function guideStepFor(game: GameState): number {
  if (game.phase === "briefing" || game.phase === "audience") return 2;
  if (game.phase === "obra") return 3;
  return 4;
}

function pendingTabs(game: GameState, over: boolean): Tab[] {
  const tabs: Tab[] = [];
  if (over || game.phase === "cabildo") tabs.push("presupuesto");
  if (game.phase === "obra") tabs.push("obras");
  if (game.phase === "voto" || game.phase === "medios" || game.debate?.active) tabs.push("politica");
  if (game.security?.alert) tabs.push("seguridad");
  if (game.utilities?.protest || (game.utilities?.sspd && game.utilities.sspd !== "estable")) tabs.push("servicios");
  if (game.phase === "briefing" || game.phase === "audience" || game.phase === "cierre" || game.phase === "periodico" || game.debate?.active) tabs.push("despacho");
  return tabs;
}

function pendingTone(game: GameState, tab: Tab) {
  if (game.debate?.active && (tab === "despacho" || tab === "politica")) return "alert";
  if (tab === "seguridad" && game.security?.alert) return "alert";
  if (tab === "servicios" && (game.utilities?.protest || game.utilities?.sspd !== "estable")) return "alert";
  return "";
}

function guideCopy(step: number, phase: GameState["phase"], mode: PlayMode = "mando"): { title: string; body: string; action: string; tab: Tab; pane?: PoliticaPane } {
  if (mode === "explorador") {
    const kid = [
      { title: "Mira cómo está el pueblo", body: "Arriba ves si la gente está contenta, si hay plata y si las cuentas están en orden.", action: "Ya miré", tab: "despacho" as Tab },
      { title: "Escucha a alguien", body: "Lee el problema y elige una respuesta. El cóndor te acompaña.", action: "Ir a escuchar", tab: "despacho" as Tab },
      { title: "Haz la misión", body: "Elige el parque, el agua, la escuela o el camino. Mira cuánto cuesta.", action: "Ir a la obra", tab: "obras" as Tab },
      { title: "Cierra el turno", body: "Cuando termines, cierra el trimestre y mira qué cambió.", action: "Ir a cerrar", tab: "despacho" as Tab },
    ];
    return kid[Math.max(0, step - 1)];
  }
  if (step === 4 && phase === "medios") {
    return {
      title: "Mira la reacción de los medios",
      body: "Responde a los titulares. Después pulsa Cerrar Trimestre para ver el efecto real de tus decisiones.",
      action: "Ir a medios",
      tab: "politica",
      pane: "medios",
    };
  }
  return GUIDE[step - 1];
}

function nextStepFor(game: GameState): { label: string; tab: Tab; pane?: PoliticaPane } {
  if (game.debate?.active) return { label: "Responder el debate de control político", tab: "politica", pane: "votacion" };
  if (game.phase === "briefing" && game.cards?.length && !game.cardPick) return { label: "Elegir una tarjeta de política", tab: "despacho" };
  if (game.phase === "briefing") return { label: "Recibir las audiencias", tab: "despacho" };
  if (game.phase === "audience") return { label: "Responder la audiencia", tab: "despacho" };
  if (game.phase === "obra") return { label: game.mode === "explorador" ? "Elegir la obra" : "Decidir la obra en Obras y SECOP", tab: "obras" };
  if (game.phase === "medios") return { label: "Responder a los medios", tab: "politica", pane: "medios" };
  if (game.phase === "cierre") return { label: "Cerrar el trimestre", tab: "despacho" };
  if (game.phase === "voto") return { label: game.vote?.done ? (game.potReview?.returnPhase || game.reformVote?.returnPhase ? "Volver al territorio" : "Seguir al nuevo trimestre") : "Votar en el hemiciclo", tab: "politica", pane: "votacion" };
  if (game.phase === "cabildo") return { label: "Elegir el presupuesto participativo", tab: "presupuesto" };
  if (game.phase === "periodico") return { label: "Leer la portada del año", tab: "despacho" };
  if (game.phase === "fin") return { label: "Volver a la portada", tab: "despacho" };
  return { label: "Volver a la portada", tab: "despacho" };
}

function closeConfirmText(game: GameState) {
  const missing = quarterChecks(game).filter((item) => !item.done).map((item) => item.label);
  const steps = missing.length ? missing.join(", ") : "Debate";
  return `Faltan estos pasos: ${steps}. Si cierras ahora, el juego decide esos pasos por ti. No se cobra Capital Político otra vez. ¿Cerrar de todas formas?`;
}

function quarterChecks(game: GameState) {
  if (game.phase === "voto") {
    return [
      { label: "Crisis", done: true },
      { label: "Gabinete/Obras", done: true },
      { label: "Votación", done: Boolean(game.vote?.done) },
    ];
  }
  const emergencyDone = Boolean(game.quarterFlags?.emergency);
  const crisisDone = game.phase !== "briefing" || Boolean(game.cardPick) || emergencyDone;
  const worksDone = game.phase === "medios" || game.phase === "cierre" || game.phase === "cabildo" || game.phase === "periodico" || game.phase === "fin" || Boolean(game.quarterFlags?.licensed || game.quarterFlags?.mandated || emergencyDone);
  return [
    { label: game.crisis ? "Crisis" : "Tarjeta", done: crisisDone },
    { label: "Gabinete/Obras", done: worksDone },
    ...(game.emergency?.quarter === game.quarter ? [{ label: "Emergencia", done: emergencyDone }] : []),
    ...(pactPending(game) ? [{ label: "Mejora", done: false }] : []),
    { label: "Debate", done: !game.debate?.active },
    { label: "Votación", done: true },
  ];
}

type ImpactToast = { lead: string; bits: { text: string; tone: "good" | "bad" | "" }[] };

function impactToast(prev: GameState, next: GameState): ImpactToast | null {
  if (prev === next) return null;
  const bits: ImpactToast["bits"] = [];
  const cash = next.treasury - prev.treasury;
  if (Math.abs(cash) >= 1) bits.push({ text: `${cash > 0 ? "+" : "-"}${cop(Math.abs(cash))} Caja`, tone: cash > 0 ? "good" : "bad" });
  const capital = (next.politicalCapital ?? 4) - (prev.politicalCapital ?? 4);
  if (capital) bits.push({ text: `${capital > 0 ? "+" : ""}${capital} Capital`, tone: capital > 0 ? "good" : "bad" });
  const officers = (next.security?.extraOfficers ?? 0) - (prev.security?.extraOfficers ?? 0);
  if (officers) bits.push({ text: `${officers > 0 ? "+" : ""}${officers} Policías`, tone: officers > 0 ? "good" : "bad" });
  const control = Math.round((next.security?.control ?? 0) - (prev.security?.control ?? 0));
  if (control) bits.push({ text: `${control > 0 ? "+" : ""}${control}% Control`, tone: control > 0 ? "good" : "bad" });
  const labels: [keyof GameState["indicators"], string][] = [
    ["vias", "Vías"],
    ["salud", "Salud"],
    ["educacion", "Educación"],
    ["seguridad", "Seguridad"],
    ["agua", "Agua"],
    ["transparencia", "Transparencia"],
    ["aprobacion", "Aprobación"],
    ["confianza", "Confianza"],
    ["empleo", "Empleo"],
    ["equidad", "Equidad"],
    ["finanzas", "Finanzas"],
    ["ambiente", "Ambiente"],
  ];
  for (const [key, label] of labels) {
    const delta = Math.round(next.indicators[key] - prev.indicators[key]);
    if (delta) bits.push({ text: `${delta > 0 ? "+" : ""}${delta}% ${label}`, tone: delta > 0 ? "good" : "bad" });
  }
  if (!bits.length && prev.phase === next.phase && prev.quarter === next.quarter) return null;
  const rawLead = next.cabinet?.note && next.cabinet.note !== prev.cabinet?.note
    ? next.cabinet.note
    : next.security?.note && next.security.note !== prev.security?.note
      ? next.security.note
      : next.utilities?.note && next.utilities.note !== prev.utilities?.note
        ? next.utilities.note
        : next.log[0] !== prev.log[0]
          ? next.log[0]
          : "Decisión registrada";
  const lead = next.mode === "explorador" ? kidText(rawLead) : rawLead;
  const shown = next.mode === "explorador"
    ? bits.map((bit) => ({ ...bit, text: kidText(bit.text).replace("Capital", "decisiones") }))
    : bits;
  return { lead, bits: shown.slice(0, 4) };
}

function NavIcon({ id }: { id: Tab }) {
  const path = id === "despacho" ? "M4 18V8l8-4 8 4v10H4zm4-2h8"
    : id === "gabinete" ? "M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm8 0a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM4 19c0-3 2.5-5 6-5m4 0c3.5 0 6 2 6 5"
    : id === "presupuesto" ? "M4 7h16v10H4zm3 3h4m-4 4h10"
    : id === "obras" ? "M4 18h16M7 18V9l5-4 5 4v9"
    : id === "seguridad" ? "M12 3 5 6v6c0 5 3.5 8 7 9 3.5-1 7-4 7-9V6z"
    : id === "servicios" ? "M12 3c3 4 6 6.5 6 10a6 6 0 1 1-12 0c0-3.5 3-6 6-10z"
    : "M5 19V9l7-5 7 5v10H5zm4-2h6";
  return (
    <svg className="nav-icon" viewBox="0 0 24 24" aria-hidden>
      <path d={path} fill="none" stroke="currentColor" strokeWidth="1.7" />
    </svg>
  );
}

function VecinosCierre({ territory, game, quarter, score, approval, onPlace }: { territory: Territory; game: GameState; quarter?: number; score?: number; approval?: number; onPlace?: (place: number) => void }) {
  const [rows, setRows] = useState<ReturnType<typeof neighborTable>>([]);
  const [previous, setPrevious] = useState<number | null>(null);
  const placeCb = useRef(onPlace);
  placeCb.current = onPlace;
  const seenStamp = useRef("");
  const shownQuarter = quarter ?? game.quarter;
  const shownScore = score ?? game.score;
  const shownApproval = approval ?? game.indicators.aprobacion;
  useEffect(() => {
    let cancel = false;
    loadCatalog().then((catalog) => {
      if (cancel) return;
      const next = neighborTable(territory, catalog.territories, shownScore, shownApproval, shownQuarter);
      const nextPlace = next.findIndex((row) => row.you) + 1;
      const stamp = `${territory.id}:${shownQuarter}:${shownScore}:${shownApproval}`;
      if (seenStamp.current !== stamp) {
        seenStamp.current = stamp;
        setPrevious(readRival(territory.id));
        rememberRival(territory.id, nextPlace);
      }
      setRows(next);
      placeCb.current?.(nextPlace);
    }).catch(() => undefined);
    return () => {
      cancel = true;
    };
  }, [territory, shownScore, shownApproval, shownQuarter]);
  if (!rows.length) return null;
  const place = rows.findIndex((row) => row.you) + 1;
  const above = rows[place - 2];
  const you = rows.find((row) => row.you);
  const passed = previous != null && place < previous;
  return (
    <div data-testid="vecinos-cierre" className={passed ? "rival-flash" : ""}>
      <p className="kicker">Contra los vecinos · puesto {place} de {rows.length}</p>
      {above && you && <p className="fine" data-testid="rival-arriba">El rival de arriba es {above.name}. Te {Math.max(0, above.score - you.score) === 1 ? "falta 1 punto" : `faltan ${Math.max(0, above.score - you.score)} puntos`} de marcador para pasarlo.</p>}
      {!above && <p className="fine" data-testid="rival-arriba">Vas primero entre estos vecinos.</p>}
      {passed && <p className="fine" data-testid="rival-paso">Pasaste al rival de arriba.</p>}
      <table className="vecinos">
        <thead><tr><th>Municipio</th><th>Marcador</th><th>Aprobación</th></tr></thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id} className={row.you ? "you" : ""}>
              <td>{row.name}{row.you ? " · usted" : ""}</td>
              <td>{row.score}</td>
              <td>{Math.round(row.approval)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="fine">El marcador de los vecinos es del juego, para picar la rivalidad. No es un ranking oficial.</p>
    </div>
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
