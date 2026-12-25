export const GLOSSARY = {
  ley617: {
    label: "Ley 617",
    text: "Es el tope legal al gasto de funcionamiento. Si lo pasas, se debilitan tus finanzas y el control sobre tu mandato.",
  },
  regla: {
    label: "Regla Fiscal",
    text: "En la Nación el control no es la Ley 617. El HUD muestra el déficit como porcentaje del PIB. La meta de este mandato es quedar por debajo de 5.1%. La cifra de arranque es un estimado de juego: el catálogo oficial trae el PGN y la deuda, no una serie de déficit.",
  },
  pgn: {
    label: "PGN",
    text: "Es el Presupuesto General de la Nación. El Congreso lo tramita y la Presidencia lo ejecuta. Funcionamiento, deuda e inversión no son la misma caja.",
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
    text: "Son tus puntos de acción del trimestre. Cada audiencia, obra o respuesta a medios gasta 1. Si se acaban, igual puedes cerrar el trimestre.",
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
  fonset: {
    label: "FONSET",
    text: "Es el Fondo de Seguridad Territorial. La Ley 418 de 1997 destina a este fondo el 5% de los contratos de obra pública, para seguridad y convivencia.",
  },
  consejo: {
    label: "Consejo de seguridad",
    text: "Es la mesa donde el mandatario pide apoyo a la Policía, al Ejército o a la Nación. Pedir fuerza gasta Capital Político y depende de esa relación.",
  },
  art315: {
    label: "Art. 315",
    text: "La Constitución dice que el alcalde es la primera autoridad de policía del municipio. Por eso dirige el orden público local, con la Policía Nacional.",
  },
  art303: {
    label: "Art. 303",
    text: "El gobernador es agente del Presidente para el orden público. Coordina el departamento y puede pedir refuerzos, pero no reemplaza a la Fuerza Pública.",
  },
  art189: {
    label: "Art. 189",
    text: "El Presidente es el comandante supremo de las Fuerzas Armadas. Decide el empleo de la fuerza y responde por el orden público en todo el país.",
  },
  ley142: {
    label: "Ley 142",
    text: "La Ley 142 de 1994 regula los servicios públicos. La empresa debe cobrar una tarifa que cubra el servicio, y el municipio vigila que el agua llegue bien.",
  },
  fsri: {
    label: "FSRI",
    text: "Es el Fondo de Solidaridad y Redistribución de Ingresos. Los estratos altos y el comercio aportan, y con eso se subsidia a los estratos 1, 2 y 3 hasta el tope legal.",
  },
  sspd: {
    label: "SSPD",
    text: "La Superintendencia de Servicios Públicos vigila a las empresas. Si hay déficit largo o agua en riesgo, puede alertar e incluso intervenir la empresa.",
  },
  pda: {
    label: "PDA",
    text: "El Plan Departamental de Aguas junta plata de la gobernación, los municipios y la Nación para acueductos, alcantarillado y plantas, sobre todo rurales.",
  },
  foes: {
    label: "FOES",
    text: "Es un fondo nacional que ayuda a pagar la energía en zonas difíciles. Junto con la opción tarifaria, alivia el recibo, pero sale del presupuesto de la Nación.",
  },
} as const;

export type GlossaryId = keyof typeof GLOSSARY;
