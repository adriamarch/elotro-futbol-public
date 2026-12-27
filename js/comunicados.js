/* Comunicados oficiales de ELOTROFÚTBOLTV (/comunicados y /comunicados/<slug>)
   Lee /api/comunicados (listado) y /api/comunicados/<slug> (detalle). El texto es PLANO (con **negrita** y *cursiva* opcionales): se pinta siempre
   con nodos de texto (nunca como HTML). Los párrafos se separan por línea en blanco; un bloque cuyas líneas
   empiezan por "- " o "• " se pinta como lista; las URL http(s) se convierten en enlaces. */
(function () {
  "use strict";
  var TIPOS = { comunicado: "Comunicado", aviso: "Aviso", rectificacion: "Rectificación", novedad: "Novedad" };
  var TIPOS_PLURAL = { comunicado: "Comunicados", aviso: "Avisos", rectificacion: "Rectificaciones", novedad: "Novedades" };
  var SVG = function (p, extra) {
    return '<svg class="cm-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' + (extra || 2) + '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + p + "</svg>";
  };
  var IC = {
    flecha: SVG('<path d="M5 12h14M13 6l6 6-6 6"/>', 2.4),
    atras: SVG('<path d="M19 12H5M11 6l-6 6 6 6"/>', 2.4),
    enlace: SVG('<path d="M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1"/>'),
    x: '<svg class="cm-ico" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M17.5 3h3.1l-6.8 7.7L21.8 21h-6.3l-4.9-6.4L5 21H1.9l7.3-8.3L1.5 3h6.4l4.4 5.9zm-1.1 16.2h1.7L7 4.7H5.2z"/></svg>',
    whatsapp: SVG('<path d="M3 21l1.6-4.8A8.5 8.5 0 1 1 8 19.5z"/><path d="M9 9.5c.3 2.5 2.7 4.8 5.5 5.5l1.2-1.3-2-1-.9.7c-.8-.3-1.7-1.2-2-2l.7-.9-1-2z"/>'),
    compartir: SVG('<circle cx="18" cy="5" r="2.6"/><circle cx="6" cy="12" r="2.6"/><circle cx="18" cy="19" r="2.6"/><path d="m8.3 10.7 7.4-4.4M8.3 13.3l7.4 4.4"/>'),
    imprimir: SVG('<path d="M7 9V3h10v6M7 17H5a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-2"/><rect x="7" y="14" width="10" height="7" rx="1"/>'),
    correo: SVG('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m4 7 8 6 8-6"/>'),
    indice: SVG('<path d="M4 6h16M4 12h16M4 18h10"/>'),
    lupa: SVG('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>')
  };
  var root = document.getElementById("cmRoot");
  if (!root) return;
  var reducir = false;
  try { reducir = matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (_) { /* sin matchMedia */ }

  function h(tag, cls, txt) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (txt != null) n.textContent = txt;
    return n;
  }
  function tipoOk(c) { return TIPOS[c.tipo] ? c.tipo : "comunicado"; }
  function fechaObj(f) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(f || ""));
    return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12) : null;
  }
  function fecha(f) {
    var d = fechaObj(f);
    return d ? d.toLocaleDateString("es-ES", { day: "numeric", month: "long", year: "numeric" }) : "";
  }
  function hora(f) { var t = h("time", "", fecha(f)); t.dateTime = String(f || "").slice(0, 10); return t; }
  function marcaTipo(c) {
    var m = h("div", "cm-marca");
    m.appendChild(h("span", "cm-tipo", TIPOS[tipoOk(c)]));
    if (c.fijado) m.appendChild(h("span", "cm-fijado", "Fijado"));
    else if (esNuevo(c)) m.appendChild(h("span", "cm-fijado", "Nuevo"));
    return m;
  }
  function slugDeLaUrl() {
    var m = location.pathname.match(/^\/comunicados\/([^/]+)\/?$/);
    var s = m ? m[1] : (new URLSearchParams(location.search).get("c") || "");
    try { s = decodeURIComponent(s); } catch (_) { /* se deja tal cual */ }
    return s.trim();
  }
  function estado(titulo, texto, tipo) {
    root.innerHTML = estadoHTML({
      titulo: titulo, texto: texto, tipo: tipo || "error",
      cta: '<a href="/comunicados" class="btn-volver">Ver todos los comunicados</a>'
    });
  }
  function claseTipo(c) { return "cm-t-" + tipoOk(c); }
  /* Fecha en bloque para el archivo: día grande y mes corto (el año lo da el grupo). */
  function diaMes(f) {
    var t = h("time", "cm-dia"), d = fechaObj(f);
    t.dateTime = String(f || "").slice(0, 10);
    if (!d) return t;
    t.appendChild(h("b", "", String(d.getDate())));
    t.appendChild(h("span", "", window.EOFIdioma && EOFIdioma.mesCorto ? EOFIdioma.mesCorto(d.getMonth()) : d.toLocaleDateString("es-ES", { month: "short" }).replace(".", "")));
    t.setAttribute("aria-label", fecha(f));
    return t;
  }
  function esNuevo(c) { var d = fechaObj(c.fecha); return !!d && Date.now() - d.getTime() < 7 * 864e5; }
  function url(c) { return "/comunicados/" + encodeURIComponent(c.slug); }
  function hueso(cls) { return h("span", "cm-hueso " + cls); }
  /* Silueta de la página mientras llega la respuesta: mismas medidas, sin saltos. */
  function esqueleto(lectura) {
    root.textContent = "";
    var cab = h("div", "cm-cab"), dentro = h("div", "cm-ancho");
    cab.setAttribute("role", "status");
    cab.setAttribute("aria-label", "Cargando comunicados");
    dentro.appendChild(hueso("cm-hueso-tit"));
    dentro.appendChild(hueso("cm-hueso-lin"));
    cab.appendChild(dentro);
    root.appendChild(cab);
    var z = h("div", "cm-ancho cm-hueso-zona");
    for (var i = 0; i < (lectura ? 7 : 4); i++) z.appendChild(hueso(lectura ? "cm-hueso-txt" : "cm-hueso-fila"));
    root.appendChild(z);
  }
  function minutosLectura(txt) {
    var palabras = String(txt || "").trim().split(/\s+/).filter(Boolean).length;
    return Math.max(1, Math.round(palabras / 200));
  }
  async function pedir(ruta) {
    var res = await apiFetch(ruta);
    if (res.status === 404) return { noExiste: true };
    if (!res.ok) throw new Error("Error " + res.status);
    return res.json();
  }
  function quitar(s) { return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(); }

  /* ---------- listado ---------- */
  /* Escribe el texto resaltando la búsqueda (comparando sin acentos). Siempre con nodos de texto. */
  function conMarca(el, texto, q) {
    texto = String(texto || "");
    var plano = quitar(texto), i = q && plano.length === texto.length ? plano.indexOf(q) : -1, desde = 0;
    while (i >= 0) {
      if (i > desde) el.appendChild(document.createTextNode(texto.slice(desde, i)));
      el.appendChild(h("mark", "cm-marcado", texto.slice(i, i + q.length)));
      desde = i + q.length;
      i = plano.indexOf(q, desde);
    }
    el.appendChild(document.createTextNode(texto.slice(desde)));
    return el;
  }
  function fila(c, q) {
    var a = h("a", "cm-fila " + claseTipo(c));
    a.href = url(c);
    a.appendChild(diaMes(c.fecha));
    var d = h("div", "cm-fila-txt");
    d.appendChild(marcaTipo(c));
    d.appendChild(conMarca(h("h3"), c.titulo, q));
    if (c.resumen) d.appendChild(conMarca(h("p"), sinFormato(c.resumen), q));
    a.appendChild(d);
    a.insertAdjacentHTML("beforeend", IC.flecha);
    return a;
  }
  /* El comunicado fijado (o el último) va en grande dentro de la cabecera. */
  function portada(c) {
    var a = h("a", "cm-portada " + claseTipo(c));
    a.href = url(c);
    a.appendChild(marcaTipo(c));
    a.appendChild(h("h2", "", c.titulo));
    var texto = sinFormato(c.resumen) || sinFormato(c.contenido).split(/\n{2,}/)[0];
    if (texto) a.appendChild(h("p", "", texto));
    var pie = h("div", "cm-portada-pie");
    pie.appendChild(hora(c.fecha));
    var leer = h("span", "cm-leer", "Leer comunicado");
    leer.insertAdjacentHTML("beforeend", IC.flecha);
    pie.appendChild(leer);
    a.appendChild(pie);
    return a;
  }
  async function listado() {
    fijarSeoBasico({
      titulo: "Comunicados oficiales — ELOTROFÚTBOLTV",
      descripcion: "Comunicados, avisos, rectificaciones y novedades oficiales de ELOTROFÚTBOLTV.",
      urlPath: "/comunicados",
      migas: [{ nombre: "Comunicados" }]
    });
    root.className = "cm-listado";
    esqueleto(false);
    var datos;
    try { datos = await conReintento(function () { return pedir("/api/comunicados"); }); }
    catch (_) { return estado("No se han podido cargar los comunicados", "Hay un problema de conexión. Inténtalo de nuevo en unos minutos."); }
    var items = ((datos && datos.items) || []).slice();
    items.sort(function (a, b) { return String(b.fecha).localeCompare(String(a.fecha)); });
    root.textContent = "";

    var cab = h("header", "cm-cab"), cabIn = h("div", "cm-ancho cm-cab-lista"), intro = h("div", "cm-intro");
    intro.appendChild(h("h1", "cm-tit", "Comunicados oficiales"));
    intro.appendChild(h("p", "cm-entradilla", "Posición, avisos, rectificaciones y novedades de ELOTROFÚTBOLTV como medio."));
    cabIn.appendChild(intro);
    cab.appendChild(cabIn);
    root.appendChild(cab);
    var caja = h("div", "cm-ancho cm-zona");
    root.appendChild(caja);

    if (!items.length) {
      var nada = h("div", "cm-nada");
      nada.appendChild(h("strong", "", "No hay comunicados publicados"));
      nada.appendChild(document.createTextNode("Los próximos aparecerán en esta página."));
      caja.appendChild(nada);
      return;
    }
    var principal = items.filter(function (c) { return c.fijado; })[0] || items[0];
    cabIn.appendChild(portada(principal));

    var cuentas = {};
    items.forEach(function (c) { var t = tipoOk(c); cuentas[t] = (cuentas[t] || 0) + 1; });
    var tiposPresentes = Object.keys(TIPOS).filter(function (t) { return cuentas[t]; });
    /* El filtro y la búsqueda viven en la dirección: se pueden compartir y se conservan al volver atrás. */
    var params = new URLSearchParams(location.search);
    var filtro = cuentas[params.get("tipo")] ? params.get("tipo") : "todos";
    var consulta = (params.get("q") || "").slice(0, 80), POR_TANDA = 30, tope = POR_TANDA, inp = null;
    function guardarUrl() {
      var n = new URLSearchParams();
      if (filtro !== "todos") n.set("tipo", filtro);
      if (consulta.trim()) n.set("q", consulta.trim());
      var qs = n.toString();
      try { history.replaceState(history.state, "", location.pathname + (qs ? "?" + qs : "")); } catch (_) { /* da igual */ }
    }

    if (items.length > 1) {
      var busca = h("label", "cm-buscar");
      busca.innerHTML = IC.lupa;
      inp = h("input");
      inp.type = "search";
      inp.value = consulta;
      inp.placeholder = "Buscar un comunicado…";
      inp.setAttribute("aria-label", "Buscar un comunicado");
      inp.setAttribute("enterkeyhint", "search");
      inp.oninput = function () { consulta = inp.value; tope = POR_TANDA; guardarUrl(); pintar(); };
      inp.onkeydown = function (e) { if (e.key === "Enter") { inp.blur(); caja.scrollIntoView({ behavior: reducir ? "auto" : "smooth" }); } };
      busca.appendChild(inp);
      intro.appendChild(busca);
    }

    var filtros = h("div", "cm-filtros");
    filtros.setAttribute("role", "group");
    filtros.setAttribute("aria-label", "Filtrar por tipo");
    function marcarFiltro() {
      Array.prototype.forEach.call(filtros.children, function (x) { x.setAttribute("aria-pressed", String(x.dataset.t === filtro)); });
    }
    function boton(clave, texto, n) {
      var b = h("button", "cm-filtro" + (TIPOS[clave] ? " cm-t-" + clave : ""));
      b.type = "button";
      b.dataset.t = clave;
      b.appendChild(h("span", "cm-filtro-txt", texto));
      b.appendChild(h("span", "cm-num", String(n)));
      b.onclick = function () { filtro = clave; tope = POR_TANDA; marcarFiltro(); guardarUrl(); pintar(); };
      filtros.appendChild(b);
    }
    if (tiposPresentes.length > 1) {
      boton("todos", "Todos", items.length);
      tiposPresentes.forEach(function (t) { boton(t, TIPOS_PLURAL[t], cuentas[t]); });
      marcarFiltro();
      caja.appendChild(filtros);
    } else caja.classList.add("cm-zona-sola");
    var zona = h("div", "cm-archivo");
    zona.setAttribute("aria-live", "polite");
    caja.appendChild(zona);

    function limpiar() {
      filtro = "todos"; consulta = ""; tope = POR_TANDA;
      if (inp) inp.value = "";
      marcarFiltro(); guardarUrl(); pintar();
    }
    function pintar() {
      var q = quitar(consulta.trim());
      var lista = items.filter(function (c) {
        if (filtro !== "todos" && tipoOk(c) !== filtro) return false;
        if (q) return quitar(c.titulo + " " + sinFormato(c.resumen) + " " + sinFormato(c.contenido)).indexOf(q) >= 0;
        return filtro !== "todos" || c !== principal || items.length === 1;   /* el principal ya está arriba */
      });
      zona.textContent = "";
      if (!lista.length) {
        var vacio = h("div", "cm-nada");
        vacio.appendChild(h("strong", "", "No hay comunicados con ese filtro"));
        vacio.appendChild(document.createTextNode("Prueba con otro tipo o con otra búsqueda."));
        var b = h("button", "cm-boton", "Quitar filtros");
        b.type = "button"; b.onclick = limpiar;
        vacio.appendChild(b);
        zona.appendChild(vacio);
        return;
      }
      var anio = null, grupo = null;
      lista.slice(0, tope).forEach(function (c) {
        var a = String(c.fecha || "").slice(0, 4);
        if (a !== anio) {
          anio = a;
          grupo = h("section", "cm-anio");
          grupo.appendChild(h("h2", "", a || "Sin fecha"));
          var filas = h("div");
          grupo.appendChild(filas);
          zona.appendChild(grupo);
          grupo = filas;
        }
        grupo.appendChild(fila(c, q));
      });
      if (lista.length > tope) {
        var mas = h("button", "cm-boton", "Mostrar más");
        mas.type = "button";
        mas.onclick = function () { tope += POR_TANDA; pintar(); };
        zona.appendChild(mas);
      }
    }
    pintar();
  }

  /* ---------- texto plano -> nodos (lista, párrafos, enlaces) ---------- */
  function conEnlaces(el, texto) {
    var re = /https?:\/\/[^\s<>"]+/g, ultimo = 0, m;
    while ((m = re.exec(texto))) {
      var url = m[0], cola = "";
      var f = /[.,;:!?)\]]+$/.exec(url);
      if (f) { cola = f[0]; url = url.slice(0, -cola.length); }
      var ok = false;
      try { var u = new URL(url); ok = u.protocol === "https:" || u.protocol === "http:"; } catch (_) { ok = false; }
      if (!ok) continue;
      if (m.index > ultimo) el.appendChild(document.createTextNode(texto.slice(ultimo, m.index)));
      var a = h("a", "cm-enlace", url.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, ""));
      a.href = url; a.target = "_blank"; a.rel = "noopener noreferrer nofollow";
      el.appendChild(a);
      if (cola) el.appendChild(document.createTextNode(cola));
      ultimo = m.index + m[0].length;
    }
    if (ultimo < texto.length) el.appendChild(document.createTextNode(texto.slice(ultimo)));
  }
  /* Formato en línea: ***negrita y cursiva***, **negrita**, *cursiva*. Se pinta siempre con nodos (strong/em), nunca como HTML.
     Un asterisco pegado a un espacio no abre formato, así que "* elemento" (lista) y "2 * 3" siguen siendo texto normal. */
  var RE_FORMATO = /\*\*\*([^\s*](?:[^*]*?[^\s*])?)\*\*\*|\*\*([^\s*](?:[^*]*?[^\s*])?)\*\*|\*([^\s*](?:[^*]*?[^\s*])?)\*/g;
  function conFormato(el, texto) {
    var re = new RegExp(RE_FORMATO.source, "g"), ultimo = 0, m;
    texto = String(texto || "");
    while ((m = re.exec(texto))) {
      if (m.index > ultimo) conEnlaces(el, texto.slice(ultimo, m.index));
      var dentro = m[1] || m[2] || m[3], n;
      if (m[1]) { n = document.createElement("strong"); var e1 = document.createElement("em"); conEnlaces(e1, dentro); n.appendChild(e1); }
      else { n = document.createElement(m[2] ? "strong" : "em"); conEnlaces(n, dentro); }
      el.appendChild(n);
      ultimo = m.index + m[0].length;
    }
    if (ultimo < texto.length) conEnlaces(el, texto.slice(ultimo));
  }
  /* Texto sin marcas de formato (listados, tarjetas y descripción SEO) */
  function sinFormato(t) { return String(t || "").replace(new RegExp(RE_FORMATO.source, "g"), function (_, a, b, c) { return a || b || c; }); }
  function pintarCuerpo(contenido) {
    var cuerpo = h("div", "cm-cuerpo");
    String(contenido || "").split(/\n{2,}/).forEach(function (bloque) {
      bloque = bloque.trim();
      if (!bloque) return;
      var lineas = bloque.split("\n");
      var esLista = lineas.every(function (l) { return /^\s*[-•*]\s+\S/.test(l); });
      if (esLista) {
        var ul = h("ul");
        lineas.forEach(function (l) { var li = h("li"); conFormato(li, l.replace(/^\s*[-•*]\s+/, "")); ul.appendChild(li); });
        cuerpo.appendChild(ul);
        return;
      }
      if (lineas.length > 1 && lineas.every(function (l) { return /^\s*\d{1,2}[.)]\s+\S/.test(l); })) {
        var ol = h("ol");
        ol.start = parseInt(lineas[0], 10) || 1;
        lineas.forEach(function (l) { var li = h("li"); conFormato(li, l.replace(/^\s*\d{1,2}[.)]\s+/, "")); ol.appendChild(li); });
        cuerpo.appendChild(ol);
        return;
      }
      /* Una línea suelta toda en **negrita** es un título de apartado. */
      var tit = lineas.length === 1 && /^\*\*([^*]{2,110})\*\*:?$/.exec(bloque);
      if (tit) {
        var h2 = h("h2", "", tit[1].trim().replace(/:$/, ""));
        h2.id = "apartado-" + (cuerpo.querySelectorAll("h2").length + 1);
        cuerpo.appendChild(h2);
        return;
      }
      var p = h("p");
      lineas.forEach(function (l, i) {
        if (i) p.appendChild(document.createElement("br"));
        conFormato(p, l);
      });
      cuerpo.appendChild(p);
    });
    return cuerpo;
  }

  /* ---------- barra de progreso de lectura ----------
     Fluida: las medidas del artículo se cachean (nada de getBoundingClientRect en cada scroll), el scroll solo
     fija el objetivo y un bucle de rAF acerca el valor mostrado con suavizado hasta llegar. Solo anima transform. */
  function progresoLectura(art) {
    var barra = h("div", "cm-progreso");
    barra.setAttribute("aria-hidden", "true");
    var rel = h("span"); barra.appendChild(rel);
    document.body.appendChild(barra);
    var inicio = 0, total = 0, objetivo = 0, actual = 0, raf = 0;
    function medidas() {
      inicio = art.getBoundingClientRect().top + window.pageYOffset;
      total = art.offsetHeight - window.innerHeight * 0.6;
    }
    function calcular() {
      objetivo = total > 0 ? Math.min(1, Math.max(0, (window.pageYOffset - inicio) / total)) : 1;
    }
    function pintar() {
      raf = 0;
      var d = objetivo - actual;
      if (reducir || Math.abs(d) < 0.0006) actual = objetivo;
      else actual += d * 0.22;
      rel.style.transform = "scaleX(" + actual.toFixed(4) + ")";
      if (actual !== objetivo) raf = requestAnimationFrame(pintar);
    }
    function pedir() { if (!raf) raf = requestAnimationFrame(pintar); }
    function alScroll() { calcular(); pedir(); }
    function alCambiarTamano() { medidas(); calcular(); pedir(); }
    window.addEventListener("scroll", alScroll, { passive: true });
    window.addEventListener("resize", alCambiarTamano);
    window.addEventListener("load", alCambiarTamano);
    if (window.ResizeObserver) new ResizeObserver(alCambiarTamano).observe(art);
    document.addEventListener("visibilitychange", function () {
      if (document.hidden) { if (raf) cancelAnimationFrame(raf); raf = 0; actual = objetivo; }
      else alCambiarTamano();
    });
    medidas(); calcular(); actual = objetivo;
    rel.style.transform = "scaleX(" + actual.toFixed(4) + ")";
  }

  /* ---------- detalle ---------- */
  async function detalle(slug) {
    root.className = "cm-lectura";
    esqueleto(true);
    var datos;
    try { datos = await conReintento(function () { return pedir("/api/comunicados/" + encodeURIComponent(slug)); }); }
    catch (_) { return estado("No se ha podido cargar el comunicado", "Hay un problema de conexión. Inténtalo de nuevo en unos minutos."); }
    if (datos.noExiste || !datos.item) {
      fijarSeoBasico({ titulo: "Comunicado no encontrado — ELOTROFÚTBOLTV", urlPath: "/comunicados", noindex: true });
      return estado("Comunicado no encontrado", "Puede que el enlace sea antiguo o que el comunicado se haya retirado.");
    }
    var c = datos.item;
    fijarSeoBasico({
      titulo: c.titulo + " — Comunicados de ELOTROFÚTBOLTV",
      descripcion: sinFormato(c.resumen || (c.contenido || "").replace(/\s+/g, " ").slice(0, 155)),
      urlPath: "/comunicados/" + encodeURIComponent(c.slug),
      tipo: "article",
      migas: [{ nombre: "Comunicados", url: "/comunicados" }, { nombre: c.titulo }]
    });
    root.textContent = "";
    var art = h("article", claseTipo(c));
    var cab = h("header", "cm-cab"), cabIn = h("div", "cm-ancho");
    var migas = h("nav", "cm-migas");
    migas.setAttribute("aria-label", "Ruta");
    var volver = h("a"); volver.href = "/comunicados"; volver.innerHTML = IC.atras;
    volver.appendChild(document.createTextNode("Todos los comunicados"));
    migas.appendChild(volver);
    cabIn.appendChild(migas);
    /* membrete para el papel; la imagen se carga ya para que esté lista al imprimir */
    var memb = h("div", "cm-membrete");
    memb.setAttribute("aria-hidden", "true");
    memb.innerHTML = '<img src="/img/logo-blanco.png" alt="" width="45" height="45">';
    memb.appendChild(h("b", "", "ELOTROFÚTBOLTV"));
    memb.appendChild(h("span", "", location.host.replace(/^www\./, "") + "/comunicados/" + c.slug));
    cabIn.appendChild(memb);
    cabIn.appendChild(marcaTipo(c));
    cabIn.appendChild(h("h1", "cm-tit", c.titulo));
    if (c.resumen) { var pr = h("p", "cm-entradilla"); conFormato(pr, c.resumen); cabIn.appendChild(pr); }
    var ficha = h("dl", "cm-ficha");
    function dato(nombre, valor, cls) {
      if (!valor) return;
      var d = h("div", cls); d.appendChild(h("dt", "", nombre)); d.appendChild(h("dd", "", valor)); ficha.appendChild(d);
    }
    var actualizado = c.actualizado ? fecha(String(c.actualizado).slice(0, 10)) : "";
    dato("Publicado", fecha(c.fecha));
    if (actualizado !== fecha(c.fecha)) dato("Actualizado", actualizado);
    dato("Firmado por", c.firma || "Responsable");
    dato("Lectura", minutosLectura(c.contenido) + " min", "cm-solo-pantalla");
    cab.appendChild(cabIn);
    art.appendChild(cab);

    var doc = h("div", "cm-ancho cm-doc");
    var rail = h("aside", "cm-rail"), texto = h("div", "cm-texto"), cuerpo = pintarCuerpo(c.contenido);
    rail.setAttribute("aria-label", "Datos y acciones");
    rail.appendChild(ficha);
    rail.appendChild(compartir(c));
    var ind = indice(cuerpo);
    if (ind) rail.appendChild(ind);
    doc.appendChild(rail);
    texto.appendChild(cuerpo);
    var firma = h("div", "cm-firma");
    /* ojo: logo-blanco.png es el de trazo negro (para fondo blanco) y logo.png el claro */
    firma.innerHTML = '<img class="cm-firma-cla" src="/img/logo-blanco.png" alt="" width="60" height="60" loading="lazy" decoding="async"><img class="cm-firma-osc" src="/img/logo.png" alt="" width="60" height="60" loading="lazy">';
    var quien = h("div");
    quien.appendChild(h("strong", "", c.firma || "Responsable"));
    quien.appendChild(h("span", "", "ELOTROFÚTBOLTV"));
    firma.appendChild(quien);
    texto.appendChild(firma);
    doc.appendChild(texto);
    var lado = h("aside", "cm-lado");
    doc.appendChild(lado);
    art.appendChild(doc);
    root.appendChild(art);
    progresoLectura(texto);
    otros(c, lado, texto);
  }

  /* ---------- índice de apartados (solo si el comunicado tiene tres o más) ---------- */
  function indice(cuerpo) {
    var tits = cuerpo.querySelectorAll("h2");
    if (tits.length < 3) return null;
    var nav = h("nav", "cm-indice"), ol = h("ol");
    nav.appendChild(h("h2", "", "En este comunicado"));
    nav.setAttribute("aria-label", "En este comunicado");
    Array.prototype.forEach.call(tits, function (t) {
      var li = h("li"), a = h("a", "cm-indice-a", t.textContent);
      a.href = location.pathname + location.search + "#" + t.id;
      a.onclick = function (e) {
        e.preventDefault();
        t.scrollIntoView({ behavior: reducir ? "auto" : "smooth", block: "start" });
        try { history.replaceState(history.state, "", a.href); } catch (_) { /* da igual */ }
      };
      li.appendChild(a); ol.appendChild(li);
    });
    nav.appendChild(ol);
    return nav;
  }

  /* ---------- tamaño del texto (se recuerda en este navegador) ---------- */
  var TAMANOS = [0.92, 1, 1.12, 1.25, 1.4];
  function tamanoTexto() {
    var i = 1;
    try { var g = localStorage.getItem("eof_cm_texto"); if (g !== null && TAMANOS[+g]) i = +g; } catch (_) { /* sin almacenamiento */ }
    var caja = h("div", "cm-tamano"), menos = h("button", "", "A"), mas = h("button", "", "A");
    caja.appendChild(h("span", "", "Tamaño del texto"));
    menos.type = mas.type = "button";
    menos.setAttribute("aria-label", "Texto más pequeño");
    mas.setAttribute("aria-label", "Texto más grande");
    function aplicar() {
      root.style.setProperty("--cm-esc", TAMANOS[i]);
      menos.disabled = i === 0;
      mas.disabled = i === TAMANOS.length - 1;
    }
    function mover(d) { i = Math.min(TAMANOS.length - 1, Math.max(0, i + d)); aplicar(); try { localStorage.setItem("eof_cm_texto", String(i)); } catch (_) { /* da igual */ } }
    menos.onclick = function () { mover(-1); };
    mas.onclick = function () { mover(1); };
    caja.appendChild(menos); caja.appendChild(mas);
    aplicar();
    return caja;
  }

  /* ---------- acciones: copiar, enviar, imprimir ---------- */
  function compartir(c) {
    var url = location.origin + "/comunicados/" + encodeURIComponent(c.slug), u = encodeURIComponent(url), t = encodeURIComponent(c.titulo);
    var sec = h("section", "cm-compartir");
    sec.appendChild(h("h2", "", "Compartir"));
    var ul = h("ul", "cm-acciones");
    /* extra: en móvil se oculta si el teléfono ya ofrece su propio menú de compartir */
    function accion(icono, nombre, destino, extra, corto) {
      var li = h("li", extra && navigator.share ? "cm-extra" : ""), b = h(typeof destino === "string" ? "a" : "button", "cm-accion");
      b.innerHTML = icono;
      var txt = h("span", corto ? "cm-largo" : "", nombre); b.appendChild(txt);
      if (corto) b.appendChild(h("span", "cm-corto", corto));
      if (b.tagName === "A") { b.href = destino; if (/^https/.test(destino)) { b.target = "_blank"; b.rel = "noopener"; } }
      else { b.type = "button"; b.onclick = function () { destino(txt); }; }
      li.appendChild(b); ul.appendChild(li);
    }
    accion(IC.enlace, "Copiar enlace", function (txt) {
      var hecho = function () { txt.textContent = "Enlace copiado"; setTimeout(function () { txt.textContent = "Copiar enlace"; }, 2000); };
      var aMano = function () { if (window.EOF && EOF.preguntar) EOF.preguntar("Copia el enlace manualmente:", url, { soloLectura: true, textoConfirmar: "Cerrar" }); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(hecho, aMano); else aMano();
    });
    if (navigator.share) accion(IC.compartir, "Compartir con…", function () { navigator.share({ title: c.titulo, url: url }).catch(function () {}); });
    accion(IC.whatsapp, "WhatsApp", "https://wa.me/?text=" + t + "%20" + u);
    accion(IC.x, "X", "https://x.com/intent/post?text=" + t + "&url=" + u, true);
    accion(IC.correo, "Correo", "mailto:?subject=" + t + "&body=" + u, true);
    accion(IC.imprimir, "Imprimir o guardar en PDF", function () { window.print(); }, false, "Imprimir");
    sec.appendChild(ul);
    sec.appendChild(tamanoTexto());
    return sec;
  }

  /* ---------- anterior / siguiente y otros comunicados ---------- */
  async function otros(actual, lado, texto) {
    var datos;
    try { datos = await pedir("/api/comunicados"); } catch (_) { return; }
    var todosLos = ((datos && datos.items) || []).slice().sort(function (a, b) { return String(b.fecha).localeCompare(String(a.fecha)); });
    var i = todosLos.findIndex(function (x) { return x.slug === actual.slug; });
    var vecinos = i < 0 ? [] : [[todosLos[i + 1], "Comunicado anterior", "cm-ant"], [todosLos[i - 1], "Comunicado siguiente", "cm-sig"]].filter(function (v) { return v[0]; });
    if (vecinos.length) {
      var nav = h("nav", "cm-vecinos");
      nav.setAttribute("aria-label", "Más comunicados");
      vecinos.forEach(function (v) {
        var a = h("a", "cm-vecino " + v[2]);
        a.href = "/comunicados/" + encodeURIComponent(v[0].slug);
        a.appendChild(h("span", "", v[1]));
        a.appendChild(h("strong", "", v[0].titulo));
        nav.appendChild(a);
      });
      texto.appendChild(nav);
    }
    var lista = todosLos.filter(function (x) { return x.slug !== actual.slug && !vecinos.some(function (v) { return v[0].slug === x.slug; }); }).slice(0, 4);
    var sec = h("section");
    if (!lista.length) return;
    sec.appendChild(h("h2", "", "Otros comunicados"));
    var caja = h("div", "cm-otros");
    lista.forEach(function (c) {
      var a = h("a", "cm-otro " + claseTipo(c));
      a.href = "/comunicados/" + encodeURIComponent(c.slug);
      a.appendChild(h("span", "cm-tipo", TIPOS[tipoOk(c)]));
      a.appendChild(h("strong", "", c.titulo));
      a.appendChild(h("span", "cm-otro-fecha", fecha(c.fecha)));
      caja.appendChild(a);
    });
    sec.appendChild(caja);
    lado.appendChild(sec);
  }

  /* Se imprime siempre en claro: con el tema oscuro, los márgenes de la hoja salían negros. */
  var temaAntes = null;
  function aClaro() { var d = document.documentElement; if (temaAntes === null && d.getAttribute("data-theme") === "dark") { temaAntes = "dark"; d.setAttribute("data-theme", "light"); } }
  function comoEstaba() { if (temaAntes !== null) { document.documentElement.setAttribute("data-theme", temaAntes); temaAntes = null; } }
  window.addEventListener("beforeprint", aClaro);
  window.addEventListener("afterprint", comoEstaba);

  var slug = slugDeLaUrl();
  (slug ? detalle(slug) : listado());
})();
