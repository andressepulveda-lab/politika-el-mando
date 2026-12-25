import { useEffect, useMemo, useState } from "react";
import { cop } from "../format";
import { decideEntidad, decideMandato } from "../game/engine";
import { cabinetCost } from "../game/cabinet";
import { AREA_LABEL, TIPO_LABEL, estructuraFor, loadSecretarias, type SecretariasCatalog } from "../game/secretarias";
import type { GameState, Territory } from "../types";
import { Term } from "./Term";

type Pane = "secretarias" | "entidades";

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

  useEffect(() => {
    let cancel = false;
    loadSecretarias().then((data) => {
      if (!cancel) setCatalog(data);
    }).catch((err: Error) => {
      if (!cancel) setError(err.message);
    });
    return () => {
      cancel = true;
    };
  }, []);

  const estructura = useMemo(() => estructuraFor(territory, catalog), [territory, catalog]);
  const groups = useMemo(() => {
    const map = new Map<string, typeof estructura.secretarias>();
    for (const item of estructura.secretarias) {
      const key = item.area || "juridica_general";
      map.set(key, [...(map.get(key) ?? []), item]);
    }
    return [...map.entries()];
  }, [estructura]);

  if (territory.kind === "nacion") return null;
  if (error) return <section className="panel"><p>No cargó el catálogo de secretarías: {error}</p></section>;
  if (!catalog) return <section className="panel"><p>Cargando secretarías y entidades del territorio…</p></section>;

  const cabinet = game.cabinet;
  const category = territory.facts.ley617?.categoria ?? "sin categoría";

  return (
    <section className="panel module-board">
      <header className="panel-head">
        <div>
          <p className="kicker">Gabinete y Entidades</p>
          <h2>{territory.kind === "departamento" ? "Gobernación" : "Alcaldía"} · {territory.name}</h2>
        </div>
        <Term id="ley617" />
      </header>
      <p className={estructura.verified ? "verify-badge" : "estimate-badge"}>
        {estructura.badge}
        {estructura.url && (
          <>
            {" · "}
            <a href={estructura.url} target="_blank" rel="noreferrer">Ver portal verificado</a>
          </>
        )}
      </p>
      <p className="fine">
        {estructura.verified
          ? "Estas secretarías y entidades salen del portal oficial del territorio. Puede reforzar un área o gestionar una entidad; la caja baja y el indicador de esa área se mueve."
          : `Este territorio no tiene respuesta verificada en un portal .gov.co. La lista es una estructura base estimada para categoría ${category} de la Ley 617. No es un organigrama oficial.`}
      </p>
      <div className="chip-row" role="tablist" aria-label="Secciones de gabinete">
        <button className={pane === "secretarias" ? "chip on" : "chip"} onClick={() => setPane("secretarias")}>Secretarías</button>
        <button className={pane === "entidades" ? "chip on" : "chip"} onClick={() => setPane("entidades")}>Entidades descentralizadas</button>
      </div>
      {cabinet?.note && <p className="fine">{cabinet.note}</p>}
      {pane === "secretarias" && groups.map(([area, items]) => (
        <div key={area} className="cabinet-group">
          <p className="kicker">{AREA_LABEL[area] ?? area}</p>
          <div className="cabinet-list">
            {items.map((item) => {
              const done = cabinet?.mandates.some((mandate) => mandate.name === item.nombre && mandate.quarter === game.quarter);
              return (
                <article key={item.nombre} className="fact">
                  <span>{AREA_LABEL[item.area] ?? item.area}</span>
                  <strong>{item.nombre}</strong>
                  <button disabled={done} onClick={() => onGame(decideMandato(game, territory, item))}>
                    {done ? "Mandato dado este trimestre" : `Dar mandato prioritario · ${cop(cabinetCost(territory, "mandato"))}`}
                  </button>
                </article>
              );
            })}
          </div>
        </div>
      ))}
      {pane === "entidades" && (
        <div className="cabinet-list">
          {estructura.entidades.length === 0 && <p>Este portal no publicó entidades descentralizadas. No se inventa una lista oficial.</p>}
          {estructura.entidades.map((item) => {
            const done = cabinet?.actions.some((action) => action.entity === item.nombre && action.quarter === game.quarter);
            return (
              <article key={item.nombre} className="fact">
                <span>{TIPO_LABEL[item.tipo] ?? item.tipo}</span>
                <strong>{item.nombre}</strong>
                <div className="choice-row wrap">
                  <button disabled={done} onClick={() => onGame(decideEntidad(game, territory, item, "capital"))}>Inyectar capital / modernizar · {cop(cabinetCost(territory, "capital"))}</button>
                  <button disabled={done} onClick={() => onGame(decideEntidad(game, territory, item, "auditoria"))}>Auditar gestión / transparencia · {cop(cabinetCost(territory, "auditoria"))}</button>
                  <button disabled={done} onClick={() => onGame(decideEntidad(game, territory, item, "cobertura"))}>Priorizar cobertura · {cop(cabinetCost(territory, "cobertura"))}</button>
                </div>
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
