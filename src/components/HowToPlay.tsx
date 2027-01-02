import { useState } from "react";

const STEPS = [
  { title: "1 · Cuida el mandato", body: "Aprobación, caja y orden." },
  { title: "2 · Decide y construye", body: "Tarjeta, obra y voto." },
  { title: "3 · Cierra el trimestre", body: "Mira el efecto." },
];

export function HowToPlay({ onClose, child = false }: { onClose: () => void; child?: boolean }) {
  const steps = child ? [
    { title: "1 · Cuida el pueblo", body: "Gente, plata y orden." },
    { title: "2 · Escucha y decide", body: "Elige una respuesta." },
    { title: "3 · Cierra el turno", body: "Mira la plaza." },
  ] : STEPS;
  const [step, setStep] = useState(0);
  const last = step === steps.length - 1;
  const current = steps[step];
  return (
    <div className="howto-backdrop" role="dialog" aria-modal="true" aria-labelledby="howto-title">
      <article className="howto">
        <p className="kicker">¿Cómo se juega? · {step + 1} de 3</p>
        <h2 id="howto-title">{current.title}</h2>
        <p>{current.body}</p>
        {step === 0 && !child && (
          <div className="howto-visual">
            <div className="howto-bar"><strong>1 · Aprobación</strong><span>Gente contenta</span></div>
            <div className="howto-bar"><strong>2 · Caja</strong><span>Plata de obras</span></div>
            <div className="howto-bar"><strong>3 · Tope</strong><span>Cuentas en regla</span></div>
          </div>
        )}
        {step === 1 && !child && (
          <div className="howto-visual">
            <div className="howto-step"><strong>1 · Despacho</strong><span>Crisis y audiencias</span></div>
            <div className="howto-step"><strong>2 · Obras</strong><span>Proyecto y contrato</span></div>
            <div className="howto-step"><strong>3 · Política</strong><span>Voto y medios</span></div>
            <div className="howto-step"><strong>4 · Cerrar</strong><span>Botón dorado</span></div>
          </div>
        )}
        {step === 2 && !child && (
          <div className="howto-visual">
            <div className="howto-step"><strong>1 · Mapa</strong><span>Obras y alertas</span></div>
            <div className="howto-step"><strong>2 · Medios</strong><span>Titulares del turno</span></div>
            <div className="howto-step"><strong>3 · Portada</strong><span>Cada año</span></div>
          </div>
        )}
        <div className="howto-dots" aria-hidden>
          {steps.map((item, index) => (
            <i key={item.title} className={index === step ? "on" : ""} />
          ))}
        </div>
        <div className="choice-row">
          <button className="ghost" onClick={onClose}>Saltar</button>
          {!last && <button className="primary" onClick={() => setStep((value) => value + 1)}>Siguiente</button>}
          {last && <button className="primary" onClick={onClose}>Empezar mi primer turno</button>}
        </div>
      </article>
    </div>
  );
}
