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
 * FASE 2B-1 (reactividad al entorno):
 *  10. Tinte adaptativo: la barra oscurece o aclara su cristal y sus colores según lo que tiene
 *      debajo (muestreo por elementsFromPoint al hacer scroll, con límite de ritmo, histéresis y
 *      autodesconexión si cuesta demasiado). Atributo data-lgp-tinte="oscurece|aclara" en la barra.
 *  11. Brillos con el giroscopio: un reflejo en la barra y otro en la lente que se desplazan con la
 *      inclinación del móvil. iOS exige permiso con un gesto: se pide al primer toque en la barra
 *      que no navegue (p. ej. «Más») o al activar el interruptor de Preferencias. Si se rechaza, no
 *      hay sensor, hay reducción de movimiento o modo ahorro, el aspecto es el de siempre.
 *
 * FASE 4/5 (fidelidad Apple, una capa): la barra es una sola cápsula de cristal con grosor y reflejo
 *   propios; el reflejo de la lente rota con su posición y el giroscopio; grosor de vidrio por sombras interiores, reflejo especular de dos
 *   lóbulos en el canto de la lente y de la barra, lente casi transparente.
 *
 * Respeta: data-eof-anim="off", prefers-reduced-motion, modo ahorro (data-eof-lg-ahorro),
 * cristal desactivado, alto contraste y forced-colors (todo eso apaga html.eof-lg-on).
 *
 * Opt-out por dispositivo (localStorage):  eof-lgp-haptico = "off"   eof-lgp-min = "off"
 *                                           eof-lgp-tinte = "off"    eof-lgp-giro = "off"
 * Preferencias (preferencias.js): interruptor «Brillos con el movimiento» → html[data-eof-giro="off"]
 * API:  EOFLiquidGlassPlus.haptico(bool)  .compactar(bool)  .tinte(bool)  .giroscopio(bool)
 *       .estado()  .activo()      (giroscopio(true) debe llamarse desde un gesto del usuario)
 */
