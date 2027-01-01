import { useEffect, useState } from "react";
import { cop } from "../format";
import { decideSocial, decideUtilityPolicy, decideUtilities } from "../game/engine";
import { loadSecretarias, type SecretariasCatalog } from "../game/secretarias";
import { providersFor, regulationLabel } from "../game/utilities";
import type { GameState, Territory, UtilityRegulation } from "../types";
import { kidText } from "../game/ages";
import { Term } from "./Term";

type Pane = "prestadores" | "tarifas" | "calidad";

export function UtilitiesBoard({
  territory,
  game,
  onGame,
}: {
  territory: Territory;
  game: GameState;
  onGame: (game: GameState) => void;
}) {
  const [pane, setPane] = useState<Pane>(territory.kind === "municipio" ? "tarifas" : "prestadores");
  const [catalog, setCatalog] = useState<SecretariasCatalog | null>(null);
  const utilities = game.utilities;
  useEffect(() => {
    let cancel = false;
    loadSecretarias(territory).then((data) => {
      if (!cancel) setCatalog(data);
    }).catch(() => {
      if (!cancel) setCatalog(null);
    });
    return () => {
      cancel = true;
    };
  }, [territory]);
  if (!utilities) return null;
  const providers = providersFor(territory, catalog);
  const deficit = utilities.fsriBalance < 0;

  return (
    <section className="panel module-board">
      <header className="panel-head">
        <div>
          <p className="kicker">{game.mode === "explorador" ? "Agua, luz y aseo" : "Servicios y Tarifas"}</p>
          <h2>{game.mode === "explorador" ? "Lo que llega a las casas" : territory.kind === "nacion" ? "Servicios públicos de la Nación" : territory.kind === "departamento" ? "Agua y apoyo tarifario" : "E.S.P. y tarifas locales"}</h2>
        </div>
        {game.mode !== "explorador" && <Term id="ley142" />}
      </header>
      <p className="fine">
        {game.mode === "explorador"
          ? "El pueblo tiene que cuidar el agua, el alcantarillado y la basura. Si subes el recibo, la empresa respira y la familia paga más. Si ayudas sin tener la plata, queda un hueco."
          : <>
        {territory.kind === "municipio" && "La Ley 142 deja al municipio asegurar acueducto, alcantarillado y aseo. Subir la tarifa cuida la empresa y golpea el bolsillo. Subsidiar sin fondo deja un hueco que paga el presupuesto."}
        {territory.kind === "departamento" && "La gobernación no fija la tarifa de cada municipio. Sí puede mover el Plan Departamental de Aguas y apoyar a los municipios más pequeños."}
        {territory.kind === "nacion" && "La Nación regula con la CREG y la CRA, gira el SGP de agua, subsidia energía y gas, y puede pedirle a la Superservicios que intervenga una empresa en crisis."}
          </>}
      </p>
      <div className="chip-row" role="tablist" aria-label="Secciones de servicios">
        <button className={pane === "prestadores" ? "chip on" : "chip"} onClick={() => setPane("prestadores")}>Prestadores</button>
        <button className={pane === "tarifas" ? "chip on" : "chip"} onClick={() => setPane("tarifas")}>Tarifas y subsidios</button>
        <button className={pane === "calidad" ? "chip on" : "chip"} onClick={() => setPane("calidad")}>Calidad y control</button>
      </div>

      {utilities.protest && <p className="alert-line" role="status">Alerta: hay malestar y riesgo de cacerolazo por la tarifa.</p>}
      {utilities.sspd !== "estable" && <p className="alert-line" role="status">{game.mode === "explorador" ? (utilities.sspd === "intervencion" ? "Alguien de afuera está revisando la empresa del agua." : "Están vigilando la empresa porque el agua o las cuentas van mal.") : `Alerta SSPD: ${utilities.sspd === "intervencion" ? "intervención en curso" : "vigilancia por déficit o mala calidad del agua"}.`}</p>}
      {utilities.note && <p className="fine">{game.mode === "explorador" ? kidText(utilities.note) : utilities.note}</p>}

      {pane === "prestadores" && (
        <div className="stack">
          <div className="budget-grid">
            {providers.map((provider) => (
              <article className="fact" key={provider.name}>
                <span>{provider.service}</span>
                <strong>{provider.name}</strong>
                <small>{provider.known ? "Prestador verificado" : "Denominación de trabajo: este territorio no tiene E.S.P. verificada en el catálogo"}</small>
              </article>
            ))}
          </div>
          <p className="fine">{catalog ? "Si el portal publicó una E.S.P., aquí aparece con su nombre verificado." : "Cargando prestadores del territorio…"}</p>
        </div>
      )}

      {pane === "tarifas" && territory.kind === "municipio" && (
        <div className="stack">
          <label className="slider">
            Ajuste de tarifa de servicios públicos
            <input
              type="range"
              min={-10}
              max={25}
              value={utilities.tariffPct}
              onChange={(event) => onGame(decideUtilityPolicy(game, territory, { tariffPct: Number(event.target.value) }))}
            />
            <span>{utilities.tariffPct > 0 ? "+" : ""}{utilities.tariffPct}% · de −10% a +25%</span>
          </label>
          <p className="fine">{game.mode === "explorador" ? "Subir el recibo ayuda a la empresa del agua y permite arreglar tubos. Bajarlo sin tener la plata abre un hueco." : "Subir la tarifa mejora la caja de la E.S.P. y permite renovar redes. Bajarla o congelarla sin fondear subsidios abre un déficit."}</p>
          <label className="slider">
            Subsidio estrato 1 · tope 70%
            <input type="range" min={0} max={70} value={utilities.subsidy1} onChange={(event) => onGame(decideUtilityPolicy(game, territory, { subsidy1: Number(event.target.value) }))} />
            <span>{utilities.subsidy1}%</span>
          </label>
          <label className="slider">
            Subsidio estrato 2 · tope 40%
            <input type="range" min={0} max={40} value={utilities.subsidy2} onChange={(event) => onGame(decideUtilityPolicy(game, territory, { subsidy2: Number(event.target.value) }))} />
            <span>{utilities.subsidy2}%</span>
          </label>
          <label className="slider">
            Subsidio estrato 3 · tope 15%
            <input type="range" min={0} max={15} value={utilities.subsidy3} onChange={(event) => onGame(decideUtilityPolicy(game, territory, { subsidy3: Number(event.target.value) }))} />
            <span>{utilities.subsidy3}%</span>
          </label>
          {(territory.facts.population.value ?? 0) >= 20000 && (territory.ruralShare ?? 0) < 0.6 ? (
            <label className="slider">
              Contribución solidaria, estratos 5 y 6, comercio e industria · tope 20%
              <input type="range" min={0} max={20} value={utilities.contribution} onChange={(event) => onGame(decideUtilityPolicy(game, territory, { contribution: Number(event.target.value) }))} />
              <span>{utilities.contribution}%</span>
            </label>
          ) : (
            <label className="slider">
              Contribución del comercio local · tope 20%. En este municipio no hay base de estratos 5 y 6.
              <input type="range" min={0} max={20} value={utilities.contribution} onChange={(event) => onGame(decideUtilityPolicy(game, territory, { contribution: Number(event.target.value) }))} />
              <span>{utilities.contribution}%</span>
            </label>
          )}
          <p className="fine">{game.mode === "explorador" ? "El fondo del agua se mira una vez al año. Si queda en rojo, el hueco se paga al cerrar el turno." : <><Term id="fsri" /> El saldo del FSRI es anual frente a la política legal de partida. Si queda negativo, el hueco se cobra una sola vez al cerrar el trimestre.</>}</p>
          {(territory.facts.population.value ?? 0) < 20000 || (territory.ruralShare ?? 0) > 0.6 ? (
            <div className="choice-row wrap" data-testid="social-services">
              <button type="button" disabled={game.social?.pae} onClick={() => onGame(decideSocial(game, territory, "pae"))}>{game.mode === "explorador" ? "Cuidar el almuerzo escolar · estimado" : "Sostener el PAE · estimado"}</button>
              <button type="button" disabled={game.social?.transporte} onClick={() => onGame(decideSocial(game, territory, "transporte"))}>{game.mode === "explorador" ? "Bus escolar · estimado" : "Transporte escolar · estimado"}</button>
              <button type="button" disabled={game.social?.subsidiado} onClick={() => onGame(decideSocial(game, territory, "subsidiado"))}>{game.mode === "explorador" ? "Salud para quien no puede pagar · estimado" : "Régimen subsidiado · estimado"}</button>
              <button type="button" disabled={game.social?.acueductoVeredal} onClick={() => onGame(decideSocial(game, territory, "acueductoVeredal"))}>{game.mode === "explorador" ? "Agua para la vereda · estimado" : "Acueducto veredal · estimado"}</button>
            </div>
          ) : null}
        </div>
      )}

      {pane === "tarifas" && territory.kind === "departamento" && (
        <div className="stack">
          <p><Term id="pda" /> Estas decisiones usan caja de la gobernación y mejoran agua rural, tratamiento o el recibo de municipios categoría 5 y 6.</p>
          <div className="choice-row wrap">
            <button onClick={() => onGame(decideUtilities(game, territory, "pda"))}>Cofinanciar acueductos rurales · {cop(Math.round(game.annualIncome * 0.012))}</button>
            <button onClick={() => onGame(decideUtilities(game, territory, "plantas"))}>Cofinanciar plantas de tratamiento · {cop(Math.round(game.annualIncome * 0.012))}</button>
            <button onClick={() => onGame(decideUtilities(game, territory, "apoyo"))}>Apoyo tarifario a categorías 5 y 6 · {cop(Math.round(game.annualIncome * 0.008))}</button>
          </div>
        </div>
      )}

      {pane === "tarifas" && territory.kind === "nacion" && (
        <div className="stack">
          <label className="slider">
            <Term id="foes" /> Subsidio nacional de energía y gas
            <input type="range" min={0} max={40} value={utilities.foes} onChange={(event) => onGame(decideUtilityPolicy(game, territory, { foes: Number(event.target.value) }))} />
            <span>Esfuerzo {utilities.foes} de 40 · por encima de 12 usa caja del PGN al cerrar el trimestre</span>
          </label>
          <div className="choice-row wrap">
            {(["alivio", "estable", "ajuste"] as UtilityRegulation[]).map((id) => (
              <button key={id} className={utilities.regulation === id ? "chip on" : ""} onClick={() => onGame(decideUtilityPolicy(game, territory, { regulation: id }))}>
                {regulationLabel(id)}
              </button>
            ))}
          </div>
          <p className="fine">CREG regula energía y gas. CRA regula acueducto, alcantarillado y aseo. Un alivio ayuda al usuario y aprieta la caja de la empresa; un ajuste hace lo contrario.</p>
          <div className="choice-row wrap">
            <button onClick={() => onGame(decideUtilities(game, territory, "sgp"))}>Priorizar SGP de agua potable</button>
            <button onClick={() => onGame(decideUtilities(game, territory, "intervenir", "Air-e"))}>Pedir intervención de Air-e</button>
            <button onClick={() => onGame(decideUtilities(game, territory, "intervenir", "Afinia"))}>Pedir intervención de Afinia</button>
            <button onClick={() => onGame(decideUtilities(game, territory, "intervenir", "prestador crítico"))}>Intervenir un prestador crítico</button>
          </div>
        </div>
      )}

      {pane === "calidad" && (
        <div className="budget-grid">
          <article className="fact"><span>{game.mode === "explorador" ? "Cómo está la empresa del agua" : "Salud de la E.S.P."}</span><strong className={utilities.espHealth < 40 ? "bad" : "good"}>{Math.round(utilities.espHealth)}%</strong><small>{game.mode === "explorador" ? "Si tiene plata para seguir trabajando" : "Caja y capacidad de operar"}</small></article>
          <article className="fact"><span>{game.mode === "explorador" ? "Fondo del agua" : <Term id="fsri" />}</span><strong className={deficit ? "bad" : "good"}>{cop(utilities.fsriBalance)}</strong><small>{game.mode === "explorador" ? (deficit ? "El fondo quedó en rojo. El hueco se paga al cerrar." : "El fondo alcanza para la ayuda de partida.") : deficit ? "Hueco frente a la política legal de partida. El déficit se cobra al cierre." : "La transferencia cubre el subsidio legal de partida. El saldo se mueve si cambias subsidio o contribución."}</small></article>
          <article className="fact"><span>{game.mode === "explorador" ? "Calidad del agua" : <Term id="irca" />}</span><strong>{utilities.irca.toFixed(1)}</strong><small>{game.mode === "explorador" ? "Qué tan segura está el agua en el juego, con la ficha oficial" : "Riesgo de calidad del agua en el juego, anclado a la ficha oficial"}</small></article>
          <article className="fact"><span>Continuidad del servicio</span><strong>{utilities.continuity.toFixed(0)}%</strong><small>Horas y sectores con servicio</small></article>
          <article className="fact"><span>{game.mode === "explorador" ? "Vigilancia" : <Term id="sspd" />}</span><strong>{utilities.sspd === "estable" ? "Sin alerta" : utilities.sspd === "alerta" ? "En vigilancia" : "Intervenida"}</strong><small>{utilities.intervened ? `Medida sobre ${utilities.intervened}` : game.mode === "explorador" ? "Si intervienen, otro maneja la empresa un tiempo" : "La intervención quita el control gerencial temporal"}</small></article>
          <article className="fact"><span>{game.mode === "explorador" ? "Gente contenta" : "Aprobación ciudadana"}</span><strong>{Math.round(game.indicators.aprobacion)}%</strong><small>{game.mode === "explorador" ? "Cambia con el recibo, la ayuda y la protesta" : "Se mueve con la tarifa, los subsidios y la protesta"}</small></article>
        </div>
      )}
    </section>
  );
}
