import { useMemo, useState } from "react";
import type { Catalog } from "../types";
import { readAlbum } from "../game/album";

export function AlbumBook({ catalog, onBack }: { catalog: Catalog; onBack: () => void }) {
  const album = useMemo(() => readAlbum(), []);
  const [query, setQuery] = useState("");
  const owned = Object.keys(album).length;
  const total = catalog.territories.length;
  const rows = catalog.territories
    .filter((item) => !query || item.name.toLocaleLowerCase("es").includes(query.toLocaleLowerCase("es")))
    .slice()
    .sort((a, b) => a.name.localeCompare(b.name, "es"));

  return (
    <main className="picker album-screen">
      <p className="kicker">Álbum de municipios</p>
      <h1>{owned} de {total} láminas</h1>
      <p>Ganas la lámina si cierras el mandato con puntaje de al menos 500, caja en orden y las cuentas del cargo en regla. La foto es la plaza ya verificada cuando existe. El dato sale de la ficha oficial, con fuente.</p>
      <p className="fine">El catálogo jugable tiene {total} municipios. El índice de plazas registra 1.104 fichas porque incluye San Andrés isla, que en este juego se gobierna con el departamento.</p>
      <label>
        Buscar municipio
        <input value={query} onChange={(e) => setQuery(e.target.value)} />
      </label>
      <ul className="album-grid">
        {rows.slice(0, 80).map((territory) => {
          const card = album[territory.id];
          return (
            <li key={territory.id} className={card ? "owned" : ""}>
              {card?.photo ? <img src={card.photo} alt="" /> : <span className="album-slot">{card ? "★" : "?"}</span>}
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
