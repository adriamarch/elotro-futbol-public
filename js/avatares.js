// ---------- Fotos de cuenta: que nunca se vean en negro ----------
// La foto de una cuenta se pinta en muchos sitios (cabecera, menú, listas del panel, buscador, perfiles…), unas
// veces como fondo CSS y otras como <img>. Si no cargaba, o si era un logo con fondo transparente, quedaba un
// círculo oscuro. Aquí se arregla para todos a la vez:
//   · con foto, el círculo lleva fondo blanco (un logo negro transparente se ve);
//   · si la foto no carga, se prueba la otra versión (original u optimizada) y, si tampoco, salen las iniciales;
//   · sin foto, el círculo conserva siempre su color.
// La web lo carga desde layout.js y el panel desde panel.html. No depende de ningún otro archivo.
(function () {
  "use strict";
  if (window.EOFAvatares) return;
  var FONDO = '.user-avatar,.mlp-avatar,.avatar-usuario,.avisos-cab-avatar,#cuentaAvatarGrandeLector';
  var CAJAS = ".ce-av,.gt-av,.sa-av,.an-av,.sb-av,.reco-avatar,.rn-avatar,.rf-avatar,.resp-avatar,.rap-avatar,.nr-avatar,.nr-avatar-mini,.search-item-foto,.ini-avatar";
  var SILUETA = '<svg viewBox="0 0 24 24" aria-hidden="true" style="width:62%;height:62%;fill:currentColor;opacity:.75"><circle cx="12" cy="8.5" r="4"/><path d="M4 21c.6-4.600 3.800-7 8-7s7.400 2.400 8 7z"/></svg>'.replace(/\.(\d)00/g, ".$1");
  var estilo = document.createElement("style");
  estilo.textContent =
    "html body .user-avatar.user-avatar-foto,html body .mlp-avatar.mlp-avatar-foto,html body .av-foto{background-color:#fff!important}" +
    "html body .user-avatar:not(.user-avatar-foto):not(.av-foto){background-image:linear-gradient(135deg,var(--rojo,#d1132e),var(--rojo-oscuro,#9c0e23))!important}" +
    CAJAS.split(",").map(function (c) { return c + ">img"; }).join(",") + ",.acceso-lector-avatar,.pa-avatar:not(.pa-avatar-iniciales){background-color:#fff}" +
    ".av-letras{display:grid;place-items:center;width:100%;height:100%}";
  document.head.appendChild(estilo);

  var vistas = {}; // url -> promesa con la dirección que sí carga ("" si ninguna)
  function carga(u) { return new Promise(function (ok) { var i = new Image(); i.onload = function () { ok(i.naturalWidth > 0 ? u : ""); }; i.onerror = function () { ok(""); }; i.src = u; }); }
  // La otra versión de la misma foto: la optimizada si se usaba la original, o al revés.
  function otra(u) {
    var k = u.indexOf("/cdn-cgi/image/");
    if (k >= 0) { var r = u.slice(k + 15); return r.slice(r.indexOf("/") + 1); }
    try { var o = typeof fotoOptimizada === "function" ? fotoOptimizada(u, 320) : u; return o !== u ? o : ""; } catch (e) { return ""; }
  }
  function buena(u) {
    return vistas[u] || (vistas[u] = carga(u).then(function (x) { var o = x ? "" : otra(u); return x || (/^(https:|\/)/.test(o) ? carga(o) : ""); }));
  }
  function letras(t) { return String(t || "").trim().split(/\s+/).slice(0, 2).map(function (p) { return p.charAt(0); }).join("").toUpperCase(); }
  function sesion() {
    var l = ["eof_user", "eof_lector_data"];
    for (var i = 0; i < l.length; i++) try { var u = JSON.parse(localStorage.getItem(l[i]) || "null"); if (u && (u.nombre || u.username)) return u.nombre || u.username; } catch (e) { /* siguiente */ }
    return "";
  }
  function nombreDe(el) {
    if (el.matches(".user-avatar,.mlp-avatar,#cuentaAvatarGrandeLector") && !el.closest("tr,li")) return sesion();
    var c = el.closest("tr,li,article,header,.celda-usuario") || el.parentNode, n = c && c.querySelector("strong,b,h3,h4,h5,.nombre");
    return n ? n.textContent : "";
  }
  function direccion(el) { var m = /url\((['"]?)(.*?)\1\)/.exec(el.style.backgroundImage || ""); return m ? m[2] : ""; }
  function revisarFondo(el) {
    var u = direccion(el);
    if (el._av === u) return;
    el._av = u;
    el.classList.toggle("av-foto", !!u);
    if (!u) return;
    buena(u).then(function (b) {
      if (direccion(el) !== u) return;
      if (b === u) return;
      if (b) { el._av = b; el.style.backgroundImage = "url('" + b.replace(/'/g, "%27") + "')"; return; }
      el._av = "";
      el.style.backgroundImage = "";
      el.classList.remove("av-foto", "user-avatar-foto", "mlp-avatar-foto");
      var t = letras(nombreDe(el));
      if (t) el.textContent = t; else el.innerHTML = SILUETA;
    });
  }
  // <img>: los errores no burbujean, se escuchan en captura.
  document.addEventListener("error", function (e) {
    var im = e.target;
    if (!im || im.tagName !== "IMG" || im.onerror || im._av) return; // las que ya traen su propio plan se respetan
    var caja = im.parentNode && im.parentNode.matches && im.parentNode.matches(CAJAS) ? im.parentNode : null;
    if (!caja && !im.matches(".acceso-lector-avatar")) return;
    im._av = true;
    var o = otra(im.src), nombre = nombreDe(caja || im);
    (o ? carga(o) : Promise.resolve("")).then(function (b) {
      if (b) { im.src = b; return; }
      var s = document.createElement("span"), t = letras(nombre);
      s.className = "av-letras";
      if (t) s.textContent = t; else s.innerHTML = SILUETA;
      im.replaceWith(s);
    });
  }, true);

  var pendiente = false;
  function revisar() { pendiente = false; document.querySelectorAll(FONDO).forEach(vigilar); }
  var cambios = new MutationObserver(function (l) { l.forEach(function (m) { revisarFondo(m.target); }); });
  function vigilar(el) {
    if (!el._avVigila) { el._avVigila = true; cambios.observe(el, { attributes: true, attributeFilter: ["style"] }); }
    revisarFondo(el);
  }
  function pronto() { if (!pendiente) { pendiente = true; requestAnimationFrame(revisar); } }
  new MutationObserver(function (l) { for (var i = 0; i < l.length; i++) if (l[i].addedNodes.length) return pronto(); }).observe(document.documentElement, { childList: true, subtree: true });
  revisar();
  window.EOFAvatares = { revisar: revisar };
})();
