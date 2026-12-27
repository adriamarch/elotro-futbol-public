/* Mapa de desplazamientos, vista satélite 3D (solo presentación).
   Se carga DESPUÉS de js/mapa-desplazamientos.js y no toca su lógica: solo observa el SVG que ya construye ese
   script y le añade capas decorativas:
     - un icono de estadio en cada punto, con CANDADO mientras no esté visitado;
     - el escudo del rival sobre los estadios visitados;
     - una insignia de transporte (coche, tren, autobús, avión, barco) en el centro de cada ruta;
     - el botón de vista 3D / plana.
   El medio de transporte se guarda solo en este dispositivo (localStorage). No se envía al servidor. */
(function () {
  "use strict";
  var M = window.MAPA_ES;
  if (!M) return;

  var NS = "http://www.w3.org/2000/svg";
  var LS_MODOS = "eof_mapa_modos_v1";
  var LS_VISTA = "eof_mapa_vista3d";
  var MODOS = [
    { id: "coche", n: "Coche" },
    { id: "tren", n: "Tren" },
    { id: "bus", n: "Autobús" },
    { id: "avion", n: "Avión" },
    { id: "barco", n: "Barco" }
  ];
  var nombreModo = {};
  MODOS.forEach(function (m) { nombreModo[m.id] = m.n; });
  var porId = new Map(M.estadios.map(function (e) { return [e.id, e]; }));

  var modos = {};          // id de estadio -> id de transporte
  var obsPuntos = null, obsRutas = null, tSync = 0;

  function $(id) { return document.getElementById(id); }
  function el(tag, attrs, padre) {
    var n = document.createElementNS(NS, tag), k;
    for (k in attrs) n.setAttribute(k, attrs[k]);
    if (padre) padre.appendChild(n);
    return n;
  }
  function icono(id, cls) {
    var s = el("svg", { viewBox: "0 0 24 24", "class": cls || "", "aria-hidden": "true", focusable: "false" });
    el("use", { href: "#sat-i-" + id }, s);
    return s;
  }

  /* ---------- transporte ---------- */
  function claveUsuario() {
    var s = typeof sesionLectorActual === "function" ? sesionLectorActual() : null;
    return LS_MODOS + ":" + (s && (s.id || s.email || s.nombre) || "anon");
  }
  function cargarModos() {
    try { modos = JSON.parse(localStorage.getItem(claveUsuario()) || "{}") || {}; } catch (e) { modos = {}; }
  }
  function guardarModos() {
    try { localStorage.setItem(claveUsuario(), JSON.stringify(modos)); } catch (e) { /* sin almacenamiento */ }
  }
  /* Estadios a los que no se llega por carretera: se proponen barco o avión aunque haya otro medio elegido. */
  function modoObligado(e) {
    if (e.lat < 30) return "avion";                                    // Canarias
    if (e.lat < 36.2 && e.lng > -5.6 && e.lng < -2.5) return "barco";  // Ceuta y Melilla
    if (e.lng > 1.2 && e.lat < 40.3) return "barco";                   // Baleares
    return null;
  }
  function modoElegido() {
    var r = document.querySelector("input[name=satModo]:checked");
    return r ? r.value : "coche";
  }
  /* Ventana para elegir el transporte (se abre desde la lista o desde la insignia de la ruta). */
  var modal = null, modalId = null;
  function crearModal() {
    modal = document.createElement("dialog");
    modal.className = "sat-modal";
    modal.setAttribute("aria-labelledby", "satModalTit");
    modal.innerHTML = '<div class="sat-modal-cab"><button type="button" class="sat-modal-x" aria-label="Cerrar">×</button>' +
      '<span class="sat-modal-escudo"><img alt="" width="56" height="56"></span><h2 id="satModalTit"></h2><p></p></div>' +
      '<div class="sat-modal-cuerpo"><h3>¿Cómo fuiste?</h3><div class="sat-modal-ops">' +
      MODOS.map(function (m) {
        return '<button type="button" data-modo="' + m.id + '"><svg viewBox="0 0 24 24" aria-hidden="true"><use href="#sat-i-' + m.id + '"/></svg><span>' + m.n + "</span></button>";
      }).join("") + "</div></div>";
    document.body.appendChild(modal);
    modal.querySelector("img").addEventListener("error", function () { this.parentNode.hidden = true; });
    modal.addEventListener("keydown", function (ev) { ev.stopPropagation(); });
    modal.addEventListener("click", function (ev) {
      var op = ev.target.closest("button[data-modo]");
      if (op) { modos[modalId] = op.dataset.modo; guardarModos(); sincronizar(); }
      if (op || ev.target === modal || ev.target.closest(".sat-modal-x")) modal.close();
    });
  }
  function ciclar(id) {
    var e = porId.get(id);
    if (!e) return;
    if (!modal) crearModal();
    modalId = id;
    var li = document.querySelector('#mapadLista .mapad-item[data-id="' + id + '"]');
    var nombre = li && li.querySelector("strong"), km = li && li.querySelector(".mapad-item-km");
    modal.querySelector("h2").textContent = nombre ? nombre.textContent : e.n;
    modal.querySelector("p").textContent = [e.c.join(" · "), km ? km.textContent.trim() : ""].filter(Boolean).join(", ");
    var url = typeof getEscudoUrl === "function" ? getEscudoUrl(e.c[0]) : "", marco = modal.querySelector(".sat-modal-escudo");
    marco.hidden = !url;
    if (url) marco.firstChild.src = url;
    modal.querySelectorAll("button[data-modo]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.modo === modos[id])); });
    modal.showModal();
  }

  /* ---------- puntos: estadio, candado y escudo ---------- */
  /* Miniestadio: un estadio de verdad visto desde arriba (óvalo de gradas con dos anillos, asientos, pasillo, césped
     segado a rayas con sus líneas, cubierta y cuatro torres de focos). Todo se pinta con variables CSS (--grada, --muro,
     --cesped…), así que el mismo dibujo sirve para sin visitar, visitado y "tu estadio". Unidades: óvalo de 15 x 9. */
  function dibujarMarca(p) {
    var g = el("g", { "class": "sat-marca", "aria-hidden": "true" }, p);
    el("ellipse", { "class": "sat-sombra", cx: 2, cy: 7.4, rx: 18, ry: 6.2 }, g);
    var ic = el("g", { "class": "sat-icono" }, g);
    /* torres de focos (detrás del graderío; solo se encienden en visitado y en tu estadio) */
    el("path", { "class": "sat-mastil", d: "M-12.6,-4.4V-12.4M12.6,-4.4V-12.4" }, ic);
    el("path", { "class": "sat-foco", d: "M-14.5,-12.6h3.8M10.7,-12.6h3.8" }, ic);
    /* muro exterior con sombra propia */
    el("path", { "class": "sat-muro", d: "M-15,0A15,9 0 0 0 15,0V4A15,9 0 0 1 -15,4Z" }, ic);
    el("path", { "class": "sat-muro-sombra", d: "M-15,2.2A15,9 0 0 0 15,2.2V4A15,9 0 0 1 -15,4Z" }, ic);
    /* graderío: borde alto, anillo bajo y asientos */
    el("ellipse", { "class": "sat-grada", rx: 15, ry: 9 }, ic);
    el("ellipse", { "class": "sat-grada2", rx: 12.7, ry: 7.6 }, ic);
    el("ellipse", { "class": "sat-asientos", rx: 13.8, ry: 8.3 }, ic);
    el("ellipse", { "class": "sat-pasillo", rx: 10.4, ry: 6.1 }, ic);
    /* campo: césped, segado a rayas y marcas */
    el("rect", { "class": "sat-cesped", x: -7.6, y: -4, width: 15.2, height: 8, rx: 1.5 }, ic);
    el("path", { "class": "sat-rayas", d: "M-7.6,-4h3.8v8h-3.8ZM0,-4h3.8v8H0Z" }, ic);
    el("path", { "class": "sat-linea", d: "M0,-4V4M-7.6,-1.9h2.3v3.8h-2.3M7.6,-1.9h-2.3v3.8h2.3M1.5,0A1.5,1.5 0 1 1 -1.5,0A1.5,1.5 0 1 1 1.5,0" }, ic);
    /* cubierta: aro exterior y brillo en el lado iluminado */
    el("ellipse", { "class": "sat-borde", rx: 15, ry: 9 }, ic);
    el("path", { "class": "sat-brillo", d: "M-13,-3.2A13.4,7.6 0 0 1 -4,-7.3" }, ic);
    /* torres delanteras: por delante del graderío, dan profundidad */
    el("path", { "class": "sat-mastil", d: "M-10.8,9.6V3M10.8,9.6V3" }, ic);
    el("path", { "class": "sat-foco", d: "M-12.7,2.6h3.8M8.9,2.6h3.8" }, ic);
    var c = el("g", { "class": "sat-candado", transform: "translate(13 -10)" }, g);
    el("circle", { r: 8.6 }, c);
    el("rect", { x: -3.6, y: -0.4, width: 7.2, height: 5.6, rx: 1.2, "class": "sat-cand-cuerpo" }, c);
    el("path", { d: "M-2.3,-0.4V-2.3a2.3,2.3 0 0 1 4.6,0V-0.4", "class": "sat-cand-arco" }, c);
    var h = el("g", { "class": "sat-casa-ico", transform: "translate(-30 12)" }, g);
    el("circle", { r: 8.6 }, h);
    el("path", { d: "M0,-4.8L-5.8,0.4H-3.8V5.2H-1.3V1.6H1.3V5.2H3.8V0.4H5.8Z", "class": "sat-casa-forma" }, h);
  }
  function decorarPuntos() {
    document.querySelectorAll("#mapadPuntos .mapad-punto").forEach(function (p) {
      if (!p.querySelector(".sat-marca")) dibujarMarca(p);
    });
  }
  /* Los escudos van en una capa propia por encima de TODOS los estadios, para que ninguno los tape. */
  function ponerEscudos() {
    var casa = $("mapadEscudoMapa");
    if (typeof getEscudoUrl !== "function" || !casa) return;
    var capa = $("satEscudos") || el("g", { id: "satEscudos", "aria-hidden": "true" });
    if (capa.nextSibling !== casa) casa.parentNode.insertBefore(capa, casa);
    var antes = {}, ahora = {};
    Array.prototype.forEach.call(capa.children, function (n) { antes[n.dataset.id] = n; });
    document.querySelectorAll("#mapadPuntos .mapad-punto.on").forEach(function (p) {
      var id = p.dataset.id, e = porId.get(id), n = antes[id];
      if (!n) {
        var url = e && e.c && e.c[0] ? getEscudoUrl(e.c[0]) : "";
        if (!url) return;
        n = el("g", { "data-id": id }, capa);
        var g = el("g", { "class": "sat-escudo", transform: "translate(0 -26)" }, el("g", { "class": "sat-marca" }, n));
        el("circle", { r: 13 }, g);
        var im = el("image", { x: -10, y: -10, width: 20, height: 20, preserveAspectRatio: "xMidYMid meet", href: url }, g);
        im.addEventListener("error", function () { g.style.display = "none"; });
      }
      n.setAttribute("transform", p.getAttribute("transform") || "");
      ahora[id] = true;
    });
    Array.prototype.slice.call(capa.children).forEach(function (n) { if (!ahora[n.dataset.id]) capa.removeChild(n); });
  }

  /* ---------- rutas: insignia de transporte en el centro ---------- */
  function puntosPos() {
    var r = [];
    document.querySelectorAll("#mapadPuntos .mapad-punto").forEach(function (p) {
      var m = /translate\(\s*(-?[\d.]+)[ ,]+(-?[\d.]+)/.exec(p.getAttribute("transform") || "");
      if (m) r.push({ id: p.dataset.id, x: +m[1], y: +m[2] });
    });
    return r;
  }
  function masCercano(pts, x, y) {
    var mejor = null, md = Infinity;
    pts.forEach(function (p) { var d = Math.hypot(p.x - x, p.y - y); if (d < md) { md = d; mejor = p; } });
    return md < 3 ? mejor : null;
  }
  function capaModos() {
    var g = $("satModos");
    if (g) return g;
    var ref = $("mapadAbanico") || $("mapadPuntos");
    g = el("g", { id: "satModos", "class": "sat-modos-capa" });
    if (ref && ref.parentNode) ref.parentNode.insertBefore(g, ref.nextSibling);
    return g;
  }
  function pintarRutas() {
    var capa = capaModos(), pts = puntosPos();
    capa.innerHTML = "";
    document.querySelectorAll("#mapadRutas .mapad-r-linea").forEach(function (ln) {
      var n = (ln.getAttribute("d") || "").match(/-?\d+(?:\.\d+)?/g);
      if (!n || n.length < 6) return;
      n = n.map(Number);
      var dest = masCercano(pts, n[4], n[5]);
      if (!dest) return;
      var modo = modos[dest.id] || "coche";
      ln.setAttribute("data-modo", modo);
      if (ln.previousSibling && ln.previousSibling.setAttribute) ln.previousSibling.setAttribute("data-modo", modo);
      var mx = (n[0] + 2 * n[2] + n[4]) / 4, my = (n[1] + 2 * n[3] + n[5]) / 4;
      var b = el("g", { "class": "sat-modo", transform: "translate(" + mx.toFixed(2) + " " + my.toFixed(2) + ")", "data-id": dest.id, "data-modo": modo,
        role: "button", tabindex: "0", "aria-label": (porId.get(dest.id) || {}).n + ": " + nombreModo[modo] + ". Pulsa para cambiar el transporte." }, capa);
      var t = el("title", {}, b); t.textContent = nombreModo[modo] + " · pulsa para cambiar";
      var d = el("g", { "class": "sat-modo-in" }, b);
      el("circle", { r: 12.5 }, d);
      el("use", { href: "#sat-i-" + modo, x: -7.4, y: -7.4, width: 14.8, height: 14.8 }, d);
    });
  }

  /* ---------- lista: botón de transporte en cada estadio visitado ---------- */
  function botonesLista() {
    document.querySelectorAll("#mapadLista .mapad-item").forEach(function (li) {
      if (li.querySelector(".sat-modo-btn")) return;
      var b = document.createElement("button");
      b.type = "button"; b.className = "sat-modo-btn"; b.dataset.id = li.dataset.id;
      li.appendChild(b);
    });
  }
  function actualizarLista() {
    document.querySelectorAll("#mapadLista .mapad-item").forEach(function (li) {
      var b = li.querySelector(".sat-modo-btn"), cb = li.querySelector("input");
      if (!b || !cb) return;
      var m = cb.checked ? modos[li.dataset.id] : null;
      if (!m) { b.innerHTML = ""; b.removeAttribute("title"); b.removeAttribute("aria-label"); return; }
      if (b.dataset.m === m && b.firstChild) return;
      b.dataset.m = m;
      b.innerHTML = "";
      b.appendChild(icono(m));
      b.title = nombreModo[m] + " · pulsa para cambiar";
      b.setAttribute("aria-label", "Transporte: " + nombreModo[m] + ". Pulsa para cambiarlo.");
    });
  }

  /* ---------- sincronización ---------- */
  function sincronizar() {
    tSync = 0;
    var vistos = {};
    document.querySelectorAll("#mapadPuntos .mapad-punto.on").forEach(function (p) {
      var id = p.dataset.id, e = porId.get(id);
      vistos[id] = true;
      if (!modos[id] && e) { modos[id] = modoObligado(e) || modoElegido(); guardarModos(); }
    });
    var cambio = false;
    Object.keys(modos).forEach(function (id) { if (!vistos[id]) { delete modos[id]; cambio = true; } });
    if (cambio) guardarModos();
    decorarPuntos(); ponerEscudos(); pintarRutas(); botonesLista(); actualizarLista();
  }
  function programar() { if (!tSync) tSync = requestAnimationFrame(sincronizar); }

  function engancharMapa() {
    var gp = $("mapadPuntos");
    if (!gp || gp.dataset.sat === "1") return;
    gp.dataset.sat = "1";
    if (obsPuntos) obsPuntos.disconnect();
    if (obsRutas) obsRutas.disconnect();
    decorarPuntos();
    obsPuntos = new MutationObserver(programar);
    obsPuntos.observe(gp, { attributes: true, attributeFilter: ["class", "transform"], subtree: true });
    var gr = $("mapadRutas");
    if (gr) { obsRutas = new MutationObserver(programar); obsRutas.observe(gr, { childList: true }); }
    programar();
  }

  /* ---------- vista 3D / plana ---------- */
  function aplicarVista(on) {
    var lz = document.querySelector(".mapad-lienzo"), b = $("satVista");
    if (lz) lz.classList.toggle("sat-plano", !on);
    if (b) b.setAttribute("aria-pressed", String(on));
    try { localStorage.setItem(LS_VISTA, on ? "1" : "0"); } catch (e) { /* ok */ }
  }

  /* Los iconos se dibujan en unidades del mapa (1000 de ancho): en un móvil quedarían diminutos.
     --sat-s los agranda según el ancho real del mapa (1 en pantallas grandes, hasta 1.35 en las pequeñas). */
  function ajustarEscala(svg) {
    function medir() {
      var w = svg.getBoundingClientRect().width || 700;
      svg.style.setProperty("--sat-s", Math.min(1.35, Math.max(1, 700 / w)).toFixed(2));
    }
    medir();
    if (window.ResizeObserver) new ResizeObserver(medir).observe(svg);
    else window.addEventListener("resize", medir);
  }

  function iniciar() {
    var svg = $("mapadSvg");
    if (!svg) return;
    ajustarEscala(svg);
    cargarModos();
    var on = true;
    try { on = localStorage.getItem(LS_VISTA) !== "0"; } catch (e) { /* ok */ }
    aplicarVista(on);
    var bv = $("satVista");
    if (bv) bv.addEventListener("click", function () { aplicarVista(bv.getAttribute("aria-pressed") !== "true"); });

    svg.addEventListener("click", function (ev) {
      var b = ev.target.closest && ev.target.closest(".sat-modo");
      if (b) { ev.stopPropagation(); ciclar(b.dataset.id); }
    });
    svg.addEventListener("keydown", function (ev) {
      if (ev.key !== "Enter" && ev.key !== " ") return;
      var b = ev.target.closest && ev.target.closest(".sat-modo");
      if (b) { ev.preventDefault(); ciclar(b.dataset.id); }
    });
    var lista = $("mapadLista");
    if (lista) {
      lista.addEventListener("click", function (ev) {
        var b = ev.target.closest && ev.target.closest(".sat-modo-btn");
        if (b && b.dataset.id) ciclar(b.dataset.id);
      });
      new MutationObserver(function () { botonesLista(); actualizarLista(); }).observe(lista, { childList: true });
    }
    /* el mapa se construye cuando hay sesión: se espera a que aparezcan sus capas */
    new MutationObserver(engancharMapa).observe(svg, { childList: true });
    engancharMapa();
    /* al volver a marcar la lista tras cambiar de equipo, etc. */
    var app = $("mapadApp");
    if (app) app.addEventListener("change", function (ev) { if (ev.target.matches && ev.target.matches("#mapadLista input")) programar(); });
  }

  /* Lo usa la imagen que se descarga/comparte (js/mapa-desplazamientos.js) para saber si debe salir en 3D y con qué transporte. */
  window.MAPAD_SAT = {
    activo: function () { var lz = document.querySelector(".mapad-lienzo"); return !!lz && !lz.classList.contains("sat-plano"); },
    modo: function (id) { var e = porId.get(id); return modos[id] || (e && modoObligado(e)) || "coche"; }
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", iniciar);
  else iniciar();
})();
