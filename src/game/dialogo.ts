export interface DialogoTurno {
  who: string;
  text: string;
  replies: { id: string; label: string; next: string }[];
}

const TREES: Record<string, DialogoTurno> = {
  inicio: {
    who: "Vecino",
    text: "Alcalde, ¿tiene un minuto? En el pueblo se habla de la plaza, de la vía y de lo que usted prometió.",
    replies: [
      { id: "plaza", label: "¿Cómo está la plaza?", next: "plaza" },
      { id: "obra", label: "¿Qué obra hace falta?", next: "obra" },
      { id: "luego", label: "Ahora no, vuelvo luego", next: "luego" },
    ],
  },
  plaza: {
    who: "Vecino",
    text: "La plaza se llena si hay sombra, baños y alguien que cuide. Si no, la gente se va temprano.",
    replies: [{ id: "ok", label: "Lo voy a mirar en el mapa", next: "cierre" }],
  },
  obra: {
    who: "Vecino",
    text: "Una obra quieta se nota más que un discurso. Si la deja parada, la cuenta llega sola.",
    replies: [{ id: "ok", label: "Voy a revisar las obras", next: "cierre" }],
  },
  luego: {
    who: "Vecino",
    text: "Listo. Aquí seguimos. El pueblo no se pausa porque el despacho esté ocupado.",
    replies: [{ id: "ok", label: "Entendido", next: "cierre" }],
  },
  cierre: {
    who: "Vecino",
    text: "Eso era. Lo que haga en el mapa es lo que vamos a comentar mañana.",
    replies: [],
  },
};

export function turnoGuion(id: string): DialogoTurno {
  return TREES[id] ?? TREES.inicio;
}

/** Adaptador listo para un endpoint futuro. Sin URL, responde el guion. Nunca lee claves. */
export async function pedirDialogo(turnoId: string, pueblo: string): Promise<DialogoTurno> {
  const endpoint = import.meta.env.VITE_POLITIKA_IA_URL;
  if (!endpoint) return turnoGuion(turnoId);
  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ turnoId, pueblo }),
    });
    if (!res.ok) return turnoGuion(turnoId);
    const data = await res.json() as DialogoTurno;
    if (!data?.text || !Array.isArray(data.replies)) return turnoGuion(turnoId);
    return data;
  } catch {
    return turnoGuion(turnoId);
  }
}
