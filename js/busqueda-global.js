/* Buscador general: perfiles de colaboradores, comunicados, galerías y secciones de la web.
   Las noticias y los clubes los buscan layout.js (desplegable) y buscar.html, que añaden lo que devuelve esto.
   Datos: GET /api/buscar?q= (worker). Las secciones se buscan aquí, sin red. Si la API falla, se sigue sin ello. */
(function () {
  "use strict";
  if (window.EOFBuscar) return;
  var norma = function (s) { return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(); };
  /* [ruta, nombre, palabras con las que también se encuentra] */
  var SECCIONES = [
    ["clasificacion", "Clasificación", "tabla puntos liga posiciones"], ["calendario", "Calendario", "partidos resultados jornada horarios"],
    ["estadisticas", "Estadísticas", "goleadores asistencias tarjetas jugadores plantillas"], ["galerias", "Galerías", "fotos imagenes fotografias"],
    ["comunicados", "Comunicados oficiales", "avisos rectificaciones novedades prensa"], ["podcast", "Podcast", "audio programas escuchar"],
    ["resumenes", "Resúmenes y vídeos", "goles video"], ["noticias-rapidas", "Noticias rápidas", "ultima hora"],
    ["rumores", "Mercado de rumores", "fichajes cesiones traspasos altas bajas"],
    ["predicciones", "Predicciones", "porra pronosticos porras"], ["utilidades", "Utilidades", "herramientas calculadoras"],
    ["calculadora-objetivos", "Calculadora de objetivos", "ascenso descenso playoff puntos"], ["calculadora-sanciones", "Calculadora de sanciones", "tarjetas partidos suspension"],
    ["mapa-desplazamientos", "Mapa de desplazamientos", "viajes kilometros campos"], ["eliminatorias", "Eliminatorias", "copa playoff cuadro"],
    ["quienes-somos", "Quiénes somos", "equipo redaccion medio"], ["colaboradores", "Colabora con nosotros", "unirse redactor fotografo publicidad"],
    ["contacto", "Contacto de prensa", "correo email escribir"], ["transparencia", "Portal de transparencia", "equipo financiacion"],
    ["linea-editorial", "Línea editorial", "principios"], ["instalar", "Instalar la app", "aplicacion movil"],
    ["widgets", "Widgets para tu web", "insertar"], ["cuenta", "Mi cuenta", "perfil guardadas historial"],
    ["aviso-legal", "Aviso legal", "condiciones"], ["politica-privacidad", "Política de privacidad", "datos rgpd"],
    ["politica-cookies", "Política de cookies", ""], ["estado", "Estado del servicio", "caida funciona"], ["mapa-del-sitio", "Mapa del sitio", "paginas"]
  ];
  var tr = function (t) { return window.EOFIdioma ? EOFIdioma.t(t) : t; };
  function secciones(q) {
    var t = norma(q).split(" ").filter(Boolean);
    if (t.join("").length < 3) return [];
    return SECCIONES.filter(function (s) {
      var p = norma(s[1] + " " + tr(s[1]) + " " + s[2]).split(" ");   // se encuentra en castellano y en el idioma elegido
      return t.every(function (x) { return p.some(function (y) { return y.indexOf(x) === 0; }); });
    }).slice(0, 4);
  }
  var cache = {};
  /* -> [{ tipo, titulo, items: [{ href, texto, detalle, ciudad?, avatar? }] }] sin grupos vacíos */
  function buscar(q, signal) {
    var k = norma(q);
    if (cache[k]) return Promise.resolve(cache[k]);
    return apiFetch("/api/buscar?q=" + encodeURIComponent(q), { signal: signal })
      .then(function (r) { return r.ok ? r.json() : null; })
      .catch(function (e) { if (e && e.name === "AbortError") throw e; return null; })
      .then(function (d) {
        var g = grupos(q, d || {});
        if (d) cache[k] = g;
        return g;
      });
  }
  function dia(f) {
    var d = new Date(String(f || "").slice(0, 10) + "T12:00:00");
    return isNaN(d) ? "" : d.toLocaleDateString("es-ES", { day: "numeric", month: "short", year: "numeric" });
  }
  function grupos(q, d) {
    var une = function () { return [].filter.call(arguments, Boolean).join(" · "); };
    return [
      { tipo: "perfiles", titulo: "Colaboradores", items: (d.perfiles || []).map(function (p) {
        return { href: "/autor?id=" + encodeURIComponent(p.id), texto: p.nombre, foco: p.avatar_foco, avatar: p.avatar_url || "", persona: true,
          detalle: p.cargo || (p.rol === "fotografo" ? "Fotógrafo/a" : "Autor/a"), ciudad: p.ciudad || "" };
      }) },
      { tipo: "comunicados", titulo: "Comunicados", items: (d.comunicados || []).map(function (c) {
        return { href: "/comunicados/" + encodeURIComponent(c.slug), texto: c.titulo, detalle: dia(c.fecha) };
      }) },
      { tipo: "galerias", titulo: "Galerías de partidos", items: (d.galerias || []).map(function (g) {
        return { href: "/galeria/" + encodeURIComponent(g.slug), texto: g.equipo_local + " - " + g.equipo_visitante, detalle: une(dia(g.fecha_partido), g.total + (g.total === 1 ? " foto" : " fotos")) };
      }) },
      { tipo: "secciones", titulo: "Secciones de la web", items: secciones(q).map(function (s) { return { href: "/" + s[0], texto: tr(s[1]), detalle: "" }; }) }
    ].filter(function (g) { return g.items.length; });
  }
  var IR = '<svg class="search-item-ir" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>';
  function foto(i) {
    if (!i.persona) return "";
    var ini = escapeHtml(typeof iniciales === "function" ? iniciales(i.texto) || "?" : i.texto.charAt(0));
    var src = i.avatar && typeof urlExternaSegura === "function" ? urlExternaSegura(fotoOptimizada(i.avatar, 160)) : "";
    return '<span class="search-item-foto" aria-hidden="true">' + (src ? "<img" + EOF_FOCO.attrs(i.foco, "") + ' src="' + src + '" alt="" loading="lazy" onerror="this.parentNode.textContent=\'' + ini + '\'">' : ini) + "</span>";
  }
  /* Marca en el texto lo que se ha buscado, sin distinguir acentos ni mayúsculas. Devuelve HTML ya escapado. */
  function resaltar(texto, q) {
    texto = String(texto || "");
    var plano = texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    var palabras = norma(q).split(" ").filter(function (p) { return p.length > 1; });
    if (plano.length !== texto.length || !palabras.length) return escapeHtml(texto);
    var re = new RegExp("(^|[^a-z0-9])(" + palabras.join("|") + ")", "g"), html = "", ultimo = 0, m;
    while ((m = re.exec(plano))) {
      var ini = m.index + m[1].length, fin = ini + m[2].length;
      html += escapeHtml(texto.slice(ultimo, ini)) + '<mark class="search-marca">' + escapeHtml(texto.slice(ini, fin)) + "</mark>";
      ultimo = fin;
      re.lastIndex = fin;
    }
    return html + escapeHtml(texto.slice(ultimo));
  }
  function miniatura(noticia) {
    try {
      var p = EOF_FOCO.portadaDeArticulo(noticia), src = p.url ? urlExternaSegura(fotoOptimizada(p.url, 200)) : "";
      return src ? '<span class="search-item-mini" aria-hidden="true"><img' + EOF_FOCO.attrs(p.foco, "") + ' src="' + src + '" alt="" loading="lazy" onerror="this.parentNode.remove()"></span>' : "";
    } catch (_) { return ""; }
  }

  /* ---------- búsquedas recientes: solo en este navegador ---------- */
  var CLAVE = "eof_busquedas", MAX = 6;
  function recientes() {
    try { var l = JSON.parse(localStorage.getItem(CLAVE) || "[]"); return Array.isArray(l) ? l.filter(function (x) { return typeof x === "string" && x; }).slice(0, MAX) : []; }
    catch (_) { return []; }
  }
  function guardar(l) { try { if (l.length) localStorage.setItem(CLAVE, JSON.stringify(l)); else localStorage.removeItem(CLAVE); } catch (_) { /* sin almacenamiento */ } }
  function recordar(q) {
    q = String(q || "").trim().slice(0, 60);
    if (q.length < 2) return;
    guardar([q].concat(recientes().filter(function (x) { return norma(x) !== norma(q); })).slice(0, MAX));
  }

  /* ---------- pantalla inicial del buscador en móvil: recientes y accesos ---------- */
  var ICO = function (p) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + p + "</svg>"; };
  var RELOJ = ICO('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'), EQUIS = ICO('<path d="m7 7 10 10M17 7 7 17"/>');
  var ACCESOS = [
    ["clasificacion", "Clasificación", '<path d="M5 20V11M12 20V5M19 20v-6"/>'],
    ["calendario", "Calendario", '<rect x="4" y="5.5" width="16" height="14.5" rx="2"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>'],
    ["estadisticas", "Estadísticas", '<path d="M4 19h16M6 15l4-5 3.5 3L19 6"/>'],
    ["galerias", "Galerías", '<rect x="4" y="5" width="16" height="14" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="m5 17 4.5-4 3 2.5L16 12l4 4"/>'],
    ["noticias-rapidas", "Noticias rápidas", '<path d="M13 3 5.5 13.5H11L10 21l7.5-10.5H12z"/>'],
    ["comunicados", "Comunicados oficiales", '<path d="M6 3.5h8l4 4v13H6zM14 3.5v4h4M9 12h6M9 16h6"/>']
  ];
  function pintarInicio(caja, alElegir) {
    var r = recientes();
    caja.innerHTML = (r.length ? '<section class="bi-rec"><div class="bi-cab"><h2>Búsquedas recientes</h2><button type="button" class="bi-borrar" data-bi="todo">Borrar</button></div><ul>' +
      r.map(function (q, i) {
        return '<li><button type="button" class="bi-q" data-bi="ir" data-i="' + i + '">' + RELOJ + '<span translate="no" class="notranslate">' + escapeHtml(q) + '</span></button><button type="button" class="bi-x" data-bi="quitar" data-i="' + i + '" aria-label="Quitar de recientes">' + EQUIS + "</button></li>";
      }).join("") + "</ul></section>" : "") +
      '<section class="bi-ir"><h2>Ir directamente a</h2><div class="bi-accesos">' + ACCESOS.map(function (a) { return '<a href="/' + a[0] + '">' + ICO(a[2]) + "<span>" + a[1] + "</span></a>"; }).join("") + "</div></section>";
    caja.onclick = function (e) {
      var b = e.target.closest("[data-bi]");
      if (!b) return;
      var i = Number(b.dataset.i), l = recientes();
      if (b.dataset.bi === "ir") return alElegir(l[i]);
      guardar(b.dataset.bi === "todo" ? [] : l.filter(function (_, n) { return n !== i; }));
      pintarInicio(caja, alElegir);
    };
  }

  function item(i, clase, q) {
    return '<a class="search-item search-item-otro' + (i.persona ? " search-item-persona" : "") + (clase ? " " + clase : "") + '" href="' + escapeHtml(i.href) + '">' + foto(i) +
      '<span class="search-item-txt"><span class="search-item-titulo">' + resaltar(i.texto, q) + "</span>" +
      (i.detalle ? '<span class="search-item-det">' + escapeHtml(i.detalle) + (i.ciudad ? '<span class="search-item-ciudad">' + escapeHtml(i.ciudad) + "</span>" : "") + "</span>" : "") + "</span>" + IR + "</a>";
  }
  var TOPE = { perfiles: 4, comunicados: 2, galerias: 2, secciones: 2 };
  /* Se recuerda la búsqueda cuando ha servido para algo: al abrir un resultado. */
  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest("#searchResultados a"), inp = document.getElementById("searchInput");
    if (a && inp) recordar(inp.value);
  }, true);
  window.EOFBuscar = {
    buscar: buscar,
    /* desplegable de la cabecera: pocos de cada tipo */
    resaltar: resaltar, miniatura: miniatura, recordar: recordar, inicio: pintarInicio,
    lista: function (gs, q) { return gs.map(function (g) { return '<div class="search-grupo">' + g.titulo + "</div>" + g.items.slice(0, TOPE[g.tipo]).map(function (i) { return item(i, "", q); }).join(""); }).join(""); },
    /* página /buscar: por grupos, con todo */
    pagina: function (gs, q) {
      return gs.map(function (g) {
        return '<section class="busq-grupo"><h3 class="section-subtitle">' + g.titulo + '</h3><div class="busq-grupo-lista">' + g.items.map(function (i) { return item(i, "", q); }).join("") + "</div></section>";
      }).join("");
    }
  };
})();
