import { useMemo, useState } from "react";
import { FEATURED } from "../data";
import { cop, num } from "../format";
import type { Catalog, ChallengeMode, PlayMode, Territory } from "../types";
import { Term } from "./Term";
import { AGE_MODES } from "../game/ages";

export type CommandRole = "presidente" | "gobernador" | "alcalde";

const ROLES: { id: CommandRole; title: string; text: string }[] = [
  {
    id: "presidente",
    title: "Modo Presidente",
    text: "Gobiernas el país.",
  },
  {
    id: "gobernador",
    title: "Modo Gobernador",
    text: "Gobiernas un departamento.",
  },
  {
    id: "alcalde",
    title: "Modo Alcalde",
    text: "Gobiernas un municipio.",
  },
];

export function MandateStart({
  catalog,
  step,
  role,
  mode,
  challenge,
  challengeMode,
  onChallenge,
  onMode,
  onChallengeMode,
  onRole,
  onBackToCover,
  onBackToRole,
  onStart,
  span,
  onSpan,
}: {
  catalog: Catalog;
  step: 1 | 2;
  role: CommandRole | null;
  mode: PlayMode;
  challenge: string;
  challengeMode: ChallengeMode;
  onChallenge: (value: string) => void;
  onMode: (mode: PlayMode) => void;
  onChallengeMode: (mode: ChallengeMode) => void;
  onRole: (role: CommandRole) => void;
  onBackToCover: () => void;
  onBackToRole: () => void;
  onStart: (territory: Territory) => void;
  span: 4 | 16;
  onSpan: (span: 4 | 16) => void;
}) {
  return (
    <main className="picker mandate-start">
      <p className="step-indicator">{step === 1 ? "Paso 1 de 2: Elige tu modo" : "Paso 2 de 2: Elige tu territorio"}</p>
      {step === 1 || !role ? (
        <RoleStep mode={mode} onMode={onMode} onRole={onRole} onBack={onBackToCover} />
      ) : (
        <TerritoryStep catalog={catalog} role={role} mode={mode} challenge={challenge} challengeMode={challengeMode} span={span} onSpan={onSpan} onChallenge={onChallenge} onChallengeMode={onChallengeMode} onBack={onBackToRole} onStart={onStart} />
      )}
    </main>
  );
}

function RoleStep({
  mode,
  onMode,
  onRole,
  onBack,
}: {
  mode: PlayMode;
  onMode: (mode: PlayMode) => void;
  onRole: (role: CommandRole) => void;
  onBack: () => void;
}) {
  return (
    <>
      <h1>Elige el cargo</h1>
      <p className="fine">{mode === "explorador" ? "Elige si vas a cuidar un pueblo, un departamento o todo el país." : "Después eliges el territorio."}</p>
      <div className="role-grid">
        {ROLES.map((role) => (
          <button key={role.id} className="role-card" onClick={() => onRole(role.id)}>
            <strong>{role.title}</strong>
            <span>{mode === "explorador" ? (role.id === "presidente" ? "Cuidas todo el país." : role.id === "gobernador" ? "Cuidas un departamento." : "Cuidas un pueblo o una ciudad.") : role.text}</span>
          </button>
        ))}
      </div>
      <section className="focus-box">
        <p className="kicker">Cómo quieres jugar</p>
        <div className="mode-toggle age-toggle" role="group" aria-label="Modo por edad">
          {AGE_MODES.map((item) => (
            <button key={item.id} className={mode === item.id ? "on" : ""} onClick={() => onMode(item.id)}>
              {item.title}
            </button>
          ))}
        </div>
        <p className="fine">{AGE_MODES.find((item) => item.id === mode)?.ages}.</p>
      </section>
      <button className="ghost" onClick={onBack}>Volver a la portada</button>
    </>
  );
}

