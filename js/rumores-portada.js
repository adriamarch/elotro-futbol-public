/* Portada, debajo de las galerías de partido: entrada al mercado de rumores.
   Abierto: cuenta atrás del cierre y los tres últimos rumores. Cerrado: cuenta atrás de la próxima apertura.
   No descarga nada (ni datos ni estilos) hasta que el lector baja cerca de esa zona. */
(function () {
  "use strict";
  var sec = document.getElementById("seccion-rumores"), guia = document.getElementById("portada-diferida");
  if (!sec || !guia) return;
  function hoja(u) { return new Promise(function (ok, mal) { var l = document.createElement("link"); l.rel = "stylesheet"; l.href = u; l.onload = ok; l.onerror = mal; document.head.appendChild(l); }); }
  function guion(u) { return new Promise(function (ok, mal) { var s = document.createElement("script"); s.src = u; s.onload = ok; s.onerror = mal; document.head.appendChild(s); }); }
  async function pintar() {
    var r = await apiFetch("/api/rumores"); if (!r.ok) throw new Error("HTTP " + r.status);
    var d = await r.json(), R = window.EOFRumores, m = d.mercado, l = m.abierto ? d.rumores.slice(0, 3) : [];
    sec.innerHTML = '<div class="rum-hero ' + (m.abierto ? "abierto" : "cerrado") + '"><div><h2>Mercado de rumores</h2><p>' +
      (m.abierto ? "¿Quién llega y quién se va? Lee los rumores, vota si te los crees y cuenta el tuyo." : "Fichajes y cesiones, del primer rumor al anuncio oficial. Empieza cuando el marcador llegue a cero.") +
      '</p><a class="rum-bt pri" href="/rumores"><span>' + (m.abierto ? "Ver los rumores" : "Entrar en rumores") + "</span>" + R.ico("flecha") + '</a></div><div class="rum-tablilla"></div></div>' +
      (l.length ? '<div class="rum-rejilla">' + l.map(function (x) { return R.tarjeta(x, { enlace: "/rumores?r=" + x.id }); }).join("") + "</div>" : "");
    sec.hidden = false;
    R.tablilla(sec.querySelector(".rum-tablilla"), m, d.rumores.length, function () { pintar().catch(function () {}); });
  }
  var io = new IntersectionObserver(function (es) {
    if (!es[0].isIntersecting && es[0].boundingClientRect.top > 0) return;
    io.disconnect();
    Promise.all([hoja("/css/rumores.css?v=2868081e"), guion("/js/rumores-comun.js?v=c637efa3")]).then(pintar).catch(function (e) { console.warn("Rumores en portada:", e); });
  }, { rootMargin: "900px 0px" });
  io.observe(guia);
  sec.addEventListener("click", function (e) { var c = e.target.closest(".rum-carta"); if (c && !e.target.closest("a")) location.href = "/rumores?r=" + c.dataset.id; });
})();
