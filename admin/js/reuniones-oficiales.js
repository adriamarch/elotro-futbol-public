// Reuniones generales del medio (periódicas y extraordinarias) y actas, todo dentro del panel.
//  - Responsables: convocan, editan y levantan acta. Resto del equipo: ve sus reuniones, confirma
//    asistencia, lee y firma las actas y marca sus tareas.
//  - No tiene relación con las citas individuales y grupales (Funcionalidades > Reuniones).
// API: /api/reuniones-oficiales (worker/src/reuniones-oficiales.js). PDF: admin/js/acta-pdf.js.
(function () {
  "use strict";
  const API = "/api/reuniones-oficiales";
  const e = (s) => escapeHtml(String(s ?? ""));
  const DIAS = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];
  const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
  const TIPO = { periodica: "Periódica", extraordinaria: "Extraordinaria", ordinaria: "Ordinaria" };
  // Qué es cada tipo: se enseña al convocar y en «¿Qué diferencia hay?».
  const QUE_ES = {
    periodica: ["Se repite sola", "La reunión fija del equipo: cada semana, cada dos, cada mes… Se crea una vez y todas sus fechas aparecen en el calendario.", "La reunión de redacción de todos los lunes."],
    ordinaria: ["Una sola vez, prevista", "Una reunión normal, de asuntos corrientes, que se fija para un día concreto y no se repite. No hace falta indicar un motivo.", "El balance del trimestre."],
    extraordinaria: ["Una sola vez, por algo concreto", "Se convoca fuera de lo previsto porque ha surgido algo importante o urgente que no puede esperar. Es obligatorio indicar el motivo.", "Un cambio de horarios que afecta a la cobertura del play-off."],
  };
  const ASIS = { presente: "Presente", tarde: "Llegó tarde", excusado: "Excusado/a", ausente: "Ausente" };
  const dos = (n) => String(n).padStart(2, "0");
  const D = (f) => new Date(f + "T00:00:00Z"), ymd = (d) => d.toISOString().slice(0, 10);
  const sumar = (f, n) => { const d = D(f); d.setUTCDate(d.getUTCDate() + n); return ymd(d); };
  const larga = (f) => { const d = D(f); return `${DIAS[(d.getUTCDay() + 6) % 7]}, ${d.getUTCDate()} de ${MESES[d.getUTCMonth()]} de ${d.getUTCFullYear()}`; };
  const corta = (f) => f.split("-").reverse().join("/");
  const instante = (iso) => new Date(iso).toLocaleString("es-ES", { timeZone: "Europe/Madrid", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
  const hoyMadrid = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid" }).format(new Date());
  const mensajeCorreo = (c) => !c || c.activado === false ? "" : ` Avisadas por correo ${c.enviados} persona${c.enviados === 1 ? "" : "s"}.${c.sinCorreo && c.sinCorreo.length ? ` Sin correo: ${c.sinCorreo.join(", ")}.` : ""}${c.fallidos && c.fallidos.length ? ` No se pudo avisar a: ${c.fallidos.join(", ")}.` : ""}`;
  // ---------- piezas visuales ----------
  const SVG = {
    izq: '<path d="M15 6l-6 6 6 6"/>', der: '<path d="M9 6l6 6-6 6"/>', mas: '<path d="M12 5v14M5 12h14"/>', repetir: '<path d="M17 2l4 4-4 4"/><path d="M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4"/><path d="M21 13v2a3 3 0 0 1-3 3H3"/>',
    reloj: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', lugar: '<path d="M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11z"/><circle cx="12" cy="10" r="2.5"/>', video: '<rect x="2" y="6" width="13" height="12" rx="2.5"/><path d="M15 11l7-4v10l-7-4z"/>',
    calendario: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M16 3v4M8 3v4M3 11h18"/>', bajar: '<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>', acta: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/>',
    lapiz: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13 7l4 4"/>', ok: '<path d="M5 12.5l4.5 4.5L19 7.5"/>', alerta: '<path d="M12 8v5M12 16.5v.01"/><circle cx="12" cy="12" r="9"/>', sello: '<path d="M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z"/><path d="M9 12l2 2 4-4"/>',
    buscar: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>', parar: '<rect x="6" y="6" width="12" height="12" rx="2"/>',
  };
  const ico = (n) => `<svg class="reof-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${SVG[n]}</svg>`;
  const iniciales = (n) => String(n || "?").trim().split(/\s+/).slice(0, 2).map((x) => x[0]).join("").toUpperCase();
  const persona = (n, nota = "", clase = "") => `<span class="reof-per ${clase}"><i aria-hidden="true">${e(iniciales(n))}</i><span>${e(n)}${nota ? ` <small>${nota}</small>` : ""}</span></span>`;
  const diaSem = (f) => DIAS[(D(f).getUTCDay() + 6) % 7];
  const hoja = (f, tipo = "") => `<span class="reof-hoja${tipo ? ` t-${tipo}` : ""}" aria-hidden="true"><em>${MESES[Number(f.slice(5, 7)) - 1].slice(0, 3)}</em><b>${Number(f.slice(8))}</b><small>${diaSem(f).slice(0, 3)}</small></span>`;
  const faltan = (f, hoy) => { const n = Math.round((D(f) - D(hoy)) / 864e5); return n <= 0 ? "Hoy" : n === 1 ? "Mañana" : `Dentro de ${n} días`; };
  const vacio = (icono, titulo, texto, extra = "") => `<div class="reof-vacio"><span>${ico(icono)}</span><h5>${titulo}</h5><p>${texto}</p>${extra}</div>`;
  const aviso = (t, tipo = "exito") => EOF.toast(t, tipo);

  // ---------- ventana ----------
  let dlg = null;
  function ventana(html, clase = "") {
    if (!dlg) { dlg = document.createElement("dialog"); document.body.appendChild(dlg); dlg.addEventListener("keydown", (ev) => { if (ev.key === "Escape") { ev.preventDefault(); ev.stopPropagation(); dlg.close(); } }); dlg.addEventListener("click", (ev) => { if (ev.target === dlg || ev.target.closest("[data-cerrar]")) dlg.close(); }); }
    dlg.className = "reof-dlg " + clase;
    dlg.innerHTML = `<div class="reof-dlg-in">${html}</div>`;
    if (!dlg.open) dlg.showModal();
    dlg.scrollTop = 0;
    return dlg;
  }
  const cab = (t, sub = "", antes = "", tipo = "") => `<header class="reof-dlg-cab${tipo ? ` color t-${tipo}` : ""}">${antes}<div><h4>${t}</h4>${sub ? `<p>${sub}</p>` : ""}</div><button type="button" class="reof-x" data-cerrar aria-label="Cerrar">×</button></header>`;
  // Ejecuta una acción con el botón bloqueado; los errores se ven dentro de la ventana (un toast quedaría detrás).
  async function accion(btn, fn) {
    const caja = btn && btn.closest("dialog, .reof-acta");
    const err = caja && caja.querySelector("[data-error]");
    if (err) err.hidden = true;
    if (btn) btn.disabled = true;
    try { return await fn(); }
    catch (x) {
      const faltan = x && x.datos && x.datos.faltan;
      if (err) { err.innerHTML = e(x.message) + (faltan ? `<ul>${faltan.map((f) => `<li>${e(f)}</li>`).join("")}</ul>` : ""); err.hidden = false; err.scrollIntoView({ block: "nearest" }); }
      else aviso(x.message, "error");
    } finally { if (btn) btn.disabled = false; }
  }
  // apiFetch solo da el mensaje de error; aquí hace falta también la lista de lo que le falta al acta.
  async function pedir(ruta, method = "GET", cuerpo) {
    return apiFetch(API + ruta, { method, ...(cuerpo ? { body: JSON.stringify(cuerpo) } : {}) });
  }
  const ERR = '<div class="reof-error" data-error role="alert" hidden></div>';

  // ---------- .ics (hora de Madrid con su zona) ----------
  function descargar(blob, nombre) { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = nombre; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
  function ics(lista, nombre) {
    const t = (s) => String(s ?? "").replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n").replace(/([,;])/g, "\\$1");
    const sello = new Date().toISOString().replace(/[-:]|\.\d+/g, "");
    const ev = lista.map((r) => ["BEGIN:VEVENT", `UID:reunion-${r.id}@elotrofutbol.eu`, `DTSTAMP:${sello}`,
      `DTSTART;TZID=Europe/Madrid:${r.fecha.replace(/-/g, "")}T${r.hora.replace(":", "")}00`, `DURATION:PT${r.duracion_min}M`, `SUMMARY:${t(r.titulo)}`,
      `DESCRIPTION:${t([r.orden_dia.map((x, i) => `${i + 1}. ${x}`).join("\n"), r.enlace].filter(Boolean).join("\n\n"))}`, ...(r.lugar || r.enlace ? [`LOCATION:${t(r.lugar || r.enlace)}`] : []),
      `STATUS:${r.estado === "cancelada" ? "CANCELLED" : "CONFIRMED"}`, "END:VEVENT"].join("\r\n"));
    const zona = "BEGIN:VTIMEZONE\r\nTZID:Europe/Madrid\r\nBEGIN:DAYLIGHT\r\nTZOFFSETFROM:+0100\r\nTZOFFSETTO:+0200\r\nTZNAME:CEST\r\nDTSTART:19700329T020000\r\nRRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU\r\nEND:DAYLIGHT\r\nBEGIN:STANDARD\r\nTZOFFSETFROM:+0200\r\nTZOFFSETTO:+0100\r\nTZNAME:CET\r\nDTSTART:19701025T030000\r\nRRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU\r\nEND:STANDARD\r\nEND:VTIMEZONE";
    const plegar = (l) => { let o = ""; while (l.length > 70) { o += l.slice(0, 70) + "\r\n "; l = l.slice(70); } return o + l; };
    descargar(new Blob([["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//ElOtroFutbol//Reuniones//ES", "CALSCALE:GREGORIAN", zona, ...ev, "END:VCALENDAR"].join("\r\n").split("\r\n").map(plegar).join("\r\n") + "\r\n"], { type: "text/calendar;charset=utf-8" }), nombre);
  }

  // ============================================================
  // CALENDARIO
  // ============================================================
  const C = { mes: hoyMadrid().slice(0, 7), datos: null, vista: null, tipo: "", prox: [] };
  let raiz = null, raizActas = null, gestion = false;
  const rango = () => { const p = C.mes + "-01", ini = sumar(p, -((D(p).getUTCDay() + 6) % 7)); return { ini, fin: sumar(ini, 41) }; };
  const pasada = (r) => `${r.fecha}T${r.fin}` < C.datos.ahora && !(r.fin < r.hora);
  const porId = (id) => C.datos.reuniones.concat(C.prox).find((r) => r.id === Number(id));

  // Próximas reuniones: no dependen del mes que se esté mirando. Alimentan la cabecera y la agenda lateral.
  async function cargarProximas() {
    const caja = document.getElementById("reofProx"); if (!caja) return;
    try {
      const hoy = hoyMadrid(), d = await pedir(`?desde=${hoy}&hasta=${sumar(hoy, 90)}`);
      if (!C.datos) C.datos = d;
      C.prox = d.reuniones.filter((r) => r.estado === "convocada" && (`${r.fecha}T${r.fin}` >= d.ahora || r.fin < r.hora)).slice(0, 5);
      const r = C.prox[0];
      caja.innerHTML = r ? `<div class="reof-cartel t-${r.tipo}">${hoja(r.fecha)}<div class="reof-cartel-c"><p class="reof-cartel-k">Próxima reunión<b>${`${r.fecha}T${r.hora}` <= d.ahora ? "En curso" : faltan(r.fecha, hoy)}</b></p><h4>${e(r.titulo)}</h4>
        <p class="reof-datos"><span>${ico("reloj")}${r.hora}–${r.fin}</span>${r.lugar ? `<span>${ico("lugar")}${e(r.lugar)}</span>` : ""}</p>
        <div class="reof-acc"><button type="button" class="reof-bt claro" data-ver="${r.id}">Ver detalles</button>${r.enlace ? `<a class="reof-bt vidrio" href="${e(r.enlace)}" target="_blank" rel="noopener">${ico("video")}Videollamada</a>` : ""}</div></div></div>`
        : `<div class="reof-cartel nada"><span class="reof-cartel-i">${ico("calendario")}</span><div class="reof-cartel-c"><h4>Sin reuniones a la vista</h4><p>Cuando haya una convocada, la verás aquí.</p></div></div>`;
    } catch (x) { caja.innerHTML = ""; }
  }
  async function cargarCalendario() {
    if (!raiz) return;
    const { ini, fin } = rango();
    if (!C.datos) raiz.innerHTML = '<p class="reun-vacio">Cargando calendario…</p>';
    try {
      const [d] = await Promise.all([pedir(`?desde=${ini}&hasta=${fin}`), cargarProximas()]);
      C.datos = d; pintarCalendario();
    } catch (x) { raiz.innerHTML = `<p class="reun-vacio">No se pudo cargar el calendario: ${e(x.message)}</p>`; }
  }
  const ficha = (r) => {
    const acta = r.acta ? (r.acta.estado === "cerrada" ? ` · Acta ${r.acta.numero}` : " · Acta en borrador") : "";
    return `<button type="button" class="reof-ficha t-${r.tipo}${r.estado === "cancelada" ? " cancelada" : ""}${pasada(r) ? " pasada" : ""}" data-ver="${r.id}" title="${e(`${r.titulo} · ${r.hora}–${r.fin}${acta}`)}"><b>${r.hora}${r.acta && r.acta.estado === "cerrada" ? `<i role="img" aria-label="Acta cerrada">${ico("ok")}</i>` : ""}</b><span>${e(r.titulo)}</span></button>`;
  };
  function pintarCalendario() {
    const { ini } = rango(), hoy = C.datos.ahora.slice(0, 10), [y, m] = C.mes.split("-").map(Number);
    const vista = C.vista || (window.innerWidth < 760 ? "lista" : "mes");
    const lista = C.datos.reuniones.filter((r) => !C.tipo || r.tipo === C.tipo);
    const delMes = lista.filter((r) => r.fecha.startsWith(C.mes));
    let cuerpo;
    if (vista === "mes") {
      const dias = sumar(ini, 35).startsWith(C.mes) ? 42 : 35; // la sexta semana solo si tiene días del mes
      cuerpo = `<div class="reof-mes" role="group" aria-label="${MESES[m - 1]} ${y}">${DIAS.map((d) => `<div class="reof-dh"><span>${d.slice(0, 3)}</span></div>`).join("")}${Array.from({ length: dias }, (_, i) => {
        const f = sumar(ini, i), rs = lista.filter((r) => r.fecha === f);
        return `<div class="reof-dia${f.startsWith(C.mes) ? "" : " fuera"}${f === hoy ? " hoy" : ""}${i % 7 > 4 ? " finde" : ""}"><div class="reof-dn"><span>${Number(f.slice(8))}</span>${gestion && f >= hoy ? `<button type="button" data-nueva="${f}" aria-label="Convocar una reunión el ${corta(f)}" title="Convocar">${ico("mas")}</button>` : ""}</div>${rs.map(ficha).join("")}</div>`;
      }).join("")}</div>`;
    } else {
      cuerpo = delMes.length ? `<div class="reof-lista">${delMes.map((r) => `
        <button type="button" class="reof-item t-${r.tipo}${r.estado === "cancelada" ? " cancelada" : ""}${pasada(r) ? " pasada" : ""}" data-ver="${r.id}">
          ${hoja(r.fecha, r.tipo)}
          <span class="reof-item-c"><span class="reof-item-t">${e(r.titulo)}</span><span class="reof-datos"><span>${ico("reloj")}${r.hora}–${r.fin}</span>${r.lugar ? `<span>${ico("lugar")}${e(r.lugar)}</span>` : ""}</span></span>
          <span class="reof-item-e"><span class="reof-etq t-${r.tipo}">${TIPO[r.tipo]}</span>${estadoTxt(r)}</span>${ico("der")}
        </button>`).join("")}</div>` : vacio("calendario", "Mes libre", "No hay reuniones en este mes.");
    }
    const prox = C.prox;
    raiz.innerHTML = `<div class="reof-capas${gestion || prox.length ? "" : " sola"}">
      <section class="reof-caja reof-cal" aria-label="Calendario">
        <div class="reof-barra">
          <h4 class="reof-mes-t" aria-live="polite">${MESES[m - 1][0].toUpperCase() + MESES[m - 1].slice(1)} <span>${y}</span></h4>
          <div class="reof-nav"><button type="button" class="reof-red" data-mes="-1" aria-label="Mes anterior">${ico("izq")}</button><button type="button" class="reof-bt" data-mes="0">Hoy</button><button type="button" class="reof-red" data-mes="1" aria-label="Mes siguiente">${ico("der")}</button></div>
          <div class="reof-seg" role="group" aria-label="Vista"><button type="button" data-vista="mes" aria-pressed="${vista === "mes"}">Mes</button><button type="button" data-vista="lista" aria-pressed="${vista === "lista"}">Lista</button></div>
        </div>
        ${cuerpo}
        <div class="reof-filtros"><div role="group" aria-label="Tipo de reunión">${[["", "Todas"], ["periodica", "Periódicas"], ["extraordinaria", "Extraordinarias"], ["ordinaria", "Ordinarias"]].map(([k, t]) => `<button type="button" class="${k ? "t-" + k : ""}" data-tipo="${k}" aria-pressed="${C.tipo === k}">${k ? "<i></i>" : ""}${t}</button>`).join("")}</div><button type="button" data-dif>${ico("alerta")}¿Qué diferencia hay?</button><button type="button" class="reof-ics" data-ics>${ico("bajar")}Descargar el mes</button></div>
      </section>
      ${gestion ? `<div class="reof-crear"><button type="button" class="reof-bt pri" data-crear="extraordinaria">${ico("mas")}Convocar reunión</button><button type="button" class="reof-bt" data-crear="serie">${ico("repetir")}Nueva reunión periódica</button></div>` : ""}
      <aside class="reof-lado">
        ${prox.length ? `<section class="reof-caja"><h4 class="reof-h">Próximas</h4><div class="reof-agenda">${prox.map((r) => `<button type="button" class="t-${r.tipo}" data-ver="${r.id}">${hoja(r.fecha, r.tipo)}<span><b>${e(r.titulo)}</b><small>${r.hora} · ${faltan(r.fecha, hoy)}${r.mi_respuesta === "si" ? " · Asistirás" : r.mi_respuesta === "no" ? " · No asistirás" : ""}</small></span></button>`).join("")}</div></section>` : ""}
        ${gestion ? `<section class="reof-caja"><h4 class="reof-h">Periódicas</h4>${C.datos.series.length ? `<div class="reof-series">${C.datos.series.map((s) => `
          <article><span class="reof-serie-i">${ico("repetir")}</span><div><h5>${e(s.titulo)}</h5><p>${e(s.texto)}, a las ${s.hora}. ${s.duracion_min} min${s.hasta ? `, hasta el ${corta(s.hasta)}` : ""}</p><div class="reof-acc"><button type="button" class="reof-link" data-serie="${s.id}">Editar la serie</button><button type="button" class="reof-link peligro" data-serie-fin="${s.id}">Terminar</button></div></div></article>`).join("")}</div>` : '<p class="reof-sub">Crea una y sus fechas aparecerán solas en el calendario.</p>'}</section>` : ""}
      </aside></div>`;
  }
  const estadoTxt = (r) => { const t = r.estado === "cancelada" ? "Cancelada" : r.acta ? (r.acta.estado === "cerrada" ? `Acta ${e(r.acta.numero)}` : "Acta en borrador") : r.mi_respuesta === "si" ? "Asistirás" : r.mi_respuesta === "no" ? "No asistirás" : ""; return t ? `<small>${t}</small>` : ""; };

  // ---------- detalle ----------
  function detalle(r) {
    const eq = new Map((C.datos.equipo || []).map((u) => [u.uid, u.nombre])), fut = `${r.fecha}T${r.hora}` > C.datos.ahora, activa = r.estado !== "cancelada";
    const cerrada = r.acta && r.acta.estado === "cerrada";
    let gente = "";
    if (gestion) {
      const conv = r.convocados === "todos" ? C.datos.equipo.map((u) => u.uid) : r.convocados.filter((u) => eq.has(u));
      const resp = new Map(r.respuestas.map((x) => [x.uid, x]));
      const si = conv.filter((u) => (resp.get(u) || {}).respuesta === "si"), no = conv.filter((u) => (resp.get(u) || {}).respuesta === "no"), nada = conv.filter((u) => !resp.has(u));
      const g = (t, l, clase, f) => l.length ? `<div class="todo"><dt>${t} (${l.length})</dt><dd class="reof-gentes">${l.map((u) => persona(eq.get(u), f ? f(u) : "", clase)).join("")}</dd></div>` : "";
      gente = g("Asistirán", si, "si") + g("No pueden", no, "no", (u) => e(resp.get(u).motivo || "")) + g(si.length || no.length ? "Sin responder" : "Convocados", nada, "");
    }
    const dato = (icono, titulo, valor, nota = "") => valor ? `<li><span>${ico(icono)}</span><div><small>${titulo}</small><b>${valor}</b>${nota ? `<p>${nota}</p>` : ""}</div></li>` : "";
    const dom = (u) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return u; } };
    ventana(`${cab(e(r.titulo), `${TIPO[r.tipo]}${r.estado === "cancelada" ? " · Cancelada" : fut ? ` · ${faltan(r.fecha, C.datos.ahora.slice(0, 10))}` : ""}`, hoja(r.fecha), r.tipo)}
      <ul class="reof-info">${dato("calendario", "Cuándo", `${larga(r.fecha)}, ${r.hora}–${r.fin}`, "Hora de Madrid")}${dato("lugar", "Dónde", e(r.lugar))}${r.enlace ? `<li><span>${ico("video")}</span><div><small>Videollamada</small><b>${e(dom(r.enlace))}</b></div><a class="reof-bt" href="${e(r.enlace)}" target="_blank" rel="noopener">Entrar</a></li>` : ""}${dato("alerta", "Motivo", e(r.motivo))}${dato("alerta", "Motivo de la cancelación", e(r.motivo_cancelacion))}</ul>
      ${r.orden_dia.length ? `<section class="reof-bloque"><h5>Orden del día</h5><ol class="reof-orden">${r.orden_dia.map((x) => `<li>${e(x)}</li>`).join("")}</ol></section>` : ""}
      ${gente ? `<section class="reof-bloque"><dl class="reof-dl">${gente}</dl></section>` : ""}
      ${r.convocado && fut && activa ? `<div class="reof-resp"><span>¿Puedes asistir?</span><button type="button" class="an-btn an-btn-sec" data-resp="si" aria-pressed="${r.mi_respuesta === "si"}">Sí, asistiré</button><button type="button" class="an-btn an-btn-sec" data-resp="no" aria-pressed="${r.mi_respuesta === "no"}">No puedo</button><input type="text" class="an-input" maxlength="200" placeholder="Motivo (opcional)" data-resp-motivo hidden aria-label="Motivo"></div>` : ""}
      ${ERR}
      <div class="reof-pie">
        ${activa && (cerrada || gestion) && (cerrada || !fut) ? `<button type="button" class="an-btn an-btn-pri" data-acta="${r.id}">${cerrada ? "Leer el acta" : r.acta ? "Continuar el acta" : "Levantar acta"}</button>` : ""}
        ${activa ? '<button type="button" class="an-btn an-btn-sec" data-un-ics>Añadir a mi calendario</button>' : ""}
        ${gestion && !cerrada ? (activa ? `<button type="button" class="an-btn an-btn-sec" data-editar>${r.serie_id ? "Cambiar solo esta" : "Editar"}</button><button type="button" class="an-btn an-btn-sec reof-peligro" data-cancelar>Cancelar reunión</button>` : `<button type="button" class="an-btn an-btn-sec" data-reactivar>Volver a convocar</button>${r.serie_id || r.acta ? "" : '<button type="button" class="an-btn an-btn-sec reof-peligro" data-borrar>Eliminar</button>'}`) : ""}
      </div>`);
    const q = (s) => dlg.querySelector(s), en = (s, f) => { const b = q(s); if (b) b.addEventListener("click", () => f(b)); };
    en("[data-un-ics]", () => ics([r], `reunion-${r.fecha}.ics`));
    en("[data-acta]", () => { dlg.close(); abrirActa(r.id); });
    en("[data-editar]", () => formulario(r.tipo, r));
    en("[data-cancelar]", () => confirmarEnVentana("Cancelar la reunión", `«${e(r.titulo)}», ${larga(r.fecha).toLowerCase()} a las ${r.hora}.`, "Cancelar reunión", { motivo: "Motivo (lo verán los convocados)", avisar: fut }, async (v) => {
      const x = await pedir(`/${r.id}/estado`, "POST", { estado: "cancelada", ...v }); dlg.close(); aviso("Reunión cancelada." + mensajeCorreo(x.correo)); cargarCalendario();
    }));
    en("[data-reactivar]", (b) => accion(b, async () => { const x = await pedir(`/${r.id}/estado`, "POST", { estado: "convocada" }); dlg.close(); aviso("Reunión convocada de nuevo." + mensajeCorreo(x.correo)); cargarCalendario(); }));
    en("[data-borrar]", () => confirmarEnVentana("Eliminar la reunión", "Desaparecerá del calendario. No se puede deshacer.", "Eliminar", {}, async () => { await pedir(`/${r.id}`, "DELETE"); dlg.close(); aviso("Reunión eliminada."); cargarCalendario(); }));
    dlg.querySelectorAll("[data-resp]").forEach((b) => b.addEventListener("click", () => {
      const inp = q("[data-resp-motivo]");
      if (b.dataset.resp === "no" && inp.hidden) { inp.hidden = false; inp.focus(); b.textContent = "Enviar: no puedo"; return; }
      accion(b, async () => { await pedir(`/${r.id}/respuesta`, "POST", { respuesta: b.dataset.resp, motivo: inp.value }); dlg.close(); aviso(b.dataset.resp === "si" ? "Asistencia confirmada." : "Avisado: no podrás asistir."); cargarCalendario(); });
    }));
  }
  function confirmarEnVentana(titulo, texto, boton, { motivo, avisar } = {}, hacer) {
    ventana(`${cab(titulo)}<p class="reof-texto">${texto}</p>${motivo ? `<label class="an-label" for="reofMot">${motivo}</label><input id="reofMot" class="an-input" maxlength="300">` : ""}${avisar ? '<label class="reof-check"><input type="checkbox" id="reofAv" checked> Avisar por correo a los convocados</label>' : ""}${ERR}<div class="reof-pie"><button type="button" class="an-btn an-btn-sec" data-cerrar>Volver</button><button type="button" class="an-btn an-btn-pri" data-ok>${boton}</button></div>`, "peq");
    const ok = dlg.querySelector("[data-ok]");
    ok.addEventListener("click", () => accion(ok, () => hacer({ motivo: motivo ? dlg.querySelector("#reofMot").value : undefined, avisar: avisar ? dlg.querySelector("#reofAv").checked : false })));
  }

  // ---------- formulario (extraordinaria, ordinaria, serie) ----------
  function formulario(tipo, r = null, fecha = "") {
    const serie = tipo === "serie", hoy = hoyMadrid();
    const v = r || { titulo: "", fecha: fecha || sumar(hoy, serie ? 1 : 2), desde: fecha || sumar(hoy, 1), hora: "19:00", duracion_min: 60, lugar: "", enlace: "", motivo: "", orden_dia: serie ? ["Lectura y aprobación del acta anterior", "Ruegos y preguntas"] : [], convocados: "todos", frecuencia: "semanal", intervalo: 1, dia_semana: ((D(fecha || sumar(hoy, 1)).getUTCDay() + 6) % 7) + 1, semana_mes: 1, dia_mes: 1, hasta: "" };
    const todos = v.convocados === "todos", ids = new Set(todos ? [] : v.convocados);
    const op = (l, sel) => l.map(([k, t]) => `<option value="${k}"${String(k) === String(sel) ? " selected" : ""}>${t}</option>`).join("");
    const nueva = !r;
    ventana(`${cab(serie ? (nueva ? "Nueva reunión periódica" : "Editar la serie") : nueva ? "Convocar una reunión" : "Editar la reunión", !nueva && serie ? "Cambia todas las fechas futuras, salvo las que se hayan movido o cancelado a mano." : "")}
      <form class="reof-conv" novalidate><aside class="reof-previa" data-previa aria-hidden="true"></aside><div class="reof-form">
        ${!serie && nueva ? `<div class="reof-tipos c2" role="group" aria-label="Tipo">${["extraordinaria", "ordinaria"].map((k) => `<button type="button" class="t-${k}" data-t="${k}" aria-pressed="${tipo === k}"><i aria-hidden="true"></i><span><b>${TIPO[k]}</b><small>${QUE_ES[k][0]}</small></span></button>`).join("")}</div><p class="c2 reof-que" data-que aria-live="polite"></p>` : ""}
        <div class="c2"><label class="an-label">Asunto *<input class="an-input" name="titulo" maxlength="120" required value="${e(v.titulo)}" placeholder="${serie ? "Ej. Reunión de redacción" : "Ej. Cobertura del play-off"}"></label></div>
        <div class="c2" data-motivo><label class="an-label">Motivo de la convocatoria *<textarea class="an-input" name="motivo" rows="2" maxlength="600">${e(v.motivo || "")}</textarea></label></div>
        ${serie ? `
        <label class="an-label">Se repite<select class="an-input" name="patron">${op([["1s", "Cada semana"], ["2s", "Cada dos semanas"], ["3s", "Cada tres semanas"], ["1o", "Cada mes, el mismo día de la semana"], ["1d", "Cada mes, el mismo número de día"], ["3o", "Cada tres meses, el mismo día de la semana"], ["3d", "Cada tres meses, el mismo número de día"]], `${v.intervalo}${{ semanal: "s", mensual_semana: "o", mensual_dia: "d" }[v.frecuencia]}`)}</select></label>
        <div class="reof-dosc"><label class="an-label" data-p="o">Semana<select class="an-input" name="semana_mes">${op([[1, "Primer"], [2, "Segundo"], [3, "Tercer"], [4, "Cuarto"], [5, "Último"]], v.semana_mes || 1)}</select></label><label class="an-label" data-p="so">Día<select class="an-input" name="dia_semana">${op(DIAS.map((d, i) => [i + 1, d]), v.dia_semana || 1)}</select></label><label class="an-label" data-p="d">Día del mes<input class="an-input" type="number" min="1" max="31" name="dia_mes" value="${v.dia_mes || 1}"></label></div>
        <label class="an-label">Desde *<input class="an-input" type="date" name="desde" value="${e(v.desde)}"></label>
        <label class="an-label">Hasta (opcional)<input class="an-input" type="date" name="hasta" value="${e(v.hasta || "")}"></label>` : `<label class="an-label">Fecha *<input class="an-input" type="date" name="fecha" value="${e(v.fecha)}"></label>`}
        <div class="reof-dosc"><label class="an-label">Hora *<input class="an-input" type="time" name="hora" value="${e(v.hora)}"></label><label class="an-label">Duración<select class="an-input" name="duracion_min">${op([...new Set([15, 30, 45, 60, 90, 120, 180, Number(v.duracion_min)])].sort((a, b) => a - b).map((n) => [n, n < 60 ? `${n} min` : `${Math.floor(n / 60)} h${n % 60 ? ` ${n % 60} min` : ""}`]), v.duracion_min)}</select></label></div>
        <label class="an-label">Lugar<input class="an-input" name="lugar" maxlength="160" value="${e(v.lugar || "")}" placeholder="Ej. Redacción"></label>
        <label class="an-label">Enlace de la videollamada<input class="an-input" type="url" name="enlace" maxlength="500" value="${e(v.enlace || "")}" placeholder="https://"></label>
        <div class="c2"><label class="an-label">Orden del día (un punto por línea)<textarea class="an-input" name="orden" rows="4">${e(v.orden_dia.join("\n"))}</textarea></label></div>
        <fieldset class="c2 reof-gente"><legend>Convocados</legend>
          <label class="reof-check"><input type="checkbox" name="todos"${todos ? " checked" : ""}> Todo el equipo, también quien entre más adelante</label>
          <div data-elegir${todos ? " hidden" : ""}><input class="an-input" type="search" placeholder="Buscar persona…" aria-label="Buscar persona" data-buscar><div class="reof-personas">${C.datos.equipo.map((u) => `<label data-n="${e(u.nombre.toLowerCase())}"><input type="checkbox" value="${u.uid}"${ids.has(u.uid) ? " checked" : ""}> ${e(u.nombre)}${u.rol === "admin" ? " <small>Responsable</small>" : ""}</label>`).join("")}</div></div>
        </fieldset>
        <label class="c2 reof-check"><input type="checkbox" name="avisar" checked> Avisar por correo a los convocados</label>
        <p class="c2 reof-nota" data-nota hidden></p>
        <div class="c2">${ERR}</div></div>
        <div class="reof-pie"><button type="button" class="an-btn an-btn-sec" data-cerrar>Cancelar</button><button type="submit" class="an-btn an-btn-pri">${nueva ? (serie ? "Crear reuniones" : "Convocar") : "Guardar cambios"}</button></div>
      </form>`, "ancha conv");
    const f = dlg.querySelector("form"), el = f.elements;
    let t = tipo;
    const ver = () => {
      f.querySelector("[data-motivo]").hidden = t !== "extraordinaria"; const que = f.querySelector("[data-que]"); if (que) que.textContent = QUE_ES[t][1];
      if (serie) { const p = el.patron.value.slice(1); f.querySelectorAll("[data-p]").forEach((x) => { x.hidden = !x.dataset.p.includes(p); }); }
      f.querySelector("[data-elegir]").hidden = el.todos.checked;
      const nota = f.querySelector("[data-nota]");
      let n = "";
      if (!serie && el.fecha.value && el.hora.value) {
        const h = (Date.parse(`${el.fecha.value}T${el.hora.value}Z`) - Date.parse(C.datos.ahora + "Z")) / 3600000;
        if (h <= 0) n = "La fecha ya ha pasado: se registrará para poder levantar su acta, sin avisar a nadie.";
        else if (h < 48) n = "Se convoca con menos de 48 horas de antelación.";
      }
      nota.textContent = n; nota.hidden = !n;
      previa();
    };
    // Así lo verá el equipo: se actualiza mientras se escribe.
    const previa = () => {
      const caja = f.querySelector("[data-previa]"), k = serie ? "periodica" : t, puntos = el.orden.value.split("\n").map((x) => x.trim()).filter(Boolean);
      const dia = serie ? el.desde.value : el.fecha.value, n = el.todos.checked ? C.datos.equipo.length : f.querySelectorAll(".reof-personas input:checked").length;
      const hora = el.hora.value && `${el.hora.value}, ${el.duracion_min.selectedOptions[0].textContent}`;
      const p = serie ? el.patron.value.slice(1) : "", cada = serie ? el.patron.selectedOptions[0].textContent + (p === "s" ? `, ${DIAS[el.dia_semana.value - 1].toLowerCase()}` : p === "o" ? `: ${el.semana_mes.selectedOptions[0].textContent.toLowerCase()} ${DIAS[el.dia_semana.value - 1].toLowerCase()}` : `: día ${Number(el.dia_mes.value) || 1}`) : "";
      caja.className = `reof-previa t-${k}`;
      caja.innerHTML = `${dia ? hoja(dia) : ""}<small class="reof-previa-k">${TIPO[k]}</small><h5>${e(el.titulo.value.trim()) || "Sin asunto"}</h5>
        <ul>${serie ? `<li>${ico("repetir")}<span>${e(cada)}</span></li>` : dia ? `<li>${ico("calendario")}<span>${larga(dia)}</span></li>` : ""}${hora ? `<li>${ico("reloj")}<span>${hora}</span></li>` : ""}${el.lugar.value.trim() ? `<li>${ico("lugar")}<span>${e(el.lugar.value.trim())}</span></li>` : ""}${el.enlace.value.trim() ? `<li>${ico("video")}<span>Con videollamada</span></li>` : ""}</ul>
        ${puntos.length ? `<ol class="reof-orden">${puntos.slice(0, 6).map((x) => `<li>${e(x)}</li>`).join("")}</ol>${puntos.length > 6 ? `<p>y ${puntos.length - 6} más</p>` : ""}` : ""}
        <p class="reof-previa-n">${n} ${n === 1 ? "persona convocada" : "personas convocadas"}</p>`;
    };
    f.addEventListener("input", ver); ver();
    f.querySelectorAll("[data-t]").forEach((b) => b.addEventListener("click", () => { t = b.dataset.t; f.querySelectorAll("[data-t]").forEach((x) => x.setAttribute("aria-pressed", x === b)); ver(); }));
    f.querySelector("[data-buscar]").addEventListener("input", (ev) => { const q = ev.target.value.trim().toLowerCase(); f.querySelectorAll(".reof-personas label").forEach((l) => { l.hidden = !l.dataset.n.includes(q); }); });
    f.addEventListener("submit", (ev) => {
      ev.preventDefault();
      const cuerpo = {
        tipo: t, titulo: el.titulo.value, motivo: t === "extraordinaria" ? el.motivo.value : "", hora: el.hora.value, duracion_min: Number(el.duracion_min.value), lugar: el.lugar.value, enlace: el.enlace.value,
        orden_dia: el.orden.value.split("\n"), convocados: el.todos.checked ? "todos" : [...f.querySelectorAll(".reof-personas input:checked")].map((x) => Number(x.value)), avisar: el.avisar.checked,
      };
      if (serie) Object.assign(cuerpo, { frecuencia: { s: "semanal", o: "mensual_semana", d: "mensual_dia" }[el.patron.value.slice(1)], intervalo: Number(el.patron.value[0]), dia_semana: Number(el.dia_semana.value), semana_mes: Number(el.semana_mes.value), dia_mes: Number(el.dia_mes.value), desde: el.desde.value, hasta: el.hasta.value || null });
      else cuerpo.fecha = el.fecha.value;
      accion(f.querySelector('[type="submit"]'), async () => {
        const x = await pedir(serie ? (r ? `/series/${r.id}` : "/series") : r ? `/${r.id}` : "", r ? "PUT" : "POST", cuerpo);
        dlg.close();
        const cuando = serie ? x.primera : cuerpo.fecha;
        if (cuando) C.mes = cuando.slice(0, 7);
        aviso((r ? "Cambios guardados." : serie ? "Reuniones periódicas creadas." : "Reunión convocada.") + mensajeCorreo(x.correo));
        if (x.solapes && x.solapes.length) aviso(`Ojo: coincide con ${x.solapes.join(", ")}.`, "error");
        cargarCalendario();
      });
    });
    el.titulo.focus();
  }

  function clicCalendario(ev) {
    const b = ev.target.closest("button"); if (!b) return;
    const d = b.dataset;
    if (d.mes !== undefined) { if (d.mes === "0") C.mes = hoyMadrid().slice(0, 7); else { const x = D(C.mes + "-01"); x.setUTCMonth(x.getUTCMonth() + Number(d.mes)); C.mes = ymd(x).slice(0, 7); } cargarCalendario(); }
    else if (d.dif !== undefined) ventana(`${cab("Tipos de reunión", "Los tres pueden tener acta oficial, asistencia y tareas.")}<div class="reof-difs">${Object.entries(QUE_ES).map(([k, [corto, texto, ej]]) => `<section class="t-${k}"><h5><span class="reof-etq t-${k}">${TIPO[k]}</span>${corto}</h5><p>${texto}</p><p class="reof-sub">Ejemplo: ${ej[0].toLowerCase()}${ej.slice(1)}</p></section>`).join("")}</div>`);
    else if (d.vista) { C.vista = d.vista; pintarCalendario(); }
    else if (d.tipo !== undefined) { C.tipo = d.tipo; pintarCalendario(); }
    else if (d.ver) detalle(porId(d.ver));
    else if (d.nueva) formulario("extraordinaria", null, d.nueva);
    else if (d.crear) formulario(d.crear);
    else if (d.serie) formulario("serie", C.datos.series.find((s) => s.id === Number(d.serie)));
    else if (d.serieFin) { const s = C.datos.series.find((x) => x.id === Number(d.serieFin)); confirmarEnVentana("Terminar la reunión periódica", `«${e(s.titulo)}» dejará de repetirse y se quitarán sus fechas futuras. Las reuniones ya celebradas y sus actas se conservan.`, "Terminar la serie", { avisar: true }, async (v) => { const x = await pedir(`/series/${s.id}${v.avisar ? "" : "?avisar=0"}`, "DELETE"); dlg.close(); aviso("Serie terminada." + mensajeCorreo(x.correo)); cargarCalendario(); }); }
    else if (d.ics !== undefined) { const l = C.datos.reuniones.filter((r) => r.fecha.startsWith(C.mes) && r.estado !== "cancelada" && (!C.tipo || r.tipo === C.tipo)); if (l.length) ics(l, `reuniones-${C.mes}.ics`); else aviso("No hay reuniones este mes.", "error"); }
  }

  // ============================================================
  // ACTAS
  // ============================================================
  const A = { lista: null, q: "", abierta: null };
  async function cargarActas() {
    if (!raizActas) return;
    if (A.abierta) return;
    if (!A.lista) raizActas.innerHTML = '<p class="reun-vacio">Cargando actas…</p>';
    try { A.lista = await pedir("/actas"); pintarActas(); } catch (x) { raizActas.innerHTML = `<p class="reun-vacio">No se pudieron cargar las actas: ${e(x.message)}</p>`; }
  }
  function filasLibro() {
    const q = A.q.trim().toLowerCase(), l = A.lista.actas.filter((a) => a.estado === "cerrada" && (!q || `${a.numero} ${a.titulo} ${corta(a.fecha)}`.toLowerCase().includes(q)));
    if (!l.length) return q ? vacio("buscar", "Sin resultados", "Ningún acta coincide con la búsqueda.") : vacio("acta", "El libro está en blanco", "Aquí quedarán, numeradas y en orden, las actas que se vayan cerrando.");
    let anio = "";
    return `<div class="reof-libro">${l.map((a) => {
      const [an, num] = a.numero.split("/"), cabecera = an !== anio ? `<h5 class="reof-anio">${e(an)}</h5>` : ""; anio = an;
      return `${cabecera}<button type="button" class="t-${a.tipo}" data-abrir="${a.reunion_id}"><span class="reof-num"><small>Acta</small><b>${e(num || an)}</b></span><span class="reof-item-c"><span class="reof-item-t">${e(a.titulo)}</span><span class="reof-datos"><span>${ico("calendario")}${larga(a.fecha)}</span></span></span>
        <span class="reof-marcas"><span class="reof-etq t-${a.tipo}">${TIPO[a.tipo]}</span>${a.conformes ? `<span class="reof-etq ok">${a.conformes} conforme${a.conformes === 1 ? "" : "s"}</span>` : ""}${a.reservas ? `<span class="reof-etq ojo">${a.reservas} con reserva</span>` : ""}${a.diligencias ? `<span class="reof-etq">${a.diligencias} rectificaci${a.diligencias === 1 ? "ón" : "ones"}</span>` : ""}</span>${ico("der")}</button>`;
    }).join("")}</div>`;
  }
  function pintarActas() {
    const L = A.lista, borr = L.actas.filter((a) => a.estado === "borrador");
    const fila = (r, id, txt, borrador) => `<article class="${borrador ? "" : "falta"}">${hoja(r.fecha, r.tipo)}<div class="reof-item-c"><small>${borrador ? "Borrador a medias" : "Falta el acta"}</small><h5>${e(r.titulo)}</h5></div><button type="button" class="reof-bt${borrador ? "" : " pri"}" data-abrir="${id}">${ico("lapiz")}${txt}</button></article>`;
    const pend = L.responsable ? borr.map((a) => fila(a, a.reunion_id, "Continuar", true)).concat(L.sin_acta.map((r) => fila(r, r.id, "Levantar acta"))) : [];
    raizActas.innerHTML = `
      ${pend.length ? `<section class="reof-pend" aria-label="Actas por terminar">${pend.join("")}</section>` : ""}
      <div class="reof-capas${L.tareas.length ? "" : " sola"}">
      <section class="reof-caja reof-cal"><div class="reof-barra"><h4 class="reof-mes-t">Libro de actas</h4><label class="reof-buscar">${ico("buscar")}<input type="search" class="reof-busca" placeholder="Número, asunto o fecha" aria-label="Buscar en el libro de actas" value="${e(A.q)}"></label></div>
      <div data-libro>${filasLibro()}</div></section>
      ${L.tareas.length ? `<aside class="reof-lado"><section class="reof-caja"><h4 class="reof-h">Tareas pendientes <span>${L.tareas.length}</span></h4><ul class="reof-tareas">${L.tareas.map((t) => `<li><label class="reof-check"><input type="checkbox" data-tarea="${t.id}"> <span>${e(t.texto)}<small>${[t.responsable_nombre && e(t.responsable_nombre), t.plazo && `${t.vencida ? "<b>vencida el" : "antes del"} ${corta(t.plazo)}${t.vencida ? "</b>" : ""}`, `acta ${e(t.numero)}`].filter(Boolean).join(" · ")}</small></span></label></li>`).join("")}</ul></section></aside>` : ""}</div>`;
    raizActas.querySelector(".reof-busca").addEventListener("input", (ev) => { A.q = ev.target.value; raizActas.querySelector("[data-libro]").innerHTML = filasLibro(); });
  }
  async function clicActas(ev) {
    const b = ev.target.closest("[data-abrir]");
    if (b) return abrirActa(Number(b.dataset.abrir));
    const t = ev.target.closest("[data-tarea]");
    if (t) { try { await pedir(`/tareas/${t.dataset.tarea}`, "PUT", { hecha: t.checked }); aviso(t.checked ? "Tarea hecha." : "Tarea pendiente de nuevo."); if (t.checked) t.closest("li").classList.add("hecha"); else t.closest("li").classList.remove("hecha"); } catch (x) { t.checked = !t.checked; aviso(x.message, "error"); } }
  }

  async function abrirActa(id) {
    irA("actas");
    A.abierta = { id };
    raizActas.innerHTML = '<p class="reun-vacio">Abriendo el acta…</p>';
    try {
      const d = await pedir(`/${id}/acta`);
      A.abierta = { id, ...d, version: d.acta.version, sucio: false };
      if (d.acta.estado === "cerrada") pintarActaCerrada(); else await editorActa();
    } catch (x) { A.abierta = null; aviso(x.message, "error"); cargarActas(); }
  }
  async function volver() {
    const a = A.abierta;
    if (a && a.sucio && !(await guardarActa(true))) { if (!(await EOF.confirmar("No se han podido guardar los últimos cambios del acta. ¿Salir y perderlos?", { peligroso: true, textoConfirmar: "Salir sin guardar" }))) return; }
    if (a) clearTimeout(a.reloj);
    A.abierta = null; A.lista = null; cargarActas(); if (C.datos) cargarCalendario();
  }

  // ----- borrador -----
  async function editorActa() {
    const a = A.abierta, r = a.reunion, c = a.acta.contenido;
    if (!C.datos) C.datos = await pedir("");
    const eq = C.datos.equipo, nombres = `<datalist id="reofNombres">${eq.map((u) => `<option value="${e(u.nombre)}">`).join("")}</datalist>`;
    const asis = (x) => `<tr data-as data-uid="${x.uid || ""}"><td data-ini="${e(iniciales(x.nombre))}">${e(x.nombre)}</td><td><select class="an-input" aria-label="Asistencia de ${e(x.nombre)}">${Object.entries(ASIS).map(([k, t]) => `<option value="${k}"${x.estado === k ? " selected" : ""}>${t}</option>`).join("")}</select></td><td><input class="an-input" maxlength="160" value="${e(x.nota || "")}" placeholder="Nota" aria-label="Nota"></td><td><button type="button" class="reof-x" data-quitar="tr" aria-label="Quitar a ${e(x.nombre)}">×</button></td></tr>`;
    const punto = (p) => `<article class="reof-punto" data-punto><div class="reof-punto-cab"><span data-num></span><input class="an-input" data-c="titulo" maxlength="300" value="${e(p.titulo)}" placeholder="Punto del orden del día" aria-label="Título del punto"><button type="button" class="reof-x" data-sube aria-label="Subir">↑</button><button type="button" class="reof-x" data-quitar="article" aria-label="Quitar el punto">×</button></div>
      <label class="an-label">Qué se trató<textarea class="an-input" rows="3" data-c="deliberacion" maxlength="6000">${e(p.deliberacion)}</textarea></label><label class="an-label">Acuerdo adoptado<textarea class="an-input" rows="2" data-c="acuerdo" maxlength="3000">${e(p.acuerdo)}</textarea></label>
      <div class="reof-votos"><span>Votación (si la hubo)</span>${[["favor", "A favor"], ["contra", "En contra"], ["abstencion", "Abstenciones"]].map(([k, t]) => `<label>${t}<input class="an-input" type="number" min="0" max="999" data-v="${k}" value="${p.votos ? p.votos[k] : ""}"></label>`).join("")}</div></article>`;
    const tarea = (t) => `<div class="reof-tarea" data-tar><input class="an-input" data-c="texto" maxlength="400" value="${e(t.texto)}" placeholder="Qué hay que hacer" aria-label="Tarea"><select class="an-input" data-c="responsable_uid" aria-label="Responsable de la tarea"><option value="">Sin asignar</option>${eq.map((u) => `<option value="${u.uid}"${Number(t.responsable_uid) === u.uid ? " selected" : ""}>${e(u.nombre)}</option>`).join("")}</select><input class="an-input" type="date" data-c="plazo" value="${e(t.plazo)}" aria-label="Plazo"><button type="button" class="reof-x" data-quitar="div" aria-label="Quitar la tarea">×</button></div>`;
    raizActas.innerHTML = `<div class="reof-acta" data-editor>${nombres}
      <div class="reof-barra"><button type="button" class="an-btn an-btn-sec" data-volver>${ico("izq")}Libro de actas</button><span class="reof-estado" role="status" data-estado>${a.acta.id ? "Borrador guardado" : "Borrador nuevo, sin guardar"}</span></div>
      <div class="reof-acta-t">${hoja(r.fecha, r.tipo)}<div><h3>${e(r.titulo)}</h3><p class="reof-datos"><span class="reof-etq t-${r.tipo}">${TIPO[r.tipo]}</span><span>${larga(r.fecha)}, ${r.hora}–${r.fin}</span></p></div></div>
      <section class="an-card"><h4>Datos de la sesión</h4><div class="reof-form">
        <div class="reof-dosc"><label class="an-label">Empezó a las<input class="an-input" type="time" data-g="hora_inicio" value="${e(c.hora_inicio)}"></label><label class="an-label">Terminó a las<input class="an-input" type="time" data-g="hora_fin" value="${e(c.hora_fin)}"></label></div>
        <label class="an-label">Lugar<input class="an-input" data-g="lugar" maxlength="200" value="${e(c.lugar)}"></label>
        <label class="an-label">Preside<input class="an-input" data-g="preside" maxlength="80" list="reofNombres" value="${e(c.preside)}"></label><label class="an-label">Levanta acta<input class="an-input" data-g="secretaria" maxlength="80" list="reofNombres" value="${e(c.secretaria)}"></label></div></section>
      <section class="an-card"><h4>Asistencia <small data-presentes></small></h4><div class="reof-tabla"><table class="reof-asis"><tbody data-asistentes>${c.asistentes.map(asis).join("")}</tbody></table></div><div class="reof-anadir"><input class="an-input" list="reofNombres" maxlength="80" placeholder="Añadir a otra persona" aria-label="Añadir a otra persona" data-nuevo-as><button type="button" class="an-btn an-btn-sec" data-add-as>Añadir</button></div></section>
      <section class="an-card"><h4>Orden del día y acuerdos</h4><div data-puntos>${(c.puntos.length ? c.puntos : [{ titulo: "", deliberacion: "", acuerdo: "" }]).map(punto).join("")}</div><button type="button" class="an-btn an-btn-sec" data-add-punto>Añadir punto</button></section>
      <section class="an-card"><h4>Tareas acordadas</h4><p class="reof-sub">Al cerrar el acta pasan a «Tareas pendientes» de cada persona.</p><div data-tareas>${c.tareas.map(tarea).join("")}</div><button type="button" class="an-btn an-btn-sec" data-add-tarea>Añadir tarea</button></section>
      <section class="an-card"><h4>Ruegos, preguntas y observaciones</h4><label class="an-label">Ruegos y preguntas<textarea class="an-input" rows="3" data-g="ruegos" maxlength="6000">${e(c.ruegos)}</textarea></label><label class="an-label">Observaciones<textarea class="an-input" rows="2" data-g="observaciones" maxlength="3000">${e(c.observaciones)}</textarea></label></section>
      ${ERR}
      <div class="reof-pie fija"><button type="button" class="an-btn an-btn-sec reof-peligro" data-descartar${a.acta.id ? "" : " hidden"}>Descartar borrador</button><button type="button" class="an-btn an-btn-sec" data-pdf>Vista previa en PDF</button><button type="button" class="an-btn an-btn-sec" data-guardar>Guardar borrador</button><button type="button" class="an-btn an-btn-pri" data-cerrar-acta>Cerrar el acta</button></div></div>`;
    const E = raizActas.querySelector("[data-editor]"), q = (s) => E.querySelector(s);
    const recontar = () => {
      E.querySelectorAll("[data-num]").forEach((x, i) => { x.textContent = i + 1; });
      const n = [...E.querySelectorAll("[data-as] select")].filter((s) => ["presente", "tarde"].includes(s.value)).length;
      q("[data-presentes]").textContent = `${n} presente${n === 1 ? "" : "s"}`;
    };
    const sucio = () => { a.sucio = true; q("[data-error]").hidden = true; q("[data-estado]").textContent = "Cambios sin guardar"; recontar(); clearTimeout(a.reloj); a.reloj = setTimeout(() => guardarActa(true), 4000); };
    recontar();
    E.addEventListener("input", (ev) => { if (!ev.target.matches("[data-nuevo-as]")) sucio(); });
    E.addEventListener("click", (ev) => {
      const b = ev.target.closest("button"); if (!b) return;
      const d = b.dataset, html = (s, h) => { q(s).insertAdjacentHTML("beforeend", h); sucio(); };
      if (d.volver !== undefined) volver();
      else if (d.quitar) { b.closest(d.quitar).remove(); sucio(); }
      else if (d.sube !== undefined) { const p = b.closest("[data-punto]"); if (p.previousElementSibling) { p.parentNode.insertBefore(p, p.previousElementSibling); sucio(); } }
      else if (d.addPunto !== undefined) html("[data-puntos]", punto({ titulo: "", deliberacion: "", acuerdo: "" }));
      else if (d.addTarea !== undefined) html("[data-tareas]", tarea({ texto: "", plazo: "" }));
      else if (d.addAs !== undefined) { const i = q("[data-nuevo-as]"), n = i.value.trim(); if (n) { const u = eq.find((x) => x.nombre.toLowerCase() === n.toLowerCase()); i.value = ""; if (u && q(`[data-as][data-uid="${u.uid}"]`)) return aviso(`${u.nombre} ya está en la lista.`, "error"); html("[data-asistentes]", asis({ uid: u ? u.uid : null, nombre: u ? u.nombre : n, estado: "presente" })); } }
      else if (d.guardar !== undefined) accion(b, () => guardarActa(false));
      else if (d.pdf !== undefined) verPdf({ reunion: r, contenido: leerActa(), fechaTexto: larga(r.fecha) }, `borrador-acta-${r.fecha}.pdf`);
      else if (d.descartar !== undefined) confirmarEnVentana("Descartar el borrador", "Se borrará lo escrito en este acta. No se puede deshacer.", "Descartar", {}, async () => { clearTimeout(a.reloj); await pedir(`/${a.id}/acta`, "DELETE"); dlg.close(); a.sucio = false; volver(); });
      else if (d.cerrarActa !== undefined) accion(b, async () => {
        await guardarActa(false, true);
        confirmarEnVentana("Cerrar el acta", "Recibirá su número oficial y ya no se podrá modificar: los errores se corrigen añadiendo una rectificación. Los asistentes podrán leerla y dar su conformidad.", "Cerrar el acta", { avisar: true }, async (v) => {
          let x;
          try { x = await pedir(`/${a.id}/acta/cerrar`, "POST", { version: a.version, avisar: v.avisar }); }
          catch (err) {
            // El detalle de lo que falta se enseña en el propio acta, que es donde hay que completarlo.
            const faltan = faltasLocales(); dlg.close(); const caja = q("[data-error]");
            caja.innerHTML = e(err.message) + (faltan.length ? `<ul>${faltan.map((f) => `<li>${e(f)}</li>`).join("")}</ul>` : ""); caja.hidden = false; caja.scrollIntoView({ block: "center" }); return;
          }
          dlg.close(); aviso(`Acta ${x.numero} cerrada.` + mensajeCorreo(x.correo)); a.sucio = false; abrirActa(a.id);
        });
      });
    });
  }
  function leerActa() {
    const E = raizActas.querySelector("[data-editor]"), o = {};
    E.querySelectorAll("[data-g]").forEach((x) => { o[x.dataset.g] = x.value.trim(); });
    o.asistentes = [...E.querySelectorAll("[data-as]")].map((t) => ({ uid: Number(t.dataset.uid) || null, nombre: t.cells[0].textContent, estado: t.querySelector("select").value, nota: t.querySelector("input").value }));
    o.puntos = [...E.querySelectorAll("[data-punto]")].map((p) => { const x = {}; p.querySelectorAll("[data-c]").forEach((i) => { x[i.dataset.c] = i.value.trim(); }); const v = {}; let hay = false; p.querySelectorAll("[data-v]").forEach((i) => { v[i.dataset.v] = Number(i.value) || 0; if (i.value !== "") hay = true; }); x.votos = hay ? v : null; return x; }).filter((p) => p.titulo || p.deliberacion || p.acuerdo);
    o.tareas = [...E.querySelectorAll("[data-tar]")].map((p) => { const s = p.querySelector("select"); return { texto: p.querySelector('[data-c="texto"]').value.trim(), responsable_uid: Number(s.value) || null, responsable: s.value ? s.selectedOptions[0].textContent : "", plazo: p.querySelector('[data-c="plazo"]').value }; }).filter((t) => t.texto);
    return o;
  }
  // Mismas comprobaciones que faltasDelActa() en el servidor, que es quien decide.
  function faltasLocales() {
    const c = leerActa(), r = A.abierta.reunion, f = [], n = c.asistentes.filter((x) => ["presente", "tarde"].includes(x.estado)).length;
    if (C.datos && `${r.fecha}T${r.hora}` > C.datos.ahora) f.push("La reunión todavía no se ha celebrado");
    if (!c.hora_inicio || !c.hora_fin) f.push("Hora de inicio y de fin");
    if (!c.preside) f.push("Quién preside");
    if (!c.secretaria) f.push("Quién levanta acta");
    if (!n) f.push("Al menos una persona presente");
    if (!c.puntos.length) f.push("Al menos un punto tratado");
    c.puntos.forEach((p, i) => { if (!p.titulo) f.push(`El título del punto ${i + 1}`); if (!p.deliberacion && !p.acuerdo) f.push(`Qué se trató o se acordó en el punto ${i + 1}`); if (p.votos && p.votos.favor + p.votos.contra + p.votos.abstencion > n) f.push(`Los votos del punto ${i + 1} suman más que los presentes (${n})`); });
    return f;
  }
  async function guardarActa(auto, lanzar) {
    const a = A.abierta;
    if (!a || !raizActas.querySelector("[data-editor]")) return false;
    clearTimeout(a.reloj);
    while (a.guardando) await a.guardando.catch(() => {}); // nunca dos guardados a la vez: chocarían de versión
    if (!a.sucio && a.acta.id && lanzar) return true;
    const est = raizActas.querySelector("[data-estado]");
    est.textContent = "Guardando…"; a.sucio = false;
    a.guardando = pedir(`/${a.id}/acta`, "PUT", { version: a.version, contenido: leerActa() });
    try {
      const x = await a.guardando;
      a.version = x.version; a.acta.id = a.acta.id || true;
      const d = raizActas.querySelector("[data-descartar]"); if (d) d.hidden = false;
      est.textContent = a.sucio ? "Cambios sin guardar" : `Guardado a las ${new Date().toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" })}`;
      return true;
    } catch (x) {
      a.sucio = true; est.textContent = "No se ha podido guardar: " + x.message;
      if (!auto) throw x;
      return false;
    } finally { a.guardando = null; }
  }

  // ----- acta cerrada -----
  function pintarActaCerrada() {
    const a = A.abierta, x = a.acta, c = x.contenido, r = c.reunion || a.reunion, grupo = (l) => c.asistentes.filter((p) => l.includes(p.estado));
    const gente = (t, l) => l.length ? `<div class="todo"><dt>${t} (${l.length})</dt><dd class="reof-gentes">${l.map((p) => persona(p.nombre, [p.estado === "tarde" ? "llegó más tarde" : "", e(p.nota || "")].filter(Boolean).join(", "))).join("")}</dd></div>` : "";
    const txt = (t) => e(t).replace(/\n/g, "<br>"), dd = (t, v, todo) => v ? `<div${todo ? ' class="todo"' : ""}><dt>${t}</dt><dd>${e(v)}</dd></div>` : "";
    raizActas.innerHTML = `<div class="reof-acta">
      <div class="reof-barra"><button type="button" class="an-btn an-btn-sec" data-volver>${ico("izq")}Libro de actas</button><div class="reof-acc"><button type="button" class="an-btn an-btn-sec" data-pdf>${ico("bajar")}Descargar PDF</button>${x.responsable ? '<button type="button" class="an-btn an-btn-sec" data-dil>Añadir rectificación</button>' : ""}</div></div>
      ${x.integra ? "" : '<div class="reof-error" role="alert">El contenido guardado no coincide con la huella con la que se cerró este acta. Alguien ha cambiado la base de datos por fuera del panel.</div>'}
      <article class="reof-doc"><div class="reof-membrete"><img src="/img/logo.png" alt="" width="64" height="64"><div><p>ELOTROFÚTBOLTV</p><small>Libro de actas oficiales</small></div><p class="reof-doc-n"><small>Acta n.º</small>${e(x.numero)}</p></div><div class="reof-doc-in">
        <div class="reof-doc-t"><span class="reof-etq t-${r.tipo}">${TIPO[r.tipo]}</span><h3>${e(r.titulo)}</h3></div>
        <dl class="reof-dl">${dd("Fecha", larga(r.fecha))}${dd("Horario", `De ${c.hora_inicio} a ${c.hora_fin}`)}${dd("Lugar", c.lugar)}${dd("Preside", c.preside)}${dd("Levanta acta", c.secretaria)}${dd("Motivo", r.motivo, 1)}${gente("Presentes", grupo(["presente", "tarde"]))}${gente("Excusados", grupo(["excusado"]))}${gente("Ausentes", grupo(["ausente"]))}</dl>
        <h4>Orden del día y acuerdos</h4><ol class="reof-puntos">${c.puntos.map((p) => `<li><b>${e(p.titulo)}</b>${p.deliberacion ? `<p>${txt(p.deliberacion)}</p>` : ""}${p.acuerdo ? `<div class="reof-acuerdo"><b>Acuerdo</b><p>${txt(p.acuerdo)}</p></div>` : ""}${p.votos ? `<p class="reof-voto"><span class="f">${p.votos.favor} a favor</span><span class="c">${p.votos.contra} en contra</span><span>${p.votos.abstencion} ${p.votos.abstencion === 1 ? "abstención" : "abstenciones"}</span></p>` : ""}</li>`).join("")}</ol>
        ${x.tareas.length ? `<h4>Tareas acordadas</h4><ul>${x.tareas.map((t) => `<li>${e(t.texto)}${t.responsable_nombre ? ` — ${e(t.responsable_nombre)}` : ""}${t.plazo ? `, antes del ${corta(t.plazo)}` : ""}${t.hecha ? ` <span class="reof-etq ok">Hecha</span>` : ""}</li>`).join("")}</ul>` : ""}
        ${c.ruegos ? `<h4>Ruegos y preguntas</h4><p>${txt(c.ruegos)}</p>` : ""}${c.observaciones ? `<h4>Observaciones</h4><p>${txt(c.observaciones)}</p>` : ""}
        ${x.diligencias.length ? `<h4>Diligencias de rectificación</h4>${x.diligencias.map((d) => `<div class="reof-acuerdo rect"><b>${instante(d.created_at)} · ${e(d.autor_nombre)}</b><p>${txt(d.texto)}</p></div>`).join("")}` : ""}
        <h4>Conformidad de los asistentes</h4>${x.conformidades.length ? `<div class="reof-firmas">${x.conformidades.map((f) => persona(f.nombre, `${f.conforme ? "Conforme" : "Con reserva"} · ${instante(f.firmada_at)}${f.reserva ? `<br>${txt(f.reserva)}` : ""}`, f.conforme ? "si" : "ojo")).join("")}</div>` : '<p class="reof-sub">Todavía no ha firmado nadie.</p>'}
        <div class="reof-doc-pie">${ico("sello")}<p>Cerrada el ${instante(x.cerrada_at)} por ${e(x.cerrada_por)}.<br>Huella SHA-256: <code>${e(x.hash)}</code>${x.integra ? " · contenido íntegro" : ""}</p></div></div></article>
      ${x.puede_firmar ? '<section class="an-card reof-firma"><h4>Tu conformidad</h4><p>Estuviste en esta reunión. ¿El acta recoge lo que se trató?</p><textarea class="an-input" rows="3" maxlength="1000" placeholder="Explica qué no es correcto" data-reserva hidden aria-label="Reserva"></textarea><div class="reof-acc"><button type="button" class="an-btn an-btn-pri" data-firma="1">Doy mi conformidad</button><button type="button" class="an-btn an-btn-sec" data-firma="0">Tengo una reserva</button></div></section>' : ""}${ERR}</div>`;
    raizActas.scrollIntoView({ block: "start" });
    raizActas.querySelector(".reof-acta").addEventListener("click", (ev) => {
      const b = ev.target.closest("button"); if (!b) return; const d = b.dataset;
      if (d.volver !== undefined) volver();
      else if (d.pdf !== undefined) verPdf({ numero: x.numero, reunion: r, contenido: c, fechaTexto: larga(r.fecha), hash: x.hash, cerrada_por: x.cerrada_por, cerradaTexto: instante(x.cerrada_at), conformidades: x.conformidades.map((f) => ({ ...f, fechaTexto: instante(f.firmada_at) })), diligencias: x.diligencias.map((f) => ({ ...f, fechaTexto: instante(f.created_at) })) }, `acta-${x.numero.replace("/", "-")}.pdf`);
      else if (d.firma !== undefined) {
        const t = raizActas.querySelector("[data-reserva]");
        if (d.firma === "0" && t.hidden) { t.hidden = false; t.focus(); b.textContent = "Enviar mi reserva"; return; }
        accion(b, async () => { await pedir(`/${a.id}/acta/conformidad`, "POST", { conforme: d.firma === "1", reserva: t.value }); aviso(d.firma === "1" ? "Conformidad registrada." : "Reserva registrada."); abrirActa(a.id); });
      } else if (d.dil !== undefined) {
        ventana(`${cab("Añadir una rectificación", "El acta no cambia: la rectificación se añade al final, con tu nombre y la fecha.")}<label class="an-label">Qué se rectifica<textarea class="an-input" rows="5" maxlength="3000"></textarea></label>${ERR}<div class="reof-pie"><button type="button" class="an-btn an-btn-sec" data-cerrar>Cancelar</button><button type="button" class="an-btn an-btn-pri" data-ok>Añadir</button></div>`, "peq");
        const ok = dlg.querySelector("[data-ok]"); ok.addEventListener("click", () => accion(ok, async () => { await pedir(`/${a.id}/acta/diligencia`, "POST", { texto: dlg.querySelector("textarea").value }); dlg.close(); aviso("Rectificación añadida."); abrirActa(a.id); }));
      }
    });
  }
  function verPdf(datos, nombre) { try { descargar(EOFActaPdf.crear(datos), nombre); } catch (x) { aviso("No se pudo crear el PDF: " + x.message, "error"); } }

  // ---------- montaje ----------
  let irA = () => {};
  function montar(cal, act, esGestion, cambiar) {
    raiz = cal; raizActas = act; gestion = esGestion; irA = cambiar;
    if (!cal.dataset.montado) { cal.dataset.montado = "1"; cal.addEventListener("click", clicCalendario); document.getElementById("reofProx").addEventListener("click", clicCalendario); act.addEventListener("click", clicActas); }
  }
  // Sección propia «Reuniones del medio»: los Responsables gestionan; el resto consulta, responde y firma.
  function iniciarSeccion() {
    const panel = document.getElementById("panel-reunionesMedio"), nav = document.getElementById("reofTabs");
    if (!panel || !nav) return;
    const cal = document.getElementById("reofCalendario"), act = document.getElementById("reofActas"), tabs = [...nav.querySelectorAll("[data-eq]")];
    const poner = (s) => { tabs.forEach((b) => { b.classList.toggle("activo", b.dataset.eq === s); b.setAttribute("aria-pressed", b.dataset.eq === s); }); cal.hidden = s !== "oficial"; act.hidden = s !== "actas"; };
    nav.addEventListener("click", (ev) => { const b = ev.target.closest("[data-eq]"); if (!b) return; poner(b.dataset.eq); if (b.dataset.eq === "actas") cargarActas(); else cargarCalendario(); });
    let abierta = false;
    const abrir = () => {
      const ahora = panel.classList.contains("activo"); if (ahora === abierta) return; abierta = ahora; if (!ahora) return;
      montar(cal, act, USER.rol === "admin", poner);
      if (act.hidden) cargarCalendario(); else { cargarActas(); cargarProximas(); }
    };
    new MutationObserver(abrir).observe(panel, { attributes: true, attributeFilter: ["class"] });
    abrir();
  }
  window.addEventListener("beforeunload", (ev) => { if (A.abierta && A.abierta.sucio) { ev.preventDefault(); ev.returnValue = ""; } });
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", iniciarSeccion); else iniciarSeccion();
})();
