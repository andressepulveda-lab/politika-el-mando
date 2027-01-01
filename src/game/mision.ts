import { festivalQuarter, type Identidad } from "./identidad";
import type { PuebloState } from "./pueblo";
import type { Territory } from "../types";

export interface MisionLocal {
  id: string;
  titulo: string;
  historia: string;
  hecha: boolean;
}

export function misionLocal(territory: Territory, identity: Identidad | null, pueblo: PuebloState | null): MisionLocal {
  const rio = identity?.rios[0];
  const producto = identity?.producto?.nombre;
  const fiesta = identity?.fiesta && festivalQuarter(territory.id, identity.fiesta) ? identity.fiesta.nombre : null;
  const riesgo = identity?.riesgos[0]?.tipo;
  if (pueblo?.alert?.open || (riesgo && !pueblo?.alert?.result && pueblo?.alert)) {
    return {
      id: "alerta",
      titulo: `La alerta de ${territory.name}`,
      historia: rio
        ? `El ${rio} puede crecer. La misión es evacuar los barrios marcados antes de que se acabe el tiempo.`
        : `Hay una alerta en ${territory.name}. Evacúa tocando los barrios marcados.`,
      hecha: Boolean(pueblo?.alert && pueblo.alert.evacuated.length > 0),
    };
  }
  if (pueblo?.festival && !pueblo.festival.choice) {
    return {
      id: "fiesta",
      titulo: pueblo.festival.nombre,
      historia: `En ${territory.name} se arma ${pueblo.festival.nombre}. Decide baños, seguridad o dejarla pasar, y mira qué queda en la plaza.`,
      hecha: false,
    };
  }
  if (fiesta && pueblo?.festival?.choice) {
    return {
      id: "fiesta",
      titulo: fiesta,
      historia: `La decisión de ${fiesta} ya quedó tomada. Mira qué quedó en la plaza.`,
      hecha: true,
    };
  }
  if (producto) {
    return {
      id: "cosecha",
      titulo: `La cosecha de ${producto}`,
      historia: `El precio de juego de ${producto} se mueve. Vende, guarda o fía, y el tendero reacciona.`,
      hecha: Boolean(pueblo?.harvest?.choice),
    };
  }
  return {
    id: "plaza",
    titulo: `Un día en ${territory.name}`,
    historia: `Recorre la plaza, habla con alguien del pueblo y cierra el trimestre con una decisión visible.`,
    hecha: Boolean(pueblo?.voice),
  };
}