function TerritoryStep({
  catalog,
  role,
  mode,
  challenge,
  challengeMode,
  onChallenge,
  onChallengeMode,
  span,
  onSpan,
  onBack,
  onStart,
}: {
  catalog: Catalog;
  role: CommandRole;
  mode: PlayMode;
  challenge: string;
  challengeMode: ChallengeMode;
  onChallenge: (value: string) => void;
  onChallengeMode: (mode: ChallengeMode) => void;
  span: 4 | 16;
  onSpan: (span: 4 | 16) => void;
  onBack: () => void;
  onStart: (territory: Territory) => void;
}) {
  const departments = useMemo(
    () => catalog.departments.filter((d) => d.id !== "11").slice().sort((a, b) => a.name.localeCompare(b.name, "es")),
    [catalog],
  );
  const [query, setQuery] = useState("");
  const [deptFilter, setDeptFilter] = useState("");
  const [picked, setPicked] = useState<Territory | null>(role === "presidente" ? catalog.nation : null);

  const rows = useMemo(() => {
    const q = fold(query.trim());
    if (role === "gobernador") {
      return departments.filter((d) => !q || fold(d.name).includes(q) || d.id.includes(q));
    }
    if (role === "alcalde") {
      if (!deptFilter && q.length < 2) {
        return FEATURED.map((item) => catalog.territories.find((t) => t.id === item.id)).filter((t): t is Territory => Boolean(t));
      }
      return catalog.territories
        .filter((t) => !deptFilter || t.departmentId === deptFilter)
        .filter((t) => !q || fold(t.name).includes(q) || t.id.includes(q) || fold(t.departmentName).includes(q))
        .slice()
        .sort((a, b) => {
          const exactA = q.length >= 2 && fold(a.name) === q ? 1 : 0;
          const exactB = q.length >= 2 && fold(b.name) === q ? 1 : 0;
          if (exactA !== exactB) return exactB - exactA;
          if (exactA && exactB) return (b.facts.population.value ?? 0) - (a.facts.population.value ?? 0);
          return a.name.localeCompare(b.name, "es");
        });
    }
    return [];
  }, [catalog, departments, deptFilter, query, role]);

  const title = role === "presidente" ? "República de Colombia" : role === "gobernador" ? "Elige el departamento" : "Elige el municipio";

  return (
    <>
      <h1>{title}</h1>
      <p className="fine">
        {role === "presidente" && "Mandato nacional."}
        {role === "gobernador" && "Busca el departamento. Bogotá se gobierna como alcaldía."}
        {role === "alcalde" && "Busca el municipio o elige uno de la lista."}
      </p>

      {role === "presidente" && <NationCard nation={catalog.nation} />}

      {role !== "presidente" && (
        <div className="territory-tools">
          {role === "alcalde" && (
            <label>
              Departamento
              <select value={deptFilter} onChange={(e) => setDeptFilter(e.target.value)}>
                <option value="">Todos los departamentos</option>
                {catalog.departments
                  .slice()
                  .sort((a, b) => a.name.localeCompare(b.name, "es"))
                  .map((d) => (
                    <option key={d.id} value={d.id}>{d.name}</option>
                  ))}
              </select>
            </label>
          )}
          <label>
            Buscar
            <input
              className="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={role === "gobernador" ? "Buscar departamento" : "Buscar municipio"}
            />
          </label>
        </div>
      )}

      {role === "alcalde" && islandSearch(query) && catalog.departments.some((d) => d.id === "88") && (
        <button
          className={picked?.id === "88" ? "territory-row on" : "territory-row"}
          data-testid="san-andres-isla"
          onClick={() => setPicked(catalog.departments.find((d) => d.id === "88") ?? null)}
        >
          <strong>San Andrés isla</strong>
          <span>Gobernación del Archipiélago · Población de la isla 57.185 · DANE 2026 · DIVIPOLA 88001</span>
        </button>
      )}

      {role !== "presidente" && (
        <ul className="territory-list">
          {rows.slice(0, role === "alcalde" && !deptFilter ? 80 : rows.length).map((t) => (
            <li key={t.id}>
              <button className={picked?.id === t.id ? "territory-row on" : "territory-row"} onClick={() => setPicked(t)}>
                <strong>{t.name}</strong>
                <span>{profileLine(t, mode)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {role === "alcalde" && !deptFilter && query.trim().length < 2 && (
        <p className="fine">Inicio rápido. Escribe al menos dos letras o elige un departamento para ver el resto de municipios.</p>
      )}
      {role !== "presidente" && rows.length === 0 && <p>No hay territorios con ese filtro.</p>}

      {picked && role !== "presidente" && (
        <article className="picked-card">
          <p className="kicker">Territorio elegido</p>
          <strong>{role === "alcalde" && picked.id === "88" ? "San Andrés isla" : picked.name}</strong>
          <span>{role === "alcalde" && picked.id === "88" ? "Se gobierna con el Archipiélago. Providencia tiene alcaldía propia." : profileLine(picked, mode)}</span>
          {!(role === "alcalde" && picked.id === "88") && <SourceNote territory={picked} />}
          {role === "alcalde" && picked.id === "88" && <small>Población de la isla: DANE, proyecciones municipales 2026. Las finanzas abiertas de la isla están en la ficha del departamento.</small>}
        </article>
      )}

      <details className="reto-fold" data-testid="mandato-opciones">
        <summary>Opciones del mandato</summary>
        {mode !== "explorador" && (
          <section className="challenge-modes" data-testid="mandate-span">
            <p className="kicker">Duración</p>
            <div className="mode-toggle" role="group" aria-label="Duración del mandato">
              <button className={span === 4 ? "on" : ""} onClick={() => onSpan(4)}>Corto · 4 trimestres</button>
              <button className={span === 16 ? "on" : ""} onClick={() => onSpan(16)}>Cuatrienio · 16</button>
            </div>
          </section>
        )}
        <label className="reto-field" data-testid="mandate-challenge-code">
          Código de reto (opcional)
          <input value={challenge} onChange={(e) => onChallenge(e.target.value)} placeholder="RET-76147-2026" />
        </label>
        {challenge.trim() && <p className="fine">Reto comparativo activo: {challenge.trim()}.</p>}
        {mode !== "explorador" && <p className="fine glossary-line">
          {role === "presidente" ? <Term id="regla" /> : <Term id="ley617" />}
          {role === "presidente" && <Term id="pgn" />}
          {role === "alcalde" && <Term id="pdet" />}
          {role === "alcalde" && <Term id="sgp" />}
          {role !== "presidente" && <Term id="sgr" />}
          {role === "alcalde" && <Term id="secop" />}
        </p>}
        <section className="challenge-modes" data-testid="challenge-modes">
          <p className="kicker">Modo de reto</p>
          <div className="mode-toggle" role="group" aria-label="Modo de reto">
            <button className={challengeMode === "estandar" ? "on" : ""} onClick={() => onChallengeMode("estandar")}>Estándar</button>
            <button className={challengeMode === "crisis" ? "on" : ""} onClick={() => onChallengeMode("crisis")}>Crisis Inicial</button>
            <button className={challengeMode === "realista" ? "on" : ""} onClick={() => onChallengeMode("realista")}>Modo Realista</button>
          </div>
        </section>
      </details>

      <div className="choice-row mandate-go">
        <button className="ghost" onClick={onBack}>Cambiar cargo</button>
        <button className="primary" disabled={!picked} onClick={() => picked && onStart(picked)}>Iniciar mandato</button>
      </div>
    </>
  );
}

function NationCard({ nation }: { nation: Territory }) {
  const pgn = nation.facts.pgn;
  const debt = nation.facts.deudaPib;
  return (
    <article className="nation-card">
      <p className="kicker">Presidencia de la República</p>
      <h2>Colombia</h2>
      <p>32 departamentos + Bogotá D.C.</p>
      <div className="budget-grid">
        <Fact label="Población 2026" value={num(nation.facts.population.value)} note={nation.facts.population.source} status={nation.facts.population.status} />
        <Fact label="PGN 2026" value={cop(pgn?.total)} note={pgn?.source ?? "Sin dato"} status={pgn?.status ?? "faltante"} />
        <Fact label="Deuda / PIB" value={debt?.value == null ? "Sin dato" : `${debt.value}%`} note={debt?.source ?? "Sin dato"} status={debt?.status ?? "faltante"} />
      </div>
    </article>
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

function profileLine(t: Territory, mode: PlayMode) {
  const ley = t.facts.ley617;
  const pop = num(t.facts.population.value);
  const income = t.facts.oec?.ingresosTotales;
  if (mode === "explorador") {
    return [t.kind === "municipio" ? t.departmentName : "Gobernación", `Viven ${pop} personas`].join(" · ");
  }
  const parts = [
    t.kind === "municipio" ? t.departmentName : "Gobernación",
    mode === "mando" ? `Ley 617: ${ley?.categoria ?? "sin categoría"}${ley?.status === "estimado" ? " (estimado)" : ""}` : `Categoría ${ley?.categoria ?? "sin dato"}`,
    `Población ${pop}`,
  ];
  if (t.kind === "municipio") parts.push(t.pdet ? "PDET" : "No PDET");
  if (income != null) parts.push(`Ingresos ${cop(income)}`);
  if (t.kind === "departamento" && t.facts.oec?.regalias != null) parts.push(`Regalías ${cop(t.facts.oec.regalias)}`);
  return parts.join(" · ");
}

function SourceNote({ territory }: { territory: Territory }) {
  const ley = territory.facts.ley617;
  const oec = territory.facts.oec;
  return (
    <small>
      Población: {territory.facts.population.source}.
      {ley ? ` Ley 617: ${ley.source}${ley.status === "estimado" ? " · estimado" : ""}.` : ""}
      {oec ? ` Ingresos: ${oec.source}${oec.status === "estimado" ? " · estimado" : ""}.` : " Ingresos: sin ficha OEC para este territorio."}
    </small>
  );
}

function fold(value: string) {
  return value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}

function islandSearch(query: string) {
  const q = fold(query.trim());
  return q.length >= 2 && (q.includes("san andres") || q === "isla" || q === "88001" || "san andres isla".includes(q));
}
