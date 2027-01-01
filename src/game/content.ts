import type { GroupId, IndicatorId, ProjectKind } from "../types";

export const INDICATORS: { id: IndicatorId; label: string }[] = [
  { id: "agua", label: "Agua y saneamiento" },
  { id: "salud", label: "Salud" },
  { id: "educacion", label: "Educación" },
  { id: "vias", label: "Vías" },
  { id: "seguridad", label: "Seguridad" },
  { id: "empleo", label: "Empleo formal" },
  { id: "ambiente", label: "Ambiente" },
  { id: "finanzas", label: "Salud fiscal" },
  { id: "transparencia", label: "Transparencia" },
  { id: "confianza", label: "Confianza" },
  { id: "equidad", label: "Equidad rural" },
  { id: "clima", label: "Gestión del riesgo" },
  { id: "aprobacion", label: "Aprobación" },
];

export const GROUPS: { id: GroupId; label: string }[] = [
  { id: "campesinos", label: "Campesinos" },
  { id: "comerciantes", label: "Comerciantes" },
  { id: "transportadores", label: "Transportadores" },
  { id: "docentes", label: "Docentes y sector público" },
  { id: "jovenes", label: "Jóvenes y estudiantes" },
  { id: "empresarios", label: "Empresarios y gremios" },
  { id: "hogares", label: "Hogares vulnerables" },
  { id: "ambientalistas", label: "Ambientalistas" },
  { id: "victimas", label: "Víctimas" },
];

export const CHARACTERS = [
  { id: "hacienda", name: "Hacienda", role: "Secretaría de Hacienda" },
  { id: "concejo", name: "Presidente del Concejo", role: "Concejo, Asamblea o Congreso" },
  { id: "jac", name: "Lideresa Comunal", role: "Junta de Acción Comunal" },
  { id: "prensa", name: "Periodista Local", role: "Radio y prensa del territorio" },
  { id: "gremio", name: "Gremio Cafetero y Comercial", role: "Vocería empresarial" },
  { id: "enlace", name: "Enlace", role: "Gobernación o ministerio" },
  { id: "policia", name: "Comandante de Policía", role: "Estación y orden público" },
  { id: "contratista", name: "Contratista", role: "Obra pública y SECOP" },
  { id: "ambiente", name: "Vocero Ambiental", role: "Veeduría del agua y el territorio" },
] as const;

export const MEDALS = [
  { id: "primerano", name: "Primer Año Superado", detail: "Año 1. Llegaste al cierre del primer año de mandato." },
  { id: "audiencias", name: "Audiencias al Día", detail: "Año 1. Atendiste las dos audiencias en cada trimestre del primer año." },
  { id: "obra", name: "Primera Obra Entregada", detail: "Año 1. Una obra quedó terminada y se vio en el territorio." },
  { id: "ley617dos", name: "2 Años en Regla", detail: "Años 2–3. Cerraste 8 trimestres dentro de la regla fiscal del cargo." },
  { id: "hemiciclo", name: "Domador del Hemiciclo", detail: "Años 2–3. Ganaste 3 votaciones en la corporación." },
  { id: "tarifas", name: "Paz Tarifaria", detail: "Años 2–3. Sumaste 4 trimestres sin cacerolazo por tarifas." },
  { id: "elefantes", name: "Cero Elefantes Blancos", detail: "Años 2–3. Entregaste 2 obras sin dejar ninguna detenida." },
  { id: "historico", name: "Cuatrienio Histórico", detail: "Cierre. Terminaste el mandato con aprobación de al menos 75%." },
  { id: "ley617oro", name: "Cuentas de Oro", detail: "Cierre. Los 4 años quedaron dentro de la regla fiscal del cargo." },
  { id: "mandatario4x4", name: "Mandatario 4x4", detail: "Cierre. Completaste los 16 trimestres del cuatrienio." },
  { id: "arquitecto", name: "Arquitecto del Territorio", detail: "La corporación aprobó la revisión del POT, PBOT o EOT en tu mandato." },
] as const;

export const PROJECTS: { kind: ProjectKind; name: string; share: number; unlock?: string; effect: Partial<Record<IndicatorId, number>> }[] = [
  { kind: "acueducto", name: "Acueducto y agua potable", share: 0.08, unlock: "catastro", effect: { agua: 8, equidad: 4, salud: 3 } },
  { kind: "placa", name: "Placa huella en vía terciaria", share: 0.06, effect: { vias: 8, empleo: 2 } },
  { kind: "hospital", name: "Puesto de salud", share: 0.09, unlock: "catastro", effect: { salud: 8, confianza: 3 } },
  { kind: "colegio", name: "Mejoramiento de sede educativa", share: 0.07, effect: { educacion: 8, equidad: 2 } },
  { kind: "solar", name: "Paneles solares comunitarios", share: 0.05, effect: { ambiente: 6, empleo: 2 } },
  { kind: "camaras", name: "Cámaras y alumbrado", share: 0.04, effect: { seguridad: 6 } },
  { kind: "ptar", name: "Planta de tratamiento", share: 0.1, unlock: "pot", effect: { agua: 6, ambiente: 7 } },
  { kind: "parque", name: "Parque de barrio", share: 0.03, effect: { ambiente: 4, aprobacion: 2 } },
  { kind: "cai", name: "CAI de barrio", share: 0.04, effect: { seguridad: 5 } },
  { kind: "mercado", name: "Plaza de mercado", share: 0.05, effect: { empleo: 4, equidad: 2 } },
];

