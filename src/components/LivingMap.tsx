import { useEffect, useMemo, useState } from "react";
import { cop } from "../format";
import {
  LIVING_BUILDINGS,
  allowedOn,
  buildingCost,
  livingBuildCost,
  livingProjectKind,
  harvestReadyCount,
  sectorLabel,
  specOf,
  townLevelLabel,
} from "../game/living";
import {
  SOIL,
  formatArea,
  loadMuniMaps,
  loadPotRecords,
  makeProjector,
  mapsForTerritory,
  pointInMap,
  potFicha,
  potIsStale,
  potTone,
  ringPath,
  unionBbox,
  type MuniMap,
  type PotRecord,
} from "../game/territorio";
import { fundFor, fundLabel } from "../game/hacienda";
import type { GameState, LivingBuildingId, LivingPlot, SoilClass, Territory } from "../types";
import { kidText } from "../game/ages";
import { CityDesk, cityTerritory } from "./CityDesk";
import { TownMosaic, type MapVista } from "./TownMosaic";

const DEPT_IDS = ["05", "08", "11", "13", "15", "17", "18", "19", "20", "23", "25", "27", "41", "44", "47", "50", "52", "54", "63", "66", "68", "70", "73", "76", "81", "85", "86", "88", "91", "94", "95", "97", "99"];

let nationPacks: Promise<{ maps: Record<string, MuniMap>; pots: Record<string, PotRecord> }[]> | null = null;

function loadNationPacks() {
  if (!nationPacks) {
    nationPacks = Promise.all(DEPT_IDS.map(async (id) => {
      const res = await fetch(`/data/play/d/${id}.json`);
      if (!res.ok) throw new Error("No cargó el mapa nacional");
      return res.json() as Promise<{ maps: Record<string, MuniMap>; pots: Record<string, PotRecord> }>;
    }));
  }
  return nationPacks;
}

async function loadNationMaps() {
  const packs = await loadNationPacks();
  return Object.assign({}, ...packs.map((pack) => pack.maps)) as Record<string, MuniMap>;
}

async function loadNationPots() {
  const packs = await loadNationPacks();
  return Object.assign({}, ...packs.map((pack) => pack.pots)) as Record<string, PotRecord>;
}

type MapMode = "obras" | "suelo";

