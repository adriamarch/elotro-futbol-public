// ---------- Avisos al entrar al panel ----------
// Calcula lo que está pendiente según el rol. YA NO se abre ninguna tarjeta al entrar: los pendientes se ven
// en el Resumen (página «Inicio», inicio-resumen.js), que lee estos cálculos (window.EOFAvisosEntrada).
// Qué se calcula:
//   · Nivel 4 / admin: noticias EN REVISIÓN (con las URGENTES destacadas: preferencia de fechas caducada
//     o a menos de 10 h), acreditaciones pendientes.
//   · Cualquier redactor (no fotógrafo): solicitudes de edición pendientes de su respuesta, partidos
//     SIN CUBRIR (en juego sin nadie detrás o cerrados por el sistema sin confirmar; los primeros cuentan
//     como urgentes) y partidos anulados por reprogramar. Además, al entrar en la pestaña Resultados sale
//     un aviso breve (toast) con esos dos pendientes, una vez por sesión y mientras no cambien.
// Solo frontend: reutiliza los criterios y endpoints que ya usa el panel (no hay endpoint nuevo).
// Depende de globales de admin.js: USER, apiFetch, eofIrASeccion, nivelUsuarioConectado, articuloEnRevision,
// faseDePreferenciaFechas, msRestantesPreferenciaFechas, instanteDePreferencia.
(function () {
  "use strict";
  if (typeof USER === "undefined" || !USER || USER.rol === "fotografo") return;
  const $ = (id) => document.getElementById(id);
  const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
  const RECHEQUEO_MS = 15 * 60 * 1000;

  const svg = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const ICO = {
    lista: svg('<path d="M9 6h11M9 12h11M9 18h11"/><path d="m3.5 6 1.5 1.5L7.5 5M3.5 12l1.5 1.5L7.5 11M3.5 18l1.5 1.5L7.5 17"/>'),
    revision: svg('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/><path d="m9 15 2 2 4-4"/>'),
    ediciones: svg('<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>'),
    acreditacion: svg('<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="11" r="2.2"/><path d="M5.5 17c.6-1.7 2-2.5 3.5-2.5s2.9.8 3.5 2.5M15 9h3M15 13h3"/>'),
    feedback: svg('<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><path d="m9 10 2 2 4-4"/>'),
    anulado: svg('<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18M10 14l4 4M14 14l-4 4"/>'),
    sincubrir: svg('<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/>'),
    ficha: svg('<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M12 8.5v4M12 15.5h.01"/>'),
    rumores: svg('<path d="M4 8h14M14 4l4 4-4 4M20 16H6M10 12l-4 4 4 4"/>'),
    megafono: svg('<path d="M3 11v2a1 1 0 0 0 1 1h2l5 4V6L6 10H4a1 1 0 0 0-1 1z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/>'),
    jornadas: svg('<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18M12 13v3M12 19h.01"/>'),
    cerrar: svg('<path d="M18 6 6 18M6 6l12 12"/>'),
    flecha: svg('<path d="m9 6 6 6-6 6"/>'),
  };

  let items = [];          // filas calculadas, ya ordenadas
  let ultimaFirma = "";
  let ultimaUrgentes = 0;
  let ultimaComprobacion = 0;
  let calculando = false;

  // ---------- Cálculo ----------
  function dur(ms) {
    const m = Math.max(1, Math.round(Math.abs(ms) / 60000));
    if (m < 60) return `${m} min`;
    const h = Math.floor(m / 60);
    if (h < 24) return `${h} h${m % 60 ? ` ${m % 60} min` : ""}`;
    const d = Math.floor(h / 24);
    return plural(d, "día", "días");
  }
  function urgenciaArticulo(a) {
    const fase = faseDePreferenciaFechas(a);
    if (fase === "caducada") return { ms: instanteDePreferencia(a.fecha_preferencia_hasta, false) - Date.now(), caducada: true };
    const rest = msRestantesPreferenciaFechas(a, fase);
    return rest != null ? { ms: rest, caducada: false } : null;
  }
  async function listaArticulos(fresco) {
    // Si la pestaña Noticias ya cargó la lista completa se reutiliza; si no, una petición acotada.
    // En un refresco «en vivo» (fresco) NO se reutiliza: esa lista solo se renueva mientras la pestaña
    // Noticias está abierta y puede llevar horas sin actualizarse. Se pide igual de ancha que la del panel
    // para que los contadores no cambien según de dónde salgan los datos.
    const hayLista = typeof ARTICULOS_LISTA_COMPLETA !== "undefined" && Array.isArray(ARTICULOS_LISTA_COMPLETA) && ARTICULOS_LISTA_COMPLETA.length;
    if (hayLista && !fresco) return ARTICULOS_LISTA_COMPLETA;
    const { articles = [] } = await apiFetch(`/api/articles?admin=1&limit=${hayLista ? 2000 : 300}`);
    return articles;
  }
  async function calcular(fresco) {
    const filas = [];
    const nivel4 = typeof nivelUsuarioConectado === "function" ? nivelUsuarioConectado() >= 4 : USER.rol === "admin";
    const tareas = [];

    if (nivel4) {
      tareas.push((async () => {
        const arts = await listaArticulos(fresco);
        const rev = arts.filter(articuloEnRevision);
        if (rev.length) {
          const urg = rev.map((a) => ({ a, u: urgenciaArticulo(a) })).filter((x) => x.u)
            .sort((x, y) => x.u.ms - y.u.ms);
          let sub = "Terminadas, esperando a que alguien las suba.";
          let detalle = "";
          if (urg.length) {
            const p = urg[0];
            const tit = String(p.a.titulo || "Sin título");
            sub = `${plural(urg.length, "urgente", "urgentes")} · ${p.u.caducada ? `la más antigua caducó hace ${dur(p.u.ms)}` : `la primera caduca en ${dur(p.u.ms)}`}`;
            detalle = tit.length > 70 ? tit.slice(0, 69) + "…" : tit;
          }
          filas.push({ id: "revision", n: rev.length, urgente: urg.length, ico: ICO.revision, titulo: `${plural(rev.length, "noticia", "noticias")} en revisión`, sub, detalle });
        }
      })());
      tareas.push((async () => {
        const { acreditaciones = [] } = await apiFetch("/api/acreditaciones");
        const n = acreditaciones.filter((a) => a.estado === "pendiente").length;
        if (n) filas.push({ id: "acreditaciones", n, urgente: 0, ico: ICO.acreditacion, titulo: `${plural(n, "acreditación pendiente", "acreditaciones pendientes")}`, sub: "Solicitudes que llegan por el formulario." });
      })());
    }

    // Propuestas de cambios en fichas de equipos sin resolver (Responsables y Nivel 4).
    if (nivel4) tareas.push((async () => {
      const { solicitudes = [], puede_resolver } = await apiFetch("/api/admin/club-info/solicitudes");
      if (!puede_resolver) return;
      if (typeof actualizarBadgePropuestasEquipos === "function") actualizarBadgePropuestasEquipos(solicitudes.length);
      if (!solicitudes.length) return;
      const clubes = [...new Set(solicitudes.map((s) => s.club))];
      const primera = solicitudes[0]; // llegan de la más antigua a la más nueva
      filas.push({
        id: "fichas", n: solicitudes.length, urgente: 0, ico: ICO.ficha, titulo: plural(solicitudes.length, "propuesta de ficha por revisar", "propuestas de fichas por revisar"),
        sub: `${primera.solicitante_nombre || "Alguien del equipo"} propone cambios.`,
        detalle: clubes.slice(0, 3).join(", ") + (clubes.length > 3 ? ` y ${clubes.length - 3} más` : ""),
      });
    })());
    // Rumores del mercado que esperan el visto bueno (solo Responsables).
    if (USER.rol === "admin") tareas.push((async () => {
      const r = await apiFetch("/api/rumores/panel/pendientes");
      const n = Number(r.pendientes) || 0, b = $("badgeRumores");
      if (b) { b.textContent = n; b.style.display = n ? "" : "none"; }
      if (n) filas.push({ id: "rumores", n, urgente: 0, ico: ICO.rumores, titulo: plural(n, "rumor por revisar", "rumores por revisar"), sub: r.ultimo && r.ultimo.de === "equipo" ? "El último lo envía alguien del equipo." : "El último lo envía un lector.", detalle: (r.ultimo && r.ultimo.texto) || "" });
    })());
    // Respuestas sin ver en «Se busca» (solo Responsables).
    if (USER.rol === "admin") tareas.push((async () => {
      const n = Number((await apiFetch("/api/necesidades/pendientes")).nuevos) || 0;
      if (n) filas.push({ id: "sebusca", n, urgente: 0, ico: ICO.megafono, titulo: plural(n, "respuesta en «Se busca»", "respuestas en «Se busca»"), sub: "Alguien del equipo se ofrece o conoce a alguien." });
    })());

    // Solo Responsables (admin): jornadas de las ligas del relleno a las que les faltan partidos
    // (detector de «Calendario de jornadas»; ver admin-src/29-detector-partidos-faltantes.js).
    // El informe se reutiliza hasta 10 min: no se vuelve a pedir toda la lista de partidos cada 2 min.
    if (USER.rol === "admin" && typeof faltantesInformeCacheado === "function") {
      tareas.push((async () => {
        const inf = await faltantesInformeCacheado();
        const malas = [];
        for (const l of inf.ligas) for (const j of l.jornadas) if (j.estado === "incompleta" || j.estado === "vacia") malas.push({ l, j });
        if (!malas.length) return;
        const ligasN = new Set(malas.map((x) => x.l.clave)).size;
        const { l, j } = malas[0];
        const liga = `${l.nombre}${l.grupo ? " " + l.grupo : ""}`;
        filas.push({
          id: "jornadas", n: malas.length, urgente: 0, ico: ICO.jornadas,
          titulo: plural(malas.length, "jornada con partidos que faltan", "jornadas con partidos que faltan"),
          sub: `${plural(inf.partidosFaltan, "partido por traer", "partidos por traer")} en ${plural(ligasN, "liga", "ligas")} — revisa el calendario y vuelve a sincronizar.`,
          detalle: `${liga} · J${j.j}: ${j.partidos} de ${j.esperados}${malas.length > 1 ? ` (y ${malas.length - 1} más)` : ""}`,
        });
      })());
    }

    // Partidos sin cubrir y anulados: se recalculan también por separado y a menudo (ver refrescarResultados).
    tareas.push(filasResultados(!!fresco).then((fs) => { fs.forEach((f) => filas.push(f)); }));

    tareas.push((async () => {
      const { solicitudes = [] } = await apiFetch("/api/edit-requests?estado=pendiente");
      const n = solicitudes.filter((s) => s.solicitante_id !== USER.id && (USER.rol === "admin" || s.autor_id === USER.id)).length;
      if (n) filas.push({ id: "ediciones", n, urgente: 0, ico: ICO.ediciones, titulo: `${plural(n, "solicitud de edición", "solicitudes de edición")}`, sub: "Esperan tu respuesta." });
    })());

    // Comentarios de revisores sin leer (todos los roles): ver js/feedback-revision.js.
    tareas.push((async () => {
      const r = await apiFetch("/api/feedback/resumen");
      const n = Number(r && r.no_leidos) || 0;
      if (n) filas.push({ id: "feedback", n, urgente: 0, ico: ICO.feedback, titulo: `${plural(n, "comentario nuevo", "comentarios nuevos")} de revisión`, sub: r.ultimo ? `Último sobre «${String(r.ultimo.article_titulo || "tu pieza").slice(0, 60)}»` : "Mira qué te han dicho sobre tus piezas.", detalle: "" });
    })());

    // Cada consulta falla por separado: un endpoint caído no tapa el resto de avisos.
    await Promise.all(tareas.map((t) => t.catch(() => {})));
    return ordenar(filas);
  }

  const ORDEN = { revision: 0, sincubrir: 1.5, ediciones: 2, feedback: 2.5, acreditaciones: 3, fichas: 3.1, rumores: 3.15, sebusca: 3.2, jornadas: 3.5, anulados: 4 };
  const ordenar = (filas) => filas.sort((a, b) => (b.urgente > 0) - (a.urgente > 0) || ORDEN[a.id] - ORDEN[b.id]);

  // Filas de Resultados: «sin cubrir» (los mismos criterios que el filtro «Solo sin cubrir»: avisoPartidoDesatendido
  // de admin.js + finalizados que cerró el cron, finalizado_no_cubierto) y «anulados» por reprogramar.
  // Si la lista de Resultados del panel ya está cargada se usa (sin red); si no, 3 consultas acotadas.
  async function filasResultados(forzar) {
    const nom = (r) => `${r.equipo_local} - ${r.equipo_visitante}`;
    let lista = (!forzar && typeof RESULTADOS_LISTA_COMPLETA !== "undefined" && Array.isArray(RESULTADOS_LISTA_COMPLETA)) ? RESULTADOS_LISTA_COMPLETA : [];
    let anuladosLista = null;
    if (lista.length) anuladosLista = lista.filter((r) => r.estado === "anulado");
    else {
      const desde = new Date(Date.now() - 21 * 86400000).toISOString().slice(0, 10);
      const [fin, vivo, anu] = await Promise.all([
        apiFetch(`/api/results?estado=finalizado&desde_fecha=${desde}&limit=0`).catch(() => null),
        apiFetch("/api/results?estado=en_juego&limit=0").catch(() => null),
        apiFetch("/api/results?estado=anulado&limit=0").catch(() => null),
      ]);
      lista = [...((fin && fin.results) || []), ...((vivo && vivo.results) || [])];
      anuladosLista = anu ? (anu.results || []) : null;
    }
    const filas = [];
    const cerrados = lista.filter((r) => r.estado === "finalizado" && Number(r.finalizado_no_cubierto) === 1);
    const enVivo = typeof avisoPartidoDesatendido === "function" ? lista.filter((r) => avisoPartidoDesatendido(r)) : [];
    const n = cerrados.length + enVivo.length;
    if (n) {
      const partes = [];
      if (enVivo.length) partes.push("en juego sin nadie detrás" + (enVivo.length > 1 ? ` (${enVivo.length})` : ""));
      if (cerrados.length) partes.push(plural(cerrados.length, "cerrado por el sistema", "cerrados por el sistema"));
      const primero = enVivo[0] || cerrados[0];
      filas.push({ id: "sincubrir", n, urgente: enVivo.length, ico: ICO.sincubrir, titulo: plural(n, "partido sin cubrir", "partidos sin cubrir"), sub: `${partes.join(" · ")} — revisa el marcador y los eventos.`, detalle: primero ? nom(primero) : "" });
    }
    if (anuladosLista) {
      const na = anuladosLista.length;
      try { sessionStorage.setItem("eof_anulados_pendientes", JSON.stringify({ n: na, t: Date.now() })); } catch { /* nada */ }
      try { if (typeof pintarBadgesAnulados === "function") pintarBadgesAnulados(na); } catch { /* nada */ }
      if (na) filas.push({ id: "anulados", n: na, urgente: 0, ico: ICO.anulado, titulo: plural(na, "partido anulado", "partidos anulados"), sub: "Pendientes de reprogramar.", detalle: nom(anuladosLista[0]) });
    }
    return filas;
  }

  // ---------- Contador en la cabecera ----------
  function pintarChip() {
    // Avisa a la página «Inicio» (inicio-resumen.js), que muestra estos mismos pendientes en el resumen.
    try { document.dispatchEvent(new CustomEvent("eof:avisos", { detail: { items } })); } catch { /* nada */ }
    // Ya no hay contador «Pendientes» en la cabecera: los pendientes se ven en la página «Inicio» (inicio-resumen.js).
    const viejo = $("aeChip");
    if (viejo) viejo.remove();
  }

  // ---------- Navegación ----------
  // Tras cambiar de pestaña, el filtro (chip) puede tardar en existir: se reintenta unos instantes.
  function pulsarCuando(selector, intentos) {
    const b = document.querySelector(selector);
    if (b) { if (b.getAttribute("aria-pressed") !== "true") b.click(); return; }
    if (intentos > 0) setTimeout(() => pulsarCuando(selector, intentos - 1), 150);
  }
  function irA(id) {
    const vacio = new URLSearchParams();
    if (id === "revision") { eofIrASeccion("noticias.lista", vacio); pulsarCuando(`#filtrosNoticias [data-filtro-noticias="${id}"]`, 24); }
    else if (id === "ediciones") eofIrASeccion("ediciones", vacio);
    else if (id === "feedback") eofIrASeccion("feedback", vacio);
    else if (id === "acreditaciones") eofIrASeccion("acreditaciones", vacio);
    else if (id === "fichas") eofIrASeccion("fichas", vacio);
    else if (id === "rumores") eofIrASeccion("rumores", vacio);
    else if (id === "sebusca") eofIrASeccion("seBusca", vacio);
    else if (id === "sincubrir") { eofIrASeccion("resultados.lista", vacio); pulsarCuando("#filtroSoloSinCubrirResultados", 24); }
    else if (id === "jornadas") { eofIrASeccion("resultados.calendarioJornadas", vacio); setTimeout(() => { const b = $("faltantesBloque"); if (b && b.scrollIntoView) b.scrollIntoView({ behavior: "smooth", block: "start" }); }, 700); }
    else if (id === "anulados") { eofIrASeccion("resultados.lista", vacio); pulsarCuando('#filtrosEstadoResultados [data-filtro-estado="anulados"]', 24); }
  }

  // ---------- Ciclo ----------
  async function comprobar(inicial) {
    if (calculando) return;
    calculando = true;
    try {
      items = await calcular();
      ultimaComprobacion = Date.now();
      ultimoRefresco = Date.now();
      pintarChip();
      const urg = items.reduce((s, f) => s + f.urgente, 0);
      ultimaFirma = items.map((f) => `${f.id}:${f.n}:${f.urgente}`).join("|");
      ultimaUrgentes = urg;
      // Las fichas y los rumores pendientes avisan también al entrar (una vez por sesión y cada vez que haya más que la última vez).
      ["fichas", "rumores"].forEach((id) => {
        const fi = items.find((f) => f.id === id), clave = "eof_avisos_" + id;
        let avisadas = 0;
        try { avisadas = Number(sessionStorage.getItem(clave)) || 0; sessionStorage.setItem(clave, String(fi ? fi.n : 0)); } catch { /* sin almacenamiento */ }
        if (fi && fi.n > avisadas) notificarEnVivo(id, fi.n, fi.n, 0);
      });
    } catch { /* los avisos son un extra: si falla, el panel sigue igual */ }
    calculando = false;
  }

  // ---------- Notificaciones en vivo (tarjetas de arriba a la derecha, js/notis-vivo.js) ----------
  // Una tarjeta por tipo de pendiente nuevo, con su color e icono; al pulsarla lleva a donde toca.
  // Si la página no carga notis-vivo.js, se usa el aviso breve de siempre (EOF.toast).
  function notificarEnVivo(id, nuevos, total, urgentes) {
    const nom = NOMBRES_AVISO[id] || ["aviso", "avisos"];
    const titulo = plural(nuevos, nom[0], nom[1]);
    const detalle = total > nuevos ? `Ahora hay ${total} en total` : "";
    try {
      if (window.EOF && typeof EOF.notiVivo === "function") {
        EOF.notiVivo({
          tipo: urgentes > 0 && id === "sincubrir" ? "urgente" : id,
          clave: id,
          titulo,
          texto: urgentes > 0 ? `${plural(urgentes, "en juego sin nadie", "en juego sin nadie")}` : "Nuevo pendiente en el panel",
          detalle,
          urgente: urgentes > 0,
          ir: () => irA(id),
        });
        return;
      }
      if (window.EOF && EOF.toast) EOF.toast(`Nuevo pendiente: ${titulo}.`, "info", 6000);
    } catch { /* sin aviso */ }
  }

  // ---------- Refresco en vivo de lo de Resultados ----------
  // Cada 2 min (pestaña visible) y cada vez que la lista de Resultados del panel se recarga se recalculan
  // «sin cubrir» y «anulados», se actualiza el contador de la cabecera y la tarjeta si está abierta. Si
  // aparece algo nuevo: una urgencia (partido en juego sin nadie) abre la tarjeta; un anulado nuevo o un
  // cerrado por el sistema avisan con un toast.
  const REFRESCO_RESULTADOS_MS = 2 * 60 * 1000;
  let refrescando = false;
  let ultimoRefresco = 0;
  async function refrescarResultados() {
    if (refrescando || calculando || !ultimaComprobacion) return;   // antes del primer cálculo no hay con qué comparar
    refrescando = true;
    try {
      const antes = (id) => items.find((f) => f.id === id);
      const sc0 = antes("sincubrir"), an0 = antes("anulados");
      const nuevas = await filasResultados(true);
      ultimoRefresco = Date.now();
      items = ordenar([...items.filter((f) => f.id !== "sincubrir" && f.id !== "anulados"), ...nuevas]);
      const sc1 = antes("sincubrir"), an1 = antes("anulados");
      pintarChip();
      const urg = items.reduce((t, f) => t + f.urgente, 0);
      const firmaNueva = items.map((f) => `${f.id}:${f.n}:${f.urgente}`).join("|");
      const cambio = firmaNueva !== ultimaFirma;
      ultimaFirma = firmaNueva;
      ultimaUrgentes = urg;
      if (!cambio) return;
      const nuevosAnulados = (an1 ? an1.n : 0) - (an0 ? an0.n : 0);
      const nuevosSin = (sc1 ? sc1.n : 0) - (sc0 ? sc0.n : 0);
      if (nuevosSin > 0) notificarEnVivo("sincubrir", nuevosSin, sc1 ? sc1.n : nuevosSin, sc1 ? sc1.urgente : 0);
      if (nuevosAnulados > 0) notificarEnVivo("anulados", nuevosAnulados, an1 ? an1.n : nuevosAnulados, 0);
    } catch { /* un fallo de red no molesta: se reintenta en el siguiente ciclo */ }
    finally { refrescando = false; }   // antes quedaba DESPUÉS de los «return» y el refresco se bloqueaba para siempre
  }

  // ---------- Refresco en vivo de TODOS los pendientes ----------
  // Además de lo de Resultados, se recalculan revisión, acreditaciones, ediciones y comentarios:
  //   · cada 2 min con la pestaña visible,
  //   · al volver a la pestaña (si han pasado más de 30 s),
  //   · y 1,5 s después de cualquier cambio hecho desde el panel (publicar, revisar, aceptar una
  //     acreditación, responder una solicitud…), para que el contador baje o suba al momento.
  // Qué avisa: un pendiente nuevo de cualquier tipo, con un toast.
  const REFRESCO_TODO_MS = 2 * 60 * 1000;
  const NOMBRES_AVISO = {
    revision: ["noticia en revisión", "noticias en revisión"],
    acreditaciones: ["acreditación pendiente", "acreditaciones pendientes"], ediciones: ["solicitud de edición", "solicitudes de edición"],
    feedback: ["comentario nuevo de revisión", "comentarios nuevos de revisión"], sincubrir: ["partido sin cubrir", "partidos sin cubrir"],
    anulados: ["partido anulado por reprogramar", "partidos anulados por reprogramar"],
    jornadas: ["jornada con partidos que faltan", "jornadas con partidos que faltan"],
    fichas: ["propuesta de ficha por revisar", "propuestas de fichas por revisar"], rumores: ["rumor por revisar", "rumores por revisar"], sebusca: ["respuesta en «Se busca»", "respuestas en «Se busca»"],
  };
  let refrescandoTodo = false;
  async function refrescarTodo(fresco) {
    if (refrescandoTodo || refrescando || calculando || !ultimaComprobacion) return false;
    refrescandoTodo = true;
    try {
      const previos = new Map(items.map((f) => [f.id, f.n]));
      const nuevos = await calcular(!!fresco);
      ultimaComprobacion = Date.now();
      ultimoRefresco = Date.now();
      items = nuevos;
      pintarChip();
      const urg = items.reduce((t, f) => t + f.urgente, 0);
      const firmaNueva = items.map((f) => `${f.id}:${f.n}:${f.urgente}`).join("|");
      const cambio = firmaNueva !== ultimaFirma;
      ultimaFirma = firmaNueva;
      ultimaUrgentes = urg;
      if (!cambio) return;
      if (!items.length) return;
      items.filter((f) => f.n > (previos.get(f.id) || 0)).forEach((f) => {
        notificarEnVivo(f.id, f.n - (previos.get(f.id) || 0), f.n, f.urgente || 0);
      });
    } catch { /* un fallo de red no molesta: se reintenta en el siguiente ciclo */ }
    finally { refrescandoTodo = false; }
    return true;
  }
  // Tras un cambio hecho desde el panel (cualquier petición que no sea de lectura) se recalcula en breve.
  function vigilarCambiosDelPanel() {
    if (typeof window.apiFetch !== "function" || window.apiFetch.__eofAvisos) return;
    const original = window.apiFetch;
    let t = null;
    const envuelta = function (path, options) {
      const r = original.apply(this, arguments);
      try {
        const metodo = String((options && options.method) || "GET").toUpperCase();
        if (metodo !== "GET" && /^\/api\/(articles|acreditaciones|edit-requests|feedback|results|club-info|admin\/club-info|necesidades|rumores)/.test(String(path))) {
          Promise.resolve(r).then(() => { clearTimeout(t); t = setTimeout(() => refrescarTodo(true), 1500); }, () => {});
        }
      } catch { /* nada */ }
      return r;
    };
    envuelta.__eofAvisos = true;
    window.apiFetch = envuelta;
  }

  // ---------- En vivo mientras se ve el Resumen ----------
  // Con «Inicio» a la vista y la pestaña visible, cada 10 s se piden las huellas ligeras de noticias, resultados y
  // acreditaciones (el mismo sistema que las listas en vivo del panel) y los dos avisos pequeños (solicitudes de
  // edición y comentarios). Solo si algo ha cambiado se recalcula «Requiere tu atención», con datos frescos.
  // Los cambios que hacen OTRAS personas se ven en ~10 s; los propios, 1,5 s después (ver vigilarCambiosDelPanel).
  const VIVO_MS = 10000;
  const VIVO_INACTIVIDAD_MS = 10 * 60 * 1000;
  let vivoFirma = null;
  let vivoOcupado = false;
  let vivoPendiente = false;
  const inicioALaVista = () => {
    const p = $("panel-inicio");
    return !!(p && p.classList.contains("activo")) && document.visibilityState === "visible";
  };
  async function vivoFirmaActual() {
    const nivel4 = typeof nivelUsuarioConectado === "function" ? nivelUsuarioConectado() >= 4 : USER.rol === "admin";
    // Un endpoint que falle (p. ej. 403 en acreditaciones para quien no las gestiona) cuenta como «x»: no cambia la firma.
    const pedir = (url) => Promise.resolve().then(() => apiFetch(url)).then((r) => JSON.stringify(r), () => "x");
    const partes = await Promise.all([
      nivel4 ? pedir("/api/articles/huella") : "",
      nivel4 ? pedir("/api/acreditaciones/huella") : "",
      pedir("/api/results/huella"),
      nivel4 ? pedir("/api/admin/club-info/solicitudes") : "",
      USER.rol === "admin" ? pedir("/api/rumores/panel/pendientes") : "",
      pedir("/api/edit-requests?estado=pendiente"),
      pedir("/api/feedback/resumen"),
    ]);
    return partes.join("§");
  }
  async function vivoTick(forzar) {
    if (vivoOcupado || !ultimaComprobacion || !inicioALaVista()) return;
    if (typeof enVivoUltimaActividad === "number" && Date.now() - enVivoUltimaActividad > VIVO_INACTIVIDAD_MS) return;
    vivoOcupado = true;
    try {
      const f = await vivoFirmaActual();
      const cambio = vivoFirma !== null && f !== vivoFirma;
      vivoFirma = f;
      if (cambio || forzar || vivoPendiente) vivoPendiente = !(await refrescarTodo(true));   // si estaba ocupado, se reintenta en el siguiente ciclo
    } catch { /* se reintenta en el siguiente ciclo */ }
    finally { vivoOcupado = false; }
  }

  // ---------- Aviso breve al entrar en la pestaña Resultados ----------
  const CLAVE_TOAST = "eof_avisos_resultados_toast";
  function avisarAlEntrarEnResultados() {
    const sc = items.find((f) => f.id === "sincubrir");
    const an = items.find((f) => f.id === "anulados");
    if (!sc && !an) return;
    const firma = `${sc ? sc.n : 0}:${sc ? sc.urgente : 0}:${an ? an.n : 0}`;
    try { if (sessionStorage.getItem(CLAVE_TOAST) === firma) return; sessionStorage.setItem(CLAVE_TOAST, firma); } catch { /* nada */ }
    const partes = [];
    if (sc) partes.push(`${plural(sc.n, "partido sin cubrir", "partidos sin cubrir")}${sc.urgente ? ` (${sc.urgente} en juego sin nadie)` : ""}`);
    if (an) partes.push(`${plural(an.n, "anulado por reprogramar", "anulados por reprogramar")}`);
    try { if (window.EOF && EOF.toast) EOF.toast(`Pendiente en Resultados: ${partes.join(" · ")}.`, sc && sc.urgente ? "error" : "info", 7000); } catch { /* sin toast */ }
  }
  function vigilarPestanaResultados() {
    const panel = $("panel-resultados");
    if (!panel || typeof MutationObserver === "undefined") return;
    let activo = panel.classList.contains("activo");
    new MutationObserver(() => {
      const ahora = panel.classList.contains("activo");
      if (ahora && !activo) avisarAlEntrarEnResultados();
      activo = ahora;
    }).observe(panel, { attributes: true, attributeFilter: ["class"] });
  }

  // API para la página «Inicio»: leer los pendientes ya calculados, pedir el primer cálculo sin esperar
  // y navegar a cada uno con los mismos filtros que la tarjeta.
  window.EOFAvisosEntrada = {
    items: () => items.slice(),
    listo: () => ultimaComprobacion > 0,
    pedir: () => { if (!ultimaComprobacion && !calculando) comprobar(true); },
    ir: irA,
  };

  function iniciar() {
    vigilarPestanaResultados();
    setInterval(() => { if (document.visibilityState === "visible" && ultimaComprobacion > 0 && Date.now() - ultimoRefresco > REFRESCO_RESULTADOS_MS - 5000) refrescarResultados(); }, 30000);
    // Cuando admin.js recarga la lista de Resultados (lo hace solo cada minuto, y tras reprogramar/anular/confirmar)
    // se aprovecha esa lista, sin pedir nada al servidor.
    if (typeof window.actualizarAvisoAnuladosResultados === "function") {
      const original = window.actualizarAvisoAnuladosResultados;
      let t = null;
      window.actualizarAvisoAnuladosResultados = function () {
        const r = original.apply(this, arguments);
        clearTimeout(t); t = setTimeout(refrescarResultados, 600);
        return r;
      };
    }
    vigilarCambiosDelPanel();
    setInterval(() => { if (document.visibilityState === "visible" && ultimaComprobacion > 0 && Date.now() - ultimaComprobacion > REFRESCO_TODO_MS - 5000) refrescarTodo(); }, 30000);
    setInterval(() => vivoTick(false), VIVO_MS);
    document.addEventListener("eof:inicio-visible", () => vivoTick(false));
    window.addEventListener("online", () => vivoTick(true));
    // Un poco después de arrancar, para no competir con la carga del panel (el aviso del resumen mensual va a los 3,5 s).
    setTimeout(() => { if (!ultimaComprobacion && !calculando) comprobar(true); }, 5000);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible" && Date.now() - ultimaComprobacion > 30000) refrescarTodo(true);
      if (document.visibilityState === "visible") vivoTick(false);
    });
    // Si hay un solo documento abierto mucho rato, también se refresca el contador.
    setInterval(() => { if (document.visibilityState === "visible" && Date.now() - ultimaComprobacion > RECHEQUEO_MS) comprobar(false); }, RECHEQUEO_MS);
  }
  iniciar();
})();
