/*!
 * El Otro Fútbol · Liquid Glass+ — FASE 1: tacto y movimiento  ·  FASE 2A: cristal y refracción
 *
 * Se carga DESPUÉS de liquid-glass.js (lo lanza preferencias.js) y se engancha a su DOM
 * (#eofTabbar en la web, #navApp en el panel) sin tocar el motor original.
 *
 * Añade, solo en móvil y solo cuando el cristal está activo (html.eof-lg-on):
 *   1. Luz táctil: un destello radial que sigue al dedo por la barra y dentro de la lente.
 *   2. Lente "elevada" al pulsar: aura/sombra más profunda y el icono de debajo crece.
 *   3. Squash & stretch con muelle propio (conserva volumen: se estira en X y se aplasta en Y).
 *   4. Háptico (navigator.vibrate) al pulsar y al cruzar de una pestaña a otra arrastrando.
 *   5. Continuidad entre páginas: la lente VIAJA desde la pestaña anterior hasta la nueva
 *      (la web es multipágina: sin esto la lente "aparece" ya colocada en cada carga).
 *   6. Barra compacta al hacer scroll hacia abajo y se expande al subir (iOS 26), solo en la web.
 *
 * FASE 2A (material):
 *   7. Cristal real con desenfoque en la hoja "Más" y en la cabecera (antes sólidas, ver
 *      preferencias.js: backdrop-filter:none). Solo con html.eof-lg-on y sin modo ahorro/ocupado.
 *   8. Refracción falsa para iOS/Safari (que no admite el filtro SVG de Chromium): anillo de
 *      borde con brillo/contraste y flecos de color, solo cuando la lente NO lleva .eof-lg-refrac.
 *   9. Aberración cromática en el borde de la lente (Chromium): vive en el filtro de
 *      liquid-glass.js. Opt-out: localStorage eof-lg-aberracion="off" o EOFLiquidGlass.aberracion(false).
 *
 * Respeta: data-eof-anim="off", prefers-reduced-motion, modo ahorro (data-eof-lg-ahorro),
 * cristal desactivado, alto contraste y forced-colors (todo eso apaga html.eof-lg-on).
 *
 * Opt-out por dispositivo (localStorage):  eof-lgp-haptico = "off"   eof-lgp-min = "off"
 * API:  EOFLiquidGlassPlus.haptico(bool)  .compactar(bool)  .activo()
 */
