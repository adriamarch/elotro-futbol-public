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
// Quien busca una crónica o una previa escribe los nombres de los dos equipos. Esta caja dice de un vistazo si
// cada uno sale en el titular, enseña el resultado de Google tal y como quedará (la web completa el título sola
// con la misma regla que seoTituloPartido en _worker.js: si cambia allí, hay que cambiarla aquí) y ofrece
// titulares ya arreglados que se ponen con un clic. Solo orienta: nunca bloquea ni toca nada sin pulsar.
(function () {
  "use strict";
  var titulo = document.getElementById("titulo"), subtitulo = document.getElementById("subtitulo"), tipo = document.getElementById("tipo"), sel = document.getElementById("resultado_id");
  if (!titulo || !subtitulo || !tipo || !sel) return;
  var ETIQUETA = { previa: "Previa", cronica: "Crónica", uno_por_uno: "Uno por uno", analisis: "Análisis", rdp_previa: "Rueda de prensa", rdp_post: "Rueda de prensa" };
  var SIN_MARCADOR = { previa: 1, rdp_previa: 1 };
  var MAX = 66; // el mismo tope que usa la web
  var SI = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  var NO = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7 7 17"/></svg>';
  var caja = document.createElement("section");
  caja.className = "nn-google";
  caja.setAttribute("aria-label", "Cómo se verá en Google");
  caja.hidden = true;
  subtitulo.parentNode.insertBefore(caja, subtitulo.nextSibling);
  var esc = function (t) { return String(t == null ? "" : t).replace(/[&<>"']/g, function (c) { return "&#" + c.charCodeAt(0) + ";"; }); };
  function norm(t) { return String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(); }
  // "CD Lugo" -> "Lugo": sin las siglas del principio y del final.
  function corto(n) { return String(n || "").replace(/^(?:[A-Z]{2,4}\.?\s+)+/, "").replace(/(?:\s+(?:CF|FC|SAD|CD|UD|SD|SC))+$/, "").trim() || n; }
  function nombra(texto, equipo) {
    var t = " " + norm(texto) + " ", c = norm(corto(equipo));
    if (c && t.indexOf(" " + c + " ") >= 0) return true;
    var p = c.split(" ").sort(function (a, b) { return b.length - a.length; })[0] || "";
    return p.length >= 4 && t.indexOf(" " + p + " ") >= 0;
  }
  function escudo(eq) {
    try { return typeof escudoUrlAdmin === "function" ? escudoUrlAdmin(eq) : ""; } catch (e) { return ""; }
  }
  // Título de la pestaña y de Google (ver seoTituloPartido en _worker.js).
  function tituloGoogle(t, et, eq, marcador) {
    if (t && nombra(t, eq[0]) && nombra(t, eq[1])) {
      var dicho = norm(t).indexOf(norm(et)) >= 0;
      var conMarcador = !marcador || new RegExp("(^|\\D)" + marcador + "(\\D|$)").test(t);
      var col = [dicho ? "" : et, conMarcador ? "" : marcador].filter(Boolean).join(" ");
      var op = [];
      if (col) op.push(t + " | " + col);
      if (col && !dicho) op.push(t + " | " + et);
      if (!col) op.push(t + " — ELOTROFÚTBOLTV");
      return op.filter(function (x) { return x.length <= MAX; })[0] || t;
    }
    var cab = et + " " + corto(eq[0]) + " - " + corto(eq[1]) + (marcador ? " (" + marcador + ")" : "");
    return t && (cab + ": " + t).length <= MAX ? cab + ": " + t : cab;
  }
  // Titulares ya arreglados, a partir de lo que la persona ha escrito.
  function propuestas(t, et, eq, faltan, marcador) {
    var cruce = corto(eq[0]) + " - " + corto(eq[1]), l = [];
    if (!t) l.push(et + " " + cruce + (marcador ? " (" + marcador + ")" : ""));
    else {
      l.push(cruce + ": " + t);
      if (faltan.length === 1) l.push(t.replace(/[.\s]+$/, "") + " ante " + corto(faltan[0]));
    }
    return l.filter(function (x, i) { return l.indexOf(x) === i; });
  }
  // Descripción: el subtítulo solo vale entre 50 y 160 caracteres; si no, la web usa el arranque del texto.
  function descripcion() {
    var s = subtitulo.value.trim();
    return s.length >= 50 ? (s.length > 160 ? s.slice(0, 157).replace(/\s+\S*$/, "") + "…" : s) : "";
  }

  var previo = "", anterior = null;
  function partido() {
    var et = ETIQUETA[tipo.value], id = sel.value;
    var lista = typeof RESULTADOS_ARTICULO_TODOS !== "undefined" ? RESULTADOS_ARTICULO_TODOS || [] : [];
    return et && id ? lista.filter(function (x) { return String(x.id) === String(id); })[0] : null;
  }
  function revisar() {
    var et = ETIQUETA[tipo.value], r = partido();
    var clave = r ? [et, r.id, titulo.value, subtitulo.value, r.goles_local, r.goles_visitante, r.estado, anterior].join("|") : "";
    if (clave === previo) return;
    previo = clave;
    caja.hidden = !r;
    if (!r) { anterior = null; return; }
    var eq = [r.equipo_local, r.equipo_visitante], t = titulo.value.trim();
    var marcador = !SIN_MARCADOR[tipo.value] && r.estado === "finalizado" && r.goles_local != null && r.goles_visitante != null ? r.goles_local + "-" + r.goles_visitante : "";
    var faltan = eq.filter(function (e) { return !nombra(t, e); });
    var perdidos = faltan.filter(function (e) { return !nombra(subtitulo.value, e); });
    var estado = !faltan.length ? "bien" : !perdidos.length ? "casi" : "mal";
    var cortos = faltan.map(corto);
    var mensaje = estado === "bien" && t.length > 60 ? ["Nombra a los dos equipos, pero es largo", "Google corta los titulares a partir de unos 60 caracteres. Este tiene " + t.length + "."]
      : estado === "bien" ? ["Titular perfecto para Google", "Nombra a los dos equipos, que es lo que escribe la gente al buscar el partido."]
      : [(t ? "Falta " : "Nombra a ") + cortos.join(" y ") + " en el titular",
        estado === "casi" ? "Sale en el subtítulo, pero Google le da mucho más peso al titular." : "La gente busca el partido por el nombre de los equipos."];
    var g = tituloGoogle(t, et, eq, marcador), d = descripcion();
    var ideas = faltan.length ? propuestas(t, et, eq, faltan, marcador) : [];
    caja.className = "nn-google nn-g-" + estado;
    caja.innerHTML =
      '<div class="nn-g-cab"><div class="nn-g-msg" role="status"><b>' + esc(mensaje[0]) + "</b><span>" + esc(mensaje[1]) + "</span></div>" +
      '<ul class="nn-g-equipos">' + eq.map(function (e) {
        var ok = nombra(t, e), sub = !ok && nombra(subtitulo.value, e), src = escudo(e);
        return '<li class="' + (ok ? "si" : sub ? "sub" : "no") + '">' + (src ? '<img src="' + esc(src) + '" alt="" width="22" height="22">' : "") + "<b>" + esc(corto(e)) + "</b><i>" + (ok ? SI : NO) + "<span>" + (ok ? "En el titular" : sub ? "Solo en el subtítulo" : "No sale") + "</span></i></li>";
      }).join("") + "</ul></div>" +
      (ideas.length ? '<div class="nn-g-ideas"><span>' + (t ? "Arréglalo con un clic" : "Empieza por aquí") + "</span>" + ideas.map(function (x) {
        return '<button type="button" data-nn-g="' + esc(x) + '"><b>' + esc(x) + "</b><small" + (x.length > 60 ? ' class="largo"' : "") + ">" + x.length + " caracteres" + (x.length > 60 ? ", Google lo cortará" : "") + "</small></button>";
      }).join("") + "</div>" : "") +
      (anterior !== null ? '<button type="button" class="nn-g-deshacer" data-nn-g-deshacer>Volver a mi titular de antes</button>' : "") +
      '<figure class="nn-g-vista"><figcaption>Así se verá en Google</figcaption>' +
      '<div class="nn-g-sitio"><img src="/img/favicon.ico" alt="" width="26" height="26"><span><b>ELOTROFÚTBOLTV</b><small>elotrofutbol.eu</small></span></div>' +
      '<div class="nn-g-tit">' + esc(g) + "</div>" +
      '<p class="nn-g-desc' + (d ? "" : " vacia") + '">' + esc(d || (subtitulo.value.trim() ? "El subtítulo es muy corto (hacen falta 50 caracteres): Google usará el principio del texto." : "Sin subtítulo, Google usará el principio del texto.")) + "</p>" +
      (g !== t && t ? '<small class="nn-g-nota">' + (faltan.length ? "La web añade el cruce por ti, pero funciona mejor si está en tu titular." : "El final lo añade la web sola.") + "</small>" : "") + "</figure>";
    caja.querySelectorAll("img").forEach(function (im) { im.onerror = function () { im.remove(); }; });
  }
  caja.addEventListener("click", function (e) {
    var b = e.target.closest("[data-nn-g]"), u = e.target.closest("[data-nn-g-deshacer]");
    if (!b && !u) return;
    var previoTitulo = titulo.value;
    titulo.value = b ? b.dataset.nnG : anterior;
    anterior = b && previoTitulo.trim() ? previoTitulo : null;
    titulo.dispatchEvent(new Event("input", { bubbles: true }));
    titulo.focus();
  });
  titulo.addEventListener("input", function (e) { if (e.isTrusted) anterior = null; revisar(); });
  subtitulo.addEventListener("input", revisar);
  tipo.addEventListener("change", revisar);
  // El partido vinculado se elige por código (sin evento): se comprueba tras cada clic y al volver al campo.
  document.addEventListener("click", function () { setTimeout(revisar, 300); });
  document.addEventListener("focusin", function () { setTimeout(revisar, 300); });
})();
