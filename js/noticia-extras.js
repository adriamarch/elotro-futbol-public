/* noticia-extras.js — dos detalles de la noticia:
   1) «Seguir donde lo dejaste»: recuerda por dónde ibas (solo en tu navegador, 14 días) y te lleva a ese punto.
   2) «Compartir una frase»: eliges una frase del texto y se genera una imagen con ella, el titular y el logo. */
window.EOFNoticiaExtras = (function () {
  "use strict";
  var CLAVE = "eof_por_donde_iba", MAX = 30, DIAS = 14;
  var tr = function (s) { return window.EOFIdioma ? EOFIdioma.t(s) : s; };

  /* ---------- Seguir donde lo dejaste ---------- */
  function leer() { try { return JSON.parse(localStorage.getItem(CLAVE) || "{}") || {}; } catch (_) { return {}; } }
  function guardar(m) {
    try {
      var lim = Date.now() - DIAS * 864e5, k = Object.keys(m).filter(function (s) { return m[s] && m[s].t > lim; }).sort(function (a, b) { return m[b].t - m[a].t; }).slice(0, MAX), n = {};
      k.forEach(function (s) { n[s] = m[s]; });
      localStorage.setItem(CLAVE, JSON.stringify(n));
    } catch (_) { /* sin almacenamiento: no se recuerda */ }
  }
  function bloques(cuerpo) { return [].filter.call(cuerpo.querySelectorAll("p,h2,h3,li,blockquote"), function (e) { return e.offsetHeight && e.textContent.trim(); }); }
  function reanudar(slug, cuerpo) {
    var altura = function () { return innerHeight * .35; };
    /* Se guarda el párrafo y no los píxeles: así vale igual en otro ancho de pantalla o con otro tamaño de letra. */
    function donde() {
      var b = bloques(cuerpo), i = -1;
      b.forEach(function (e, k) { if (e.getBoundingClientRect().top < altura()) i = k; });
      return { i: i, n: b.length, fin: cuerpo.getBoundingClientRect().bottom < innerHeight * .9 };
    }
    var previo = leer()[slug], tocado = false, espera = 0;
    function apunta() {
      if (!tocado || !cuerpo.isConnected) return;
      var d = donde(), m = leer();
      if (d.fin) delete m[slug];
      else if (d.i >= 2) m[slug] = { i: d.i, n: d.n, t: Date.now() };
      else return;
      guardar(m);
    }
    addEventListener("scroll", function () { tocado = true; clearTimeout(espera); espera = setTimeout(apunta, 400); }, { passive: true });
    addEventListener("pagehide", apunta);
    if (!previo || previo.i < 2 || location.hash) return;
    setTimeout(function () {
      var b = bloques(cuerpo), i = b.length === previo.n ? previo.i : Math.round(previo.i / previo.n * b.length), meta = b[Math.min(i, b.length - 1)];
      /* Si el navegador ya ha vuelto solo a ese punto, el botón sobra. */
      if (!meta || meta.getBoundingClientRect().top < innerHeight * 1.2) return;
      var c = document.createElement("div"); c.className = "seguir-leyendo";
      c.innerHTML = '<button type="button" class="seguir-leyendo-ir"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M6 13l6 6 6-6"/></svg><span>Seguir donde lo dejaste</span></button><button type="button" class="seguir-leyendo-no" aria-label="Cerrar">×</button>';
      document.body.appendChild(c); requestAnimationFrame(function () { c.classList.add("ver"); });
      function fuera() { removeEventListener("scroll", mira); c.classList.remove("ver"); setTimeout(function () { c.remove(); }, 300); }
      function mira() { if (meta.getBoundingClientRect().top < innerHeight * .6) fuera(); }
      addEventListener("scroll", mira, { passive: true });
      c.querySelector(".seguir-leyendo-no").onclick = fuera;
      c.querySelector(".seguir-leyendo-ir").onclick = function () {
        var quieto = document.documentElement.dataset.eofAnim === "off" || matchMedia("(prefers-reduced-motion: reduce)").matches;
        fuera();
        scrollTo({ top: meta.getBoundingClientRect().top + scrollY - altura() + 8, behavior: quieto ? "auto" : "smooth" });
        meta.classList.add("aqui-ibas"); setTimeout(function () { meta.classList.remove("aqui-ibas"); }, 3200);
      };
      setTimeout(function () { if (c.isConnected) fuera(); }, 15000);
    }, 700);
  }

  /* ---------- Compartir una frase ---------- */
  function frases(cuerpo) {
    var r = [], vistas = {};
    [].forEach.call(cuerpo.querySelectorAll("p,blockquote,li"), function (e) {
      if (e.closest("figure,table,.article-tweet,.encuesta-widget,.twitter-tweet,.instagram-media") || e.querySelector("p,li")) return;
      var t = e.textContent.replace(/\s+/g, " ").trim(), l;
      if (window.Intl && Intl.Segmenter) l = [].map.call(Array.from(new Intl.Segmenter(document.documentElement.lang || "es", { granularity: "sentence" }).segment(t)), function (s) { return s.segment; });
      else l = t.match(/[^.!?…]+[.!?…]+["»”']?|[^.!?…]+$/g) || [];
      l.forEach(function (f) { f = f.trim(); if (f.length >= 35 && f.length <= 240 && !vistas[f]) { vistas[f] = 1; r.push(f); } });
    });
    return r;
  }
  function imagen(src) { return new Promise(function (ok) { var i = new Image(); i.onload = function () { ok(i); }; i.onerror = function () { ok(null); }; i.src = src; }); }
  function lineas(x, texto, ancho) {
    var l = [], a = "";
    texto.split(" ").forEach(function (p) { var n = a ? a + " " + p : p; if (a && x.measureText(n).width > ancho) { l.push(a); a = p; } else a = n; });
    return a ? l.concat(a) : l;
  }
  /* La imagen ya lleva su comilla grande: se quitan las de fuera solo si envuelven toda la frase. */
  function sinComillas(f) { var m = f.match(/^[“"«]([^“”"«»]+)[”"»]([.!?…]?)$/); return m ? m[1].trim() + m[2] : f; }
  async function pintar(c, frase, titular, seccion) {
    var W = 1080, H = 1350, x = c.getContext("2d"), M = 96;
    var ser = '"Playfair Display", Georgia, serif', tit = 'Oswald, "Arial Narrow", sans-serif', txt = "Inter, Arial, sans-serif";
    try { await Promise.all([document.fonts.load("700 60px " + ser), document.fonts.load("600 30px " + tit), document.fonts.load("600 30px " + txt)]); } catch (_) { /* con la de reserva */ }
    var logo = await imagen("/img/logo.png");
    c.width = W; c.height = H;
    var g = x.createLinearGradient(0, 0, W * .6, H); g.addColorStop(0, "#1a3656"); g.addColorStop(.6, "#0c1b2e"); g.addColorStop(1, "#08121f");
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    x.fillStyle = "#d1132e"; x.fillRect(0, 0, 14, H);
    x.fillStyle = "rgba(91,184,232,.22)"; x.font = "700 420px " + ser; x.textBaseline = "alphabetic"; x.fillText("“", M - 26, 400);
    /* La frase, tan grande como quepa. */
    var t = 84, l; do { x.font = "700 " + t + "px " + ser; l = lineas(x, sinComillas(frase), W - M * 2); t -= 2; } while (l.length * (t + 2) * 1.26 > 610 && t > 34); t += 2;
    var alto = l.length * t * 1.26, y = 285 + (640 - alto) / 2 + t;
    x.fillStyle = "#fff"; l.forEach(function (s, i) { x.fillText(s, M, y + i * t * 1.26); });
    x.fillStyle = "#d1132e"; x.fillRect(M, 985, 84, 7);
    x.fillStyle = "#a8dcf5"; x.font = "600 27px " + tit; if (seccion) x.fillText(seccion.toUpperCase(), M, 1042);
    x.fillStyle = "rgba(255,255,255,.88)"; x.font = "600 34px " + txt;
    var h = lineas(x, titular, W - M * 2); if (h.length > 3) { h = h.slice(0, 3); h[2] += "…"; }
    h.forEach(function (s, i) { x.fillText(s, M, 1092 + i * 45); });
    if (logo) { var k = 84 / logo.naturalHeight; x.drawImage(logo, M, 1232, logo.naturalWidth * k, 84); x.fillStyle = "#fff"; x.font = "700 32px " + txt; x.fillText("elotrofutbol.eu", M + logo.naturalWidth * k + 22, 1286); }
  }
  function abrir(lista, titular, seccion) {
    var d = document.createElement("dialog"); d.className = "frase-dialogo"; d.setAttribute("aria-label", tr("Compartir una frase"));
    d.innerHTML = '<div class="frase-caja"><div class="frase-cab"><h2>Compartir una frase</h2><button type="button" class="frase-cerrar" aria-label="Cerrar">×</button></div><div class="frase-cuerpo"><div class="frase-vista"><canvas width="1080" height="1350" role="img" aria-label="Vista previa de la imagen"></canvas></div><div class="frase-lista" role="radiogroup" aria-label="Elige una frase"></div></div><div class="frase-pie"><button type="button" class="frase-hecho">Compartir imagen</button></div></div>';
    var cv = d.querySelector("canvas"), caja = d.querySelector(".frase-lista"), turno = Promise.resolve(), elegida = "";
    function elige(f) { elegida = f; turno = turno.then(function () { return elegida === f ? pintar(cv, f, titular, seccion) : null; }); }
    lista.forEach(function (f, i) {
      var l = document.createElement("label"); l.innerHTML = '<input type="radio" name="frase"><span data-no-traducir></span>'; l.lastChild.textContent = f;
      l.firstChild.onchange = function () { elige(f); }; if (!i) l.firstChild.checked = true; caja.appendChild(l);
    });
    elige(lista[0]);
    d.querySelector(".frase-cerrar").onclick = function () { d.close(); };
    d.onclick = function (e) { if (e.target === d) d.close(); };
    d.onclose = function () { d.remove(); document.documentElement.classList.remove("frase-abierta"); };
    var b = d.querySelector(".frase-hecho");
    b.onclick = async function () {
      b.disabled = true;
      try {
        await turno;
        var blob = await new Promise(function (r) { cv.toBlob(r, "image/png"); }); if (!blob) throw new Error("imagen");
        var f = new File([blob], "frase-elotrofutbol.png", { type: "image/png" });
        if (navigator.canShare && navigator.canShare({ files: [f] })) await navigator.share({ files: [f], title: titular, text: location.origin + location.pathname });
        else { var u = URL.createObjectURL(blob), a = document.createElement("a"); a.href = u; a.download = f.name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 4000); }
      } catch (e) { if (e.name !== "AbortError" && window.EOF && EOF.toast) EOF.toast("No se ha podido generar la imagen. Inténtalo de nuevo.", "error"); }
      b.disabled = false;
    };
    document.body.appendChild(d); document.documentElement.classList.add("frase-abierta"); d.showModal();
  }
  function boton(cuerpo, zona) {
    if (!zona || !window.HTMLDialogElement || document.querySelector(".btn-frase")) return;
    if (!frases(cuerpo).length) return;
    var b = document.createElement("button"); b.type = "button"; b.className = "btn-frase";
    b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 7H5v6h5V7zm0 6c0 3-1.5 4.5-4 5M19 7h-5v6h5V7zm0 6c0 3-1.5 4.5-4 5"/></svg><span>Compartir una frase</span>';
    b.onclick = function () { var l = frases(cuerpo), h = document.querySelector(".article-header h1"), s = document.querySelector(".article-header .cat"); if (l.length) abrir(l, h ? h.textContent.trim() : document.title, s ? s.textContent.trim() : ""); };
    zona.appendChild(b);
  }
  return { montar: function (slug) {
    var cuerpo = document.querySelector(".article-body"); if (!cuerpo) return;
    boton(cuerpo, document.getElementById("lectAccionesNoticia"));
    if (slug) reanudar(slug, cuerpo);
  } };
})();
