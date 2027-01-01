import { useEffect, useMemo, useState } from "react";
import { cop } from "../format";
import { AREA_IMPACT, cabinetCost } from "../game/cabinet";
import { decideEntidad, decideMandato } from "../game/engine";
import { AREA_LABEL, NATIONAL_MINISTRIES, TIPO_LABEL, estructuraFor, loadSecretarias, type SecretariasCatalog } from "../game/secretarias";
import type { GameState, Territory } from "../types";
import { Term } from "./Term";

type Pane = "secretarias" | "entidades";

const ENTITY_IMPACT: Record<string, string> = {
  capital: "moderniza y cuida la caja de la entidad",
  auditoria: "+4% Transparencia",
  cobertura: "sube cobertura del servicio",
};

export function CabinetBoard({
  territory,
  game,
  onGame,
}: {
  territory: Territory;
  game: GameState;
  onGame: (game: GameState) => void;
}) {
  const [pane, setPane] = useState<Pane>("secretarias");
  const [catalog, setCatalog] = useState<SecretariasCatalog | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [area, setArea] = useState("todas");
  const [query, setQuery] = useState("");

  useEffect(() => {
    let cancel = false;
    loadSecretarias(territory).then((data) => {
      if (!cancel) setCatalog(data);
    }).catch((err: Error) => {
      if (!cancel) setError(err.message);
    });
    return () => {
      cancel = true;
    };
  }, [territory]);

  const estructura = useMemo(() => estructuraFor(territory, catalog), [territory, catalog]);
  const areas = useMemo(() => [...new Set((territory.kind === "nacion" ? NATIONAL_MINISTRIES : estructura.secretarias).map((item) => item.area))], [estructura, territory.kind]);
  const secretariasAll = territory.kind === "nacion" ? NATIONAL_MINISTRIES : estructura.secretarias;
  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return secretariasAll.filter((item) => {
      if (area !== "todas" && item.area !== area) return false;
      if (!needle) return true;
      return item.nombre.toLowerCase().includes(needle) || (AREA_LABEL[item.area] ?? item.area).toLowerCase().includes(needle);
    });
  }, [secretariasAll, area, query]);

  if (error && territory.kind !== "nacion") return <section className="panel"><p>No cargó el catálogo de secretarías: {error}</p></section>;
  if (!catalog && territory.kind !== "nacion") return <section className="panel"><p>Cargando secretarías y entidades del territorio…</p></section>;

  const cabinet = game.cabinet;
  const category = territory.facts.ley617?.categoria ?? "sin categoría";
  const mandateCost = cop(cabinetCost(territory, "mandato"));
  const secretarias = territory.kind === "nacion" ? NATIONAL_MINISTRIES : estructura.secretarias;
  const entidades = territory.kind === "nacion" ? [] : estructura.entidades;

  return (
    <section className="panel module-board">
      <header className="panel-head">
        <div>
          <p className="kicker">Gabinete</p>
          <h2>{territory.kind === "nacion" ? "Consejo de Ministros" : territory.kind === "departamento" ? "Gobernación" : "Alcaldía"} · {territory.name}</h2>
        </div>
        <Term id={territory.kind === "nacion" ? "pgn" : "ley617"} />
      </header>
      {territory.kind === "nacion" ? (
        <p className="verify-badge">18 ministerios · orden de precedencia de la Ley 2281 de 2023</p>
      ) : (
        <p className={estructura.verified ? "verify-badge" : "estimate-badge"}>
          {estructura.badge}
          {estructura.url && (
            <>
              {" · "}
              <a href={estructura.url} target="_blank" rel="noreferrer">Ver portal verificado</a>
            </>
          )}
        </p>
      )}
      <p className="fine">
        {territory.kind === "nacion"
          ? "El Presidente nombra a los ministros. Reforzar una cartera baja caja del PGN y mueve el indicador de esa área."
          : estructura.verified
            ? "Estas secretarías y entidades salen del portal oficial. Reforzar un área baja la caja y mueve el indicador de esa área."
            : `Este territorio no tiene respuesta verificada en un portal .gov.co. La lista es una estructura base estimada para categoría ${category} de la Ley 617. No es un organigrama oficial.`}
      </p>
      <div className="chip-row" role="tablist" aria-label="Secciones de gabinete">
        <button className={pane === "secretarias" ? "chip on" : "chip"} onClick={() => setPane("secretarias")}>{territory.kind === "nacion" ? "Ministerios" : "Secretarías"}</button>
        <button className={pane === "entidades" ? "chip on" : "chip"} onClick={() => setPane("entidades")}>Entidades descentralizadas</button>
      </div>
      {cabinet?.note && <p className="fine">{cabinet.note}</p>}
      {pane === "secretarias" && secretarias.length > 8 && (
        <div className="cabinet-tools">
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={territory.kind === "nacion" ? "Buscar ministerio" : "Buscar secretaría"} aria-label={territory.kind === "nacion" ? "Buscar ministerio" : "Buscar secretaría"} />
          <div className="chip-row">
            <button className={area === "todas" ? "chip on" : "chip"} onClick={() => setArea("todas")}>Todas</button>
            {areas.map((id) => (
              <button key={id} className={area === id ? "chip on" : "chip"} onClick={() => setArea(id)}>{AREA_LABEL[id] ?? id}</button>
            ))}
          </div>
        </div>
      )}
      {pane === "secretarias" && (
        <div className="cabinet-list">
          {visible.map((item) => {
            const done = cabinet?.mandates.some((mandate) => mandate.name === item.nombre && mandate.quarter === game.quarter);
            return (
              <article key={item.nombre} className={`fact cabinet-card ${done ? "prioritized" : ""}`}>
                <span className={`area-tag area-${item.area}`}>{AREA_LABEL[item.area] ?? item.area}</span>
                <strong>{item.nombre}</strong>
                <button disabled={done} onClick={() => onGame(decideMandato(game, territory, item))}>
                  {done ? `✓ Priorizada en T${game.quarter}` : `Reforzar · -${mandateCost} → ${AREA_IMPACT[item.area] ?? "+2% Confianza"}`}
                </button>
              </article>
            );
          })}
        </div>
      )}
      {pane === "entidades" && (
        <div className="cabinet-list">
          {entidades.length === 0 && <p>{territory.kind === "nacion" ? "El gabinete nacional se gestiona por ministerios. Las entidades adscritas se ven en Servicios y Seguridad." : "Este portal no publicó entidades descentralizadas. No se inventa una lista oficial."}</p>}
          {entidades.map((item) => {
            const done = cabinet?.actions.some((action) => action.entity === item.nombre && action.quarter === game.quarter);
            return (
              <article key={item.nombre} className={`fact cabinet-card ${done ? "prioritized" : ""}`}>
                <span className={`area-tag tipo-${item.tipo}`}>{TIPO_LABEL[item.tipo] ?? item.tipo}</span>
                <strong>{item.nombre}</strong>
                {done ? (
                  <button disabled>✓ Priorizada en T{game.quarter}</button>
                ) : (
                  <div className="choice-row wrap">
                    <button onClick={() => onGame(decideEntidad(game, territory, item, "capital"))}>Capital · -{cop(cabinetCost(territory, "capital"))}</button>
                    <button onClick={() => onGame(decideEntidad(game, territory, item, "auditoria"))}>Auditar · {ENTITY_IMPACT.auditoria}</button>
                    <button onClick={() => onGame(decideEntidad(game, territory, item, "cobertura"))}>Cobertura · -{cop(cabinetCost(territory, "cobertura"))}</button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
      {cabinet && cabinet.report.length > 0 && (
        <div>
          <p className="kicker">Reporte del gabinete</p>
          <ul className="work-list">
            {cabinet.report.slice(0, 4).map((line) => <li key={line}>{line}</li>)}
          </ul>
        </div>
      )}
    </section>
  );
}
