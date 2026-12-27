/* temporada.js — detalles de fechas señaladas: adorno sobre el logo, saludo en la barra de arriba, luces en la
   cabecera y una lluvia corta en la portada (una vez por visita). Las fechas van solas, con el día de España.
   Se editan en el panel: Funcionalidades > Más > Decoraciones (GET/PUT /api/decoraciones). Si nadie las ha tocado
   valen las DEFECTO de aquí. Cada lector puede quitarlas en Mi cuenta > Preferencias, y con luto activo no salen.
   El panel también carga este archivo, solo por el catálogo (EOFTemporada.adornos, .lluvias, .defecto).
   Previsualizar, solo en tu navegador:  ?temporada=navidad (o el id de cualquier otra)  ·  ?temporada=0 */
(function () {
  "use strict";
  var DEFECTO = { activo: true, fechas: [
    { id: "navidad", nombre: "Navidad", de: "12-12", a: "01-06", saludo: "¡Felices fiestas!", adorno: "gorro", lluvia: "nieve", luces: true, activo: true },
    { id: "anonuevo", nombre: "Nochevieja y Año Nuevo", de: "12-31", a: "01-02", saludo: "¡Feliz año nuevo!", adorno: "fuegos", lluvia: "confeti", luces: false, activo: true },
    { id: "reyes", nombre: "Reyes", de: "01-05", a: "01-06", saludo: "¡Felices Reyes!", adorno: "corona", lluvia: "estrellas", luces: false, activo: true },
    { id: "sanvalentin", nombre: "San Valentín", de: "02-14", a: "02-14", saludo: "¡Feliz San Valentín!", adorno: "corazon", lluvia: "corazones", luces: false, activo: true },
    { id: "santjordi", nombre: "Sant Jordi", de: "04-23", a: "04-23", saludo: "¡Feliz Sant Jordi!", adorno: "rosa", lluvia: "petalos", luces: false, activo: true },
    { id: "sanjuan", nombre: "San Juan", de: "06-23", a: "06-24", saludo: "¡Feliz San Juan!", adorno: "hoguera", lluvia: "chispas", luces: false, activo: true },
    { id: "halloween", nombre: "Halloween", de: "10-30", a: "10-31", saludo: "¡Feliz Halloween!", adorno: "calabaza", lluvia: "murcielagos", luces: false, activo: true }
  ] };
  /* Adorno del logo: arriba a la derecha (abajo a la izquierda va el lazo de luto). */
  var ADORNO = {
    gorro: '<path d="M7 31C9 15 20 5 33 7c8 1 12 8 11 15l-4-1c0-4-3-6-6-6 4 5 6 10 7 16z" fill="#d1132e"/><path d="M34 15c-1-3-5-4-9-3 5 4 8 11 9 19h7c-1-6-3-11-7-16z" fill="#a50d23"/><rect x="3" y="28" width="42" height="10" rx="5" fill="#fff" stroke="#d5dbe4"/><circle cx="42" cy="23" r="5" fill="#fff" stroke="#d5dbe4"/>',
    fuegos: '<g stroke-width="3" stroke-linecap="round"><g stroke="#f6c445"><path d="M24 4v9M24 31v9M6 22h9M33 22h9"/></g><g stroke="#d1132e"><path d="M11 9l6 6M31 29l6 6"/></g><g stroke="#5bb8e8"><path d="M37 9l-6 6M17 29l-6 6"/></g></g><circle cx="24" cy="22" r="3.5" fill="#f6c445"/>',
    corona: '<path d="M6 34L4 13l10 8L24 7l10 14 10-8-2 21z" fill="#f6c445" stroke="#c98f12" stroke-width="1.5" stroke-linejoin="round"/><circle cx="24" cy="27" r="3" fill="#d1132e"/><circle cx="13.5" cy="28" r="2.2" fill="#2a80ab"/><circle cx="34.5" cy="28" r="2.2" fill="#1fa25a"/>',
    corazon: '<path d="M24 38S6 28 6 16.5C6 10.5 10.5 7 15 7c4 0 7 2.2 9 5.5C26 9.2 29 7 33 7c4.5 0 9 3.5 9 9.5C42 28 24 38 24 38z" fill="#e0244a" stroke="#fff" stroke-width="2"/>',
    rosa: '<path d="M24 22c0 8-2 13-6 19" fill="none" stroke="#1f8a4c" stroke-width="3" stroke-linecap="round"/><path d="M22 32c5-5 10-5 13-3-3 5-8 6-13 3z" fill="#1f8a4c"/><path d="M13 9c3 1 5 0 8-4 2 1 4 1 7 0 2 4 5 5 8 4 1 10-4 17-12 17S12 19 13 9z" fill="#d1132e"/><path d="M18 11c3 5 9 5 13 1M20 17c3 3 7 2 9-1" fill="none" stroke="#8f0b20" stroke-width="2" stroke-linecap="round"/>',
    hoguera: '<path d="M25 3c2 8 13 12 13 23 0 8-6 14-14 14S10 34 10 26c0-6 4-9 6-14 2 2 4 4 4 7 4-4 6-9 5-16z" fill="#f0641e"/><path d="M25 19c1 5 6 7 6 13 0 4-3 7-7 7s-7-3-7-7c0-5 6-7 8-13z" fill="#ffd04a"/>',
    calabaza: '<path d="M23 13c0-4 1-7 5-9l3 3c-3 1-4 3-4 6z" fill="#3f7d35"/><ellipse cx="24" cy="26" rx="19" ry="14" fill="#f07b1a"/><path d="M24 12c-6 0-9 6-9 14s3 14 9 14 9-6 9-14-3-14-9-14z" fill="#ff9330"/><path d="M12 24l4-6 4 6zM28 24l4-6 4 6zM12 29c7 3 17 3 24 0-2 6-7 8-12 8s-10-2-12-8z" fill="#33180a"/>',
    globos: '<path d="M16 25c-1 6 3 9 5 17M31 23c1 7-5 11-8 19" fill="none" stroke="#7b8798" stroke-width="1.5"/><path d="M15 3c6 0 10 5 10 11s-5 12-10 12S5 20 5 14 9 3 15 3z" fill="#d1132e"/><path d="M33 2c5 0 9 4 9 10s-5 11-9 11-9-5-9-11 4-10 9-10z" fill="#5bb8e8"/><path d="M10 10c1-2 2-3 4-3M29 8c1-2 2-2 3-3" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".8"/>',
    trofeo: '<path d="M12 9H5c0 8 3 12 9 12M36 9h7c0 8-3 12-9 12" fill="none" stroke="#d9a11c" stroke-width="3"/><path d="M12 4h24v11c0 8-5 13-12 13S12 23 12 15z" fill="#f6c445"/><path d="M21 27h6v7h-6z" fill="#d9a11c"/><rect x="13" y="33" width="22" height="7" rx="2" fill="#0c1b2e"/>',
    balon: '<circle cx="24" cy="22" r="18" fill="#fff" stroke="#0c1b2e" stroke-width="2"/><path d="M24 14l8 6-3 9H19l-3-9z" fill="#0c1b2e"/><path d="M24 14V5M32 20l8-3M29 29l5 7M19 29l-5 7M16 20l-8-3" stroke="#0c1b2e" stroke-width="2"/>',
    estrella: '<path d="M24 3l6 13 14 1.5-10.5 9.5L36.5 41 24 33.5 11.5 41l3-14L4 17.5 18 16z" fill="#f6c445" stroke="#c98f12" stroke-width="1.5" stroke-linejoin="round"/>'
  };
  var COPO = '<path d="M10 1v18M2.2 5.5l15.6 9M17.8 5.5l-15.6 9" stroke="#7fb9dc" stroke-width="2" stroke-linecap="round"/>';
  var LLUVIA = {
    nieve: [COPO], estrellas: ['<path d="M10 1l2.5 6.2 6.5.6-5 4.3 1.6 6.5L10 15l-5.6 3.6L6 12.1 1 7.8l6.5-.6z" fill="#f0b92c"/>'],
    confeti: ["#f6c445", "#d1132e", "#5bb8e8"].map(function (c) { return '<rect x="5" y="2" width="8" height="15" rx="1.5" fill="' + c + '"/>'; }),
    corazones: ['<path d="M10 18S1 12.5 1 7c0-3 2-5 4.5-5C7.6 2 9 3 10 4.8 11 3 12.4 2 14.5 2 17 2 19 4 19 7c0 5.5-9 11-9 11z" fill="#e0244a"/>'],
    petalos: ['<path d="M3 4c8-4 15 1 14 9-1 5-7 6-11 2-3-3-4-7-3-11z" fill="#d1132e"/>'],
    chispas: ['<circle cx="10" cy="10" r="4" fill="#f0641e"/>', '<circle cx="10" cy="10" r="3" fill="#ffc53a"/>'],
    murcielagos: ['<path d="M10 7l1.5-2v2.5C14 5 17 5 20 6c-2 1-2.5 3-2.5 5-2-1-3-1-4 .5L10 16l-3.5-4.5c-1-1.5-2-1.5-4-.5C2.5 9 2 7 0 6c3-1 6-1 8.5 1.5V5z" fill="#5b4a86"/>']
  };
  var CSS =
    ".eof-temp-logo{position:relative;display:inline-flex;align-items:center;flex:none}" +
    ".eof-temp-adorno{position:absolute;right:-15%;top:-17%;width:52%;max-width:32px;pointer-events:none;transform:rotate(16deg);filter:drop-shadow(0 1px 1.5px rgba(0,0,0,.3));animation:eofTempEntra .6s cubic-bezier(.2,.9,.3,1.3) both}" +
    ".eof-temp-adorno svg{display:block;width:100%;height:auto}" +
    "@keyframes eofTempEntra{from{opacity:0;transform:rotate(-8deg) scale(.4)}}" +
    ".eof-temp-luces{position:absolute;left:0;right:0;top:100%;height:20px;margin-top:3px;pointer-events:none;overflow:hidden}" +
    ".eof-temp-luces i{position:absolute;inset:0;background-repeat:repeat-x;background-size:120px 20px}" +
    ".eof-temp-luces i+i{animation:eofTempLuz 2.4s ease-in-out infinite}.eof-temp-luces i+i+i{animation-delay:-1.2s}" +
    "@keyframes eofTempLuz{50%{opacity:.25}}" +
    /* En móvil van dentro de la cabecera: así no tapan los filtros y se esconden con ella al bajar. */
    "@media(max-width:900px){.eof-temp-luces{top:auto;bottom:0;margin:0;height:12px}.eof-temp-luces i{background-size:72px 12px}}" +
    ".eof-temp-lluvia{position:fixed;inset:0;z-index:55;overflow:hidden;pointer-events:none;contain:strict}" +
    ".eof-temp-lluvia svg{position:absolute;top:-30px;animation:eofTempCae linear both}" +
    "@keyframes eofTempCae{0%{opacity:0}10%{opacity:.9}80%{opacity:.8}100%{opacity:0;transform:translate3d(var(--x),105vh,0) rotate(var(--g))}}" +
    "html[data-eof-anim=off] :is(.eof-temp-adorno,.eof-temp-luces i){animation:none}" +
    "@media(prefers-reduced-motion:reduce){.eof-temp-adorno,.eof-temp-luces i{animation:none!important}}" +
    "@media print{.eof-temp-adorno,.eof-temp-luces,.eof-temp-lluvia{display:none}}";

  var doc = document.documentElement, pedido = "", CLAVE = "eof_decoraciones_v1", FRESCO = 3e5, cfg = null;
  try { pedido = (/[?&]temporada=([a-z0-9-]+)/.exec(location.search) || [])[1] || ""; } catch (_) { /* sin URL */ }
  function hoy() {
    var p = {}; new Intl.DateTimeFormat("en-GB", { month: "2-digit", day: "2-digit", timeZone: "Europe/Madrid" }).formatToParts(new Date()).forEach(function (x) { p[x.type] = x.value; });
    return p.month + "-" + p.day;
  }
  function dentro(f, h) { return f.de <= f.a ? h >= f.de && h <= f.a : h >= f.de || h <= f.a; } /* también si cruza el año */
  function dias(f) { var n = function (x) { return (Number(x.slice(0, 2)) - 1) * 31 + Number(x.slice(3)); }, d = n(f.a) - n(f.de); return d < 0 ? d + 372 : d; }
  /* Si coinciden varias, gana la más corta: Reyes manda sobre Navidad. */
  function deHoy(c, h) { return c.fechas.filter(function (f) { return f.activo && dentro(f, h || hoy()); }).sort(function (x, y) { return dias(x) - dias(y); })[0] || null; }
  function quiere() { try { return !window.EOFPrefs || EOFPrefs.leer().decoraciones !== false; } catch (_) { return true; } }
  function actual() {
    var c = cfg || DEFECTO;
    if (doc.hasAttribute("data-eof-luto") || pedido === "0") return null;
    if (pedido) { var f = c.fechas.filter(function (x) { return x.id === pedido; })[0]; if (f) return f; }
    return c.activo && quiere() ? deHoy(c) : null;
  }
  window.EOFTemporada = { saludo: function () { var t = actual(); return t ? t.saludo : ""; }, defecto: DEFECTO, adornos: ADORNO, lluvias: LLUVIA, deHoy: deHoy, hoy: hoy, dentro: dentro };
  if (/^\/admin(\/|$)/.test(location.pathname)) return; /* en el panel solo hace falta el catálogo */

  function valida(d) { return d && typeof d === "object" && Array.isArray(d.fechas) ? { activo: d.activo !== false, fechas: d.fechas } : null; }
  function cargar() {
    var g = null; try { g = JSON.parse(localStorage.getItem(CLAVE) || "null"); } catch (_) { /* sin caché */ }
    if (g) cfg = valida(g.c);
    if (g && Date.now() - g.t < FRESCO && !pedido) return;
    (typeof window.eofApiFetch === "function" ? window.eofApiFetch("/api/decoraciones") : fetch("https://api.elotrofutbol.eu/api/decoraciones"))
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        if (!d || !("fechas" in d)) return;
        var antes = JSON.stringify(cfg); cfg = valida(d);
        try { localStorage.setItem(CLAVE, JSON.stringify({ t: Date.now(), c: cfg })); } catch (_) { /* da igual */ }
        if (JSON.stringify(cfg) !== antes) repintar();
      }).catch(function () { /* sin red: lo último que se supo */ });
  }

  function luces() {
    var b = function (x, y, c) { return '<ellipse cx="' + x + '" cy="' + (y + 4) + '" rx="3" ry="4.3" fill="' + c + '"/><rect x="' + (x - 1.5) + '" y="' + (y - 1.5) + '" width="3" height="3" fill="#48566a"/>'; };
    var capa = function (d) { return '<i style="background-image:url(&quot;data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 20">' + d + "</svg>").replace(/'/g, "%27") + '&quot;)"></i>'; };
    var cable = '<path d="M0 2Q30 13 60 2Q90 13 120 2" fill="none" stroke="#48566a" stroke-width="1.5"/>';
    return capa(cable) + capa(b(15, 6.5, "#e5293f") + b(75, 6.5, "#f6c445")) + capa(b(45, 6.5, "#2fb56a") + b(105, 6.5, "#3f9fe0"));
  }
  function poner() {
    var t = actual(), marca = document.querySelector(".main-header .brand");
    if (!t || !marca || marca.querySelector(".eof-temp-logo")) return;
    if (!document.getElementById("eof-temp-css")) { var s = document.createElement("style"); s.id = "eof-temp-css"; s.textContent = CSS; document.head.appendChild(s); }
    var logos = marca.querySelectorAll("img.brand-logo"); if (!logos.length) return;
    var caja = document.createElement("span"); caja.className = "eof-temp-logo";
    logos[0].parentNode.insertBefore(caja, logos[0]);
    [].forEach.call(logos, function (l) { caja.appendChild(l); });
    if (ADORNO[t.adorno]) caja.insertAdjacentHTML("beforeend", '<span class="eof-temp-adorno" aria-hidden="true"><svg viewBox="0 0 48 44">' + ADORNO[t.adorno] + "</svg></span>");
    if (t.luces) marca.closest(".main-header").insertAdjacentHTML("beforeend", '<div class="eof-temp-luces" aria-hidden="true">' + luces() + "</div>");
  }
  function quitar() {
    [].forEach.call(document.querySelectorAll(".eof-temp-adorno,.eof-temp-luces,.eof-temp-lluvia"), function (e) { e.remove(); });
    [].forEach.call(document.querySelectorAll(".eof-temp-logo"), function (e) { while (e.firstChild) e.parentNode.insertBefore(e.firstChild, e); e.remove(); });
  }
  function lluvia() {
    var t = actual(); if (!t || !LLUVIA[t.lluvia] || !document.body || document.body.dataset.page !== "inicio") return;
    if (doc.getAttribute("data-eof-anim") === "off" || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    try { if (!pedido && sessionStorage.getItem("eof_temporada") === t.id) return; sessionStorage.setItem("eof_temporada", t.id); } catch (_) { return; }
    var c = document.createElement("div"), h = "", f = LLUVIA[t.lluvia]; c.className = "eof-temp-lluvia"; c.setAttribute("aria-hidden", "true");
    for (var i = 0; i < 26; i++) {
      var z = 9 + Math.random() * 11;
      h += '<svg viewBox="0 0 20 20" width="' + z.toFixed(0) + '" height="' + z.toFixed(0) + '" style="left:' + (Math.random() * 100).toFixed(1) + "%;--x:" + (Math.random() * 120 - 60).toFixed(0) + "px;--g:" + (Math.random() * 500 - 250).toFixed(0) + "deg;animation-duration:" + (5 + Math.random() * 4).toFixed(1) + "s;animation-delay:" + (Math.random() * 3.5).toFixed(1) + 's">' + f[i % f.length] + "</svg>";
    }
    c.innerHTML = h; document.body.appendChild(c); setTimeout(function () { c.remove(); }, 13000);
  }
  function repintar() { quitar(); poner(); if (typeof pintarFechaHoy === "function") pintarFechaHoy(); }
  function empezar() {
    cargar(); repintar();
    window.addEventListener("eof:prefs", repintar);
    if (!window.MutationObserver) return;
    /* La cabecera se repinta (sesión, clubes…): se vuelve a colocar el adorno. Y si se enciende o apaga el luto, manda el luto. */
    var cab = document.getElementById("site-header"), pend = false;
    if (cab) new MutationObserver(function () { if (pend) return; pend = true; requestAnimationFrame(function () { pend = false; poner(); }); }).observe(cab, { childList: true, subtree: true });
    new MutationObserver(repintar).observe(doc, { attributes: true, attributeFilter: ["data-eof-luto"] });
    setTimeout(lluvia, 1500);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", empezar); else empezar();
})();