(function () {
  "use strict";
  if (window.EOFLiquidGlassPlus) return;

  var raiz = document.documentElement;
  /* modo "una capa" (por defecto): la barra es UNA cápsula de cristal (su ::before) con el borde
     dibujado en ella misma, y la lente una pastilla; sin capas decorativas encima. Para volver
     al modo con luz táctil, brillos y anillo:  localStorage.setItem("eof-lgp-capas","multi") */
  try { if (localStorage.getItem("eof-lgp-capas") !== "multi") raiz.classList.add("eof-lgp-una"); } catch (e) { raiz.classList.add("eof-lgp-una"); }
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
      ".eof-lgp-luz{z-index:0;opacity:0;overflow:hidden;transition:opacity .45s ease;}",
      ".eof-lgp-luz > i{position:absolute;display:block;left:0;top:0;width:240px;height:240px;margin:-120px 0 0 -120px;will-change:transform;",
      "  background:radial-gradient(circle,rgba(255,255,255,.46),rgba(255,255,255,.15) 46%,rgba(255,255,255,0) 74%);}",
      'html[data-theme="dark"] .eof-lgp-luz > i{background:radial-gradient(circle,rgba(255,255,255,.28),rgba(255,255,255,.09) 46%,rgba(255,255,255,0) 74%);}',
      ".eof-lg-ready[data-pulsado] > .eof-lgp-luz{opacity:1;transition-duration:.08s;}",
      ".eof-lgp-lente-luz{opacity:0;overflow:hidden;transition:opacity .35s ease;}",
      ".eof-lgp-lente-luz > i{position:absolute;display:block;left:0;top:0;width:110px;height:110px;margin:-55px 0 0 -55px;will-change:transform;",
      "  background:radial-gradient(circle,rgba(255,255,255,.8),rgba(255,255,255,0) 70%);}",
      'html[data-theme="dark"] .eof-lgp-lente-luz > i{background:radial-gradient(circle,rgba(255,255,255,.5),rgba(255,255,255,0) 70%);}',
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
      "  -webkit-backdrop-filter:blur(16px) saturate(1.7);backdrop-filter:blur(16px) saturate(1.7);}",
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
         La lente ya lleva su propio backdrop-filter, y un backdrop-filter anidado en un hijo
         no ve la página (el padre es su "backdrop root"), así que el anillo NO usa ninguno:
         todo se dibuja con degradados y sombras interiores.
         Capas: (1) banda de luz concentrada en el canto, como si el cristal curvado juntase la
         luz; (2) borde oscuro fino justo dentro del brillo, que da grosor de vidrio;
         (3) flecos rojo/azul a izquierda y derecha (aberración "de pega"); (4) reflejo
         especular en diagonal. El centro queda limpio (máscara radial). */
      ".eof-lgp-refr{display:none;position:absolute;top:0;right:0;bottom:0;left:0;border-radius:inherit;pointer-events:none;}",
      "html.eof-lg-on:not([data-eof-lg-ahorro='on']):not([data-eof-lg-ocupado='on']) .eof-lg-lente:not(.eof-lg-refrac) > .eof-lgp-refr{",
      "  display:block;",
      "  background:radial-gradient(ellipse 54% 36% at 50% 114%,rgba(255,255,255,.46),rgba(255,255,255,0) 72%),",
      "             radial-gradient(ellipse 46% 28% at 50% -14%,rgba(255,255,255,.32),rgba(255,255,255,0) 70%),",
      "             linear-gradient(115deg,rgba(255,255,255,.22) 0,rgba(255,255,255,0) 22%,rgba(255,255,255,0) 78%,rgba(255,255,255,.14) 100%);",
      "  box-shadow:inset 2px 0 3px -1.5px rgba(255,80,100,.16),inset -2px 0 3px -1.5px rgba(80,150,255,.18);",
      "}",
      'html[data-theme="dark"].eof-lg-on:not([data-eof-lg-ahorro=\'on\']):not([data-eof-lg-ocupado=\'on\']) .eof-lg-lente:not(.eof-lg-refrac) > .eof-lgp-refr{',
      "  background:radial-gradient(ellipse 54% 36% at 50% 114%,rgba(255,255,255,.26),rgba(255,255,255,0) 72%),",
      "             radial-gradient(ellipse 46% 28% at 50% -14%,rgba(255,255,255,.18),rgba(255,255,255,0) 70%),",
      "             linear-gradient(115deg,rgba(255,255,255,.14) 0,rgba(255,255,255,0) 22%,rgba(255,255,255,0) 78%,rgba(255,255,255,.08) 100%);",
      "  box-shadow:inset 2px 0 3px -1.5px rgba(255,80,100,.14),inset -2px 0 3px -1.5px rgba(80,150,255,.16);}",
      /* el aura de pulsación queda por encima del anillo (aparece al elevar la lente) */
      ".eof-lg-lente > .eof-lgp-refr{z-index:0;}",


      /* ── FASE 2B-1 · 10. tinte adaptativo ──
         Una capa de color entre el cristal (::before de la barra) y las pestañas. Aparece con
         fundido; los colores del texto cambian con las variables del cristal de preferencias.js
         (--eof-vidrio-texto), que cada barra hereda de :root y aquí se redefinen en la propia barra. */
      ".eof-lgp-tinte{position:absolute;top:0;right:0;bottom:0;left:0;border-radius:inherit;pointer-events:none;z-index:0;opacity:0;transition:opacity .5s ease;}",
      "html.eof-lg-on .eof-lg-ready[data-lgp-tinte=\"oscurece\"] > .eof-lgp-tinte{opacity:1;background:linear-gradient(160deg,rgb(40 50 70 / calc(.80 * var(--lg-ik,1))),rgb(23 29 41 / calc(.72 * var(--lg-ik,1))));}",
      "html.eof-lg-on .eof-lg-ready[data-lgp-tinte=\"aclara\"] > .eof-lgp-tinte{opacity:1;background:linear-gradient(160deg,rgb(255 255 255 / calc(.78 * var(--lg-ik,1))),rgb(255 255 255 / calc(.62 * var(--lg-ik,1))));}",
      "html.eof-lg-on .eof-lg-ready .eof-tab{transition:color .4s ease;}",
      "html.eof-lg-on #eofTabbar[data-lgp-tinte=\"oscurece\"],html.eof-lg-on #navApp[data-lgp-tinte=\"oscurece\"]{--eof-vidrio-texto:#b7c3d6;}",
      "html.eof-lg-on #eofTabbar[data-lgp-tinte=\"aclara\"],html.eof-lg-on #navApp[data-lgp-tinte=\"aclara\"]{--eof-vidrio-texto:#46546a;}",
      "html.eof-lg-on #eofTabbar[data-lgp-tinte=\"oscurece\"] .eof-tab.activo{color:#ff7285;}",
      "html.eof-lg-on #eofTabbar[data-lgp-tinte=\"aclara\"] .eof-tab.activo{color:var(--rojo,#d1132e);}",
      "html.eof-lg-on #navApp[data-lgp-tinte=\"oscurece\"] .bn-item.activo,html.eof-lg-on #navApp[data-lgp-tinte=\"oscurece\"] .bn-item.activo .bn-txt{color:#fff;}",
      "html.eof-lg-on #navApp[data-lgp-tinte=\"oscurece\"] .bn-item.activo .bn-ico{background:rgba(255,114,133,.24);color:#ffb3bd;}",
      "html.eof-lg-on #navApp[data-lgp-tinte=\"aclara\"] .bn-item.activo,html.eof-lg-on #navApp[data-lgp-tinte=\"aclara\"] .bn-item.activo .bn-txt{color:#0c1b2e;}",
      "html.eof-lg-on #navApp[data-lgp-tinte=\"aclara\"] .bn-item.activo .bn-ico{background:rgba(209,19,46,.12);color:var(--rojo,#d1132e);}",
      /* sobre un fondo claro dentro del tema oscuro la lente (blanca y casi transparente) no se vería */
      "html.eof-lg-on #eofTabbar[data-lgp-tinte=\"aclara\"] .eof-lg-lente,html.eof-lg-on #navApp[data-lgp-tinte=\"aclara\"] .eof-lg-lente{background:rgb(110 128 158 / calc(.16 * var(--lg-ik,1)));}",
      "html.eof-lg-on #eofTabbar[data-lgp-tinte=\"aclara\"][data-pulsado] .eof-lg-lente,html.eof-lg-on #navApp[data-lgp-tinte=\"aclara\"][data-pulsado] .eof-lg-lente{background:rgb(110 128 158 / calc(.26 * var(--lg-ik,1)));}",

      /* ── FASE 2B-1 · 11. brillos con el giroscopio ──
         Un reflejo ancho dentro de un contenedor recortado; lo único que se mueve es su transform
         (se anima en el compositor: ni repinta ni recalcula el desenfoque de debajo). */
      ".eof-lgp-brillo{position:absolute;top:0;right:0;bottom:0;left:0;border-radius:inherit;overflow:hidden;pointer-events:none;z-index:0;opacity:0;transition:opacity .6s ease;}",
      ".eof-lgp-brillo > i{position:absolute;display:block;top:0;bottom:0;}",
      "html.eof-lg-on .eof-lg-ready[data-lgp-giro=\"on\"] .eof-lgp-brillo > i{will-change:transform;}",
      ".eof-lgp-brillo-barra > i{left:-60%;width:220%;background:radial-gradient(ellipse 15% 95% at 50% 0%,rgba(255,255,255,.36),rgba(255,255,255,0) 72%);}",
      ".eof-lgp-brillo-lente > i{left:-30%;width:160%;background:radial-gradient(ellipse 30% 80% at 50% 0%,rgba(255,255,255,.70),rgba(255,255,255,0) 72%);}",
      'html[data-theme="dark"] .eof-lgp-brillo-barra > i{background:radial-gradient(ellipse 15% 95% at 50% 0%,rgba(255,255,255,.22),rgba(255,255,255,0) 72%);}',
      'html[data-theme="dark"] .eof-lgp-brillo-lente > i{background:radial-gradient(ellipse 30% 80% at 50% 0%,rgba(255,255,255,.46),rgba(255,255,255,0) 72%);}',
      "html.eof-lg-on .eof-lg-ready[data-lgp-giro=\"on\"] .eof-lgp-brillo{opacity:1;}",
      "html[data-eof-lg-ahorro=\"on\"] .eof-lgp-brillo,html[data-eof-lg-ahorro=\"on\"] .eof-lgp-tinte{display:none;}",

      /* ── FASE 4 · fidelidad Apple ──
         El Liquid Glass de iOS 26 es casi transparente: su carácter está en el canto. (a) Grosor:
         luz que entra por arriba-izquierda y rebota abajo-derecha, con una sombra fina justo
         dentro (se pone en --lg-int, que ya usa la lente). (b) Reflejo especular de DOS lóbulos
         (arriba-izquierda y abajo-derecha) que se apaga hacia los lados, en lente y barra.
         (c) Menos brillo plano: el degradado superior de la lente baja a casi nada. */
      "html.eof-lg-on{--lg-int:inset 0 0 0 .5px rgba(255,255,255,.35),inset 1.8px 3px 0 -2px rgba(255,255,255,.95),inset -2px -2px 0 -2px rgba(255,255,255,.8),inset -3px -8px 1px -6px rgba(255,255,255,.55),inset -.3px -1px 4px 0 rgba(12,27,46,.12),inset -1.5px 2.5px 0 -2px rgba(12,27,46,.18),inset 0 3px 4px -2px rgba(12,27,46,.16),inset 2px -6.5px 1px -4px rgba(12,27,46,.08);",
      "  --lg-sombra-lente:0 1px 5px rgba(12,27,46,.10),0 8px 18px rgba(12,27,46,.12);}",
      'html[data-theme="dark"].eof-lg-on{--lg-int:inset 0 0 0 .5px rgba(255,255,255,.14),inset 1.8px 3px 0 -2px rgba(255,255,255,.5),inset -2px -2px 0 -2px rgba(255,255,255,.4),inset -3px -8px 1px -6px rgba(255,255,255,.28),inset -.3px -1px 4px 0 rgba(0,0,0,.28),inset -1.5px 2.5px 0 -2px rgba(0,0,0,.4),inset 0 3px 4px -2px rgba(0,0,0,.34),inset 2px -6.5px 1px -4px rgba(0,0,0,.2);',
      "  --lg-sombra-lente:0 1px 5px rgba(0,0,0,.35),0 8px 18px rgba(0,0,0,.4);}",
      "html.eof-lg-on .eof-lg-lente::after{background:linear-gradient(180deg,rgba(255,255,255,.12),rgba(255,255,255,0) 38%);}",
      "html.eof-lg-on .eof-lg-lente::before{padding:1.5px;opacity:1;",
      "  background:conic-gradient(from var(--lgp-ang,0deg) at 50% 50%,rgba(255,255,255,.28),rgba(255,255,255,.04) 40deg,rgba(255,255,255,.3) 100deg,rgba(255,255,255,.95) 135deg,rgba(255,255,255,.3) 170deg,rgba(255,255,255,.04) 220deg,rgba(255,255,255,.36) 290deg,rgba(255,255,255,1) 315deg,rgba(255,255,255,.45) 340deg,rgba(255,255,255,.28) 360deg);}",
      'html[data-theme="dark"].eof-lg-on .eof-lg-lente::before{opacity:.8;}',

      /* ── FASE 5 · una sola capa de cristal (estilo barra de iOS 26 / Instagram) ──
         La cápsula es el ::before de la barra (un único backdrop-filter). Su grosor y su reflejo
         especular de dos lóbulos van en el propio ::before (sombras interiores) y en el ::after
         (aro con máscara), no en capas extra. Se ocultan luz táctil, brillos del giroscopio, anillo
         de refracción y luz de la lente. Se conservan el tinte adaptativo (es el propio cristal
         adaptándose) y el aura de pulsación. */
      "html.eof-lgp-una .eof-lgp-luz,html.eof-lgp-una .eof-lgp-brillo,html.eof-lgp-una .eof-lgp-refr,html.eof-lgp-una .eof-lgp-lente-luz{display:none!important;}",
      "html.eof-lgp-una.eof-lg-on #eofTabbar,html.eof-lgp-una.eof-lg-on body.con-nav-app #navApp{border-color:transparent;}",
      "html.eof-lgp-una.eof-lg-on #eofTabbar::before,html.eof-lgp-una.eof-lg-on body.con-nav-app #navApp::before{",
      "  box-shadow:inset 1.5px 2.5px 0 -2px rgba(255,255,255,.85),inset -1.5px -1.5px 0 -1.5px rgba(255,255,255,.55),inset 0 -8px 10px -8px rgba(255,255,255,.4),inset 0 3px 6px -3px rgba(12,27,46,.12),inset 0 -1px 3px 0 rgba(12,27,46,.06);}",
      'html[data-theme="dark"].eof-lgp-una.eof-lg-on #eofTabbar::before,html[data-theme="dark"].eof-lgp-una.eof-lg-on body.con-nav-app #navApp::before{',
      "  box-shadow:inset 1.5px 2.5px 0 -2px rgba(255,255,255,.42),inset -1.5px -1.5px 0 -1.5px rgba(255,255,255,.26),inset 0 -8px 10px -8px rgba(255,255,255,.16),inset 0 3px 6px -3px rgba(0,0,0,.3),inset 0 -1px 3px 0 rgba(0,0,0,.2);}",
      "html.eof-lgp-una.eof-lg-on #eofTabbar::after,html.eof-lgp-una.eof-lg-on body.con-nav-app #navApp::after{",
      '  content:"";position:absolute;top:-1px;right:-1px;bottom:-1px;left:-1px;z-index:0;border-radius:inherit;padding:1.25px;pointer-events:none;opacity:.9;',
      "  background:conic-gradient(from 0deg at 50% 50%,rgba(255,255,255,.3),rgba(255,255,255,.05) 40deg,rgba(255,255,255,.2) 100deg,rgba(255,255,255,.9) 135deg,rgba(255,255,255,.2) 170deg,rgba(255,255,255,.05) 220deg,rgba(255,255,255,.3) 290deg,rgba(255,255,255,.95) 315deg,rgba(255,255,255,.4) 340deg,rgba(255,255,255,.3) 360deg);",
      "  -webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask:linear-gradient(#000 0 0) content-box exclude,linear-gradient(#000 0 0);}",
      'html[data-theme="dark"].eof-lgp-una.eof-lg-on #eofTabbar::after,html[data-theme="dark"].eof-lgp-una.eof-lg-on body.con-nav-app #navApp::after{opacity:.55;}',
      "@media print{html.eof-lgp-una #eofTabbar::after,html.eof-lgp-una #navApp::after{display:none!important;}}",

      "@media (prefers-reduced-motion:reduce){",
      "  .eof-lgp-tinte,.eof-lgp-brillo,html.eof-lg-on .eof-lg-ready .eof-tab{transition:none;}",
      "  html.eof-lg-on .eof-lg-ready .eof-tab.eof-lgp-pop svg,html.eof-lg-on .eof-lg-ready .bn-item.eof-lgp-pop .bn-ico{animation:none;}",
      "  html.eof-lg-on #eofTabbar.eof-lgp-mov{transition:none;}",
      "}",
      "html[data-eof-anim=\"off\"] .eof-lgp-tinte,html[data-eof-anim=\"off\"] .eof-lgp-brillo,html[data-eof-anim=\"off\"] .eof-tab{transition:none!important;}",
      "@media print{.eof-lgp-luz,.eof-lgp-lente-luz,.eof-lgp-aura,.eof-lgp-refr,.eof-lgp-tinte,.eof-lgp-brillo{display:none!important;}}"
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

  /* ───────────── ángulo del reflejo ─────────────
     La luz especular del canto no es fija: gira unos grados según dónde está la lente en la
     pantalla y según la inclinación del móvil (giroscopio). Pasos de medio grado y solo se escribe
     si cambia, sobre la lente y el canto de la barra (hojas, sin invalidar el resto del árbol). */
  function angulo(b, cx) {
    var a = ((cx / (window.innerWidth || 1)) - 0.5) * -18 + GI.x * 12;
    a = Math.round(a * 2) / 2;
    if (a === b.ang) return;
    b.ang = a;
    var v = a + "deg";
    b.lente.style.setProperty("--lgp-ang", v);
  }

  /* ───────────── luz táctil ───────────── */
  function luz(b, ev) {
    if (raiz.classList.contains("eof-lgp-una")) return;
    /* primero se LEE (rects) y después se ESCRIBE: sin lecturas de layout intercaladas. El rect de la
       barra se guarda mientras dura el toque (no se mueve); el de la lente cambia al arrastrar. */
    var rb = b.rb || (b.rb = b.el.getBoundingClientRect());
    var rl = b.lente.getBoundingClientRect();
    if (!rb.width) return;
    if (b.luzI) b.luzI.style.transform = "translate3d(" + (ev.clientX - rb.left).toFixed(0) + "px," + (ev.clientY - rb.top).toFixed(0) + "px,0)";
    if (b.llI && rl.width) b.llI.style.transform = "translate3d(" + clamp(ev.clientX - rl.left, 0, rl.width).toFixed(0) + "px," + clamp(ev.clientY - rl.top, 0, rl.height).toFixed(0) + "px,0)";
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
    b.cx = cx;
    angulo(b, cx);
    var v = b.px == null ? 0 : (cx - b.px) / dt;
    b.px = cx;
    var av = Math.abs(v);

    /* Si el motor está moviendo la lente con una transición CSS (toque / continuidad), él no
       la estira: lo hacemos nosotros en X. Si va con su propio muelle (arrastre), él ya estira
       en X y nosotros solo aplastamos en Y para conservar el volumen. */
    var enCss = (b.lente.style.transition || "").indexOf("transform") > -1;
    var objX = enCss ? 1 + Math.min(av / 3400, 0.13) : 1;
    var objY = 1 - Math.min(av / 2600, 0.16) * 0.6;
    /* iOS 26: la lente crece un poco mientras la mantienes pulsada */
    var inf = b.dedo ? 1.07 : 1;
    objX *= inf; objY *= inf;
    var K = 430, Cd = 2 * 0.55 * Math.sqrt(K);
    b.vx += (K * (objX - b.sx) - Cd * b.vx) * dt; b.sx += b.vx * dt;
    b.vy += (K * (objY - b.sy) - Cd * b.vy) * dt; b.sy += b.vy * dt;
    b.lente.style.scale = b.sx.toFixed(4) + " " + b.sy.toFixed(4);

    /* icono bajo la lente + háptico al cambiar de pestaña (solo si hay un dedo apoyado) */
    if (b.dedo && b.arrastre) marcarBajo(b, tabMasCercana(b, cx));

    var quieta = av < 10 && Math.abs(b.sy - objY) < 0.002 && Math.abs(b.sx - objX) < 0.002 && Math.abs(b.vy) < 0.05;
    if (quieta) {
      if (++b.calma > 6) {
        /* con el dedo quieto se para el bucle (mantiene el tamaño inflado); onMove/onUp lo reactivan */
        if (b.dedo) { b.calma = 0; b.px = null; return; }
        reposo(b); return;
      }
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

  /* ───────────── FASE 2B-1 · 10. tinte adaptativo ───────────── */
  var tinteOn = true;
  try { tinteOn = localStorage.getItem("eof-lgp-tinte") !== "off"; } catch (e) {}
  var TI = { on: false, pend: false, tm: 0, ult: 0, gap: 140, mal: 0, off: false,
             cache: {}, orden: [], cv: null, cx: null, mo: null };

  function temaOscuro() { return raiz.getAttribute("data-theme") === "dark"; }
  function lin(c) { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }
  /* claridad percibida L* (0 negro … 100 blanco) a partir de RGB 0-255 */
  function lstar(r, g, b) {
    var Y = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
    return Y > 0.008856 ? 116 * Math.cbrt(Y) - 16 : 903.3 * Y;
  }
  /* "rgb(1, 2, 3)", "rgba(1,2,3,.5)" o "rgb(1 2 3 / 50%)" → [r,g,b,a]; transparente → alfa 0; otro formato → null */
  function leerColor(c) {
    if (!c || c === "transparent") return [0, 0, 0, 0];
    var m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/.exec(c);
    if (!m) return null;
    var a = 1;
    if (m[4] != null) a = m[4].slice(-1) === "%" ? parseFloat(m[4]) / 100 : parseFloat(m[4]);
    return [+m[1], +m[2], +m[3], a];
  }
  function cachePon(k, v) {
    if (!Object.prototype.hasOwnProperty.call(TI.cache, k)) {
      TI.orden.push(k);
      if (TI.orden.length > 60) delete TI.cache[TI.orden.shift()];
    }
    TI.cache[k] = v;
  }
  function cacheDa(k) { return Object.prototype.hasOwnProperty.call(TI.cache, k) ? TI.cache[k] : undefined; }

  /* reduce una imagen/vídeo/canvas a una rejilla de 8×8 [r,g,b,a]; null si el navegador no deja leerla
     (imagen de otro dominio sin CORS: el lienzo queda "contaminado") */
  function celdas(src) {
    try {
      if (!TI.cx) {
        TI.cv = document.createElement("canvas");
        TI.cv.width = 8; TI.cv.height = 8;
        TI.cx = TI.cv.getContext("2d", { willReadFrequently: true });
      }
      if (!TI.cx) return null;
      TI.cx.clearRect(0, 0, 8, 8);
      TI.cx.drawImage(src, 0, 0, 8, 8);
      var d = TI.cx.getImageData(0, 0, 8, 8).data, o = new Float32Array(256), i;
      for (i = 0; i < 64; i++) {
        o[i * 4] = d[i * 4]; o[i * 4 + 1] = d[i * 4 + 1]; o[i * 4 + 2] = d[i * 4 + 2]; o[i * 4 + 3] = d[i * 4 + 3] / 255;
      }
      return o;
    } catch (e) {
      TI.cv = null; TI.cx = null; /* un lienzo contaminado lo sigue estando: se crea otro la próxima vez */
      return null;
    }
  }
  function celdaEn(arr, u, v) {
    var cx = clamp(Math.floor(u * 8), 0, 7), cy = clamp(Math.floor(v * 8), 0, 7), i = (cy * 8 + cx) * 4;
    return arr[i + 3] < 0.05 ? null : [arr[i], arr[i + 1], arr[i + 2], arr[i + 3]];
  }
  /* devuelve [r,g,b,a] | null (nada que pintar / aún no cargada) | undefined (no se puede leer) */
  function leerMedia(n, x, y) {
    var r = n.getBoundingClientRect(), tag = n.tagName, arr, k;
    if (!r.width || !r.height) return null;
    if (tag === "IMG") {
      if (!n.complete || !n.naturalWidth) return null;
      k = "i:" + (n.currentSrc || n.src);
      arr = cacheDa(k);
      if (arr === undefined) { arr = celdas(n); cachePon(k, arr || 0); }
    } else {
      if (tag === "VIDEO" && n.readyState < 2) return null;
      arr = celdas(n);
    }
    if (!arr) return undefined;
    return celdaEn(arr, (x - r.left) / r.width, (y - r.top) / r.height);
  }
  function leerFondoUrl(cs, n, x, y) {
    var m = /url\((['"]?)(.*?)\1\)/.exec(cs.backgroundImage || "");
    if (!m || !m[2]) return null;
    var k = "u:" + m[2], v = cacheDa(k);
    if (v === undefined) {
      cachePon(k, "cargando");
      var im = new Image();
      im.crossOrigin = "anonymous";
      im.onload = function () { cachePon(k, celdas(im) || 0); programar(250); };
      im.onerror = function () { cachePon(k, 0); };
      im.src = m[2];
      return null;
    }
    if (v === "cargando") return null;
    if (!v) return undefined;
    var r = n.getBoundingClientRect();
    if (!r.width || !r.height) return null;
    return celdaEn(v, (x - r.left) / r.width, (y - r.top) / r.height);
  }
  function colorBase() {
    var c = leerColor(getComputedStyle(document.body).backgroundColor);
    if (!c || c[3] < 0.99) {
      var h = leerColor(getComputedStyle(raiz).backgroundColor);
      c = h && h[3] >= 0.99 ? h : (temaOscuro() ? [18, 24, 38, 1] : [255, 255, 255, 1]);
    }
    return c;
  }
  /* claridad (L*) de lo que hay bajo la barra en el punto (x,y): se recorre la pila de elementos de
     arriba abajo, empezando justo por debajo de la propia barra, componiendo fondos con su alfa */
  function muestra(b, x, y, base) {
    var pila = document.elementsFromPoint(x, y), ini = 0, i, R = 0, G = 0, B = 0, tr = 1;
    for (i = pila.length - 1; i >= 0; i--) { if (b.el.contains(pila[i])) { ini = i + 1; break; } }
    function capa(c, op) {
      var a = c[3] * op;
      if (a <= 0) return;
      R += tr * a * c[0]; G += tr * a * c[1]; B += tr * a * c[2]; tr *= (1 - a);
    }
    for (i = ini; i < pila.length && tr > 0.03; i++) {
      var n = pila[i], cs = getComputedStyle(n), c, tag = n.tagName;
      if (cs.visibility === "hidden" || cs.display === "none") continue;
      var op = parseFloat(cs.opacity);
      if (!(op >= 0)) op = 1;
      if (op === 0) continue;
      if (tag === "IMG" || tag === "VIDEO" || tag === "CANVAS") {
        c = leerMedia(n, x, y);
        if (c === undefined) return null;
        if (c) capa(c, op);
      }
      if (cs.backgroundImage && cs.backgroundImage.indexOf("url(") > -1) {
        c = leerFondoUrl(cs, n, x, y);
        if (c === undefined) return null;
        if (c) capa(c, op);
      }
      c = leerColor(cs.backgroundColor);
      if (c) capa(c, op);
    }
    if (tr > 0) { R += tr * base[0]; G += tr * base[1]; B += tr * base[2]; }
    return lstar(R, G, B);
  }

  function tinteDe(osc) {
    return osc ? (temaOscuro() ? "" : "oscurece") : (temaOscuro() ? "aclara" : "");
  }
  function ponerTinte(b, t) {
    if (t) b.el.setAttribute("data-lgp-tinte", t); else b.el.removeAttribute("data-lgp-tinte");
  }
  /* histéresis (dos umbrales) y permanencia mínima: evita parpadeos cuando el fondo está en el límite */
  function decidir(b, L) {
    var osc = b.osc === true ? !(L > 55) : b.osc === false ? (L < 41) : (L < 48);
    if (osc === b.osc) return;
    var ahora = Date.now();
    if (b.osc != null && ahora - b.tcambio < 700) return;
    b.osc = osc; b.tcambio = ahora;
    ponerTinte(b, tinteDe(osc));
  }
  function limpiarTintes() {
    vivas.forEach(function (b) { b.osc = null; ponerTinte(b, ""); });
  }
  function reaplicarTintes() {
    vivas.forEach(function (b) { if (b.osc != null) ponerTinte(b, tinteDe(b.osc)); });
  }

  function medir() {
    TI.pend = false;
    if (!TI.on || TI.off || document.hidden) return;
    if (raiz.getAttribute("data-eof-lg-ocupado") === "on") return; /* "eof-lg-libre" lo reintenta */
    var t0 = performance.now(), vh = window.innerHeight, base = colorBase();
    vivas.forEach(function (b) {
      var r = b.el.getBoundingClientRect();
      if (!r.width || r.bottom <= 0 || r.top >= vh) return;
      if (getComputedStyle(b.el).visibility === "hidden") return;
      var y = r.top + r.height / 2, ls = [], suma = 0;
      [0.1, 0.3, 0.5, 0.7, 0.9].forEach(function (f) {
        var L = muestra(b, r.left + r.width * f, y, base);
        if (L != null) { ls.push(L); suma += L; }
      });
      if (ls.length >= 3) decidir(b, suma / ls.length); /* con pocos datos fiables, se queda como está */
    });
    /* guardia de rendimiento: si medir cuesta, se espacia; si sigue costando, se apaga hasta recargar */
    var dt = performance.now() - t0;
    if (dt > 10) {
      TI.mal++;
      if (TI.mal >= 4) TI.gap = 420;
      if (TI.mal >= 9) { TI.off = true; tinteParar(); return; }
    } else if (TI.mal > 0) {
      TI.mal--;
      if (!TI.mal) TI.gap = 140;
    }
    TI.ult = performance.now();
  }
  function programar(gap) {
    if (!TI.on || TI.pend) return;
    TI.pend = true;
    var esp = Math.max(gap || 0, TI.gap) - (performance.now() - TI.ult);
    clearTimeout(TI.tm);
    TI.tm = setTimeout(function () { requestAnimationFrame(medir); }, esp > 0 ? esp : 0);
  }
  function tScroll() { programar(0); }
  function tCarga(ev) {
    var t = ev.target;
    if (t && (t.tagName === "IMG" || t.tagName === "VIDEO")) programar(200);
  }
  function tVisible() {
    if (document.hidden) return;
    TI.pend = false; /* un rAF pendiente no se ejecuta con la pestaña oculta */
    programar(0);
  }
  function tinteIniciar() {
    if (TI.on || !tinteOn || TI.off || ahorro()) { if (TI.on) programar(0); return; }
    TI.on = true;
    window.addEventListener("scroll", tScroll, { passive: true, capture: true });
    window.addEventListener("resize", tScroll, { passive: true });
    document.addEventListener("load", tCarga, true);
    document.addEventListener("visibilitychange", tVisible);
    if (window.MutationObserver && document.body) {
      TI.mo = new MutationObserver(function (ms) {
        for (var i = 0; i < ms.length; i++) {
          var t = ms[i].target;
          if (t && t.closest && t.closest("#eofTabbar,#navApp")) continue;
          programar(600);
          return;
        }
      });
      TI.mo.observe(document.body, { childList: true, subtree: true });
    }
    programar(0);
    setTimeout(function () { programar(0); }, 700);
    setTimeout(function () { programar(0); }, 2200);
  }
  function tinteParar() {
    if (TI.on) {
      TI.on = false;
      clearTimeout(TI.tm);
      TI.pend = false;
      window.removeEventListener("scroll", tScroll, true);
      window.removeEventListener("resize", tScroll, false);
      document.removeEventListener("load", tCarga, true);
      document.removeEventListener("visibilitychange", tVisible, false);
      if (TI.mo) { TI.mo.disconnect(); TI.mo = null; }
    }
    limpiarTintes();
  }
  document.addEventListener("eof-lg-libre", function () { programar(0); });

  /* ───────────── FASE 2B-1 · 11. brillos con el giroscopio ───────────── */
  var GI = { lis: false, ok: false, nulos: 0, estado: "", tSin: 0, raf: 0, ult: 0, t0: 0,
             bx: null, by: null, tx: 0, ty: 0, x: 0, y: 0, px: 0, py: 0, pidiendo: false };

  function giroPref() {
    try { if (localStorage.getItem("eof-lgp-giro") === "off") return false; } catch (e) {}
    return raiz.getAttribute("data-eof-giro") !== "off";
  }
  function giroSoportado() {
    return typeof window.DeviceOrientationEvent !== "undefined" && window.isSecureContext !== false;
  }
  function giroPideGesto() {
    return giroSoportado() && typeof window.DeviceOrientationEvent.requestPermission === "function";
  }
  function giroDenegado() {
    try { return !!localStorage.getItem("eof-lgp-giro-den"); } catch (e) { return false; }
  }
  function giroPermitido() {
    return giroSoportado() && giroPref() && !quieto() && !ahorro() && raiz.classList.contains("eof-lg-on");
  }
  function giroMarcar(on) {
    vivas.forEach(function (b) {
      if (on) b.el.setAttribute("data-lgp-giro", "on"); else b.el.removeAttribute("data-lgp-giro");
      if (!on) {
        if (b.brI) b.brI.style.transform = "";
        if (b.lbI) b.lbI.style.transform = "";
      }
    });
  }
  function giroEv(e) {
    if (e.gamma == null || e.beta == null) {
      /* ordenadores: el evento llega con valores nulos → no hay sensor */
      if (!GI.ok && ++GI.nulos >= 2) { giroApagar(); GI.estado = "sin-sensor"; }
      return;
    }
    if (!GI.ok) { GI.ok = true; GI.estado = "ok"; giroMarcar(true); }
    var ang = (window.screen && screen.orientation && typeof screen.orientation.angle === "number")
      ? screen.orientation.angle : (window.orientation || 0);
    ang = ((ang % 360) + 360) % 360;
    var x = e.gamma, y = e.beta, ahora = performance.now(), dt = GI.t0 ? ahora - GI.t0 : 16;
    GI.t0 = ahora;
    if (ang === 180) { x = -x; y = -y; }
    if (ang === 90 || ang === 270) { /* horizontal: ejes cambiados, el reflejo vuelve al centro */
      GI.tx = 0; GI.ty = 0; GI.bx = null; GI.by = null;
    } else {
      /* la referencia sigue despacio la postura del móvil: el reflejo mide la inclinación RELATIVA,
         así queda centrado con el móvil quieto sea cual sea cómo se sostenga */
      if (GI.bx == null) { GI.bx = x; GI.by = y; }
      var k = 1 - Math.exp(-dt / 3500);
      GI.bx += (x - GI.bx) * k; GI.by += (y - GI.by) * k;
      GI.tx = clamp((x - GI.bx) / 22, -1, 1);
      GI.ty = clamp((y - GI.by) / 22, -1, 1);
    }
    if (!GI.raf) GI.raf = requestAnimationFrame(giroAplicar);
  }
  function giroAplicar(t) {
    GI.raf = 0;
    if (!GI.ok || quieto() || ahorro()) return;
    if (t - GI.ult < 32) { GI.raf = requestAnimationFrame(giroAplicar); return; } /* ~30 fps */
    GI.ult = t;
    GI.x += (GI.tx - GI.x) * 0.3;
    GI.y += (GI.ty - GI.y) * 0.3;
    var mueve = Math.abs(GI.x - GI.px) > 0.008 || Math.abs(GI.y - GI.py) > 0.008;
    var ocupado = raiz.getAttribute("data-eof-lg-ocupado") === "on";
    if (mueve && !ocupado) {
      GI.px = GI.x; GI.py = GI.y;
      vivas.forEach(function (b) {
        if (b.brI) b.brI.style.transform = "translate3d(" + (GI.x * 16).toFixed(2) + "%," + (GI.y * -10).toFixed(2) + "%,0)";
        angulo(b, b.cx || (window.innerWidth || 0) / 2);
        if (b.lbI) b.lbI.style.transform = "translate3d(" + (GI.x * 14).toFixed(2) + "%," + (GI.y * -12).toFixed(2) + "%,0)";
      });
    }
    if ((mueve && ocupado) || Math.abs(GI.tx - GI.x) > 0.004 || Math.abs(GI.ty - GI.y) > 0.004) {
      GI.raf = requestAnimationFrame(giroAplicar);
    }
  }
  function giroActivar() {
    if (GI.lis || !giroPermitido() || document.hidden) return;
    GI.lis = true; GI.nulos = 0;
    window.addEventListener("deviceorientation", giroEv);
    clearTimeout(GI.tSin);
    /* sin ningún evento en 2 s: en iOS falta el permiso (se pide con un gesto); en el resto, no hay sensor */
    GI.tSin = setTimeout(function () {
      if (GI.ok) return;
      if (giroPideGesto()) GI.estado = giroDenegado() ? "denegado" : "pendiente";
      else { giroApagar(); GI.estado = "sin-sensor"; }
    }, 2000);
  }
  function giroApagar() {
    if (GI.lis) window.removeEventListener("deviceorientation", giroEv, false);
    GI.lis = false; GI.ok = false; GI.bx = null; GI.by = null; GI.tx = 0; GI.ty = 0; GI.x = 0; GI.y = 0; GI.px = 0; GI.py = 0; GI.t0 = 0;
    clearTimeout(GI.tSin);
    cancelAnimationFrame(GI.raf); GI.raf = 0;
    giroMarcar(false);
  }
  /* DEBE llamarse desde un gesto del usuario (toque/clic): iOS lo exige para mostrar el aviso */
  function giroPedir() {
    var DOE = window.DeviceOrientationEvent;
    if (!giroSoportado()) { GI.estado = "sin-sensor"; return; }
    if (typeof DOE.requestPermission !== "function") { giroActivar(); return; } /* Android y demás: sin permiso */
    if (GI.pidiendo) return;
    GI.pidiendo = true;
    var fin = function (r) {
      GI.pidiendo = false;
      if (r === "granted") {
        GI.estado = "ok";
        try { localStorage.removeItem("eof-lgp-giro-den"); } catch (e) {}
        giroActivar();
      } else {
        /* rechazado: no se vuelve a preguntar solo; el aspecto sigue siendo el de siempre */
        GI.estado = "denegado";
        try { localStorage.setItem("eof-lgp-giro-den", String(Date.now())); } catch (e) {}
        giroApagar();
      }
    };
    try { DOE.requestPermission().then(fin, function () { fin("denied"); }); }
    catch (e) { fin("denied"); }
  }
  /* primer toque en la barra que NO navega (p. ej. «Más»): una navegación cancelaría el aviso */
  document.addEventListener("click", function (ev) {
    if (!giroPideGesto() || GI.ok || GI.pidiendo || giroDenegado() || !giroPermitido()) return;
    var t = ev.target, barra = t && t.closest ? t.closest("#eofTabbar,#navApp") : null;
    if (!barra || t.closest("a[href]")) return;
    giroPedir();
  }, true);
  /* interruptor de Preferencias: el cambio es un gesto válido para pedir el permiso */
  document.addEventListener("change", function (ev) {
    var t = ev.target;
    if (t && t.getAttribute && t.getAttribute("data-clave") === "giro" && t.checked) {
      try { localStorage.removeItem("eof-lgp-giro"); } catch (e) {}
      giroPedir();
    }
  }, true);

  /* se re-evalúa todo cuando cambia algo que lo afecta (tema, ahorro, animaciones, preferencia) */
  function reevaluar() {
    if (!raiz.classList.contains("eof-lg-on")) return;
    if (giroPermitido()) giroActivar(); else giroApagar();
    if (ahorro()) { tinteParar(); return; }
    if (tinteOn && !TI.off) { tinteIniciar(); reaplicarTintes(); programar(0); }
  }
  document.addEventListener("visibilitychange", function () {
    if (document.hidden) giroApagar(); else reevaluar();
  });
  if (mqRed.addEventListener) mqRed.addEventListener("change", reevaluar);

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
      raf: 0, t0: 0, px: null, sx: 1, sy: 1, vx: 0, vy: 0, calma: 0, moCont: null,
      osc: null, tcambio: 0, tinte: null, brillo: null, lbrillo: null, brI: null, lbI: null
    };
    el.__lgp = b;
    vivas.push(b);

    b.luz = document.createElement("span");
    b.luz.className = "eof-lgp-luz";
    b.luz.setAttribute("aria-hidden", "true");
    b.luzI = document.createElement("i");
    b.luz.appendChild(b.luzI);
    el.insertBefore(b.luz, lente.nextSibling);

    /* 2B-1: capa de tinte (bajo la luz táctil) y reflejo del giroscopio (sobre ella); ambas por
       debajo de las pestañas (z-index:2) y de la lente (z-index:1) */
    b.tinte = document.createElement("span");
    b.tinte.className = "eof-lgp-tinte";
    b.tinte.setAttribute("aria-hidden", "true");
    el.insertBefore(b.tinte, b.luz);
    b.brillo = document.createElement("span");
    b.brillo.className = "eof-lgp-brillo eof-lgp-brillo-barra";
    b.brillo.setAttribute("aria-hidden", "true");
    b.brI = document.createElement("i");
    b.brillo.appendChild(b.brI);
    el.insertBefore(b.brillo, b.luz.nextSibling);

    b.aura = document.createElement("span");
    b.aura.className = "eof-lgp-aura";
    b.llente = document.createElement("span");
    b.llente.className = "eof-lgp-lente-luz";
    /* anillo de refracción falsa: solo se ve si la lente no lleva el filtro SVG (CSS lo decide) */
    b.refr = document.createElement("span");
    b.refr.className = "eof-lgp-refr";
    b.llI = document.createElement("i");
    b.llente.appendChild(b.llI);
    [b.refr, b.aura, b.llente].forEach(function (n) { n.setAttribute("aria-hidden", "true"); lente.appendChild(n); });
    b.lbrillo = document.createElement("span");
    b.lbrillo.className = "eof-lgp-brillo eof-lgp-brillo-lente";
    b.lbrillo.setAttribute("aria-hidden", "true");
    b.lbI = document.createElement("i");
    b.lbrillo.appendChild(b.lbI);
    lente.appendChild(b.lbrillo);
    if (GI.ok) el.setAttribute("data-lgp-giro", "on");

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
      b.rb = null;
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
      b.rb = null;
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
    [b.luz, b.tinte, b.brillo, b.refr, b.aura, b.llente, b.lbrillo].forEach(function (n) { if (n && n.parentNode) n.parentNode.removeChild(n); });
    b.el.removeAttribute("data-lgp-tinte");
    b.el.removeAttribute("data-lgp-giro");
    b.lente.style.removeProperty("scale");
    tabs(b).forEach(function (t) { t.classList.remove("eof-lgp-bajo", "eof-lgp-pop"); });
    b.el.classList.remove("eof-lgp-min", "eof-lgp-mov");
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
      reevaluar();
    } else {
      tinteParar();
      giroApagar();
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
    tinte: function (v) {
      tinteOn = !!v;
      try { localStorage.setItem("eof-lgp-tinte", tinteOn ? "on" : "off"); } catch (e) {}
      if (tinteOn) { TI.off = false; reevaluar(); } else tinteParar();
    },
    /* giroscopio(true) pide el permiso en iOS: llámalo SIEMPRE desde un gesto del usuario */
    giroscopio: function (v) {
      try { localStorage.setItem("eof-lgp-giro", v ? "on" : "off"); } catch (e) {}
      if (v) { try { localStorage.removeItem("eof-lgp-giro-den"); } catch (e) {} giroPedir(); reevaluar(); }
      else giroApagar();
    },
    /* para depurar: {tinte:"activo|apagado", giro:"ok|pendiente|denegado|sin-sensor|"} */
    estado: function () { return { tinte: TI.on ? "activo" : "apagado", giro: GI.estado }; },
    activo: function () { return vivas.length > 0; }
  };

  function iniciar() {
    new MutationObserver(sincronizar).observe(raiz, { attributes: true, attributeFilter: ["class"] });
    /* 2B-1: tema, ahorro, animaciones, intensidad y preferencia del giroscopio */
    new MutationObserver(reevaluar).observe(raiz, {
      attributes: true,
      attributeFilter: ["data-theme", "data-eof-lg-ahorro", "data-eof-anim", "data-eof-giro", "data-eof-cristal-int"]
    });
    /* las barras se crean después (app-movil.js usa setTimeout): vigilamos el body */
    new MutationObserver(function () { if (raiz.classList.contains("eof-lg-on")) sincronizar(); })
      .observe(document.body, { childList: true });
    sincronizar();
  }
  if (document.body) iniciar();
  else document.addEventListener("DOMContentLoaded", iniciar);
})();
