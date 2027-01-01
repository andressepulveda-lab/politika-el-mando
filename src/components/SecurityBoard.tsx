import { useState } from "react";
import { cop, num } from "../format";
import { decideSecurity } from "../game/engine";
import { fonsetCost, forcePicture, NATIONAL_FORCE, REGIONS } from "../game/security";
import type { GameState, SecurityDoctrine, SecurityPriority, Territory } from "../types";
import { kidText } from "../game/ages";
import { Term } from "./Term";

type Pane = "fuerza" | "fonset" | "consejo";

export function SecurityBoard({
  territory,
  game,
  onGame,
}: {
  territory: Territory;
  game: GameState;
  onGame: (game: GameState) => void;
}) {
  const [pane, setPane] = useState<Pane>("fuerza");
  const security = game.security;
  if (!security) return null;
  const force = forcePicture(territory, security);
  const role = territory.kind === "nacion" ? "Comandante supremo" : territory.kind === "departamento" ? "Agente del Presidente" : "Jefe de policía del municipio";

  return (
    <section className="panel module-board">
      <header className="panel-head">
        <div>
          <p className="kicker">{game.mode === "explorador" ? "Cuidar el pueblo" : "Seguridad y Fuerza"}</p>
          <h2>{game.mode === "explorador" ? territory.name : `${role} · ${territory.name}`}</h2>
        </div>
        {game.mode !== "explorador" && <Term id={territory.kind === "nacion" ? "art189" : territory.kind === "departamento" ? "art303" : "art315"} />}
      </header>
      <p className="fine">
        {game.mode === "explorador"
          ? "Puedes pedir ayuda para cuidar la plaza. Las luces y la prevención ayudan más si se sostienen."
          : <>
        {territory.kind === "municipio" && "Como alcalde usted es la primera autoridad de policía. No nombra a los uniformados, pero sí pide cuadrantes, cuida la convivencia y usa el FONSET."}
        {territory.kind === "departamento" && "Como gobernador usted coordina el orden público del departamento y puede priorizar corredores, subregiones o municipios en alerta."}
        {territory.kind === "nacion" && "Como Presidente usted decide el empleo de la fuerza, el tamaño del pie de fuerza y el balance entre ofensiva, inversión social y derechos humanos."}
          </>}
      </p>
      <div className="chip-row" role="tablist" aria-label="Secciones de seguridad">
        <button className={pane === "fuerza" ? "chip on" : "chip"} onClick={() => setPane("fuerza")}>{game.mode === "explorador" ? "Quién cuida" : "Pie de fuerza"}</button>
        <button className={pane === "fonset" ? "chip on" : "chip"} onClick={() => setPane("fonset")}>{game.mode === "explorador" ? "Plata para cuidar" : "FONSET"}</button>
        <button className={pane === "consejo" ? "chip on" : "chip"} onClick={() => setPane("consejo")}>{game.mode === "explorador" ? "Pedir ayuda" : "Consejo de seguridad"}</button>
      </div>

      {security.alert && <p className="alert-line" role="status">{game.mode === "explorador" ? kidText(security.alert) : security.alert}</p>}
      {security.note && <p className="fine">{game.mode === "explorador" ? kidText(security.note) : security.note}</p>}

      {pane === "fuerza" && (
        <div className="budget-grid">
          {territory.kind === "nacion" ? (
            <>
              <article className="fact"><span>Fuerzas Militares</span><strong>{num(NATIONAL_FORCE.militares + security.recruits)}</strong><small>{NATIONAL_FORCE.note}</small></article>
              <article className="fact"><span>Policía Nacional</span><strong>{num(NATIONAL_FORCE.policia)}</strong><small>Referencia aproximada nacional</small></article>
              <article className="fact"><span>Nuevos uniformados</span><strong>{num(security.recruits)}</strong><small>Incorporados en este mandato</small></article>
              {REGIONS.map((region) => (
                <article className="fact" key={region.id}>
                  <span>{region.name}</span>
                  <strong>{num(Math.round((NATIONAL_FORCE.militares + NATIONAL_FORCE.policia) * region.share))}</strong>
                  <small>Reparto estimado de juego · {Math.round(region.share * 100)}%</small>
                </article>
              ))}
            </>
          ) : (
            <>
              <article className="fact"><span>{force.policeLabel}</span><strong>{num(force.officers)}</strong><small>Uniformados estimados según población, categoría y riesgo</small></article>
              <article className="fact"><span>Cuadrantes activos</span><strong>{num(force.quadrants)}</strong><small>Estimado de juego</small></article>
              <article className="fact"><span>{territory.kind === "departamento" ? "Estaciones" : "Estaciones y CAI"}</span><strong>{num(force.stations)}</strong><small>Estimado de juego</small></article>
              <article className="fact"><span>Ejército Nacional</span><strong>{force.armyLabel}</strong><small>{num(force.platoons)} {territory.kind === "departamento" ? "pelotones de apoyo" : "pelotones en apoyo rural y de vías"}</small></article>
              {force.metro && <article className="fact"><span>Policía Metropolitana</span><strong>{force.metro}</strong><small>Cuando la ciudad capital tiene metropolitana</small></article>}
              <article className="fact"><span>Control territorial</span><strong>{Math.round(security.control)}%</strong><small>Derechos humanos {Math.round(security.humanRights)}%</small></article>
            </>
          )}
        </div>
      )}

      {pane === "fonset" && (
        <div className="stack">
          <div className="budget-grid">
            <article className="fact"><span>{game.mode === "explorador" ? "Plata para cuidar el pueblo" : <Term id="fonset" />}</span><strong>{cop(security.fonset)}</strong><small>Saldo disponible</small></article>
            <article className="fact"><span>Aporte de obras</span><strong>{cop(security.fonsetRaised)}</strong><small>5% de contratos de obra pública en este mandato</small></article>
            <article className="fact"><span>Prevención social</span><strong>{Math.round(security.prevention)}%</strong><small>Iluminación, colegios y casas de justicia</small></article>
          </div>
          {territory.kind !== "nacion" && (
            <div className="choice-row wrap">
              <button onClick={() => onGame(decideSecurity(game, territory, "patrullas"))}>Dotar patrullas y motos · {cop(fonsetCost(territory, "patrullas"))}</button>
              <button onClick={() => onGame(decideSecurity(game, territory, "camaras"))}>Cámaras y drones · {cop(fonsetCost(territory, "camaras"))}</button>
              <button onClick={() => onGame(decideSecurity(game, territory, "prevencion"))}>Prevención y convivencia · {cop(fonsetCost(territory, "prevencion"))}</button>
            </div>
          )}
          {territory.kind === "departamento" && (
            <div className="choice-row wrap">
              {([
                ["corredores", "Priorizar corredores viales"],
                ["subregiones", "Priorizar subregiones críticas"],
                ["alerta", "Priorizar municipios en alerta"],
              ] as [SecurityPriority, string][]).map(([id, label]) => (
                <button key={id} className={security.priority === id ? "chip on" : ""} onClick={() => onGame(decideSecurity(game, territory, "prioridad", id))}>
                  {label} · {cop(fonsetCost(territory, "prioridad"))}
                </button>
              ))}
              <button onClick={() => onGame(decideSecurity(game, territory, "estacion"))}>Cofinanciar estación y tecnología · {cop(fonsetCost(territory, "estacion"))}</button>
            </div>
          )}
          {territory.kind === "nacion" && (
            <p className="fine">En la Nación el FONSET se ve como referencia territorial. Las decisiones de pie de fuerza y presupuesto de Defensa están en Consejo de seguridad.</p>
          )}
          <p className="fine">{game.mode === "explorador" ? "Poner patrullas o cámaras no gasta decisiones. La prevención baja el miedo más despacio y sube la confianza." : "Dotar patrullas o cámaras no gasta Capital Político. La prevención baja la violencia más despacio y sube la confianza."}</p>
        </div>
      )}

      {pane === "consejo" && (
        <div className="stack">
          <p>{game.mode === "explorador" ? `Qué tan bien te escuchan arriba: ${Math.round(game.relations.enlace ?? 50)}. Decisiones: ${game.politicalCapital}.` : <><Term id="consejo" /> Relación con la Nación o la Gobernación: {Math.round(game.relations.enlace ?? 50)}. Capital Político: {game.politicalCapital}.</>}</p>
          {territory.kind === "municipio" && (
            <div className="choice-row wrap">
              <button onClick={() => onGame(decideSecurity(game, territory, "consejo"))}>Pedir refuerzo de cuadrantes</button>
              <button onClick={() => onGame(decideSecurity(game, territory, "ejercito"))}>Pedir patrullaje mixto con el Ejército</button>
            </div>
          )}
          {territory.kind === "departamento" && (
            <div className="choice-row wrap">
              <button onClick={() => onGame(decideSecurity(game, territory, "refuerzo"))}>Pedir refuerzo a MinDefensa</button>
              <button onClick={() => onGame(decideSecurity(game, territory, "ejercito"))}>Pedir patrullaje mixto en el departamento</button>
            </div>
          )}
          {territory.kind === "nacion" && (
            <>
              <div className="choice-row wrap">
                <button onClick={() => onGame(decideSecurity(game, territory, "incorporar"))}>Incorporar 4.000 uniformados · {cop(Math.round(game.annualIncome * 0.003))}</button>
              </div>
              <div className="choice-row wrap">
                {REGIONS.map((region) => (
                  <button key={region.id} className={security.taskForce === region.name ? "chip on" : ""} onClick={() => onGame(decideSecurity(game, territory, "despliegue", region.name))}>
                    Desplegar Fuerza de Tarea · {region.name}
                  </button>
                ))}
              </div>
              <div className="choice-row wrap">
                {([
                  ["ofensiva", "Ofensiva militar y policial"],
                  ["sustitucion", "Sustitución e inversión social"],
                  ["derechos", "Derechos humanos"],
                  ["equilibrio", "Mantener el equilibrio"],
                ] as [SecurityDoctrine, string][]).map(([id, label]) => (
                  <button key={id} className={security.doctrine === id ? "chip on" : ""} onClick={() => onGame(decideSecurity(game, territory, "doctrina", id))}>
                    {label}
                  </button>
                ))}
              </div>
            </>
          )}
          <p className="fine">
            {game.mode === "explorador"
              ? "Pedir ayuda gasta 1 decisión. Si arriba no te escuchan, la ayuda puede no llegar. Usar solo la fuerza, sin cuidar a la gente, deja al pueblo más tenso."
              : <>Pedir fuerza cuesta 1 de Capital Político. Si la relación institucional está baja, el refuerzo puede no llegar.
            Usar la fuerza una y otra vez, sin prevención social, tensiona derechos humanos y legitimidad.</>}
          </p>
          <p className="fine">Consejos extraordinarios en el mandato: {security.councils}. Presión de fuerza: {Math.round(security.forcePressure)}%.</p>
        </div>
      )}
    </section>
  );
}
