import { useMemo, useState } from "react";
import type { Catalog } from "../types";

export function ClassroomDesk({ catalog, onBack }: { catalog: Catalog; onBack: () => void }) {
  const [query, setQuery] = useState("Cartago");
  const [seed] = useState(() => Math.floor(100000 + Math.random() * 900000));
  const town = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase("es");
    return catalog.territories.find((item) => item.name.toLocaleLowerCase("es") === needle)
      ?? catalog.territories.find((item) => item.name.toLocaleLowerCase("es").startsWith(needle))
      ?? catalog.territories.find((item) => item.name.toLocaleLowerCase("es").includes(needle))
      ?? catalog.territories[0];
  }, [catalog, query]);
  const code = classroomCode(town.id, seed);
  return (
    <main className="picker">
      <p className="kicker">Modo aula</p>
      <h1>Una partida para el salón</h1>
      <p>El profesor crea un código. El grupo juega las mismas crisis. No se piden nombres, cuentas ni datos de estudiantes.</p>
      <label>
        Municipio de práctica
        <input value={query} onChange={(event) => setQuery(event.target.value)} />
      </label>
      <p>Código: <strong>{code}</strong></p>
      <p className="fine">{town.name}, {town.departmentName}. Cada estudiante pega el código en “Jugar con código”.</p>
      <div className="choice-row">
        <button className="primary" onClick={() => downloadClassGuide(code, town.name)}>Descargar guía de clase</button>
        <button className="ghost" onClick={onBack}>Volver a la portada</button>
      </div>
    </main>
  );
}

export function classroomCode(territoryId: string, seed: number) {
  return `AULA-${territoryId}-${seed}`;
}

export function friendCode(territoryId: string, seed: number) {
  return `AMIGO-${territoryId}-${seed}`;
}

export function parsePlayCode(code: string) {
  const match = code.trim().toUpperCase().match(/^(AULA|AMIGO|DIARIO)-([A-Z0-9]+)-(\d+)$/);
  if (!match) return null;
  return { kind: match[1], territoryId: match[2], seed: Number(match[3]) };
}

export function downloadClassGuide(code: string, territoryName: string) {
  const html = `<!doctype html>
<html lang="es-CO"><head><meta charset="utf-8"><title>Guía de clase · Polítika</title>
<style>
  body { font-family: Georgia, serif; max-width: 720px; margin: 32px auto; color: #1a1208; }
  h1 { font-size: 28px; }
  li { margin: 8px 0; }
</style></head><body>
<p>Competencias ciudadanas · guía para imprimir</p>
<h1>Polítika: El Mando</h1>
<p>Código de partida: <strong>${code}</strong></p>
<p>Territorio de práctica: ${territoryName}. El código hace que el grupo juegue las mismas crisis. No pide nombres, cuentas ni datos de estudiantes.</p>
<h2>Para el profesor</h2>
<ol>
<li>Escriba el código en el tablero. Cada estudiante lo pega en “Jugar con código”.</li>
<li>Jueguen un trimestre. Pidan que expliquen una decisión con sus palabras.</li>
<li>Comparen resultados con el texto que cada quien copia. No recoja datos personales.</li>
</ol>
<h2>Competencias</h2>
<ul>
<li>Convivencia: escuchar a quien pide agua, parque o escuela.</li>
<li>Participación: una decisión pública tiene consecuencias para otros.</li>
<li>Cuidado de lo público: la plata del municipio no es de una sola persona.</li>
<li>Pensamiento crítico: un rumor no es un dato. Hay que mirar la fuente.</li>
</ul>
<p>Las cifras reales del juego llevan fuente y fecha. Lo estimado o ficticio va marcado. Una decisión tramposa puede verse rápida y después sale cara.</p>
</body></html>`;
  const blob = new Blob([html], { type: "text/html" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `guia-clase-${code}.html`;
  link.click();
  URL.revokeObjectURL(link.href);
}
