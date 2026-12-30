/* Selector de idioma de la web (castellano, euskera, català, galego, english).
   - Traduce la INTERFAZ (menús, botones, avisos, fechas) con los diccionarios idioma-xx.js,
     que se generan con herramientas/generar-idiomas.mjs. Las noticias siguen usando sus
     propias traducciones (noticia.html).
   - El idioma se guarda en la preferencia "idioma" de siempre (eof_prefs): es una sola.
   - Un texto sin traducir se queda en castellano. */
(function () {
  "use strict";
  var NOMBRES = { es: "Castellano", eu: "Euskara", ca: "Català", gl: "Galego", en: "English" };
  var ORDEN = ["es", "eu", "ca", "gl", "en"];
  var ARCHIVOS = { ca: "/js/idioma-ca.js?v=3d50d5e6", gl: "/js/idioma-gl.js?v=42e2fc46", eu: "/js/idioma-eu.js?v=3143e887", en: "/js/idioma-en.js?v=9fbfa09a" };
  var raiz = document.documentElement;

  function valido(c) { return ORDEN.indexOf(c) !== -1; }
  function guardado() {
    try { var p = JSON.parse(localStorage.getItem("eof_prefs") || "{}"); return p && valido(p.idioma) ? p.idioma : "es"; }
    catch (e) { return "es"; }
  }
  function deUrl() {
    try { var l = new URLSearchParams(location.search).get("lang"); return valido(l) ? l : null; } catch (e) { return null; }
  }
  var preferido = guardado();
  var actual = deUrl() || preferido;
  raiz.setAttribute("data-idioma", actual);
  /* En una noticia, <html lang> es el idioma del artículo y lo pone seo.js. */
  function fijarLang() { if (actual !== "es" && !document.getElementById("contenidoArticulo")) raiz.lang = actual; }
  fijarLang();
  /* seo.js vuelve a poner "es" al pintar cada página. */
  document.addEventListener("DOMContentLoaded", fijarLang);
  window.addEventListener("load", fijarLang);

  /* ---------- Cambiar de idioma ---------- */
  function recargarCon(cod) {
    try {
      var u = new URL(location.href);
      var esNoticia = document.body && document.body.getAttribute("data-page") === "noticia" || !!document.getElementById("contenidoArticulo");
      if (esNoticia && cod !== "es") u.searchParams.set("lang", cod); else u.searchParams.delete("lang");
      history.replaceState(history.state, "", u.pathname + u.search + u.hash);
    } catch (e) {}
    location.reload();
  }
  function cambiar(cod) {
    if (!valido(cod)) return;
    preferido = cod;
    if (window.EOFPrefs) window.EOFPrefs.fijar("idioma", cod);
    else try { var p = JSON.parse(localStorage.getItem("eof_prefs") || "{}") || {}; p.idioma = cod; localStorage.setItem("eof_prefs", JSON.stringify(p)); } catch (e) {}
    if (cod !== actual) recargarCon(cod);
  }
  /* También si se cambia desde Mi cuenta > Preferencias. */
  window.addEventListener("eof:prefs", function () {
    var g = guardado();
    if (g === preferido) return;
    preferido = g;
    setTimeout(function () { recargarCon(g); }, 150);
  });

  /* ---------- Selector ---------- */
  function opciones(clase) {
    return ORDEN.map(function (c) {
      return '<button type="button" class="' + clase + '" lang="' + c + '" data-eof-idioma="' + c + '" aria-pressed="' + (c === actual) + '">' + NOMBRES[c] + "</button>";
    }).join("");
  }
  function selectorHTML() {
    return '<div class="idioma-web" data-no-traducir>' +
      '<button type="button" class="idioma-web-btn" aria-haspopup="true" aria-expanded="false" aria-label="' + t("Idioma") + ": " + NOMBRES[actual] + '" title="' + t("Idioma") + '">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.6 2.7 3.9 5.7 3.9 9s-1.3 6.3-3.9 9c-2.6-2.7-3.9-5.7-3.9-9S9.4 5.7 12 3z"/></svg>' +
      "<span>" + actual.toUpperCase() + "</span></button>" +
      '<div class="idioma-web-menu" hidden>' + opciones("idioma-web-op") + "</div></div>";
  }
  function listaHTML() { return '<div class="idioma-web-lista" data-no-traducir>' + opciones("idioma-web-chip") + "</div>"; }
  function cerrar(foco) {
    document.querySelectorAll(".idioma-web-menu:not([hidden])").forEach(function (m) {
      m.hidden = true;
      m.previousElementSibling.setAttribute("aria-expanded", "false");
      if (foco) m.previousElementSibling.focus();
    });
  }
  document.addEventListener("click", function (e) {
    var el = e.target.closest ? e.target : null;
    var op = el && el.closest("[data-eof-idioma]");
    if (op) { cerrar(); cambiar(op.getAttribute("data-eof-idioma")); return; }
    var b = el && el.closest(".idioma-web-btn");
    if (!b) { cerrar(); return; }
    var abierto = b.getAttribute("aria-expanded") === "true";
    cerrar();
    if (!abierto) { b.nextElementSibling.hidden = false; b.setAttribute("aria-expanded", "true"); }
  });
  document.addEventListener("keydown", function (e) {
    var menu = document.querySelector(".idioma-web-menu:not([hidden])");
    if (!menu) return;
    if (e.key === "Escape") { cerrar(true); return; }
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    var ops = [].slice.call(menu.children), i = ops.indexOf(document.activeElement);
    ops[(i + (e.key === "ArrowDown" ? 1 : i < 0 ? 0 : -1) + ops.length) % ops.length].focus();
  });

  /* ---------- Traducción ---------- */
  var exactos = null, patrones = [], memoria = new Map();
  function preparar() {
    if (exactos) return true;
    var d = window.__EOF_TEXTOS;
    if (!d) return false;
    exactos = new Map();
    Object.keys(d).forEach(function (k) {
      if (!/\{n?\}/.test(k)) { exactos.set(k, d[k]); return; }
      var re = k.replace(/[.*+?^$()|[\]\\]/g, "\\$&").replace(/\{n\}/g, "(\\d[\\d.,]*)").replace(/\{\}/g, "(.+?)");
      patrones.push([new RegExp("^" + re + "$"), d[k]]);
    });
    return true;
  }

  var MES = "enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre".split(" ");
  var DIA = "domingo lunes martes miércoles jueves viernes sábado".split(" ");
  var F = {
    ca: { m: "gener febrer març abril maig juny juliol agost setembre octubre novembre desembre".split(" "), c: "gen. febr. març abr. maig juny jul. ag. set. oct. nov. des.".split(" "),
      d: "diumenge dilluns dimarts dimecres dijous divendres dissabte".split(" "), dc: "dg. dl. dt. dc. dj. dv. ds.".split(" ") },
    gl: { m: "xaneiro febreiro marzo abril maio xuño xullo agosto setembro outubro novembro decembro".split(" "), c: "xan. feb. mar. abr. maio xuño xul. ago. set. out. nov. dec.".split(" "),
      d: "domingo luns martes mércores xoves venres sábado".split(" "), dc: "dom. luns mar. mér. xov. ven. sáb.".split(" ") },
    eu: { m: "urtarrila otsaila martxoa apirila maiatza ekaina uztaila abuztua iraila urria azaroa abendua".split(" "), c: "urt. ots. mar. api. mai. eka. uzt. abu. ira. urr. aza. abe.".split(" "),
      d: "igandea astelehena asteartea asteazkena osteguna ostirala larunbata".split(" "), dc: "ig. al. ar. az. og. or. lr.".split(" ") },
    en: { m: "January February March April May June July August September October November December".split(" "), c: "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" "),
      d: "Sunday Monday Tuesday Wednesday Thursday Friday Saturday".split(" "), dc: "Sun Mon Tue Wed Thu Fri Sat".split(" ") }
  };
  function indice(lista, x) {
    x = x.toLowerCase().replace(/\.$/, "");
    for (var i = 0; i < 12 && i < lista.length; i++) if (lista[i] === x || (x.length >= 3 && x.length <= 4 && lista[i].slice(0, x.length) === x)) return i;
    return -1;
  }
  function koSufijo(a) { return /[15]$|10$/.test(a) ? "eko" : "ko"; }
  var L = "[A-Za-zÁÉÍÓÚáéíóú]+\\.?";
  var RE_FECHA = new RegExp("^(?:(" + L + "),? )?(\\d{1,2}) (de )?(" + L + ")(?: (?:de )?(\\d{4}))?(?:(?:,| a las| ·)? (\\d{1,2}:\\d{2})(?: ?h)?)?$");
  var RE_MES = new RegExp("^(" + L + ")(?: (?:de )?(\\d{4}))?$");
  function mayus(modelo, x) { return /^[A-ZÁÉÍÓÚ]/.test(modelo) ? x.charAt(0).toUpperCase() + x.slice(1) : x; }
  function fecha(s) {
    var f = F[actual], r = RE_FECHA.exec(s), m, d = -1;
    if (r) {
      m = indice(MES, r[4]);
      if (m < 0) return null;
      if (r[1]) { d = indice(DIA, r[1]); if (d < 0) return null; }
      var largo = r[4].replace(/\.$/, "").length > 4 || !!r[3], dl = r[1] && r[1].replace(/\.$/, "").length > 4;
      var dia = d < 0 ? "" : (dl ? f.d : f.dc)[d] + (actual === "en" || dl || !/\.$/.test(f.dc[d]) ? ", " : " ");
      var n = r[2], a = r[5], x;
      if (actual === "eu") x = largo
        ? (a ? a + koSufijo(a) + " " : "") + f.m[m].replace(/a$/, "aren") + " " + n + (n === "11" || n === "31" ? "" : "a")
        : (a ? a + " " : "") + f.c[m] + " " + n;
      else if (actual === "en" || !largo) x = n + " " + (largo ? f.m : f.c)[m] + (a ? " " + a : "");
      else if (actual === "ca") x = n + (/^[ao]/.test(f.m[m]) ? " d'" : " de ") + f.m[m] + (a ? " del " + a : "");
      else x = n + " de " + f.m[m] + (a ? " de " + a : "");
      return mayus(s, dia + x) + (r[6] ? ", " + r[6] : "");
    }
    r = RE_MES.exec(s);
    if (!r) return null;
    m = MES.indexOf(r[1].toLowerCase());
    if (m >= 0) {
      if (!r[2]) return mayus(s, f.m[m]);
      return mayus(s, actual === "eu" ? r[2] + koSufijo(r[2]) + " " + f.m[m] : f.m[m] + (actual === "en" ? " " : actual === "ca" ? " del " : " de ") + r[2]);
    }
    /* «ene 2026», «dic» («mar» a solas se deja: también es martes) */
    var mc = r[1].toLowerCase().replace(/\.$/, "");
    m = /^(ene|feb|mar|abr|may|jun|jul|ago|sept?|oct|nov|dic)$/.test(mc) && (r[2] || mc !== "mar") ? indice(MES, mc.slice(0, 3)) : -1;
    if (m >= 0) return mayus(s, actual === "eu" && r[2] ? r[2] + " " + f.c[m] : f.c[m] + (r[2] ? " " + r[2] : ""));
    if (!r[2]) {
      var k = r[1].toLowerCase().replace(/\.$/, "");
      d = DIA.indexOf(k);
      if (d >= 0) return mayus(s, f.d[d]);
      d = "dom lun mar mié jue vie sáb".split(" ").indexOf(k);
      if (d >= 0) return mayus(s, f.dc[d]);
    }
    return null;
  }

  /* ---------- Tiempo relativo: «Hace 1 semana», «hace un mes», «En 3 días», «hace 2 h y 5 min» ----------
     Vale para cualquier cantidad y unidad, así no hay que apuntar cada caso en las tablas.
     Cada unidad: [singular, plural, "un/una"] */
  var UNI = {
    ca: { s: ["segon", "segons", "un"], min: ["minut", "minuts", "un"], h: ["hora", "hores", "una"], d: ["dia", "dies", "un"], sem: ["setmana", "setmanes", "una"], mes: ["mes", "mesos", "un"], a: ["any", "anys", "un"] },
    gl: { s: ["segundo", "segundos", "un"], min: ["minuto", "minutos", "un"], h: ["hora", "horas", "unha"], d: ["día", "días", "un"], sem: ["semana", "semanas", "unha"], mes: ["mes", "meses", "un"], a: ["ano", "anos", "un"] },
    eu: { s: ["segundo", "segundo"], min: ["minutu", "minutu"], h: ["ordu", "ordu"], d: ["egun", "egun"], sem: ["aste", "aste"], mes: ["hilabete", "hilabete"], a: ["urte", "urte"] },
    en: { s: ["second", "seconds", "a"], min: ["minute", "minutes", "a"], h: ["hour", "hours", "an"], d: ["day", "days", "a"], sem: ["week", "weeks", "a"], mes: ["month", "months", "a"], a: ["year", "years", "a"] }
  };
  var U_ES = [[/^(s|seg|segundos?)$/, "s"], [/^(min|minutos?)$/, "min"], [/^(h|horas?)$/, "h"], [/^(d|días?)$/, "d"], [/^(sem|semanas?)$/, "sem"], [/^(mes|meses)$/, "mes"], [/^años?$/, "a"]];
  var CANT = "(\\d[\\d.]*|una?|media|pocos|pocas|unos|unas) ?(s|seg|segundos?|min|minutos?|h|horas?|d|días?|sem|semanas?|mes|meses|años?)\\.?";
  var RE_CANT = new RegExp("^" + CANT + "$", "i"), RE_REL = new RegExp("^(hace|desde hace|en|dentro de) (menos de |más de |unos |unas |casi )?" + CANT + "(?:(?: y |, | )" + CANT + ")?$", "i");
  function cantidad(num, uni) {
    var u = null, corta = /^(s|seg|min|h|d|sem)$/i.test(uni), n = num.toLowerCase();
    U_ES.forEach(function (x) { if (x[0].test(uni.toLowerCase())) u = x[1]; });
    if (!u) return null;
    var f = UNI[actual][u];
    if (corta) return n + (actual === "eu" && u === "d" ? " e" : actual === "eu" && u === "sem" ? " aste" : actual === "en" && u === "sem" ? " wk" : actual === "ca" && u === "sem" ? " set." : " " + uni);
    if (n === "un" || n === "una") return actual === "eu" ? f[0] + " bat" : f[2] + " " + f[0];
    if (n === "media") return u !== "h" ? null : { ca: "mitja hora", gl: "media hora", eu: "ordu erdi", en: "half an hour" }[actual];
    if (/^\D/.test(n)) return { ca: u === "h" || u === "sem" ? "unes " : "uns ", gl: u === "h" || u === "sem" ? "unhas " : "uns ", eu: "", en: "a few " }[actual] + f[1] + (actual === "eu" ? " batzuk" : "");
    return n + " " + (n === "1" ? f[0] : f[1]);
  }
  var MATIZ = { ca: { "menos de ": "menys de ", "más de ": "més de ", casi: "gairebé ", aprox: "uns " }, gl: { "menos de ": "menos de ", "más de ": "máis de ", casi: "case ", aprox: "uns " },
    en: { "menos de ": "less than ", "más de ": "more than ", casi: "almost ", aprox: "about " }, eu: { "menos de ": " baino gutxiago", "más de ": " baino gehiago", casi: "ia ", aprox: "gutxi gorabehera " } };
  function relativo(s) {
    var r = RE_REL.exec(s);
    if (!r) { r = RE_CANT.exec(s); return r ? cantidad(r[1], r[2]) : null; }
    var x = cantidad(r[3], r[4]), y = r[5] ? cantidad(r[5], r[6]) : "";
    if (x === null || y === null) return null;
    if (y) x += { ca: " i ", gl: " e ", eu: " eta ", en: " and " }[actual] + y;
    var m = r[2] ? r[2].toLowerCase() : "", mt = m ? MATIZ[actual][m] || MATIZ[actual][/^un/.test(m) ? "aprox" : "casi"] : "";
    x = actual === "eu" && /^(menos|más)/.test(m) ? x + mt : actual === "ca" && / de $/.test(mt) && /^u/.test(x) ? mt.slice(0, -2) + "'" + x : mt + x;
    var pasado = /hace/i.test(r[1]), desde = /^desde/i.test(r[1]);
    var out = actual === "eu" ? (pasado ? "duela " + x + (desde ? " geroztik" : "") : x + " barru")
      : actual === "en" ? (desde ? "for " + x : pasado ? x + " ago" : "in " + x)
      : actual === "ca" ? (pasado ? (desde ? "des de fa " : "fa ") : "d'aquí a ") + x
      : (pasado ? (desde ? "desde hai " : "hai ") : "en ") + x;
    return mayus(s, out);
  }

  function buscar(s, prof) {
    if (exactos.has(s)) return exactos.get(s);
    /* Título de la pestaña: "Buscar — ELOTROFÚTBOLTV" o "ELOTROFÚTBOLTV — Noticias…". */
    var m = /^(.+?)( [—|·] (?:ELOTROFÚTBOLTV|ElOtroFútbol))$/.exec(s);
    if (m) { m[3] = buscar(m[1], 1); return m[3] === null ? null : m[3] + m[2]; }
    m = /^(ELOTROFÚTBOLTV [—|] )(.+)$/.exec(s);
    if (m) { m[3] = buscar(m[2], 1); return m[3] === null ? null : m[1] + m[3]; }
    var f = fecha(s);
    if (f === null) f = relativo(s);
    if (f !== null) return f;
    var i, r;
    if (/^\d[\d.,:\/\s-]*$/.test(s)) return null;
    /* "Texto..." , "Texto →", "← Texto", "Texto:" */
    r = /^((?:[←↶＋·•|(,+-]\s*)*)([\s\S]*?)((?:\s*(?:\.\.\.|[→›…:.)·,*]))*)$/.exec(s);
    if (r && (r[1] || r[3]) && r[2] && !(r[3] === "." && /[.!?] [A-ZÁÉÍÓÚ¿¡]| · /.test(r[2]) && !exactos.has(r[2]))) { if (r[1] && r[3] && exactos.has(r[2] + r[3])) return r[1] + exactos.get(r[2] + r[3]); i = exactos.has(r[2]) ? exactos.get(r[2]) : prof < 3 ? buscar(r[2], prof + 1) : null; if (i !== null) return r[1] + i + r[3]; }
    for (i = 0; i < patrones.length; i++) {
      r = patrones[i][0].exec(s);
      /* Si un hueco se traga varias frases, no es ese texto: se prueba frase a frase más abajo. */
      if (r && !(prof < 2 && r.slice(1).some(function (v) { return /[^.]{3}[.!?] [A-ZÁÉÍÓÚ¿¡]/.test(v); }))) {
        var k = 0;
        return patrones[i][1].replace(/\{n?\}/g, function () { var v = r[++k]; var tr = prof < 3 ? buscar(v.trim(), prof + 1) : null; return tr === null ? v : tr; });
      }
    }
    /* Varias frases seguidas: se traduce cada una por su lado. */
    if (prof < 2 && /[.!?] [A-ZÁÉÍÓÚ¿¡]/.test(s)) {
      var alguna = false, frases = (s.match(/[^.!?]+(?:[.!?]+(?=\s|$)|[.!?](?=\S)[^.!?]*)*[.!?]*\s*/g) || [s]).map(function (p) {
        var limpia = p.trim(), punto = /\.$/.test(limpia) ? "." : "";
        var q = exactos.has(limpia) ? exactos.get(limpia) : null;
        if (q === null && punto) { q = buscar(limpia.slice(0, -1), 1); if (q !== null) q += punto; }
        if (q === limpia) q = null;
        if (q === null) q = buscar(limpia, 1);
        if (q === null) return limpia;
        alguna = true; return q;
      });
      if (alguna) return frases.join(" ");
    }
    if (prof < 3 && s.indexOf(" · ") !== -1) {
      var hubo = false, partes = s.split(" · ").map(function (p) { var q = buscar(p.trim(), prof + 1); if (q !== null) { hubo = true; return q; } return p; });
      if (hubo) return partes.join(" · ");
    }
    /* «2 goles y 1 asistencia»: solo si se saben traducir las dos partes. */
    if (prof < 3 && /^\d.* y \d/.test(s)) {
      var dos = s.split(/ y (?=\d)/).map(function (p) { return buscar(p.trim(), prof + 1); });
      if (dos.every(function (p) { return p !== null; })) return dos.join({ ca: " i ", gl: " e ", eu: " eta ", en: " and " }[actual]);
    }
    return null;
  }
  function t(s) {
    if (actual === "es" || !s || !preparar()) return s;
    var limpio = s.replace(/\s+/g, " ").trim();
    if (limpio.length < 2 || limpio.length > 1200 || !/[A-Za-zÁ-ú]/.test(limpio)) return s;
    var r = memoria.get(limpio);
    /* Los párrafos largos solo se buscan enteros (sin patrones: sería lento). */
    if (r === undefined) { r = limpio.length > 420 ? (exactos.has(limpio) ? exactos.get(limpio) : null) : buscar(limpio, 0); memoria.set(limpio, r); }
    if (r === null) return s;
    return /^\s*/.exec(s)[0] + r + /\s*$/.exec(s)[0];
  }

  /* Nunca se toca el contenido editorial: titulares, cuerpo de la noticia ni comentarios. */
  var NO = "script,style,noscript,textarea,code,pre,[contenteditable],[data-no-traducir],[translate=no],.article-body,.article-header h1,.article-header .subtitulo,.search-item-titulo,.uh-texto,.comentario-texto,.card h2,.card h3,.mini-card h2,.mini-card h3";
  var ATR = ["placeholder", "title", "aria-label", "alt"];
  function texto(n) {
    var p = n.parentElement;
    if (!p || !/[A-Za-zÁ-ú]{2}/.test(n.nodeValue) || p.closest(NO)) return;
    var x = t(n.nodeValue);
    if (x === n.nodeValue) return;
    /* Un <option> sin value usa su texto como valor: se fija antes de traducirlo. */
    if (p.tagName === "OPTION" && !p.hasAttribute("value")) p.setAttribute("value", p.text);
    n.nodeValue = x;
  }
  function atributo(el, a) {
    var v = el.getAttribute(a);
    if (!v || el.closest("[data-no-traducir],.article-body")) return;
    var x = t(v);
    if (x !== v) el.setAttribute(a, x);
  }
  function recorrer(nodo) {
    if (nodo.nodeType === 3) { texto(nodo); return; }
    if (nodo.nodeType !== 1 && nodo.nodeType !== 9) return;
    if (nodo.nodeType === 1) ATR.forEach(function (a) { if (nodo.hasAttribute(a)) atributo(nodo, a); });
    var w = document.createTreeWalker(nodo, NodeFilter.SHOW_TEXT), n;
    while ((n = w.nextNode())) texto(n);
    nodo.querySelectorAll("[placeholder],[title],[aria-label],[alt]").forEach(function (el) {
      ATR.forEach(function (a) { if (el.hasAttribute(a)) atributo(el, a); });
    });
  }
  if (actual !== "es") {
    /* El diccionario se carga antes de pintar, para que no se vea primero en castellano. */
    if (document.readyState === "loading") document.write('<script src="' + ARCHIVOS[actual] + '"><\/script>');
    var obs = new MutationObserver(function (cambios) {
      if (!preparar()) return;
      cambios.forEach(function (c) {
        if (c.type === "childList") c.addedNodes.forEach(recorrer);
        else if (c.type === "characterData") texto(c.target);
        else atributo(c.target, c.attributeName);
      });
      obs.takeRecords();
    });
    obs.observe(raiz, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATR });
    document.addEventListener("DOMContentLoaded", function () { if (preparar()) { if (document.head) document.head.querySelectorAll("title").forEach(recorrer); recorrer(document.body); obs.takeRecords(); } });
  }

  /* Documentos que se dejan enteros en castellano (legales): se avisa en el idioma elegido. */
  if (actual !== "es") document.addEventListener("DOMContentLoaded", function () { document.querySelectorAll(".legal-solo-es").forEach(function (p) { p.hidden = false; }); });

  window.EOFIdioma = { mesCorto: function (i) { return actual === "es" ? "ene feb mar abr may jun jul ago sept oct nov dic".split(" ")[i] : F[actual].c[i].replace(/\.$/, ""); }, actual: function () { return actual; }, cambiar: cambiar, t: t, selectorHTML: selectorHTML, listaHTML: listaHTML };
})();
