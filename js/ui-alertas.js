/* Avisos y ventanas sencillas de toda la web y del panel.
   EOF.toast · confirmar · alertaModal · preguntar · preguntarEnlace · preguntarHTML · preguntarEmail
   Los estilos viajan aquí dentro: así la ventana y su aspecto llegan siempre juntos y se ve igual en todas las páginas. */
(function () {
  if (window.EOF && window.EOF._alertasCargadas) return;

  function svg(d) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + "</svg>"; }
  var ICONO = {
    exito: svg('<path d="M20 6 9 17l-5-5"/>'),
    error: svg('<path d="M12 7v6M12 17h.01"/>'),
    info: svg('<path d="M12 17v-6M12 7h.01"/>'),
    pregunta: svg('<path d="M9 9a3 3 0 0 1 5.9.8c0 2-2.9 2.4-2.9 4.2M12 18h.01"/>'),
    peligro: svg('<path d="M12 7v6M12 17h.01"/>'),
    lapiz: svg('<path d="M4 20h4L19 9l-4-4L4 16zM13 7l4 4"/>'),
    enlace: svg('<path d="M10 14a4 4 0 0 0 6 .4l3-3a4 4 0 0 0-5.7-5.7l-1.6 1.6M14 10a4 4 0 0 0-6-.4l-3 3a4 4 0 0 0 5.7 5.7l1.6-1.6"/>'),
    correo: svg('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>')
  };
  var X = svg('<path d="M18 6 6 18M6 6l12 12"/>');

  // «V» = la caja de estas ventanas. Lleva peso de sobra para que ninguna hoja de cada página la deforme.
  var V = "html body .eof-modal-overlay .eof-modal-caja.em:not(.bs-entrada)";
  var CSS = `
.eof-toast-contenedor{position:fixed;right:20px;bottom:20px;z-index:99999;display:flex;flex-direction:column-reverse;gap:10px;width:calc(100% - 40px);max-width:380px;pointer-events:none;}
.eof-toast{--et:#1677a8;box-sizing:border-box;pointer-events:auto;display:flex;align-items:flex-start;gap:12px;padding:13px 8px 13px 14px;border:1px solid var(--borde,#e2e6eb);border-radius:14px;background:var(--tarjeta,#fff);box-shadow:0 12px 32px rgba(8,16,28,.18);font-family:var(--font-text,Arial,sans-serif);font-size:.92rem;color:var(--texto,#1a1c22);text-align:left;opacity:0;transform:translateY(14px);transition:transform .25s cubic-bezier(.2,.8,.2,1),opacity .2s ease;}
.eof-toast-visible{opacity:1;transform:none;}
.eof-toast-saliendo{opacity:0;transform:translateY(8px);}
.eof-toast-exito,.eof-toast-success{--et:#1c8a4b;}
.eof-toast-error{--et:var(--rojo,#d1132e);}
.eof-toast-icono{flex:none;display:grid;place-items:center;width:26px;height:26px;border-radius:50%;background:var(--et);color:#fff;}
.eof-toast-icono svg{width:15px;height:15px;stroke-width:2.8;}
.eof-toast-texto{flex:1;min-width:0;padding-top:2px;line-height:1.45;font-weight:500;overflow-wrap:anywhere;}
.eof-toast-cerrar{flex:none;display:grid;place-items:center;width:32px;height:32px;margin:-3px 0;padding:0;border:0;border-radius:9px;background:none;color:var(--texto-suave,#5a6270);cursor:pointer;}
.eof-toast-cerrar svg{width:16px;height:16px;}
.eof-toast-cerrar:hover{background:var(--gris-claro,#eef1f5);color:var(--texto,#1a1c22);}
.eof-toast-cerrar:focus-visible{outline:2px solid var(--celeste,#5bb8e8);outline-offset:1px;}
[data-theme="dark"] .eof-toast{box-shadow:0 14px 36px rgba(0,0,0,.55);}
[data-theme="dark"] .eof-toast-cerrar:hover{background:rgba(255,255,255,.09);}

.eof-modal-overlay{position:fixed;inset:0;z-index:100000;display:flex;align-items:center;justify-content:center;padding:20px;background:rgba(8,16,28,.6);opacity:0;transition:opacity .18s ease;overscroll-behavior:contain;}
html .eof-modal-overlay.em-fondo{background:rgba(8,16,28,.6);-webkit-backdrop-filter:none;backdrop-filter:none;}
html[data-theme="dark"] .eof-modal-overlay.em-fondo{background:rgba(0,0,0,.7);}
.eof-modal-overlay.eof-modal-visible{opacity:1;}

/* Base común (también la usan otras ventanas que construyen su propia caja) */
.eof-modal-caja{position:relative;box-sizing:border-box;width:100%;max-width:460px;max-height:90vh;max-height:90dvh;overflow-y:auto;overscroll-behavior:contain;background:var(--tarjeta,#fff);color:var(--texto,#0c1b2e);border-radius:16px;font-family:var(--font-text,Arial,sans-serif);transform:translateY(10px);transition:transform .22s cubic-bezier(.2,.8,.2,1);}
.eof-modal-overlay.eof-modal-visible .eof-modal-caja{transform:none;}
.eof-modal-icono{width:44px;height:44px;border-radius:12px;display:flex;align-items:center;justify-content:center;margin:0 auto 14px;background:#e6f4fb;color:#1677a8;}
.eof-modal-icono svg{width:24px;height:24px;}
.eof-modal-icono-error{background:#fbe7ea;color:var(--rojo,#d1132e);}
.eof-modal-mensaje{margin:0 0 20px;line-height:1.55;white-space:pre-line;overflow-wrap:anywhere;}
.eof-modal-botones{display:flex;gap:10px;}
.eof-btn{flex:1;min-height:44px;padding:11px 16px;border:0;border-radius:10px;font:600 .92rem/1.2 var(--font-text,Arial,sans-serif);cursor:pointer;}
.eof-btn-secundario{background:var(--gris-claro,#eef1f5);color:var(--texto,#1a1c22);}
.eof-btn-primario{background:var(--marino,#0c1b2e);color:#fff;}
.eof-btn-peligro{background:var(--rojo,#d1132e);color:#fff;}
.eof-btn:focus-visible{outline:3px solid var(--celeste,#5bb8e8);outline-offset:2px;}

${V}{--em:#1677a8;--em-f:#e6f4fb;max-width:460px;padding:0;border:0;border-radius:16px;background:var(--tarjeta,#fff);box-shadow:0 28px 70px rgba(8,16,28,.38);text-align:left;}
${V}.em-ancha{max-width:640px;}
${V}.em-peligro{--em:var(--rojo,#d1132e);--em-f:#fdeaed;}
${V}.em-exito{--em:#1c8a4b;--em-f:#e5f5ec;}
[data-theme="dark"] ${V.replace("html ", "")}{--em:#8fd3f5;--em-f:rgba(91,184,232,.16);box-shadow:0 28px 70px rgba(0,0,0,.6),0 0 0 1px rgba(255,255,255,.1);}
[data-theme="dark"] ${V.replace("html ", "")}.em-peligro{--em:#ff8d9c;--em-f:rgba(209,19,46,.24);}
[data-theme="dark"] ${V.replace("html ", "")}.em-exito{--em:#5fe39a;--em-f:rgba(28,138,75,.24);}
${V}::before,${V}::after{content:none;display:none;}
${V} .em-cuerpo{display:grid;grid-template-columns:44px minmax(0,1fr);column-gap:16px;padding:24px 24px 22px;}
${V} .em-ico{display:grid;place-items:center;width:44px;height:44px;border-radius:12px;background:var(--em-f);color:var(--em);}
${V} .em-ico svg{width:24px;height:24px;}
${V} .em-texto{min-width:0;align-self:center;}
${V} .eof-modal-mensaje{max-width:none;margin:0;font:700 1.14rem/1.35 var(--font-text,Arial,sans-serif);letter-spacing:-.005em;text-align:left;text-wrap:pretty;white-space:pre-line;color:var(--marino-texto,var(--texto,#0c1b2e));}
${V} .eof-modal-mensaje.em-llano{font-weight:500;font-size:1rem;line-height:1.55;color:var(--texto,#1a1c22);}
${V} .em-detalle{margin:7px 0 0;font:400 .96rem/1.55 var(--font-text,Arial,sans-serif);white-space:pre-line;overflow-wrap:anywhere;color:var(--texto-suave,#5a6270);}
${V} .em-campos{grid-column:1/-1;display:grid;gap:14px;margin-top:18px;}
${V} .em-campo{display:grid;gap:6px;margin:0;font:600 .88rem/1.3 var(--font-text,Arial,sans-serif);letter-spacing:0;text-transform:none;color:var(--texto,#1a1c22);}
${V} .eof-modal-input{box-sizing:border-box;width:100%;min-height:48px;margin:0;padding:11px 14px;border:1px solid var(--borde,#cfd5dd);border-radius:10px;background:var(--fondo,#fff);color:var(--texto,#1a1c22);font:400 1rem/1.4 var(--font-text,Arial,sans-serif);box-shadow:none;transition:border-color .15s ease,box-shadow .15s ease;}
${V} .eof-modal-input:hover{border-color:var(--texto-suave,#8a93a1);}
${V} .eof-modal-input:focus{outline:none;border-color:var(--celeste,#5bb8e8);box-shadow:0 0 0 3px rgba(91,184,232,.28);}
${V} .eof-modal-input[readonly]{background:var(--fondo-alt,var(--gris-claro,#eef1f5));text-overflow:ellipsis;}
${V} .eof-modal-input.eof-modal-input-error{border-color:var(--rojo,#d1132e)!important;box-shadow:0 0 0 3px rgba(209,19,46,.16)!important;}
${V} textarea.eof-modal-input{min-height:220px;resize:vertical;font:400 .86rem/1.5 ui-monospace,Menlo,Consolas,monospace;}
${V} .eof-modal-email-error{display:none;margin:-6px 0 0;font:500 .88rem/1.4 var(--font-text,Arial,sans-serif);color:var(--rojo-tinta,var(--rojo,#d1132e));}
${V} .eof-modal-botones{display:flex;flex-direction:row;justify-content:flex-end;gap:10px;margin:0;padding:14px 24px;border-top:1px solid var(--borde,#e2e6eb);background:var(--fondo-alt,#f5f7fa);border-radius:0 0 16px 16px;}
${V} .eof-btn{flex:0 1 auto;width:auto;min-width:112px;max-width:none;min-height:44px;margin:0;padding:11px 18px;border:1px solid transparent;border-radius:10px;background:var(--marino,#0c1b2e);color:#fff;box-shadow:none;font:600 .95rem/1.2 var(--font-text,Arial,sans-serif);letter-spacing:0;text-transform:none;text-align:center;transform:none;transition:background .15s ease,border-color .15s ease;}
${V} .eof-btn-primario:hover{background:var(--marino2,#1d3a5c);}
${V} .eof-btn-peligro{background:var(--rojo,#d1132e);}
${V} .eof-btn-peligro:hover{background:var(--rojo-oscuro,#9c0e23);}
${V} .eof-btn-secundario{border-color:var(--borde,#cfd5dd);background:var(--tarjeta,#fff);color:var(--texto,#1a1c22);}
${V} .eof-btn-secundario:hover{border-color:var(--texto-suave,#8a93a1);background:var(--tarjeta,#fff);}
${V} .eof-btn:focus-visible{outline:3px solid var(--celeste,#5bb8e8);outline-offset:2px;}
${V} .eof-btn[disabled]{opacity:.6;cursor:default;}
[data-theme="dark"] ${V.replace("html ", "")} .eof-btn-primario{background:var(--celeste,#5bb8e8);color:#0c1b2e;}
[data-theme="dark"] ${V.replace("html ", "")} .eof-btn-primario:hover{background:var(--celeste-claro,#a8dcf5);}
/* Ventanas de borradores (borradores-seguros.js): traen su propio contenido y no llevan icono */
html body .eof-modal-caja.em.bs-entrada{border:0;background:var(--tarjeta,#fff);box-shadow:0 28px 70px rgba(8,16,28,.38);}
.eof-modal-caja.em.bs-entrada .em-ico{display:none;}
.eof-modal-caja.em.bs-entrada .em-cuerpo,.eof-modal-caja.em.bs-entrada .em-texto{display:contents;}
@media(max-width:560px){
  .eof-toast-contenedor{left:12px;right:12px;bottom:calc(12px + env(safe-area-inset-bottom,0px));width:auto;max-width:none;}
  body:has(.eof-tabbar) .eof-toast-contenedor{bottom:calc(var(--eof-tab-h,64px) + env(safe-area-inset-bottom,0px) + 18px);}
  html body .eof-modal-overlay.em-fondo{align-items:flex-end;padding:0;}
  ${V},${V}.em-ancha{max-width:none;max-height:88vh;max-height:88dvh;border-radius:18px 18px 0 0;transform:translateY(28px);}
  html body .eof-modal-overlay.eof-modal-visible .eof-modal-caja.em:not(.bs-entrada){transform:none;}
  ${V} .em-cuerpo{padding:22px 18px 20px;column-gap:14px;}
  ${V} .eof-modal-botones{flex-direction:column-reverse;padding:14px 18px calc(16px + env(safe-area-inset-bottom,0px));border-radius:0;}
  ${V} .eof-btn{width:100%;min-height:50px;font-size:1rem;}
}
@media(prefers-reduced-motion:reduce){.eof-toast,.eof-modal-overlay,.eof-modal-caja{transition:none!important;}}
`;
  function inyectarCss() {
    if (document.getElementById("eof-alertas-css")) return;
    var s = document.createElement("style");
    s.id = "eof-alertas-css"; s.textContent = CSS;
    document.head.appendChild(s);
  }

  /* ---------- Cola: los avisos esperan a que termine una celebración ---------- */
  var bloqueos = new Set(), cola = [], vaciando = false;
  function vaciar() {
    if (vaciando) return;
    vaciando = true;
    function sig() {
      if (bloqueos.size) { vaciando = false; return; }
      var f = cola.shift();
      if (!f) { vaciando = false; return; }
      try { f(); } catch (e) { /* el siguiente sale igual */ }
      setTimeout(sig, 450);
    }
    setTimeout(sig, 350);
  }
  function rachaBloquear(k) { bloqueos.add(k); }
  function rachaLiberar(k) { if (bloqueos.delete(k) && !bloqueos.size && cola.length) vaciar(); }
  function esperarRacha() {
    if (!bloqueos.size && !cola.length) return Promise.resolve();
    return new Promise(function (r) { cola.push(r); if (!bloqueos.size) vaciar(); });
  }

  /* ---------- Aviso de esquina ---------- */
  function toast(texto, tipo, ms) {
    tipo = tipo || "info"; ms = ms === undefined ? 4500 : ms;
    if (bloqueos.has("celebracion")) { cola.push(function () { toast(texto, tipo, ms); }); return function () {}; }
    inyectarCss();
    texto = String(texto == null ? "" : texto);
    // Un texto largo necesita más tiempo para leerse.
    ms = Math.max(ms, Math.min(9000, 1500 + texto.length * 55));
    var zona = document.getElementById("eof-toast-contenedor");
    if (!zona) {
      zona = document.createElement("div");
      zona.id = "eof-toast-contenedor"; zona.className = "eof-toast-contenedor";
      document.body.appendChild(zona);
    }
    // El mismo aviso repetido no se amontona: se queda solo el último.
    [].forEach.call(zona.querySelectorAll(".eof-toast"), function (v) { if (v._clave === tipo + texto && v.className.indexOf("--pegado") < 0) v.remove(); });
    var el = document.createElement("div");
    el._clave = tipo + texto;
    el.className = "eof-toast eof-toast-" + tipo;
    el.setAttribute("role", tipo === "error" ? "alert" : "status");
    el.innerHTML = '<span class="eof-toast-icono">' + (ICONO[tipo === "success" ? "exito" : tipo] || ICONO.info) + '</span><span class="eof-toast-texto"></span><button type="button" class="eof-toast-cerrar" aria-label="Cerrar">' + X + "</button>";
    el.querySelector(".eof-toast-texto").textContent = texto;
    zona.appendChild(el);
    requestAnimationFrame(function () { el.classList.add("eof-toast-visible"); });
    var reloj, fin = Date.now() + ms;
    function cerrar() {
      clearTimeout(reloj);
      el.classList.remove("eof-toast-visible"); el.classList.add("eof-toast-saliendo");
      setTimeout(function () { el.remove(); }, 250);
    }
    el.querySelector(".eof-toast-cerrar").addEventListener("click", cerrar);
    // Con el ratón encima no se va: da tiempo a leerlo entero.
    el.addEventListener("mouseenter", function () { if (el.className.indexOf("--pegado") < 0) clearTimeout(reloj); });
    el.addEventListener("mouseleave", function () { if (el.className.indexOf("--pegado") < 0) { clearTimeout(reloj); reloj = setTimeout(cerrar, Math.max(1500, fin - Date.now())); } });
    reloj = setTimeout(cerrar, ms);
    return cerrar;
  }

  /* ---------- Mensaje: primera frase como título, el resto debajo ---------- */
  function traducir(t) { try { return window.EOFIdioma && EOFIdioma.t ? EOFIdioma.t(t) : t; } catch (e) { return t; } }
  function partir(msg) {
    var t = traducir(String(msg == null ? "" : msg)).trim(), corte = -1, enPregunta = false, enCita = 0;
    for (var i = 0; i < t.length; i++) {
      var c = t[i];
      if (c === "\n") { corte = i; break; }
      if (c === "¿") enPregunta = true;
      else if (c === "«" || c === "“") enCita++;
      else if (c === "»" || c === "”") enCita = Math.max(0, enCita - 1);
      else if (c === '"') enCita = enCita ? 0 : 1;
      if (enCita || (c !== "." && c !== "?" && c !== "!")) continue;
      if (enPregunta && c !== "?") continue; // «¿Borrar al C.D. Ceuta?» no se parte por los puntos del nombre
      enPregunta = false;
      if (!/^\s+[¿¡"«“A-ZÁÉÍÓÚÜÑ0-9]/.test(t.slice(i + 1))) continue;
      if (c === "." && !/[a-záéíóúüñ0-9%)»”"]{4}$/i.test(t.slice(0, i))) continue; // abreviaturas: «Atl.», «St.»
      corte = i + 1; break;
    }
    var titulo = corte < 0 ? t : t.slice(0, corte), detalle = corte < 0 ? "" : t.slice(corte).trim();
    if (titulo.length > 130) return { titulo: t, detalle: "", llano: true };
    return { titulo: titulo.replace(/([^.])[.:]$/, "$1"), detalle: detalle, llano: false };
  }

  /* ---------- Ventana ---------- */
  var numero = 0;
  function abrir(o) {
    inyectarCss();
    var antes = document.activeElement, id = "em" + (++numero), m = partir(o.mensaje);
    var fondo = document.createElement("div"), caja = document.createElement("div");
    fondo.className = "eof-modal-overlay em-fondo";
    caja.className = "eof-modal-caja em " + o.clase + (o.tono ? " em-" + o.tono : "");
    caja.setAttribute("role", o.campos ? "dialog" : "alertdialog");
    caja.setAttribute("aria-modal", "true");
    caja.setAttribute("aria-labelledby", id + "t");
    caja.innerHTML = '<div class="em-cuerpo"><span class="em-ico">' + (ICONO[o.icono] || ICONO.info) + '</span><div class="em-texto"><p class="eof-modal-mensaje" id="' + id + 't"></p></div>' + (o.campos ? '<div class="em-campos">' + o.campos + "</div>" : "") + '</div><div class="eof-modal-botones"></div>';
    var titulo = caja.querySelector(".eof-modal-mensaje");
    titulo.textContent = m.titulo;
    if (m.llano) titulo.classList.add("em-llano");
    if (m.detalle) {
      var d = document.createElement("p");
      d.className = "em-detalle"; d.id = id + "d"; d.textContent = m.detalle;
      titulo.after(d);
      caja.setAttribute("aria-describedby", d.id);
    }
    var zona = caja.querySelector(".eof-modal-botones"), botones = o.botones.map(function (b) {
      var e = document.createElement("button");
      e.type = "button"; e.className = "eof-btn eof-btn-" + b[1]; e.textContent = b[0];
      zona.appendChild(e);
      return e;
    });
    fondo.appendChild(caja);
    document.body.appendChild(fondo);
    requestAnimationFrame(function () { fondo.classList.add("eof-modal-visible"); });
    var cerrada = false;
    function arriba() { var t = document.querySelectorAll(".eof-modal-overlay"); return t[t.length - 1] === fondo; }
    function tecla(ev) {
      if (cerrada || !arriba()) return;
      if (ev.key === "Escape") { ev.preventDefault(); ev.stopPropagation(); v.escape(); return; }
      if (ev.key !== "Tab") return;
      // El tabulador da la vuelta dentro de la ventana.
      var f = [].filter.call(caja.querySelectorAll("a[href],button,input,select,textarea"), function (e) { return !e.disabled && e.offsetParent !== null; });
      if (!f.length) return;
      var a = document.activeElement, pr = f[0], ul = f[f.length - 1];
      if (!caja.contains(a) || (ev.shiftKey && a === pr)) { ev.preventDefault(); (ev.shiftKey ? ul : pr).focus(); }
      else if (!ev.shiftKey && a === ul) { ev.preventDefault(); pr.focus(); }
    }
    window.addEventListener("keydown", tecla, true);
    var pulsadoFuera = false;
    fondo.addEventListener("pointerdown", function (ev) { pulsadoFuera = ev.target === fondo; });
    fondo.addEventListener("click", function (ev) { if (ev.target === fondo && pulsadoFuera && !o.obligatoria) v.escape(); });
    var v = {
      caja: caja, botones: botones, escape: function () {},
      cerrar: function () {
        if (cerrada) return;
        cerrada = true;
        window.removeEventListener("keydown", tecla, true);
        fondo.classList.remove("eof-modal-visible");
        setTimeout(function () { fondo.remove(); }, 200);
        // El foco vuelve a donde estaba, salvo que quien abrió la ventana ya lo haya llevado a otro sitio.
        try { if (antes && antes.isConnected && antes !== document.body && (caja.contains(document.activeElement) || document.activeElement === document.body)) antes.focus({ preventScroll: true }); } catch (e) { /* sin foco */ }
      }
    };
    return v;
  }
  function foco(e, seleccionar) { setTimeout(function () { if (e.isConnected) { e.focus(); if (seleccionar) e.select(); } }, 50); }

  function alertaModal(msg, op) {
    op = op || {};
    return new Promise(function (ok) {
      var t = op.tipo === "exito" || op.tipo === "error" ? op.tipo : "info";
      var v = abrir({ mensaje: msg, clase: "eof-modal-alerta", icono: t, tono: t === "error" ? "peligro" : t, obligatoria: true, botones: [[op.textoBoton || "Entendido", "primario"]] });
      v.escape = function () { v.cerrar(); ok(); };
      v.botones[0].addEventListener("click", v.escape);
      foco(v.botones[0]);
    });
  }

  function confirmar(msg, op) {
    op = op || {};
    return new Promise(function (ok) {
      var peligro = !!op.peligroso || op.tipo === "peligro" || op.tipo === "error";
      var v = abrir({
        mensaje: msg, clase: "eof-modal-confirmar", icono: peligro ? "peligro" : ICONO[op.tipo] ? op.tipo : "pregunta", tono: peligro ? "peligro" : op.tipo === "exito" ? "exito" : "",
        botones: [[op.textoCancelar || "Cancelar", "secundario"], [op.textoConfirmar || "Confirmar", peligro ? "peligro" : "primario"]]
      });
      function fin(r) { v.cerrar(); ok(r); }
      v.escape = function () { fin(false); };
      v.botones[0].addEventListener("click", function () { fin(false); });
      v.botones[1].addEventListener("click", function () { fin(true); });
      // Si se va a perder algo, el foco empieza en «Cancelar»: un Intro de más no borra nada.
      foco(v.botones[peligro ? 0 : 1]);
    });
  }

  function pedir(msg, clase, icono, campos, textoSi, preparar) {
    return new Promise(function (ok) {
      var v = abrir({ mensaje: msg, clase: "eof-modal-preguntar" + clase, icono: icono, campos: campos, botones: [["Cancelar", "secundario"], [textoSi, "primario"]] });
      var c = v.caja.querySelectorAll(".eof-modal-input");
      [].forEach.call(c, function (e) { if (!e.closest("label")) e.setAttribute("aria-labelledby", v.caja.getAttribute("aria-labelledby")); });
      function fin(r) { v.cerrar(); ok(r); }
      v.escape = function () { fin(null); };
      v.botones[0].addEventListener("click", function () { fin(null); });
      var aceptar = preparar(c, fin, v);
      v.botones[1].addEventListener("click", aceptar);
      [].forEach.call(c, function (e) {
        if (e.tagName === "INPUT") e.addEventListener("keydown", function (ev) { if (ev.key === "Enter") { ev.preventDefault(); aceptar(); } });
      });
    });
  }

  function preguntar(msg, valor, op) {
    op = op || {};
    var copia = !!op.soloLectura;
    return pedir(msg, "", copia ? "enlace" : "lapiz", '<input type="text" class="eof-modal-input" autocomplete="off">', copia ? "Copiar" : op.textoConfirmar || "Aceptar", function (c, fin, v) {
      var i = c[0];
      i.value = valor || "";
      if (op.placeholder) i.placeholder = op.placeholder;
      foco(i, copia);
      if (!copia) return function () { fin(i.value.trim()); };
      i.readOnly = true;
      v.botones[0].textContent = "Cerrar";
      return function () {
        function antiguo() { i.focus(); i.select(); try { return document.execCommand("copy"); } catch (e) { return false; } }
        function hecho(bien) {
          if (bien) { toast("Copiado", "exito", 2200); fin(i.value); }
          else { i.focus(); i.select(); toast("Tu navegador no deja copiar solo. El texto ya está seleccionado: cópialo a mano.", "info", 6000); }
        }
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(i.value).then(function () { hecho(true); }, function () { hecho(antiguo()); });
        else hecho(antiguo());
      };
    });
  }

  function preguntarHTML(msg, valor, op) {
    return pedir(msg, " eof-modal-preguntar-html em-ancha", "lapiz", '<textarea class="eof-modal-input eof-modal-textarea" autocomplete="off" rows="12"></textarea>', (op && op.textoConfirmar) || "Aceptar", function (c, fin) {
      c[0].value = valor || "";
      foco(c[0]);
      return function () { fin(c[0].value.trim()); };
    });
  }

  function preguntarEnlace(msg, op) {
    op = op || {};
    return pedir(msg, "", "enlace", '<label class="em-campo">Texto que se ve<input type="text" class="eof-modal-input eof-modal-input-texto" autocomplete="off"></label><label class="em-campo">Dirección<input type="text" inputmode="url" class="eof-modal-input eof-modal-input-url" autocomplete="off" placeholder="https://…"></label>', "Aceptar", function (c, fin) {
      c[0].value = op.texto || ""; c[1].value = op.url || "";
      foco(c[0].value ? c[1] : c[0]);
      c[1].addEventListener("input", function () { c[1].classList.remove("eof-modal-input-error"); });
      return function () {
        var u = c[1].value.trim();
        if (!u) { c[1].classList.add("eof-modal-input-error"); c[1].focus(); return; }
        fin({ texto: c[0].value.trim(), url: u });
      };
    });
  }

  function preguntarEmail(msg, op) {
    op = op || {};
    return pedir(msg, " eof-modal-email", "correo", '<input type="email" class="eof-modal-input" autocomplete="email" inputmode="email"><p class="eof-modal-email-error" role="alert"></p>', op.textoConfirmar || "Guardar", function (c, fin, v) {
      var i = c[0], err = v.caja.querySelector(".eof-modal-email-error"), si = v.botones[1], ocupado = false;
      if (op.placeholder) i.placeholder = op.placeholder;
      if (op.textoCancelar) v.botones[0].textContent = op.textoCancelar;
      function error(t) { err.textContent = t; err.style.display = t ? "block" : "none"; i.classList.toggle("eof-modal-input-error", !!t); }
      i.addEventListener("input", function () { error(""); });
      foco(i);
      return async function () {
        if (ocupado) return;
        var u = i.value.trim();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(u)) { error("Introduce un correo electrónico válido."); i.focus(); return; }
        error(""); ocupado = true; si.disabled = true; si.textContent = "Guardando…";
        try { if (op.onEnviar) await op.onEnviar(u); fin(true); }
        catch (e) { error(e.message || "No se ha podido guardar el correo."); i.focus(); }
        finally { ocupado = false; si.disabled = false; si.textContent = op.textoConfirmar || "Guardar"; }
      };
    }).then(function (r) { return !!r; });
  }

  window.EOF = window.EOF || {};
  Object.assign(window.EOF, {
    toast: toast, rachaBloquear: rachaBloquear, rachaLiberar: rachaLiberar, esperarRacha: esperarRacha,
    confirmar: confirmar, preguntar: preguntar, preguntarEnlace: preguntarEnlace, preguntarHTML: preguntarHTML,
    preguntarEmail: preguntarEmail, alertaModal: alertaModal, _inyectarCss: inyectarCss, _alertasCargadas: true
  });
})();
