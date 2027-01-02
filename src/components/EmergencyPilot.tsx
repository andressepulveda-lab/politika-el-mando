import { useEffect, useMemo, useRef, useState } from "react";
import { cop } from "../format";
import {
  advanceWeek,
  answerPress,
  answerRector,
  applyOrder,
  attachMap,
  availableActions,
  cancelReview,
  chooseOption,
  chooseSituation,
  clockLabel,
  closeEmergency,
  completeRoute,
  confirmPlan,
  markPoi,
  markRouteStep,
  markShelter,
  negotiateVehicles,
  postponePlan,
  repeatAttempt,
  reviewPlan,
  takeAction,
  setPaused,
  setSpeed,
  setStep,
  tickEmergency,
  traceClick,
} from "../game/emergency";
import { fitShelter, loadUrbanMap, type UrbanMap } from "../game/osmUrban";
import { loadMuniMaps } from "../game/territorio";
import { SITUATION_LABEL } from "../game/situations";
import { loadRiskProfile } from "../game/riesgosReales";
import { routeFor, skippedSteps } from "../game/ruta";
import { downloadDecisionReport, printDecisionReport } from "../game/decisionReport";
import type { CrisisKind, GameState, Territory } from "../types";
import { crisisEvidenceLine } from "../game/riesgosReales";
import { CityCanvas, type CityHandle } from "./CityCanvas";

type Tray = "orden" | "gabinete" | "obras" | "prensa" | null;

interface SpeechRec {
  lang: string;
  start: () => void;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
}

