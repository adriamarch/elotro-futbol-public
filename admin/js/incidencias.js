// ---------- Incidencias de colaboradores ----------
// Pestaña "Incidencias" del panel. Backend: rutas /api/incidencias* (worker/src/incidencias.js,
// esquema en worker/migracion_incidencias_colaboradores.sql).
//
//  · Responsable (admin): ve todas, las registra, edita, resuelve, descarta, reabre y borra.
//  · Redactor / fotógrafo: ve solo las suyas ("Mis incidencias"), las marca como enterado y envía
//    su descargo. La nota interna nunca le llega (el servidor ya la quita).
//
// Depende de globales de admin.js / ui-alertas.js:
//   apiFetch(path, options) -> JSON o lanza Error con el mensaje del servidor
//   window.EOF.toast / window.EOF.confirmar
(function () {
  "use strict";

  const panel = document.getElementById("panel-incidencias");
  if (!panel) return;

  // Tipos agrupados: [clave, etiqueta, gravedad orientativa]. Las claves y etiquetas deben
  // coincidir con CATEGORIAS de worker/src/incidencias.js (que es quien valida).
  const TIPOS = [
    ["Plazos y entregas", [
      ["plazo", "Entrega fuera de plazo", "moderada"],
      ["sin_entrega", "No entrega lo asignado", "grave"],
      ["entrega_incompleta", "Entrega incompleta", "moderada"],
      ["sin_aviso_retraso", "No avisa de un retraso", "moderada"],
      ["abandono_tarea", "Deja una tarea a medias", "grave"],
      ["incumple_compromiso", "Incumple un compromiso aceptado", "grave"],
      ["inactividad", "Inactividad prolongada sin avisar", "grave"],
    ]],
    ["Asistencia y coberturas", [
      ["ausencia", "Ausencia / no cubre lo asignado", "grave"],
      ["cancelacion_tardia", "Cancela fuera de plazo", "grave"],
      ["llega_tarde", "Llega tarde a la cobertura", "moderada"],
      ["se_va_antes", "Se va antes de tiempo", "grave"],
      ["no_confirma", "No confirma su asistencia", "moderada"],
      ["falta_reunion", "Falta a una reunión sin avisar", "moderada"],
      ["abandona_cobertura", "Abandona la cobertura", "grave"],
      ["no_minuto_a_minuto", "No hace el minuto a minuto asignado", "grave"],
      ["cambio_sin_avisar", "Cambia su turno o partido sin avisar", "grave"],
    ]],
    ["Redacción", [
      ["calidad", "Calidad del contenido", "moderada"],
      ["ortografia", "Faltas de ortografía o redacción", "moderada"],
      ["datos_erroneos", "Datos erróneos publicados", "grave"],
      ["sin_contrastar", "Información sin contrastar", "grave"],
      ["titular_enganoso", "Titular engañoso o sensacionalista", "grave"],
      ["plagio", "Plagio o texto copiado", "grave"],
      ["opinion_informacion", "Mezcla opinión con información", "moderada"],
      ["formato", "Formato, categoría o etiquetas mal puestos", "moderada"],
      ["sin_corregir", "No aplica las correcciones pedidas", "grave"],
      ["duplicado", "Noticia duplicada", "moderada"],
      ["sin_fuente", "No cita la fuente", "grave"],
      ["rectificacion", "No rectifica un error señalado", "grave"],
      ["marcador_erroneo", "Resultado o marcador erróneo", "grave"],
    ]],
    ["Fotografía y vídeo", [
      ["foto_calidad", "Material de baja calidad", "moderada"],
      ["foto_seleccion", "Sube fotos sin seleccionar ni editar", "moderada"],
      ["foto_ajena", "Usa material ajeno sin permiso", "grave"],
      ["sin_credito", "Falta el crédito del autor", "moderada"],
      ["foto_sensible", "Imagen sensible o de menores mal tratada", "grave"],
      ["foto_tarde", "Entrega las fotos tarde", "moderada"],
      ["foto_marca", "Sube material con marcas de agua ajenas", "grave"],
      ["foto_venta", "Vende o cede fotos sin permiso", "grave"],
    ]],
    ["Acreditaciones", [
      ["acred_sin_usar", "Acreditación sin usar y sin avisar", "grave"],
      ["acred_sin_contenido", "Usa la acreditación y no entrega nada", "grave"],
      ["acred_cedida", "Cede o presta la acreditación", "grave"],
      ["zona_no_autorizada", "Accede a zonas no autorizadas", "grave"],
      ["acompanantes", "Lleva acompañantes sin autorización", "grave"],
      ["normas_club", "Incumple las normas del club", "grave"],
      ["queja_club", "Queja formal de un club", "grave"],
      ["datos_falsos", "Facilita datos falsos", "grave"],
    ]],
    ["Línea editorial y uso de contenidos", [
      ["normas", "Incumple la línea editorial o las normas", "grave"],
      ["neutralidad", "Muestra apoyo a un equipo en la cobertura", "grave"],
      ["publica_antes", "Difunde contenido antes que el medio", "grave"],
      ["otro_medio", "Cede contenido a terceros sin permiso", "grave"],
      ["uso_nombre", "Habla en nombre del medio sin permiso", "grave"],
      ["regalos", "Acepta regalos o favores", "grave"],
      ["contenido_no_autorizado", "Publica sin revisión o autorización", "grave"],
      ["conflicto_interes", "Conflicto de interés no comunicado", "grave"],
      ["publicidad", "Publicidad personal o de terceros sin permiso", "grave"],
    ]],
    ["Conducta y comunicación", [
      ["conducta", "Conducta con el equipo", "grave"],
      ["falta_respeto", "Falta de respeto", "grave"],
      ["discriminacion", "Comentarios discriminatorios", "grave"],
      ["mala_imagen", "Daña la imagen del medio en público", "grave"],
      ["sin_respuesta", "No responde a los mensajes", "moderada"],
      ["no_sigue_indicaciones", "No sigue las indicaciones", "grave"],
      ["alcohol", "Consumo de alcohol u otras sustancias en el recinto", "grave"],
    ]],
    ["Seguridad y privacidad", [
      ["confidencialidad", "Revela información interna", "grave"],
      ["datos_personales", "Uso indebido de datos personales", "grave"],
      ["cuenta_compartida", "Comparte su cuenta o contraseña", "grave"],
      ["mal_uso_panel", "Mal uso del panel", "grave"],
    ]],
    ["Entrevistas", [
      ["entrev_no_presenta", "No se presenta a una entrevista acordada", "grave"],
      ["entrev_tarde", "Llega tarde a una entrevista", "grave"],
      ["entrev_cancela", "Cancela una entrevista a última hora", "grave"],
      ["entrev_sin_preparar", "Entrevista sin preparar", "moderada"],
      ["entrev_no_entregada", "Entrevista hecha y no entregada", "grave"],
      ["entrev_sin_permiso", "Entrevista sin autorización del medio o del club", "grave"],
      ["entrev_graba_sin_aviso", "Graba sin avisar a la persona entrevistada", "grave"],
      ["entrev_declaraciones", "Manipula o saca de contexto declaraciones", "grave"],
      ["entrev_inventa", "Inventa declaraciones", "grave"],
      ["entrev_off_record", "Publica algo dicho en off the record", "grave"],
      ["entrev_embargo", "No respeta un embargo", "grave"],
      ["entrev_preguntas", "Preguntas irrespetuosas o inapropiadas", "grave"],
      ["entrev_menor", "Entrevista a un menor sin autorización", "grave"],
      ["entrev_audio", "Audio o vídeo de la entrevista inservible", "moderada"],
    ]],
    ["Agravios", [
      ["agravio_companero", "Agravio a un compañero", "grave"],
      ["agravio_responsable", "Agravio a un Responsable", "grave"],
      ["agravio_jugador", "Agravio a un jugador o cuerpo técnico", "grave"],
      ["agravio_arbitro", "Agravio a un árbitro", "grave"],
      ["agravio_club", "Agravio a un club o su personal", "grave"],
      ["agravio_aficion", "Agravio a la afición o a lectores", "grave"],
      ["agravio_medio", "Agravio a otro medio o periodista", "grave"],
      ["insultos", "Insultos o lenguaje ofensivo", "grave"],
      ["amenazas", "Amenazas", "grave"],
      ["acoso", "Acoso", "grave"],
      ["burlas", "Burlas o humillaciones", "grave"],
      ["difamacion", "Difamación o acusaciones sin pruebas", "grave"],
      ["agravio_redes", "Ofensas en redes sociales", "grave"],
    ]],
    ["Otros", [
      ["otra", "Otra", "leve"],
    ]],
  ];
  const TIPO = {};
  TIPOS.forEach(([, items]) => items.forEach(([k, t, g]) => { TIPO[k] = { texto: t, gravedad: g }; }));
  const CATEGORIAS = Object.fromEntries(Object.entries(TIPO).map(([k, v]) => [k, v.texto]));
  const GRAVEDADES = { leve: "Leve", moderada: "Moderada", grave: "Grave" };
  const ESTADOS = { abierta: "Abierta", resuelta: "Resuelta", descartada: "Descartada" };
  const UMBRAL_REINCIDENCIA = 3; // incidencias en la ventana (90 días) para marcar "reincidencia"

  let lista = [];
  let resumen = {};
  let ventanaDias = 90;
  let esResponsable = false;
  let colaboradores = [];
  let cargado = false;
  let cargando = false;
  let formAbierto = false;
  let editandoId = null;
  let tituloPropuesto = ""; // último título rellenado solo al elegir el tipo
  const filtro = { estado: "abierta", user_id: "", gravedad: "", categoria: "" };
  // Mini-formulario desplegado dentro de una tarjeta: { [id]: "resolver" | "descartar" | "descargo" }
  const abierto = {};

  const $ = (id) => document.getElementById(id);

  function esc(t) {
    return String(t == null ? "" : t)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  // Texto con saltos de línea, ya escapado.
  const multilinea = (t) => esc(t).replace(/\n/g, "<br>");

  function toast(m, tipo) {
    if (window.EOF && window.EOF.toast) window.EOF.toast(m, tipo || "info");
  }
  function confirmar(msg, op) {
    return window.EOF && window.EOF.confirmar ? window.EOF.confirmar(msg, op) : Promise.resolve(window.confirm(msg));
  }

  function fechaCorta(ymd) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(ymd || "");
    return m ? `${m[3]}/${m[2]}/${m[1]}` : "";
  }
  // Las fechas con hora vienen de SQLite en UTC ("YYYY-MM-DD HH:MM:SS").
  function fechaHora(sql) {
    if (!sql) return "";
    const d = new Date(String(sql).replace(" ", "T") + "Z");
    if (isNaN(d.getTime())) return "";
    return d.toLocaleString("es-ES", { timeZone: "Europe/Madrid", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
  }
  function hoyMadrid() {
    return new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Madrid" }); // YYYY-MM-DD
  }
  function nombreDe(uid, respaldo) {
    const u = colaboradores.find((c) => Number(c.id) === Number(uid));
    return (u && u.nombre) || respaldo || "Colaborador";
  }

  // <optgroup> por familia. Con "usados" solo salen los tipos que hay en la lista (filtro).
  function opcionesTipos(seleccionado, usados) {
    return TIPOS.map(([grupo, items]) => {
      const op = items
        .filter(([k]) => !usados || usados.has(k))
        .map(([k, t]) => `<option value="${k}"${seleccionado === k ? " selected" : ""}>${esc(t)}</option>`)
        .join("");
      return op ? `<optgroup label="${esc(grupo)}">${op}</optgroup>` : "";
    }).join("");
  }

  // ---------- Datos ----------
  async function cargar({ silencioso = false } = {}) {
    if (cargando) return;
    cargando = true;
    if (!silencioso && !cargado) $("incLista").innerHTML = '<p class="inc-vacio">Cargando…</p>';
    try {
      const r = await apiFetch("/api/incidencias");
      if (!r || !Array.isArray(r.incidencias)) throw new Error("sin datos"); // sesión sin confirmar
      lista = r.incidencias;
      resumen = r.resumen || {};
      ventanaDias = r.ventana_dias || 90;
      esResponsable = !!r.es_responsable;
      if (esResponsable && !colaboradores.length) {
        try {
          const u = await apiFetch("/api/users");
          colaboradores = ((u && u.users) || []).filter((x) => x.rol === "redactor" || x.rol === "fotografo");
        } catch (e) { /* se siguen mostrando los nombres guardados en cada incidencia */ }
      }
      cargado = true;
      pintar();
    } catch (err) {
      if (!cargado) {
        $("incLista").innerHTML = `<p class="inc-vacio">${esc(err.message && err.message !== "sin datos" ? err.message : "No se han podido cargar las incidencias.")}
          <button type="button" class="inc-btn" data-accion="reintentar">Reintentar</button></p>`;
      }
    } finally {
      cargando = false;
    }
  }

  async function llamar(ruta, metodo, cuerpo, mensajeOk) {
    try {
      const r = await apiFetch(ruta, { method: metodo, body: cuerpo ? JSON.stringify(cuerpo) : undefined });
      if (mensajeOk) toast(mensajeOk, "exito");
      return r || {};
    } catch (err) {
      toast(err.message || "No se ha podido completar la acción", "error");
      return null;
    }
  }

  // ---------- Pintado ----------
  function pintarCabecera() {
    $("incTitulo").textContent = esResponsable ? "Incidencias de colaboradores" : "Mis incidencias";
    $("incSub").textContent = esResponsable
      ? "Registro interno de incidencias del equipo. Cada persona solo ve las suyas (sin tus notas internas) y puede responder con su descargo."
      : "Aquí aparecen las incidencias que un Responsable ha registrado sobre ti. Al verlas quedan marcadas como leídas. Si quieres, envía tu descargo.";
    $("incNueva").style.display = esResponsable ? "" : "none";
  }

  function pintarResumen() {
    const caja = $("incResumen");
    if (!esResponsable) { caja.hidden = true; return; }
    const abiertas = lista.filter((i) => i.estado === "abierta").length;
    const graves = lista.filter((i) => i.estado === "abierta" && i.gravedad === "grave").length;
    const sinLeer = lista.filter((i) => i.estado === "abierta" && !i.enterado_at).length;
    const reincidentes = Object.keys(resumen)
      .filter((uid) => (resumen[uid].recientes || 0) >= UMBRAL_REINCIDENCIA)
      .map((uid) => ({ uid, n: resumen[uid].recientes, nombre: nombreDe(uid, (lista.find((i) => String(i.user_id) === uid) || {}).user_nombre) }))
      .sort((a, b) => b.n - a.n);
    caja.hidden = false;
    caja.innerHTML = `
      <div class="inc-kpi"><b>${abiertas}</b><span>abiertas</span></div>
      <div class="inc-kpi ${graves ? "inc-kpi-alerta" : ""}"><b>${graves}</b><span>graves abiertas</span></div>
      <div class="inc-kpi"><b>${sinLeer}</b><span>sin leer por la persona</span></div>
      <div class="inc-kpi inc-kpi-ancho ${reincidentes.length ? "inc-kpi-alerta" : ""}">
        <b>${reincidentes.length}</b>
        <span>${reincidentes.length
          ? "con reincidencia (" + UMBRAL_REINCIDENCIA + "+ en " + ventanaDias + " días): " + reincidentes.map((r) => esc(r.nombre) + " (" + r.n + ")").join(", ")
          : "con reincidencia (" + UMBRAL_REINCIDENCIA + "+ en " + ventanaDias + " días)"}</span>
      </div>`;
  }

  function pintarFiltros() {
    const caja = $("incFiltros");
    const cuenta = (e) => (e ? lista.filter((i) => i.estado === e).length : lista.length);
    const chips = [["abierta", "Abiertas"], ["resuelta", "Resueltas"], ["descartada", "Descartadas"], ["", "Todas"]]
      .map(([v, t]) => `<button type="button" class="inc-chip${filtro.estado === v ? " activo" : ""}" data-accion="filtrar-estado" data-valor="${v}">${t} <i>${cuenta(v)}</i></button>`)
      .join("");
    let extra = "";
    if (esResponsable) {
      const ids = [...new Set(lista.map((i) => String(i.user_id)))];
      extra = `
        <select id="incFiltroPersona" aria-label="Filtrar por persona">
          <option value="">Todas las personas</option>
          ${ids.map((uid) => `<option value="${esc(uid)}"${filtro.user_id === uid ? " selected" : ""}>${esc(nombreDe(uid, (lista.find((i) => String(i.user_id) === uid) || {}).user_nombre))}</option>`).join("")}
        </select>
        <select id="incFiltroCategoria" aria-label="Filtrar por tipo">
          <option value="">Todos los tipos</option>
          ${opcionesTipos(filtro.categoria, new Set(lista.map((i) => i.categoria).concat(filtro.categoria)))}
        </select>
        <select id="incFiltroGravedad" aria-label="Filtrar por gravedad">
          <option value="">Cualquier gravedad</option>
          ${Object.entries(GRAVEDADES).map(([k, t]) => `<option value="${k}"${filtro.gravedad === k ? " selected" : ""}>${t}</option>`).join("")}
        </select>`;
    }
    caja.innerHTML = `<div class="inc-chips">${chips}</div>${extra}`;
  }

  function visibles() {
    return lista.filter((i) =>
      (!filtro.estado || i.estado === filtro.estado) &&
      (!filtro.user_id || String(i.user_id) === filtro.user_id) &&
      (!filtro.gravedad || i.gravedad === filtro.gravedad) &&
      (!filtro.categoria || i.categoria === filtro.categoria));
  }

  function tarjeta(i) {
    const dueno = !esResponsable; // la persona afectada
    const pend = abierto[i.id];
    const badgeEstado = `<span class="inc-badge inc-estado-${esc(i.estado)}">${esc(ESTADOS[i.estado] || i.estado)}</span>`;
    const badgeGrav = `<span class="inc-badge inc-grav-${esc(i.gravedad)}">${esc(GRAVEDADES[i.gravedad] || i.gravedad)}</span>`;
    const quien = esResponsable ? `<span class="inc-persona">${esc(nombreDe(i.user_id, i.user_nombre))}</span>` : "";
    const lectura = i.enterado_at
      ? `<span class="inc-lectura ok">✓ Enterado/a el ${esc(fechaHora(i.enterado_at))}</span>`
      : `<span class="inc-lectura pendiente">Sin leer por la persona</span>`;
    const correo = esResponsable && i.correo_enviado_at ? `<span class="inc-lectura">✉ Aviso enviado</span>` : "";

    let cuerpo = `
      <div class="inc-meta">
        ${quien}<span>${esc(CATEGORIAS[i.categoria] || i.categoria)}</span>
        <span>Hecho: ${esc(fechaCorta(i.fecha_hecho))}</span>
        <span>Registrada por ${esc(i.creada_por_nombre || "un Responsable")} · ${esc(fechaHora(i.created_at))}</span>
      </div>
      <p class="inc-desc">${multilinea(i.descripcion)}</p>`;

    if (esResponsable && i.nota_interna) {
      cuerpo += `<div class="inc-bloque inc-nota"><b>Nota interna (solo Responsables)</b><p>${multilinea(i.nota_interna)}</p></div>`;
    }
    if (i.descargo) {
      cuerpo += `<div class="inc-bloque inc-descargo"><b>Descargo${esResponsable ? " de " + esc(nombreDe(i.user_id, i.user_nombre)) : ""} · ${esc(fechaHora(i.descargo_at))}</b><p>${multilinea(i.descargo)}</p></div>`;
    }
    if (i.resolucion) {
      const titulo = i.estado === "descartada" ? "Motivo del descarte" : "Resolución";
      cuerpo += `<div class="inc-bloque inc-resolucion"><b>${titulo} · ${esc(i.resuelta_por_nombre || "Responsable")} · ${esc(fechaHora(i.resuelta_at))}</b><p>${multilinea(i.resolucion)}</p></div>`;
    }

    // Acciones
    let acciones = "";
    if (esResponsable) {
      acciones += `<button type="button" class="inc-btn" data-accion="editar" data-id="${i.id}">Editar</button>`;
      if (i.estado === "abierta") {
        acciones += `<button type="button" class="inc-btn inc-ok" data-accion="abrir-resolver" data-id="${i.id}">Resolver</button>
                     <button type="button" class="inc-btn" data-accion="abrir-descartar" data-id="${i.id}">Descartar</button>`;
      } else {
        acciones += `<button type="button" class="inc-btn" data-accion="reabrir" data-id="${i.id}">Reabrir</button>`;
      }
      acciones += `<button type="button" class="inc-btn inc-peligro" data-accion="borrar" data-id="${i.id}">Eliminar</button>`;
    } else if (dueno && i.estado !== "descartada") {
      acciones += `<button type="button" class="inc-btn" data-accion="abrir-descargo" data-id="${i.id}">${i.descargo ? "Editar mi descargo" : "Enviar descargo"}</button>`;
    }

    let mini = "";
    if (pend === "resolver" || pend === "descartar") {
      const resolver = pend === "resolver";
      mini = `<div class="inc-mini">
        <label for="incMini${i.id}">${resolver ? "¿Cómo se ha resuelto?" : "¿Por qué se descarta?"}</label>
        <textarea id="incMini${i.id}" maxlength="2000" rows="3" placeholder="${resolver ? "Acuerdo alcanzado, medidas, plazos…" : "Registrada por error, aclarado con la persona…"}"></textarea>
        <div class="inc-acciones">
          <button type="button" class="inc-btn inc-primario" data-accion="${resolver ? "confirmar-resolver" : "confirmar-descartar"}" data-id="${i.id}">${resolver ? "Marcar como resuelta" : "Descartar incidencia"}</button>
          <button type="button" class="inc-btn" data-accion="cancelar-mini" data-id="${i.id}">Cancelar</button>
        </div></div>`;
    } else if (pend === "descargo") {
      mini = `<div class="inc-mini">
        <label for="incMini${i.id}">Tu descargo (lo verán los Responsables)</label>
        <textarea id="incMini${i.id}" maxlength="2000" rows="4" placeholder="Cuenta tu versión de lo ocurrido">${esc(i.descargo || "")}</textarea>
        <div class="inc-acciones">
          <button type="button" class="inc-btn inc-primario" data-accion="confirmar-descargo" data-id="${i.id}">Enviar descargo</button>
          <button type="button" class="inc-btn" data-accion="cancelar-mini" data-id="${i.id}">Cancelar</button>
        </div></div>`;
    }

    return `<article class="inc-tarjeta inc-borde-${esc(i.gravedad)}" data-id="${i.id}">
      <header class="inc-cab"><h3>${esc(i.titulo)}</h3><div class="inc-badges">${badgeGrav}${badgeEstado}</div></header>
      ${cuerpo}
      <div class="inc-estado-linea">${lectura}${correo}</div>
      ${acciones ? `<div class="inc-acciones">${acciones}</div>` : ""}
      ${mini}
    </article>`;
  }

  function pintarLista() {
    const v = visibles();
    $("incLista").innerHTML = v.length
      ? v.map(tarjeta).join("")
      : `<p class="inc-vacio">${lista.length
          ? "No hay incidencias con estos filtros."
          : esResponsable ? "Todavía no se ha registrado ninguna incidencia." : "No tienes ninguna incidencia. 👍"}</p>`;
    vigilarLectura();
  }

  // ---------- "Enterado" automático ----------
  // La persona afectada queda enterada cuando la descripción aparece en su pantalla.
  // (El panel oculto no cuenta: la carga inicial para la insignia no marca nada.)
  let observador = null;
  const marcando = new Set();

  function vigilarLectura() {
    if (observador) observador.disconnect();
    if (esResponsable || !("IntersectionObserver" in window)) return;
    observador = new IntersectionObserver((entradas) => {
      if (document.visibilityState !== "visible") return;
      entradas.forEach((en) => {
        if (!en.isIntersecting) return;
        observador.unobserve(en.target);
        marcarEnterado(Number(en.target.closest("[data-id]").dataset.id));
      });
    });
    lista.filter((i) => !i.enterado_at && i.estado !== "descartada").forEach((i) => {
      const desc = $("incLista").querySelector(`article[data-id="${i.id}"] .inc-desc`);
      if (desc) observador.observe(desc);
    });
  }

  async function marcarEnterado(id) {
    if (marcando.has(id)) return;
    marcando.add(id);
    try {
      const r = await apiFetch(`/api/incidencias/${id}/enterado`, { method: "POST" });
      const i = lista.find((x) => x.id === id);
      if (!i || !r || !r.incidencia) return;
      i.enterado_at = r.incidencia.enterado_at;
      // Solo se cambia la etiqueta: repintar borraría un descargo a medio escribir.
      const marca = $("incLista").querySelector(`article[data-id="${id}"] .inc-lectura`);
      if (marca) {
        marca.className = "inc-lectura ok";
        marca.textContent = `✓ Enterado/a el ${fechaHora(i.enterado_at)}`;
      }
      pintarBadge();
    } catch (err) {
      console.warn("No se ha podido marcar como leída:", err && err.message); // se reintenta al volver a pintar
    } finally {
      marcando.delete(id);
    }
  }

  function pintar() {
    pintarCabecera();
    pintarResumen();
    pintarFiltros();
    pintarLista();
    pintarBadge();
  }

  function pintarBadge() {
    const b = $("badgeIncPendientes");
    if (!b) return;
    const n = esResponsable
      ? lista.filter((i) => i.estado === "abierta").length
      : lista.filter((i) => !i.enterado_at && i.estado !== "descartada").length;
    b.textContent = String(n);
    b.style.display = n > 0 ? "" : "none";
  }

  // ---------- Formulario (crear / editar) ----------
  function opcionesPersonas(seleccionada) {
    const activos = colaboradores.filter((c) => c.activo !== 0 || Number(c.id) === Number(seleccionada));
    return `<option value="">Elige a la persona…</option>` + activos
      .sort((a, b) => String(a.nombre).localeCompare(String(b.nombre), "es"))
      .map((c) => `<option value="${c.id}"${Number(c.id) === Number(seleccionada) ? " selected" : ""}>${esc(c.nombre)} · ${c.rol === "fotografo" ? "Fotógrafo" : "Redactor"}</option>`)
      .join("");
  }

  function pintarFormulario() {
    const caja = $("incForm");
    if (!esResponsable || !formAbierto) { caja.hidden = true; caja.innerHTML = ""; return; }
    const e = editandoId ? lista.find((i) => i.id === editandoId) : null;
    const bloqueado = !!(e && e.enterado_at); // el hecho no se reescribe cuando la persona ya lo ha leído
    const dis = bloqueado ? " disabled" : "";
    caja.hidden = false;
    caja.innerHTML = `
      <h3>${e ? "Editar incidencia" : "Nueva incidencia"}</h3>
      ${bloqueado ? '<p class="inc-aviso">La persona afectada ya está enterada: el hecho no se puede modificar (solo la nota interna). Si hay un error, descarta esta incidencia y crea otra.</p>' : ""}
      <div class="inc-grid">
        <label>Persona afectada
          <select id="incFPersona"${e ? " disabled" : ""}>${opcionesPersonas(e && e.user_id)}</select></label>
        <label>Tipo de incidencia
          <select id="incFCategoria"${dis}>${e ? "" : '<option value="">Elige el tipo…</option>'}${opcionesTipos(e && e.categoria)}</select></label>
        <label>Gravedad
          <select id="incFGravedad"${dis}>${Object.entries(GRAVEDADES).map(([k, t]) => `<option value="${k}"${(e ? e.gravedad : "leve") === k ? " selected" : ""}>${t}</option>`).join("")}</select></label>
        <label>Fecha del hecho
          <input type="date" id="incFFecha" max="${hoyMadrid()}" value="${esc(e ? e.fecha_hecho : hoyMadrid())}"${dis}></label>
      </div>
      <label>Título <small>(breve, sale en el aviso por correo)</small>
        <input type="text" id="incFTitulo" maxlength="120" value="${esc(e ? e.titulo : "")}"${dis}></label>
      <label>Qué ha pasado <small>(lo verá la persona afectada)</small>
        <textarea id="incFDescripcion" rows="4" maxlength="4000"${dis}>${esc(e ? e.descripcion : "")}</textarea></label>
      <label>Nota interna <small>(solo Responsables; la persona afectada no la ve)</small>
        <textarea id="incFNota" rows="2" maxlength="2000">${esc(e ? e.nota_interna || "" : "")}</textarea></label>
      ${e ? "" : '<label class="inc-check"><input type="checkbox" id="incFNotificar" checked> Avisar a la persona por correo (solo el título, sin el detalle)</label>'}
      <div class="inc-acciones">
        <button type="button" class="inc-btn inc-primario" data-accion="guardar">${e ? "Guardar cambios" : "Registrar incidencia"}</button>
        <button type="button" class="inc-btn" data-accion="cancelar-form">Cancelar</button>
      </div>`;
    caja.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  async function guardar() {
    const v = (id) => ($(id) ? $(id).value : "");
    const e = editandoId ? lista.find((i) => i.id === editandoId) : null;
    const cuerpo = {
      categoria: v("incFCategoria"), gravedad: v("incFGravedad"), fecha_hecho: v("incFFecha"),
      titulo: v("incFTitulo"), descripcion: v("incFDescripcion"), nota_interna: v("incFNota"),
    };
    if (!e && !v("incFPersona")) return toast("Elige a la persona afectada", "error");
    if (!cuerpo.categoria) return toast("Elige el tipo de incidencia", "error");
    if (!cuerpo.titulo.trim()) return toast("Escribe un título", "error");
    if (!cuerpo.descripcion.trim()) return toast("Cuenta qué ha pasado", "error");

    let r;
    if (e) {
      // Con la persona ya enterada solo viaja la nota interna (el resto está desactivado en el formulario).
      const envio = e.enterado_at ? { nota_interna: cuerpo.nota_interna } : cuerpo;
      r = await llamar(`/api/incidencias/${e.id}`, "PUT", envio, "Cambios guardados");
    } else {
      cuerpo.user_id = Number(v("incFPersona"));
      cuerpo.notificar = !!($("incFNotificar") && $("incFNotificar").checked);
      r = await llamar("/api/incidencias", "POST", cuerpo, null);
      if (r) toast(r.correo_enviado ? "Incidencia registrada y aviso enviado por correo" : "Incidencia registrada", "exito");
    }
    if (!r) return;
    formAbierto = false; editandoId = null;
    pintarFormulario();
    await cargar({ silencioso: true });
  }

  // ---------- Acciones ----------
  async function accion(el) {
    const a = el.dataset.accion;
    const id = el.dataset.id ? Number(el.dataset.id) : null;

    if (a === "reintentar") return cargar();
    if (a === "filtrar-estado") { filtro.estado = el.dataset.valor; pintarFiltros(); return pintarLista(); }
    if (a === "nueva") { editandoId = null; formAbierto = true; return pintarFormulario(); }
    if (a === "editar") { editandoId = id; formAbierto = true; return pintarFormulario(); }
    if (a === "cancelar-form") { formAbierto = false; editandoId = null; return pintarFormulario(); }
    if (a === "guardar") return guardar();

    if (a === "abrir-resolver" || a === "abrir-descartar" || a === "abrir-descargo") {
      abierto[id] = a.replace("abrir-", "");
      pintarLista();
      const t = $("incMini" + id); if (t) t.focus();
      return;
    }
    if (a === "cancelar-mini") { delete abierto[id]; return pintarLista(); }

    if (a === "confirmar-resolver" || a === "confirmar-descartar") {
      const texto = ($("incMini" + id) || {}).value || "";
      if (!texto.trim()) return toast(a === "confirmar-resolver" ? "Explica cómo se ha resuelto" : "Indica el motivo", "error");
      const r = await llamar(`/api/incidencias/${id}/estado`, "POST",
        { estado: a === "confirmar-resolver" ? "resuelta" : "descartada", resolucion: texto },
        a === "confirmar-resolver" ? "Incidencia resuelta" : "Incidencia descartada");
      if (r) { delete abierto[id]; await cargar({ silencioso: true }); }
      return;
    }
    if (a === "reabrir") {
      const r = await llamar(`/api/incidencias/${id}/estado`, "POST", { estado: "abierta" }, "Incidencia reabierta");
      if (r) await cargar({ silencioso: true });
      return;
    }
    if (a === "borrar") {
      const ok = await confirmar("¿Eliminar esta incidencia? Se borra para siempre (queda constancia en el historial de acciones). Si solo quieres retirarla, mejor descártala.", { textoConfirmar: "Eliminar", peligroso: true });
      if (!ok) return;
      const r = await llamar(`/api/incidencias/${id}`, "DELETE", null, "Incidencia eliminada");
      if (r) await cargar({ silencioso: true });
      return;
    }
    if (a === "confirmar-descargo") {
      const texto = ($("incMini" + id) || {}).value || "";
      if (!texto.trim()) return toast("Escribe tu descargo", "error");
      const r = await llamar(`/api/incidencias/${id}/descargo`, "POST", { descargo: texto }, "Descargo enviado");
      if (r) { delete abierto[id]; await cargar({ silencioso: true }); }
    }
  }

  panel.addEventListener("click", (e) => {
    const el = e.target.closest("[data-accion]");
    if (el && panel.contains(el)) accion(el);
  });
  panel.addEventListener("change", (e) => {
    if (e.target.id === "incFiltroPersona") { filtro.user_id = e.target.value; pintarLista(); }
    if (e.target.id === "incFiltroGravedad") { filtro.gravedad = e.target.value; pintarLista(); }
    if (e.target.id === "incFiltroCategoria") { filtro.categoria = e.target.value; pintarLista(); }
    // En una incidencia nueva, el tipo propone gravedad y título (ambos se pueden cambiar).
    if (e.target.id === "incFCategoria" && !editandoId) {
      const tipo = TIPO[e.target.value];
      if (!tipo) return;
      $("incFGravedad").value = tipo.gravedad;
      const titulo = $("incFTitulo");
      if (!titulo.value.trim() || titulo.value === tituloPropuesto) {
        tituloPropuesto = e.target.value === "otra" ? "" : tipo.texto;
        titulo.value = tituloPropuesto;
      }
    }
  });

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && cargado) vigilarLectura();
  });

  const tab = $("tabIncidencias");
  if (tab) tab.addEventListener("click", () => cargar({ silencioso: cargado }));

  // Carga inicial (alimenta la insignia del menú); si la sesión aún no está confirmada, reintenta.
  const ESPERAS = [800, 2000, 5000];
  (async function arranque(n) {
    await cargar({ silencioso: true });
    if (!cargado && n < ESPERAS.length) setTimeout(() => arranque(n + 1), ESPERAS[n]);
  })(0);

  // Refresco suave mientras se está viendo la pestaña.
  setInterval(() => {
    if (document.visibilityState === "visible" && cargado && panel.classList.contains("activo") && !formAbierto && !Object.keys(abierto).length) {
      cargar({ silencioso: true });
    }
  }, 90000);
})();
