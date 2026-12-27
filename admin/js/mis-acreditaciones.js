// ---------- Mis acreditaciones (todos los colaboradores) ----------
// Cada colaborador ve aquí TODAS las acreditaciones que ha pedido con su cuenta, con su estado:
//   pendiente (recibida, el equipo la revisa) · solicitada (pedida al club, a la espera de su respuesta)
//   · aprobada · rechazada · cancelada (partido suspendido o ya no va).
// Las APROBADAS con el partido por venir piden confirmar la asistencia («Asistiré» / «No podré asistir» + motivo):
// POST /api/me/acreditaciones/:id/asistencia. «No podré asistir» avisa al equipo, que gestiona la baja con el club.
// Datos: GET /api/me/acreditaciones (solo las de la propia persona, sin notas internas).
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
  let vista = "lista";     // "lista" | "calendario" (calendario-acreditaciones.js)
  let filtro = "";        // "" = todas
  let cargando = false;
  let error = "";
  let temporizador = null;
  let formNo = null;       // { id, motivo, detalle }: formulario «No podré asistir» abierto (mientras está abierto no se repinta solo)
  let ultimaRespuesta = 0; // id recién confirmado (para la animación de la marca)
  let enviandoAsist = 0;   // id de la solicitud cuya respuesta se está enviando
  const MOTIVOS = [
    { id: "imprevisto", et: "Imprevisto de última hora" },
    { id: "salud", et: "Motivos de salud" },
    { id: "laboral", et: "Motivos laborales o académicos" },
    { id: "transporte", et: "Problemas de desplazamiento" },
    { id: "otro", et: "Otro motivo" },
  ];
  const motivoEt = (id) => (MOTIVOS.find((m) => m.id === id) || {}).et || "";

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
    asiste:     '<circle cx="12" cy="12" r="9"/><path d="m8 12.5 2.8 2.8L16 9.5"/>',
    noasiste:   '<circle cx="12" cy="12" r="9"/><path d="M5.6 5.6l12.8 12.8"/>',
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

  // Línea de progreso: Recibida → Pedida al club → Respuesta del club (→ Asistencia, si está aprobada y el partido no ha empezado)
  function progreso(a) {
    const estado = a.estado;
    const fin = { aprobada: "Aprobada", rechazada: "Rechazada", cancelada: "Cancelada" }[estado] || "Respuesta del club";
    const nivel = { pendiente: 1, solicitada: 2, aprobada: 3, rechazada: 3, cancelada: 3 }[estado] || 1;
    const pasos = ["Recibida", "Pedida al club", fin];
    const conAsistencia = estado === "aprobada" && (a.asistencia_abierta || a.asistencia);
    const lis = pasos.map((t, i) => {
      const n = i + 1;
      let c = n < nivel ? "hecho" : (n === nivel ? (n === 3 ? (conAsistencia ? "hecho" : "final") : "actual") : "");
      return '<li class="' + c + '"><span class="misacr-punto"></span><span class="misacr-paso-t">' + esc(t) + '</span></li>';
    });
    if (conAsistencia) {
      const c = a.asistencia === "confirmada" ? "final" : (a.asistencia === "no_asiste" ? "baja" : "actual");
      const t = a.asistencia === "confirmada" ? "Asistencia confirmada" : (a.asistencia === "no_asiste" ? "No asistirás" : "Confirma asistencia");
      lis.push('<li class="' + c + '"><span class="misacr-punto"></span><span class="misacr-paso-t">' + esc(t) + '</span></li>');
    }
    return '<ol class="misacr-pasos" style="--n:' + lis.length + '" aria-label="Progreso">' + lis.join("") + '</ol>';
  }

  function escudo(a) {
    const url = typeof escudoUrlAdmin === "function" ? escudoUrlAdmin(a.equipo, "") : "";
    const ini = String(a.equipo || "?").trim().charAt(0).toUpperCase();
    return '<span class="misacr-escudo"><span class="misacr-ini">' + esc(ini) + '</span>' +
      (url ? '<img src="' + esc(url) + '" alt="" loading="lazy" onerror="this.remove()">' : "") + '</span>';
  }

  // ----- Fecha/hora del partido, cuenta atrás y calendario -----
  // La fecha sale de fecha_partido (AAAA-MM-DD) o del «(DD/MM/AAAA HH:MM)» al final de la jornada; la hora, solo de ahí.
  function inicioPartido(a) {
    const iso = String(a.fecha_partido || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
    const j = String(a.jornada_partido || "").match(/\((\d{2})\/(\d{2})\/(\d{4})(?:\s+(\d{2}):(\d{2}))?\)\s*$/);
    let y, m, d, h = null, mi = null;
    if (iso) { y = +iso[1]; m = +iso[2]; d = +iso[3]; }
    else if (j) { y = +j[3]; m = +j[2]; d = +j[1]; }
    else return null;
    if (j && j[4] && +j[3] === y && +j[2] === m && +j[1] === d) { h = +j[4]; mi = +j[5]; }
    return { y, m, d, h, mi };
  }
  // Minutos que faltan (hora de Madrid). Sin hora, se cuenta hasta las 00:00 del día del partido.
  function minutosHasta(ini) {
    const p = {};
    new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Madrid", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(new Date()).forEach((x) => { p[x.type] = +x.value; });
    const ahora = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
    return Math.round((Date.UTC(ini.y, ini.m - 1, ini.d, ini.h || 0, ini.mi || 0) - ahora) / 60000);
  }
  function textoCuenta(a) {
    const ini = inicioPartido(a);
    if (!ini) return { txt: "Fecha por confirmar", cl: "" };
    const min = minutosHasta(ini);
    const hora = ini.h !== null ? " · " + String(ini.h).padStart(2, "0") + ":" + String(ini.mi).padStart(2, "0") : "";
    if (ini.h === null) {
      const dias = Math.round(min / 1440);
      if (dias < 0) return { txt: "Partido jugado", cl: " pasado" };
      if (dias === 0) return { txt: "Hoy", cl: " urgente" };
      if (dias === 1) return { txt: "Mañana", cl: " urgente" };
      return { txt: "Faltan " + dias + " días", cl: dias <= 3 ? " urgente" : "" };
    }
    if (min <= 0) return { txt: "Ya ha empezado", cl: " pasado" };
    if (min < 60) return { txt: "Empieza en " + min + " min", cl: " urgente" };
    if (min < 1440) return { txt: "Faltan " + Math.floor(min / 60) + " h " + (min % 60 ? (min % 60) + " min" : ""), cl: " urgente" };
    const d = Math.floor(min / 1440), hh = Math.floor((min % 1440) / 60);
    return { txt: "Faltan " + d + (d === 1 ? " día " : " días ") + (hh ? hh + " h" : "") + hora.replace(" · ", " · "), cl: d <= 3 ? " urgente" : "" };
  }
  function descargarCalendario(a) {
    const ini = inicioPartido(a);
    if (!ini) return;
    const z = (n, l) => String(n).padStart(l || 2, "0");
    const fecha = (o) => z(o.y, 4) + z(o.m) + z(o.d);
    const ics = (t) => String(t || "").replace(/[\\;,]/g, (c) => "\\" + c).replace(/\r?\n/g, "\\n");
    let inicio, fin, extra = "";
    if (ini.h !== null) {
      inicio = "DTSTART:" + fecha(ini) + "T" + z(ini.h) + z(ini.mi) + "00";
      const f = new Date(Date.UTC(ini.y, ini.m - 1, ini.d, ini.h + 3, ini.mi));
      fin = "DTEND:" + z(f.getUTCFullYear(), 4) + z(f.getUTCMonth() + 1) + z(f.getUTCDate()) + "T" + z(f.getUTCHours()) + z(f.getUTCMinutes()) + "00";
      extra = "BEGIN:VALARM\r\nTRIGGER:-PT2H\r\nACTION:DISPLAY\r\nDESCRIPTION:Cobertura en 2 horas\r\nEND:VALARM\r\n";
    } else {
      const f = new Date(Date.UTC(ini.y, ini.m - 1, ini.d + 1));
      inicio = "DTSTART;VALUE=DATE:" + fecha(ini);
      fin = "DTEND;VALUE=DATE:" + z(f.getUTCFullYear(), 4) + z(f.getUTCMonth() + 1) + z(f.getUTCDate());
    }
    const txt = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//ElOtroFutbol//Acreditaciones//ES", "CALSCALE:GREGORIAN", "BEGIN:VEVENT",
      "UID:acreditacion-" + a.id + "@elotrofutbol", "DTSTAMP:" + new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+/, ""),
      inicio, fin, "SUMMARY:" + ics("Cobertura: " + (a.jornada_partido || a.equipo || "partido").replace(/\s*\(\d{2}\/\d{2}\/\d{4}.*\)\s*$/, "")),
      "DESCRIPTION:" + ics("Acreditación " + (a.tipo_acreditacion || "") + " · " + (a.equipo || "") + " · ElOtroFútbol"),
    ].join("\r\n") + "\r\n" + extra + "END:VEVENT\r\nEND:VCALENDAR\r\n";
    const url = URL.createObjectURL(new Blob([txt], { type: "text/calendar;charset=utf-8" }));
    const enlace = document.createElement("a");
    enlace.href = url; enlace.download = "acreditacion-" + a.id + ".ics";
    document.body.appendChild(enlace); enlace.click(); enlace.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  // Bloque «¿Vas a asistir?» de una acreditación aprobada.
  function bloqueAsistencia(a) {
    if (a.estado !== "aprobada") return "";
    const enviando = enviandoAsist === a.id;
    const dis = enviando ? " disabled" : "";
    const cuenta = textoCuenta(a);
    const pildora = '<span class="misacr-cuenta' + cuenta.cl + '" data-misacr-cuenta="' + a.id + '">' + svg("cal", "misacr-ic-mini") + esc(cuenta.txt) + '</span>';
    const motivo = a.asistencia_motivo ? ' · ' + esc(motivoEt(a.asistencia_motivo)) : "";
    const calendario = inicioPartido(a) ? '<button type="button" class="misacr-btn misacr-btn-cal" data-misacr="calendario" data-id="' + a.id + '">' + svg("cal", "misacr-ic-btn") + 'Añadir al calendario</button>' : "";

    if (formNo && formNo.id === a.id) {
      const chips = MOTIVOS.map((m) => '<label class="misacr-motivo"><input type="radio" name="misacrMotivo-' + a.id + '" value="' + m.id + '"' + (formNo.motivo === m.id ? " checked" : "") + '><span>' + esc(m.et) + '</span></label>').join("");
      return '<div class="misacr-asist misacr-asist-no-form" data-misacr-asist="' + a.id + '">' +
        '<div class="misacr-asist-cab"><span class="misacr-asist-ico no">' + svg("noasiste", "misacr-ic-asist") + '</span><div><p class="misacr-asist-tit">¿Por qué no podrás asistir?</p><p class="misacr-asist-ayuda">Elige el motivo que más se acerque.</p></div></div>' +
        '<div class="misacr-motivos" role="radiogroup" aria-label="Motivo">' + chips + '</div>' +
        '<label class="misacr-asist-lab" for="misacrDetalle-' + a.id + '">Detalle (opcional)</label>' +
        '<textarea id="misacrDetalle-' + a.id + '" class="misacr-asist-detalle" rows="2" maxlength="400" placeholder="Solo lo verá el equipo">' + esc(formNo.detalle) + '</textarea>' +
        '<p class="misacr-asist-nota">Avisaremos al equipo para que lo comunique al club y la acreditación quede libre para otro medio.</p>' +
        '<div class="misacr-asist-btns"><button type="button" class="misacr-btn misacr-btn-sec" data-misacr="asist-cancelar"' + dis + '>Volver</button>' +
        '<button type="button" class="misacr-btn misacr-btn-no" data-misacr="asist-no-enviar" data-id="' + a.id + '"' + dis + '>' + (enviando ? "Enviando…" : "Avisar de que no asistiré") + '</button></div></div>';
    }
    if (!a.asistencia_abierta) {
      // Partido ya empezado: solo se enseña lo que respondió.
      if (a.asistencia === "confirmada") return '<p class="misacr-asist-res ok">' + svg("asiste", "misacr-ic-mini") + 'Asistencia confirmada</p>';
      if (a.asistencia === "no_asiste") return '<p class="misacr-asist-res no">' + svg("noasiste", "misacr-ic-mini") + 'Avisaste de que no asistías' + motivo + '</p>';
      return "";
    }
    if (a.asistencia === "confirmada") {
      return '<div class="misacr-asist ok' + (ultimaRespuesta === a.id ? " nueva" : "") + '" data-misacr-asist="' + a.id + '">' +
        '<div class="misacr-asist-cab"><span class="misacr-asist-ico ok"><svg class="misacr-ic-asist misacr-check" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle class="misacr-check-aro" cx="12" cy="12" r="9"/><path class="misacr-check-tic" d="m8 12.5 2.8 2.8L16 9.5"/></svg></span>' +
        '<div><p class="misacr-asist-tit">¡Asistencia confirmada!</p><p class="misacr-asist-ayuda">Nos vemos en el partido. Si cambia algo, avísanos cuanto antes.</p></div>' + pildora + '</div>' +
        '<div class="misacr-asist-btns">' + calendario + '<button type="button" class="misacr-enlace" data-misacr="asist-no-abrir" data-id="' + a.id + '"' + dis + '>Ya no podré asistir</button></div></div>';
    }
    if (a.asistencia === "no_asiste") {
      return '<div class="misacr-asist no" data-misacr-asist="' + a.id + '">' +
        '<div class="misacr-asist-cab"><span class="misacr-asist-ico no">' + svg("noasiste", "misacr-ic-asist") + '</span>' +
        '<div><p class="misacr-asist-tit">Hemos avisado al equipo</p><p class="misacr-asist-ayuda">No podrás asistir' + motivo + '. Gestionaremos la baja con el club.</p></div></div>' +
        '<div class="misacr-asist-btns"><button type="button" class="misacr-enlace" data-misacr="asist-si" data-id="' + a.id + '"' + dis + '>Al final sí asistiré</button></div></div>';
    }
    return '<div class="misacr-asist sin" data-misacr-asist="' + a.id + '">' +
      '<div class="misacr-asist-cab"><span class="misacr-asist-ico sin">' + svg("cal", "misacr-ic-asist") + '</span>' +
      '<div><p class="misacr-asist-tit">¿Vas a asistir al partido?</p><p class="misacr-asist-ayuda">Respóndenos cuanto antes: si no vas a ir, el club puede dar la acreditación a otro medio.</p></div>' + pildora + '</div>' +
      '<div class="misacr-opciones">' +
      '<button type="button" class="misacr-opcion si" data-misacr="asist-si" data-id="' + a.id + '"' + dis + '><span class="misacr-opcion-ic">' + svg("asiste", "misacr-ic-asist") + '</span><b>' + (enviando ? "Enviando…" : "Sí, asistiré") + '</b><small>Confirmo mi asistencia</small></button>' +
      '<button type="button" class="misacr-opcion no" data-misacr="asist-no-abrir" data-id="' + a.id + '"' + dis + '><span class="misacr-opcion-ic">' + svg("noasiste", "misacr-ic-asist") + '</span><b>No podré ir</b><small>Avisaremos al equipo</small></button>' +
      '</div></div>';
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
      progreso(a) +
      '<p class="misacr-desc">' + esc(e.desc) + '</p>' +
      bloqueAsistencia(a) +
      (filas.length ? '<dl class="misacr-datos">' + filas.filter((f) => f[1] !== "Partido").map((f) => '<div><dt>' + esc(f[1]) + '</dt><dd>' + esc(f[2]) + '</dd></div>').join("") + '</dl>' : "") +
      (hitos.length ? '<p class="misacr-hitos">' + hitos.map(esc).join(" · ") + '</p>' : "") +
      '</article>';
  }

  function pintar() {
    const lista = (datos && datos.acreditaciones) || [];
    const r = (datos && datos.resumen) || {};
    let html = '<div class="misacr-raiz' + (vista === "calendario" ? " es-calendario" : "") + '">' +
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

    const cal = window.EOFCalAcred;
    if (cal) {
      const boton = (v, t) => '<button type="button" data-misacr="vista" data-vista="' + v + '" aria-pressed="' + (vista === v) + '">' + t + '</button>';
      html += '<div class="calacr-selector" role="group" aria-label="Vista">' + boton("lista", "Lista") + boton("calendario", "Calendario") + '</div>';
      if (vista === "calendario") {
        // El calendario trae su propia cabecera: sustituye a la de la lista.
        panel.innerHTML = '<div class="misacr-raiz es-calendario">' + (error ? '<p class="misacr-aviso">No se ha podido actualizar (' + esc(error) + '). Se muestra lo último que se cargó.</p>' : "") + cal.html(lista, pintar) + '</div>';
        return;
      }
    }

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

    const porConfirmar = lista.filter((a) => a.estado === "aprobada" && a.asistencia_abierta && !a.asistencia).length;
    if (porConfirmar) html += '<p class="misacr-aviso misacr-aviso-asist">' + svg("cal", "misacr-ic-mini") + 'Tienes <b>' + porConfirmar + '</b> acreditación' + (porConfirmar === 1 ? " aprobada" : "es aprobadas") + ' pendiente' + (porConfirmar === 1 ? "" : "s") + ' de confirmar asistencia.</p>';
    if (datos.asistencia_pendiente_migracion) html += '<p class="misacr-aviso">La confirmación de asistencia aún no está activada en el servidor (falta aplicar <code>migracion_acreditaciones_v5.sql</code>).</p>';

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

  // La cuenta atrás se refresca sola cada minuto sin repintar la tarjeta (así no se pisa un formulario abierto).
  setInterval(() => {
    if (!datos || !activo()) return;
    panel.querySelectorAll("[data-misacr-cuenta]").forEach((el) => {
      const a = datos.acreditaciones.find((x) => x.id === Number(el.getAttribute("data-misacr-cuenta")));
      if (!a) return;
      const c = textoCuenta(a);
      el.className = "misacr-cuenta" + c.cl;
      el.lastChild.nodeValue = c.txt;
    });
  }, 60000);

  function programar() {
    clearInterval(temporizador);
    temporizador = setInterval(() => { if (activo() && !formNo) cargar(true); }, REFRESCO_MS);
  }
  function abrir() {
    // Siempre se pide la lista al entrar (así sale ya la solicitud que acabas de enviar); si ya había datos se
    // enseñan al momento y se refrescan por debajo. Varias llamadas seguidas se funden en una (ver «cargando»).
    if (datos) pintar();
    cargar(!!datos);
    programar();
  }

  function aviso(msg, tipo) {
    if (typeof EOF !== "undefined" && EOF && typeof EOF.toast === "function") EOF.toast(msg, tipo);
    else if (tipo === "error") alert(msg);
  }
  // Envía la respuesta y actualiza la tarjeta con lo que dice el servidor.
  async function responderAsistencia(id, asistencia, motivo, detalle) {
    if (enviandoAsist) return;
    enviandoAsist = id;
    pintar();
    try {
      const r = await apiFetch("/api/me/acreditaciones/" + id + "/asistencia", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ asistencia, motivo, detalle }),
      });
      const a = datos && datos.acreditaciones.find((x) => x.id === id);
      if (a) { a.asistencia = r.asistencia; a.asistencia_motivo = r.asistencia_motivo || null; }
      formNo = null;
      ultimaRespuesta = asistencia === "confirmada" ? id : 0;
      aviso(asistencia === "confirmada" ? "Asistencia confirmada. ¡Gracias!" : "Hemos avisado al equipo de que no podrás asistir.", "exito");
    } catch (err) {
      aviso((err && err.message) || "No se ha podido guardar tu respuesta", "error");
      // 409: el partido ya empezó o cambió el estado; se recarga para mostrar la situación real.
      if (err && err.status === 409) { formNo = null; enviandoAsist = 0; await cargar(true); return; }
    } finally {
      enviandoAsist = 0;
      pintar();
      ultimaRespuesta = 0; // la animación de «confirmada» solo se reproduce una vez
    }
  }

  panel.addEventListener("input", (ev) => {
    if (!formNo) return;
    if (ev.target.matches(".misacr-asist-detalle")) formNo.detalle = ev.target.value;
    if (ev.target.matches('input[type="radio"][name^="misacrMotivo-"]')) formNo.motivo = ev.target.value;
  });
  panel.addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-misacr],[data-misacr-filtro]");
    if (!b || !panel.contains(b)) return;
    if (b.hasAttribute("data-misacr-filtro")) { filtro = b.getAttribute("data-misacr-filtro") || ""; pintar(); return; }
    const acc = b.getAttribute("data-misacr");
    const id = Number(b.getAttribute("data-id")) || 0;
    if (acc === "recargar") { if (window.EOFCalAcred) window.EOFCalAcred.caducar(); cargar(false); }
    if (acc === "vista") { vista = b.getAttribute("data-vista"); pintar(); }
    if (acc === "nueva") { const t = document.getElementById("tabFormAcreditaciones"); if (t) t.click(); }
    if (acc === "calendario") { const a = datos && datos.acreditaciones.find((x) => x.id === id); if (a) descargarCalendario(a); }
    if (acc === "asist-si") responderAsistencia(id, "confirmada");
    if (acc === "asist-no-abrir") { formNo = { id, motivo: "imprevisto", detalle: "" }; pintar(); }
    if (acc === "asist-cancelar") { formNo = null; pintar(); }
    if (acc === "asist-no-enviar" && formNo && formNo.id === id) responderAsistencia(id, "no_asiste", formNo.motivo || "otro", formNo.detalle || "");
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