export function EmergencyPilot({
  territory,
  game,
  onGame,
}: {
  territory: Territory;
  game: GameState;
  onGame: (game: GameState) => void;
}) {
  const em = game.emergency;
  const [map, setMap] = useState<UrbanMap | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [order, setOrder] = useState("");
  const [tray, setTray] = useState<Tray>("orden");
  const [listening, setListening] = useState(false);
  const [help, setHelp] = useState<string | null>(null);
  const gameRef = useRef(game);
  const mapRef = useRef(map);
  const cityRef = useRef<CityHandle | null>(null);
  gameRef.current = game;
  mapRef.current = map;

  useEffect(() => {
    let cancel = false;
    setMap(null);
    setLoadError(null);
    Promise.all([loadMuniMaps(territory), Promise.resolve(game.emergency?.seed ?? 1), loadRiskProfile(territory)]).then(async ([maps, seed, profile]) => {
      try {
        const urban = await loadUrbanMap(territory, maps[territory.id], seed);
        if (cancel) return;
        setMap(urban);
        if (!gameRef.current.emergency?.crisis || gameRef.current.emergency.mapSource === "cargando" || !gameRef.current.emergency.crisis.fuente) {
          onGame(attachMap(gameRef.current, territory, urban, profile));
        }
      } catch (err) {
        if (!cancel) setLoadError(err instanceof Error ? err.message : "No cargó la cabecera");
      }
    });
    return () => {
      cancel = true;
    };
  }, [territory, game.emergency?.seed, onGame]);

  useEffect(() => {
    const id = window.setInterval(() => {
      const current = gameRef.current;
      if (!current.emergency || current.emergency.paused || !current.emergency.open) return;
      onGame(tickEmergency(current, mapRef.current, 12));
    }, 1000);
    return () => window.clearInterval(id);
  }, [onGame]);

  const night = Boolean(em && (em.minute >= 18 * 60 || em.minute < 6 * 60));
  const rain = Boolean(em?.crisis && (em.crisis.kind === "inundacion" || em.crisis.kind === "deslizamiento" || em.crisis.kind === "vendaval"));
  const schools = useMemo(() => map?.pois.filter((poi) => fitShelter(poi)) ?? [], [map]);
  useEffect(() => {
    if (!map || !em?.crisis) return;
    const timer = window.setTimeout(() => {
      const shot = cityRef.current?.capture();
      if (!shot) return;
      const current = gameRef.current.emergency;
      if (!current) return;
      if (!current.mapBefore) onGame({ ...gameRef.current, emergency: { ...current, mapBefore: shot } });
      else if (current.step === "informe" && !current.mapAfter) onGame({ ...gameRef.current, emergency: { ...current, mapAfter: shot } });
    }, 900);
    return () => window.clearTimeout(timer);
  }, [map, em?.crisis, em?.step, onGame]);
  const nightForce = Boolean(em?.crisis?.kind === "apagon") || night;
  const speechOk = typeof window !== "undefined" && Boolean((window as Window & { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown }).SpeechRecognition || (window as Window & { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition);

  if (!em) return null;

  function commit(next: GameState) {
    onGame(next);
  }

  function sendOrder(text = order) {
    if (!map || !text.trim()) return;
    commit(applyOrder(game, map, text));
    setOrder("");
  }

  function listen() {
    const Ctor = (window as Window & { SpeechRecognition?: new () => SpeechRec; webkitSpeechRecognition?: new () => SpeechRec }).SpeechRecognition
      || (window as Window & { webkitSpeechRecognition?: new () => SpeechRec }).webkitSpeechRecognition;
    if (!Ctor) return;
    const rec = new Ctor();
    rec.lang = "es-CO";
    rec.onresult = (event) => {
      const said = event.results[0]?.[0]?.transcript ?? "";
      setOrder(said);
      setListening(false);
      if (said) sendOrder(said);
    };
    setListening(true);
    rec.start();
  }

  return (
    <div className="emergency-pilot" data-testid="emergency-pilot" role="dialog" aria-label="Emergencia en tu municipio">
      <header className="emergency-top">
        <div>
          <p className="kicker">POLÍTIKA · {territory.name}</p>
          <strong data-testid="emergency-clock">{clockLabel(em)}</strong>
        </div>
        <div className="emergency-controls">
          <button type="button" data-testid="emergency-pause" onClick={() => commit(setPaused(game, !em.paused))}>
            {em.paused ? "Seguir" : "Pausa"}
          </button>
          {([1, 2, 4] as const).map((speed) => (
            <button key={speed} type="button" className={em.speed === speed ? "on" : ""} data-testid={`emergency-speed-${speed}`} onClick={() => commit(setSpeed(game, speed))}>
              x{speed}
            </button>
          ))}
        </div>
        <div className="emergency-meters">
          <span data-testid="emergency-budget">{cop(em.budget)}</span>
          <span data-testid="emergency-approval">{Math.round(em.approval)}%</span>
        </div>
        <button type="button" className="ghost" data-testid="emergency-exit" onClick={() => commit(closeEmergency(game))}>Despacho</button>
      </header>
      <p className="honesty-legend" data-testid="honesty-legend">Simulación educativa con datos reales del territorio y escenarios ficticios; no reemplaza el criterio técnico, la asesoría jurídica ni los planes oficiales del municipio.</p>

      <div className="emergency-stage">
        {!map && <div className="emergency-loading" data-testid="emergency-loading">Cargando cabecera y ficha OSM…</div>}
        {loadError && <div className="emergency-loading">{loadError}</div>}
        {map && em.crisis && (
          <CityCanvas
            ref={cityRef}
            map={map}
            game={game}
            city={game.city}
            crisis={em.crisis}
            plan={em.plan}
            night={nightForce}
            rain={rain}
            paused={em.paused}
            routeCut={em.routeCut}
            focusRisk={em.step === "detectar"}
            onRoad={(point) => {
              if (em.step === "detectar" || em.step === "disenar" || em.step === "revisar") commit(traceClick(game, map, point));
            }}
            onSchool={(school) => {
              if (em.step === "detectar" || em.step === "disenar" || em.step === "revisar") commit(markShelter(game, map, school));
            }}
            onPoi={(poi) => {
              if (em.step === "detectar" || em.step === "disenar" || em.step === "revisar") commit(markPoi(game, map, poi));
            }}
          />
        )}
        <div className="emergency-attrib" data-testid="map-attrib">
          {map?.source === "aproximado" ? <strong data-testid="map-approx">Mapa aproximado</strong> : null}
          <span>{map?.source === "osm" ? "Datos de mapa © OpenStreetMap" : map?.attribution}</span>
          <small>Vías, ríos, puentes y colegios: OSM o DANE. Presupuesto, familias y minutos: escenario ficticio.</small>
        </div>
      </div>

      <aside className={`emergency-tray ${tray ? "open" : ""}`} data-testid="emergency-tray">
        <div className="emergency-tray-head">
          <p className="kicker">Paso {stepIndex(em.step)} · {stepLabel(em.step)}</p>
          <button type="button" className="ghost" data-testid="tray-close" onClick={() => setTray(null)}>Cerrar bandeja</button>
        </div>

        {em.crisis && em.step === "detectar" && (
          <article className="emergency-card" data-testid="step-detectar">
            <label className="situation-select">
              Situación en tu municipio
              <select
                data-testid="situation-select"
                value={em.crisis.kind}
                onChange={(event) => commit(chooseSituation(game, territory, map, event.target.value as CrisisKind))}
              >
                {(em.eligible.length ? em.eligible : [em.crisis.kind]).map((kind) => (
                  <option key={kind} value={kind}>{SITUATION_LABEL[kind]}</option>
                ))}
              </select>
            </label>
            <p className="fine" data-testid="situation-kind">{SITUATION_LABEL[em.crisis.kind]} · {em.situationChoice === "jugador" ? "elegida por usted" : "elegida por la semilla del reto"}</p>
            <p className="fine" data-testid="situation-fuente">
              {crisisEvidenceLine(em.crisis)}
            </p>
            {game.lugar && <p className="fine" data-testid="situation-lugar">Problema ubicado en {game.lugar.kind === "vereda" ? "la vereda " : game.lugar.kind === "comuna" ? (game.lugar.comunaTipo === "localidad" ? "la localidad " : "la comuna ") : game.lugar.precision === "sector_dane" ? "" : "el barrio "}{game.lugar.name}{game.lugar.kind === "barrio" && game.lugar.comuna ? `, ${game.lugar.comuna}` : ""}.</p>}
            <div className="emergency-person">
              <div className="risk-portrait" aria-hidden="true">{em.crisis.characterRole.slice(0, 2).toUpperCase()}</div>
              <div>
                <strong>{em.crisis.character}</strong>
                <p data-testid="situation-question">{em.crisis.coordinatorLine}</p>
              </div>
            </div>
            <p className="fine">{em.crisis.fictionalNote}</p>
            {em.crisis.adaptNote && <p className="fine">{em.crisis.adaptNote}</p>}
            <RouteBox game={game} em={em} help={help} setHelp={setHelp} commit={commit} />
            <div className="choice-row">
              <button type="button" className="primary" data-testid="start-design" onClick={() => commit(setStep(game, "disenar"))}>Diseñar la respuesta</button>
              <button type="button" onClick={() => commit(setPaused(game, true))}>Pausar y examinar el mapa</button>
            </div>
          </article>
        )}

        {map && em.step === "disenar" && em.crisis && (
          <article className="emergency-card" data-testid="step-disenar">
            <p>{em.crisis.designHint}</p>
            <RouteBox game={game} em={em} help={help} setHelp={setHelp} commit={commit} />
            <p data-testid="plan-summary">
              Acciones: {em.plan.actions.join(", ") || "ninguna"} · Marcas: {em.plan.marks.map((item) => item.name).join(", ") || em.plan.shelterName || "sin marcar"} · Ruta: {em.plan.route.length}
            </p>
            <div className="choice-row wrap">
              {em.crisis.actions.map((action) => (
                <button key={action.id} type="button" data-testid={`action-${action.id}`} onClick={() => commit(takeAction(game, map, action.id))}>{action.label}</button>
              ))}
              {schools.slice(0, 3).map((school) => (
                <button key={school.id} type="button" data-testid="pick-school" onClick={() => commit(markShelter(game, map, school))}>{school.name}</button>
              ))}
              <button type="button" data-testid="negotiate-vehicles" onClick={() => commit(negotiateVehicles(game, map))}>Negociar vehículos con la Gobernación</button>
              <button type="button" className="primary" data-testid="review-plan" onClick={() => commit(reviewPlan(game, map, territory))}>Revisar plan</button>
            </div>
          </article>
        )}

        {map && em.step === "revisar" && (
          <article className="emergency-card" data-testid="step-revisar">
            <p>Compare alternativas. Los rangos son ficticios: costo, tiempo, personas, riesgo legal y confianza.</p>
            {skippedSteps(em.crisis?.kind ?? "inundacion", em.routeDone).length > 0 && (
              <p className="fine" data-testid="skipped-steps">Pasos saltados: {skippedSteps(em.crisis?.kind ?? "inundacion", em.routeDone).map((step) => step.label).join(", ")}. Se marcan en Diseñar la respuesta, o con Completar ruta institucional. Saltar un paso tiene consecuencia.</p>
            )}
            <div className="option-list" data-testid="decision-options">
              {em.options.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  className={em.chosenOption === option.id ? "option-card on" : "option-card"}
                  data-testid={`option-${option.id}`}
                  onClick={() => commit(chooseOption(game, option.id))}
                >
                  <strong>{option.title}</strong>
                  <span>Costo {cop(option.costMin)} a {cop(option.costMax)}</span>
                  <span>Tiempo {option.timeMin} a {option.timeMax} · {em.crisis?.timeLabel ?? "minutos"}</span>
                  <span>{em.crisis?.peopleLabel ?? "Personas atendidas"} {option.peopleMin} a {option.peopleMax}</span>
                  <span>Riesgo legal {option.legalRisk}</span>
                  <span>Confianza {option.trustMin} a {option.trustMax}</span>
                  <small>{option.sacrifice}</small>
                </button>
              ))}
            </div>
            <p>Saldo de emergencia {cop(em.budget)}. Caja del mandato {cop(game.treasury)}. Costo estimado del operativo {cop(em.estimate?.cost ?? 0)}. Confirmar descuenta una sola vez de la caja principal. Cancelar conserva el saldo.</p>
            {em.plan.vehiclesNegotiated && <p className="fine" data-testid="vehicles-note">La Gobernación ya prestó dos ambulancias. El costo estimado bajó.</p>}
            <div className="choice-row wrap">
              {skippedSteps(em.crisis?.kind ?? "inundacion", em.routeDone).length > 0 && (
                <button type="button" data-testid="complete-route" onClick={() => commit(reviewPlan(completeRoute(game), map, territory))}>Completar ruta institucional</button>
              )}
              <button type="button" data-testid="negotiate-vehicles" onClick={() => commit(negotiateVehicles(game, map))}>Negociar vehículos con la Gobernación</button>
              <button type="button" className="primary" data-testid="confirm-plan" onClick={() => commit(confirmPlan(game, map))}>Firmar plan</button>
              <button type="button" data-testid="cancel-plan" onClick={() => commit(cancelReview(game))}>Cancelar</button>
              <button type="button" data-testid="postpone-plan" onClick={() => commit(postponePlan(game, map))}>Aplazar el cierre</button>
            </div>
          </article>
        )}

        {em.step === "impacto" && (
          <article className="emergency-card" data-testid="step-impacto">
            <p>{em.routeCut ? em.crisis?.impactDelayed : em.crisis?.impactTimely}</p>
            <p>{em.crisis?.peopleLabel ?? "Personas atendidas"}: {em.familiesArrived}. El mapa muestra lo que cambió.</p>
            {em.pressAsked && (
              <div data-testid="press-question">
                <strong>Prensa local</strong>
                <p>{em.crisis?.pressQuestion}</p>
                <div className="choice-row">
                  <button type="button" onClick={() => commit(answerPress(game, "Daremos un calendario público esta semana."))}>Prometer calendario</button>
                  <button type="button" onClick={() => commit(answerPress(game, "Primero la vida de las familias; las clases esperan."))}>Priorizar albergue</button>
                </div>
              </div>
            )}
            <button type="button" className="primary" data-testid="advance-week" onClick={() => commit(advanceWeek(game))}>Avanzar una semana</button>
          </article>
        )}

        {em.step === "responder" && (
          <article className="emergency-card" data-testid="step-responder">
            <strong>{em.crisis?.promiseAsker ?? "Quien recibió la promesa"}</strong>
            <p>Alcalde, hace una semana quedó una promesa. {em.promise?.text}</p>
            <div className="choice-row">
              <button type="button" data-testid="rector-space" onClick={() => map && commit(answerRector(game, map, "espacio"))}>Buscar otro espacio</button>
              <button type="button" data-testid="rector-explain" onClick={() => map && commit(answerRector(game, map, "explicar"))}>Explicar la demora</button>
            </div>
          </article>
        )}

        {em.step === "informe" && em.report && (
          <article className="emergency-card" data-testid="step-informe">
            <h2>Informe de la emergencia</h2>
            {em.mapBefore && <img alt="Ciudad antes" src={em.mapBefore} data-testid="map-before" style={{ width: "100%", borderRadius: 8 }} />}
            {em.mapAfter && <img alt="Ciudad después" src={em.mapAfter} data-testid="map-after" style={{ width: "100%", borderRadius: 8 }} />}
            {em.attempts.filter((item) => item.kind === em.crisis?.kind).length >= 2 && (
              <div className="attempt-compare" data-testid="attempt-compare">
                <strong>Comparación de ensayos de esta situación</strong>
                <div className="attempt-grid">
                  {em.attempts.filter((item) => item.kind === em.crisis?.kind).slice(-2).map((item) => (
                    <article key={`${item.kind}-${item.attempt}`}>
                      <b>Intento {item.attempt}</b>
                      <span>{item.strategy}</span>
                      <span>Costo {cop(item.cost)}</span>
                      <span>{em.crisis?.peopleLabel ?? "Personas atendidas"}: {item.families}</span>
                      <span>{em.crisis?.timeLabel ?? "Tiempo"}: {item.travelMin}</span>
                      <span>Confianza {item.approval}%</span>
                      <small>{item.legalFinding ?? "Sin hallazgo en este intento."}</small>
                    </article>
                  ))}
                </div>
              </div>
            )}
            <div className="choice-row wrap">
              <button type="button" className="primary" data-testid="download-report" onClick={() => downloadDecisionReport(em, territory)}>Descargar informe</button>
              <button type="button" data-testid="print-report" onClick={() => printDecisionReport(em, territory)}>Imprimir o guardar PDF</button>
              <button type="button" data-testid="repeat-attempt" onClick={() => commit(repeatAttempt(game, territory, map))}>Repetir ensayo</button>
            </div>
            <p>{em.report.summary}</p>
            <ul>
              <li>{em.crisis?.peopleLabel ?? "Personas atendidas"}: {em.report.families}</li>
              <li>{em.crisis?.timeLabel ?? "Tiempo"}: {em.report.travelMin}{em.report.ending === "a_tiempo" ? ", sin demora extra" : `, ${em.report.extraMin} de demora`}</li>
              <li>Costo: {cop(em.report.cost)}</li>
              <li>{em.crisis?.daysLabel ?? "Días de afectación"}: {em.report.classDaysLost}</li>
              <li>Desenlace: {em.report.ending === "a_tiempo" ? "respuesta a tiempo" : "respuesta aplazada"}</li>
              <li data-testid="legal-finding">{em.legalFinding ?? "Sin hallazgo en este intento."}</li>
            </ul>
            <p className="fine">Escenario ficticio. El código {em.challengeCode}, la versión {em.rulesVersion} y las mismas órdenes deben repetir este resultado.</p>
            <button type="button" onClick={() => commit(closeEmergency(game))}>Volver al despacho</button>
          </article>
        )}

        {tray === "gabinete" && (
          <article className="emergency-card">
            <strong>Gabinete de emergencia</strong>
            <p>{em.crisis?.character} pide decidir sobre {em.crisis?.riskName}. Hacienda vigila el fondo de {cop(em.budgetStart)}. La Gobernación puede prestar apoyo.</p>
          </article>
        )}
        {tray === "obras" && (
          <article className="emergency-card">
            <strong>Obras y barreras</strong>
            <p>{em.charged ? "Las barreras ya están en el punto cerrado y el desvío quedó señalizado." : "Aún no hay barreras. El plan se firma en la revisión."}</p>
          </article>
        )}
        {tray === "prensa" && (
          <article className="emergency-card">
            <strong>Prensa</strong>
            <p>{em.pressAnswer ?? "La sala de prensa espera su versión sobre las clases y el puente."}</p>
          </article>
        )}

        {em.lastOrderHint && em.step !== "informe" && em.step !== "impacto" && em.step !== "responder" && <p className="fine" data-testid="order-hint">{em.lastOrderHint}</p>}
        {em.lastOrderHint?.includes("No entendí") && (
          <div className="choice-row wrap" data-testid="order-fallback">
            {availableActions(em).map((action) => (
              <button key={action.id} type="button" onClick={() => sendOrder(action.label)}>{action.label}</button>
            ))}
          </div>
        )}
      </aside>

      <footer className="emergency-bottom">
        <form
          className="order-box"
          onSubmit={(event) => {
            event.preventDefault();
            sendOrder();
          }}
        >
          <input
            data-testid="emergency-order"
            value={order}
            onChange={(event) => setOrder(event.target.value)}
            placeholder="Escribe tu orden…"
            aria-label="Orden escrita"
          />
          {speechOk && (
            <button type="button" data-testid="emergency-mic" aria-label="Dictar orden" onClick={listen}>{listening ? "…" : "Mic"}</button>
          )}
          <button type="submit" className="primary">Enviar</button>
        </form>
        <div className="emergency-shortcuts">
          <button type="button" data-testid="open-tray" onClick={() => setTray("orden")}>Órdenes</button>
          <button type="button" onClick={() => setTray("gabinete")}>Gabinete</button>
          <button type="button" onClick={() => setTray("obras")}>Obras</button>
          <button type="button" onClick={() => setTray("prensa")}>Prensa</button>
        </div>
      </footer>
    </div>
  );
}

