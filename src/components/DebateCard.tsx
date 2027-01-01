import { kidText } from "../game/ages";
import { DEBATE_REPLIES } from "../game/debate";
import type { GameState, Territory } from "../types";
import { CharacterAvatar } from "./CharacterAvatar";

export function DebateCard({
  game,
  territory,
  onAnswer,
}: {
  game: GameState;
  territory: Territory;
  onAnswer: (replyId: string) => void;
}) {
  const debate = game.debate;
  if (!debate) return null;
  return (
    <article className="decision debate-card" data-testid="debate-card">
      <div className="audience-head">
        <CharacterAvatar id="citante" />
        <div>
          <p className="kicker">{game.mode === "explorador" ? "Te preguntan en público" : "Debate de control político · EN VIVO"}</p>
          <h2>{debate.citerName}</h2>
          <span className="mood-chip mood-indignado">{debate.citerRole}</span>
        </div>
      </div>
      {debate.active ? (
        <div className="choice-row wrap debate-replies">
          {DEBATE_REPLIES.map((reply) => (
            <button key={reply.id} onClick={() => onAnswer(reply.id)}>{reply.label}</button>
          ))}
        </div>
      ) : null}
      {debate.active && <p>{game.mode === "explorador" ? kidText(debate.line) : debate.line}</p>}
      <p className="fine">
        {territory.name} · ronda {Math.min(debate.round, 2)} de 2 · independientes {Math.round(debate.independentMood)}
      </p>
      <div className="challenge-bar" aria-hidden>
        <i style={{ width: `${Math.max(6, Math.min(100, debate.independentMood))}%` }} />
      </div>
      {debate.active ? null : (
        <p className={debate.result === "superado" ? "good" : "bad"}>
          {debate.result === "superado" && (game.mode === "explorador" ? "Respondiste bien. Ganas 2 decisiones." : "Debate superado · +2 Capital Político")}
          {debate.result === "desgaste" && (game.mode === "explorador" ? "La respuesta no convenció. El titular se queda con la otra voz." : "Debate con desgaste: la oposición se queda con el titular.")}
          {debate.result === "censura" && (game.mode === "explorador" ? "La conversación se salió de control. La gente lo nota." : "Moción de censura en el ambiente. El costo político ya se siente.")}
        </p>
      )}
    </article>
  );
}
