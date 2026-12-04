/* Comunicados oficiales recientes, estilo "última hora".
   1) Barra FIJA arriba del todo de cualquier página pública salvo /admin y /comunicados (+ detalle) (siempre visible al bajar, como la de última hora; se carga desde layout.js):
      rota los comunicados de los 3 días posteriores a su fecha (también el día de la fecha), con aviso pulsante y anterior/siguiente.
      Solo desaparece antes si el lector la quita con la X (queda cerrada para ese comunicado; si se publica otro nuevo, vuelve a salir).
   2) Bloque en la portada (#comunicados-portada, solo si existe en la página) con los 3 más recientes.
   Lee /api/comunicados (público). Si no hay recientes o falla la red, no pinta nada. Todo con textContent. */
(function () {
  "use strict";
  if (window.__eofBarraComunicados) return;
  window.__eofBarraComunicados = true;
  var ruta = location.pathname.replace(/\/+$/, "");
  if (/^\/(admin|comunicados|acceso|cuenta|recuperar-cuenta|verificar-cuenta)(\.html)?(\/|$)/.test(ruta) || (document.body && document.body.dataset.page === "acceso") || typeof apiFetch !== "function") return;

  var DIAS_RECIENTES = 3, DIAS_FIJADO = 30, MAX_BARRA = 5, MAX_PORTADA = 3, ROTAR_MS = 7000;
  var CLAVE_CERRADA = "eof-barra-comunicados-cerrada";
  var TIPOS = { comunicado: "Comunicado oficial", aviso: "Aviso", rectificacion: "Rectificaci\u00f3n", novedad: "Novedad" };
  var reducir = false;
  try { reducir = matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (_) {}

  function el(tag, cls, txt) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (txt != null) e.textContent = txt;
    return e;
  }
  function hoyMadrid() {
    try { return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid" }).format(new Date()); }
    catch (_) { return new Date().toISOString().slice(0, 10); }
  }
  function dias(f, hoy) {
    var a = Date.parse(f + "T00:00:00Z"), b = Date.parse(hoy + "T00:00:00Z");
    return isNaN(a) || isNaN(b) ? 9999 : Math.round((b - a) / 864e5);
  }
  function etiquetaFecha(f, hoy) {
    var d = dias(f, hoy);
    if (d <= 0) return "Hoy";
    if (d === 1) return "Ayer";
    var t = new Date(f + "T12:00:00Z");
    return isNaN(t) ? "" : t.toLocaleDateString("es-ES", { day: "numeric", month: "short", timeZone: "UTC" }).replace(".", "");
  }
  function sinFormato(t) { return String(t || "").replace(/\*\*\*([^\s*](?:[^*]*?[^\s*])?)\*\*\*|\*\*([^\s*](?:[^*]*?[^\s*])?)\*\*|\*([^\s*](?:[^*]*?[^\s*])?)\*/g, function (_, a, b2, c) { return a || b2 || c; }); }
  function tipoOk(c) { return TIPOS[c.tipo] ? c.tipo : "comunicado"; }
  function enlace(c) { return "/comunicados/" + encodeURIComponent(c.slug); }
  function cerrada(slug) { try { return localStorage.getItem(CLAVE_CERRADA) === slug; } catch (_) { return false; } }
  function recordar(slug) { try { localStorage.setItem(CLAVE_CERRADA, slug); } catch (_) {} }
  function css() {
    if (document.querySelector('link[href*="barra-comunicados.css"]')) return;
    var l = document.createElement("link");
    l.rel = "stylesheet";
    l.href = "/css/barra-comunicados.css?v=4884ba74";
    document.head.appendChild(l);
  }

  /* ---------- Barra superior ---------- */
  function pintarBarra(items, hoy) {
    if (document.getElementById("barra-comunicados") || !items.length || cerrada(items[0].slug)) return;
    var barra = el("div");
    barra.id = "barra-comunicados";
    barra.setAttribute("role", "region");
    barra.setAttribute("aria-label", "Comunicados oficiales recientes");
    var franja = el("div", "bc-franja");

    var live = el("span", "bc-live");
    live.appendChild(el("span", "bc-punto"));
    live.lastChild.setAttribute("aria-hidden", "true");
    live.appendChild(el("span", "bc-live-txt", "Oficial"));
    var chip = el("span", "bc-chip");
    franja.appendChild(live);
    franja.appendChild(chip);

    var vista = el("div", "bc-vista");
    vista.setAttribute("aria-live", "off");
    var nodos = items.map(function (c, i) {
      var a = el("a", "bc-item");
      a.href = enlace(c);
      a.appendChild(el("span", "bc-fecha", etiquetaFecha(c.fecha, hoy)));
      a.appendChild(el("span", "bc-tit", c.titulo));
      if (i) { a.setAttribute("tabindex", "-1"); a.setAttribute("aria-hidden", "true"); }
      vista.appendChild(a);
      return a;
    });
    franja.appendChild(vista);

    var activo = 0, timer = null, pausa = false;
    var cont = el("span", "bc-cont");
    function mostrar(n) {
      activo = (n + nodos.length) % nodos.length;
      nodos.forEach(function (a, i) {
        var on = i === activo;
        a.classList.toggle("bc-on", on);
        if (on) { a.removeAttribute("aria-hidden"); a.removeAttribute("tabindex"); }
        else { a.setAttribute("aria-hidden", "true"); a.setAttribute("tabindex", "-1"); }
      });
      var c = items[activo], t = tipoOk(c);
      barra.className = "bc-tipo-" + t;
      chip.textContent = TIPOS[t];
      cont.textContent = (activo + 1) + "/" + nodos.length;
    }
    function arrancar() {
      parar();
      if (nodos.length < 2 || reducir) return;
      timer = setInterval(function () { if (!pausa && !document.hidden) mostrar(activo + 1); }, ROTAR_MS);
    }
    function parar() { if (timer) { clearInterval(timer); timer = null; } }

    if (nodos.length > 1) {
      var nav = el("span", "bc-nav");
      var ant = el("button", "bc-btn", "\u2039"), sig = el("button", "bc-btn", "\u203a");
      ant.type = sig.type = "button";
      ant.setAttribute("aria-label", "Comunicado anterior");
      sig.setAttribute("aria-label", "Comunicado siguiente");
      ant.onclick = function () { mostrar(activo - 1); arrancar(); };
      sig.onclick = function () { mostrar(activo + 1); arrancar(); };
      nav.appendChild(ant); nav.appendChild(cont); nav.appendChild(sig);
      franja.appendChild(nav);
    }
    var ver = el("a", "bc-ver");
    ver.href = "/comunicados";
    ver.appendChild(el("span", null, "Todos"));
    ver.insertAdjacentHTML("beforeend", '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>');
    var x = el("button", "bc-cerrar", "\u2715");
    x.type = "button";
    x.setAttribute("aria-label", "Cerrar comunicados recientes");
    x.onclick = function () { recordar(items[0].slug); parar(); barra.remove(); document.body.classList.remove("con-barra-comunicados"); };
    franja.appendChild(ver);
    franja.appendChild(x);
    barra.appendChild(franja);
    barra.addEventListener("mouseenter", function () { pausa = true; });
    barra.addEventListener("mouseleave", function () { pausa = false; });
    barra.addEventListener("focusin", function () { pausa = true; });
    barra.addEventListener("focusout", function () { pausa = false; });

    mostrar(0);
    document.body.insertBefore(barra, document.body.firstChild);
    document.body.classList.add("con-barra-comunicados"); /* barra fija: el CSS reserva su altura */
    arrancar();
  }

  /* ---------- Bloque de portada ---------- */
  var FLECHA = '<svg class="cp-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
  function pintarPortada(items, hoy) {
    var cont = document.getElementById("comunicados-portada");
    if (!cont || !items.length) return;
    var lista = items.slice(0, MAX_PORTADA);
    cont.textContent = "";
    var panel = el("div", "cp-panel");

    var cab = el("header", "cp-cab");
    var txt = el("div", "cp-cab-txt");
    var eyebrow = el("span", "cp-eyebrow");
    var punto = el("span", "bc-punto");
    punto.setAttribute("aria-hidden", "true");
    eyebrow.appendChild(punto);
    eyebrow.appendChild(document.createTextNode("Sala de prensa"));
    txt.appendChild(eyebrow);
    txt.appendChild(el("h2", "cp-titulo", "Comunicados oficiales"));
    txt.appendChild(el("p", "cp-sub", "Lo que ELOTROF\u00daTBOLTV comunica como medio: avisos, rectificaciones y novedades."));
    var todos = el("a", "cp-todos");
    todos.href = "/comunicados";
    todos.appendChild(el("span", null, "Ver todos"));
    todos.insertAdjacentHTML("beforeend", FLECHA);
    cab.appendChild(txt);
    cab.appendChild(todos);
    panel.appendChild(cab);

    var cuerpo = el("div", "cp-cuerpo cp-n-" + lista.length);

    var c0 = lista[0], t0 = tipoOk(c0);
    var dest = el("a", "cp-destacado cp-tipo-" + t0);
    dest.href = enlace(c0);
    var meta0 = el("span", "cp-meta");
    meta0.appendChild(el("span", "cp-chip", TIPOS[t0]));
    if (c0.fijado) meta0.appendChild(el("span", "cp-fijado", "Fijado"));
    meta0.appendChild(el("span", "cp-fecha", etiquetaFecha(c0.fecha, hoy)));
    dest.appendChild(meta0);
    dest.appendChild(el("strong", "cp-dest-tit", c0.titulo));
    if (c0.resumen) dest.appendChild(el("span", "cp-dest-res", sinFormato(c0.resumen)));
    var leer = el("span", "cp-leer");
    leer.appendChild(el("span", null, "Leer comunicado"));
    leer.insertAdjacentHTML("beforeend", FLECHA);
    dest.appendChild(leer);
    cuerpo.appendChild(dest);

    if (lista.length > 1) {
      var resto = el("div", "cp-resto");
      lista.slice(1).forEach(function (c) {
        var t = tipoOk(c);
        var a = el("a", "cp-card cp-tipo-" + t);
        a.href = enlace(c);
        var m = el("span", "cp-meta");
        m.appendChild(el("span", "cp-chip cp-chip-suave", TIPOS[t]));
        m.appendChild(el("span", "cp-fecha", etiquetaFecha(c.fecha, hoy)));
        a.appendChild(m);
        a.appendChild(el("strong", "cp-tit", c.titulo));
        if (c.resumen) a.appendChild(el("span", "cp-res", sinFormato(c.resumen)));
        resto.appendChild(a);
      });
      cuerpo.appendChild(resto);
    }
    panel.appendChild(cuerpo);
    cont.appendChild(panel);
    cont.hidden = false;
  }

  function iniciar() {
    css();
    apiFetch("/api/comunicados").then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
      var todos = d && d.items;
      if (!todos || !todos.length) return;
      var hoy = hoyMadrid();
      var recientes = todos.filter(function (c) {
        if (!c || !c.slug || !c.titulo || !c.fecha) return false;
        var n = dias(c.fecha, hoy);
        if (n < 0) return false; /* fecha futura: aún no toca */
        return n <= DIAS_RECIENTES || (c.fijado && n <= DIAS_FIJADO);
      });
      recientes.sort(function (a, b) {
        if (a.fecha !== b.fecha) return a.fecha < b.fecha ? 1 : -1;
        return (b.fijado ? 1 : 0) - (a.fijado ? 1 : 0);
      });
      /* La barra: SOLO los 3 días posteriores al comunicado (el fijado de 30 días cuenta solo para el bloque de portada). */
      var paraBarra = recientes.filter(function (c) { return dias(c.fecha, hoy) <= DIAS_RECIENTES; });
      pintarBarra(paraBarra.slice(0, MAX_BARRA), hoy);
      pintarPortada(recientes, hoy);
    }).catch(function () { /* sin barra */ });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", iniciar);
  else iniciar();
})();
