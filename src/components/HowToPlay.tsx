import { useState } from "react";

const STEPS = [
  {
    title: "Tu mandato: 4 años, 16 trimestres",
    body: "Cuida tres barras. Si llegan fuertes a la rendición de cuentas, el mandato se sostiene. Si se caen, cierras el cuatrienio débil.",
  },
  {
    title: "Qué haces en cada trimestre",
    body: "Cada turno tienes Capital Político, tus puntos de acción, y un presupuesto. Con eso decides en el despacho, lanzas obras y llevas proyectos a votación.",
  },
  {
    title: "Avanza el trimestre y mira el impacto",
    body: "Cuando termines las decisiones, pulsa Avanzar trimestre. El territorio, los medios y, cada año, la portada del periódico muestran el efecto.",
  },
];

export function HowToPlay({ onClose }: { onClose: () => void }) {
  const [step, setStep] = useState(0);
  const last = step === STEPS.length - 1;
  const current = STEPS[step];
  return (
    <div className="howto-backdrop" role="dialog" aria-modal="true" aria-labelledby="howto-title">
      <article className="howto">
        <p className="kicker">¿Cómo se juega? · {step + 1} de 3</p>
        <h2 id="howto-title">{current.title}</h2>
        <p>{current.body}</p>
        {step === 0 && (
          <div className="howto-visual">
            <div className="howto-bar"><strong>Aprobación ciudadana</strong><span>Qué tan contenta está la gente con tu gobierno.</span></div>
            <div className="howto-bar"><strong>Finanzas / Presupuesto</strong><span>La caja y el tope legal de gasto. Sin plata, no hay obras.</span></div>
            <div className="howto-bar"><strong>Estabilidad / Orden</strong><span>Seguridad y confianza. Si cae, llegan paros y crisis.</span></div>
          </div>
        )}
        {step === 1 && (
          <div className="howto-visual">
            <div className="howto-step"><strong>1. Despacho y Crisis</strong><span>Responde audiencias y emergencias.</span></div>
            <div className="howto-step"><strong>2. Obras y Contratos</strong><span>Lanza un proyecto y míralo construirse en el territorio.</span></div>
            <div className="howto-step"><strong>3. Votación</strong><span>Lleva reformas al concejo, la asamblea o el Congreso.</span></div>
            <div className="howto-step"><strong>Seguridad y servicios</strong><span>En esas pestañas mueves el pie de fuerza, el FONSET, las tarifas y los subsidios.</span></div>
          </div>
        )}
        {step === 2 && (
          <div className="howto-visual">
            <div className="howto-step"><strong>Diorama y mapa</strong><span>Ves obras, alertas y el estado del territorio.</span></div>
            <div className="howto-step"><strong>Medios y redes</strong><span>Los titulares reaccionan a lo que decidiste.</span></div>
            <div className="howto-step"><strong>Portada del año</strong><span>Cada cuatro trimestres aparece el periódico del mandato.</span></div>
          </div>
        )}
        <div className="howto-dots" aria-hidden>
          {STEPS.map((item, index) => (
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