export function LivingMap({
  territory,
  game,
  night,
  expanded = false,
  onBuild,
  onUpgrade,
  onHarvest,
  onRescue,
  onPaint,
  onFilePot,
  onCofinance,
  onAssistPot,
  onPact,
  onGame,
  onNight,
  onExit,
}: {
  territory: Territory;
  game: GameState;
  night: boolean;
  expanded?: boolean;
  onBuild: (plotId: string, building: LivingBuildingId, force?: boolean) => void;
  onUpgrade: (plotId: string) => void;
  onHarvest: (plotId: string | "all") => void;
  onRescue: (plotId: string) => void;
  onPaint: (plotId: string, zone: SoilClass) => void;
  onFilePot: () => void;
  onCofinance?: (muniId: string, name: string, kind: "via" | "hospital" | "acueducto") => void;
  onAssistPot?: (muniId: string, name: string) => void;
  onPact?: (muniId: string, name: string, department: string) => void;
  onGame?: (game: GameState) => void;
  onNight?: (night: boolean) => void;
  onExit?: () => void;
}) {
  const town = game.living;
  const [picked, setPicked] = useState<string | null>(null);
  const [mode, setMode] = useState<MapMode>("obras");
  const [brush, setBrush] = useState<SoilClass>("urbano");
  const [warn, setWarn] = useState<{ plotId: string; building: LivingBuildingId } | null>(null);
  const [pendingBuild, setPendingBuild] = useState<{ plotId: string; building: LivingBuildingId } | null>(null);
  const [maps, setMaps] = useState<Record<string, MuniMap> | null>(null);
  const [pots, setPots] = useState<Record<string, PotRecord> | null>(null);
  const [inspectId, setInspectId] = useState<string | null>(territory.kind === "municipio" ? territory.id : null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [paintNote, setPaintNote] = useState<string | null>(null);
  const [celebrate, setCelebrate] = useState(false);
  const [mosaicOpen, setMosaicOpen] = useState(game.phase !== "fin");
  const [mapVista, setMapVista] = useState<MapVista>(() => (
    localStorage.getItem("politika-mapa-vista-v1") === "municipios" ? "municipios" : "departamentos"
  ));
  const chooseVista = (next: MapVista) => {
    setMapVista(next);
    localStorage.setItem("politika-mapa-vista-v1", next);
  };

  useEffect(() => {
    if (!picked || mode !== "obras") return;
    if (window.matchMedia("(min-width: 980px)").matches) return;
    const timer = window.setTimeout(() => {
      document.querySelector("[data-testid='living-sheet']")?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }, 40);
    return () => window.clearTimeout(timer);
  }, [picked, mode]);
  const plot = town?.plots.find((item) => item.id === picked) ?? null;
  const ready = harvestReadyCount(game);
  const updated = game.potReview?.status === "aprobado";
  const soilModeLabel = game.mode === "explorador"
    ? "Cuidar el suelo"
    : territory.kind === "nacion"
      ? "Panorama Nacional de Ordenamiento (DNP/IGAC)"
      : territory.kind === "departamento"
        ? "Seguimiento POT municipal (Asistencia técnica)"
        : "Ordenar suelo (POT)";
  const canPaint = territory.kind === "municipio";
  const nestedCity = useMemo(() => {
    if (territory.kind === "municipio" || !inspectId || !maps?.[inspectId] || maps[inspectId].anm) return null;
    const focus = maps[inspectId];
    return cityTerritory(territory, inspectId, focus.nombre, focus.lat, focus.lng);
  }, [territory, inspectId, maps]);
  const openTown = (id: string) => {
    if (maps?.[id]?.anm) return;
    setInspectId(id);
  };

  useEffect(() => {
    let cancel = false;
    const mapsPromise = territory.kind === "nacion" ? loadNationMaps() : loadMuniMaps(territory);
    const potsPromise = territory.kind === "nacion" ? loadNationPots() : loadPotRecords(territory);
    Promise.all([mapsPromise, potsPromise])
      .then(([nextMaps, nextPots]) => {
        if (cancel) return;
        setMaps(nextMaps);
        setPots(nextPots);
      })
      .catch((error: unknown) => {
        if (!cancel) setLoadError(error instanceof Error ? error.message : "No cargaron los mapas oficiales");
      });
    return () => {
      cancel = true;
    };
  }, [territory]);

  useEffect(() => {
    setPicked(null);
    setWarn(null);
    if (territory.kind === "municipio") {
      setInspectId(territory.id);
      return;
    }
    setInspectId(null);
  }, [territory.id, territory.kind, maps]);

  useEffect(() => {
    if (!updated) return;
    setCelebrate(true);
    const timer = window.setTimeout(() => setCelebrate(false), 2600);
    return () => window.clearTimeout(timer);
  }, [updated]);

  useEffect(() => {
    if (game.phase === "fin") setMosaicOpen(false);
  }, [game.phase]);

  const scoped = useMemo(() => (maps ? mapsForTerritory(territory, maps) : []), [maps, territory]);
  const population = useMemo(() => {
    if (!pots) return undefined;
    const next: Record<string, number> = {};
    for (const [id, pot] of Object.entries(pots)) next[id] = pot.poblacion_dane_2026 || 0;
    return next;
  }, [pots]);
  const focusId = territory.kind === "municipio" ? territory.id : inspectId;
  const focusMap = focusId && maps ? maps[focusId] : undefined;
  const focusPot = focusId && pots ? pots[focusId] : undefined;
  const stale = Boolean(focusPot) && !updated && potIsStale(focusPot);
  const works = town?.plots.filter((item) => item.building).length ?? 0;

  if (!town) return null;

  if (territory.kind !== "municipio" && !inspectId && mosaicOpen) {
    return (
      <section className="city-desk city-board mosaic-board" data-testid="mosaic-board">
        <header className="city-board-bar">
          <strong>{territory.name}</strong>
          <span className="fine" data-testid="mosaic-hint">
            {territory.kind === "nacion"
              ? "Mapa completo, con las áreas no municipalizadas. San Andrés y Providencia van en el recuadro. Toque un municipio para entrar."
              : "Toque un municipio del departamento para entrar a su ciudad viva."}
          </span>
          {territory.kind === "nacion" && (
            <>
              <button type="button" className={mapVista === "departamentos" ? "chip on" : "chip"} data-testid="mapa-departamentos" onClick={() => chooseVista("departamentos")}>Departamentos</button>
              <button type="button" className={mapVista === "municipios" ? "chip on" : "chip"} data-testid="mapa-municipios" onClick={() => chooseVista("municipios")}>Municipios</button>
            </>
          )}
          <button type="button" className="chip on" data-testid="city-seguir" onClick={() => setMosaicOpen(false)}>Seguir el mandato</button>
          <button type="button" className="chip" data-testid="city-exit" onClick={() => { setMosaicOpen(false); onExit?.(); }}>Salir</button>
        </header>
        {loadError && <p className="pot-alert">{loadError}</p>}
        {!maps && !loadError && <div className="emergency-loading">Cargando el mapa oficial…</div>}
        {maps && (
          <TownMosaic
            maps={scoped}
            selected={inspectId}
            nation={territory.kind === "nacion"}
            vista={territory.kind === "nacion" ? mapVista : "municipios"}
            seed={game.seed}
            population={population}
            onVista={territory.kind === "nacion" ? chooseVista : undefined}
            onSelect={openTown}
          />
        )}
        {maps && scoped.length > 0 && scoped.length <= 8 && (
          <div className="chip-row mosaic-towns" data-testid="mosaic-towns">
            {scoped.filter(([, map]) => !map.anm).map(([id, map]) => (
              <button key={id} type="button" className="chip" data-testid={`mosaic-town-${id}`} onClick={() => openTown(id)}>
                {map.nombre}
              </button>
            ))}
          </div>
        )}
      </section>
    );
  }

  return (
    <div className={`living-map ${night ? "night" : "day"} ${expanded ? "expanded" : ""} ${celebrate ? "pot-celebrate" : ""}`} data-testid="living-map">
      {territory.kind !== "municipio" && !inspectId && (
        <button type="button" className="primary" data-testid="mosaic-reopen" onClick={() => setMosaicOpen(true)}>
          {territory.kind === "nacion" ? "Abrir mapa nacional" : "Abrir mapa del departamento"}
        </button>
      )}
      <div className="living-toolbar">
        <strong data-testid="living-level">{townLevelLabel(territory.kind, town.level, territory.facts.population.value ?? 0)}</strong>
        <div className="chip-row">
          <button className={mode === "obras" ? "chip on" : "chip"} data-testid="map-mode-obras" onClick={() => setMode("obras")}>
            🏗️ Construir obras
          </button>
          <button className={mode === "suelo" ? "chip on" : "chip"} data-testid="map-mode-suelo" onClick={() => setMode("suelo")}>
            🗺️ {soilModeLabel}
          </button>
        </div>
        <button className="ghost" data-testid="living-harvest-all" disabled={!ready} onClick={() => onHarvest("all")}>
          Cosechar todo{ready ? ` · ${ready}` : ""}
        </button>
      </div>

      {loadError && <p className="pot-alert">{loadError}</p>}
      {!maps && !loadError && <p className="fine">Cargando mapa oficial DANE…</p>}

      <div className="soil-legend" data-testid="soil-legend">
        {SOIL.map((item) => (
          <span key={item.id}><i style={{ background: item.color }} />{legendLabel(item.id)}</span>
        ))}
      </div>

      {maps && territory.kind !== "municipio" && !inspectId && (
        <>
          <p className="fine" data-testid="mosaic-hint">
            {territory.kind === "nacion"
              ? "Mapa completo, con las áreas no municipalizadas. San Andrés y Providencia van en el recuadro. Toque un municipio para entrar."
              : "Toque un municipio del departamento para entrar a su ciudad viva."}
          </p>
          {territory.kind === "nacion" && (
            <div className="chip-row" data-testid="mapa-vista">
              <button type="button" className={mapVista === "departamentos" ? "chip on" : "chip"} data-testid="mapa-departamentos" onClick={() => chooseVista("departamentos")}>Departamentos</button>
              <button type="button" className={mapVista === "municipios" ? "chip on" : "chip"} data-testid="mapa-municipios" onClick={() => chooseVista("municipios")}>Municipios</button>
            </div>
          )}
          <TownMosaic
            maps={scoped}
            selected={inspectId}
            nation={territory.kind === "nacion"}
            vista={territory.kind === "nacion" ? mapVista : "municipios"}
            seed={game.seed}
            population={population}
            onVista={territory.kind === "nacion" ? chooseVista : undefined}
            onSelect={openTown}
          />
        </>
      )}
      {maps && territory.kind !== "municipio" && (
        <details className="living-lots">
          <summary>Mapa de suelo y POT</summary>
        <AdminMap
          territory={territory}
          maps={scoped}
          pots={pots}
          selected={inspectId}
          works={works}
          updated={updated}
          cofinanced={game.cofinanced ?? []}
          assisted={game.potAssisted ?? []}
          pacts={game.pacts ?? []}
          onSelect={openTown}
        />
        </details>
      )}

      {territory.kind === "municipio" && (
        <CityDesk territory={territory} game={game} night={night} onGame={onGame} onNight={onNight} onExit={onExit} />
      )}
      {territory.kind !== "municipio" && nestedCity && (
        <CityDesk
          territory={nestedCity}
          game={game}
          night={night}
          readOnly
          cofinanced={(game.cofinanced ?? []).some((item) => item.id === focusId)}
          onNight={onNight}
          onExit={() => setInspectId(null)}
        />
      )}

      <details className="living-lots">
        <summary>Lotes del Territorio Vivo</summary>
      <div className="living-board">
        <div className="living-canvas">
          {maps && territory.kind === "municipio" && focusMap && (
            <MuniCanvas
              map={focusMap}
              plots={town.plots}
              night={night}
              mode={mode}
              picked={picked}
              celebrate={celebrate}
              updated={updated}
              kind={territory.kind}
              onPick={(item) => handlePick(item)}
            />
          )}

          {maps && territory.kind !== "municipio" && focusMap && (
            <MuniCanvas
              map={focusMap}
              plots={town.plots}
              night={night}
              mode={mode}
              picked={picked}
              compact
              celebrate={celebrate}
              updated={updated}
              kind={territory.kind}
              onPick={(item) => handlePick(item)}
            />
          )}

          {focusMap && (
            <p className="fine" data-testid="area-label">
              {focusMap.nombre} · {formatArea(focusMap.area_km2)} · cabecera {focusMap.lat.toFixed(4)}, {focusMap.lng.toFixed(4)}
            </p>
          )}
        </div>

        <div className="living-side" data-testid="living-side">
          {mode === "obras" && !plot && <p className="fine">Toque un sector con + para abrir el menú de obra aquí al lado.</p>}
          {mode === "suelo" && (
            <div className="soil-palette" data-testid="soil-palette">
              {SOIL.map((item) => (
                <button
                  key={item.id}
                  className={brush === item.id ? "soil-chip on" : "soil-chip"}
                  data-testid={`zone-${item.id}`}
                  style={{ borderColor: item.color }}
                  disabled={!canPaint}
                  onClick={() => canPaint && setBrush(item.id)}
                >
                  <i style={{ background: item.color }} />
                  {item.label}
                </button>
              ))}
              <p className="fine">
                {canPaint
                  ? "Toque un sector dentro del mapa real para reclasificarlo. Urbano sube predial; expansión pide servicios; protección sube sostenibilidad."
                  : "El uso del suelo es competencia municipal. Aquí solo hay seguimiento y asistencia técnica."}
              </p>
              {paintNote && <p className="pot-ok" data-testid="paint-summary">{paintNote}</p>}
            </div>
          )}

          {plot && plot.role === "build" && mode === "obras" && (
            <div className="living-sheet" data-testid="living-sheet">
              <p className="kicker">Sector {soilLabel(plot.zone)}</p>
              {plot.stage === "empty" && (
                <div className="living-builds">
                  {LIVING_BUILDINGS.map((spec) => {
                    const allowed = allowedOn(plot.zone, spec.id);
                    const blocked = plot.zone === "proteccion" || !allowed;
                    return (
                      <button
                        key={spec.id}
                        data-testid={`living-build-${spec.id}`}
                        className={blocked ? "dim" : ""}
                        onPointerDown={() => {
                          if (plot.zone === "proteccion") setWarn({ plotId: plot.id, building: spec.id });
                        }}
                        onClick={() => {
                          if (plot.zone === "proteccion") {
                            setWarn({ plotId: plot.id, building: spec.id });
                            return;
                          }
                          if (!allowed) return;
                          setPendingBuild({ plotId: plot.id, building: spec.id });
                        }}
                      >
                        <span>{spec.icon} {spec.names[0]}</span>
                        <small>{blocked ? (plot.zone === "proteccion" ? "Suelo de protección" : "No cabe en este suelo") : cop(livingBuildCost(game, territory, plot, spec.id))}</small>
                      </button>
                    );
                  })}
                </div>
              )}
              {plot.stage === "obra" && plot.building && (
                <div className="work-progress" data-testid="living-sheet-progress">
                  <p>{specOf(plot.building).names[Math.max(0, (plot.targetLevel || 1) - 1)]} en obra · {Math.round(plot.progress)}%</p>
                  <i style={{ width: `${Math.max(8, Math.min(100, plot.progress))}%` }} />
                </div>
              )}
              {plot.stage === "lista" && plot.building && (
                <>
                  <p className="kicker">{specOf(plot.building).icon} {specOf(plot.building).names[plot.level - 1]} · Nv.{plot.level}</p>
                  {plot.level < 3 ? (
                    <button className="primary" data-testid="living-upgrade" onClick={() => { onUpgrade(plot.id); setPicked(null); }}>
                      Mejorar a Nivel {plot.level + 1} · {cop(buildingCost(game, plot.building, plot.level + 1))}
                    </button>
                  ) : (
                    <p>Este edificio ya está en el nivel máximo.</p>
                  )}
                </>
              )}
              <button className="ghost" onClick={() => setPicked(null)}>Cerrar</button>
            </div>
          )}
        </div>
      </div>
      </details>

      <article className={`pot-ficha ${!pots ? "pot-skeleton" : ""}`} data-testid="pot-ficha">
        <p className="kicker">{game.mode === "explorador" ? "Cómo está el suelo del pueblo" : "Instrumento de ordenamiento · Ley 388"}</p>
        {!pots ? (
          <>
            <strong>{game.mode === "explorador" ? "Cargando el mapa del pueblo..." : "Cargando ficha IGAC..."}</strong>
            <span className="skeleton-line" />
          </>
        ) : (
          <>
            <strong>{game.mode === "explorador" ? kidText(potFicha(focusPot, (updated && territory.kind === "municipio") || Boolean(focusId && (game.potAssisted ?? []).includes(focusId)))) : potFicha(focusPot, (updated && territory.kind === "municipio") || Boolean(focusId && (game.potAssisted ?? []).includes(focusId)))}</strong>
            {focusPot?.fuente_estado === "oficial_igac" && focusPot.poblacion_dane_2026 ? (
              <span>{game.mode === "explorador" ? `Personas en 2026: ${focusPot.poblacion_dane_2026.toLocaleString("es-CO")}. Fuente: DANE.` : `Población DANE 2026: ${focusPot.poblacion_dane_2026.toLocaleString("es-CO")} · tipo legal ${focusPot.tipo_legal_ley_388}`}</span>
            ) : null}
            {focusPot?.fuente_estado === "ley_388_poblacion" && (
              <span>{game.mode === "explorador" ? "No hay ficha oficial del suelo. El tipo sale de cuántas personas viven aquí, dato DANE 2026." : "Sin ficha IGAC. El tipo sale solo de la población DANE 2026 y la Ley 388, sin año de adopción."}</span>
            )}
          </>
        )}
      </article>

      {territory.kind !== "municipio" && focusId && focusMap && (
        <article className="dept-actions" data-testid="dept-actions">
          <p className="kicker">{territory.kind === "nacion" ? "Decisión nacional" : "Decisión departamental"} · {focusMap.nombre}</p>
          {(game.cofinanced ?? []).some((item) => item.id === focusId) && (
            <p className="pot-ok">Este municipio quedó cofinanciado en el mandato.</p>
          )}
          {(game.potAssisted ?? []).includes(focusId) && (
            <p className="pot-ok">{game.mode === "explorador" ? "Llegó ayuda para actualizar el plan del suelo." : "Asistencia técnica enviada. El POT cuenta como al día en el tablero del mandato."}</p>
          )}
          {territory.kind === "departamento" && onCofinance && (
            <div className="choice-row wrap">
              <button className="primary" data-testid="cofinance-via" onClick={() => onCofinance(focusId, focusMap.nombre, "via")}>Cofinanciar vía secundaria</button>
              <button data-testid="cofinance-hospital" onClick={() => onCofinance(focusId, focusMap.nombre, "hospital")}>Cofinanciar hospital</button>
              <button data-testid="cofinance-agua" onClick={() => onCofinance(focusId, focusMap.nombre, "acueducto")}>Cofinanciar acueducto</button>
            </div>
          )}
          {territory.kind === "departamento" && onAssistPot && (
            <button data-testid="assist-pot" onClick={() => onAssistPot(focusId, focusMap.nombre)}>
              {game.mode === "explorador" ? "Ayudar a actualizar el plan del suelo" : "Enviar asistencia técnica para actualizar POT/PBOT/EOT"}
            </button>
          )}
          {territory.kind === "nacion" && onCofinance && (
            <button className="primary" data-testid="cofinance-nacion" onClick={() => onCofinance(focusId, focusMap.nombre, "via")}>
              {game.mode === "explorador" ? "Ayudar a esta región con plata del país" : "Cofinanciar región desde el PGN"}
            </button>
          )}
          {territory.kind === "nacion" && onPact && (
            <button data-testid="pact-gobernador" onClick={() => onPact(focusId, focusMap.nombre, focusMap.departamento)}>
              Pactar con la gobernación de {focusMap.departamento}
            </button>
          )}
        </article>
      )}

      {stale && territory.kind === "municipio" && (
        <div className="pot-alert" data-testid="pot-stale">
          <p>
            {game.mode === "explorador"
              ? "El plan del suelo del pueblo está viejo. Cuidar las casas y los caminos cuesta un poco más."
              : <>El {focusPot?.tipo_instrumento ?? "instrumento"} está desactualizado
            {focusPot?.fuente_estado === "ley_388_poblacion" || !focusPot?.anio_adopcion
              ? ": no hay año oficial de adopción."
              : ` (más de 12 años desde ${focusPot.anio_revision ?? focusPot.anio_adopcion}).`}
            {" "}Baja un poco la eficiencia del predial y encarece la expansión urbana.</>}
          </p>
          {game.potReview?.status !== "aprobado" && territory.kind === "municipio" && (
            <button className="primary" data-testid="pot-file-review" onClick={onFilePot}>
              {game.mode === "explorador" ? "Pedir que actualicen el plan del suelo" : "Radicar Revisión del POT/PBOT/EOT al Concejo"}
            </button>
          )}
        </div>
      )}

      {updated && territory.kind === "municipio" && (
        <p className="pot-ok" data-testid="pot-updated">{game.mode === "explorador" ? "El plan del suelo quedó al día. Ahora es más fácil cuidar el pueblo y crecer con orden." : "Actualizado en tu mandato. Mejora el recaudo predial y desbloquea la expansión ordenada."}</p>
      )}

      {pendingBuild && town?.plots.find((plot) => plot.id === pendingBuild.plotId) && (
        <div className="protect-modal" data-testid="living-confirm" role="dialog" aria-modal="true">
          <div className="protect-card">
            <p className="kicker">Ficha de la obra</p>
            <p>{specOf(pendingBuild.building).names[0]}</p>
            <p>Costo {cop(livingBuildCost(game, territory, town.plots.find((plot) => plot.id === pendingBuild.plotId)!, pendingBuild.building))}</p>
            <p>{game.mode === "explorador" ? "La plata sale de la bolsa de esa obra." : `Fuente ${fundLabel(fundFor(livingProjectKind(pendingBuild.building)))}`}</p>
            <p>{game.mode === "explorador" ? "Tarda 4 turnos. Es la misma obra que eliges en Obras." : "Plazo 4 trimestres · licitación pública. Es la misma obra que aparece en SECOP."}</p>
            <div className="choice-row">
              <button className="ghost" onClick={() => setPendingBuild(null)}>Cancelar</button>
              <button className="primary" data-testid="living-confirm-build" onClick={() => { onBuild(pendingBuild.plotId, pendingBuild.building); setPendingBuild(null); setPicked(null); }}>Confirmar obra</button>
            </div>
          </div>
        </div>
      )}

      {warn && (
        <div className="protect-modal" data-testid="protect-warn" role="dialog" aria-modal="true">
          <div className="protect-card">
            <p className="kicker">{game.mode === "explorador" ? "Cuidado con el suelo" : "CAR y Procuraduría"}</p>
            <p>{game.mode === "explorador" ? "Aquí no se construye. Es suelo para cuidar el agua y el monte." : "Advertencia legal Ley 388: no se construye infraestructura urbana sobre Suelo de Protección Ambiental."}</p>
            <div className="choice-row">
              <button className="ghost" data-testid="protect-cancel" onClick={() => setWarn(null)}>{game.mode === "explorador" ? "Cuidar el suelo y cancelar" : "Respetar POT y cancelar"}</button>
              <button
                className="primary"
                data-testid="protect-insist"
                onClick={() => {
                  onBuild(warn.plotId, warn.building, true);
                  setWarn(null);
                  setPicked(null);
                }}
              >
                Insistir y asumir sanción
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );

  function handlePick(item: LivingPlot) {
    if (item.harvestReady && item.stage === "lista" && mode === "obras") {
      onHarvest(item.id);
      return;
    }
    if (item.stage === "elefante") {
      onRescue(item.id);
      return;
    }
    if (mode === "suelo") {
      if (!canPaint) return;
      const before = item.zone;
      onPaint(item.id, brush);
      setPaintNote(zoneImpact(before, brush));
      return;
    }
    if (item.role === "build") setPicked(item.id);
  }
}

function zoneImpact(before: SoilClass, after: SoilClass) {
  const bits = [`Antes: ${soilLabel(before)}. Después: ${soilLabel(after)}.`];
  if (after === "urbano") bits.push("Predial: sube el recaudo.");
  if (after === "expansion") bits.push("Servicios: exige inversión previa en agua y redes.");
  if (after === "rural") bits.push("Sostenibilidad: favorece vías rurales y seguridad alimentaria.");
  if (after === "proteccion") bits.push("Sostenibilidad: sube y baja el riesgo de desastre.");
  if (before === "urbano" && after !== "urbano") bits.push("Predial: pierde base urbana.");
  return bits.join(" ");
}

function MuniCanvas({
  map,
  plots,
  night,
  mode,
  picked,
  compact = false,
  celebrate = false,
  updated = false,
  kind,
  onPick,
}: {
  map: MuniMap;
  plots: LivingPlot[];
  night: boolean;
  mode: MapMode;
  picked: string | null;
  compact?: boolean;
  celebrate?: boolean;
  updated?: boolean;
  kind: Territory["kind"];
  onPick: (plot: LivingPlot) => void;
}) {
  const width = 720;
  const height = compact ? 420 : 500;
  const project = makeProjector(map.bbox, width, height, 36);
  const clipId = `muni-clip-${map.nombre.replace(/\W+/g, "")}-${compact ? "c" : "f"}`;
  const [hx, hy] = project.xy(map.lng, map.lat);
  const cells = plots.map((plot) => sectorCell(plot, map, project.xy));
  const insidePlots = cells.filter((cell) => cell.inside).map((cell) => cell.plot);
  const scale = niceScale(project.kmPerPx);

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="living-svg" role="img" aria-label={`Mapa real de ${map.nombre}`} data-testid="muni-silhouette">
      <defs>
        <clipPath id={clipId}>
          {map.rings.map((ring, index) => (
            <path key={index} d={ringPath(ring, project.xy)} />
          ))}
        </clipPath>
        <pattern id={`${clipId}-grid`} width="28" height="28" patternUnits="userSpaceOnUse">
          <path d="M28 0H0V28" fill="none" stroke="rgba(148,163,184,0.16)" strokeWidth="1" />
        </pattern>
        <filter id={`${clipId}-glow`} x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="3.2" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      <rect width={width} height={height} fill={night ? "#071018" : "#0b1220"} />
      <rect width={width} height={height} fill={`url(#${clipId}-grid)`} />
      <g clipPath={`url(#${clipId})`}>
        <rect width={width} height={height} fill={night ? "#10261c" : "#143024"} />
        {cells.map((cell) => (
          <polygon
            key={cell.plot.id}
            points={cell.points}
            fill={soilFill(cell.plot.zone, night)}
            stroke={updated && cell.plot.zone === "expansion" ? "#fde68a" : "rgba(15,23,42,0.55)"}
            strokeWidth={updated && cell.plot.zone === "expansion" ? 2 : 1}
            opacity={cell.inside ? 0.92 : 0.35}
          />
        ))}
      </g>
      {map.rings.map((ring, index) => (
        <path
          key={index}
          d={ringPath(ring, project.xy)}
          fill="none"
          stroke={celebrate || updated ? "#facc15" : "#7dd3fc"}
          strokeWidth={celebrate ? 4 : 2.4}
          className={celebrate ? "pot-border" : undefined}
          filter={`url(#${clipId}-glow)`}
        />
      ))}
      <g clipPath={`url(#${clipId})`}>
        {cells.filter((cell) => cell.inside).map((cell) => {
          const item = cell.plot;
          const clickable = mode === "suelo" || item.role === "build" || item.stage === "elefante" || item.harvestReady;
          return (
            <g
              key={`mark-${item.id}`}
              className={`living-plot ${picked === item.id ? "on" : ""}`}
              data-testid={`living-plot-${item.id}`}
              data-role={item.role}
              data-stage={item.stage}
              data-zone={item.zone}
              transform={`translate(${cell.cx} ${cell.cy}) scale(${cell.scale})`}
              onClick={clickable ? () => onPick(item) : undefined}
              style={{ cursor: clickable ? "pointer" : "default" }}
            >
              <circle r="16" fill="transparent" />
              {picked === item.id && <circle r="18" fill="none" stroke="#fde68a" strokeWidth="2" />}
              {sectorLabel(item, kind, insidePlots) && item.stage === "empty" && cell.scale >= 0.58 && (
                <text y={item.role === "plaza" ? -20 : item.role === "sede" ? 24 : 4} textAnchor="middle" fill="#fde68a" fontSize="7" stroke="#0b1220" strokeWidth="2.2" paintOrder="stroke">{sectorLabel(item, kind, insidePlots)}</text>
              )}
              {item.role === "build" && item.stage === "empty" && mode === "obras" && !sectorLabel(item, kind, insidePlots) && (
                <text y="6" textAnchor="middle" fill="#f8fafc" fontSize="18" fontWeight="700">+</text>
              )}
              {item.stage === "obra" && (
                <>
                  <Scaffold progress={item.progress} />
                  <text y="28" textAnchor="middle" fill="#fde68a" fontSize="9" data-testid={`living-progress-${item.id}`}>{Math.round(item.progress)}%</text>
                </>
              )}
              {item.stage === "lista" && item.building && <Building kind={item.building} level={item.level} night={night} />}
              {item.stage === "elefante" && <text y="4" textAnchor="middle" fontSize="18">🐘</text>}
              {item.harvestReady && item.building && (
                <g transform="translate(16 -22)">
                  <g className="living-bubble" data-testid={`living-harvest-${item.id}`}>
                    <circle r="12" fill="#fde68a" stroke="#b45309" strokeWidth="1.4" />
                    <text y="4" textAnchor="middle" fontSize="12">{specOf(item.building).harvestIcon}</text>
                  </g>
                </g>
              )}
            </g>
          );
        })}
      </g>
      <g data-testid="cabecera-pin" transform={`translate(${hx} ${hy})`} pointerEvents="none">
        <circle r="7" fill="#f97316" stroke="#fff7ed" strokeWidth="2" />
        <circle r="2.4" fill="#fff7ed" />
        <text x="14" y="4" fill="#ffedd5" fontSize="11" fontWeight="700">Cabecera</text>
      </g>
      <text x="18" y={height - 18} fill="#e2e8f0" fontSize="13" fontWeight="700" data-testid="area-label-svg" pointerEvents="none">
        {formatArea(map.area_km2)}
      </text>
      <g transform={`translate(18 ${height - 42})`} pointerEvents="none">
        <line x1="0" y1="0" x2={scale.px} y2="0" stroke="#e2e8f0" strokeWidth="2" />
        <line x1="0" y1="-5" x2="0" y2="5" stroke="#e2e8f0" strokeWidth="2" />
        <line x1={scale.px} y1="-5" x2={scale.px} y2="5" stroke="#e2e8f0" strokeWidth="2" />
        <text x={scale.px / 2} y="-8" textAnchor="middle" fill="#cbd5e1" fontSize="11">{scale.label}</text>
      </g>
      <g transform={`translate(${width - 42} 42)`} pointerEvents="none">
        <circle r="16" fill="rgba(15,23,42,0.7)" stroke="#94a3b8" />
        <polygon points="0,-12 4,6 0,2 -4,6" fill="#f8fafc" />
        <text y="28" textAnchor="middle" fill="#cbd5e1" fontSize="11">N</text>
      </g>
    </svg>
  );
}

function AdminMap({
  territory,
  maps,
  pots,
  selected,
  works,
  updated,
  cofinanced,
  assisted,
  pacts,
  onSelect,
}: {
  territory: Territory;
  maps: [string, MuniMap][];
  pots: Record<string, PotRecord> | null;
  selected: string | null;
  works: number;
  updated: boolean;
  cofinanced: { id: string }[];
  assisted: string[];
  pacts: string[];
  onSelect: (id: string) => void;
}) {
  const width = 720;
  const height = territory.kind === "nacion" ? 760 : 560;
  const nation = territory.kind === "nacion";
  const land = nation ? maps.filter(([id]) => id !== "88001" && id !== "88564") : maps;
  const islands = nation ? maps.filter(([id]) => id === "88001" || id === "88564") : [];
  const towns = maps.filter(([, map]) => !map.anm);
  const bbox = unionBbox(land.map(([, map]) => map));
  const project = makeProjector(bbox, width, height, 28);
  const helped = new Set(assisted);
  const funded = new Set(cofinanced.map((item) => item.id));
  const staleCount = towns.filter(([id]) => potIsStale(pots?.[id]) && !helped.has(id)).length;
  const current = towns.length - staleCount;
  const scale = niceScale(project.kmPerPx);
  const clipId = `admin-${territory.id}`;

  return (
    <div className="admin-map" data-testid={territory.kind === "nacion" ? "nation-map" : "dept-map"}>
      <p className="fine">
        {!pots
          ? "Cargando fichas IGAC..."
          : territory.kind === "nacion"
          ? `Mapa real de Colombia · ${towns.length} municipios y ${maps.length - towns.length} áreas no municipalizadas · POT al día o en plazo: ${current} · desactualizados: ${staleCount} · obras estratégicas del mandato: ${works} · regiones cofinanciadas: ${funded.size} · pactos con gobernaciones: ${pacts.length}`
          : `Mapa real de ${territory.name} · ${towns.length} municipios · POT al día: ${current} · desactualizados: ${staleCount} · cofinanciados: ${funded.size} · toque uno para ver su ficha y decidir`}
        {updated ? " · instrumento del mandato actualizado" : ""}
      </p>
      <svg viewBox={`0 0 ${width} ${height}`} className="living-svg" role="img" aria-label={`Mapa real de ${territory.name}`}>
        <defs>
          <pattern id={`${clipId}-grid`} width="28" height="28" patternUnits="userSpaceOnUse">
            <path d="M28 0H0V28" fill="none" stroke="rgba(148,163,184,0.14)" strokeWidth="1" />
          </pattern>
        </defs>
        <rect width={width} height={height} fill="#0b1220" />
        <rect width={width} height={height} fill={`url(#${clipId}-grid)`} />
        {land.map(([id, map]) => {
          const tone = map.anm ? "#3f6d58" : potTone(pots?.[id], helped.has(id) || (updated && id === selected));
          return map.rings.map((ring, index) => (
            <path
              key={`${id}-${index}`}
              d={ringPath(ring, project.xy)}
              fill={tone}
              fillOpacity={selected === id ? 0.95 : 0.72}
              stroke={selected === id ? "#fde68a" : funded.has(id) ? "#facc15" : "#0f172a"}
              strokeWidth={selected === id ? 1.8 : funded.has(id) ? 1.4 : territory.kind === "nacion" ? 0.35 : 0.7}
              data-testid={`admin-muni-${id}`}
              onClick={() => onSelect(id)}
              style={{ cursor: map.anm ? "default" : "pointer" }}
            >
              <title>{map.nombre}</title>
            </path>
          ));
        })}
        {islands.length > 0 && (() => {
          const box = { x: 16, y: 16, w: 132, h: 156 };
          const islandProject = makeProjector(unionBbox(islands.map(([, map]) => map)), box.w - 16, box.h - 28, 8);
          return (
            <g data-testid="san-andres-inset">
              <rect x={box.x} y={box.y} width={box.w} height={box.h} rx="8" fill="rgba(15,23,42,0.88)" stroke="#fde68a" />
              <text x={box.x + 8} y={box.y + 16} fill="#fde68a" fontSize="10">San Andrés y Providencia</text>
              {islands.map(([id, map]) => map.rings.map((ring, index) => (
                <path
                  key={`${id}-${index}`}
                  d={ringPath(ring, (lng, lat) => {
                    const [x, y] = islandProject.xy(lng, lat);
                    return [box.x + 8 + x, box.y + 22 + y];
                  })}
                  fill={potTone(pots?.[id], helped.has(id) || (updated && id === selected))}
                  fillOpacity={0.9}
                  stroke="#f8fafc"
                  strokeWidth={0.8}
                  data-testid={`admin-muni-${id}`}
                  onClick={() => onSelect(id)}
                  style={{ cursor: "pointer" }}
                >
                  <title>{map.nombre}</title>
                </path>
              )))}
            </g>
          );
        })()}
        <g transform={`translate(18 ${height - 28})`} pointerEvents="none">
          <line x1="0" y1="0" x2={scale.px} y2="0" stroke="#e2e8f0" strokeWidth="2" />
          <text x={scale.px / 2} y="-8" textAnchor="middle" fill="#cbd5e1" fontSize="11">{scale.label}</text>
        </g>
        <g transform={`translate(${width - 42} 42)`} pointerEvents="none">
          <circle r="16" fill="rgba(15,23,42,0.7)" stroke="#94a3b8" />
          <polygon points="0,-12 4,6 0,2 -4,6" fill="#f8fafc" />
          <text y="28" textAnchor="middle" fill="#cbd5e1" fontSize="11">N</text>
        </g>
      </svg>
      <div className="soil-palette">
        <span className="fine"><i style={{ background: "#38bdf8" }} /> Largo plazo</span>
        <span className="fine"><i style={{ background: "#f59e0b" }} /> Desactualizado o sin dato</span>
        <span className="fine"><i style={{ background: "#22c55e" }} /> Actualizado en el mandato</span>
      </div>
    </div>
  );
}

function sectorCell(
  plot: LivingPlot,
  map: MuniMap,
  project: (lng: number, lat: number) => [number, number],
) {
  const [minLng, minLat, maxLng, maxLat] = map.bbox;
  const lng0 = minLng + (plot.col / 6) * (maxLng - minLng);
  const lng1 = minLng + ((plot.col + 1) / 6) * (maxLng - minLng);
  const lat1 = maxLat - (plot.row / 5) * (maxLat - minLat);
  const lat0 = maxLat - ((plot.row + 1) / 5) * (maxLat - minLat);
  const clng = (lng0 + lng1) / 2;
  const clat = (lat0 + lat1) / 2;
  const corners = [project(lng0, lat1), project(lng1, lat1), project(lng1, lat0), project(lng0, lat0)];
  const [cx, cy] = project(clng, clat);
  const width = Math.hypot(corners[1][0] - corners[0][0], corners[1][1] - corners[0][1]);
  return {
    plot,
    inside: pointInMap(clng, clat, map),
    cx,
    cy,
    scale: Math.max(0.42, Math.min(1.05, width / 78)),
    points: corners.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" "),
  };
}

function soilFill(zone: SoilClass, night: boolean) {
  const found = SOIL.find((item) => item.id === zone)?.color ?? "#6b8f3c";
  return night ? `${found}cc` : found;
}

function soilLabel(zone: SoilClass) {
  return SOIL.find((item) => item.id === zone)?.label ?? zone;
}

function legendLabel(zone: SoilClass) {
  if (zone === "expansion") return "Expansión";
  if (zone === "proteccion") return "Protección";
  if (zone === "urbano") return "Urbano";
  return "Rural";
}

function niceScale(kmPerPx: number) {
  const target = 88 * kmPerPx;
  const steps = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500];
  const km = steps.find((step) => step >= target) ?? 500;
  return { px: km / kmPerPx, label: `${km} km` };
}

