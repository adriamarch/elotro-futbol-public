/* mi-equipo.js — «Tu equipo primero». El lector elige un club en Mi cuenta > Preferencias (se guarda solo en su navegador) y en la
   portada salen arriba su próximo partido, el último y sus noticias. En la ficha del club hay otro botón para elegirlo, que sirve también sin cuenta. */
(function () {
  "use strict";
  var CLAVE = "eof_mi_equipo", OCULTO = "eof_mi_equipo_no";
  function leer() { try { var e = JSON.parse(localStorage.getItem(CLAVE) || "null"); return e && e.club && e.cat ? e : null; } catch (_) { return null; } }
  function guardar(e) { try { e ? localStorage.setItem(CLAVE, JSON.stringify({ club: e.club, cat: e.cat })) : localStorage.removeItem(CLAVE); return true; } catch (_) { return false; } }
  var ESTRELLA = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.200-2.700-5.200 2.700 1-5.8L3.6 9.700l5.8-.8z"/></svg>';
  function pintarColores(el, club) {
    var c = typeof coloresClub === "function" ? coloresClub(club) : null;
    if (!c) return false;
    el.style.setProperty("--club-1", c[0]); el.style.setProperty("--club-2", c[1]); el.classList.add("con-colores");
    return true;
  }

  /* ---------- Ficha del club: colores y botón ---------- */
  function ficha() {
    var hero = document.getElementById("clubHero"), club = new URLSearchParams(location.search).get("club"), cat = new URLSearchParams(location.search).get("cat");
    if (!hero || !club || !cat || hero.dataset.miEquipo) return !!hero;
    hero.dataset.miEquipo = "1";
    pintarColores(hero, club); pintarColores(document.body, club);
    var zona = hero.querySelector(".club-hero-acciones"); if (!zona) return true;
    var b = document.createElement("button"); b.type = "button"; b.className = "btn-mi-equipo";
    function pinta() { var mio = leer(), si = !!mio && mio.club === club; b.setAttribute("aria-pressed", String(si)); b.innerHTML = ESTRELLA + "<span>" + (si ? "Es mi equipo" : "Elegir como mi equipo") + "</span>"; }
    b.onclick = function () {
      var mio = leer(), si = !!mio && mio.club === club;
      if (guardar(si ? null : { club: club, cat: cat }) && !si && window.EOF && EOF.toast) EOF.toast("Hecho: lo verás el primero en la portada.", "exito");
      pinta();
    };
    pinta(); zona.appendChild(b);
    return true;
  }
  if (new URLSearchParams(location.search).get("club")) {
    /* La ficha se monta cuando llegan los datos del club. */
    if (!ficha()) { var o = new MutationObserver(function () { if (ficha()) o.disconnect(); }); o.observe(document.documentElement, { childList: true, subtree: true }); setTimeout(function () { o.disconnect(); }, 20000); }
  }

  /* ---------- Selector (Mi cuenta > Preferencias) ---------- */
  var CATS = ["hypermotion", "primera_federacion", "segunda_federacion", "tercera_federacion"];
  function opciones(mio) {
    return '<option value="">Ninguno</option>' + CATS.map(function (c) {
      var l = getClubsForCategoria(c).slice();
      if (mio && mio.cat === c && l.indexOf(mio.club) < 0) l.push(mio.club);
      l.sort(function (a, b) { return a.localeCompare(b, "es"); });
      return l.length ? '<optgroup label="' + escapeHtml(categoriaLabel(c)) + '">' + l.map(function (n) { return '<option value="' + escapeHtml(c + "|" + n) + '" data-no-traducir>' + escapeHtml(n) + "</option>"; }).join("") + "</optgroup>" : "";
    }).join("");
  }
  function preferencia(panel) {
    var antes = panel && panel.querySelector(".eof-pref-grupo"); if (!antes || panel.querySelector(".me-pref")) return;
    var g = document.createElement("section"); g.className = "eof-pref-grupo me-pref"; g.id = "tu-equipo";
    g.innerHTML = '<h4 class="eof-pref-grupo-titulo">Tu equipo</h4><div class="eof-pref-lista"><div class="eof-pref-fila"><span class="me-pref-escudo" aria-hidden="true"></span><div class="eof-pref-texto"><label class="eof-pref-titulo" for="mePrefSel">¿Cuál es tu equipo?</label><span class="eof-pref-ayuda">Sus partidos y sus noticias saldrán los primeros en la portada.</span></div><div class="me-sel"><select id="mePrefSel"></select></div></div></div>';
    antes.parentNode.insertBefore(g, antes);
    var sel = g.querySelector("select"), esc = g.querySelector(".me-pref-escudo");
    function pinta() {
      var e = leer(); sel.innerHTML = opciones(e); sel.value = e ? e.cat + "|" + e.club : "";
      esc.innerHTML = e ? '<img src="' + escapeHtml(getEscudoUrl(e.club)) + '" alt="" width="40" height="40" data-equipo="' + escapeHtml(e.club) + '" onerror="manejarErrorEscudo(this)">' : ESTRELLA;
    }
    sel.onchange = function () {
      var i = sel.value.indexOf("|"), ok = guardar(i < 0 ? null : { cat: sel.value.slice(0, i), club: sel.value.slice(i + 1) }); pinta();
      if (ok && i >= 0 && window.EOF && EOF.toast) EOF.toast("Hecho: lo verás el primero en la portada.", "exito");
    };
    pinta();
    if (typeof cargarCustomClubs === "function") Promise.resolve(cargarCustomClubs()).then(function () { if (document.activeElement !== sel) pinta(); });
  }
  window.EOFMiEquipo = { preferencia: preferencia };

  /* ---------- Portada ---------- */
  var caja = document.getElementById("mi-equipo");
  if (!caja) return;
  function pedir(r) { return apiFetch(r).then(function (x) { if (!x.ok) throw new Error(x.status); return x.json(); }); }
  function partido(p, etiqueta) {
    if (!p) return "";
    var vivo = p.estado === "en_juego", hay = vivo || p.estado === "finalizado";
    var esc = function (n, u) { return '<img src="' + escapeHtml(getEscudoUrl(n, u)) + '" alt="" width="34" height="34" loading="lazy" data-equipo="' + escapeHtml(n) + '" onerror="manejarErrorEscudo(this)">'; };
    return '<a class="me-partido' + (vivo ? " me-vivo" : "") + '" href="/minuto-a-minuto?id=' + encodeURIComponent(p.id) + '"><span class="me-et">' + (vivo ? '<i class="en-vivo-punto"></i>' : "") + "<span>" + etiqueta + "</span></span>" +
      '<span class="me-cruce"><span class="me-eq">' + esc(p.equipo_local, p.escudo_local_url) + "<b data-no-traducir>" + escapeHtml(p.equipo_local) + "</b></span><strong>" + (hay ? (p.goles_local == null ? "–" : p.goles_local) + " - " + (p.goles_visitante == null ? "–" : p.goles_visitante) : "vs") + '</strong><span class="me-eq">' + esc(p.equipo_visitante, p.escudo_visitante_url) + "<b data-no-traducir>" + escapeHtml(p.equipo_visitante) + "</b></span></span>" +
      '<span class="me-fecha">' + (typeof cuentaAtrasHTML === "function" && cuentaAtrasHTML(p) || (p.fecha_partido ? "<span>" + formatFecha(p.fecha_partido) + "</span>" : "<span>Fecha por confirmar</span>")) + "</span></a>";
  }
  function conCuenta() { try { return typeof sesionLectorActual === "function" && !!sesionLectorActual(); } catch (_) { return false; } }
  var turno = 0;
  function pintar() {
    var e = leer(), t = ++turno;
    caja.hidden = !e; if (!e) return;
    caja.classList.remove("con-colores"); pintarColores(caja, e.club);
    var href = enlaceEquipoHref(e.club, e.cat);
    caja.innerHTML = '<header class="me-cab"><img src="' + escapeHtml(getEscudoUrl(e.club)) + '" alt="" width="58" height="58" data-equipo="' + escapeHtml(e.club) + '" onerror="manejarErrorEscudo(this)"><div><span class="me-kicker">Tu equipo</span><h2 data-no-traducir><a href="' + href + '">' + escapeHtml(e.club) + '</a></h2></div>' + (conCuenta() ? '<a class="me-cambiar" href="/cuenta?tab=preferencias">Cambiar</a>' : '<a class="me-cambiar" href="' + href + '">Ver equipo</a>') + '</header><div class="me-cuerpo" aria-busy="true"><span class="me-hueso"></span><span class="me-hueso"></span></div>';
    var desde = temporadaDesdeHome(), q = encodeURIComponent(e.club);
    Promise.allSettled([pedir("/api/results?club=" + q + "&limit=0&desde_fecha=" + desde), pedir("/api/articles?club=" + q + "&limit=3")]).then(function (r) {
      if (t !== turno) return;
      var P = r[0].status === "fulfilled" ? r[0].value.results || [] : [], N = r[1].status === "fulfilled" ? r[1].value.articles || [] : [];
      var ts = timestampFechaPartido, vivo = P.filter(function (p) { return p.estado === "en_juego"; })[0];
      var fin = P.filter(function (p) { return p.estado === "finalizado"; }).sort(function (a, b) { return ts(b) - ts(a); })[0];
      var prox = P.filter(function (p) { return p.estado === "programado" && (inicioRealPartido(p) || ts(p) + 864e5) > Date.now() - 36e5 * 3; }).sort(function (a, b) { return ts(a) - ts(b); })[0];
      var partidos = (vivo ? partido(vivo, "En directo") : partido(prox, "Próximo partido")) + partido(fin, "Último resultado");
      var noticias = N.map(function (a) { return '<a class="me-noticia" href="' + urlNoticia(a.categoria, a.slug) + '"><b data-no-traducir>' + escapeHtml(a.titulo) + "</b><small>" + formatFecha(a.fecha_publicacion) + "</small></a>"; }).join("");
      var c = caja.querySelector(".me-cuerpo"); c.removeAttribute("aria-busy");
      if (!partidos && !noticias) { c.innerHTML = r[0].status === "rejected" && r[1].status === "rejected" ? '<p class="me-nada">No se han podido cargar los datos de tu equipo.</p>' : '<p class="me-nada">Todavía no hay partidos ni noticias de tu equipo esta temporada.</p>'; return; }
      c.innerHTML = (partidos ? '<div class="me-partidos">' + partidos + "</div>" : "") + (noticias ? '<div class="me-noticias">' + noticias + "</div>" : "");
    });
  }
  pintar();
  /* Refresco suave mientras la pestaña está a la vista. */
  if (window.EOF_VIVO) EOF_VIVO.cada("mi-equipo", function () { if (leer()) pintar(); }, 120000);
})();
