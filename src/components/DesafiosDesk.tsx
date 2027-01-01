import { useEffect, useMemo, useState } from "react";
import {
  formatIndicador,
  indiceInicial,
  loadCatalogoDesafios,
  loadMunicipiosDesafio,
  RUTA_VIOLENCIA,
  simularCuatrienio,
  type CatalogoDesafios,
  type Desafio,
  type PaqueteDesafios,
} from "../game/desafios";

type Step = "municipio" | "problema" | "diagnostico" | "diseno" | "simula" | "caso";

export function DesafiosDesk({ onBack }: { onBack: () => void }) {
  const [catalogo, setCatalogo] = useState<CatalogoDesafios | null>(null);
  const [paquete, setPaquete] = useState<PaqueteDesafios | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("Cartago");
  const [divipola, setDivipola] = useState("76147");
  const [desafioId, setDesafioId] = useState<string | null>(null);
  const [step, setStep] = useState<Step>("municipio");
  const [picked, setPicked] = useState<string[]>([]);
  const [aliados, setAliados] = useState<string[]>([]);
  const [ano, setAno] = useState(0);

  useEffect(() => {
    Promise.all([loadCatalogoDesafios(), loadMunicipiosDesafio()])
      .then(([nextCatalogo, nextPaquete]) => {
        setCatalogo(nextCatalogo);
        setPaquete(nextPaquete);
      })
      .catch((err: Error) => setError(err.message));
  }, []);

  const municipio = paquete?.municipios[divipola] ?? null;
  const desafio = catalogo?.desafios.find((item) => item.id === desafioId) ?? null;
  const matches = useMemo(() => {
    if (!paquete) return [];
    const q = query.trim().toLowerCase();
    return Object.entries(paquete.municipios)
      .filter(([id, item]) => !q || item.nombre.toLowerCase().includes(q) || id.includes(q) || item.departamento.toLowerCase().includes(q))
      .slice(0, 12);
  }, [paquete, query]);

  if (error) return <main className="picker"><p>{error}</p><button className="ghost" onClick={onBack}>Volver</button></main>;
  if (!catalogo || !paquete) return <main className="boot">Cargando desafíos con datos reales…</main>;

  const opciones = desafio?.opciones.filter((item) => picked.includes(item.opcion)) ?? [];
  const inicio = desafio && municipio ? indiceInicial(desafio, municipio) : 50;
  const anos = simularCuatrienio(inicio, opciones, aliados.length);
  const grave = desafio?.id === "violencia_genero";

  return (
    <main className="picker desafios" data-testid="desafios">
      <p className="kicker">Desafíos de política pública</p>
      <h1>{step === "municipio" ? "Elige el municipio" : desafio?.titulo ?? "Desafío"}</h1>
      <p className="fine">Los indicadores son datos reales con fuente y año. Los costos y el índice de la simulación son del juego, no cifras oficiales.</p>

      {step === "municipio" && (
        <>
          <label>
            Buscar municipio
            <input className="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Cartago, Tutazá…" />
          </label>
          <ul className="territory-list">
            {matches.map(([id, item]) => (
              <li key={id}>
                <button className={divipola === id ? "territory-row on" : "territory-row"} onClick={() => setDivipola(id)}>
                  <strong>{item.nombre}</strong>
                  <span>{item.departamento} · {id}{id === "15839" ? " · Tutazá" : ""}{id === "15832" ? " · Tununguá, no es Tutazá" : ""}</span>
                </button>
              </li>
            ))}
          </ul>
          <button className="primary" data-testid="desafio-seguir" onClick={() => setStep("problema")}>Ver problemas de {municipio?.nombre}</button>
        </>
      )}

      {step === "problema" && municipio && (
        <>
          <p>{municipio.nombre}, {municipio.departamento}. Código {divipola}.</p>
          <div className="challenge-grid">
            {catalogo.desafios.map((item) => (
              <button key={item.id} className="role-card" data-testid={`desafio-${item.id}`} onClick={() => { setDesafioId(item.id); setPicked([]); setAliados([]); setAno(0); setStep("diagnostico"); }}>
                <strong>{item.titulo}</strong>
                <span>{item.id === "violencia_genero" ? "Tema sensible. Sin humor. Incluye la ruta de atención." : item.problema}</span>
              </button>
            ))}
          </div>
        </>
      )}

      {step === "diagnostico" && desafio && municipio && paquete && (
        <Diagnostico desafio={desafio} municipio={municipio} paquete={paquete} grave={grave} onNext={() => setStep("diseno")} />
      )}

      {step === "diseno" && desafio && (
        <>
          <p>Elige hasta 3 políticas, mira el costo estimado y suma aliados.</p>
          {desafio.opciones.map((opcion) => {
            const on = picked.includes(opcion.opcion);
            return (
              <button key={opcion.opcion} className={on ? "territory-row on" : "territory-row"} onClick={() => setPicked((current) => on ? current.filter((item) => item !== opcion.opcion) : current.length >= 3 ? current : [...current, opcion.opcion])}>
                <strong>{opcion.opcion}</strong>
                <span>{opcion.descripcion}</span>
                <span>Costo estimado del juego: {money(opcion.costo_estimado_cop.min)} a {money(opcion.costo_estimado_cop.max)}. {opcion.costo_estimado_cop.nota}</span>
              </button>
            );
          })}
          <p className="kicker">Aliados</p>
          <div className="choice-row wrap">
            {desafio.actores.map((actor) => (
              <button key={actor} className={aliados.includes(actor) ? "on" : ""} onClick={() => setAliados((current) => current.includes(actor) ? current.filter((item) => item !== actor) : current.length >= 3 ? current : [...current, actor])}>{actor}</button>
            ))}
          </div>
          <p className="fine">{desafio.marco_legal.join(" · ")}</p>
          <button className="primary" data-testid="desafio-simular" disabled={!picked.length} onClick={() => { setAno(0); setStep("simula"); }}>Simular 4 años</button>
        </>
      )}

      {step === "simula" && desafio && municipio && (
        <>
          <p data-testid="desafio-indice">Índice del juego: empieza en {inicio}. No es el indicador oficial.</p>
          <div className="desafio-mapa" aria-label="Resultado visible por año">
            {anos.map((item, index) => (
              <button key={item.ano} className={index <= ano ? "on" : ""} style={{ height: `${48 + item.indice * 1.4}px` }} onClick={() => setAno(index)}>
                <span>Año {item.ano}</span>
                <strong>{item.indice}</strong>
              </button>
            ))}
          </div>
          <div className="desafio-barrios" aria-label="Sectores del municipio en la simulación">
            {["Centro", "Orilla", "Ladera", "Vereda"].map((barrio, index) => {
              const nivel = Math.max(12, (anos[ano]?.indice ?? inicio) - index * 6);
              return <i key={barrio} style={{ height: `${nivel}px` }}><span>{barrio}</span></i>;
            })}
          </div>
          <p>{anos[ano]?.nota}</p>
          <div className="choice-row">
            <button className="ghost" disabled={ano === 0} onClick={() => setAno((value) => Math.max(0, value - 1))}>Año anterior</button>
            {ano < 3 ? (
              <button className="primary" data-testid="desafio-ano" onClick={() => setAno((value) => value + 1)}>Ver año {ano + 2}</button>
            ) : (
              <button className="primary" data-testid="desafio-caso" onClick={() => setStep("caso")}>Comparar con un caso real</button>
            )}
          </div>
        </>
      )}

      {step === "caso" && desafio && (
        <>
          {desafio.casos_exito.map((caso) => (
            <article key={caso.caso} className="factcard">
              <p className="kicker">{caso.lugar}</p>
              <strong>{caso.caso}</strong>
              <p>{caso.resultado}</p>
              <a href={caso.url} target="_blank" rel="noreferrer">Fuente del caso</a>
            </article>
          ))}
          <p className="fine">Tu simulación terminó en {anos[3]?.indice}. El caso real no se copia: sirve para comparar qué se hizo y con qué evidencia.</p>
          {grave && <Ruta />}
          <button className="primary" onClick={() => setStep("problema")}>Otro desafío de este municipio</button>
        </>
      )}

      <button className="ghost" onClick={() => step === "municipio" ? onBack() : setStep(step === "problema" ? "municipio" : step === "diagnostico" ? "problema" : step === "diseno" ? "diagnostico" : step === "simula" ? "diseno" : "simula")}>Atrás</button>
    </main>
  );
}

