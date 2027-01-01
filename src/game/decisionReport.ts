import type { EmergencyState, Territory } from "../types";
import { CHECKLIST, recommendedPractice, routeFor, skippedSteps } from "./ruta";
import { SITUATION_LABEL } from "./situations";
import { crisisEvidenceLine } from "./riesgosReales";

function esc(value: string) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function money(value: number) {
  return `$${Math.round(value / 1_000_000)} millones`;
}

export function buildDecisionHtml(em: EmergencyState, t: Territory) {
  const crisis = em.crisis;
  const skipped = crisis ? skippedSteps(crisis.kind, em.routeDone) : [];
  const steps = crisis ? routeFor(crisis.kind) : [];
  const pop = t.facts.population;
  const attempts = em.attempts.length ? em.attempts : [];
  const rows = attempts.map((item) => `
    <tr>
      <td>Intento ${item.attempt}</td>
      <td>${esc(item.strategy)}</td>
      <td>${money(item.cost)}</td>
      <td>${item.families}</td>
      <td>${item.travelMin}</td>
      <td>${item.approval}%</td>
      <td>${esc(item.legalFinding ?? "Sin hallazgo en este ensayo")}</td>
    </tr>`).join("");

  return `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>Informe de decisión · ${esc(t.name)}</title>
  <style>
    body { font-family: Georgia, serif; color: #1c1917; margin: 28px; line-height: 1.45; }
    h1, h2 { font-family: sans-serif; }
    .legend { border: 1px solid #a8a29e; padding: 10px 12px; background: #fff7ed; }
    table { border-collapse: collapse; width: 100%; margin: 8px 0 16px; }
    td, th { border: 1px solid #d6d3d1; padding: 6px 8px; text-align: left; vertical-align: top; }
    small { color: #57534e; }
    @media print { button { display: none; } }
  </style>
</head>
<body>
  <p class="legend"><strong>Simulación educativa con datos reales del territorio y escenarios ficticios; no reemplaza el criterio técnico, la asesoría jurídica ni los planes oficiales del municipio.</strong></p>
  <h1>Informe de decisión</h1>
  <p>${esc(t.name)}, ${esc(t.departmentName)} · DIVIPOLA ${esc(t.id)} · código ${esc(em.challengeCode)}</p>
  <h2>Datos reales usados</h2>
  <ul>
    <li>Población: ${pop.value ?? "sin dato"} · fuente ${esc(pop.source)}${pop.year ? ` · ${pop.year}` : ""} · estado ${esc(pop.status)}</li>
    <li>Cabecera: ${pop.cabecera ?? "sin dato"} · rural ${pop.rural ?? "sin dato"}</li>
    <li>Categoría Ley 617: ${esc(String(t.facts.ley617?.categoria ?? "sin dato"))} · fuente ${esc(t.facts.ley617?.source ?? "sin dato")}</li>
    <li>Mapa: ${esc(em.mapNote)} · consulta ${esc(em.fetchedAt ?? "sin fecha")}</li>
    <li>Lugar de la situación: ${esc(crisis?.riskName ?? "sin lugar")} · ${esc(crisis?.waterName ?? crisis?.roadName ?? "")}</li>
  </ul>
  <h2>Antes y después en el mapa</h2>
  ${em.mapBefore ? `<p>Antes</p><img alt="Mapa antes" src="${em.mapBefore}" style="max-width:100%"/>` : "<p>Sin captura del antes.</p>"}
  ${em.mapAfter ? `<p>Después</p><img alt="Mapa después" src="${em.mapAfter}" style="max-width:100%"/>` : "<p>Sin captura del después.</p>"}
  <h2>Situación ensayada</h2>
  <p>${esc(crisis ? SITUATION_LABEL[crisis.kind] : "Situación")} · ${esc(crisis?.title ?? "")}</p>
  <p>${esc(crisis ? crisisEvidenceLine(crisis) : "Sin fuente de riesgo cargada.")}</p>
  <p>${esc(crisis?.coordinatorLine ?? "")}</p>
  <h2>Cronología de decisiones</h2>
  <ol>
    ${em.decisionLog.map((item) => `<li>Día ${item.day} · ${String(Math.floor(item.minute / 60)).padStart(2, "0")}:${String(item.minute % 60).padStart(2, "0")} · ${esc(item.text)}</li>`).join("")}
  </ol>
  <h2>Resultado simulado</h2>
  <p>${esc(em.report?.summary ?? "Sin cierre")}</p>
  <ul>
    <li>Personas: ${em.report?.families ?? 0}</li>
    <li>Tiempo: ${em.report?.travelMin ?? 0}</li>
    <li>Costo ficticio: ${money(em.report?.cost ?? 0)}</li>
    <li>Aprobación ficticia: ${em.report?.approval ?? em.approval}%</li>
    <li>Hallazgo del ensayo: ${esc(em.legalFinding ?? "La ruta usada no dejó hallazgo en esta simulación")}</li>
  </ul>
  <p><small>Personas, tiempos, costos y aprobación son cifras ficticias del escenario.</small></p>
  <h2>Ruta institucional y buenas prácticas</h2>
  <ul>
    ${steps.map((step) => `<li>${esc(step.label)} · ${esc(step.norm)} · ${em.routeDone.includes(step.id) ? "hecho en el ensayo" : "saltado"}</li>`).join("")}
  </ul>
  <p>${skipped.length ? `Pasos saltados: ${esc(skipped.map((step) => step.label).join(", "))}.` : "En este intento se recorrió la ruta institucional del ensayo."}</p>
  <ul>${(crisis ? recommendedPractice(crisis.kind) : []).map((line) => `<li>${esc(line)}</li>`).join("")}</ul>
  <h2>Comparación de intentos</h2>
  ${rows ? `<table><thead><tr><th>Intento</th><th>Estrategia</th><th>Costo</th><th>Personas</th><th>Tiempo</th><th>Confianza</th><th>Hallazgo</th></tr></thead><tbody>${rows}</tbody></table>` : "<p>Todavía hay un solo intento.</p>"}
  <h2>Lecciones aprendidas</h2>
  <ul>
    <li>La primera respuesta es municipal: CMGRD, plan y EMRE, antes de pedir lo que el municipio no puede cubrir.</li>
    <li>Un gasto de urgencia sin acto motivado y sin remisión al control fiscal queda expuesto a hallazgo.</li>
    <li>Cada alternativa sacrifica costo, tiempo, personas, riesgo legal o confianza. El rango importa más que una cifra única.</li>
    <li>${esc(em.legalFinding ?? "Completar la ruta no garantiza el resultado, pero deja la decisión defendible.")}</li>
  </ul>
  <h2>Lista de verificación para un consejo de gobierno</h2>
  <ul>${CHECKLIST.map((item) => `<li>${esc(item)}</li>`).join("")}</ul>
  <p><small>Simulación educativa. No es un acto administrativo, ni un concepto jurídico, ni el plan oficial de ${esc(t.name)}.</small></p>
</body>
</html>`;
}

export function downloadDecisionReport(em: EmergencyState, t: Territory) {
  const html = buildDecisionHtml(em, t);
  const blob = new Blob([html], { type: "text/html;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `informe-decision-${t.id}-${em.crisis?.kind ?? "situacion"}.html`;
  link.click();
  URL.revokeObjectURL(url);
}

export function printDecisionReport(em: EmergencyState, t: Territory) {
  const popup = window.open("", "_blank");
  if (!popup) return;
  popup.document.write(buildDecisionHtml(em, t));
  popup.document.close();
  popup.focus();
  popup.print();
}
