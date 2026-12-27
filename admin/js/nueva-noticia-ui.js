/* =====================================================================
   Nueva noticia -- navegación por secciones del formulario
   ---------------------------------------------------------------------
   Solo UI: los botones de #nnNav llevan a su sección (abriéndola si el
   usuario la había plegado) y el botón de la sección que se está viendo
   se marca como activo. No toca ningún dato del formulario.
   ===================================================================== */
(function () {
  "use strict";
  var nav = document.getElementById("nnNav");
  if (!nav) return;

  var botones = Array.prototype.slice.call(nav.querySelectorAll("button[data-nn-ir]"));
  var reducir = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function seccionDe(boton) { return document.getElementById(boton.getAttribute("data-nn-ir")); }

  function marcar(boton) {
    botones.forEach(function (b) {
      var activo = b === boton;
      b.classList.toggle("activo", activo);
      if (activo) b.setAttribute("aria-current", "true"); else b.removeAttribute("aria-current");
    });
    // Mantiene visible el botón activo cuando la barra desborda (móvil)
    if (boton && nav.scrollWidth > nav.clientWidth) {
      var izq = boton.offsetLeft - 12;
      var der = boton.offsetLeft + boton.offsetWidth + 12;
      if (izq < nav.scrollLeft) nav.scrollLeft = izq;
      else if (der > nav.scrollLeft + nav.clientWidth) nav.scrollLeft = der - nav.clientWidth;
    }
  }

  botones.forEach(function (boton) {
    boton.addEventListener("click", function () {
      var sec = seccionDe(boton);
      if (!sec) return;
      if (sec.tagName === "DETAILS") sec.open = true;
      sec.scrollIntoView({ behavior: reducir ? "auto" : "smooth", block: "start" });
      marcar(boton);
    });
  });

  // Sección visible -> botón activo
  if ("IntersectionObserver" in window) {
    var visibles = {};
    var obs = new IntersectionObserver(function (entradas) {
      entradas.forEach(function (e) { visibles[e.target.id] = e.isIntersecting ? e.intersectionRatio : 0; });
      var mejor = null, mejorRatio = 0;
      botones.forEach(function (b) {
        var r = visibles[b.getAttribute("data-nn-ir")] || 0;
        if (r > mejorRatio) { mejor = b; mejorRatio = r; }
      });
      if (mejor) marcar(mejor);
    }, { rootMargin: "-70px 0px -45% 0px", threshold: [0, 0.1, 0.25, 0.5, 0.75, 1] });
    botones.forEach(function (b) { var s = seccionDe(b); if (s) obs.observe(s); });
  }

  // Al llegar al final de la página la última sección (Publicación) es corta y
  // nunca "gana" por visibilidad: se marca a mano.
  window.addEventListener("scroll", function () {
    if (window.innerHeight + window.pageYOffset >= document.documentElement.scrollHeight - 4) {
      marcar(botones[botones.length - 1]);
    }
  }, { passive: true });

  if (botones.length) marcar(botones[0]);
})();


/* =====================================================================
   Ayuda SEO (solo orientativa, nunca bloquea)
   ---------------------------------------------------------------------
   El SEO de la noticia es AUTOMÁTICO (título, description, canonical,
   JSON-LD...). Lo único que decide la persona que escribe es el titular y
   el subtítulo, así que estos contadores avisan de lo que Google hará:
   - Título: hacia los 60 caracteres lo recorta en los resultados.
   - Subtítulo: se usa como descripción bajo el titular si tiene entre 50 y
     160 caracteres; si es más corto se ignora y se usa el arranque del texto.
   ===================================================================== */
(function () {
  "use strict";
  var titulo = document.getElementById("titulo");
  var subtitulo = document.getElementById("subtitulo");
  var cTitulo = document.getElementById("nnContTitulo");
  var cSub = document.getElementById("nnContSubtitulo");
  if (!titulo || !subtitulo || !cTitulo || !cSub) return;

  function pintar(el, texto, aviso) {
    el.textContent = texto;
    el.classList.toggle("cerca", !!aviso);
  }
  function actualizar() {
    var t = titulo.value.trim().length;
    pintar(cTitulo, t ? t + "/60" : "", t > 60);
    var s = subtitulo.value.trim().length;
    if (!s) pintar(cSub, "Google: 50-160", true);
    else pintar(cSub, s + (s < 50 ? " · corto" : s > 160 ? " · se recorta" : ""), s < 50 || s > 160);
  }
  titulo.addEventListener("input", actualizar);
  subtitulo.addEventListener("input", actualizar);
  // Al abrir una noticia existente el formulario se rellena por código (sin
  // evento "input"): se revisa también tras cargar y al volver a la pestaña.
  window.addEventListener("load", function () { setTimeout(actualizar, 400); });
  document.addEventListener("click", function () { setTimeout(actualizar, 250); });
  actualizar();
})();

