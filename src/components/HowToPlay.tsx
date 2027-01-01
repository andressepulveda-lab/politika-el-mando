import { useState } from "react";

const STEPS = [
  {
    title: "Tu mandato: 4 años, 16 trimestres",
    body: "Cuida Aprobación, Caja, Orden, Capital Político, el tope fiscal del cargo y Riesgos. En alcaldía y gobernación ese tope es la Ley 617; en la Presidencia es la regla fiscal.",
  },
  {
    title: "Qué haces en cada trimestre",
    body: "Cada turno tienes Capital Político, tus puntos de acción, y un presupuesto. Con eso decides en el despacho, lanzas obras y llevas proyectos a votación.",
  },
  {
    title: "Avanza el trimestre y mira el impacto",
    body: "Cuando termines las decisiones, pulsa Cerrar Trimestre. El territorio, los medios y, cada año, la portada del periódico muestran el efecto.",
  },
];

export function HowToPlay({ onClose, child = false }: { onClose: () => void; child?: boolean }) {
  const steps = child ? [
    { title: "Vas a cuidar un lugar por 4 años", body: "Mira si la gente está contenta, si hay plata y si el pueblo está en orden. El cóndor te dice la misión." },
    { title: "Escucha y decide", body: "Alguien te cuenta un problema. Elige una respuesta. Luego puedes arreglar el parque, la escuela o el agua." },
    { title: "Cierra el turno", body: "Cuando termines, cierra el trimestre y mira qué cambió en la plaza." },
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
            <div className="howto-bar"><strong>Aprobación</strong><span>Qué tan contenta está la gente con tu gobierno.</span></div>
            <div className="howto-bar"><strong>Caja</strong><span>La plata disponible. Sin caja, no hay obras ni refuerzos.</span></div>
            <div className="howto-bar"><strong>Orden, Capital, Ley 617 y Riesgos</strong><span>El resto de la barra superior. El pie de página ya no repite estos números.</span></div>
          </div>
        )}
        {step === 1 && !child && (
          <div className="howto-visual">
            <div className="howto-step"><strong>Despacho</strong><span>Mira el territorio, la crisis y las audiencias.</span></div>
            <div className="howto-step"><strong>Obras y SECOP</strong><span>Lanza un proyecto y revisa la contratación.</span></div>
            <div className="howto-step"><strong>Política</strong><span>Ahí están la votación, las reformas, los medios y el pasaporte.</span></div>
            <div className="howto-step"><strong>Cerrar Trimestre</strong><span>El botón dorado de abajo cierra el turno cuando el checklist está listo.</span></div>
          </div>
        )}
        {step === 2 && !child && (
          <div className="howto-visual">
            <div className="howto-step"><strong>Diorama y mapa</strong><span>Ves obras, alertas y el estado del territorio.</span></div>
            <div className="howto-step"><strong>Medios y redes</strong><span>Los titulares reaccionan a lo que decidiste.</span></div>
            <div className="howto-step"><strong>Portada del año</strong><span>Cada cuatro trimestres aparece el periódico del mandato.</span></div>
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
