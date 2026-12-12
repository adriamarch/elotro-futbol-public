// Contrato de acreditación: ventana animada que se abre al pulsar «Enviar solicitud» (js/acreditacion-form.js).
// Hay que leerlo hasta el final, aceptar y dibujar la firma; solo entonces se resuelve la promesa y se envía la solicitud.
//   window.EOFContrato.firmar({ nombre }) -> Promise<{ version, nombre, firma (PNG data URL), firmado_at } | null>
// null = la persona ha cerrado el contrato sin firmar. El servidor vuelve a comprobar la versión y la firma (POST /api/acreditaciones).
(function () {
  "use strict";
  if (window.EOFContrato) return;
  const VERSION = "2.0";
  const REDUCIDO = !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);
  const esc = (t) => String(t == null ? "" : t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const svg = (d, extra) => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"' + (extra || "") + ">" + d + "</svg>";
  const I = {
    doc: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/>',
    reloj: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    foto: '<path d="M4 7h3l2-3h6l2 3h3v12H4z"/><circle cx="12" cy="13" r="3.5"/>',
    escudo: '<path d="M12 3l8 3v6c0 4.5-3.2 8-8 9-4.8-1-8-4.5-8-9V6z"/><path d="M8.5 12l2.5 2.5L15.5 10"/>',
    cal: '<rect x="3" y="4.5" width="18" height="16.5" rx="3.5"/><path d="M8 2.5v4M16 2.5v4M3 10h18M9 15l2 2 4-4"/>',
    persona: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4.5 4.5-6 8-6s7 1.5 8 6"/>',
    candado: '<rect x="4" y="11" width="16" height="10" rx="2.5"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    flecha: '<path d="M12 5v14M6 13l6 6 6-6"/>',
    pluma: '<path d="M20 4c-6 0-11 4-12 11l-2 5 5-2c7-1 11-6 11-12z"/><path d="M9 15l6-6"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    mano: '<path d="M4 20c3-1 5-4 6-8 1-3 3-6 6-8"/><path d="M13 20h7"/>',
  };
  const RESUMEN = [
    ["reloj", "No hay garantía", "Enviar el formulario no asegura la acreditación: decide el club."],
    ["foto", "El contenido es del medio", "Fotos, crónicas y vídeos se ceden a ElOtroFútbol. Tú mantienes el crédito de autor."],
    ["escudo", "Representas al medio", "Respeto, neutralidad y cumplir las normas del club y de seguridad."],
    ["cal", "Cancela con 48 h", "Avisa 48 h antes (24 h si era urgente). No presentarse tiene consecuencias."],
    ["persona", "Personal e intransferible", "Solo la usas tú, para ese evento. Nunca se presta ni se vende."],
    ["candado", "Tus datos, tramitados", "Damos tu nombre y DNI/NIE al club solo para gestionar la acreditación."],
  ];
  const li = (a) => "<ul>" + a.map((t) => "<li>" + t + "</li>").join("") + "</ul>";
  const sub = (n, t) => '<p class="acn-sub"><b>' + n + "</b><span>" + t + "</span></p>";
  const CLAUSULAS = [
    ["Objeto y requisitos", () =>
      "<p>Regula cómo solicitar y usar acreditaciones para cubrir, en nombre del medio, partidos y actos de clubes. Solo colaboradores con cuenta activa (Responsables, Sub-Responsables, fotógrafos desde F2 y redactores desde Nivel 2) y con datos <strong>veraces</strong>.</p>"],
    ["Sin garantía de concesión", () =>
      "<p><strong>Enviar el formulario no garantiza la acreditación.</strong> La decisión final es del club, que puede anularla o modificarla sin responsabilidad para el medio.</p>"],
    ["Carácter de la colaboración", () =>
      "<p>Es <strong>voluntaria y no remunerada</strong>, sin relación laboral, y los gastos corren de tu cuenta. La acreditación se usa solo para cubrir el evento <strong>en representación de ElOtroFútbol</strong>.</p>"],
    ["Propiedad de los contenidos", () =>
      '<div class="acn-trio">' +
      '<div class="acn-col c1"><h4>Se cede a ElOtroFútbol</h4>' + li(["Gratis y en exclusiva", "Todos los derechos de explotación", "Cualquier formato, en todo el mundo"]) + "</div>" +
      '<div class="acn-col c2"><h4>Sigue siendo tuyo</h4>' + li(["Tu nombre en cada publicación", "Tus derechos morales", "Mostrarlo en tu portfolio o currículum"]) + "</div>" +
      '<div class="acn-col c3"><h4>Necesita permiso escrito</h4>' + li(["Venderlo o cederlo a terceros", "Publicarlo en otro medio", "Adelantarlo en tus redes"]) + "</div></div>" +
      "<p>Lo que generes en la cobertura («Contenidos») se cede al medio por el plazo máximo legal, también tras tu baja. Garantizas que es tuyo y no vulnera derechos de terceros.</p>"],
    ["Comportamiento", () =>
      '<div class="acn-duo"><div class="acn-lista si"><h4><i>✓</i>Haz</h4>' + li(["Trata con respeto a todo el mundo.", "Sigue las instrucciones del club y de seguridad.", "Mantén la neutralidad."]) + "</div>" +
      '<div class="acn-lista no"><h4><i>✕</i>No hagas</h4>' + li(["No accedas a zonas no autorizadas.", "No muestres apoyo a un club ni aceptes regalos.", "No hables en nombre del medio sin autorización."]) + "</div></div>"],
    ["Uso de la acreditación", () =>
      "<p>Es <strong>personal, intransferible y de un solo uso</strong>. Llévala visible con tu DNI/NIE y respondes de los daños que causes por negligencia.</p>"],
    ["Cancelación y no presentación", () =>
      '<ol class="acn-pasos">' +
      '<li class="acn-paso p1"><span class="acn-paso-ico"><span><b>48 h</b>antes</span></span><div class="acn-paso-cuerpo"><h4>Avisas a tiempo</h4><p>Sin consecuencias. Mínimo 48 h antes (24 h si era urgente).</p></div></li>' +
      '<li class="acn-paso p2"><span class="acn-paso-ico"><span><b>!</b>Aviso</span></span><div class="acn-paso-cuerpo"><h4>Cancelación tardía o no presentación</h4><p>Primera vez: aviso formal por escrito.</p></div></li>' +
      '<li class="acn-paso p3"><span class="acn-paso-ico"><span><b>30</b>días</span></span><div class="acn-paso-cuerpo"><h4>Segunda vez en la temporada</h4><p>Suspensión temporal (por ejemplo, 30 días). Si reincides, retirada definitiva.</p></div></li></ol>' +
      "<p>Entregarás los Contenidos en el plazo indicado (con carácter general, 24 horas).</p>"],
    ["Incumplimiento y confidencialidad", () =>
      "<p>Podemos retirarte acreditaciones y el acceso al panel si incumples gravemente o falseas datos. No revelarás información reservada (listados de acreditados, contraseñas, contactos de clubes), tampoco después de dejar la colaboración.</p>"],
    ["Protección de datos personales", () =>
      "<p>Usamos tus datos solo para tramitar la solicitud y autorizas comunicarlos al club y a quien gestione el acceso al recinto. Ejerce tus derechos en contacto@elotrofutbol.media. Más información en la <a href=\"/politica-privacidad\" target=\"_blank\" rel=\"noopener\">política de privacidad</a>.</p>"],
    ["Responsabilidad y condiciones finales", () =>
      "<p>Asistes bajo tu responsabilidad y ElOtroFútbol no responde de accidentes ni de daños a tu material. Cualquiera puede terminar el contrato por escrito, y podemos actualizarlo: lo firmarás en tu siguiente solicitud. Se rige por la ley española.</p>"],
  ];

  const ORD = ["Primera", "Segunda", "Tercera", "Cuarta", "Quinta", "Sexta", "Séptima", "Octava", "Novena", "Décima", "Undécima", "Duodécima", "Decimotercera", "Decimocuarta", "Decimoquinta"];
  function cargarFuentes() {
    if (document.querySelector("link[data-acn-fuentes]")) return;
    const l = document.createElement("link"); l.rel = "stylesheet"; l.setAttribute("data-acn-fuentes", "1");
    l.href = "https://fonts.googleapis.com/css2?family=EB+Garamond:ital,wght@0,400;0,500;0,700;1,400&family=Dancing+Script:wght@600&display=swap";
    document.head.appendChild(l);
  }

  function plantilla(nombre) {
    const hoy = new Date().toLocaleDateString("es-ES", { day: "numeric", month: "long", year: "numeric" });
    const resumen = RESUMEN.map((r, i) => '<article class="acn-res acn-rev" style="--i:' + (i % 3) + '"><span class="acn-res-ico">' + svg(I[r[0]]) + "</span><h4>" + r[1] + "</h4><p>" + r[2] + "</p></article>").join("");
    const clausulas = CLAUSULAS.map((c, i) => '<section class="acn-cl acn-rev"><h3><span class="acn-num">' + ORD[i] + "</span>" + c[0] + "</h3>" + c[1]() + "</section>").join("");
    const quien = esc(nombre || "el colaborador");
    return (
      '<div class="acn-papel" role="dialog" aria-modal="true" aria-labelledby="acnTit">' +
      '<div class="acn-barra"><span class="acn-barra-ico">' + svg(I.doc) + '</span><div class="acn-barra-txt"><strong>Contrato de acreditación</strong><span>Documento contractual · ' + esc(hoy) + '</span></div>' +
      '<button type="button" class="acn-cerrar" aria-label="Cerrar sin firmar">' + svg(I.x) + '</button><div class="acn-lectura" aria-hidden="true"><i></i></div></div>' +
      '<div class="acn-scroll" tabindex="0"><div class="acn-hoja">' +
      '<header class="acn-portada"><div class="acn-sello-cab">' + svg(I.pluma) + '</div><p class="acn-kicker">ElOtroFútbol · Colaboradores</p>' +
      '<h2 class="acn-titulo" id="acnTit">Contrato de acreditación</h2><p class="acn-subtit">Condiciones para solicitar y usar acreditaciones de prensa</p>' +
      '<div class="acn-orna" aria-hidden="true">❖</div><p class="acn-ref">Ref. EOF/ACR/' + new Date().getFullYear() + " · " + esc(hoy) + "</p></header>" +
      '<section class="acn-reunidos acn-rev"><h3>Reunidos</h3>' +
      "<p><b>De una parte,</b> <em>ElOtroFútbol</em> (ELOTROFÚTBOLTV), en adelante, «el medio».</p>" +
      "<p><b>De otra parte,</b> <em>" + quien + "</em>, colaborador (fotógrafo o redactor) que solicita la acreditación con su cuenta de ElOtroFútbol, identificado con los datos (nombre, correo y DNI/NIE) que facilita en el formulario, en adelante, «el colaborador».</p>" +
      "<p>Ambas partes se reconocen capacidad para obligarse y, a tal efecto,</p></section>" +
      '<section class="acn-acuerdan acn-rev"><h3>Acuerdan</h3><p>Celebrar este contrato, que se rige por las siguientes</p></section>' +
      '<h3 class="acn-sec-tit acn-rev">Resumen orientativo</h3><div class="acn-resumen">' + resumen + "</div>" +
      '<h3 class="acn-sec-tit acn-rev">Cláusulas</h3>' + clausulas +
      '<p class="acn-fin acn-rev">— Fin de las cláusulas —</p>' +
      '<section class="acn-firma acn-bloqueada acn-rev" id="acnFirma"><div class="acn-candado">' + svg(I.candado) + "<span>Lee el contrato hasta el final para poder firmar</span></div>" +
      '<div class="acn-firma-cuerpo"><h3>Firmas</h3><p class="acn-firma-lead">Y en prueba de conformidad, ambas partes firman este contrato, en la fecha indicada: ' + esc(hoy) + '. Tu firma queda registrada junto a la solicitud, con la fecha de firma.</p>' +
      '<div class="acn-firmantes"><div><p class="acn-firmante-rol">Por el medio</p><div class="acn-lado-medio"><span class="acn-medio-sello">Elotro<br>Fútbol<br>Sello</span><span class="acn-medio-firma">ElOtroFútbol</span></div><p class="acn-pie-firma">Fdo.: ElOtroFútbol</p></div>' +
      '<div><p class="acn-firmante-rol">El colaborador</p><div class="acn-pad-caja" id="acnPadCaja"><canvas class="acn-pad" id="acnPad" aria-label="Zona para dibujar tu firma"></canvas><div class="acn-pad-guia"></div><span class="acn-pad-x">×</span>' +
      '<div class="acn-pad-hint">' + svg(I.mano) + "Dibuja tu firma aquí</div><div class=\"acn-pad-pie\">Fdo.: " + quien + '</div><button type="button" class="acn-borrar" id="acnBorrar">Borrar</button></div></div></div>' +
      '<label class="acn-acepto"><input type="checkbox" id="acnAcepto"><span>He leído y acepto las condiciones de acreditación, incluida la cesión de los contenidos (cláusula cuarta) y el tratamiento de mis datos (cláusula novena).</span></label>' +
      '<p class="acn-faltan" id="acnFaltan" role="status" aria-live="polite"></p>' +
      '<button type="button" class="acn-firmar" id="acnFirmar" disabled>' + svg(I.pluma) + "Firmar y enviar solicitud</button></div></section>" +
      "</div></div>" +
      '<button type="button" class="acn-sigue" id="acnSigue">' + svg(I.flecha) + '<span>Sigue leyendo</span></button>' +
      '<div class="acn-sellado" aria-hidden="true"><div class="acn-sello"><span class="acn-onda"></span><div class="acn-sello-in">' + svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>') + "<b>FIRMADO</b><small>ElOtroFútbol</small></div></div></div>" +
      "</div>"
    );
  }

  function firmar(opciones) {
    opciones = opciones || {};
    const nombre = String(opciones.nombre || "").replace(/\s+/g, " ").trim();
    return new Promise((resolve) => {
      cargarFuentes();
      const previo = document.activeElement;
      const fondo = document.createElement("div");
      fondo.className = "acn-fondo";
      fondo.innerHTML = plantilla(nombre);
      document.body.appendChild(fondo);
      const htmlEl = document.documentElement;
      const overflowPrevio = htmlEl.style.overflow;
      htmlEl.style.overflow = "hidden";

      const $ = (id) => fondo.querySelector("#" + id);
      const papel = fondo.querySelector(".acn-papel");
      const scroll = fondo.querySelector(".acn-scroll");
      const barra = fondo.querySelector(".acn-lectura i");
      const zonaFirma = $("acnFirma");
      const chk = $("acnAcepto");
      const btn = $("acnFirmar");
      const faltan = $("acnFaltan");
      const sigue = $("acnSigue");
      const pad = $("acnPad");
      const padCaja = $("acnPadCaja");
      let leido = false, hecho = false, desbloqueado = false;

      // ---- aparición progresiva de los bloques al hacer scroll ----
      const revs = fondo.querySelectorAll(".acn-rev");
      if ("IntersectionObserver" in window && !REDUCIDO) {
        const obs = new IntersectionObserver((es) => {
          es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("acn-vis"); obs.unobserve(e.target); } });
        }, { root: scroll, threshold: 0.08 });
        revs.forEach((r) => obs.observe(r));
      } else revs.forEach((r) => r.classList.add("acn-vis"));

      // ---- progreso de lectura ----
      function alLeer() {
        const max = scroll.scrollHeight - scroll.clientHeight;
        const p = !scroll.scrollHeight ? 0 : max <= 4 ? 1 : Math.min(1, scroll.scrollTop / max);
        barra.style.width = (p * 100).toFixed(1) + "%";
        sigue.querySelector("span").textContent = p < 0.97 ? "Sigue leyendo · " + Math.round(p * 100) + "%" : "Ir a firmar";
        if (p >= 0.97 && !desbloqueado) {
          desbloqueado = true; leido = true;
          zonaFirma.classList.remove("acn-bloqueada");
          zonaFirma.classList.add("acn-desbloqueo");
          sigue.classList.add("acn-oculta");
          ajustarPad(); actualizar();
        }
      }
      scroll.addEventListener("scroll", alLeer, { passive: true });
      sigue.addEventListener("click", () => { scroll.scrollTo({ top: scroll.scrollHeight, behavior: REDUCIDO ? "auto" : "smooth" }); });

      // ---- pad de firma ----
      const ctx = pad.getContext("2d");
      let trazos = [], actual = null, largo = 0;
      function ajustarPad() {
        const r = pad.getBoundingClientRect();
        if (!r.width) return;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        pad.width = Math.round(r.width * dpr); pad.height = Math.round(r.height * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        redibujar();
      }
      function pintarTrazo(t) {
        if (!t.length) return;
        ctx.beginPath(); ctx.moveTo(t[0].x, t[0].y);
        if (t.length === 1) { ctx.arc(t[0].x, t[0].y, 1.2, 0, 7); ctx.fillStyle = "#14213a"; ctx.fill(); return; }
        for (let i = 1; i < t.length - 1; i++) {
          const mx = (t[i].x + t[i + 1].x) / 2, my = (t[i].y + t[i + 1].y) / 2;
          ctx.quadraticCurveTo(t[i].x, t[i].y, mx, my);
        }
        ctx.lineTo(t[t.length - 1].x, t[t.length - 1].y); ctx.stroke();
      }
      function redibujar() {
        const r = pad.getBoundingClientRect();
        ctx.clearRect(0, 0, r.width, r.height);
        ctx.lineWidth = 2.6; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.strokeStyle = "#14213a";
        trazos.forEach(pintarTrazo);
      }
      function punto(e) { const r = pad.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
      pad.addEventListener("pointerdown", (e) => {
        if (!desbloqueado) return;
        e.preventDefault(); try { pad.setPointerCapture(e.pointerId); } catch (x) {}
        actual = [punto(e)]; trazos.push(actual); padCaja.classList.add("acn-firmado"); redibujar();
      });
      pad.addEventListener("pointermove", (e) => {
        if (!actual) return;
        const p = punto(e), u = actual[actual.length - 1];
        largo += Math.hypot(p.x - u.x, p.y - u.y); actual.push(p); redibujar();
      });
      const fin = () => { if (actual) { actual = null; actualizar(); } };
      pad.addEventListener("pointerup", fin); pad.addEventListener("pointercancel", fin); pad.addEventListener("pointerleave", fin);
      $("acnBorrar").addEventListener("click", () => { trazos = []; actual = null; largo = 0; padCaja.classList.remove("acn-firmado"); redibujar(); actualizar(); });
      const firmaValida = () => largo >= 70 && trazos.reduce((n, t) => n + t.length, 0) >= 8;
      window.addEventListener("resize", ajustarPad);

      // ---- estado del botón ----
      function actualizar() {
        const f = [];
        if (!leido) f.push("lee el contrato hasta el final");
        if (!chk.checked) f.push("marca que lo aceptas");
        if (!firmaValida()) f.push("dibuja tu firma");
        btn.disabled = f.length > 0 || hecho;
        faltan.textContent = f.length && leido ? "Te falta: " + f.join(", ") + "." : "";
      }
      chk.addEventListener("change", actualizar);

      // ---- cierre ----
      function cerrar(resultado) {
        if (fondo.__cerrado) return; fondo.__cerrado = true;
        document.removeEventListener("keydown", teclas, true);
        window.removeEventListener("resize", ajustarPad);
        fondo.classList.add("acn-sale");
        setTimeout(() => {
          fondo.remove(); htmlEl.style.overflow = overflowPrevio;
          if (previo && previo.focus) { try { previo.focus(); } catch (e) {} }
          resolve(resultado);
        }, REDUCIDO ? 20 : 520);
      }
      fondo.querySelector(".acn-cerrar").addEventListener("click", () => { if (!hecho) cerrar(null); });

      function exportarFirma() {
        const W = 480, H = 160, c = document.createElement("canvas"); c.width = W; c.height = H;
        c.getContext("2d").drawImage(pad, 0, 0, W, H);
        return c.toDataURL("image/png");
      }
      function sellar() {
        const sello = fondo.querySelector(".acn-sello");
        const colores = ["#d1132e", "#5bb8e8", "#f0a900", "#1b8a4a", "#14213a"];
        for (let i = 0; i < 18; i++) {
          const a = (Math.PI * 2 * i) / 18 + Math.random() * 0.3, d = 130 + Math.random() * 90, s = document.createElement("span");
          s.className = "acn-chispa";
          s.style.cssText = "--x:" + Math.cos(a) * d + "px;--y:" + Math.sin(a) * d + "px;--r:" + (Math.random() * 540 - 270) + "deg;--k:" + colores[i % colores.length];
          sello.appendChild(s);
        }
        papel.classList.add("acn-sellando");
      }
      btn.addEventListener("click", () => {
        if (btn.disabled || hecho) return;
        hecho = true; btn.disabled = true;
        const resultado = { version: VERSION, nombre, firma: exportarFirma(), firmado_at: new Date().toISOString() };
        sellar();
        setTimeout(() => cerrar(resultado), REDUCIDO ? 300 : 2000);
      });

      // ---- teclado: Escape cierra, Tab se queda dentro ----
      function teclas(e) {
        if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); if (!hecho) cerrar(null); return; }
        if (e.key !== "Tab") return;
        const f = Array.from(papel.querySelectorAll("button:not([disabled]),input,a[href],.acn-scroll")).filter((x) => x.offsetParent !== null);
        if (!f.length) return;
        const i = f.indexOf(document.activeElement);
        if (e.shiftKey && (i <= 0)) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
      }
      document.addEventListener("keydown", teclas, true);

      scroll.focus({ preventScroll: true });
      actualizar(); alLeer();
    });
  }

  window.EOFContrato = { firmar, VERSION };
})();