function RouteBox({
  game,
  em,
  help,
  setHelp,
  commit,
}: {
  game: GameState;
  em: NonNullable<GameState["emergency"]>;
  help: string | null;
  setHelp: (value: string | null) => void;
  commit: (game: GameState) => void;
}) {
  const steps = routeFor(em.crisis?.kind ?? "inundacion");
  const open = steps.find((step) => step.id === help) ?? null;
  return (
    <div className="route-box" data-testid="ruta-institucional">
      <div className="route-head">
        <strong>Ruta institucional</strong>
        <button type="button" data-testid="ruta-help" onClick={() => setHelp(help ? null : steps[0]?.id ?? null)}>Ayuda</button>
      </div>
      <div className="choice-row wrap">
        {steps.map((step) => (
          <button
            key={step.id}
            type="button"
            className={em.routeDone.includes(step.id) ? "on" : ""}
            data-testid={`ruta-${step.id}`}
            onClick={() => {
              commit(markRouteStep(game, step.id));
              setHelp(step.id);
            }}
          >
            {em.routeDone.includes(step.id) ? "Listo · " : ""}{step.label}
          </button>
        ))}
      </div>
      {open && <p className="fine" data-testid="ruta-help-text">{open.norm}. {open.help}</p>}
    </div>
  );
}

function stepIndex(step: string) {
  return { detectar: 1, disenar: 2, revisar: 3, impacto: 4, responder: 5, informe: 5 }[step] ?? 1;
}

function stepLabel(step: string) {
  return {
    detectar: "Detectar",
    disenar: "Diseñar",
    revisar: "Revisar",
    impacto: "Ver qué cambia",
    responder: "Responder",
    informe: "Informe",
  }[step] ?? step;
}