export const REFORMS = [
  { id: "catastro", name: "Catastro multipropósito", req: [] as string[], text: "Actualiza avalúos y fortalece el predial, base del ICLD." },
  { id: "pot", name: "POT actualizado", req: ["catastro"], text: "Ordena usos del suelo, vivienda y zonas económicas." },
  { id: "secop", name: "Gobierno digital y SECOP abierto", req: [], text: "Baja el riesgo de auditoría y facilita cofinanciación." },
  { id: "consulta", name: "Ruta de consulta previa", req: [], text: "Protocolo con resguardos y consejos comunitarios, Convenio 169 y Ley 21 de 1991." },
  { id: "pdet", name: "Hoja de ruta PDET", req: [], text: "Alinea la inversión con el Plan de Acción para la Transformación Regional." },
];

export const CASES = [
  {
    id: "llano",
    title: "Cierre de la vía al Llano",
    fact: "Los cierres recurrentes de la vía Bogotá–Villavicencio por derrumbes han dejado incomunicado al Llano y golpeado carga y pasajeros.",
    competence: "La alcaldía y la gobernación atienden la emergencia local y las vías a su cargo; la Nación, por Invías y la ANI, responde por la vía nacional.",
  },
  {
    id: "guajira",
    title: "Crisis de agua en La Guajira",
    fact: "Comunidades wayuu han enfrentado fallas estructurales de acceso a agua potable, con alta mortalidad infantil asociada y tutelas por el mínimo vital.",
    competence: "El municipio presta o asegura el servicio de agua; la Nación concurre. La tutela (art. 86) protege derechos fundamentales.",
  },
  {
    id: "pae",
    title: "Contratación del PAE",
    fact: "En varios territorios el Programa de Alimentación Escolar ha tenido hallazgos de la Contraloría por calidad, cobertura y contratación.",
    competence: "La entidad territorial certificada contrata el PAE con recursos del SGP y debe respetar destinación específica y supervisión.",
  },
  {
    id: "relleno",
    title: "Colapso de relleno sanitario",
    fact: "El cierre o la emergencia de rellenos ha dejado a ciudades sin sitio de disposición y con riesgo sanitario.",
    competence: "El municipio asegura la prestación de aseo. Una calamidad pública se declara bajo la Ley 1523 de 2012.",
  },
  {
    id: "buenaventura",
    title: "Crisis portuaria de Buenaventura",
    fact: "Paros cívicos y bloqueos en Buenaventura han reclamado agua, salud, empleo y seguridad en el principal puerto del Pacífico.",
    competence: "La alcaldía distrital lidera servicios locales; la gobernación y la Nación concurren. El orden público local se coordina en consejo de seguridad.",
  },
  {
    id: "embalse",
    title: "Racionamiento por embalses",
    fact: "En temporadas de El Niño, varios sistemas han racionado agua o energía cuando bajaron los embalses.",
    competence: "La gestión del riesgo es local y nacional (Ley 1523). El alcalde preside el CMGRD; la UNGRD coordina el sistema nacional.",
  },
];

export const CAPSULES: Record<string, { title: string; body: string }> = {
  ley617: {
    title: "Ley 617 de 2000",
    body: "Los gastos de funcionamiento no pueden superar un porcentaje de los ICLD: 50%, 65%, 70% u 80% según la categoría del municipio, y 50% a 70% en departamentos.",
  },
  sgp: {
    title: "SGP y destinación específica",
    body: "El Sistema General de Participaciones financia educación, salud, agua potable y propósito general. Esos recursos no son de libre destinación.",
  },
  tutela: {
    title: "Tutela, artículo 86",
    body: "Cualquier persona puede pedir protección inmediata de un derecho fundamental. En salud y agua, la tutela obliga a actuar aunque el contrato esté en trámite.",
  },
  ley1523: {
    title: "Ley 1523 de 2012",
    body: "La gestión del riesgo es responsabilidad de todos. El alcalde o gobernador dirige el consejo territorial y puede declarar calamidad pública.",
  },
  secop: {
    title: "SECOP II",
    body: "La contratación estatal se publica en SECOP. La licitación es más lenta y abierta; la contratación directa es más rápida y de mayor riesgo de control.",
  },
  noree: {
    title: "Sin reelección inmediata",
    body: "Alcaldes y gobernadores no pueden ser reelegidos para el período siguiente. El presidente tampoco puede ser reelegido.",
  },
  consulta: {
    title: "Consulta previa",
    body: "Las medidas que afecten directamente a pueblos indígenas o comunidades negras requieren consulta, según el Convenio 169 de la OIT y la Ley 21 de 1991.",
  },
  exterior: {
    title: "Política exterior",
    body: "Dirigir las relaciones internacionales es competencia del presidente (art. 189 numeral 2). Departamentos y municipios solo hacen paradiplomacia de frontera o comercio.",
  },
  regla: {
    title: "Regla Fiscal",
    body: "La Ley 617 aplica a municipios y departamentos. La Nación se mide por la regla fiscal: el déficit del Gobierno Nacional como porcentaje del PIB, junto con el trámite del PGN en el Congreso.",
  },
};
