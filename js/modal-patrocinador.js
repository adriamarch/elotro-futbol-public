/* ---------- Modal de patrocinador: Camiseta Fútbol Barata ----------
 * Sale MUY de vez en cuando. Reglas (todas ajustables en CONFIG):
 *   · Solo cuando el lector ya decidió las cookies y ya pasó por el modal de newsletter
 *     (se suscribió o lo vio 2 veces), para que nunca se apilen dos modales.
 *   · A partir de la 3.ª visita; después, como mucho 1 vez cada 14 días.
 *   · Si lo cierra → no vuelve en 21 días. Si pulsa el botón → no vuelve en 60 días.
 *   · Tras 30 s en la página y sin otro modal abierto. Nunca en acceso, cuenta, formularios,
 *     páginas legales ni en el panel.
 *   · Se ve claramente como "Patrocinador" y el enlace lleva rel="sponsored".
 *
 * Cupón: el modal muestra el cupón ELOTROFUTBOL (10 % de descuento en los pedidos) con un
 * botón para copiarlo. Al pulsar el botón principal (ir a la tienda) el cupón también se
 * copia solo al portapapeles, para que el lector lo tenga a mano al hacer su pedido.
 *
 * Para probarlo sin esperar: añade ?modal_patrocinador=1 a cualquier URL de la web.
 * Para cambiar el negocio o el cupón: edita MPAT_CONFIG (texto, logo, enlace y cupón). */
