import type { PlayMode } from "../types";

export const AGE_MODES: { id: PlayMode; title: string; ages: string; text: string }[] = [
  {
    id: "explorador",
    title: "Explorador",
    ages: "8 a 12 años",
    text: "Misiones cortas, dibujos y un guía. Arreglas el parque, llevas agua a la vereda y ves qué pasa si decides mal.",
  },
  {
    id: "ciudadano",
    title: "Ciudadano",
    ages: "Jóvenes y público general",
    text: "El mismo mandato, con menos siglas y una explicación corta de cada decisión.",
  },
  {
    id: "mando",
    title: "Mando",
    ages: "Adultos y funcionarios",
    text: "El juego completo: caja, contratación, voto, crisis y reglas del cargo.",
  },
];

export function modeLabel(mode: PlayMode) {
  if (mode === "explorador") return "Explorador";
  if (mode === "ciudadano") return "Ciudadano";
  return "Mando";
}

export function plain(mode: PlayMode, full: string, simple: string, child?: string) {
  if (mode === "explorador") return child ?? simple;
  if (mode === "ciudadano") return simple;
  return full;
}

export function missionFor(indicators: { agua: number; educacion: number; vias: number }) {
  if (indicators.agua < 62) return { icon: "💧", title: "Lleva agua a la vereda", work: "acueducto", detail: "Hay casas sin agua segura. Elige el acueducto y confirma la obra." };
  if (indicators.vias < 58) return { icon: "🛣️", title: "Arregla el camino de la vereda", work: "placa", detail: "El camino está en mal estado. Arreglarlo ayuda a que la gente pase." };
  if (indicators.educacion < 62) return { icon: "🏫", title: "Mejora la escuela", work: "colegio", detail: "La sede educativa necesita arreglo para que los niños estudien mejor." };
  return { icon: "🌳", title: "Arregla el parque", work: "parque", detail: "El parque es de todos. Si lo cuidas, la gente se encuentra ahí." };
}

export const WORK_KID: Record<string, { icon: string; name: string }> = {
  acueducto: { icon: "💧", name: "Llevar agua" },
  placa: { icon: "🛣️", name: "Arreglar el camino" },
  hospital: { icon: "🏥", name: "Arreglar el puesto de salud" },
  colegio: { icon: "🏫", name: "Mejorar la escuela" },
  solar: { icon: "☀️", name: "Poner paneles de sol" },
  camaras: { icon: "💡", name: "Poner luces" },
  ptar: { icon: "🌊", name: "Limpiar el agua usada" },
  parque: { icon: "🌳", name: "Arreglar el parque" },
  cai: { icon: "🚓", name: "Cuidar el barrio" },
  mercado: { icon: "🧺", name: "Arreglar la plaza de mercado" },
};

export function kidText(text: string) {
  return text
    .replaceAll("Capital Político", "decisiones")
    .replaceAll("capital político", "decisiones")
    .replaceAll("Ley 617", "cuentas en orden")
    .replaceAll("Ley 388", "reglas del suelo")
    .replaceAll("Ley 142", "reglas del agua y la luz")
    .replaceAll("regla fiscal", "cuentas en orden")
    .replaceAll("SECOP II", "lista de obras")
    .replaceAll("SECOP", "obras")
    .replaceAll("Aprobación", "gente contenta")
    .replaceAll("Caja quieta", "Cuidar la plata")
    .replaceAll("Caja", "plata")
    .replaceAll("Pliego limpio", "Papeles en orden")
    .replaceAll("Si licitas", "Si abres un concurso")
    .replaceAll("licitas", "abres un concurso")
    .replaceAll("Licita", "Abre")
    .replaceAll("licitación pública", "concurso abierto")
    .replaceAll("Licitación pública", "Concurso abierto")
    .replaceAll("contratación directa", "atajo rápido")
    .replaceAll("Contratación directa", "Atajo rápido")
    .replaceAll("Capital", "decisiones")
    .replaceAll("SGP propósito general", "plata del pueblo")
    .replaceAll("SGP educación", "plata de la escuela")
    .replaceAll("SGP salud", "plata de la salud")
    .replaceAll("SGP agua potable", "plata del agua")
    .replaceAll("SGP", "plata del pueblo")
    .replaceAll("ICLD", "plata de libre uso")
    .replaceAll("FONSET", "plata para cuidar el pueblo")
    .replaceAll("FSRI", "fondo del agua")
    .replaceAll("Findeter", "un préstamo")
    .replaceAll("POT/PBOT/EOT", "plan del suelo")
    .replaceAll("POT", "plan del suelo")
    .replaceAll("MDM", "medida de desarrollo")
    .replaceAll("E.S.P.", "la empresa de servicios")
    .replaceAll("SSPD", "el vigilante de los servicios")
    .replaceAll("IRCA", "la calidad del agua")
    .replaceAll("PAE", "el almuerzo escolar")
    .replaceAll("CAI", "el puesto de policía")
    .replaceAll("Placa huella en vía terciaria", "el camino de la vereda")
    .replaceAll("Vías terciarias", "Caminos de la vereda")
    .replaceAll("VÍAS TERCIARIAS", "CAMINOS DE LA VEREDA")
    .replaceAll("vía terciaria", "camino de la vereda")
    .replaceAll("vías terciarias", "caminos de la vereda")
    .replaceAll("PTAR", "planta de agua")
    .replaceAll("trimestre", "turno")
    .replaceAll("Trimestre", "Turno")
    .replaceAll("funcionamiento", "gastos del despacho")
    .replaceAll("caja", "plata");
}

export function kidFund(label: string) {
  return kidText(label);
}

export const CABINET_LINES: Record<string, string> = {
  hacienda: "Si la plata no alcanza, el tinto del despacho también se enfría.",
  concejo: "Aquí se vota. El que grita más no siempre tiene la razón.",
  jac: "La junta ya barrió la cancha. Falta que llegue el arreglo.",
  prensa: "Si no cuentas qué pasó, el rumor cuenta otra historia.",
  gremio: "El café se vende mejor cuando el camino no tiene huecos.",
  enlace: "Traje una carpeta. Esta vez sí cabe en la mesa.",
  policia: "La plaza se cuida con luz, no solo con el silbato.",
  contratista: "La obra se entrega cuando la gente la puede usar.",
  ambiente: "La quebrada no lee comunicados. Hay que cuidarla.",
};
