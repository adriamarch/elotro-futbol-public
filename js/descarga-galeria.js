/* descarga-galeria.js
   Galerías públicas: si quien navega tiene permisos de Responsable (sesión del panel, rol "admin"),
   al pulsar DESCARGAR en cualquier foto/vídeo (rejilla o visor a pantalla completa) aparece un
   pequeño diálogo con dos opciones: CON MARCA DE AGUA | SIN MARCA DE AGUA.
   Para el resto de lectores no cambia nada: descargan directamente con marca de agua.

   Nota: es una comodidad de interfaz, no una barrera de seguridad (la comprobación es del lado
   del navegador, igual que el resto de la sesión del panel en la web pública).

   API: window.EOFDescarga = { esResponsable(), descargar(opts), elegir(opts) }
     opts = { url, credito, nombre, despues }
       url     -> cloudinary_url de la foto/vídeo
       credito -> nombre del autor (para la marca del autor), opcional
       nombre  -> nombre del archivo sin extensión, opcional
       despues -> callback tras lanzar la descarga, opcional
*/
(function () {
  "use strict";
  if (window.EOFDescarga) return;

  function esResponsable() {
    try {
      const token = localStorage.getItem("eof_token");
      const user = JSON.parse(localStorage.getItem("eof_user") || "null");
      return !!(token && user && user.rol === "admin");
    } catch (e) {
      return false;
    }
  }

  function lanzar(opts, sinMarca) {
    if (!window.VisorMedia || typeof VisorMedia.urlDescarga !== "function") return;
    const href = VisorMedia.urlDescarga(opts.url, opts.credito, !!sinMarca);
    const nombreDescarga = String(opts.nombre || "elotrofutbol-foto").replace(/[^a-z0-9-_]+/gi, "-");
    // Original de R2 (otro dominio): el atributo download se ignora, así que se baja como blob
    // (necesita CORS en el bucket; si falla, se abre en otra pestaña).
    if (typeof esUrlR2 === "function" && esUrlR2(href) && typeof VisorMedia.guardar === "function") {
      VisorMedia.guardar(href, nombreDescarga);
      if (typeof opts.despues === "function") {
        try { opts.despues(sinMarca); } catch (e) { /* ignorar */ }
      }
      return;
    }
    const a = document.createElement("a");
    a.href = href;
    a.download = nombreDescarga;
    a.rel = "noopener";
    document.body.appendChild(a);
    a.click();
    a.remove();
    if (typeof opts.despues === "function") {
      try { opts.despues(sinMarca); } catch (e) { /* ignorar */ }
    }
  }

  function inyectarEstilos() {
    if (document.getElementById("eof-descarga-css")) return;
    const st = document.createElement("style");
    st.id = "eof-descarga-css";
    st.textContent = `
.eofd-fondo{position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;padding:20px;background:rgba(3,8,14,.62);backdrop-filter:blur(5px);-webkit-backdrop-filter:blur(5px);animation:eofdEntra .15s ease both;font-family:var(--font-text,"Inter",system-ui,sans-serif)}
.eofd-caja{width:min(380px,100%);background:#101b2a;color:#fff;border:1px solid rgba(255,255,255,.16);border-radius:18px;padding:22px 22px 18px;box-shadow:0 30px 80px rgba(0,0,0,.55);user-select:none;-webkit-user-select:none;touch-action:manipulation}
.eofd-caja h2{margin:0 0 4px;font:700 1.05rem/1.2 var(--font-tit,"Oswald",sans-serif);letter-spacing:.04em;text-transform:uppercase}
.eofd-caja p{margin:0 0 16px;font-size:.8rem;line-height:1.4;color:#9aa8ba}
.eofd-opciones{display:grid;gap:10px}
.eofd-btn{appearance:none;-webkit-appearance:none;width:100%;display:flex;align-items:center;gap:12px;text-align:left;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.06);color:#fff;border-radius:12px;padding:13px 14px;font:700 .86rem/1.2 inherit;font-family:inherit;cursor:pointer;transition:background .15s ease,border-color .15s ease,transform .15s ease}
.eofd-btn small{display:block;margin-top:3px;font-weight:500;font-size:.72rem;color:#9aa8ba}
.eofd-btn svg{width:20px;height:20px;flex-shrink:0;color:var(--celeste,#5bb8e8)}
.eofd-btn:hover,.eofd-btn:focus-visible{background:var(--celeste,#5bb8e8);border-color:var(--celeste,#5bb8e8);color:#06121f;outline:none}
.eofd-btn:hover small,.eofd-btn:focus-visible small,.eofd-btn:hover svg,.eofd-btn:focus-visible svg{color:#06121f}
.eofd-btn:active{transform:scale(.98)}
.eofd-cancelar{margin-top:12px;width:100%;appearance:none;border:0;background:transparent;color:#9aa8ba;font:600 .78rem/1 inherit;font-family:inherit;padding:10px;border-radius:9px;cursor:pointer}
.eofd-cancelar:hover,.eofd-cancelar:focus-visible{background:rgba(255,255,255,.08);color:#fff;outline:none}
@keyframes eofdEntra{0%{opacity:0}to{opacity:1}}
@media(prefers-reduced-motion:reduce){.eofd-fondo{animation:none}.eofd-btn{transition:none}}
`;
    document.head.appendChild(st);
  }

  const ICO_MARCA = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M13 7h4v3h-4z"/><path d="m3 17 5-5 4 4 3-3 6 6"/></svg>';
  const ICO_SIN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="m3 17 5-5 4 4 3-3 6 6"/><circle cx="9" cy="9" r="1.5"/></svg>';

  let abierto = null;

  function cerrar() {
    if (!abierto) return;
    document.removeEventListener("keydown", abierto.teclas, true);
    abierto.fondo.remove();
    const volver = abierto.volverA;
    abierto = null;
    if (volver && typeof volver.focus === "function") {
      try { volver.focus({ preventScroll: true }); } catch (e) { /* ignorar */ }
    }
  }

  function elegir(opts) {
    if (abierto) cerrar();
    inyectarEstilos();

    const fondo = document.createElement("div");
    fondo.className = "eofd-fondo";
    fondo.setAttribute("role", "dialog");
    fondo.setAttribute("aria-modal", "true");
    fondo.setAttribute("aria-label", "Descargar imagen");
    fondo.innerHTML = `
      <div class="eofd-caja">
        <h2>Descargar</h2>
        <p>Elige qué versión quieres bajar.</p>
        <div class="eofd-opciones">
          <button type="button" class="eofd-btn" data-eofd="con">${ICO_MARCA}<span>CON MARCA DE AGUA<small>Versión pública, lista para publicar</small></span></button>
          <button type="button" class="eofd-btn" data-eofd="sin">${ICO_SIN}<span>SIN MARCA DE AGUA<small>Archivo original sin marcar</small></span></button>
        </div>
        <button type="button" class="eofd-cancelar" data-eofd="cancelar">Cancelar</button>
      </div>`;

    // Con el visor a pantalla completa abierto la web oculta todo lo que cuelgue directamente
    // del body que no sea el propio visor (.vm); por eso el diálogo se monta dentro de él.
    const visor = document.querySelector(".vm:not([hidden])");
    (visor || document.body).appendChild(fondo);

    // Mientras el diálogo está abierto, ninguna tecla debe llegar al visor (Esc lo cerraría,
    // las flechas cambiarían de foto, D volvería a descargar…).
    const teclas = function (ev) {
      if (!abierto) return;
      if (ev.key === "Escape") {
        ev.preventDefault();
        ev.stopImmediatePropagation();
        cerrar();
        return;
      }
      if (ev.key === "Tab") {
        const btns = Array.from(fondo.querySelectorAll("button"));
        const i = btns.indexOf(document.activeElement);
        ev.preventDefault();
        btns[(i + (ev.shiftKey ? btns.length - 1 : 1)) % btns.length].focus();
        ev.stopImmediatePropagation();
        return;
      }
      ev.stopImmediatePropagation();
    };
    document.addEventListener("keydown", teclas, true);

    abierto = { fondo, teclas, volverA: document.activeElement };

    fondo.addEventListener("click", function (ev) {
      ev.stopPropagation();
      if (ev.target === fondo) { cerrar(); return; }
      const b = ev.target.closest("[data-eofd]");
      if (!b) return;
      const que = b.dataset.eofd;
      if (que === "cancelar") { cerrar(); return; }
      cerrar();
      lanzar(opts, que === "sin");
    });
    // Que un toque en el diálogo no active gestos del visor (zoom, arrastre, cierre).
    ["pointerdown", "touchstart", "mousedown"].forEach(function (t) {
      fondo.addEventListener(t, function (ev) { ev.stopPropagation(); }, { passive: true });
    });

    const primero = fondo.querySelector('[data-eofd="con"]');
    if (primero) primero.focus({ preventScroll: true });
  }

  // Punto de entrada único: responsable -> diálogo; resto -> descarga directa con marca.
  function descargar(opts) {
    if (!opts || !opts.url) return;
    if (esResponsable()) elegir(opts);
    else lanzar(opts, false);
  }

  window.EOFDescarga = { esResponsable: esResponsable, descargar: descargar, elegir: elegir };
})();
