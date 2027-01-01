// Explica por qué sale cada número rojo del panel: al pasar el ratón (title) o al tocarlo.
(function () {
  "use strict";
  // id: [sección, motivo]
  const M = {
    badgeResultadosAnulados: ["Resultados", "partidos anulados pendientes de reprogramar"],
    badgeSubtabAnulados: ["Resultados", "partidos anulados pendientes de reprogramar"],
    badgeSolicitudesPendientes: ["Solicitudes", "solicitudes de edición que esperan respuesta"],
    badgeSolPropuestasEquipos: ["Propuestas de fichas", "propuestas de cambios en fichas de equipos sin resolver"],
    badgeSeBusca: ["Se busca", "respuestas sin ver (si eres Responsable) o búsquedas nuevas que aún no has mirado"],
    badgeTiendaPendientes: ["Tienda", "pedidos de la tienda pendientes de gestionar"],
    badgeTiendaGestionPendientes: ["Gestión de la tienda", "pedidos pendientes de gestionar"],
    badgeVotPendientes: ["Votaciones", "votaciones abiertas en las que aún no has votado"],
    badgeIncPendientes: ["Incidencias", "incidencias abiertas (si eres Responsable) o que aún no has marcado como leídas"],
    badgeFeedbackNoLeidos: ["Feedback", "comentarios de revisión que no has leído"],
    badgeFuncionalidadesPendientes: ["Funcionalidades", "comentarios de lectores pendientes de moderar o denunciados"],
    badgeFuncComentarios: ["Comentarios", "comentarios de lectores pendientes de moderar"],
    badgeComentariosDenunciados: ["Comentarios denunciados", "comentarios ocultados por denuncias, por revisar"],
    "rf-contador": ["Fotografía", "galerías sin publicar de partidos de los últimos 7 días"],
  };
  const SEL = ".tab-badge-pendientes,.ml-badge,.rf-contador,[id^=badge]";
  const clave = (el) => el.dataset.origen || (el.classList.contains("rf-contador") ? "rf-contador" : el.id);
  const visible = (el) => el && el.style.display !== "none" && parseInt(el.textContent, 10) > 0;
  function frase(k, n) {
    return M[k] ? `${M[k][0]}: ${n} por ${M[k][1]}.` : "";
  }
  function lineas(el) {
    const k = clave(el);
    if (M[k]) return [frase(k, el.textContent)];
    // Número de un grupo del menú: suma varios avisos, se desglosan.
    return Object.keys(M).filter((id) => id !== "badgeSubtabAnulados" && visible(document.getElementById(id)))
      .map((id) => frase(id, document.getElementById(id).textContent));
  }
  let caja = null;
  const cerrar = () => { if (caja) caja.remove(); caja = null; };
  function abrir(el) {
    cerrar();
    const textos = lineas(el);
    if (!textos.length) return;
    caja = document.createElement("div");
    caja.className = "nm-caja";
    caja.setAttribute("role", "dialog");
    caja.innerHTML = "<b>Por qué sale este aviso</b>";
    for (const t of textos) caja.appendChild(Object.assign(document.createElement("p"), { textContent: t }));
    const ok = Object.assign(document.createElement("button"), { type: "button", textContent: "Entendido" });
    ok.addEventListener("click", cerrar);
    caja.appendChild(ok);
    const boton = el.closest("button, a");
    if (boton) {
      const ir = Object.assign(document.createElement("button"), { type: "button", textContent: "Ir a verlo" });
      ir.addEventListener("click", () => { cerrar(); boton.click(); });
      caja.appendChild(ir);
    }
    document.body.appendChild(caja);
    ok.focus();
  }
  const badge = (e) => (e.target.closest ? e.target.closest(SEL) : null);
  document.addEventListener("click", (e) => {
    const el = badge(e);
    if (el) { e.preventDefault(); e.stopPropagation(); abrir(el); } else if (caja && !caja.contains(e.target)) cerrar();
  }, true);
  document.addEventListener("mouseover", (e) => { const el = badge(e); if (el) el.title = lineas(el).join("\n"); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") cerrar(); });
})();
