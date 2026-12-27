// Doble verificación del «se puede subir» en Ver noticias (previas y crónicas en revisión).
// Script independiente: usa los globales de admin.js ya cargado y ajusta la propia etiqueta
// «Se puede subir» de la columna Estado observando la tabla #tablaArticulos.
(function () {
  "use strict";

// ---------- Doble verificación del «se puede subir» (Ver noticias) ----------
// Encima de cada PREVIA o CRÓNICA «en revisión» se cruzan dos comprobaciones:
//   1) Redactor: lo que indicó en su preferencia de fechas (faseDePreferenciaFechas).
//   2) Horario del medio: una previa se puede subir a partir de las 00:00 del día ANTES del partido;
//      una crónica, a partir de que el partido haya terminado (estado «finalizado»).
// Las noticias, los artículos de opinión y el resto de tipos NO llevan doble verificación.
// Es solo orientativa: no programa ni bloquea nada. El partido sale de /api/results (misma petición
// compartida que usa el resto del panel, renovada como mucho cada 5 min mientras haya algo que verificar).
const MINUTOS_REFRESCO_RESULTADOS_VERIF = 5;
let RESULTADOS_VERIF = {};          // id de partido -> partido
let RESULTADOS_VERIF_T = 0;         // cuándo se cargaron (ms)
let RESULTADOS_VERIF_GEN = -1;      // generación de RESULTADOS_COMPLETOS_GEN con la que se cargaron
let RESULTADOS_VERIF_OK = false;    // ¿se han podido cargar alguna vez?
let RESULTADOS_VERIF_EN_CURSO = null;

function articuloNecesitaDobleVerificacion(a) {
  return !!a && (a.tipo === "previa" || a.tipo === "cronica")
    && !a.publicado && !a.programado_para && a.estado_borrador === "terminado";
}

// Devuelve true si ha cargado datos nuevos (para que quien llama repinte la tabla).
async function cargarResultadosParaVerificacion(articles) {
  const lista = Array.isArray(articles) ? articles : [];
  if (!lista.some((a) => articuloNecesitaDobleVerificacion(a) && a.resultado_id)) return false;
  const reciente = Date.now() - RESULTADOS_VERIF_T < MINUTOS_REFRESCO_RESULTADOS_VERIF * 60000;
  if (RESULTADOS_VERIF_OK && reciente && RESULTADOS_VERIF_GEN === RESULTADOS_COMPLETOS_GEN) return false;
  if (RESULTADOS_VERIF_EN_CURSO) return RESULTADOS_VERIF_EN_CURSO;
  RESULTADOS_VERIF_EN_CURSO = (async () => {
    try {
      const gen = RESULTADOS_COMPLETOS_GEN;
      const results = await pedirResultadosCompletos();
      const mapa = {};
      results.forEach((r) => { mapa[r.id] = r; });
      RESULTADOS_VERIF = mapa;
      RESULTADOS_VERIF_T = Date.now();
      RESULTADOS_VERIF_GEN = gen;
      RESULTADOS_VERIF_OK = true;
      return true;
    } catch (err) {
      return false;
    } finally {
      RESULTADOS_VERIF_EN_CURSO = null;
    }
  })();
  return RESULTADOS_VERIF_EN_CURSO;
}

// "YYYY-MM-DD[ T]HH:MM..." -> { y, m, d, hh, mm } tal cual está guardado (hora de Madrid, sin zona).
function partesFechaPartidoVerif(valor) {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/.exec(String(valor || "").trim());
  if (!m) return null;
  return { y: +m[1], m: +m[2], d: +m[3], hh: m[4] != null ? +m[4] : null, mm: m[5] != null ? +m[5] : null };
}
const dosDigVerif = (n) => String(n).padStart(2, "0");

// Comprobación 2: horario habitual del medio. null = este tipo no lleva doble verificación.
// estado: "ok" | "espera" | "aviso" | "cargando"
function verificacionHorarioMedio(a) {
  if (!a || (a.tipo !== "previa" && a.tipo !== "cronica")) return null;
  const esPrevia = a.tipo === "previa";
  const regla = esPrevia ? "Las previas se suben desde las 00:00 del día antes del partido"
                         : "Las crónicas se suben cuando termina el partido";
  if (!a.resultado_id) {
    return { estado: "aviso", texto: "Sin partido vinculado", detalle: `${regla}, pero esta ${esPrevia ? "previa" : "crónica"} no tiene partido vinculado: no se puede comprobar.` };
  }
  const r = RESULTADOS_VERIF[a.resultado_id] || (typeof RESULTADOS_CACHE === "object" && RESULTADOS_CACHE ? RESULTADOS_CACHE[a.resultado_id] : null);
  if (!r) {
    return RESULTADOS_VERIF_OK
      ? { estado: "aviso", texto: "Partido no encontrado", detalle: `${regla}. No se encuentra el partido vinculado.` }
      : { estado: "cargando", texto: "Comprobando horario…", detalle: `${regla}.` };
  }
  if (r.estado === "anulado") {
    return { estado: "aviso", texto: "Partido anulado", detalle: `${regla}. El partido consta como anulado: no hay horario que comprobar.` };
  }
  const fechaBase = (r.estado === "retrasado") ? r.fecha_partido_retrasado : r.fecha_partido;
  const f = partesFechaPartidoVerif(fechaBase);
  if (r.estado === "retrasado" && !f) {
    return { estado: "aviso", texto: "Partido aplazado sin fecha", detalle: `${regla}. El partido está aplazado y aún no tiene nueva fecha.` };
  }
  const ahora = ahoraMadridEscalaFechaPartido();
  if (esPrevia) {
    if (!f) return { estado: "aviso", texto: "Partido sin fecha", detalle: `${regla}, pero el partido no tiene fecha.` };
    if (r.estado === "finalizado") {
      return { estado: "aviso", texto: "El partido ya terminó", detalle: `${regla}. El partido ya se jugó: la previa llega tarde.` };
    }
    const desde = Date.UTC(f.y, f.m - 1, f.d - 1, 0, 0, 0);
    const dd = new Date(desde);
    const etqDesde = `00:00 del ${dosDigVerif(dd.getUTCDate())}/${dosDigVerif(dd.getUTCMonth() + 1)}`;
    return ahora >= desde
      ? { estado: "ok", texto: `Ya toca (desde ${etqDesde})`, detalle: `${regla}: desde las ${etqDesde} (día antes del partido, hora de Madrid).` }
      : { estado: "espera", texto: `No antes de las ${etqDesde}`, detalle: `${regla}: hasta las ${etqDesde} (hora de Madrid) todavía no toca.` };
  }
  // Crónica
  if (r.estado === "finalizado") {
    return { estado: "ok", texto: "Partido terminado", detalle: `${regla}: el partido ya consta como finalizado.` };
  }
  if (r.estado === "en_juego") {
    return { estado: "espera", texto: "Partido en juego", detalle: `${regla}: el partido sigue en juego.` };
  }
  if (f && f.hh != null) {
    const ini = Date.UTC(f.y, f.m - 1, f.d, f.hh, f.mm, 0);
    // Pasado el cierre automático (90+15) el partido debería constar ya como finalizado.
    if (ahora > ini + 105 * 60000) {
      return { estado: "aviso", texto: "No consta como finalizado", detalle: `${regla}. Ya debería haber terminado, pero el partido no consta como finalizado: confirma el resultado.` };
    }
    return { estado: "espera", texto: `Empieza ${dosDigVerif(f.d)}/${dosDigVerif(f.m)} ${dosDigVerif(f.hh)}:${dosDigVerif(f.mm)}`, detalle: `${regla}: el partido aún no ha terminado.` };
  }
  return { estado: "espera", texto: "Partido sin jugar", detalle: `${regla}: el partido aún no ha terminado.` };
}

// Comprobación 1: lo que marcó el redactor, en el mismo formato.
function verificacionRedactor(a) {
  const fase = faseDePreferenciaFechas(a);
  if (fase === "disponible") return { estado: "ok", texto: "Se puede subir", detalle: "Según las fechas que indicó el redactor, ya se puede subir." };
  if (fase === "pendiente") return { estado: "espera", texto: "Aún no se puede subir", detalle: "Según las fechas que indicó el redactor, todavía no toca." };
  if (fase === "caducada") return { estado: "aviso", texto: "Fecha caducada", detalle: "Ya pasó la fecha límite que indicó el redactor." };
  return { estado: "neutro", texto: "Sin fechas indicadas", detalle: "El redactor no indicó fechas de preferencia." };
}

// Resultado único para la etiqueta: «Se puede subir» solo si se cumplen LAS DOS comprobaciones
// (redactor y horario del medio). Si falla una, «Aún no se puede subir». null = no aplica / cargando.
// Devuelve también el desglose (para el hover): qué comprobación cumple, cuál no y cuál no afecta
// (sin fechas del redactor = esa comprobación no restringe nada).
function resultadoEtiquetaSubir(a) {
  if (!articuloNecesitaDobleVerificacion(a)) return null;
  const horario = verificacionHorarioMedio(a);
  if (!horario || horario.estado === "cargando") return null;
  const redactor = verificacionRedactor(a);
  const cumple = (p) => p.estado === "ok" || p.estado === "neutro"; // sin fechas del redactor = sin restricción
  const ok = cumple(redactor) && cumple(horario);
  const detalle = `Redactor: ${redactor.texto}. Horario del medio: ${horario.texto}. Solo orientativo, no programa ni bloquea nada.`;
  return { ok, detalle, redactor, horario, redactorNoAfecta: redactor.estado === "neutro" };
}

  // ---------- Hover «doble verificación» (marcas ✓/✕ + tarjeta con el desglose) ----------
  const esc = (t) => String(t == null ? "" : t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const SVG_OK = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.6 8.6l2.9 2.9 6-7"/></svg>';
  const SVG_NO = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4.6 4.6l6.8 6.8M11.4 4.6l-6.8 6.8"/></svg>';
  const cuenta = (p) => p.estado === "ok" || p.estado === "neutro";
  const marca = (p) => `<i class="dv-m ${p.estado === "ok" || p.estado === "neutro" ? "ok" : p.estado}">${cuenta(p) ? SVG_OK : SVG_NO}</i>`;

  // Una línea por comprobación: ✓/✕ + nombre + estado corto. El redactor sin fechas se marca como «no afecta».
  function filaHTML(titulo, p, noAfecta) {
    const bien = cuenta(p);
    const estado = noAfecta ? "Sin fechas · no afecta" : p.texto;
    return `<div class="dv-fila ${bien ? "ok" : p.estado}">
      <span class="dv-fila-ico">${bien ? SVG_OK : SVG_NO}</span>
      <div class="dv-fila-txt"><b>${esc(titulo)}</b><span>${esc(estado)}</span></div>
    </div>`;
  }

  function popoverHTML(res) {
    return `<div class="dv-cab ${res.ok ? "ok" : "no"}">${res.ok ? "Se puede subir" : "Aún no se puede subir"}</div>
      ${filaHTML("Redactor", res.redactor, res.redactorNoAfecta)}
      ${filaHTML("Horario del medio", res.horario, false)}
      <p class="dv-pie">Deben cumplirse las dos. Solo orientativo.</p>`;
  }

  let popEl = null; let badgeAbierto = null;
  function pop() {
    if (!popEl) {
      popEl = document.createElement("div");
      popEl.id = "dvPop"; popEl.className = "dv-pop"; popEl.setAttribute("role", "tooltip");
      document.body.appendChild(popEl);
    }
    return popEl;
  }
  function ocultar() {
    if (popEl) popEl.classList.remove("visible");
    badgeAbierto = null;
  }
  function mostrar(badge) {
    if (typeof ARTICULOS_CACHE === "undefined") return;
    const btnFila = badge.closest("tr") && badge.closest("tr").querySelector("[data-accion][data-id]");
    const a = btnFila ? ARTICULOS_CACHE[btnFila.dataset.id] : null;
    const res = a ? resultadoEtiquetaSubir(a) : null;
    if (!res) return;
    const el = pop();
    el.innerHTML = popoverHTML(res);
    el.classList.remove("visible");
    el.style.left = "0px"; el.style.top = "0px";
    const r = badge.getBoundingClientRect();
    const W = el.offsetWidth, H = el.offsetHeight, m = 12;
    const left = Math.max(m, Math.min(r.left + r.width / 2 - W / 2, window.innerWidth - W - m));
    let top = r.bottom + 10, arriba = false;
    if (top + H > window.innerHeight - m && r.top - 10 - H > m) { top = r.top - 10 - H; arriba = true; }
    el.style.left = left + "px"; el.style.top = top + "px";
    el.dataset.lado = arriba ? "arriba" : "abajo";
    el.style.setProperty("--dv-flecha-x", Math.max(18, Math.min(W - 18, r.left + r.width / 2 - left)) + "px");
    badgeAbierto = badge;
    requestAnimationFrame(() => el.classList.add("visible"));
  }
  function enlazarHover(tabla) {
    const deBadge = (e) => (e.target.closest ? e.target.closest('td[data-label="Estado"] .badge-preferencia-fechas') : null);
    tabla.addEventListener("mouseover", (e) => { const b = deBadge(e); if (b && b !== badgeAbierto) mostrar(b); });
    tabla.addEventListener("mouseout", (e) => { const b = deBadge(e); if (b && !b.contains(e.relatedTarget)) ocultar(); });
    tabla.addEventListener("focusin", (e) => { const b = deBadge(e); if (b) mostrar(b); });
    tabla.addEventListener("focusout", (e) => { if (deBadge(e)) ocultar(); });
    // Táctil: un toque abre, otro toque (o tocar fuera) cierra.
    tabla.addEventListener("click", (e) => { const b = deBadge(e); if (!b) return; if (badgeAbierto === b && popEl && popEl.classList.contains("visible") && e.detail !== 0 && matchMedia("(hover: none)").matches) ocultar(); else mostrar(b); });
    document.addEventListener("click", (e) => { if (!e.target.closest || !e.target.closest('.badge-preferencia-fechas')) ocultar(); });
    window.addEventListener("scroll", ocultar, true);
    window.addEventListener("resize", ocultar);
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") ocultar(); });
  }

  function pintarFranjas() {
    const tabla = document.getElementById("tablaArticulos");
    if (!tabla || typeof ARTICULOS_CACHE === "undefined") return;
    tabla.querySelectorAll("tbody tr").forEach((tr) => {
      const celda = tr.querySelector('td[data-label="Estado"] .celda-estado-noticia');
      const btn = tr.querySelector("[data-accion][data-id]");
      if (!celda || !btn) return;
      const a = ARTICULOS_CACHE[btn.dataset.id];
      const res = a ? resultadoEtiquetaSubir(a) : null;
      if (!res) return;
      const clase = res.ok ? "fase-disponible" : "fase-pendiente";
      const texto = res.ok ? "Se puede subir" : "Aún no se puede subir";
      let badge = celda.querySelector(".badge-preferencia-fechas");
      if (!badge) {
        badge = document.createElement("span");
        badge.innerHTML = '<span class="punto-fase"></span>';
        const estado = celda.querySelector(".badge-estado");
        if (estado) estado.insertAdjacentElement("afterend", badge); else celda.appendChild(badge);
      }
      // Por si quedaran restos de una versión anterior (marcas ✓/✕ dentro de la etiqueta): se vuelve al formato original.
      if (badge.querySelector(".dv-marcas, .dv-txt")) badge.innerHTML = '<span class="punto-fase"></span>';
      const claseFinal = `badge-preferencia-fechas ${clase}`;
      if (badge.className !== claseFinal) badge.className = claseFinal;
      // Solo se quita el tooltip nativo (title): el hover propio lo sustituye. La etiqueta no cambia en nada más.
      if (badge.hasAttribute("title")) badge.removeAttribute("title");
      const nodoTxt = badge.lastChild;
      if (!nodoTxt || nodoTxt.nodeType !== 3) { badge.appendChild(document.createTextNode(texto)); }
      else if (nodoTxt.textContent.trim() !== texto) nodoTxt.textContent = texto;
    });
  }
  let pendiente = false;
  function programar() {
    if (pendiente) return;
    pendiente = true;
    requestAnimationFrame(() => { pendiente = false; try { pintarFranjas(); } catch (e) { console.error("[doble-verificacion]", e); } });
  }
  function iniciar() {
    const tabla = document.getElementById("tablaArticulos");
    if (!tabla) return;
    enlazarHover(tabla);
    new MutationObserver((muts) => {
      programar();
      if (typeof ARTICULOS_LISTA_COMPLETA !== "undefined") {
        cargarResultadosParaVerificacion(ARTICULOS_LISTA_COMPLETA).then((nuevos) => { if (nuevos) programar(); });
      }
    }).observe(tabla, { childList: true, subtree: true });
    programar();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", iniciar); else iniciar();
})();