function Scaffold({ progress }: { progress: number }) {
  return (
    <g>
      <rect x="-14" y="-8" width="28" height="18" fill="#f8fafc" stroke="#b45309" />
      <path d="M-14 -8h28M-8 -8v18M8 -8v18" stroke="#b45309" />
      <rect x="-16" y="12" width="32" height="4" rx="2" fill="#1e293b" />
      <rect x="-16" y="12" width={Math.max(4, 32 * (progress / 100))} height="4" rx="2" fill="#eab308" />
    </g>
  );
}

function Building({ kind, level, night }: { kind: LivingBuildingId; level: number; night: boolean }) {
  const spec = specOf(kind);
  const h = 12 + level * 5;
  const wall = night ? "#1e293b" : "#f8fafc";
  const roof = kind === "salud" ? "#ef4444" : kind === "colegio" ? "#2563eb" : kind === "agua" ? "#0284c7" : kind === "cai" ? "#1d4ed8" : kind === "mercado" ? "#d97706" : kind === "solar" ? "#eab308" : kind === "parque" ? "#16a34a" : "#64748b";
  return (
    <g>
      {kind === "solar" ? (
        <polygon points="-14 6 0 -2 14 6 0 14" fill={night ? "#334155" : "#1d4ed8"} />
      ) : kind === "parque" ? (
        <ellipse cy="4" rx="14" ry="7" fill={night ? "#14532d" : "#22c55e"} />
      ) : kind === "via" ? (
        <polygon points="-16 6 0 -2 16 6 0 14" fill="#334155" stroke="#eab308" strokeWidth="1.2" />
      ) : (
        <>
          <polygon points={`-14 5 0 ${5 - h} 14 5 14 ${11} 0 ${18} -14 11`} fill={wall} stroke="#0f1724" strokeWidth="0.8" />
          <polygon points={`-15 5 0 ${1 - h} 15 5`} fill={roof} />
        </>
      )}
      <text y={kind === "solar" || kind === "parque" || kind === "via" ? -8 : -h - 2} textAnchor="middle" fontSize="13">{spec.icon}</text>
    </g>
  );
}
