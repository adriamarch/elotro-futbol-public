/* foco-luz.js
 * Foco de luz que sigue al cursor sobre las tarjetas y bloques de TODA la web
 * (públicas, cuenta, formularios, panel...). Un único elemento flotante que se
 * coloca sobre la tarjeta bajo el ratón: no toca el CSS ni el DOM de las tarjetas.
 * Solo con ratón (hover + puntero fino). Respeta "reducir movimiento" y
 * data-eof-anim="off". Para excluir una zona: data-sin-luz en su contenedor.
 */
(function () {
  "use strict";
  if (window.__eofFocoLuz) return;
  window.__eofFocoLuz = true;
  if (!window.matchMedia || !matchMedia("(hover: hover) and (pointer: fine)").matches) return;

  var raiz = document.documentElement;
  var mqRed = matchMedia("(prefers-reduced-motion: reduce)");
  function permitido() {
    return !mqRed.matches && raiz.getAttribute("data-eof-anim") !== "off";
  }

  var SEL = [
    ".card,.mini-card,.fila-noticia,.card-hero,.card-galeria,.pa-gal-card,.pa-gal-suelta,.partido",
    ".nr-card,.gh-card,.util-card,.pc-card,.sim-card,.lat-card,.cp-card,.widget-card,.ctx-card",
    ".acceso-tarjeta,.cm-tarjeta,.acr-tarjeta,.acr-esc-tarjeta,.reco-tarjeta,.res-tarjeta",
    ".entrevista-tarjeta,.gn-tarjeta,.cuenta-tarjeta,.cp-tarjeta,.sa-tarjeta,.form-card,.form-card-resultado",
    ".transp-equipo-card,.transp-kpi,.stats-podio-item,.elim-ronda,.porras-resumen-item,.porras-temporada-item",
    ".estado-item,.estado-detalle-item,.encuesta-widget,.pa-lateral,.pa-datos li,.co-plan",
    '[class*="card"],[class*="tarjeta"]'
  ].join(",");
  var EXCLUIR = 'header,footer,nav,button,input,select,textarea,label,a[role="button"],[hidden],' +
    '[data-sin-luz],[data-sin-anim],[class*="skeleton"],[class*="esqueleto"],[class*="media"],' +
    '[class*="cuerpo"],[class*="body"],[class*="cbody"],[class*="img"],[class*="icon"],[class*="chip"],[class*="badge"]';
  var MODAL = 'dialog[open],[role="dialog"],[aria-modal="true"],[class*="modal"]';

  var luz = null, actual = null, ultimo = null, tick = false, siguiendo = 0;

  function estilo() {
    if (document.getElementById("eof-luz-css")) return;
    var s = document.createElement("style");
    s.id = "eof-luz-css";
    s.textContent =
      "#eof-luz{position:fixed;left:0;top:0;width:0;height:0;pointer-events:none;opacity:0;" +
      "transition:opacity .3s;z-index:40;contain:strict;" +
      "background:radial-gradient(300px circle at var(--lx,50%) var(--ly,50%),rgba(209,19,46,.09),transparent 65%)}" +
      "#eof-luz{background:radial-gradient(300px circle at var(--lx,50%) var(--ly,50%),color-mix(in srgb,var(--rojo,#d1132e) 10%,transparent),transparent 65%)}" +
      "html[data-theme=dark] #eof-luz{background:radial-gradient(300px circle at var(--lx,50%) var(--ly,50%),rgba(255,255,255,.09),transparent 65%)}" +
      "#eof-luz.on{opacity:1}" +
      "@media print{#eof-luz{display:none}}";
    (document.head || raiz).appendChild(s);
  }

  function crear() {
    if (luz) return luz;
    estilo();
    luz = document.createElement("div");
    luz.id = "eof-luz";
    luz.setAttribute("aria-hidden", "true");
    return luz;
  }

  /* Sube desde el elemento bajo el cursor y se queda con la tarjeta más externa de tamaño razonable */
  function buscar(el) {
    var mejor = null, n = 0;
    while (el && el.nodeType === 1 && el !== document.body && el !== raiz && n < 9) {
      n++;
      if (el.matches(SEL) && !el.matches(EXCLUIR)) {
        var r = el.getBoundingClientRect();
        var vw = window.innerWidth, vh = window.innerHeight;
        if (r.width >= 110 && r.height >= 56 && r.width <= 1200 && r.height <= 760 &&
            r.width * r.height < vw * vh * 0.6) mejor = el;
      } else if (el.matches('[data-sin-luz],[data-sin-anim]')) {
        return null;
      }
      el = el.parentElement;
    }
    return mejor;
  }

  function colocar() {
    if (!actual || !ultimo || !actual.isConnected) { apagar(); return; }
    var r = actual.getBoundingClientRect();
    if (ultimo.clientX < r.left - 1 || ultimo.clientX > r.right + 1 ||
        ultimo.clientY < r.top - 1 || ultimo.clientY > r.bottom + 1) { apagar(); return; }
    var l = luz.style;
    l.left = r.left + "px"; l.top = r.top + "px";
    l.width = r.width + "px"; l.height = r.height + "px";
    l.setProperty("--lx", (ultimo.clientX - r.left) + "px");
    l.setProperty("--ly", (ultimo.clientY - r.top) + "px");
  }

  function apagar() {
    actual = null;
    if (luz) luz.classList.remove("on");
  }

  /* durante ~450 ms tras cambiar de tarjeta, seguimos su posición (el hover suele moverla) */
  function seguir(hasta) {
    if (siguiendo) return;
    siguiendo = requestAnimationFrame(function paso(t) {
      siguiendo = 0;
      colocar();
      if (actual && performance.now() < hasta) siguiendo = requestAnimationFrame(paso);
    });
  }

  function alMover(ev) {
    if (ev.pointerType && ev.pointerType !== "mouse") return;
    ultimo = ev;
    if (tick) return;
    tick = true;
    requestAnimationFrame(function () {
      tick = false;
      if (!ultimo) return;
      if (!permitido()) { apagar(); return; }
      var t = buscar(ultimo.target);
      if (!t) { apagar(); return; }
      var l = crear();
      if (t !== actual) {
        actual = t;
        var cs = getComputedStyle(t);
        l.style.borderRadius = cs.borderRadius;
        var dlg = t.closest("dialog[open]");
        var padre = dlg || document.body;
        if (l.parentNode !== padre) padre.appendChild(l);
        l.style.zIndex = (dlg || t.closest(MODAL)) ? "2147483000" : "40";
        colocar();
        l.classList.add("on");
        seguir(performance.now() + 450);
      } else {
        colocar();
      }
    });
  }

  document.addEventListener("pointermove", alMover, { passive: true });
  document.addEventListener("pointerleave", apagar, { passive: true });
  document.documentElement.addEventListener("mouseleave", apagar, { passive: true });
  window.addEventListener("scroll", function () { if (actual) { colocar(); } }, { passive: true, capture: true });
  window.addEventListener("blur", apagar);
  document.addEventListener("pointerdown", function () { /* al hacer clic la tarjeta puede desaparecer */ if (actual) seguir(performance.now() + 250); }, { passive: true });
})();
