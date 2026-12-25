import type { Territory } from "../types";

export type SecretariaArea =
  | "juridica_general"
  | "hacienda_finanzas"
  | "planeacion_territorio"
  | "salud"
  | "infraestructura_obras"
  | "movilidad_transito"
  | "gobierno_seguridad"
  | "desarrollo_social_mujer"
  | "educacion"
  | "ambiente_agro"
  | "cultura_deporte_turismo"
  | "desarrollo_economico"
  | "tic_innovacion";

export type EntidadTipo =
  | "esp_servicios"
  | "ese_salud"
  | "instituto_deporte_cultura"
  | "transporte_movilidad"
  | "vivienda_desarrollo"
  | "otra";

export interface SecretariaItem {
  nombre: string;
  area: SecretariaArea | string;
}

export interface EntidadItem {
  nombre: string;
  tipo: EntidadTipo | string;
}

export interface EstructuraOficial {
  nombre: string;
  departamento?: string;
  fuente?: string;
  portal?: string;
  url_verificada?: string;
  secretarias: SecretariaItem[];
  entidades_descentralizadas: EntidadItem[];
}

export interface SecretariasCatalog {
  generado?: string;
  municipios: Record<string, EstructuraOficial>;
  departamentos: Record<string, EstructuraOficial>;
}

export interface EstructuraJuego {
  verified: boolean;
  badge: string;
  url: string | null;
  portal: string | null;
  secretarias: SecretariaItem[];
  entidades: EntidadItem[];
}

export const AREA_LABEL: Record<string, string> = {
  juridica_general: "Jurídica y gestión",
  hacienda_finanzas: "Hacienda",
  planeacion_territorio: "Planeación",
  salud: "Salud",
  infraestructura_obras: "Infraestructura",
  movilidad_transito: "Movilidad",
  gobierno_seguridad: "Gobierno y seguridad",
  desarrollo_social_mujer: "Desarrollo social",
  educacion: "Educación",
  ambiente_agro: "Ambiente y agro",
  cultura_deporte_turismo: "Cultura, deporte y turismo",
  desarrollo_economico: "Desarrollo económico",
  tic_innovacion: "Tecnología",
};

export const TIPO_LABEL: Record<string, string> = {
  esp_servicios: "Servicios Públicos E.S.P.",
  ese_salud: "Salud E.S.E.",
  instituto_deporte_cultura: "Deporte/Cultura",
  transporte_movilidad: "Transporte/Movilidad",
  vivienda_desarrollo: "Vivienda/Desarrollo",
  otra: "Otra entidad",
};

let catalogPromise: Promise<SecretariasCatalog> | null = null;

export function loadSecretarias() {
  if (!catalogPromise) {
    catalogPromise = fetch("/data/politika-secretarias-municipios.json").then((response) => {
      if (!response.ok) throw new Error("No cargó el catálogo de secretarías");
      return response.json() as Promise<SecretariasCatalog>;
    }).catch((error) => {
      catalogPromise = null;
      throw error;
    });
  }
  return catalogPromise;
}

function templateMunicipio(t: Territory): Pick<EstructuraJuego, "secretarias" | "entidades"> {
  const category = t.facts.ley617?.categoria ?? "Sexta";
  const full = category === "Especial" || category === "Primera" || category === "Segunda";
  const mid = full || category === "Tercera" || category === "Cuarta";
  const secretarias: SecretariaItem[] = [
    { nombre: "Despacho del Alcalde", area: "juridica_general" },
    { nombre: "Secretaría de Hacienda", area: "hacienda_finanzas" },
    { nombre: "Secretaría de Planeación", area: "planeacion_territorio" },
    { nombre: "Secretaría de Gobierno y Convivencia", area: "gobierno_seguridad" },
    { nombre: "Secretaría de Salud", area: "salud" },
  ];
  if (mid) {
    secretarias.push(
      { nombre: "Secretaría de Educación", area: "educacion" },
      { nombre: "Secretaría de Infraestructura", area: "infraestructura_obras" },
      { nombre: "Secretaría de Desarrollo Social", area: "desarrollo_social_mujer" },
    );
  } else {
    secretarias.push({ nombre: "Secretaría de Planeación e Infraestructura", area: "infraestructura_obras" });
  }
  if (full) {
    secretarias.push(
      { nombre: "Secretaría de Movilidad", area: "movilidad_transito" },
      { nombre: "Secretaría de Ambiente", area: "ambiente_agro" },
    );
  }
  return {
    secretarias,
    entidades: [
      { nombre: `E.S.E. ${t.name}`, tipo: "ese_salud" },
      { nombre: `E.S.P. Municipal de ${t.name}`, tipo: "esp_servicios" },
    ],
  };
}

function templateDepartamento(t: Territory): Pick<EstructuraJuego, "secretarias" | "entidades"> {
  return {
    secretarias: [
      { nombre: "Secretaría de Gobierno", area: "gobierno_seguridad" },
      { nombre: "Secretaría de Hacienda", area: "hacienda_finanzas" },
      { nombre: "Departamento Administrativo de Planeación", area: "planeacion_territorio" },
      { nombre: "Secretaría de Salud", area: "salud" },
      { nombre: "Secretaría de Educación", area: "educacion" },
      { nombre: "Secretaría de Infraestructura", area: "infraestructura_obras" },
      { nombre: "Secretaría de Desarrollo Social", area: "desarrollo_social_mujer" },
    ],
    entidades: [
      { nombre: `Empresa de aguas de ${t.name}`, tipo: "esp_servicios" },
      { nombre: `Hospital departamental de ${t.name}`, tipo: "ese_salud" },
    ],
  };
}

export function estructuraFor(t: Territory, catalog: SecretariasCatalog | null): EstructuraJuego {
  const official = t.kind === "departamento"
    ? catalog?.departamentos[t.id]
    : t.kind === "municipio"
      ? catalog?.municipios[t.id] ?? catalog?.municipios[t.id.padStart(5, "0")]
      : undefined;
  if (official?.secretarias?.length) {
    return {
      verified: true,
      badge: "Estructura oficial verificada (.gov.co)",
      url: official.url_verificada ?? official.portal ?? null,
      portal: official.portal ?? null,
      secretarias: official.secretarias,
      entidades: official.entidades_descentralizadas ?? [],
    };
  }
  const base = t.kind === "departamento" ? templateDepartamento(t) : templateMunicipio(t);
  return {
    verified: false,
    badge: "Estructura base estimada (Categoría Ley 617)",
    url: null,
    portal: null,
    secretarias: base.secretarias,
    entidades: base.entidades,
  };
}

export function officialProviders(t: Territory, catalog: SecretariasCatalog | null) {
  const estructura = estructuraFor(t, catalog);
  if (!estructura.verified) return [];
  const esp = estructura.entidades.filter((item) => item.tipo === "esp_servicios");
  if (t.kind === "departamento") {
    const water = estructura.entidades.filter((item) => item.tipo === "esp_servicios" || /agua|acua|acueducto/i.test(item.nombre));
    return water;
  }
  return esp;
}