function Diagnostico({ desafio, municipio, paquete, grave, onNext }: { desafio: Desafio; municipio: PaqueteDesafios["municipios"][string]; paquete: PaqueteDesafios; grave: boolean; onNext: () => void }) {
  return (
    <>
      <p>{desafio.problema}</p>
      {grave && <Ruta />}
      {desafio.nota_indicadores && <p className="fine">{desafio.nota_indicadores}</p>}
      {!desafio.indicadores.length && <p className="fine">Este desafío no tiene indicador municipal en el paquete. No se inventa una cifra.</p>}
      <ul className="indicator-list" data-testid="desafio-diagnostico">
        {desafio.indicadores.map((key) => {
          const meta = paquete.meta[key];
          const value = municipio[key];
          return (
            <li key={key}>
              <strong>{meta?.nombre ?? key}</strong>
              <span>{formatIndicador(value, meta?.unidad ?? "")}</span>
              <small>{meta ? `${meta.fuente}. Año ${meta.anio ?? "sin año"}.` : "Sin ficha de fuente."}{value == null ? " El vacío no se rellenó." : ""}</small>
            </li>
          );
        })}
      </ul>
      <button className="primary" data-testid="desafio-disenar" onClick={onNext}>Diseñar la política</button>
    </>
  );
}

function Ruta() {
  return (
    <aside className="ruta-violencia" data-testid="ruta-155">
      <p className="kicker">Ruta de atención</p>
      <strong>Línea 155</strong>
      <ul>{RUTA_VIOLENCIA.map((line) => <li key={line}>{line}</li>)}</ul>
    </aside>
  );
}

function money(value: number) {
  if (value >= 1_000_000) return `$${(value / 1_000_000).toLocaleString("es-CO", { maximumFractionDigits: 0 })} millones`;
  return `$${value.toLocaleString("es-CO")}`;
}
