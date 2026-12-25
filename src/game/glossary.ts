export const GLOSSARY = {
  ley617: {
    label: "Ley 617",
    text: "Es el tope legal al gasto de funcionamiento. Si lo pasas, se debilitan tus finanzas y el control sobre tu mandato.",
  },
  sgp: {
    label: "SGP",
    text: "Es la plata que la Nación gira para educación, salud y agua. Tiene destinación específica: no sirve para cualquier gasto.",
  },
  sgr: {
    label: "SGR / Regalías",
    text: "Son recursos de la explotación de recursos naturales. Se usan en inversión, no como caja libre de funcionamiento.",
  },
  secop: {
    label: "SECOP II",
    text: "Es la plataforma pública de contratos. Un método más transparente baja el riesgo de hallazgos de los órganos de control.",
  },
  pdet: {
    label: "PDET",
    text: "Son municipios priorizados por el Acuerdo de Paz. Suelen tener más alertas y reglas especiales de inversión.",
  },
  capital: {
    label: "Capital Político",
    text: "Son tus puntos de acción del trimestre. Cada audiencia, obra o respuesta a medios gasta 1. Si se acaban, igual puedes avanzar el trimestre.",
  },
  hemiciclo: {
    label: "Hemiciclo",
    text: "Es la sala donde el concejo, la asamblea o el Congreso vota. Sin mayoría, el proyecto no pasa.",
  },
  irca: {
    label: "IRCA",
    text: "Mide el riesgo de la calidad del agua. Un valor alto significa agua peligrosa y más presión de tutelas.",
  },
  mdm: {
    label: "MDM",
    text: "Es la medición de desempeño municipal del DNP. Resume qué tan bien administra el municipio.",
  },
} as const;

export type GlossaryId = keyof typeof GLOSSARY;
