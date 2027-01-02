import type { GameState } from "../types";
import { kidText } from "../game/ages";

const TONE: Record<string, string> = {
  aplauso: "Aplauso",
  reclamo: "Reclamo",
  debate: "Debate",
  viral: "Viral",
};

export function QuarterChallenge({ game }: { game: GameState }) {
  const challenge = game.challenge;
  if (!challenge) return null;
  const width = Math.max(6, Math.min(100, challenge.progress));
  return (
    <article className="challenge-card" data-testid="quarter-challenge">
      <div className="challenge-head">
        <p className="kicker">{challenge.title}</p>
        <strong>{challenge.claimed ? "Cumplido" : challenge.done ? "Listo para cobrar" : `${challenge.progress}%`}</strong>
      </div>
      <div className="challenge-bar" aria-hidden>
        <i style={{ width: `${width}%` }} />
      </div>
      <details>
        <summary>Ver más</summary>
        <p>{game.mode === "explorador" ? kidText(challenge.detail) : challenge.detail}</p>
        <p className="fine">{challenge.claimed ? `Premio entregado: ${game.mode === "explorador" ? kidText(challenge.reward) : challenge.reward}.` : `Premio: ${game.mode === "explorador" ? kidText(challenge.reward) : challenge.reward}.`}</p>
      </details>
    </article>
  );
}

export function StreetFeed({ game }: { game: GameState }) {
  const posts = (game.feed ?? []).slice(0, 6);
  return (
    <section className="street-feed" data-testid="street-feed" aria-label="La calle y redes">
      <header className="panel-head">
        <div>
          <p className="kicker">En vivo</p>
          <h2>La Calle y Redes</h2>
        </div>
        <span className="live-badge">EN VIVO</span>
      </header>
      <ol>
        {posts.map((post, index) => (
          <li key={post.id} className={`street-post tone-${post.tone} ${index === 0 ? "fresh" : ""}`}>
            <div>
              <strong>{post.outlet}</strong>
              <span>{post.handle}</span>
            </div>
            <em>{TONE[post.tone] ?? "Calle"}</em>
            <p>{post.text}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
