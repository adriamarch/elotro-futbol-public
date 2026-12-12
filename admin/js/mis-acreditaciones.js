// ---------- Mis acreditaciones (todos los colaboradores) ----------
// Cada colaborador ve aquí TODAS las acreditaciones que ha pedido con su cuenta, con su estado:
//   pendiente (recibida, el equipo la revisa) · solicitada (pedida al club, a la espera de su respuesta)
//   · aprobada · rechazada · cancelada (partido suspendido o ya no va).
// Solo lectura. Datos: GET /api/me/acreditaciones (solo las de la propia persona, sin notas internas).
// Se actualiza sola mientras la pestaña está abierta. Depende de globales de admin.js: USER y apiFetch.
(function () {
  "use strict";
  if (typeof USER === "undefined" || !USER) return;
  const panel = document.getElementById("panel-misAcreditaciones");
  const tab = document.getElementById("tabMisAcreditaciones");
  if (!panel) return;

  const esc = (t) => String(t == null ? "" : t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const ESTADOS = {
    pendiente:  { et: "Pendiente", pl: "Pendientes",  desc: "Recibida: el equipo la está revisando." },
    solicitada: { et: "Solicitada", pl: "Solicitadas", desc: "Pedida al club. Esperando su respuesta." },
    aprobada:   { et: "Aprobada", pl: "Aprobadas",   desc: "Concedida. Revisa tu correo: ahí van las indicaciones para recogerla." },
    rechazada:  { et: "Rechazada", pl: "Rechazadas",  desc: "No ha podido ser. La decisión final es siempre del club." },
    cancelada:  { et: "Cancelada", pl: "Canceladas",  desc: "Cancelada (partido suspendido o ya no vas)." },
  };
  const ORDEN_ESTADOS = ["pendiente", "solicitada", "aprobada", "rechazada", "cancelada"];
  const REFRESCO_MS = 60000;

  let datos = null;       // { acreditaciones, resumen }
  let filtro = "";        // "" = todas
  let cargando = false;
  let error = "";
  let temporizador = null;

  const IC = {
    pendiente:  '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    solicitada: '<path d="M22 2 11 13"/><path d="M22 2 15 22l-4-9-9-4z"/>',
    aprobada:   '<circle cx="12" cy="12" r="9"/><path d="m8 12.5 2.8 2.8L16 9.5"/>',
    rechazada:  '<circle cx="12" cy="12" r="9"/><path d="m9 9 6 6M15 9l-6 6"/>',
    cancelada:  '<circle cx="12" cy="12" r="9"/><path d="M5.6 5.6l12.8 12.8"/>',
    todas:      '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 9h10M7 13h6"/>',
    cal:        '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 11h18"/>',
    foto:       '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
    plus:       '<path d="M12 5v14M5 12h14"/>',
    recargar:   '<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/>',
  };
  const svg = (k, cls) => '<svg class="' + (cls || "misacr-ic") + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (IC[k] || "") + '</svg>';

  // "2026-12-13" -> "13/12/2026"; "2026-12-10 18:30:00" -> "10/12/2026"
  function fecha(f) {
    const m = String(f || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
    return m ? m[3] + "/" + m[2] + "/" + m[1] : "";
  }
  const activo = () => panel.classList.contains("activo") && !document.hidden;

  // Días que faltan para el partido (null si no hay fecha). 0 = hoy, negativo = ya jugado.
  function diasHasta(f) {
    const m = String(f || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return null;
    const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
    return Math.round((new Date(+m[1], +m[2] - 1, +m[3]) - hoy) / 86400000);
  }
  function chipPartido(a) {
    const d = diasHasta(a.fecha_partido);
    if (d === null || a.estado === "rechazada" || a.estado === "cancelada") return "";
    let txt, cl = "";
    if (d < 0) { txt = "Partido jugado"; cl = " pasado"; }
    else if (d === 0) { txt = "Hoy"; cl = " urgente"; }
    else if (d === 1) { txt = "Mañana"; cl = " urgente"; }
    else { txt = "En " + d + " días"; if (d <= 3) cl = " urgente"; }
    return '<span class="misacr-chip' + cl + '">' + svg("cal") + esc(txt) + '</span>';
  }

  // Línea de progreso: Recibida → Pedida al club → Respuesta del club
  function progreso(estado) {
    const fin = { aprobada: "Aprobada", rechazada: "Rechazada", cancelada: "Cancelada" }[estado] || "Respuesta del club";
    const nivel = { pendiente: 1, solicitada: 2, aprobada: 3, rechazada: 3, cancelada: 3 }[estado] || 1;
    const pasos = ["Recibida", "Pedida al club", fin];
    return '<ol class="misacr-pasos" aria-label="Progreso">' + pasos.map((t, i) => {
      const n = i + 1;
      const c = n < nivel ? "hecho" : (n === nivel ? (n === 3 ? "final" : "actual") : "");
      return '<li class="' + c + '"><span class="misacr-punto"></span><span class="misacr-paso-t">' + esc(t) + '</span></li>';
    }).join("") + '</ol>';
  }

  function escudo(a) {
    const url = typeof escudoUrlAdmin === "function" ? escudoUrlAdmin(a.equipo, "") : "";
    const ini = String(a.equipo || "?").trim().charAt(0).toUpperCase();
    return '<span class="misacr-escudo"><span class="misacr-ini">' + esc(ini) + '</span>' +
      (url ? '<img src="' + esc(url) + '" alt="" loading="lazy" onerror="this.remove()">' : "") + '</span>';
  }

  function tarjeta(a, i) {
    const e = ESTADOS[a.estado] || ESTADOS.pendiente;
    const filas = [];
    if (a.jornada_partido) filas.push(["cal", "Partido", a.jornada_partido]);
    if (a.fecha_partido) filas.push(["cal", "Fecha del partido", fecha(a.fecha_partido)]);
    if (a.tipo_acreditacion) filas.push(["foto", "Acreditación", a.tipo_acreditacion]);
    if (a.tipo_evento) filas.push(["cal", "Evento", a.tipo_evento]);
    const hitos = [];
    if (a.creada) hitos.push("Pedida el " + fecha(a.creada));
    if (a.solicitada && a.estado !== "pendiente") hitos.push("Enviada al club el " + fecha(a.solicitada));
    if (a.resuelta && (a.estado === "aprobada" || a.estado === "rechazada")) hitos.push((a.estado === "aprobada" ? "Aprobada" : "Rechazada") + " el " + fecha(a.resuelta));
    return '<article class="misacr-item est-' + esc(a.estado) + '" style="animation-delay:' + Math.min(i, 8) * 45 + 'ms">' +
      '<div class="misacr-cab">' + escudo(a) +
      '<div class="misacr-cab-txt"><h3 class="misacr-equipo">' + esc(a.equipo || "Sin equipo") + '</h3>' +
      (a.jornada_partido ? '<p class="misacr-partido">' + esc(a.jornada_partido) + '</p>' : "") + '</div>' +
      '<div class="misacr-cab-der"><span class="misacr-estado misacr-estado-' + esc(a.estado) + '">' + svg(a.estado, "misacr-ic-mini") + esc(e.et) + '</span>' + chipPartido(a) + '</div></div>' +
      progreso(a.estado) +
      '<p class="misacr-desc">' + esc(e.desc) + '</p>' +
      (filas.length ? '<dl class="misacr-datos">' + filas.filter((f) => f[1] !== "Partido").map((f) => '<div><dt>' + esc(f[1]) + '</dt><dd>' + esc(f[2]) + '</dd></div>').join("") + '</dl>' : "") +
      (hitos.length ? '<p class="misacr-hitos">' + hitos.map(esc).join(" · ") + '</p>' : "") +
      '</article>';
  }

  function pintar() {
    const lista = (datos && datos.acreditaciones) || [];
    const r = (datos && datos.resumen) || {};
    let html = '<div class="misacr-raiz">' +
      '<header class="misacr-hero"><div class="misacr-hero-txt"><span class="misacr-hero-ic">' + svg("todas", "misacr-ic-hero") + '</span><div>' +
      '<h2 class="misacr-titulo">Mis acreditaciones</h2>' +
      '<p class="misacr-sub">Todas las que has pedido y cómo van. Se actualiza sola.</p></div></div>' +
      '<div class="misacr-acciones">' +
      '<button type="button" class="misacr-btn misacr-btn-sec" data-misacr="recargar"' + (cargando ? " disabled" : "") + '>' + svg("recargar", "misacr-ic-btn" + (cargando ? " gira" : "")) + (cargando ? "Actualizando…" : "Actualizar") + '</button>' +
      '<button type="button" class="misacr-btn" data-misacr="nueva">' + svg("plus", "misacr-ic-btn") + 'Pedir una acreditación</button></div></header>';

    if (error && !datos) {
      html += '<p class="misacr-vacio misacr-error">' + esc(error) + ' <button type="button" class="misacr-enlace" data-misacr="recargar">Reintentar</button></p></div>';
      panel.innerHTML = html; return;
    }
    if (!datos) { panel.innerHTML = html + '<p class="misacr-vacio">Cargando tus acreditaciones…</p></div>'; return; }

    if (error) html += '<p class="misacr-aviso">No se ha podido actualizar (' + esc(error) + '). Se muestra lo último que se cargó.</p>';
    if (datos.migracion_pendiente) html += '<p class="misacr-aviso">Falta aplicar la migración <code>migracion_acreditaciones_v4.sql</code> para enlazar tus solicitudes con tu cuenta.</p>';

    if (!lista.length) {
      html += '<div class="misacr-vacio">' + svg('todas','misacr-ic-vacio') + '<strong>Todavía no has pedido ninguna acreditación</strong><span>Cuando pidas una con esta cuenta aparecerá aquí, con su estado.</span></div></div>';
      panel.innerHTML = html; return;
    }

    const stat = (k, n, et) => '<button type="button" class="misacr-stat est-' + (k || "todas") + (filtro === k ? " activo" : "") + '" data-misacr-filtro="' + k + '"' + (n ? "" : " data-vacio") + '>' +
      svg(k || "todas", "misacr-stat-ic") + '<span class="misacr-num">' + n + '</span><span class="misacr-et">' + et + '</span></button>';
    html += '<div class="misacr-resumen" role="group" aria-label="Filtrar por estado">' +
      stat("", r.total || lista.length, "Todas") + ORDEN_ESTADOS.map((k) => stat(k, r[k] || 0, ESTADOS[k].pl)).join("") + '</div>';

    const visibles = filtro ? lista.filter((a) => a.estado === filtro) : lista;
    html += visibles.length
      ? '<div class="misacr-lista">' + visibles.map(tarjeta).join("") + '</div>'
      : '<p class="misacr-vacio">No tienes acreditaciones en este estado.</p>';
    html += '<p class="misacr-pie">La acreditación solo es definitiva cuando la concede el club organizador. Cuando haya novedades también te avisamos por correo.</p></div>';
    panel.innerHTML = html;
  }

  async function cargar(silencioso) {
    if (cargando) return;
    cargando = true;
    if (!silencioso || !datos) pintar();
    try {
      // apiFetch del panel devuelve el JSON ya leído y lanza un Error (con mensaje y .status) si el servidor falla.
      const d = await apiFetch("/api/me/acreditaciones");
      if (!d || !Array.isArray(d.acreditaciones)) throw new Error("el servidor no ha devuelto la lista (¿sesión o conexión?)");
      datos = d;
      error = "";
    } catch (err) {
      error = err && err.status === 404
        ? "el servidor aún no tiene esta función: falta desplegar el Worker"
        : ((err && err.message) || "error de red");
    } finally {
      cargando = false;
      pintar();
    }
  }

  function programar() {
    clearInterval(temporizador);
    temporizador = setInterval(() => { if (activo()) cargar(true); }, REFRESCO_MS);
  }
  function abrir() {
    // Siempre se pide la lista al entrar (así sale ya la solicitud que acabas de enviar); si ya había datos se
    // enseñan al momento y se refrescan por debajo. Varias llamadas seguidas se funden en una (ver «cargando»).
    if (datos) pintar();
    cargar(!!datos);
    programar();
  }

  panel.addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-misacr],[data-misacr-filtro]");
    if (!b || !panel.contains(b)) return;
    if (b.hasAttribute("data-misacr-filtro")) { filtro = b.getAttribute("data-misacr-filtro") || ""; pintar(); return; }
    const acc = b.getAttribute("data-misacr");
    if (acc === "recargar") cargar(false);
    if (acc === "nueva") { const t = document.getElementById("tabFormAcreditaciones"); if (t) t.click(); }
  });

  if (tab) tab.addEventListener("click", () => setTimeout(abrir, 0));
  // También si el panel se activa sin pulsar su botón (p. ej. al volver a donde estabas al recargar el panel).
  if (window.MutationObserver) {
    new MutationObserver(() => { if (panel.classList.contains("activo")) abrir(); })
      .observe(panel, { attributes: true, attributeFilter: ["class"] });
  }
  document.addEventListener("visibilitychange", () => { if (activo()) abrir(); });
  if (panel.classList.contains("activo")) abrir();
})();