(function () {
  "use strict";

  var MPAT_CONFIG = {
    nombre: "Camiseta Fútbol Barata",
    logo: "/img/patrocinadores/CamisetaFutbolBarata.webp",
    url: "https://wp.camisetafutbolbarataweb.es",
    titulo: "¿Buscas camisetas de fútbol baratas?",
    subtitulo: "Réplicas de tus equipos favoritos en Camiseta Fútbol Barata, y por venir de ElOtroFutbol, con descuento.",
    cupon: {
      codigo: "ELOTROFUTBOL",
      descuento: "10",
      etiqueta: "Tu cupón de descuento",
      ayuda: "Introduce el cupón al hacer tu pedido y se te aplicará un 10 % de descuento.",
      copiar: "Copiar cupón",
      copiado: "¡Copiado!",
      copiarManual: "Cópialo a mano",
    },
    ventajas: [
      "<strong>Camisetas de fútbol baratas</strong> con los colores de tu equipo.",
      "<strong>Réplicas</strong> de clubes y selecciones.",
      "<strong>Novedades y todos los modelos</strong>, en su web.",
    ],
    cuerpoNota: "Echarles un vistazo nos ayuda a seguir contando el fútbol no profesional.",
    boton: "Ir a la tienda",
    botonAyuda: "Copiamos el cupón por ti al pulsar",
    omitir: "Ahora no",
  };

  var CLAVE = "eof_modal_patrocinador";
  var CLAVE_NEWSLETTER = "eof_newsletter_modal";
  var DIA = 24 * 60 * 60 * 1000;
  var VISITAS_MINIMAS = 3; // a partir de la 3.ª visita
  var ESPERA_ENTRE_MODALES = 14 * DIA; // mínimo entre dos apariciones
  var ESPERA_TRAS_CERRAR = 21 * DIA;
  var ESPERA_TRAS_CLIC = 60 * DIA;
  var RETRASO_MS = 30000; // tiempo en la página antes de mostrarlo
  var REINTENTO_MS = 20000;
  var MAX_REINTENTOS = 6;
  var AVISO_COPIADO_MS = 2400;

  var EXCLUIDAS = /(^|\/)(acceso|recuperar-cuenta|verificar-cuenta|cuenta|mantenimiento|offline|404|formulario|acreditacion|reuniones|reunions|contacto|politica-cookies|politica-privacidad|aviso-legal|transparencia|instalar|_t|newsletter_preview|plantilla)(\.html)?\/?$/i;

  function leer() {
    try {
      return JSON.parse(localStorage.getItem(CLAVE)) || {};
    } catch (e) {
      return {};
    }
  }
  function guardar(o) {
    try {
      localStorage.setItem(CLAVE, JSON.stringify(o));
    } catch (e) {}
  }
  function estadoNewsletter() {
    try {
      return JSON.parse(localStorage.getItem(CLAVE_NEWSLETTER)) || { veces: 0, suscrito: false };
    } catch (e) {
      return { veces: 0, suscrito: false };
    }
  }

  var forzado = /[?&]modal_patrocinador=1(&|$)/.test(location.search);

  function esElegible() {
    if (forzado) return true;
    if (window.top !== window.self) return false;
    if (/^\/admin(\/|$)/i.test(location.pathname) || EXCLUIDAS.test(location.pathname)) return false;
    var nl = estadoNewsletter();
    if (!nl.suscrito && (nl.veces || 0) < 2) return false; // primero el de newsletter
    var s = leer();
    if (typeof s.visitas === "number" && s.visitas < VISITAS_MINIMAS) return false;
    if (s.proximo && Date.now() < s.proximo) return false;
    return true;
  }

  function hayOtroModal() {
    return !!document.querySelector(
      ".modal-partido.abierto, .modal-newsletter.abierto, .eof-cookies-modal.abierto, #eof-cookies-banner:not([hidden]), .modal-overlay.abierto, .eof-modal-overlay, .visor-media.abierto, #tutOverlay, .tut-overlay"
    );
  }

  function cookiesDecididas() {
    return !!(window.EOF_COOKIES_DECIDIDO || window.EOF_CONSENTIMIENTO_ANALITICA || window.EOF_CONSENTIMIENTO_PUBLICIDAD);
  }

  function esc(t) {
    var d = document.createElement("div");
    d.textContent = t == null ? "" : String(t);
    return d.innerHTML;
  }

  /* ---------- Portapapeles (con alternativa para navegadores antiguos) ---------- */
  function copiarAlternativa(texto) {
    var ta = null;
    var ok = false;
    try {
      ta = document.createElement("textarea");
      ta.value = texto;
      ta.setAttribute("readonly", "");
      ta.setAttribute("aria-hidden", "true");
      ta.style.cssText = "position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;pointer-events:none";
      document.body.appendChild(ta);
      ta.select();
      ta.setSelectionRange(0, texto.length);
      ok = document.execCommand("copy");
    } catch (e) {
      ok = false;
    }
    if (ta && ta.parentNode) ta.parentNode.removeChild(ta);
    return ok;
  }

  function copiarTexto(texto) {
    return new Promise(function (resolver) {
      if (navigator.clipboard && navigator.clipboard.writeText && window.isSecureContext) {
        navigator.clipboard.writeText(texto).then(
          function () { resolver(true); },
          function () { resolver(copiarAlternativa(texto)); }
        );
      } else {
        resolver(copiarAlternativa(texto));
      }
    });
  }

  function seleccionarCodigo(el) {
    try {
      var nodo = el.querySelector(".mpat-codigo");
      var rango = document.createRange();
      rango.selectNodeContents(nodo);
      var sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(rango);
    } catch (e) {}
  }

  /* ---------- Estilos ---------- */
  function inyectarEstilos() {
    if (document.getElementById("mpat-estilos")) return;
    var st = document.createElement("style");
    st.id = "mpat-estilos";
    st.textContent = [
      ".mpat{position:fixed;inset:0;z-index:1105;display:none;align-items:center;justify-content:center;padding:20px;padding-top:calc(20px + env(safe-area-inset-top,0px));padding-bottom:calc(20px + env(safe-area-inset-bottom,0px));box-sizing:border-box}",
      ".mpat.abierto{display:flex}",
      ".mpat-fondo{position:absolute;inset:0;background:rgba(6,13,24,.76);-webkit-backdrop-filter:blur(5px);backdrop-filter:blur(5px);animation:mpatFade .25s ease}",
      ".mpat-caja{position:relative;background:var(--tarjeta,#fff);color:var(--texto,#1a1c22);border-radius:24px;max-width:480px;width:100%;max-height:100%;overflow-y:auto;overflow-x:hidden;-webkit-overflow-scrolling:touch;box-shadow:0 30px 80px rgba(4,10,20,.55),0 0 0 1px rgba(255,255,255,.07);animation:mpatPop .4s cubic-bezier(.2,.9,.3,1.12);outline:none;text-align:center;overscroll-behavior:contain;scrollbar-width:thin}",

      /* Cabecera */
      ".mpat-cab{position:relative;isolation:isolate;overflow:hidden;padding:26px 28px 54px;color:#fff;background:radial-gradient(circle at 50% -10%,rgba(91,184,232,.3),transparent 60%),linear-gradient(160deg,var(--marino2,#152b46) 0%,var(--marino,#0c1b2e) 74%)}",
      ".mpat-campo{position:absolute;inset:0;width:100%;height:100%;z-index:-1;color:rgba(255,255,255,.09);pointer-events:none}",
      ".mpat-cab:before,.mpat-cab:after{content:'';position:absolute;left:0;right:0;bottom:0;height:34px;z-index:0;pointer-events:none}",
      ".mpat-cab:before{background:var(--rojo,#d1132e);clip-path:polygon(0 48%,100% 0,100% 100%,0 100%)}",
      ".mpat-cab:after{bottom:-2px;height:36px;background:var(--tarjeta,#fff);clip-path:polygon(0 72%,100% 28%,100% 100%,0 100%)}",
      ".mpat-cab>*:not(svg.mpat-campo){position:relative;z-index:1}",
      ".mpat-etiqueta{display:inline-flex;align-items:center;gap:7px;font-family:var(--font-tit,'Oswald',sans-serif);font-size:.68rem;font-weight:600;letter-spacing:1.3px;text-transform:uppercase;color:var(--celeste-claro,#a8dcf5);background:rgba(255,255,255,.1);border:1px solid rgba(168,220,245,.35);border-radius:999px;padding:5px 12px;margin-bottom:14px}",
      ".mpat-etiqueta i{width:7px;height:7px;border-radius:50%;background:var(--rojo,#d1132e);box-shadow:0 0 0 0 rgba(209,19,46,.6);animation:mpatPulso 1.8s ease-out infinite}",
      ".mpat-logo{position:relative;width:104px;height:104px;margin:0 auto 12px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:radial-gradient(circle at 50% 38%,rgba(255,255,255,.18),rgba(255,255,255,.04) 70%);border:1px solid rgba(255,255,255,.22);box-shadow:0 0 0 6px rgba(255,255,255,.06),0 12px 30px rgba(0,0,0,.4)}",
      ".mpat-logo img{width:72px;height:auto;max-height:72px;object-fit:contain;filter:drop-shadow(0 3px 8px rgba(0,0,0,.45))}",
      ".mpat-titulo{font-family:var(--font-tit,'Oswald',sans-serif);text-transform:uppercase;font-size:1.5rem;font-weight:700;line-height:1.15;letter-spacing:.5px;margin:0 0 8px;color:#fff;text-wrap:balance}",
      ".mpat-sub{color:rgba(255,255,255,.84);font-size:.9rem;line-height:1.5;max-width:36ch;margin:0 auto;text-wrap:pretty}",
      ".mpat-caja:focus,.mpat-caja:focus-visible{outline:none}",
      ".mpat-cerrar{position:absolute;top:12px;right:12px;z-index:3;width:40px;height:40px;border-radius:50%;border:none;cursor:pointer;background:rgba(255,255,255,.16);color:#fff;display:flex;align-items:center;justify-content:center;transition:background .15s,transform .2s}",
      ".mpat-cerrar:hover{background:rgba(255,255,255,.3);transform:rotate(90deg)}",

      /* Cuerpo */
      ".mpat-cuerpo{padding:0 26px 22px}",

      /* Cupón: la pieza protagonista */
      ".mpat-cupon{--w:122px;position:relative;display:flex;align-items:stretch;margin:0 0 10px;border:1px solid var(--borde,#e7e9ee);border-radius:18px;background:var(--fondo-alt,#f7f8fa);box-shadow:0 10px 26px rgba(12,27,46,.12);text-align:left;animation:mpatTicket .6s .3s cubic-bezier(.2,.9,.3,1.15) both}",
      ".mpat-cupon:before,.mpat-cupon:after{content:'';position:absolute;left:calc(var(--w) - 10px);width:20px;height:20px;border-radius:50%;background:var(--tarjeta,#fff);border:1px solid var(--borde,#e7e9ee);z-index:2}",
      ".mpat-cupon:before{top:-11px;clip-path:inset(50% 0 0 0)}",
      ".mpat-cupon:after{bottom:-11px;clip-path:inset(0 0 50% 0)}",
      ".mpat-cupon-valor{flex:0 0 var(--w);display:flex;flex-direction:column;align-items:center;justify-content:center;padding:16px 8px;border-radius:17px 0 0 17px;color:#fff;text-align:center;background:repeating-linear-gradient(135deg,rgba(255,255,255,.07) 0 8px,transparent 8px 16px),linear-gradient(160deg,var(--rojo,#d1132e),var(--rojo-oscuro,#9c0e23))}",
      ".mpat-cupon-num{font-family:var(--font-tit,'Oswald',sans-serif);font-weight:700;font-size:3rem;line-height:.95;letter-spacing:-1px;text-shadow:0 2px 0 rgba(0,0,0,.18)}",
      ".mpat-cupon-num span{font-size:1.5rem;letter-spacing:0;margin-left:1px;vertical-align:.7em}",
      ".mpat-cupon-dto{margin-top:6px;font-size:.74rem;font-weight:600;line-height:1.25;color:rgba(255,255,255,.92)}",
      ".mpat-cupon-datos{flex:1;min-width:0;display:flex;flex-direction:column;justify-content:center;gap:7px;padding:14px 16px 14px 22px;border-left:2px dashed var(--borde,#d5d9e1)}",
      ".mpat-cupon-etq{font-size:.74rem;font-weight:600;color:var(--texto-suave,#5a6270);line-height:1.2}",
      ".mpat-codigo{display:block;font-family:var(--font-tit,'Oswald',sans-serif);font-weight:700;font-size:1.4rem;line-height:1.1;letter-spacing:2.2px;color:var(--marino-texto,#0c1b2e);-webkit-user-select:all;user-select:all;overflow-wrap:anywhere}",
      ".mpat-copiar{display:inline-flex;align-items:center;justify-content:center;align-self:flex-start;gap:8px;min-height:40px;padding:8px 14px;border-radius:10px;border:1.5px solid var(--celeste,#5bb8e8);background:transparent;color:var(--marino-texto,#0c1b2e);font-family:var(--font-text,Inter,sans-serif);font-size:.82rem;font-weight:600;cursor:pointer;transition:background .15s,color .15s,border-color .15s,transform .12s}",
      ".mpat-copiar:hover{background:color-mix(in srgb,var(--celeste,#5bb8e8) 16%,transparent)}",
      ".mpat-copiar:active{transform:scale(.97)}",
      ".mpat-copiar svg{flex:none}",
      ".mpat-copiar .mpat-ico-ok{display:none}",
      ".mpat-copiar.ok{background:#1b8a4a;border-color:#1b8a4a;color:#fff}",
      ".mpat-copiar.ok .mpat-ico-copiar{display:none}",
      ".mpat-copiar.ok .mpat-ico-ok{display:block}",
      ".mpat-cupon.copiado{animation:mpatSello .45s cubic-bezier(.3,1.4,.5,1)}",
      ".mpat-cupon-ayuda{margin:0 0 16px;font-size:.82rem;line-height:1.5;color:var(--texto-suave,#5a6270);text-align:left}",
      ".mpat-cupon-ayuda strong{color:var(--marino-texto,#0c1b2e);font-weight:600}",

      /* Ventajas, nota y acciones */
      ".mpat-ventajas{list-style:none;margin:0 0 14px;padding:0;display:flex;flex-direction:column;gap:9px;text-align:left}",
      ".mpat-ventajas li{display:flex;align-items:flex-start;gap:11px;font-size:.88rem;line-height:1.45;color:var(--texto,#1a1c22)}",
      ".mpat-ventajas li svg{flex-shrink:0;color:var(--rojo-tinta,var(--rojo,#d1132e));margin-top:1px}",
      ".mpat-ventajas strong{font-weight:600;color:var(--marino-texto,#0c1b2e)}",
      ".mpat-nota{margin:0 0 16px;font-size:.76rem;line-height:1.5;color:var(--texto-suave,#5a6270);text-align:left}",
      ".mpat-cta{position:relative;overflow:hidden;display:flex;align-items:center;justify-content:center;gap:10px;width:100%;box-sizing:border-box;padding:15px 22px;border-radius:14px;border:none;text-decoration:none;color:#fff;font-family:var(--font-tit,'Oswald',sans-serif);font-size:.95rem;font-weight:600;text-transform:uppercase;letter-spacing:.6px;background:linear-gradient(135deg,var(--rojo,#d1132e),var(--rojo-oscuro,#9c0e23));box-shadow:0 8px 20px rgba(209,19,46,.35);transition:transform .15s,box-shadow .15s}",
      ".mpat-cta:after{content:'';position:absolute;top:0;left:-70%;width:45%;height:100%;background:linear-gradient(100deg,transparent,rgba(255,255,255,.3),transparent);transform:skew(-20deg);transition:left .55s ease;pointer-events:none}",
      ".mpat-cta:hover{transform:translateY(-1px);box-shadow:0 12px 26px rgba(209,19,46,.45);color:#fff}",
      ".mpat-cta:hover:after{left:125%}",
      ".mpat-cta svg{flex:none}",
      ".mpat-cta-ayuda{margin:8px 0 0;font-size:.74rem;color:var(--texto-suave,#5a6270)}",
      ".mpat-cta:focus-visible,.mpat-omitir:focus-visible,.mpat-cerrar:focus-visible,.mpat-copiar:focus-visible{outline:3px solid var(--celeste,#5bb8e8);outline-offset:2px}",
      ".mpat-omitir{display:inline-block;margin-top:6px;background:none;border:none;color:var(--texto-suave,#5a6270);font-family:var(--font-text,Inter,sans-serif);font-size:.85rem;text-decoration:underline;text-underline-offset:3px;cursor:pointer;padding:8px 12px}",
      ".mpat-omitir:hover{color:var(--texto,#1a1c22)}",
      ".mpat-pie{margin:2px 0 0;font-size:.7rem;color:var(--texto-suave,#5a6270);opacity:.85}",
      ".mpat-solo-lector{position:absolute;width:1px;height:1px;margin:-1px;padding:0;border:0;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}",

      /* Animaciones */
      "@keyframes mpatFade{from{opacity:0}to{opacity:1}}",
      "@keyframes mpatPop{0%{opacity:0;transform:translateY(18px) scale(.96)}to{opacity:1;transform:none}}",
      "@keyframes mpatTicket{0%{opacity:0;transform:translateY(14px) rotate(-2.5deg) scale(.96)}to{opacity:1;transform:none}}",
      "@keyframes mpatSello{0%{transform:scale(1)}40%{transform:scale(1.035) rotate(-.6deg)}to{transform:scale(1)}}",
      "@keyframes mpatPulso{0%{box-shadow:0 0 0 0 rgba(209,19,46,.6)}70%{box-shadow:0 0 0 7px rgba(209,19,46,0)}to{box-shadow:0 0 0 0 rgba(209,19,46,0)}}",

      /* Modo oscuro */
      "[data-theme=dark] .mpat-caja{box-shadow:0 30px 80px rgba(0,0,0,.7),0 0 0 1px rgba(255,255,255,.1)}",
      "[data-theme=dark] .mpat-cupon{box-shadow:0 10px 26px rgba(0,0,0,.4)}",
      "[data-theme=dark] .mpat-ventajas li svg{color:#ff7285}",

      /* Móvil: hoja inferior */
      "@media(max-width:560px){.mpat{align-items:flex-end;padding:0}.mpat-caja{max-width:none;border-radius:24px 24px 0 0;max-height:92vh;max-height:92dvh;animation:mpatHoja .3s cubic-bezier(.32,.72,0,1)}.mpat-cab{padding:24px 20px 56px}.mpat-cuerpo{padding:0 18px calc(20px + env(safe-area-inset-bottom,0px))}.mpat-titulo{font-size:1.3rem;margin-bottom:0}.mpat-sub{display:none}.mpat-logo{width:88px;height:88px}.mpat-logo img{width:64px}.mpat-cupon{--w:98px}.mpat-cupon-num{font-size:2.5rem}.mpat-cupon-num span{font-size:1.25rem}.mpat-cupon-dto{font-size:.68rem}.mpat-cupon-datos{padding:12px 12px 12px 18px}.mpat-codigo{font-size:1.18rem;letter-spacing:1.6px}.mpat-copiar{padding:8px 11px;font-size:.78rem}}",
      "@keyframes mpatHoja{from{transform:translateY(100%)}to{transform:none}}",
      "@media(max-width:360px){.mpat-cupon{--w:86px}.mpat-codigo{font-size:1.05rem;letter-spacing:1.2px}}",
      "@media(max-height:680px){.mpat-ventajas{display:none}.mpat-logo{width:76px;height:76px;margin-bottom:8px}.mpat-logo img{width:52px}.mpat-cab{padding-top:20px;padding-bottom:48px}.mpat-sub{display:none}}",
      "@media(prefers-reduced-motion:reduce){.mpat-fondo,.mpat-caja,.mpat-cupon,.mpat-cupon.copiado,.mpat-etiqueta i{animation:none!important}.mpat-cerrar,.mpat-cta,.mpat-cta:after,.mpat-copiar{transition:none!important}}",
    ].join("\n");
    document.head.appendChild(st);
  }

  /* ---------- Iconos ---------- */
  var check =
    '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><circle cx="12" cy="12" r="12" fill="currentColor" opacity=".14"/><path d="M7.5 12.4l3 3 6-6.4" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  var bolsa =
    '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 7h12l1 13H5L6 7z"/><path d="M9 10V6a3 3 0 0 1 6 0v4"/></svg>';
  var icoCopiar =
    '<svg class="mpat-ico-copiar" viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2.5"/><path d="M5 15V6.5A2.5 2.5 0 0 1 7.5 4H15"/></svg>';
  var icoOk =
    '<svg class="mpat-ico-ok" viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';

  var elementoPrevio = null;
  var temporizadorCopiado = null;

  function construir() {
    inyectarEstilos();
    var c = MPAT_CONFIG;
    var q = c.cupon;
    var el = document.createElement("div");
    el.id = "modalPatrocinador";
    el.className = "mpat";
    el.setAttribute("aria-hidden", "true");
    el.innerHTML =
      '<div class="mpat-fondo"></div>' +
      '<div class="mpat-caja" role="dialog" aria-modal="true" aria-labelledby="mpatTitulo" aria-describedby="mpatDesc" tabindex="-1">' +
      '<button type="button" class="mpat-cerrar" aria-label="Cerrar"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>' +
      '<div class="mpat-cab">' +
      '<svg class="mpat-campo" viewBox="0 0 460 260" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false"><g fill="none" stroke="currentColor" stroke-width="2"><line x1="230" y1="-4" x2="230" y2="264"/><circle cx="230" cy="130" r="64"/><rect x="-4" y="58" width="86" height="144"/><rect x="-4" y="94" width="32" height="72"/><rect x="378" y="58" width="86" height="144"/><rect x="432" y="94" width="32" height="72"/></g><circle cx="230" cy="130" r="4" fill="currentColor"/></svg>' +
      '<div class="mpat-etiqueta"><i></i>Patrocinador de ElOtroFutbol</div>' +
      '<div class="mpat-logo"><img src="' + esc(c.logo) + '" alt="' + esc(c.nombre) + '" width="72" height="69" decoding="async"></div>' +
      '<div id="mpatTitulo" class="mpat-titulo">' + esc(c.titulo) + "</div>" +
      '<p id="mpatDesc" class="mpat-sub">' + esc(c.subtitulo) + "</p>" +
      "</div>" +
      '<div class="mpat-cuerpo">' +
      '<div class="mpat-cupon" role="group" aria-label="Cupón de descuento del ' + esc(q.descuento) + ' por ciento">' +
      '<div class="mpat-cupon-valor" aria-hidden="true"><div class="mpat-cupon-num">' + esc(q.descuento) + "<span>%</span></div>" +
      '<div class="mpat-cupon-dto">de descuento<br>en tus pedidos</div></div>' +
      '<div class="mpat-cupon-datos">' +
      '<div class="mpat-cupon-etq">' + esc(q.etiqueta) + "</div>" +
      '<code class="mpat-codigo">' + esc(q.codigo) + "</code>" +
      '<button type="button" class="mpat-copiar" aria-label="' + esc(q.copiar + " " + q.codigo) + '">' + icoCopiar + icoOk + '<span class="mpat-copiar-texto">' + esc(q.copiar) + "</span></button>" +
      "</div></div>" +
      '<p class="mpat-cupon-ayuda">' + esc(q.ayuda) + "</p>" +
      '<span class="mpat-solo-lector" role="status" aria-live="polite"></span>' +
      '<ul class="mpat-ventajas">' + c.ventajas.map(function (v) { return "<li>" + check + "<span>" + v + "</span></li>"; }).join("") + "</ul>" +
      '<p class="mpat-nota">' + esc(c.cuerpoNota) + "</p>" +
      '<a class="mpat-cta" href="' + esc(c.url) + '" target="_blank" rel="noopener sponsored">' + bolsa + "<span>" + esc(c.boton) + "</span></a>" +
      '<p class="mpat-cta-ayuda">' + esc(c.botonAyuda) + " " + esc(q.codigo) + "</p>" +
      '<button type="button" class="mpat-omitir">' + esc(c.omitir) + "</button>" +
      '<p class="mpat-pie">Contenido patrocinado</p>' +
      "</div></div>";
    document.body.appendChild(el);
    return el;
  }

  /* ---------- Copiar el cupón desde el botón del propio cupón ---------- */
  function alCopiar(el) {
    var q = MPAT_CONFIG.cupon;
    var boton = el.querySelector(".mpat-copiar");
    var texto = el.querySelector(".mpat-copiar-texto");
    var aviso = el.querySelector(".mpat-solo-lector");
    var cupon = el.querySelector(".mpat-cupon");
    copiarTexto(q.codigo).then(function (ok) {
      clearTimeout(temporizadorCopiado);
      if (ok) {
        boton.classList.add("ok");
        texto.textContent = q.copiado;
        aviso.textContent = "Cupón " + q.codigo + " copiado al portapapeles";
        cupon.classList.remove("copiado");
        void cupon.offsetWidth; // reinicia la animación si se pulsa varias veces
        cupon.classList.add("copiado");
        if (!forzado) {
          var s = leer();
          s.copias = (s.copias || 0) + 1;
          guardar(s);
        }
      } else {
        // Sin acceso al portapapeles: dejamos el código seleccionado para que lo copie a mano.
        seleccionarCodigo(el);
        texto.textContent = q.copiarManual;
        aviso.textContent = "No se pudo copiar solo. El cupón " + q.codigo + " está seleccionado: cópialo manualmente.";
      }
      temporizadorCopiado = setTimeout(function () {
        boton.classList.remove("ok");
        cupon.classList.remove("copiado");
        texto.textContent = q.copiar;
      }, AVISO_COPIADO_MS);
    });
  }

  function cerrar(motivo) {
    var el = document.getElementById("modalPatrocinador");
    if (!el) return;
    clearTimeout(temporizadorCopiado);
    // Sacamos el foco del modal ANTES de ocultarlo: si no, el navegador avisa de aria-hidden
    // sobre un elemento que sigue enfocado.
    try {
      if (el.contains(document.activeElement)) document.activeElement.blur();
      if (elementoPrevio && elementoPrevio !== document.body && document.contains(elementoPrevio) && elementoPrevio.focus) {
        elementoPrevio.focus({ preventScroll: true });
      }
    } catch (e) {}
    el.classList.remove("abierto");
    el.setAttribute("aria-hidden", "true");
    if ("inert" in el) el.inert = true;
    document.body.classList.remove("eof-modal-abierto");
    document.removeEventListener("keydown", teclas, true);
    if (!forzado) {
      var s = leer();
      s.ultimo = Date.now();
      s.proximo = Date.now() + (motivo === "clic" ? ESPERA_TRAS_CLIC : ESPERA_TRAS_CERRAR);
      s.cierres = (s.cierres || 0) + (motivo === "clic" ? 0 : 1);
      s.clics = (s.clics || 0) + (motivo === "clic" ? 1 : 0);
      guardar(s);
    }
    setTimeout(function () {
      if (el.parentNode) el.parentNode.removeChild(el);
    }, 250);
  }

  function teclas(e) {
    var el = document.getElementById("modalPatrocinador");
    if (!el || !el.classList.contains("abierto")) return;
    if (e.key === "Escape") {
      e.preventDefault();
      cerrar("cerrar");
      return;
    }
    if (e.key === "Tab") {
      var f = el.querySelectorAll("a[href],button:not([disabled])");
      if (!f.length) return;
      var p = f[0], u = f[f.length - 1];
      if (e.shiftKey && (document.activeElement === p || document.activeElement === el.querySelector(".mpat-caja"))) {
        e.preventDefault();
        u.focus();
      } else if (!e.shiftKey && document.activeElement === u) {
        e.preventDefault();
        p.focus();
      }
    }
  }

  function abrir() {
    if (document.getElementById("modalPatrocinador")) return;
    elementoPrevio = document.activeElement;
    var el = construir();
    el.querySelector(".mpat-fondo").addEventListener("click", function () { cerrar("cerrar"); });
    el.querySelector(".mpat-cerrar").addEventListener("click", function () { cerrar("cerrar"); });
    el.querySelector(".mpat-omitir").addEventListener("click", function () { cerrar("cerrar"); });
    el.querySelector(".mpat-copiar").addEventListener("click", function () { alCopiar(el); });
    // Al ir a la tienda copiamos el cupón sin pedir nada más (el clic es un gesto del lector).
    el.querySelector(".mpat-cta").addEventListener("click", function () {
      copiarTexto(MPAT_CONFIG.cupon.codigo);
      cerrar("clic");
    });
    document.addEventListener("keydown", teclas, true);
    // Registramos la aparición al mostrarlo (no al cerrarlo), por si el lector cierra la pestaña.
    if (!forzado) {
      var s = leer();
      s.ultimo = Date.now();
      s.proximo = Date.now() + ESPERA_ENTRE_MODALES;
      s.apariciones = (s.apariciones || 0) + 1;
      guardar(s);
    }
    el.classList.add("abierto");
    el.setAttribute("aria-hidden", "false");
    document.body.classList.add("eof-modal-abierto");
    var caja = el.querySelector(".mpat-caja");
    if (caja) caja.focus({ preventScroll: true });
  }

  function intentar(n) {
    if (!forzado && (document.hidden || hayOtroModal() || !cookiesDecididas())) {
      if (n < MAX_REINTENTOS) setTimeout(function () { intentar(n + 1); }, REINTENTO_MS);
      return;
    }
    if (!esElegible()) return;
    abrir();
  }

  function iniciar() {
    if (!forzado) {
      // Contamos como máximo 1 visita por sesión del navegador.
      try {
        if (!sessionStorage.getItem(CLAVE + "_sesion")) {
          sessionStorage.setItem(CLAVE + "_sesion", "1");
          var s = leer();
          s.visitas = (s.visitas || 0) + 1;
          guardar(s);
        }
      } catch (e) {}
    }
    if (!esElegible()) return;
    setTimeout(function () { intentar(0); }, forzado ? 1200 : RETRASO_MS);
  }

  window.eofAbrirModalPatrocinador = abrir;
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", iniciar);
  else iniciar();
})();