// ---------- Google: aviso de los equipos del partido vinculado ----------
// Quien busca una crónica o una previa escribe los nombres de los dos equipos. Si el titular o el
// subtítulo no los dicen, se avisa y se enseña cómo saldrá el título en Google (la web lo completa
// sola con la misma regla que seoTituloPartido en _worker.js; esto es solo una vista previa).
(function () {
  "use strict";
  var titulo = document.getElementById("titulo"), subtitulo = document.getElementById("subtitulo"), tipo = document.getElementById("tipo"), sel = document.getElementById("resultado_id");
  if (!titulo || !subtitulo || !tipo || !sel) return;
  var ETIQUETA = { previa: "Previa", cronica: "Crónica", uno_por_uno: "Uno por uno", analisis: "Análisis", rdp_previa: "Rueda de prensa", rdp_post: "Rueda de prensa" };
  var caja = document.createElement("div");
  caja.className = "nn-google";
  caja.setAttribute("role", "status");
  caja.hidden = true;
  subtitulo.parentNode.insertBefore(caja, subtitulo.nextSibling);
  function norm(t) { return String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(); }
  // "CD Lugo" -> "Lugo": sin las siglas del principio y del final.
  function corto(n) { return String(n || "").replace(/^(?:[A-Z]{2,4}\.?\s+)+/, "").replace(/(?:\s+(?:CF|FC|SAD|CD|UD|SD|SC))+$/, "").trim() || n; }
  function nombra(texto, equipo) {
    var t = " " + norm(texto) + " ", c = norm(corto(equipo));
    if (c && t.indexOf(" " + c + " ") >= 0) return true;
    var p = c.split(" ").sort(function (a, b) { return b.length - a.length; })[0] || "";
    return p.length >= 4 && t.indexOf(" " + p + " ") >= 0;
  }
  var previo = "";
  function revisar() {
    var et = ETIQUETA[tipo.value], id = sel.value;
    var lista = typeof RESULTADOS_ARTICULO_TODOS !== "undefined" ? RESULTADOS_ARTICULO_TODOS || [] : [];
    var r = et && id ? lista.filter(function (x) { return String(x.id) === String(id); })[0] : null;
    var clave = r ? [et, id, titulo.value, subtitulo.value, r.goles_local, r.goles_visitante, r.estado].join("|") : "";
    if (clave === previo) return;
    previo = clave;
    caja.hidden = !r;
    if (!r) return;
    var eq = [r.equipo_local, r.equipo_visitante];
    var falta = function (t) { return eq.filter(function (e) { return !nombra(t, e); }); };
    var enTitulo = falta(titulo.value), enSub = falta(titulo.value + " " + subtitulo.value);
    var marcador = r.estado === "finalizado" && r.goles_local != null && r.goles_visitante != null ? " (" + r.goles_local + "-" + r.goles_visitante + ")" : "";
    var cruce = et + " " + corto(eq[0]) + " - " + corto(eq[1]) + marcador;
    caja.textContent = "";
    var p = document.createElement("p"), b = document.createElement("b"), g = document.createElement("span");
    b.textContent = !enTitulo.length ? "El titular nombra a los dos equipos." : !enSub.length ? "Los dos equipos salen entre el titular y el subtítulo." : "Falta nombrar a " + enSub.join(" y ") + ".";
    p.appendChild(b);
    p.appendChild(document.createTextNode(!enTitulo.length ? " Es lo que mejor funciona en Google." : " Ponlos en el titular si puedes: es lo que se busca en Google."));
    g.className = "nn-google-t";
    g.textContent = !enTitulo.length && titulo.value.trim() ? titulo.value.trim() : cruce;
    caja.classList.toggle("bien", !enTitulo.length);
    caja.appendChild(p);
    var l = document.createElement("small");
    l.textContent = "Así saldrá en Google";
    caja.appendChild(l);
    caja.appendChild(g);
  }
  titulo.addEventListener("input", revisar);
  subtitulo.addEventListener("input", revisar);
  tipo.addEventListener("change", revisar);
  // El partido vinculado se elige por código (sin evento): se comprueba tras cada clic y al volver al campo.
  document.addEventListener("click", function () { setTimeout(revisar, 300); });
  document.addEventListener("focusin", function () { setTimeout(revisar, 300); });
})();
