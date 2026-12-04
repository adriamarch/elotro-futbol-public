// ---------- Páginas públicas dentro del panel (frame) ----------
// «Formulario de acreditaciones» (/acreditacion) y «Solicitar reunión» (/reuniones) se abren como una
// pestaña más del panel, con la página incrustada en un <iframe> del mismo dominio (el worker del sitio
// permite ese marco solo para esas dos rutas, ver permitirMarcoMismoOrigen en src-worker.js).
// El marco se carga la primera vez que se abre la pestaña, no al entrar en el panel.
(function () {
  "use strict";

  var ESTILO_DENTRO = "footer,.pie-pagina{display:none !important;}";

  function pestanaDe(marco) {
    var panel = marco.closest(".panel");
    if (!panel || !panel.id) return null;
    return document.querySelector('.tabs button[data-tab="' + panel.id.replace(/^panel-/, "") + '"]');
  }

  // Quita el pie de la página dentro del marco (el panel ya tiene el suyo). Mismo dominio: se puede tocar.
  function limpiarInterior(frame) {
    try {
      var doc = frame.contentDocument;
      if (!doc || !doc.head || doc.getElementById("eofMarcoEstilo")) return;
      var st = doc.createElement("style");
      st.id = "eofMarcoEstilo";
      st.textContent = ESTILO_DENTRO;
      doc.head.appendChild(st);
    } catch (e) { /* otro origen o documento aún sin cargar: se deja tal cual */ }
  }

  function cargar(marco, forzar) {
    var frame = marco.querySelector("iframe.marco-frame");
    var url = marco.getAttribute("data-marco-url");
    if (!frame || !url) return;
    if (frame.getAttribute("src") && !forzar) return;
    marco.classList.add("cargando");
    frame.addEventListener("load", function alCargar() {
      marco.classList.remove("cargando");
      limpiarInterior(frame);
    });
    frame.setAttribute("src", url);
  }

  function montar(marco) {
    var panel = marco.closest(".panel");
    var tab = pestanaDe(marco);
    if (tab) tab.addEventListener("click", function () { cargar(marco, false); });
    // También si el panel se activa sin pulsar su botón (p. ej. al volver a donde estabas al recargar).
    if (panel && window.MutationObserver) {
      new MutationObserver(function () { if (panel.classList.contains("activo")) cargar(marco, false); })
        .observe(panel, { attributes: true, attributeFilter: ["class"] });
    }
    if (panel && panel.classList.contains("activo")) cargar(marco, false);
    var rec = marco.querySelector("[data-marco-recargar]");
    if (rec) rec.addEventListener("click", function () {
      var frame = marco.querySelector("iframe.marco-frame");
      if (frame) frame.removeAttribute("src");
      cargar(marco, true);
    });
  }

  function iniciar() { document.querySelectorAll(".marco-enlace").forEach(montar); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", iniciar); else iniciar();
})();
