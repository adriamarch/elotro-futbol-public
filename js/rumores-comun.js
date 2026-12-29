/* Mercado de rumores: piezas compartidas por la página pública (/rumores) y el panel (Redacción > Rumores).
   Tarjeta del rumor, marcador LED de la cuenta atrás, ventana y formulario con vista previa.
   Depende de clubs.js y colores-club.js. Estilos: css/rumores.css. API: worker/src/rumores.js. */
(function () {
  "use strict";
  var LIBRE = "Sin equipo";
  var POSICIONES = ["Portero", "Defensa", "Centrocampista", "Delantero", "Entrenador"];
  var ESTADOS = {
    verificando: { t: "Verificando", d: "La redacción está comprobando si hay algo de verdad." },
    por_confirmar: { t: "Por confirmar", d: "Hay indicios sólidos, pero falta el anuncio." },
    confirmado: { t: "Confirmado", d: "Es oficial." },
    descartado: { t: "Descartado", d: "Comprobado: no era cierto." }
  };
  var PASOS = ["verificando", "por_confirmar", "confirmado"];

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function norma(s) { return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(); }
  function tr(t) { return window.EOFIdioma && EOFIdioma.t ? EOFIdioma.t(t) : t; }

  var TRAZO = {
    lupa: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/>', reloj: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    ok: '<path d="m5 12.5 4.5 4.5L19 7.5"/>', no: '<path d="M6 6l12 12M18 6 6 18"/>', fuera: '<path d="M14 5h5v5M19 5l-8 8M18 14v4a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h4"/>',
    flecha: '<path d="M4 12h15M13 6l6 6-6 6"/>', mas: '<path d="M12 5v14M5 12h14"/>', si: '<path d="M7 11v9H4v-9zM7 11l4-7a2 2 0 0 1 2 2v4h5a2 2 0 0 1 2 2.3l-1.1 6A2 2 0 0 1 17 20H7"/>',
    enviar: '<path d="M8.5 13.5 5 10l14-6-5 15-3-6zM8.5 13.5 19 4"/>', periodico: '<path d="M5 5h11v14H6a1 1 0 0 1-1-1zM16 9h3v9a1 1 0 0 1-1 1h-2M8 9h5M8 12.500h5M8 16h3"/>',
    campana: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.500 2h-15zM10 21h4"/>', foto: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="m5 17 4.500-4.500 3 3 3-3L20 17"/><circle cx="9" cy="9" r="1.300"/>', persona: '<circle cx="12" cy="8" r="3.5"/><path d="M5 20c.6-4 3.4-6 7-6s6.400 2 7 6"/>'
  };
  function ico(n) { return '<svg class="rum-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + TRAZO[n] + "</svg>"; }
  var ICO_ESTADO = { verificando: "lupa", por_confirmar: "reloj", confirmado: "ok", descartado: "no" };

  /* ---------- clubes ---------- */
  function raiz(u) { return u.indexOf("img/") === 0 ? "/" + u : u; }   // clubs.js da rutas relativas; el panel vive en /admin/
  function escudo(club, clase) {
    if (!club || norma(club) === norma(LIBRE)) return '<span class="' + clase + ' rum-sin-escudo" aria-hidden="true">' + ico("persona") + "</span>";
    var u = ""; try { u = raiz(getEscudoUrl(club)); } catch (e) { /* sin escudo */ }
    return '<img class="' + clase + '" src="' + esc(u) + '" alt="" loading="lazy" data-equipo="' + esc(club) + '" onerror="EOFRumores.escudoRoto(this)">';
  }
  function escudoRoto(img) { try { manejarErrorEscudo(img); } catch (e) { img.onerror = null; } var s = img.getAttribute("src") || ""; if (s.indexOf("img/") === 0) img.setAttribute("src", "/" + s); }
  function claro(hex) { var n = parseInt(hex.slice(1), 16); return (0.299 * (n >> 16) + 0.587 * (n >> 8 & 255) + 0.114 * (n & 255)) > 225; }
  function color(club, porDefecto) {
    var c = null; try { c = typeof coloresClub === "function" ? coloresClub(club) : null; } catch (e) { /* color neutro */ }
    if (!c || !/^#[0-9a-f]{6}$/i.test(c[0])) return porDefecto;
    return claro(c[0]) && /^#[0-9a-f]{6}$/i.test(c[1] || "") ? c[1] : c[0];
  }
  var CORTA = { hypermotion: "LaLiga Hypermotion", primera_federacion: "Primera Federación", segunda_federacion: "Segunda Federación", tercera_federacion: "Tercera Federación" };
  function todosLosClubes() {
    var vistos = {}, l = [];
    var meter = function (n, cat) { var k = norma(n); if (!k || vistos[k]) return; vistos[k] = 1; l.push({ texto: n, sub: CORTA[cat] || "", club: n, k: k }); };
    try { Object.keys(CLUBS_BY_CATEGORY).forEach(function (c) { CLUBS_BY_CATEGORY[c].forEach(function (n) { meter(typeof n === "string" ? n : n.nombre, c); }); }); } catch (e) { /* sin lista */ }
    try { Object.keys(CUSTOM_CLUBS_BY_CATEGORY).forEach(function (c) { CUSTOM_CLUBS_BY_CATEGORY[c].forEach(function (x) { meter(x.nombre, c); }); }); } catch (e) { /* sin añadidos */ }
    return l;
  }

  /* ---------- jugadores (plantillas ya publicadas en la web, sin gastar API) ---------- */
  var COMPUESTOS = /^(jose (luis|antonio|manuel|maria|miguel|carlos|angel|ramon|javier|david|francisco)|juan (carlos|antonio|manuel|jose|miguel|luis|francisco|pedro|ramon)|luis (miguel|alberto|felipe)|miguel angel|francisco javier|antonio jesus|carlos alberto|jesus manuel|angel luis|manuel jesus|pedro jose)$/;
  function nombreNatural(n) {   // Flashscore: «López Pedro» -> «Pedro López»
    var p = String(n || "").trim().split(/\s+/); if (p.length < 2) return p.join(" ");
    var k = p.length > 2 && COMPUESTOS.test(norma(p.slice(-2).join(" "))) ? 2 : 1;
    return p.slice(-k).concat(p.slice(0, -k)).join(" ");
  }
  var jugadores = null;
  function cargarJugadores() {
    if (!jugadores) jugadores = Promise.all(["hypermotion", "primera_federacion", "segunda_federacion"].map(function (c) {
      return fetch("/data/estadisticas/" + c + ".json").then(function (r) { return r.ok ? r.json() : null; }).then(function (d) { return d && d.jugadores || []; }).catch(function () { return []; });
    })).then(function (ls) {
      return [].concat.apply([], ls).map(function (j) { var t = nombreNatural(j.n); return { texto: t, sub: j.c, club: j.c, pos: j.pos, k: norma(t) }; });
    });
    return jugadores;
  }

  /* ---------- tiempo ---------- */
  function hace(iso) {
    var s = Math.max(0, (Date.now() - Date.parse(iso)) / 1000);
    if (s < 60) return tr("ahora mismo");
    if (s < 3600) return tr("hace " + Math.floor(s / 60) + " min");
    if (s < 86400) return tr("hace " + Math.floor(s / 3600) + " h");
    if (s < 172800) return tr("ayer");
    return fecha(iso);
  }
  function fecha(iso, hora) {
    var o = { timeZone: "Europe/Madrid", day: "numeric", month: "short" }; if (hora) { o.hour = "2-digit"; o.minute = "2-digit"; }
    return new Date(iso).toLocaleDateString(document.documentElement.lang || "es", o);
  }

  /* ---------- tarjeta ---------- */
  function franja(r) {
    var pal = function (c) { return c || "?"; };
    return '<div class="rum-franja" style="--a:' + color(r.origen, "#3a5878") + ";--b:" + color(r.destino, "#14304f") + '">' +
      '<span class="rum-disco rum-disco-a">' + escudo(r.origen, "rum-escudo") + "</span>" +
      '<span class="rum-via" aria-hidden="true"><i></i></span>' +
      '<span class="rum-disco rum-disco-b">' + escudo(r.destino, "rum-escudo") + "</span>" +
      (r.estado === "confirmado" ? '<span class="rum-sello" aria-hidden="true">Oficial</span>' : "") + "</div>" +
      '<div class="rum-clubes"><span translate="no">' + esc(pal(r.origen)) + '</span><span class="rum-a">' + ico("flecha") + '<span class="rum-sr">a</span></span><span translate="no">' + esc(pal(r.destino)) + "</span></div>";
  }
  function chip(estado) { return '<span class="rum-chip e-' + estado + '">' + ico(ICO_ESTADO[estado]) + "<span>" + ESTADOS[estado].t + "</span></span>"; }
  function pasos(estado) {
    if (estado === "descartado") return "";
    var n = PASOS.indexOf(estado);
    return '<ol class="rum-pasos e-' + estado + '" aria-label="Estado del rumor">' + PASOS.map(function (p, i) {
      return '<li class="' + (i < n ? "hecho" : i === n ? "aqui" : "") + '"' + (i === n ? ' aria-current="step"' : "") + "><i></i><span>" + ESTADOS[p].t + "</span></li>";
    }).join("") + "</ol>";
  }
  function votos(r, cerrado) {
    var total = r.si + r.no, pc = total ? Math.round(r.si * 100 / total) : 0, fin = cerrado || r.estado === "confirmado";
    var bar = '<div class="rum-fe" style="--fe:' + (total ? pc : 50) + '%"' + (total ? "" : " data-vacio") + '><i></i></div>';
    var pie = total ? "<p class=\"rum-fe-t\"><b>" + pc + " %</b> <span>se lo cree</span> · <span>" + total + (total === 1 ? " voto" : " votos") + "</span></p>" : '<p class="rum-fe-t"><span>' + (fin ? "Sin votos" : "¿Te lo crees? Vota el primero") + "</span></p>";
    return '<div class="rum-votos">' + (fin ? "" : '<div class="rum-bots"><button type="button" class="rum-v rum-v-si" data-voto="1" aria-pressed="' + (r.mi_voto === 1) + '">' + ico("si") + "<span>Me lo creo</span></button>" +
      '<button type="button" class="rum-v rum-v-no" data-voto="-1" aria-pressed="' + (r.mi_voto === -1) + '">' + ico("si") + "<span>No me lo creo</span></button></div>") + bar + pie + "</div>";
  }
  function tarjeta(r, o) {
    o = o || {};
    var quien = r.de === "redaccion" ? "Redacción" : r.quien ? '<b translate="no">' + esc(r.quien) + "</b>" : "Un lector";
    return '<article class="rum-carta e-' + r.estado + (r.oculto ? " oculta" : "") + '" data-id="' + r.id + '">' + franja(r) +
      '<div class="rum-cuerpo"><p class="rum-tipo">' + "<span>" + (r.tipo === "cesion" ? "Cesión" : "Fichaje") + "</span>" + (r.posicion ? " · <span>" + esc(r.posicion) + "</span>" : "") + "</p>" +
      '<h3 class="rum-jugador" translate="no">' + (o.previa ? "<span>" + (esc(r.jugador) || "Nombre del jugador") + "</span>" : o.enlace ? '<a href="' + esc(o.enlace) + '">' + esc(r.jugador) + "</a>" : '<button type="button" data-abrir="' + r.id + '">' + esc(r.jugador) + "</button>") + "</h3>" +
      (r.oculto ? '<p class="rum-aviso">' + (r.estado === "descartado" ? "Descartado por la redacción. Solo lo ves tú." : "La redacción lo revisará antes de publicarlo. De momento solo lo ves tú.") + "</p>" : pasos(r.estado)) +
      '<p class="rum-fuente">' + ico("periodico") + '<span translate="no">' + (esc(r.fuente) || "Fuente del rumor") + "</span></p>" +
      (o.previa || o.enlace || r.oculto ? "" : votos(r, o.cerrado)) +
      (o.previa ? "" : '<p class="rum-pie"><span>' + quien + "</span><time datetime=\"" + esc(r.creado) + '">' + hace(r.creado) + "</time></p>") + "</div></article>";
  }
  function historial(r) {
    return '<ol class="rum-hist">' + r.historial.slice().reverse().map(function (h) {
      return '<li class="e-' + h.estado + '"><b>' + ESTADOS[h.estado].t + "</b><time datetime=\"" + esc(h.fecha) + '">' + fecha(h.fecha, true) + "</time>" + (h.nota ? '<p translate="no">' + esc(h.nota) + "</p>" : "") + "</li>";
    }).join("") + "</ol>";
  }

  /* ---------- marcador LED, como la tablilla del cuarto árbitro ---------- */
  var LED = ["0e11131519110e", "040c040404040e", "0e11010204081f", "1f02040201110e", "02060a121f0202", "1f101e0101110e", "0608101e11110e", "1f010204080808", "0e11110e11110e", "0e11110f01020c"].map(function (h) {
    var b = ""; for (var i = 0; i < 14; i += 2) b += ("00000" + parseInt(h.substr(i, 2), 16).toString(2)).slice(-5); return b;
  });
  function ledHTML(n) { var c = ""; for (var i = 0; i < 35; i++) c += '<circle cx="' + (i % 5 * 10 + 5) + '" cy="' + ((i / 5 | 0) * 10 + 5) + '" r="4"/>'; return "<span>" + new Array(n + 1).join('<svg class="rum-led" viewBox="0 0 50 70" aria-hidden="true">' + c + "</svg>") + "</span>"; }
  function ledPoner(caja, texto) {
    var ds = caja.querySelectorAll(".rum-led");
    for (var d = 0; d < ds.length; d++) {
      if (ds[d].dataset.n === texto[d]) continue; ds[d].dataset.n = texto[d];
      for (var i = 0; i < 35; i++) ds[d].children[i].setAttribute("class", LED[+texto[d]][i] === "1" ? "on" : "");
    }
  }
  /* ---------- el momento en que la cuenta llega a cero ----------
     Los dos colores entran en diagonal, como en la tarjeta de un traspaso, el balón cruza de lado a lado y, al abrirse,
     la página ya es la del mercado nuevo (alCambiar la recarga por debajo). Con las animaciones quitadas, solo recarga. */
  function sinMovimiento() { return document.documentElement.getAttribute("data-eof-anim") === "off" || matchMedia("(prefers-reduced-motion:reduce)").matches; }
  function estreno(abre, nombre, alCambiar) {
    if (sinMovimiento()) return alCambiar();
    var o = document.createElement("div");
    o.className = "rum-estreno" + (abre ? "" : " cierre"); o.setAttribute("role", "status");
    o.innerHTML = '<i class="rum-es-a"></i><i class="rum-es-b"></i><canvas aria-hidden="true"></canvas><div class="rum-es-t"><p>' + esc(nombre) + "</p><strong>" + (abre ? "¡Mercado abierto!" : "Mercado cerrado") + '</strong><span class="rum-es-via" aria-hidden="true"><b></b></span></div>';
    document.body.appendChild(o);
    var parar = abre ? papelillos(o.querySelector("canvas")) : function () {}, quitado = false;
    var quitar = function () { if (quitado) return; quitado = true; o.classList.add("fuera"); setTimeout(function () { parar(); o.remove(); }, 1500); };
    setTimeout(alCambiar, 1400); setTimeout(quitar, abre ? 3600 : 2600); o.addEventListener("click", quitar);
  }
  function papelillos(cv) {
    var x = cv.getContext("2d"), w = cv.width = innerWidth, h = cv.height = innerHeight, vivo = true, t0 = performance.now(), col = ["#ffffff", "#d1132e", "#5bb8e8", "#ffc83d", "#3dff8b"], l = [];
    for (var i = 0; i < Math.min(240, w / 5); i++) {   // salen de las dos esquinas de abajo, como cañones de confeti
      var izq = i % 2, a = (izq ? -1 : -2) * Math.PI / 3 + (Math.random() - .5) * .7, v = (.55 + Math.random() * .75) * Math.sqrt(h) * .056;
      l.push({ x: izq ? -10 : w + 10, y: h * .92, vx: Math.cos(a) * v * Math.max(1, w / h), vy: Math.sin(a) * v * 1.25, g: Math.random() * 6, vg: (Math.random() - .5) * .014, s: 6 + Math.random() * 8, c: col[i % 5], r: Math.random() * 500 });
    }
    var ant = t0;
    (function paso(t) {
      if (!vivo) return; var dt = Math.min(34, t - ant); ant = t; x.clearRect(0, 0, w, h);
      l.forEach(function (p) {
        if (t - t0 < p.r + 450) return;
        p.vy += .00105 * dt; p.vx *= Math.pow(.9988, dt); if (p.vy > .34) p.vy = .34; p.x += p.vx * dt; p.y += p.vy * dt; p.g += p.vg * dt;
        x.save(); x.translate(p.x, p.y); x.rotate(p.g); x.scale(1, Math.cos(p.g * 1.7)); x.fillStyle = p.c; x.fillRect(-p.s / 2, -p.s / 3, p.s, p.s * .66); x.restore();
      });
      requestAnimationFrame(paso);
    })(t0);
    return function () { vivo = false; };
  }
  var estrenados = {};

  /* Pinta la tablilla y la mantiene al segundo. alAcabar: se llama una vez cuando la cuenta llega a cero, con el
     estreno por encima si la tablilla está a la vista. Cuenta con la hora del servidor, no con la del aparato. */
  function tablilla(caja, m, n, alAcabar) {
    clearInterval(caja._t);
    var desfase = m.ahora ? Date.parse(m.ahora) - Date.now() : 0;
    var fin = m.abierto ? m.cierra : m.abre;
    var dos = function (x) { return ("0" + x).slice(-2); };
    caja.className = "rum-tablilla " + (m.abierto ? "abierto" : "cerrado");
    if (!fin) {
      caja.innerHTML = '<p class="rum-tab-t">Mercado abierto</p><div class="rum-tab-n"><div data-g="n">' + ledHTML(3) + "<small>rumores en juego</small></div></div>";
      ledPoner(caja.querySelector("[data-g]"), ("00" + Math.min(999, n)).slice(-3)); return;
    }
    caja.innerHTML = '<p class="rum-tab-t">' + (m.abierto ? "El mercado cierra en" : "El mercado abre en") + '</p><div class="rum-tab-n" role="timer" aria-label="' + fecha(fin, true) + '">' +
      [["d", "días"], ["h", "horas"], ["m", "min"], ["s", "seg"]].map(function (g) { return '<div data-g="' + g[0] + '">' + ledHTML(g[0] === "d" && Date.parse(fin) - Date.now() > 99 * 864e5 ? 3 : 2) + "<small>" + g[1] + "</small></div>"; }).join("") + '</div><p class="rum-tab-f">' +
      new Date(fin).toLocaleDateString(document.documentElement.lang || "es", { timeZone: "Europe/Madrid", weekday: "long", day: "numeric", month: "long" }) + "</p>";
    var partes = {}; caja.querySelectorAll("[data-g]").forEach(function (x) { partes[x.dataset.g] = x; });
    var largo = partes.d.querySelectorAll(".rum-led").length;
    var paso = function () {
      var s = Math.max(0, Math.ceil((Date.parse(fin) - Date.now() - desfase) / 1000));
      caja.classList.toggle("final", s > 0 && s <= 10);
      ledPoner(partes.d, ("000" + Math.floor(s / 86400)).slice(-largo)); ledPoner(partes.h, dos(Math.floor(s / 3600) % 24)); ledPoner(partes.m, dos(Math.floor(s / 60) % 60)); ledPoner(partes.s, dos(s % 60));
      if (s) return;
      clearInterval(caja._t); if (!alAcabar) return;
      var r = caja.getBoundingClientRect(), visto = !document.hidden && r.top < innerHeight && r.bottom > 0 && !document.querySelector("dialog[open]");
      if (!visto || estrenados[fin]) return void setTimeout(alAcabar, 1500);
      estrenados[fin] = 1; caja.classList.add("cero");
      setTimeout(function () { estreno(!m.abierto, m.abierto ? m.nombre : m.proximo, alAcabar); }, 900);
    };
    paso(); caja._t = setInterval(paso, 1000);
  }

  /* ---------- ventana ---------- */
  function ventana(html, clase) {
    var d = document.createElement("dialog");
    d.className = "rum-dlg " + (clase || "");
    d.innerHTML = '<button type="button" class="rum-x" data-cerrar aria-label="Cerrar">' + ico("no") + "</button>" + html;
    document.body.appendChild(d);
    var abajo = null;
    d.addEventListener("pointerdown", function (e) { abajo = e.target; });
    d.addEventListener("click", function (e) { if (e.target.closest("[data-cerrar]") || (e.target === d && abajo === d && !d.dataset.sucio)) d.close(); });
    // En el panel, Escape también cambia de sección: aquí solo cierra la ventana.
    d.addEventListener("keydown", function (e) { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); d.close(); } });
    d.addEventListener("close", function () { document.documentElement.classList.remove("rum-fijo"); d.remove(); });
    document.documentElement.classList.add("rum-fijo");
    d.showModal();
    return d;
  }

  /* ---------- campo con sugerencias ---------- */
  var nCombo = 0;
  function combo(input, buscar, elegir) {
    var id = "rumLista" + (++nCombo), ul = document.createElement("ul"), items = [], act = -1, turno = 0;
    ul.id = id; ul.className = "rum-lista"; ul.hidden = true; ul.setAttribute("role", "listbox"); ul.setAttribute("aria-label", "Sugerencias");
    input.parentNode.appendChild(ul);
    [["role", "combobox"], ["aria-autocomplete", "list"], ["aria-expanded", "false"], ["aria-controls", id], ["autocomplete", "off"]].forEach(function (a) { input.setAttribute(a[0], a[1]); });
    function cerrar() { turno++; ul.hidden = true; act = -1; input.setAttribute("aria-expanded", "false"); input.removeAttribute("aria-activedescendant"); }
    function marcar(i) { act = i; [].forEach.call(ul.children, function (li, k) { li.setAttribute("aria-selected", String(k === i)); if (k === i) { input.setAttribute("aria-activedescendant", li.id); li.scrollIntoView({ block: "nearest" }); } }); }
    function pick(i) { var x = items[i]; if (!x) return; input.value = x.texto; cerrar(); elegir(x); }
    function abrir() {
      var t = ++turno;
      Promise.resolve(buscar(norma(input.value))).then(function (l) {
        if (t !== turno || document.activeElement !== input) return;
        items = l.slice(0, 7); act = -1;
        if (!items.length) { ul.hidden = true; input.setAttribute("aria-expanded", "false"); return; }
        ul.innerHTML = items.map(function (x, i) { return '<li role="option" id="' + id + "-" + i + '" data-i="' + i + '" aria-selected="false">' + escudo(x.club, "rum-op-e") + "<span><b>" + esc(x.texto) + "</b>" + (x.sub ? "<small>" + esc(x.sub) + "</small>" : "") + "</span></li>"; }).join("");
        ul.hidden = false; input.setAttribute("aria-expanded", "true");
      });
    }
    input.addEventListener("input", abrir); input.addEventListener("focus", abrir);
    input.addEventListener("blur", cerrar);
    ul.addEventListener("pointerdown", function (e) { e.preventDefault(); });
    ul.addEventListener("click", function (e) { var li = e.target.closest("[data-i]"); if (li) pick(+li.dataset.i); });
    input.addEventListener("keydown", function (e) {
      if (ul.hidden) { if (e.key === "ArrowDown") { e.preventDefault(); abrir(); } return; }
      if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); marcar((act + (e.key === "ArrowDown" ? 1 : items.length - (act < 0 ? 0 : 1))) % items.length); }
      else if (e.key === "Enter" && act >= 0) { e.preventDefault(); pick(act); }
      else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); cerrar(); }
    });
  }
  function filtrarLista(l, q) {
    var ps = q.split(" ").filter(Boolean); if (!ps.length) return [];
    return l.filter(function (x) { var w = " " + x.k; return ps.every(function (p) { return w.indexOf(" " + p) >= 0; }); }).sort(function (a, b) { return (b.k.indexOf(q) === 0) - (a.k.indexOf(q) === 0) || a.texto.localeCompare(b.texto, "es"); });
  }

  /* ---------- formulario con vista previa en vivo ----------
     o = { titulo, intro, inicial, conEstado, boton, enviar(datos) -> Promise (lanza { message, campo }) } */
  function formulario(o) {
    var v = Object.assign({ tipo: "fichaje", jugador: "", posicion: "", origen: "", destino: "", fuente: "", fuente_url: "", detalles: "", estado: "verificando" }, o.inicial || {});
    var campo = function (k, et, attrs, ayuda) { return '<div class="rum-campo" data-campo="' + k + '"><label for="rumF_' + k + '">' + et + '</label><div class="rum-in"><input id="rumF_' + k + '" name="' + k + '" value="' + esc(v[k]) + '" ' + attrs + "></div>" + (ayuda ? "<small>" + ayuda + "</small>" : "") + "</div>"; };
    var d = ventana('<div class="rum-form-c"><form class="rum-form" novalidate><header><h2>' + esc(o.titulo) + "</h2>" + (o.intro ? "<p>" + esc(o.intro) + "</p>" : "") + "</header>" +
      '<fieldset class="rum-seg" data-campo="tipo"><legend class="rum-sr">Tipo de operación</legend>' + [["fichaje", "Fichaje"], ["cesion", "Cesión"]].map(function (t) { return '<label><input type="radio" name="tipo" value="' + t[0] + '"' + (v.tipo === t[0] ? " checked" : "") + "><span>" + t[1] + "</span></label>"; }).join("") + "</fieldset>" +
      '<div class="rum-dos">' + campo("jugador", "Jugador", 'maxlength="60" placeholder="Nombre y apellido" required') +
      '<div class="rum-campo" data-campo="posicion"><label for="rumF_posicion">Posición <em>opcional</em></label><div class="rum-in"><select id="rumF_posicion" name="posicion"><option value="">Sin indicar</option>' + POSICIONES.map(function (p) { return "<option" + (v.posicion === p ? " selected" : "") + ">" + p + "</option>"; }).join("") + "</select></div></div></div>" +
      '<div class="rum-dos">' + campo("origen", "Está en", 'maxlength="60" placeholder="Club actual" required') + campo("destino", "Se iría a", 'maxlength="60" placeholder="Club de destino" required') + "</div>" +
      '<div class="rum-dos">' + campo("fuente", "Fuente", 'maxlength="80" placeholder="Medio, cuenta, club…" required') + campo("fuente_url", "Enlace de la fuente <em>opcional</em>", 'type="url" inputmode="url" maxlength="500" placeholder="https://…"') + "</div>" +
      '<div class="rum-campo" data-campo="detalles"><label for="rumF_detalles">Detalles <em>opcional</em></label><div class="rum-in"><textarea id="rumF_detalles" name="detalles" rows="3" maxlength="800" placeholder="Duración, condiciones, cómo va la negociación…">' + esc(v.detalles) + "</textarea></div></div>" +
      (o.conEstado ? '<div class="rum-campo" data-campo="estado"><label for="rumF_estado">Estado</label><div class="rum-in"><select id="rumF_estado" name="estado">' + PASOS.map(function (p) { return '<option value="' + p + '"' + (v.estado === p ? " selected" : "") + ">" + ESTADOS[p].t + "</option>"; }).join("") + "</select></div></div>" : "") +
      '<p class="rum-error" role="alert" hidden></p><div class="rum-form-pie"><button type="submit" class="rum-bt pri">' + ico("enviar") + "<span>" + esc(o.boton) + "</span></button></div></form>" +
      '<aside class="rum-previa" aria-hidden="true"><p>Así se verá</p><div></div></aside></div>', "rum-dlg-form");
    var f = d.querySelector("form"), previa = d.querySelector(".rum-previa > div"), err = d.querySelector(".rum-error"), clubes = todosLosClubes();
    var leer = function () { var x = {}; new FormData(f).forEach(function (val, k) { x[k] = String(val).trim(); }); return x; };
    var pintar = function () { previa.innerHTML = tarjeta(Object.assign({ id: 0, estado: "verificando", si: 0, no: 0, historial: [] }, leer()), { previa: true }); };
    var libre = { texto: LIBRE, sub: "Agente libre", club: LIBRE, k: "sin equipo agente libre" };
    combo(f.jugador, function (q) { return q.length < 2 ? [] : cargarJugadores().then(function (l) { return filtrarLista(l, q); }); }, function (x) {
      f.origen.value = x.club; if (POSICIONES.indexOf(x.pos) >= 0) f.posicion.value = x.pos; pintar(); f.destino.focus();
    });
    combo(f.origen, function (q) { return q ? filtrarLista([libre].concat(clubes), q) : [libre]; }, pintar);
    combo(f.destino, function (q) { return filtrarLista(clubes, q); }, pintar);
    f.addEventListener("input", function (e) { d.dataset.sucio = "1"; var c = e.target.closest("[data-campo]"); if (c) c.classList.remove("mal"); pintar(); });
    function fallo(x) {
      err.innerHTML = esc(x.message || "No se ha podido enviar. Inténtalo de nuevo.") + (x.accion || ""); err.hidden = false;
      var c = x.campo && f.querySelector('[data-campo="' + x.campo + '"]');
      if (c) { c.classList.add("mal"); var i = c.querySelector("input,select,textarea"); i.setAttribute("aria-invalid", "true"); i.focus(); } else err.scrollIntoView({ block: "nearest" });
    }
    f.addEventListener("submit", function (e) {
      e.preventDefault();
      var x = leer(), b = f.querySelector("[type=submit]");
      f.querySelectorAll("[aria-invalid]").forEach(function (i) { i.removeAttribute("aria-invalid"); }); err.hidden = true;
      var vacio = [["jugador", "Escribe el nombre del jugador"], ["origen", "Indica el club en el que está ahora"], ["destino", "Indica el club al que iría"], ["fuente", "Di de dónde sale el rumor: un medio, una cuenta, el propio club…"]].filter(function (c) { return !x[c[0]]; })[0];
      if (vacio) return fallo({ campo: vacio[0], message: tr(vacio[1]) });
      b.disabled = true;
      Promise.resolve().then(function () { return o.enviar(x, d); }).then(function () { d.close(); }, fallo).finally(function () { b.disabled = false; });
    });
    pintar();
    if (matchMedia("(hover:hover)").matches) f.jugador.focus();
    cargarJugadores();
    return d;
  }

  /* ---------- para redes: imagen vertical (1080 x 1350) y texto listo para pegar ---------- */
  function cargarImagen(src) {
    return new Promise(function (ok) { if (!src) return ok(null); var i = new Image(); if (/^https?:/.test(src)) i.crossOrigin = "anonymous"; i.onload = function () { ok(i); }; i.onerror = function () { ok(null); }; i.src = src; });
  }
  function escudoImagen(club) {
    if (!club || norma(club) === norma(LIBRE)) return Promise.resolve(null);
    var gen = function () { try { return cargarImagen(escudoGenerado(club)); } catch (e) { return null; } }, u = ""; try { u = raiz(getEscudoUrl(club)); } catch (e) { /* generado */ }
    return cargarImagen(u).then(function (i) { return i || gen(); });
  }
  function lineas(x, texto, ancho) {
    var l = [""]; texto.split(/\s+/).forEach(function (p) { var t = (l[l.length - 1] + " " + p).trim(); if (x.measureText(t).width > ancho && l[l.length - 1]) l.push(p); else l[l.length - 1] = t; }); return l;
  }
  /* Baja el cuerpo de letra hasta que el texto cabe en el ancho y en las líneas pedidas. */
  function ajustar(x, texto, ancho, max, cuerpo, fuente, minimo) {
    for (var c = cuerpo; ; c -= 4) { x.font = fuente.replace("$", c); var l = lineas(x, texto, ancho); if (c <= minimo || (l.length <= max && l.every(function (t) { return x.measureText(t).width <= ancho; }))) return { l: l.slice(0, max), c: c }; }
  }
  async function imagen(r) {
    var W = 1080, H = 1350, F = 620, c = document.createElement("canvas"), x = c.getContext("2d"); c.width = W; c.height = H;
    try { await Promise.all(['600 90px Oswald', '700 60px Oswald', '500 34px Inter', '600 34px Inter'].map(function (f) { return document.fonts.load(f); })); } catch (e) { /* letra de reserva */ }
    var im = await Promise.all([escudoImagen(r.origen), escudoImagen(r.destino), cargarImagen("/img/logo.png")]);
    var tit = '"Oswald","Arial Narrow",sans-serif', txt = '"Inter",Arial,sans-serif';
    x.fillStyle = "#0c1b2e"; x.fillRect(0, 0, W, H);
    // franja: los dos clubes en diagonal, igual que en la tarjeta
    x.fillStyle = color(r.destino, "#1d4468"); x.fillRect(0, 0, W, F);
    x.fillStyle = color(r.origen, "#3a5878"); x.beginPath(); x.moveTo(0, 0); x.lineTo(640, 0); x.lineTo(440, F); x.lineTo(0, F); x.fill();
    x.strokeStyle = "#0c1b2e"; x.lineWidth = 16; x.beginPath(); x.moveTo(643, -10); x.lineTo(437, F + 10); x.stroke();
    x.strokeStyle = "#fff"; x.lineWidth = 6; x.setLineDash([20, 16]); x.beginPath(); x.moveTo(250, F); x.lineTo(830, F); x.stroke(); x.setLineDash([]);
    [[250, im[0]], [830, im[1]]].forEach(function (d) {
      x.fillStyle = "#0c1b2e"; x.beginPath(); x.arc(d[0], F, 172, 0, 7); x.fill(); x.fillStyle = "#fff"; x.beginPath(); x.arc(d[0], F, 156, 0, 7); x.fill();
      if (d[1]) { var e = Math.min(196 / d[1].width, 196 / d[1].height), w = d[1].width * e, h = d[1].height * e; x.drawImage(d[1], d[0] - w / 2, F - h / 2, w, h); }
      else { x.strokeStyle = "#5a6270"; x.lineWidth = 11; x.lineCap = "round"; x.beginPath(); x.arc(d[0], F - 32, 34, 0, 7); x.stroke(); x.beginPath(); x.arc(d[0], F + 82, 66, Math.PI * 1.08, Math.PI * 1.92); x.stroke(); x.lineCap = "butt"; }
    });
    x.fillStyle = "#fff"; x.beginPath(); x.arc(540, F, 22, 0, 7); x.fill(); x.fillStyle = "#d1132e"; x.beginPath(); x.arc(540, F, 14, 0, 7); x.fill();
    if (im[2]) { var lh = 118; x.fillStyle = "#0c1b2e"; x.fillRect(48, 44, im[2].width * lh / im[2].height + 40, lh + 28); x.drawImage(im[2], 68, 58, im[2].width * lh / im[2].height, lh); }
    // estado, siempre a la vista: que nadie tome un rumor por una noticia
    var est = { verificando: ["RUMOR · VERIFICANDO", "#5bb8e8", "#0c1b2e"], por_confirmar: ["RUMOR · POR CONFIRMAR", "#ffc83d", "#0c1b2e"], confirmado: ["OFICIAL", "#fff", "#14783f"] }[r.estado] || ["RUMOR", "#5bb8e8", "#0c1b2e"];
    x.textAlign = "center"; x.textBaseline = "middle"; x.font = "600 42px " + tit; var ew = x.measureText(est[0]).width + 60;
    x.fillStyle = est[1]; x.fillRect(W - 48 - ew, 44, ew, 78); x.fillStyle = est[2]; x.fillText(est[0], W - 48 - ew / 2, 85);
    [[250, r.origen], [830, r.destino]].forEach(function (d) { var a = ajustar(x, d[1], 420, 2, 38, "600 $px " + txt, 24); x.fillStyle = "#fff"; a.l.forEach(function (t, i) { x.fillText(t, d[0], F + 222 + i * (a.c + 10)); }); });
    x.fillStyle = "#a8dcf5"; x.font = "500 38px " + txt; x.fillText((r.tipo === "cesion" ? "Cesión" : "Fichaje") + (r.posicion ? " · " + r.posicion : ""), W / 2, 962);
    var n = ajustar(x, r.jugador, 960, 1, 128, "600 $px " + tit, 92);   // en una línea si cabe grande; si no, en dos
    if (n.l.join(" ") !== r.jugador.trim().replace(/\s+/g, " ") || x.measureText(n.l[0]).width > 960) n = ajustar(x, r.jugador, 960, 2, 84, "600 $px " + tit, 44);
    x.fillStyle = "#fff"; n.l.forEach(function (t, i) { x.fillText(t, W / 2, 1092 + (i - (n.l.length - 1) / 2) * n.c * 1.14); });
    var f = ajustar(x, "Fuente: " + r.fuente, 900, 1, 32, "500 $px " + txt, 20); x.fillStyle = "#c9d5e3"; x.fillText(f.l[0], W / 2, 1222);
    x.fillStyle = "#d1132e"; x.fillRect(0, H - 74, W, 74); x.fillStyle = "#fff"; x.font = "600 34px " + txt; x.fillText("elotrofutbol.eu/rumores", W / 2, H - 36);
    return new Promise(function (ok, mal) { c.toBlob(function (b) { b ? ok(b) : mal(new Error("No se ha podido crear la imagen.")); }, "image/png"); });
  }
  async function bajarImagen(r) {
    var b = await imagen(r), a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = "rumor-" + norma(r.jugador).replace(/ /g, "-") + ".png";
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
  }
  function textoRedes(r) {
    var libre = norma(r.origen) === norma(LIBRE), url = "https://elotrofutbol.eu/rumores?r=" + r.id, ces = r.tipo === "cesion";
    if (r.estado === "confirmado") return "OFICIAL | " + r.jugador + ", nuevo jugador de " + r.destino + ". " + (libre ? "Llega libre." : ces ? "Llega cedido por " + r.origen + "." : "Llega desde " + r.origen + ".") + "\n\n" + (r.noticia_url || url);
    return "RUMOR | " + r.jugador + (libre ? ", sin equipo, podría firmar por " + r.destino : (ces ? " podría salir cedido de " : " podría pasar de ") + r.origen + " a " + r.destino) + ", según " + r.fuente + ". Estado: " + ESTADOS[r.estado].t.toLowerCase() + ".\n\n¿Te lo crees? Vota: " + url;
  }

  window.EOFRumores = { imagen: imagen, bajarImagen: bajarImagen, textoRedes: textoRedes, esc: esc, norma: norma, ico: ico, chip: chip, escudo: escudo, escudoRoto: escudoRoto, ESTADOS: ESTADOS, tarjeta: tarjeta, franja: franja, pasos: pasos, votos: votos, historial: historial, hace: hace, fecha: fecha, color: color, tablilla: tablilla, estreno: estreno, ventana: ventana, formulario: formulario };
})();