(function () {
  "use strict";
  if (window.EOFLiquidGlassPlus) return;

  var raiz = document.documentElement;
  var mqRed = window.matchMedia("(prefers-reduced-motion: reduce)");
  var BARRAS = [
    { id: "eofTabbar", tab: ".eof-tab", compactable: true },
    { id: "navApp", tab: ".bn-item", compactable: false }
  ];
  var vivas = [];
  var haptico = true;
  var compactar = true;
  try {
    haptico = localStorage.getItem("eof-lgp-haptico") !== "off";
    compactar = localStorage.getItem("eof-lgp-min") !== "off";
  } catch (e) {}

  function quieto() {
    return raiz.getAttribute("data-eof-anim") === "off" || mqRed.matches;
  }
  /* ahorro = dispositivo flojo o lento (permanente); ocupado = la página está renderizando (breve) */
  function ahorro() {
    return raiz.getAttribute("data-eof-lg-ahorro") === "on";
  }
  function ligero() {
    return ahorro() || raiz.getAttribute("data-eof-lg-ocupado") === "on";
  }
  function vibrar(ms) {
    if (!haptico || quieto()) return;
    try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) {}
  }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  /* ───────────── CSS ───────────── */
  function css() {
    if (document.getElementById("eof-lgp-css")) return;
    var C = [
      /* capas añadidas (luz de la barra, luz y aura de la lente) */
      ".eof-lgp-luz,.eof-lgp-lente-luz,.eof-lgp-aura{position:absolute;top:0;right:0;bottom:0;left:0;border-radius:inherit;pointer-events:none;}",
      ".eof-lgp-luz{z-index:0;opacity:0;transition:opacity .45s ease;",
      "  background:radial-gradient(circle 120px at var(--lgp-x,50%) var(--lgp-y,50%),rgba(255,255,255,.46),rgba(255,255,255,.15) 46%,rgba(255,255,255,0) 74%);}",
      'html[data-theme="dark"] .eof-lgp-luz{background:radial-gradient(circle 120px at var(--lgp-x,50%) var(--lgp-y,50%),rgba(255,255,255,.28),rgba(255,255,255,.09) 46%,rgba(255,255,255,0) 74%);}',
      ".eof-lg-ready[data-pulsado] > .eof-lgp-luz{opacity:1;transition-duration:.08s;}",
      ".eof-lgp-lente-luz{opacity:0;transition:opacity .35s ease;",
      "  background:radial-gradient(circle at var(--lgp-lx,50%) var(--lgp-ly,50%),rgba(255,255,255,.8),rgba(255,255,255,0) 64%);}",
      'html[data-theme="dark"] .eof-lgp-lente-luz{background:radial-gradient(circle at var(--lgp-lx,50%) var(--lgp-ly,50%),rgba(255,255,255,.5),rgba(255,255,255,0) 64%);}',
      ".eof-lg-ready[data-pulsado] .eof-lgp-lente-luz{opacity:.9;transition-duration:.08s;}",
      ".eof-lgp-aura{opacity:0;transition:opacity .3s ease;box-shadow:0 14px 28px rgba(12,27,46,.26),0 3px 8px rgba(12,27,46,.16);}",
      'html[data-theme="dark"] .eof-lgp-aura{box-shadow:0 14px 28px rgba(0,0,0,.6),0 3px 8px rgba(0,0,0,.4);}',
      ".eof-lg-ready[data-pulsado] .eof-lgp-aura{opacity:1;}",

      /* el icono que queda bajo la lente crece (en vez de encogerse con :active) */
      "html.eof-lg-on .eof-lg-ready .eof-tab.eof-lgp-bajo svg{transform:translateY(-1px) scale(1.16);transition:transform .32s cubic-bezier(.3,1.5,.4,1);}",
      "html.eof-lg-on .eof-lg-ready .bn-item .bn-ico{transition:transform .32s cubic-bezier(.3,1.5,.4,1),background-color .2s;}",
      "html.eof-lg-on .eof-lg-ready .bn-item.eof-lgp-bajo .bn-ico{transform:scale(1.15);}",

      /* rebote del icono al llegar la lente a su pestaña */
      "@keyframes eof-lgp-pop{0%{transform:scale(.8)}45%{transform:scale(1.22)}100%{transform:scale(1)}}",
      "html.eof-lg-on .eof-lg-ready .eof-tab.eof-lgp-pop svg,html.eof-lg-on .eof-lg-ready .bn-item.eof-lgp-pop .bn-ico{animation:eof-lgp-pop .55s cubic-bezier(.3,1.4,.4,1);}",

      /* barra compacta (solo web). Se usa la propiedad individual `scale`, que se compone con
         el `transform` que ya usan las reglas de ocultar (teclado, modales, buscador). */
      "html.eof-lg-on #eofTabbar{transform-origin:50% 100%;}",
      "html.eof-lg-on #eofTabbar.eof-lgp-mov{transition:transform .2s var(--eof-ease,ease),visibility 0s linear 0s,scale .5s cubic-bezier(.3,1.25,.4,1);}",
      "html.eof-lg-on #eofTabbar.eof-lgp-min{scale:.84;}",
      "html.eof-lg-on #eofTabbar.eof-lgp-mov .eof-tab{transition:font-size .35s var(--eof-ease,ease),padding-top .35s var(--eof-ease,ease),gap .35s var(--eof-ease,ease);}",
      "html.eof-lg-on #eofTabbar.eof-lgp-min .eof-tab{font-size:0;gap:0;padding-top:15px;}",

      /* ── FASE 2A · 7. cristal real en cabecera y hoja "Más" ──
         preferencias.js las deja sólidas (--eof-vidrio-fuerte + backdrop-filter:none). Aquí se
         les devuelve el desenfoque con un selector un punto más específico (lleva `body`), así
         gana sin depender del orden de carga. El tinte respeta la intensidad elegida (--lg-ik). */
      "html.eof-lg-on:not([data-eof-lg-ahorro='on']):not([data-eof-lg-ocupado='on']) body:not(.eof-buscar-abierto) .main-header{",
      "  background:linear-gradient(160deg,rgb(255 255 255 / calc(.78 * var(--lg-ik,1))),rgb(255 255 255 / calc(.60 * var(--lg-ik,1))));",
      "  -webkit-backdrop-filter:blur(20px) saturate(1.7);backdrop-filter:blur(20px) saturate(1.7);}",
      'html[data-theme="dark"].eof-lg-on:not([data-eof-lg-ahorro=\'on\']):not([data-eof-lg-ocupado=\'on\']) body:not(.eof-buscar-abierto) .main-header{',
      "  background:linear-gradient(160deg,rgb(40 50 70 / calc(.80 * var(--lg-ik,1))),rgb(23 29 41 / calc(.66 * var(--lg-ik,1))));}",

      "html.eof-lg-on:not([data-eof-lg-ahorro='on']):not([data-eof-lg-ocupado='on']) body .eof-sheet{",
      "  background:linear-gradient(170deg,rgb(255 255 255 / calc(.80 * var(--lg-ik,1))),rgb(255 255 255 / calc(.66 * var(--lg-ik,1))));",
      "  -webkit-backdrop-filter:blur(28px) saturate(1.8);backdrop-filter:blur(28px) saturate(1.8);}",
      'html[data-theme="dark"].eof-lg-on:not([data-eof-lg-ahorro=\'on\']):not([data-eof-lg-ocupado=\'on\']) body .eof-sheet{',
      "  background:linear-gradient(170deg,rgb(40 50 70 / calc(.84 * var(--lg-ik,1))),rgb(23 29 41 / calc(.72 * var(--lg-ik,1))));}",
      /* brillo de borde superior de la hoja: va DETRÁS del contenido (z-index:-1 dentro del
         contexto de apilamiento de la hoja) para no lavar el texto */
      'html.eof-lg-on:not([data-eof-lg-ahorro=\'on\']):not([data-eof-lg-ocupado=\'on\']) body .eof-sheet::before{',
      '  content:"";position:absolute;top:0;right:0;left:0;height:110px;z-index:-1;pointer-events:none;border-radius:inherit;',
      "  background:linear-gradient(180deg,rgba(255,255,255,.38),rgba(255,255,255,0));}",
      'html[data-theme="dark"].eof-lg-on:not([data-eof-lg-ahorro=\'on\']):not([data-eof-lg-ocupado=\'on\']) body .eof-sheet::before{',
      "  background:linear-gradient(180deg,rgba(255,255,255,.12),rgba(255,255,255,0));}",

      /* ── FASE 2A · 8. refracción falsa (iOS/Safari y cualquier lente sin filtro SVG) ──
         Anillo de borde: realza brillo/contraste/saturación solo hacia el canto (máscara
         radial), como si el cristal curvado concentrase la luz, y le añade flecos rojo/azul
         (aberración cromática "de pega"). El centro queda limpio. */
      ".eof-lgp-refr{display:none;position:absolute;top:0;right:0;bottom:0;left:0;border-radius:inherit;pointer-events:none;}",
      "html.eof-lg-on:not([data-eof-lg-ahorro='on']):not([data-eof-lg-ocupado='on']) .eof-lg-lente:not(.eof-lg-refrac) > .eof-lgp-refr{",
      "  display:block;",
      "  -webkit-backdrop-filter:blur(.7px) saturate(1.55) brightness(1.12) contrast(1.14);",
      "  backdrop-filter:blur(.7px) saturate(1.55) brightness(1.12) contrast(1.14);",
      "  background:radial-gradient(ellipse 62% 46% at 50% 112%,rgba(255,255,255,.42),rgba(255,255,255,0) 72%),",
      "             radial-gradient(ellipse 52% 36% at 50% -14%,rgba(255,255,255,.30),rgba(255,255,255,0) 70%);",
      "  box-shadow:inset 2.5px 0 3px -1.5px rgba(255,70,90,.26),inset -2.5px 0 3px -1.5px rgba(70,140,255,.30),",
      "             inset 0 -3px 5px -3px rgba(255,255,255,.55),inset 0 3px 5px -3px rgba(255,255,255,.4);",
      "  -webkit-mask-image:radial-gradient(ellipse farthest-side at 50% 50%,transparent 58%,#000 99%);",
      "  mask-image:radial-gradient(ellipse farthest-side at 50% 50%,transparent 58%,#000 99%);}",
      'html[data-theme="dark"].eof-lg-on:not([data-eof-lg-ahorro=\'on\']):not([data-eof-lg-ocupado=\'on\']) .eof-lg-lente:not(.eof-lg-refrac) > .eof-lgp-refr{',
      "  -webkit-backdrop-filter:blur(.7px) saturate(1.45) brightness(1.18) contrast(1.1);",
      "  backdrop-filter:blur(.7px) saturate(1.45) brightness(1.18) contrast(1.1);",
      "  background:radial-gradient(ellipse 62% 46% at 50% 112%,rgba(255,255,255,.24),rgba(255,255,255,0) 72%),",
      "             radial-gradient(ellipse 52% 36% at 50% -14%,rgba(255,255,255,.16),rgba(255,255,255,0) 70%);}",
      /* el aura de pulsación queda por encima del anillo (aparece al elevar la lente) */
      ".eof-lg-lente > .eof-lgp-refr{z-index:0;}",

      "@media (prefers-reduced-motion:reduce){",
      "  html.eof-lg-on .eof-lg-ready .eof-tab.eof-lgp-pop svg,html.eof-lg-on .eof-lg-ready .bn-item.eof-lgp-pop .bn-ico{animation:none;}",
      "  html.eof-lg-on #eofTabbar.eof-lgp-mov{transition:none;}",
      "}",
      "@media print{.eof-lgp-luz,.eof-lgp-lente-luz,.eof-lgp-aura,.eof-lgp-refr{display:none!important;}}"
    ];
    var s = document.createElement("style");
    s.id = "eof-lgp-css";
    s.textContent = C.join("\n");
    document.head.appendChild(s);
  }

  /* ───────────── utilidades de la lente ───────────── */
  function leerX(lente) {
    var m = /translate3d\(\s*(-?[\d.]+)px/.exec(lente.style.transform || "");
    return m ? parseFloat(m[1]) : null;
  }
  function tabs(b) {
    return [].slice.call(b.el.querySelectorAll(b.cfg.tab));
  }
  function marcarBajo(b, tab) {
    if (b.bajo === tab) return;
    var ant = b.bajo;
    b.bajo = tab;
    if (ant) ant.classList.remove("eof-lgp-bajo");
    if (tab) {
      tab.classList.add("eof-lgp-bajo");
      if (ant) vibrar(6); /* tic al pasar de una pestaña a otra */
    }
  }
  function tabMasCercana(b, cx) {
    var mejor = null, d = 1e9;
    tabs(b).forEach(function (t) {
      var r = t.getBoundingClientRect();
      var dd = Math.abs(r.left + r.width / 2 - cx);
      if (dd < d) { d = dd; mejor = t; }
    });
    return mejor;
  }

  /* ───────────── luz táctil ───────────── */
  function luz(b, ev) {
    var rb = b.el.getBoundingClientRect();
    if (!rb.width) return;
    b.el.style.setProperty("--lgp-x", (ev.clientX - rb.left).toFixed(0) + "px");
    b.el.style.setProperty("--lgp-y", (ev.clientY - rb.top).toFixed(0) + "px");
    var rl = b.lente.getBoundingClientRect();
    if (rl.width) {
      b.lente.style.setProperty("--lgp-lx", clamp(((ev.clientX - rl.left) / rl.width) * 100, 0, 100).toFixed(0) + "%");
      b.lente.style.setProperty("--lgp-ly", clamp(((ev.clientY - rl.top) / rl.height) * 100, 0, 100).toFixed(0) + "%");
    }
  }

  /* ───────────── squash & stretch con muelle ───────────── */
  function bucle(b) {
    if (b.raf || !b.vivo) return;
    b.t0 = performance.now();
    b.raf = requestAnimationFrame(function (t) { paso(b, t); });
  }
  function reposo(b) {
    b.raf = 0; b.px = null; b.sx = 1; b.sy = 1; b.vy = 0; b.vx = 0; b.calma = 0;
    b.lente.style.removeProperty("scale");
  }
  function paso(b, t) {
    b.raf = 0;
    if (!b.vivo || !b.lente.classList.contains("visible") || quieto() || ligero()) { reposo(b); return; }
    var dt = clamp((t - b.t0) / 1000, 0.004, 0.032);
    b.t0 = t;
    var r = b.lente.getBoundingClientRect();
    var cx = r.left + r.width / 2;
    var v = b.px == null ? 0 : (cx - b.px) / dt;
    b.px = cx;
    var av = Math.abs(v);

    /* Si el motor está moviendo la lente con una transición CSS (toque / continuidad), él no
       la estira: lo hacemos nosotros en X. Si va con su propio muelle (arrastre), él ya estira
       en X y nosotros solo aplastamos en Y para conservar el volumen. */
    var enCss = (b.lente.style.transition || "").indexOf("transform") > -1;
    var objX = enCss ? 1 + Math.min(av / 3400, 0.13) : 1;
    var objY = 1 - Math.min(av / 2600, 0.16) * 0.6;
    var K = 430, Cd = 2 * 0.55 * Math.sqrt(K);
    b.vx += (K * (objX - b.sx) - Cd * b.vx) * dt; b.sx += b.vx * dt;
    b.vy += (K * (objY - b.sy) - Cd * b.vy) * dt; b.sy += b.vy * dt;
    b.lente.style.scale = b.sx.toFixed(4) + " " + b.sy.toFixed(4);

    /* icono bajo la lente + háptico al cambiar de pestaña (solo si hay un dedo apoyado) */
    if (b.dedo && b.arrastre) marcarBajo(b, tabMasCercana(b, cx));

    var quieta = av < 10 && Math.abs(b.sy - 1) < 0.002 && Math.abs(b.sx - 1) < 0.002 && Math.abs(b.vy) < 0.05;
    if (quieta && !b.dedo) {
      if (++b.calma > 6) { reposo(b); return; }
    } else b.calma = 0;
    b.raf = requestAnimationFrame(function (tt) { paso(b, tt); });
  }

  /* ───────────── continuidad entre páginas ───────────── */
  function continuidad(b) {
    function lanzar() {
      var x = leerX(b.lente);
      if (x == null) return;
      var kx = "eof-lgp-x:" + b.cfg.id, prev = null, hace = 1e9;
      try {
        var raw = sessionStorage.getItem(kx);
        prev = raw == null ? null : parseFloat(raw);
        hace = Date.now() - (parseInt(sessionStorage.getItem("eof-lgp-t"), 10) || 0);
        sessionStorage.setItem(kx, String(x));
      } catch (e) {}
      if (prev == null || !isFinite(prev) || hace > 6000 || Math.abs(prev - x) < 4) return;
      if (quieto() || ahorro()) return; /* la transición es de compositor: vale aunque la página esté ocupada */

      var st = b.lente.style;
      st.transition = "none";
      st.transform = "translate3d(" + prev + "px,0,0)";
      void b.lente.offsetWidth;
      /* dos rAF: el motor limpia su transition en el siguiente frame; arrancamos después */
      requestAnimationFrame(function () {
        requestAnimationFrame(function () {
          if (!b.vivo) return;
          st.transition = "transform .62s cubic-bezier(.28,1.28,.4,1),opacity .2s,background-color .2s";
          st.transform = "translate3d(" + x + "px,0,0)";
          bucle(b);
          setTimeout(function () { if (b.vivo) st.transition = ""; }, 720);
          setTimeout(function () {
            if (!b.vivo) return;
            var act = b.el.querySelector(b.cfg.tab + ".activo, " + b.cfg.tab + '[aria-current="page"]');
            if (!act) return;
            act.classList.add("eof-lgp-pop");
            setTimeout(function () { act.classList.remove("eof-lgp-pop"); }, 650);
          }, 330);
        });
      });
    }
    if (b.lente.classList.contains("visible")) { lanzar(); return; }
    var mo = new MutationObserver(function () {
      if (b.lente.classList.contains("visible")) { mo.disconnect(); lanzar(); }
    });
    mo.observe(b.lente, { attributes: true, attributeFilter: ["class"] });
    b.moCont = mo;
  }

  /* ───────────── montar / desmontar una barra ───────────── */
  function montar(cfg) {
    var el = document.getElementById(cfg.id);
    if (!el || !el.classList.contains("eof-lg-ready")) return;
    var lente = null;
    for (var i = 0; i < el.children.length; i++) {
      if (el.children[i].classList.contains("eof-lg-lente")) { lente = el.children[i]; break; }
    }
    if (!lente) return;
    var prev = el.__lgp;
    if (prev && prev.lente === lente && prev.vivo) return;
    if (prev) desmontar(prev);

    var b = {
      cfg: cfg, el: el, lente: lente, vivo: true, dedo: false, bajo: null,
      raf: 0, t0: 0, px: null, sx: 1, sy: 1, vx: 0, vy: 0, calma: 0, moCont: null
    };
    el.__lgp = b;
    vivas.push(b);

    b.luz = document.createElement("span");
    b.luz.className = "eof-lgp-luz";
    b.luz.setAttribute("aria-hidden", "true");
    el.insertBefore(b.luz, lente.nextSibling);

    b.aura = document.createElement("span");
    b.aura.className = "eof-lgp-aura";
    b.llente = document.createElement("span");
    b.llente.className = "eof-lgp-lente-luz";
    /* anillo de refracción falsa: solo se ve si la lente no lleva el filtro SVG (CSS lo decide) */
    b.refr = document.createElement("span");
    b.refr.className = "eof-lgp-refr";
    [b.refr, b.aura, b.llente].forEach(function (n) { n.setAttribute("aria-hidden", "true"); lente.appendChild(n); });

    b.onDown = function (ev) {
      if (ev.pointerType === "mouse" && ev.button !== 0) return;
      /* Barra compacta: el primer toque la expande (y deja pasar el clic al enlace) */
      if (cfg.compactable && b.el.classList.contains("eof-lgp-min")) {
        compacta(false);
        ev.stopImmediatePropagation();
        return;
      }
      var t = ev.target && ev.target.closest ? ev.target.closest(cfg.tab) : null;
      if (!t || !el.contains(t)) return;
      b.dedo = true;
      b.arrastre = false;
      b.x0 = ev.clientX;
      luz(b, ev);
      marcarBajo(b, t);
      vibrar(8);
      bucle(b);
    };
    b.onMove = function (ev) {
      if (!b.dedo) return;
      if (!b.arrastre && Math.abs(ev.clientX - b.x0) > 7) b.arrastre = true;
      if (b.pend) return;
      b.pend = requestAnimationFrame(function () { b.pend = 0; luz(b, ev); });
      bucle(b);
    };
    b.onUp = function () {
      if (!b.dedo) return;
      b.dedo = false;
      b.arrastre = false;
      clearTimeout(b.tBajo);
      b.tBajo = setTimeout(function () { marcarBajo(b, null); }, 140);
      bucle(b);
    };
    b.onTrans = function (ev) {
      if (ev.target === lente && ev.propertyName === "transform") bucle(b);
    };
    /* captura: nos ejecutamos antes que el motor para poder expandir la barra compacta */
    el.addEventListener("pointerdown", b.onDown, true);
    el.addEventListener("pointermove", b.onMove, { passive: true });
    el.addEventListener("pointerup", b.onUp, { passive: true });
    el.addEventListener("pointercancel", b.onUp, { passive: true });
    lente.addEventListener("transitionstart", b.onTrans);

    continuidad(b);
  }

  function desmontar(b) {
    b.vivo = false;
    var i = vivas.indexOf(b);
    if (i > -1) vivas.splice(i, 1);
    if (b.moCont) b.moCont.disconnect();
    cancelAnimationFrame(b.raf);
    cancelAnimationFrame(b.pend || 0);
    clearTimeout(b.tBajo);
    b.el.removeEventListener("pointerdown", b.onDown, true);
    b.el.removeEventListener("pointermove", b.onMove, false);
    b.el.removeEventListener("pointerup", b.onUp, false);
    b.el.removeEventListener("pointercancel", b.onUp, false);
    b.lente.removeEventListener("transitionstart", b.onTrans, false);
    [b.luz, b.refr, b.aura, b.llente].forEach(function (n) { if (n && n.parentNode) n.parentNode.removeChild(n); });
    b.lente.style.removeProperty("scale");
    tabs(b).forEach(function (t) { t.classList.remove("eof-lgp-bajo", "eof-lgp-pop"); });
    b.el.classList.remove("eof-lgp-min", "eof-lgp-mov");
    b.el.style.removeProperty("--lgp-x");
    b.el.style.removeProperty("--lgp-y");
    if (b.el.__lgp === b) b.el.__lgp = null;
  }

  /* ───────────── barra compacta al hacer scroll (solo #eofTabbar) ───────────── */
  var C = { on: false, min: false, ult: 0, acum: 0, pend: false, t: 0 };

  function barraWeb() {
    var b = document.getElementById("eofTabbar");
    return b && b.__lgp ? b : null;
  }
  function compacta(v) {
    var el = barraWeb();
    if (!el || C.min === v) return;
    C.min = v;
    el.classList.add("eof-lgp-mov");
    void el.offsetWidth;
    el.classList.toggle("eof-lgp-min", v);
    clearTimeout(C.t);
    C.t = setTimeout(function () {
      el.classList.remove("eof-lgp-mov");
      /* al volver a tamaño normal, que el motor vuelva a medir la lente con rects sin escalar */
      if (!v && window.EOFLiquidGlass && EOFLiquidGlass.refrescar) EOFLiquidGlass.refrescar();
    }, 560);
  }
  function alScroll() {
    if (C.pend) return;
    C.pend = true;
    requestAnimationFrame(function () {
      C.pend = false;
      if (!compactar || quieto() || !raiz.classList.contains("eof-lg-on")) { if (C.min) compacta(false); return; }
      var y = window.pageYOffset || 0;
      var dy = y - C.ult;
      C.ult = y;
      if (dy === 0) return;
      if ((dy > 0) !== (C.acum > 0)) C.acum = 0; /* cambio de sentido: reinicia */
      C.acum += dy;
      var fin = y + window.innerHeight >= document.documentElement.scrollHeight - 60;
      if (y < 70 || fin || C.acum < -16) { compacta(false); if (y < 70) C.acum = 0; }
      else if (y > 150 && C.acum > 26) compacta(true);
    });
  }
  function activarCompacta(on) {
    if (on === C.on) return;
    C.on = on;
    if (on) {
      C.ult = window.pageYOffset || 0;
      window.addEventListener("scroll", alScroll, { passive: true });
      window.addEventListener("resize", expandirYa, { passive: true });
      window.addEventListener("orientationchange", expandirYa, { passive: true });
    } else {
      window.removeEventListener("scroll", alScroll, false);
      window.removeEventListener("resize", expandirYa, false);
      window.removeEventListener("orientationchange", expandirYa, false);
      C.min = false;
    }
  }
  function expandirYa() { if (C.min) compacta(false); }

  /* ───────────── sincronización con el motor ───────────── */
  function sincronizar() {
    if (raiz.classList.contains("eof-lg-on")) {
      css();
      BARRAS.forEach(montar);
      activarCompacta(true);
    } else {
      vivas.slice().forEach(desmontar);
      activarCompacta(false);
    }
  }

  /* guarda la hora al salir: la página siguiente solo anima si la navegación fue inmediata */
  window.addEventListener("pagehide", function () {
    try { sessionStorage.setItem("eof-lgp-t", String(Date.now())); } catch (e) {}
  });
  document.addEventListener("click", function (ev) {
    var a = ev.target && ev.target.closest ? ev.target.closest("a[href]") : null;
    if (a) { try { sessionStorage.setItem("eof-lgp-t", String(Date.now())); } catch (e) {} }
  }, true);

  window.EOFLiquidGlassPlus = {
    haptico: function (v) {
      haptico = !!v;
      try { localStorage.setItem("eof-lgp-haptico", haptico ? "on" : "off"); } catch (e) {}
    },
    compactar: function (v) {
      compactar = !!v;
      try { localStorage.setItem("eof-lgp-min", compactar ? "on" : "off"); } catch (e) {}
      if (!compactar) expandirYa();
    },
    activo: function () { return vivas.length > 0; }
  };

  function iniciar() {
    new MutationObserver(sincronizar).observe(raiz, { attributes: true, attributeFilter: ["class"] });
    /* las barras se crean después (app-movil.js usa setTimeout): vigilamos el body */
    new MutationObserver(function () { if (raiz.classList.contains("eof-lg-on")) sincronizar(); })
      .observe(document.body, { childList: true });
    sincronizar();
  }
  if (document.body) iniciar();
  else document.addEventListener("DOMContentLoaded", iniciar);
})();
