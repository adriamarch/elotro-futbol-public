// ---------- Pop-up promocional: camiseta oficial con 5 % de descuento ----------
// Campaña temporal de DOS SEMANAS (del 9 al 23 de diciembre de 2026, ambos incluidos, hora de Madrid).
//   · Solo para redactores de Nivel 3 o 4 y fotógrafos de Nivel F2 (política de descuentos de la tienda).
//     OJO: el servidor (descuentoTiendaDeUsuario en worker/src/index.js) debe dar el 5 % a esos mismos niveles.
//     Los admin NO lo reciben, así que no se les enseña un descuento que no tendrían.
//   · Sale tras 1 minuto de uso REAL del panel (cuenta solo con la pestaña visible).
//   · Como mucho una vez al día. Si la persona pulsa «Ver la camiseta» o «No me interesa», no vuelve a salir.
//   · Lee el catálogo real (/api/tienda/productos): el producto es el activo cuyo nombre contiene «camiseta»,
//     y el precio que se enseña ya trae el descuento del servidor. Si no hay camiseta activa, no sale nada.
// Solo frontend: no hay endpoint nuevo. Depende de globales de admin.js: USER, apiFetch, eofIrASeccion.
(function () {
  "use strict";
  if (typeof USER === "undefined" || !USER) return;

  // ---------- Configuración de la campaña ----------
  const DESDE = "2026-12-09";            // primer día (incluido)
  const HASTA = "2026-12-23";            // último día (incluido): 15 días contando el de hoy
  const ESPERA_MS = 60 * 1000;           // 1 minuto dentro del panel
  const REINTENTO_MS = 15 * 1000;        // si hay otro aviso delante, se vuelve a intentar
  const CLAVE = "eof_promo_camiseta_2026_12";
  const IMG_RESPALDO = "/img/promo-camiseta.jpg"; // foto oficial de la tienda, propia del sitio (no depende de el almacén de fotos)

  const $ = (sel, el) => (el || document).querySelector(sel);
  const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  function hoyMadrid() {
    try { return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date()); }
    catch { return new Date().toISOString().slice(0, 10); }
  }
  const enCampana = () => { const h = hoyMadrid(); return h >= DESDE && h <= HASTA; };

  // Política de la tienda: redactores de Nivel 3 (Maestro) o 4 (Experto) y fotógrafos de Nivel F2 (referencia).
  const NIVEL_MIN_REDACTOR = 3;
  const NIVEL_MIN_FOTOGRAFO = 2;
  function tieneDescuento() {
    const nivel = Number(USER.nivel) || 1;
    if (USER.rol === "fotografo") return nivel >= NIVEL_MIN_FOTOGRAFO;
    if (USER.rol === "redactor") return nivel >= NIVEL_MIN_REDACTOR;
    return false;
  }

  // ---------- Estado guardado (por persona) ----------
  function leer() {
    try { return JSON.parse(localStorage.getItem(`${CLAVE}:${USER.id}`) || "{}") || {}; } catch { return {}; }
  }
  function guardar(cambios) {
    try { localStorage.setItem(`${CLAVE}:${USER.id}`, JSON.stringify({ ...leer(), ...cambios })); } catch { /* nada */ }
  }
  const yaNoDebeSalir = () => { const e = leer(); return !!e.cerrada || e.dia === hoyMadrid(); };

  const debeSalir = tieneDescuento() && enCampana() && !yaNoDebeSalir();

  // ---------- Producto ----------
  const eur = (c) => (c / 100).toLocaleString("es-ES", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " €";
  const urlSegura = (u) => (typeof u === "string" && /^(https:\/\/|\/)/.test(u) ? u : "");

  async function buscarCamiseta() {
    const r = await apiFetch("/api/tienda/productos");
    const lista = (r && Array.isArray(r.productos)) ? r.productos : [];
    return lista.find((p) => /camiseta/i.test(p.nombre || "") && p.disponibles !== 0) || null;
  }

  // ---------- Dibujo ----------
  const ICO_CERRAR = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>';
  const ICO_CAMISETA = '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M22 8 6 16l5 14 8-3v29h26V27l8 3 5-14-16-8c-1 5-5 8-10 8s-9-3-10-8Z" fill="currentColor"/></svg>';

  function imagenDe(p) {
    const cand = [p.imagen_url, ...(Array.isArray(p.imagenes) ? p.imagenes.map((i) => (i && i.url) || i) : [])];
    for (const c of cand) { const u = urlSegura(c); if (u) return u; }
    return IMG_RESPALDO;
  }

  // Cuenta atrás REAL hasta el final de la campaña (último día a las 23:59:59, hora de Madrid; en diciembre es UTC+1).
  const FIN_MS = new Date(`${HASTA}T23:59:59+01:00`).getTime();
  function restante() {
    let t = Math.max(0, Math.floor((FIN_MS - Date.now()) / 1000));
    const d = Math.floor(t / 86400); t -= d * 86400;
    const h = Math.floor(t / 3600); t -= h * 3600;
    const m = Math.floor(t / 60);
    return { d, h, m, s: t - m * 60 };
  }
  const dos = (n) => String(n).padStart(2, "0");
  function fechaFin() {
    try { return new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "long", timeZone: "Europe/Madrid" }).format(new Date(`${HASTA}T12:00:00+01:00`)); }
    catch { return HASTA; }
  }

  function crear(p) {
    const pct = Number(p.descuento_pct) || 5;
    const tieneRebaja = p.precio_original_centimos && p.precio_original_centimos > p.precio_centimos;
    const ahorro = tieneRebaja ? p.precio_original_centimos - p.precio_centimos : 0;
    const img = imagenDe(p);
    // Solo se avisa de poco stock si el catálogo lo dice de verdad.
    const quedan = Number(p.disponibles);
    const pocoStock = Number.isFinite(quedan) && quedan > 0 && quedan <= 20 ? quedan : 0;
    const t = restante();
    const el = document.createElement("div");
    el.id = "promoCamiseta";
    el.className = "pc";
    el.setAttribute("role", "dialog");
    el.setAttribute("aria-modal", "true");
    el.setAttribute("aria-labelledby", "pcTitulo");
    el.setAttribute("aria-describedby", "pcTexto");
    el.tabIndex = -1;
    el.innerHTML = `
      <div class="pc-tarjeta">
        <div class="pc-cinta"><span class="pc-punto" aria-hidden="true"></span>Oferta exclusiva del equipo · hasta el ${esc(fechaFin())}</div>
        <button type="button" class="pc-cerrar" data-pc="luego" aria-label="Cerrar">${ICO_CERRAR}</button>
        <div class="pc-visual">
          <span class="pc-rayos" aria-hidden="true"></span>
          <span class="pc-chispa pc-c1" aria-hidden="true"></span><span class="pc-chispa pc-c2" aria-hidden="true"></span>
          <span class="pc-chispa pc-c3" aria-hidden="true"></span><span class="pc-chispa pc-c4" aria-hidden="true"></span>
          <span class="pc-chispa pc-c5" aria-hidden="true"></span>
          ${img ? `<img src="${esc(img)}" alt="${esc(p.nombre)}" loading="eager" decoding="async">` : `<div class="pc-visual-ico">${ICO_CAMISETA}</div>`}
          <span class="pc-sello" aria-label="${pct} por ciento de descuento"><b>−${pct}%</b><i>solo para ti</i></span>
          ${pocoStock ? `<span class="pc-stock">Últimas ${pocoStock} ud.</span>` : ""}
        </div>
        <div class="pc-cuerpo">
          <h2 class="pc-titulo" id="pcTitulo">Ya la lleva el equipo en el campo.<br><em>Ahora te toca a ti.</em></h2>
          <p class="pc-texto" id="pcTexto">Has llegado a un nivel en el que la <strong>${esc(p.nombre)}</strong> es más barata para ti. No es para todo el mundo: es el premio de quien ya se ha ganado un sitio en la redacción. Y se acaba.</p>
          <div class="pc-cuenta" role="timer" aria-label="Tiempo que queda de oferta">
            <p class="pc-cuenta-t">Se acaba en</p>
            <div class="pc-reloj">
              <div><b data-pc-t="d">${dos(t.d)}</b><span>días</span></div><div><b data-pc-t="h">${dos(t.h)}</b><span>horas</span></div>
              <div><b data-pc-t="m">${dos(t.m)}</b><span>min</span></div><div><b data-pc-t="s">${dos(t.s)}</b><span>seg</span></div>
            </div>
          </div>
          <div class="pc-precio">
            ${tieneRebaja ? `<span class="pc-antes">${eur(p.precio_original_centimos)}</span>` : ""}
            <span class="pc-ahora">${eur(p.precio_centimos)}</span>
            ${ahorro ? `<span class="pc-ahorro">Ahorras ${eur(ahorro)}</span>` : ""}
          </div>
          <div class="pc-botones">
            <button type="button" class="pc-btn pc-btn-prim" data-pc="ver"><span>Quiero mi camiseta con −${pct} %</span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg></button>
            <button type="button" class="pc-btn pc-btn-sec" data-pc="nunca">No me interesa, no volver a mostrar</button>
          </div>
          <p class="pc-nota">Descuento automático: sin códigos, el precio ya lo incluye.</p>
        </div>
      </div>`;
    return el;
  }

  // ---------- Abrir / cerrar ----------
  let abierta = false;

  function mostrar(p) {
    if (abierta) return;
    abierta = true;
    guardar({ dia: hoyMadrid() }); // una vez al día como máximo
    const previo = document.activeElement;
    const el = crear(p);
    document.body.appendChild(el);
    requestAnimationFrame(() => el.classList.add("pc-visible"));
    // Si la foto del catálogo no carga (p. ej. un 401 de el almacén de fotos) se usa la foto propia del sitio;
    // si tampoco carga, el dibujo de la camiseta, nunca una imagen rota.
    const foto = $(".pc-visual img", el);
    if (foto) foto.addEventListener("error", () => {
      if (!foto.src.endsWith(IMG_RESPALDO)) { foto.src = IMG_RESPALDO; return; }
      const ico = document.createElement("div");
      ico.className = "pc-visual-ico";
      ico.innerHTML = ICO_CAMISETA;
      foto.parentNode.replaceChild(ico, foto);
    });
    const primario = $(".pc-btn-prim", el);
    if (primario) primario.focus({ preventScroll: true });

    // Cuenta atrás en vivo (se para al cerrar). El último día se vuelve roja y pulsa.
    const celdas = {};
    el.querySelectorAll("[data-pc-t]").forEach((n) => { celdas[n.dataset.pcT] = n; });
    const tic = () => {
      const t = restante();
      for (const k of ["d", "h", "m", "s"]) if (celdas[k]) celdas[k].textContent = dos(t[k]);
      el.classList.toggle("pc-urgente", t.d === 0);
    };
    tic();
    const reloj = setInterval(tic, 1000);

    const cerrar = (permanente) => {
      if (permanente) guardar({ cerrada: true });
      clearInterval(reloj);
      document.removeEventListener("keydown", teclas, true);
      el.classList.remove("pc-visible");
      setTimeout(() => el.remove(), 220);
      abierta = false;
      try { if (previo && previo.focus) previo.focus({ preventScroll: true }); } catch { /* nada */ }
    };
    function teclas(e) {
      if (e.key === "Escape") { e.preventDefault(); cerrar(false); return; }
      if (e.key !== "Tab") return;
      const foco = [...el.querySelectorAll("button")];
      if (!foco.length) return;
      const i = foco.indexOf(document.activeElement);
      if (e.shiftKey && i <= 0) { e.preventDefault(); foco[foco.length - 1].focus(); }
      else if (!e.shiftKey && (i === foco.length - 1 || i === -1)) { e.preventDefault(); foco[0].focus(); }
    }
    document.addEventListener("keydown", teclas, true);
    el.addEventListener("click", (e) => {
      if (e.target === el) { cerrar(false); return; }
      const b = e.target.closest("[data-pc]");
      if (!b) return;
      const a = b.dataset.pc;
      if (a === "ver") {
        cerrar(true);
        try {
          const q = new URLSearchParams({ producto: String(p.id) });
          if (typeof eofIrASeccion === "function") eofIrASeccion("tienda.tiendaCatalogo", q);
        } catch { /* nada */ }
      } else if (a === "nunca") cerrar(true);
      else cerrar(false);
    });
  }

  // ---------- Disparo: 1 minuto de uso real ----------
  // ¿Hay otro aviso/modal delante? Entonces esperamos a que se cierre para no apilar pop-ups.
  function hayOtroAvisoAbierto() {
    return !!document.querySelector(
      '#rachaCelebracion, .eof-modal-overlay, .eof-modal, [role="dialog"][aria-modal="true"]:not(#promoCamiseta)'
    );
  }

  let producto = null;
  let intentando = false;
  async function intentar() {
    if (intentando || abierta) return;
    intentando = true;
    try {
      if (!enCampana() || yaNoDebeSalir()) return;            // la campaña pudo acabar con el panel abierto
      if (hayOtroAvisoAbierto() || document.hidden) { setTimeout(intentar, REINTENTO_MS); return; }
      if (!producto) producto = await buscarCamiseta();
      if (!producto) return;                                  // sin camiseta activa en la tienda: no se promociona nada
      if (hayOtroAvisoAbierto() || document.hidden) { setTimeout(intentar, REINTENTO_MS); return; }
      mostrar(producto);
    } catch { /* sin red o sin sesión: no se molesta a nadie */ }
    finally { intentando = false; }
  }

  // Cuenta solo el tiempo con la pestaña visible (1 s por tick).
  let acumulado = 0;
  if (debeSalir) {
    const reloj = setInterval(() => {
      if (document.hidden) return;
      acumulado += 1000;
      if (acumulado >= ESPERA_MS) { clearInterval(reloj); intentar(); }
    }, 1000);
  }

  // Utilidad de pruebas (disponible para cualquier cuenta, también Responsables):
  //   EOF_PROMO_CAMISETA.probar()    -> la abre ya, ignorando fechas, límite diario y nivel.
  //   EOF_PROMO_CAMISETA.reiniciar() -> borra lo guardado de tu usuario (vuelve a salir sola si eres elegible).
  // Si tu cuenta no tiene descuento real (Responsables), la vista previa simula el 5 % solo en pantalla.
  window.EOF_PROMO_CAMISETA = {
    probar: async () => {
      const real = producto || (producto = await buscarCamiseta());
      if (!real) return false;
      let p = real;
      if (!p.precio_original_centimos) {
        p = { ...real, precio_original_centimos: real.precio_centimos, precio_centimos: Math.round(real.precio_centimos * 0.95), descuento_pct: 5 };
      }
      abierta = false;
      mostrar(p);
      return true;
    },
    reiniciar: () => { try { localStorage.removeItem(`${CLAVE}:${USER.id}`); } catch { /* nada */ } },
  };
})();
