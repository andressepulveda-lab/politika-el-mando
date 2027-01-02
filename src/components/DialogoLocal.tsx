import { useState } from "react";
import { pedirDialogo, turnoGuion, type DialogoTurno } from "../game/dialogo";

export function DialogoLocal({ pueblo, onClose }: { pueblo: string; onClose: () => void }) {
  const [turno, setTurno] = useState<DialogoTurno>(() => turnoGuion("inicio"));
  const [busy, setBusy] = useState(false);

  async function reply(next: string) {
    setBusy(true);
    const answer = await pedirDialogo(next, pueblo);
    setTurno(answer);
    setBusy(false);
  }

  return (
    <aside className="dialogo-local" data-testid="dialogo-local" role="dialog" aria-label="Conversación en el pueblo">
      <p className="kicker">Conversación</p>
      <strong>{turno.who}</strong>
      <p>{turno.text}</p>
      <div className="choice-row wrap">
        {turno.replies.map((item) => (
          <button key={item.id} disabled={busy} onClick={() => void reply(item.next)}>{item.label}</button>
        ))}
        <button className="ghost" onClick={onClose}>Cerrar</button>
      </div>
    </aside>
  );
}
