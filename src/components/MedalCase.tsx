import { MEDALS } from "../game/content";

export function MedalCase({ medals }: { medals: string[] }) {
  const earnedCount = MEDALS.filter((medal) => medals.includes(medal.id)).length;
  return (
    <section className="medal-case" data-testid="medal-case">
      <header className="panel-head">
        <div>
          <p className="kicker">Vitrina del mandato</p>
          <h2>Medallas {earnedCount}/{MEDALS.length}</h2>
        </div>
      </header>
      <ul>
        {MEDALS.map((medal) => {
          const earned = medals.includes(medal.id);
          return (
            <li key={medal.id} className={earned ? "earned" : ""}>
              <strong>{earned ? "🏅" : "○"} {medal.name}</strong>
              <span>{medal.detail}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
