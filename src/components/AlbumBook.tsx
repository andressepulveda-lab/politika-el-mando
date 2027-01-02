import { useEffect, useMemo, useState } from "react";
import type { Catalog, Territory } from "../types";
import { albumArt, readAlbum } from "../game/album";
import { ALBUM_TOTAL, buildingAlbum, readSeen } from "../game/enganche";

export function AlbumBook({ catalog, onBack }: { catalog: Catalog; onBack: () => void }) {
  const album = useMemo(() => readAlbum(), []);
  const seen = useMemo(() => readSeen(), []);
  const buildings = useMemo(() => buildingAlbum(), []);
  const [query, setQuery] = useState("");
  const [art, setArt] = useState<Record<string, string>>({});
  const owned = Object.keys(album).length;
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
      <h1 data-testid="album-contador">{owned} de {ALBUM_TOTAL}</h1>
      <p>Lámina con 500 puntos y cuentas en regla.</p>
      <details>
        <summary>Ver más</summary>
        <p>La lámina usa el hito dibujado del municipio. Si ese dibujo no está, la ficha queda sin imagen. El dato sale de la ficha oficial, con fuente.</p>
        <p className="fine">El contador usa 1.104 porque el índice incluye San Andrés isla, que en este juego se gobierna con el departamento. El catálogo jugable tiene {catalog.territories.length} municipios.</p>
      </details>
      <ul className="album-grid building-album" data-testid="album-edificios">
        {buildings.map((item) => (
          <li key={item.id} className={item.owned ? "owned" : "silueta"}>
            <span className="album-slot album-silueta" aria-hidden>{item.owned ? "■" : ""}</span>
            <strong>{item.owned ? item.name : "Edificio sin desbloquear"}</strong>
          </li>
        ))}
      </ul>
      <label>
        Buscar municipio
        <input value={query} onChange={(e) => setQuery(e.target.value)} />
      </label>
      <ul className="album-grid">
        {visible.map((territory) => {
          const card = album[territory.id];
          const visited = Boolean(seen[territory.id]);
          const src = card ? art[territory.id] : null;
          return (
            <li key={territory.id} className={card ? "owned" : "silueta"} data-testid={`album-${territory.id}`}>
              {src ? <img src={src} alt={`Lámina dibujada de ${territory.name}`} /> : <span className="album-slot album-silueta" aria-hidden />}
              <strong>{card || visited ? territory.name : "Silueta"}</strong>
              {card && <small>{card.fact} Fuente: {card.source}</small>}
              {!card && visited && <small>Visto, todavía sin lámina.</small>}
            </li>
          );
        })}
      </ul>
      <p className="fine">Se muestran 80 municipios. Busca por nombre para ver el resto. El progreso queda en este navegador.</p>
      <button className="ghost" onClick={onBack}>Volver a la portada</button>
    </main>
  );
}
