import { useEffect, useMemo, useState } from "react";
import type { Catalog, Territory } from "../types";
import { albumArt, readAlbum } from "../game/album";

export function AlbumBook({ catalog, onBack }: { catalog: Catalog; onBack: () => void }) {
  const album = useMemo(() => readAlbum(), []);
  const [query, setQuery] = useState("");
  const [art, setArt] = useState<Record<string, string>>({});
  const owned = Object.keys(album).length;
  const total = catalog.territories.length;
  const rows = catalog.territories
    .filter((item) => !query || item.name.toLocaleLowerCase("es").includes(query.toLocaleLowerCase("es")))
    .slice()
    .sort((a, b) => a.name.localeCompare(b.name, "es"));
  const visible = rows.slice(0, 80);

  useEffect(() => {
    let cancel = false;
    const ownedRows = visible.filter((territory) => album[territory.id]);
    void Promise.all(ownedRows.map(async (territory: Territory) => [territory.id, await albumArt(territory)] as const)).then((pairs) => {
      if (!cancel) setArt(Object.fromEntries(pairs.filter((pair): pair is readonly [string, string] => Boolean(pair[1]))));
    });
    return () => {
      cancel = true;
    };
  }, [album, query, catalog]);

  return (
    <main className="picker album-screen">
      <p className="kicker">Álbum de municipios</p>
      <h1>{owned} de {total} láminas</h1>
      <p>Ganas la lámina si cierras el mandato con puntaje de al menos 500, caja en orden y las cuentas del cargo en regla. La lámina usa el hito dibujado del municipio. Si ese dibujo no está, la ficha queda sin imagen. El dato sale de la ficha oficial, con fuente.</p>
      <p className="fine">El catálogo jugable tiene {total} municipios. El índice de plazas registra 1.104 fichas porque incluye San Andrés isla, que en este juego se gobierna con el departamento.</p>
      <label>
        Buscar municipio
        <input value={query} onChange={(e) => setQuery(e.target.value)} />
      </label>
      <ul className="album-grid">
        {visible.map((territory) => {
          const card = album[territory.id];
          const src = card ? art[territory.id] : null;
          return (
            <li key={territory.id} className={card ? "owned" : ""}>
              {src ? <img src={src} alt={`Lámina dibujada de ${territory.name}`} /> : <span className="album-slot">{card ? "★" : "?"}</span>}
              <strong>{card ? territory.name : "Sin lámina"}</strong>
              {card && <small>{card.fact} Fuente: {card.source}</small>}
            </li>
          );
        })}
      </ul>
      <p className="fine">Se muestran 80 municipios. Busca por nombre para ver el resto. El progreso queda en este navegador.</p>
      <button className="ghost" onClick={onBack}>Volver a la portada</button>
    </main>
  );
}
