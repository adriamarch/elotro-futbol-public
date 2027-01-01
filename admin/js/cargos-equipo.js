// ---------- Cargos y equipo: un solo modal y un solo directorio ----------
// Reúne en UN sitio lo que antes estaba repartido:
//   · Modal «Cargos de <persona>» (solo Responsables): grupo de trabajo, Sub-Responsable del grupo y
//     Sub-Responsable de ÁREAS (acreditaciones u otras) con un interruptor cada una. Un área NO necesita ser un
//     grupo de trabajo: «las acreditaciones» existe siempre y se puede crear cualquier otra desde el mismo modal.
//   · Directorio «Equipo» en Funcionalidades > Información: todas las personas con su rol, grupo y cargos.
// No añade endpoints: reutiliza EOFGruposTrabajo (grupos, líder, funciones) y EOFAreasSub (áreas).
// Se abre desde: botón «Gestionar» de cada fila de Usuarios, tarjetas del directorio y tarjetas de áreas.
(function () {
  "use strict";

  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const soyAdmin = () => typeof USER !== "undefined" && !!USER && USER.rol === "admin";
  const veoEquipo = () => typeof USER === "undefined" || !USER || USER.rol === "admin" || USER.rol === "redactor";
  const miId = () => (typeof USER !== "undefined" && USER ? Number(USER.id) : -1);
  const GT = () => window.EOFGruposTrabajo || null;
  const AS = () => window.EOFAreasSub || null;
  const toast = (m, t) => { try { window.EOF.toast(m, t || "info"); } catch { /* sin avisos */ } };
  const urlAvatar = (u) => (typeof u === "string" && /^https:\/\//i.test(u) ? u : "");
  const colorSeguro = (c) => (/^#[0-9a-f]{6}$/i.test(c || "") ? c : "#5b6672");
  const rolEtiqueta = (r) => (r === "fotografo" ? "Fotógrafo" : r === "admin" ? "Responsable" : "Redactor");
  const iniciales = (txt) => {
    const p = String(txt || "?").trim().split(/\s+/).filter(Boolean);
    const a = p[0] || "?";
    return (a[0] + (p.length > 1 ? p[1][0] : (a[1] || ""))).toUpperCase();
  };
  const avatar = (p, extra) => {
    const src = urlAvatar(p.avatar || p.avatar_url);
    return `<span class="ce-av${extra ? " " + extra : ""}" aria-hidden="true">${src ? `<img src="${esc(src)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : esc(iniciales(p.nombre || p.username))}</span>`;
  };

  const ICO = {
    estrella: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.8 6.8 19.6l1-5.8L3.5 9.7l5.9-.9z"/></svg>',
    grupo: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8" r="3.2"/><circle cx="17" cy="9.5" r="2.5"/><path d="M3 19c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5M15.5 14.2c3 0 5.5 1.8 5.5 4.8"/></svg>',
    llave: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M16 7l3 3M14 9l2 2"/></svg>',
    lapiz: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4"/></svg>',
    mas: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
    buscar: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/></svg>',
    ok: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
    grafico: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3v18h18M7 15v3M12 9v9M17 5v13"/></svg>',
  };

  // ---------- datos ----------
  let usuariosPropios = [];      // /api/users cargado por este módulo si Usuarios aún no se ha abierto
  let pidiendoUsuarios = false;

  function listaUsuarios() {
    if (typeof USUARIOS_LISTA !== "undefined" && Array.isArray(USUARIOS_LISTA) && USUARIOS_LISTA.length) return USUARIOS_LISTA;
    return usuariosPropios;
  }
  async function asegurarUsuarios() {
    if (!soyAdmin() || pidiendoUsuarios) return;
    if (typeof USUARIOS_LISTA !== "undefined" && Array.isArray(USUARIOS_LISTA) && USUARIOS_LISTA.length) return;
    if (usuariosPropios.length) return;
    pidiendoUsuarios = true;
    try {
      const r = await apiFetch("/api/users");
      usuariosPropios = (r && Array.isArray(r.users)) ? r.users : [];
    } catch { usuariosPropios = []; }
    pidiendoUsuarios = false;
    pintarEquipo();
  }

  // Une todas las fuentes en una lista de personas con sus cargos ya calculados.
  function construirPersonas() {
    const g = GT() ? GT().datos() : { grupos: [], responsables: [], cargado: false };
    const areas = AS() && AS().cargado() ? AS().areas() : [];
    const mapa = new Map();
    const tomar = (id, base) => {
      id = Number(id);
      const p = mapa.get(id) || { id, nombre: "", rol: "", avatar: "", cargos: [], grupo: null, esLider: false, areasIds: [], funciones: [] };
      Object.keys(base || {}).forEach((k) => { if (base[k] != null && base[k] !== "" && !(Array.isArray(base[k]) && !base[k].length)) p[k] = base[k]; });
      mapa.set(id, p);
      return p;
    };
    if (soyAdmin()) {
      listaUsuarios().forEach((u) => {
        if (Number(u.activo) !== 1 && u.activo !== true) return;
        if (u.rol === "fotografo" || u.rol === "redactor" || u.rol === "admin") {
          tomar(u.id, { nombre: u.nombre || u.username, rol: u.rol, avatar: u.avatar_url, funciones: u.funciones || [] });
        }
      });
    }
    (g.responsables || []).forEach((r) => tomar(r.id, { nombre: r.nombre, rol: "admin", avatar: r.avatar, funciones: r.funciones || [] }));
    (g.grupos || []).forEach((gr) => (gr.miembros || []).forEach((m) => {
      const p = tomar(m.id, { nombre: m.nombre, rol: m.rol, avatar: m.avatar });
      p.grupo = { id: gr.id, nombre: gr.nombre, color: colorSeguro(gr.color) };
      if (gr.lider && Number(gr.lider.id) === Number(m.id)) p.esLider = true;
    }));
    areas.forEach((a) => (a.miembros || []).forEach((m) => {
      const p = tomar(m.id, { nombre: m.nombre, rol: "redactor", avatar: m.avatar });
      if (!p.rol) p.rol = "redactor";
      p.areasIds.push(a.id);
    }));
    const tit = GT() ? GT().tituloCargo : (a, b) => a;
    mapa.forEach((p) => {
      if (p.rol === "admin") p.cargos.push({ tipo: "resp", texto: tit("Responsable", p.funciones) });
      if (p.esLider && p.grupo) p.cargos.push({ tipo: "sub", texto: tit("Sub-Responsable", [p.grupo.nombre]), color: p.grupo.color });
      p.areasIds.forEach((id) => { const a = areas.find((x) => x.id === id); if (a) p.cargos.push({ tipo: "area", texto: a.titulo, permiso: !!a.permiso }); });
    });
    return [...mapa.values()].filter((p) => p.nombre).sort((a, b) => {
      const peso = (p) => (p.rol === "admin" ? 0 : (p.cargos.length ? 1 : (p.rol === "redactor" ? 2 : 3)));
      return peso(a) - peso(b) || String(a.nombre).localeCompare(String(b.nombre), "es");
    });
  }

  // ---------- directorio «Equipo» ----------
  const filtro = { texto: "", vista: "todos" };
  let listaEl = null;

  function pintarEquipo() {
    const cont = document.getElementById("equipoCargos");
    const seccion = document.getElementById("infoEquipo");
    if (seccion) seccion.hidden = !veoEquipo();
    if (!cont || !veoEquipo()) return;
    const cargado = GT() && GT().datos().cargado;
    if (!cargado) {
      cont.innerHTML = `<div class="ce-esqueleto" aria-busy="true" aria-label="Cargando el equipo"><span></span><span></span><span></span></div>`;
      listaEl = null;
      return;
    }
    if (!document.getElementById("ceListaEquipo")) montarEsqueletoEquipo(cont);
    pintarLista();
    if (soyAdmin()) asegurarUsuarios();
  }

  function montarEsqueletoEquipo(cont) {
    const vistas = [["todos", "Todos"], ["resp", "Responsables"], ["sub", "Con cargo"], ["redactor", "Redactores"]];
    if (soyAdmin()) vistas.push(["fotografo", "Fotógrafos"]);
    cont.innerHTML = `<div class="ce-barra">
        <label class="ce-buscar">${ICO.buscar}<span class="ce-sr">Buscar en el equipo</span><input type="search" id="ceBuscar" placeholder="Buscar por nombre, cargo o grupo…" autocomplete="off" value="${esc(filtro.texto)}"></label>
        <div class="ce-chips" role="group" aria-label="Filtrar el equipo">${vistas.map(([k, t]) => `<button type="button" class="ce-chip${filtro.vista === k ? " activo" : ""}" data-ce-vista="${k}">${t}<b></b></button>`).join("")}</div>
      </div>
      <p class="ce-resumen" id="ceResumen" aria-live="polite"></p>
      <div class="ce-rejilla" id="ceListaEquipo"></div>`;
  }

  function coincide(p, q) {
    if (!q) return true;
    const base = [p.nombre, rolEtiqueta(p.rol), p.grupo && p.grupo.nombre].concat(p.cargos.map((c) => c.texto)).join(" ").toLowerCase();
    return q.toLowerCase().split(/\s+/).filter(Boolean).every((t) => base.includes(t));
  }
  const enVista = (p, v) => v === "todos" || (v === "resp" && p.rol === "admin") || (v === "sub" && p.cargos.length > 0 && p.rol !== "admin")
    || (v === "redactor" && p.rol === "redactor") || (v === "fotografo" && p.rol === "fotografo");

  function tarjetaPersona(p) {
    const gr = p.grupo ? `<span class="ce-grupo" style="--gt:${esc(p.grupo.color)}"><i></i>${esc(p.grupo.nombre)}</span>` : (p.rol === "fotografo" ? "" : `<span class="ce-grupo ce-grupo-no">Sin grupo</span>`);
    const cargos = p.cargos.length
      ? p.cargos.map((c) => `<span class="ce-cargo ce-cargo-${c.tipo}"${c.color ? ` style="--gt:${esc(c.color)}"` : ""}${c.permiso ? ' title="Este cargo da un permiso en el panel"' : ""}>${c.tipo === "resp" ? "" : ICO.estrella}${esc(c.texto)}</span>`).join("")
      : `<span class="ce-cargo ce-cargo-vacio">${p.rol === "fotografo" ? "Fotografía" : "Sin cargo"}</span>`;
    const puedeEditar = soyAdmin() && p.rol !== "fotografo";
    return `<article class="ce-persona${p.id === miId() ? " ce-yo" : ""}" data-ce-persona="${p.id}">
      <header>${avatar(p, "ce-av-g")}<div class="ce-quien"><h5>${esc(p.nombre)}${p.id === miId() ? " <em>(tú)</em>" : ""}</h5><span class="ce-rol" data-rol="${esc(p.rol)}">${esc(rolEtiqueta(p.rol))}</span></div></header>
      <div class="ce-cargos">${cargos}</div>
      ${gr || puedeEditar ? `<footer>${gr}${puedeEditar ? `<button type="button" class="ce-btn ce-btn-peq" data-ce="cargos" data-ce-user="${p.id}">${ICO.lapiz}Gestionar</button>` : ""}</footer>` : ""}
    </article>`;
  }

  function pintarLista() {
    const lista = document.getElementById("ceListaEquipo");
    if (!lista) return;
    const todas = construirPersonas();
    const q = filtro.texto.trim();
    const visibles = todas.filter((p) => enVista(p, filtro.vista) && coincide(p, q));
    document.querySelectorAll("#equipoCargos [data-ce-vista]").forEach((b) => {
      const k = b.dataset.ceVista;
      b.classList.toggle("activo", filtro.vista === k);
      const n = b.querySelector("b"); if (n) n.textContent = todas.filter((p) => enVista(p, k) && coincide(p, q)).length;
    });
    const res = document.getElementById("ceResumen");
    if (res) res.textContent = `${visibles.length} ${visibles.length === 1 ? "persona" : "personas"}${q || filtro.vista !== "todos" ? ` de ${todas.length}` : ""}`;
    lista.innerHTML = visibles.length ? visibles.map(tarjetaPersona).join("")
      : `<div class="ce-vacio">${ICO.grupo}<p>Nadie coincide con ese filtro.</p></div>`;
  }

  document.addEventListener("input", (e) => {
    if (e.target && e.target.id === "ceBuscar") { filtro.texto = e.target.value; pintarLista(); }
  });

  // ---------- modal «Gestionar colaborador» ----------
  // Un solo modal con pestañas que sustituye a los antiguos modales sueltos (Cargos, Equipo y categoría,
  // Nivel) y a los botones de la fila de Usuarios:
  //   · Info           → ficha de la persona, solo lectura (GET /api/users/:id/ficha + lo que ya trae la lista).
  //   · Rol y cargos   → rol, grupo, Sub-Responsable de grupo y de áreas, funciones. Se guarda al instante.
  //   · Equipo y nivel → equipos, categoría complementaria, nivel y nota. Un único «Guardar cambios».
  //   · Cuenta         → nueva contraseña, 2FA, firma sin apellidos, activa/inactiva, avisos y Eliminar.
  // Reutiliza los endpoints actuales (PUT /api/users/:id, /nivel, reset-password, reset-2fa, DELETE): sin migraciones.
  let modal = null;
  let personaId = null;
  let ocupado = false;
  let focoPrevio = null;
  let pestana = "cargos";
  let eq = null; // estado de la pestaña «Equipo y nivel» (pickers, nivel inicial…)
  let repintarPendiente = false; // un repintado se aplazó porque la persona estaba usando un desplegable o un campo
  let forzarPintado = false;     // true = sustituir el HTML aunque no haya cambiado (tras una acción propia)

  // Asigna innerHTML solo si el contenido cambia. Antes cada carga asíncrona (grupos, áreas, usuarios, actividad)
  // reescribía los <select> y el desplegable aunque no hubiera cambios: en móvil, si llegaba justo al pulsar, el
  // selector nativo o la lista se destruían y parecía que «no se abría».
  function ponerHtml(el, html) {
    if (!el) return;
    if (!forzarPintado && el._gcHtml === html && el.isConnected) return;
    el.innerHTML = html;
    el._gcHtml = html;
  }
  // ¿Está la persona usando ahora un desplegable, un selector o escribiendo en un campo del modal?
  function usandoControl() {
    if (!modal) return false;
    if (modal.querySelector(".gc-dd-lista:not([hidden])")) return true;
    const a = document.activeElement;
    if (!a || !modal.contains(a)) return false;
    if (a.tagName === "SELECT") return true;
    if (a.tagName === "TEXTAREA" || (a.tagName === "INPUT" && !/^(checkbox|radio|button|submit)$/.test(a.type))) {
      return !!a.closest("#gcPan-info,#gcPan-cargos,#gcPan-actividad,#gcPan-cuenta");
    }
    return false;
  }
  function repintarSiPendiente() {
    if (!repintarPendiente || !modal || personaId == null || !modal.classList.contains("abierto")) return;
    if (usandoControl()) return;
    repintarPendiente = false;
    pintarDinamicos();
    pintarActividad();
  }

  function datosPersona(id) {
    const u = listaUsuarios().find((x) => Number(x.id) === Number(id));
    const p = construirPersonas().find((x) => x.id === Number(id));
    if (!u && !p) return null;
    return {
      id: Number(id),
      nombre: (u && (u.nombre || u.username)) || (p && p.nombre) || "",
      rol: (u && u.rol) || (p && p.rol) || "redactor",
      avatar: (u && u.avatar_url) || (p && p.avatar) || "",
      funciones: (u && u.funciones) || (p && p.funciones) || [],
      activo: u ? (Number(u.activo) === 1 || u.activo === true) : true,
    };
  }
  const usuarioDe = (id) => listaUsuarios().find((x) => Number(x.id) === Number(id)) || null;
  const soyYo = (id) => Number(id) === miId();

  // Pide la lista fresca al servidor (la tabla de Usuarios se repinta sola) y devuelve la persona actualizada.
  async function recargar() {
    try { if (typeof cargaUsuarios === "function") await cargaUsuarios({ silencioso: true }); } catch { /* se mantiene la lista en memoria */ }
  }

  async function abrir(userId, tab) {
    if (!soyAdmin()) return;
    if (typeof usuariosPuedeEscribir === "function" && !usuariosPuedeEscribir()) {
      toast("La lista no está actualizada todavía: espera un momento y vuelve a intentarlo", "error");
      return;
    }
    if (!usuarioDe(userId)) await asegurarUsuarios();
    const d = datosPersona(userId);
    if (!d || !usuarioDe(userId)) { toast("No se ha encontrado a esa persona", "error"); return; }
    personaId = Number(userId);
    repintarPendiente = false;
    act = { id: null, cargando: false, error: "", datos: null }; // excepcionalidades y estadísticas siempre frescas al abrir
    est = { id: null, cargando: false, error: "", datos: null };
    ficha = { id: null, cargando: false, error: "", datos: null };
    modoInfo = "";
    focoPrevio = document.activeElement;
    scrollDe = {};
    pestana = ["info", "cargos", "equipo", "actividad", "estadisticas", "cuenta"].includes(tab) && !bloqueada(tab, d) ? tab : (d.rol === "fotografo" ? "equipo" : "cargos");
    if (!modal) {
      modal = document.createElement("div");
      modal.className = "modal-overlay ce-modal gc-modal";
      modal.id = "modalCargosEquipo";
      modal.addEventListener("pointerdown", (e) => { pulsadoEnFondo = e.target === modal; });
      modal.addEventListener("click", alClickModal);
      modal.addEventListener("change", alCambioModal);
      modal.addEventListener("submit", alEnviarModal);
      modal.addEventListener("keydown", alTeclaModal);
      modal.addEventListener("keyup", alSoltarTecla);
      modal.addEventListener("focusout", () => { setTimeout(repintarSiPendiente, 160); });
      modal.addEventListener("touchstart", alEmpezarArrastre, { passive: true });
      document.body.appendChild(modal);
    }
    apuntarHistorial();
    pintarShell();
    modal.classList.add("abierto", "ce-anima");
    setTimeout(() => { if (modal) modal.classList.remove("ce-anima"); }, 320);
    const t = modal.querySelector(".gc-tab[aria-selected='true']") || modal.querySelector("[data-ce='cerrar']");
    if (t) { try { t.focus({ preventScroll: true }); } catch { t.focus(); } }
    cargarNivel(personaId);
    // Asegura datos frescos de grupos y áreas por si otro Responsable los cambió.
    Promise.all([GT() && GT().cargar(true), AS() && AS().cargar()]).then(() => { if (modal && modal.classList.contains("abierto")) pintarDinamicos(); });
  }
  // ¿Hay equipo, categorías o nivel tocados sin guardar? (misma comparación que guardarEquipo)
  function hayCambiosSinGuardar() {
    if (mensajeAMedias()) return true;
    if (!modal || !eq || !eq.pickerEq || !eq.pickerCat) return false;
    try {
      const mismo = (a, b) => JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());
      const cambiaEq = !mismo(eq.pickerEq.obtenerSeleccion(), eq.equipos0) || !mismo(eq.pickerCat.obtenerSeleccion(), eq.cats0);
      const sel = modal.querySelector('input[name="gcNivel"]:checked');
      const notaEl = modal.querySelector("#gcNivelNota");
      const nivel = sel ? parseInt(sel.value, 10) : eq.nivel0;
      return cambiaEq || (!eq.esAdmin && (nivel !== eq.nivel0 || !!(notaEl && notaEl.value.trim())));
    } catch { return false; }
  }
  // Un mensaje a medias tampoco se pierde sin avisar.
  const mensajeAMedias = () => { const t = modal && modal.querySelector('[data-gc-form="mensaje"] textarea, [data-gc-form="nota"] textarea'); return !!(t && t.value.trim()); };
  let confirmandoCierre = false;
  // Cerrar a mano (✕, fuera de la caja o Escape): si hay cambios sin guardar se pregunta antes de perderlos.
  async function intentarCerrar() {
    if (!modal || confirmandoCierre) return;
    if (!ocupado && hayCambiosSinGuardar() && window.EOF && window.EOF.confirmar) {
      confirmandoCierre = true;
      let ok = false;
      try { ok = await window.EOF.confirmar(mensajeAMedias() ? "Tienes un texto a medias. Si cierras ahora se perderá." : "Tienes cambios sin guardar en equipo, categoría o nivel. Si cierras ahora se perderán.", { textoConfirmar: "Cerrar sin guardar", textoCancelar: "Seguir editando" }); } finally { confirmandoCierre = false; }
      if (!ok) return;
    }
    cerrar();
  }
  function cerrar() {
    if (!modal) return;
    cerrarDesplegables();
    modal.classList.remove("abierto");
    soltarHistorial();
    personaId = null;
    eq = null;
    repintarPendiente = false;
    if (focoPrevio && focoPrevio.focus && document.contains(focoPrevio)) { try { focoPrevio.focus(); } catch { /* sin foco */ } }
  }

  // ---------- móvil: botón «atrás» y arrastrar hacia abajo para cerrar ----------
  let scrollDe = {};
  const esMovil = () => !!(window.matchMedia && window.matchMedia("(max-width:640px)").matches);
  // Con el modal abierto, «atrás» cierra el modal en vez de sacar a la persona del panel.
  let enHistorial = false;
  let popsPropios = 0; // los history.back() nuestros también disparan popstate: se descuentan
  function apuntarHistorial() {
    if (enHistorial || popsPropios > 0 || !esMovil()) return; // con un «atrás» nuestro en curso se apunta al terminar
    try { history.pushState({ gc: 1 }, ""); enHistorial = true; } catch { /* sin historial */ }
  }
  function soltarHistorial() {
    if (!enHistorial) return;
    enHistorial = false;
    if (!history.state || history.state.gc !== 1) return; // otra pantalla ha cambiado el historial: no se toca
    popsPropios++;
    try { history.back(); } catch { popsPropios--; }
  }
  window.addEventListener("popstate", () => {
    if (popsPropios > 0) {
      popsPropios--;
      if (modal && modal.classList.contains("abierto")) apuntarHistorial(); // se reabrió mientras tanto
      return;
    }
    if (!enHistorial) return;
    enHistorial = false;
    const otroEncima = document.querySelector("#modalAvisosUsuario.abierto,#modalPasswordGenerada.abierto,.eof-modal-overlay");
    if (!otroEncima && !ocupado && !hayCambiosSinGuardar()) { cerrar(); return; }
    apuntarHistorial(); // sigue abierto: el próximo «atrás» vuelve a contar
    if (!otroEncima && !ocupado) intentarCerrar();
  });
  // Arrastrar la cabecera hacia abajo cierra la hoja. Se escucha en el elemento tocado por si se repinta a medias.
  function alEmpezarArrastre(e) {
    if (!esMovil() || e.touches.length !== 1) return;
    const t = e.target;
    if (!t.closest || !t.closest(".ce-cab") || t.closest("a,button")) return;
    const caja = modal.querySelector(".gc-caja");
    const x0 = e.touches[0].clientX, y0 = e.touches[0].clientY, t0 = Date.now();
    let dy = 0, vertical = null;
    const mover = (ev) => {
      const dx = ev.touches[0].clientX - x0; dy = ev.touches[0].clientY - y0;
      if (vertical === null && Math.hypot(dx, dy) > 8) vertical = dy > Math.abs(dx);
      if (!vertical) return;
      caja.style.transition = "none";
      caja.style.transform = `translateY(${Math.max(0, dy)}px)`;
    };
    const soltar = (ev) => {
      t.removeEventListener("touchmove", mover); t.removeEventListener("touchend", soltar); t.removeEventListener("touchcancel", soltar);
      if (!vertical) return;
      const cierra = ev.type === "touchend" && (dy > 120 || (dy > 40 && dy / Math.max(1, Date.now() - t0) > 0.6));
      caja.style.transition = "transform .2s ease-out";
      if (!cierra || ocupado || hayCambiosSinGuardar()) {
        caja.style.transform = "";
        if (cierra) intentarCerrar();
        return;
      }
      caja.style.transform = "translateY(100%)";
      const id = personaId;
      setTimeout(() => { if (personaId === id) cerrar(); caja.style.transform = ""; caja.style.transition = ""; }, 200);
    };
    t.addEventListener("touchmove", mover, { passive: true }); t.addEventListener("touchend", soltar); t.addEventListener("touchcancel", soltar);
  }

  function interruptor(attrs, activo, titulo, ayuda, extraClase) {
    return `<div class="ce-fila${activo ? " ce-fila-on" : ""}${extraClase ? " " + extraClase : ""}">
      <div class="ce-fila-txt"><b>${titulo}</b>${ayuda ? `<small>${ayuda}</small>` : ""}</div>
      <button type="button" class="ce-switch" role="switch" aria-checked="${activo ? "true" : "false"}" aria-label="${esc(String(titulo).replace(/<[^>]+>/g, ""))}" ${attrs}${ocupado ? " disabled" : ""}><i></i></button>
    </div>`;
  }

  function seccionGrupo(d, grupos) {
    if (!grupos.length) {
      return `<section class="ce-sec"><h4><span>${ICO.grupo}</span>Grupo de trabajo</h4>
        <p class="ce-nota">Todavía no hay grupos de trabajo. Puedes crearlos desde Usuarios; mientras tanto sigues pudiendo dar cargos de área abajo.</p></section>`;
    }
    const g = grupos.find((x) => (x.miembros || []).some((m) => Number(m.id) === d.id)) || null;
    const esLider = !!(g && g.lider && Number(g.lider.id) === d.id);
    return `<section class="ce-sec"><h4><span>${ICO.grupo}</span>Grupo de trabajo</h4>
      <label class="ce-campo"><span class="ce-sr">Grupo de trabajo de ${esc(d.nombre)}</span>
        <select data-ce-grupo${ocupado ? " disabled" : ""}>
          <option value="">Sin grupo</option>
          ${grupos.map((x) => `<option value="${esc(x.id)}"${g && g.id === x.id ? " selected" : ""}>${esc(x.nombre)}</option>`).join("")}
        </select></label>
      ${g ? interruptor(`data-ce-lider="${esc(g.id)}" data-ce-quitar="${esveces(esLider)}"`, esLider, `Sub-Responsable de ${esc(g.nombre)}`, esLider ? "Es quien lidera este grupo." : (g.lider ? `Ahora lo es ${esc(g.lider.nombre)}; si lo activas, pasará a serlo ${esc(d.nombre)}.` : "El grupo no tiene Sub-Responsable todavía.")) : `<p class="ce-nota">Elige un grupo para poder nombrarle Sub-Responsable del mismo.</p>`}
    </section>`;
  }
  const esveces = (b) => (b ? "1" : "0");

  function seccionAreas(d, areas) {
    if (d.rol === "admin") {
      return `<section class="ce-sec"><h4><span>${ICO.llave}</span>Sub-Responsable de áreas</h4>
        <p class="ce-nota">Un Responsable ya tiene acceso a todo, incluidas las acreditaciones. Los cargos de área son para redactores.</p></section>`;
    }
    if (!d.activo) {
      return `<section class="ce-sec"><h4><span>${ICO.llave}</span>Sub-Responsable de áreas</h4>
        <p class="ce-nota">Esta cuenta está desactivada. Actívala para poder darle un cargo de área.</p></section>`;
    }
    const filas = areas.map((a) => {
      const es = (a.miembros || []).some((m) => Number(m.id) === d.id);
      const lleno = !es && (a.miembros || []).length >= 5;
      const permiso = a.permiso
        ? `<span class="ce-perm ce-perm-si">Puede gestionar las solicitudes de acreditación</span>`
        : `<span class="ce-perm">Solo cargo, no cambia permisos</span>`;
      return interruptor(`data-ce-area="${esc(a.id)}" data-ce-quitar="${esveces(es)}"${lleno ? " disabled title=\"Máximo 5 personas por área\"" : ""}`, es, esc(a.titulo), permiso, a.fija ? "ce-fila-destacada" : "");
    }).join("");
    return `<section class="ce-sec"><h4><span>${ICO.llave}</span>Sub-Responsable de áreas</h4>
      <p class="ce-nota">Las áreas no son grupos de trabajo: una persona puede tener las que quieras, estén o no en un grupo.</p>
      <div class="ce-filas">${filas || `<p class="ce-nota">Todavía no hay áreas.</p>`}</div>
      <form class="ce-nueva" data-ce-form="area" autocomplete="off">
        <label for="ceNuevaArea" class="ce-sr">Nueva área</label>
        <input id="ceNuevaArea" type="text" maxlength="40" placeholder="Nueva área con artículo: el Diseño, las Redes…"${ocupado ? " disabled" : ""}>
        <button type="submit" class="ce-btn ce-btn-peq"${ocupado ? " disabled" : ""}>${ICO.mas}Crear y nombrar</button>
      </form>
    </section>`;
  }

  function seccionFunciones(d) {
    if (d.rol !== "admin") return "";
    const f = (d.funciones || []).filter(Boolean);
    const cargo = GT() ? GT().tituloCargo("Responsable", f) : "Responsable";
    return `<section class="ce-sec"><h4><span>${ICO.estrella}</span>Funciones del Responsable</h4>
      <p class="ce-cargo-vista">${esc(cargo)}</p>
      <button type="button" class="ce-btn ce-btn-peq" data-ce="funciones">${ICO.lapiz}${f.length ? "Cambiar funciones" : "Añadir funciones"}</button>
    </section>`;
  }


  Object.assign(ICO, {
    persona: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="3.6"/><path d="M5 20c0-3.6 3.1-6 7-6s7 2.4 7 6"/></svg>',
    nivel: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 20v-7M12 20V5M19 20v-10"/></svg>',
    candado: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>',
    ojo: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="2.8"/></svg>',
    papelera: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13"/></svg>',
    pc: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4.5" width="18" height="12" rx="2"/><path d="M8.5 20h7M12 16.5V20"/></svg>',
    nota: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3.5h12a1.5 1.5 0 0 1 1.5 1.5v9l-5.5 6.5H6A1.5 1.5 0 0 1 4.500 19V5A1.5 1.5 0 0 1 6 3.500z"/><path d="M19.500 14H14v6.500M8.500 8.500h7M8.500 12h4"/></svg>'.replace(/\.500/g, ".5"),
    alerta: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10.300 3.900 1.800 18a2 2 0 0 0 1.700 3h17a2 2 0 0 0 1.700-3L13.700 3.900a2 2 0 0 0-3.400 0z"/><path d="M12 9v4M12 17h.01"/></svg>'.replace(/\.(\d)00/g, ".$1"),
    bolsa: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><path d="M3 6h18M16 10a4 4 0 0 1-8 0"/></svg>',
    ant: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 5-7 7 7 7"/></svg>',
    sig: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg>',
    info: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 11v5M12 8h.01"/></svg>',
    copiar: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8.5" y="8.5" width="11" height="11" rx="2"/><path d="M15.5 8.5V6a1.5 1.5 0 0 0-1.5-1.5H6A1.5 1.5 0 0 0 4.5 6v8A1.5 1.5 0 0 0 6 15.5h2.5"/></svg>',
    reloj: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>',
    sobre: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5.5" width="18" height="13" rx="2"/><path d="M3.5 7l8.5 6 8.5-6"/></svg>',
  });

  const PESTANAS = [["info", "Info", "info"], ["cargos", "Rol y cargos", "estrella"], ["equipo", "Equipo y nivel", "nivel"], ["actividad", "Actividad", "reloj"], ["estadisticas", "Estadísticas", "grafico"], ["cuenta", "Cuenta", "candado"]];
  // En móvil las seis pestañas caben a la vez con un nombre corto (el completo sigue en aria-label).
  const PESTANA_CORTA = { cargos: "Cargos", equipo: "Equipo", estadisticas: "Cifras" };
  const textoPestana = (k, t) => (PESTANA_CORTA[k] ? `<span class="gc-tab-largo">${t}</span><span class="gc-tab-corto">${PESTANA_CORTA[k]}</span>` : `<span>${t}</span>`);
  // Los Responsables se dedican solo a serlo: no tienen equipo ni categoría y su nivel es siempre el máximo.
  // La pestaña «Equipo y nivel» se ve, pero bloqueada (no se puede abrir).
  const pestanasDe = () => PESTANAS;
  const bloqueada = (k, d) => k === "equipo" && !!d && d.rol === "admin";

  function pintarShell() {
    const d = datosPersona(personaId);
    if (!d) { cerrar(); return; }
    modal.innerHTML = `<div class="modal-caja ce-caja gc-caja" role="dialog" aria-modal="true" aria-labelledby="ceTitulo">
      <button type="button" class="modal-cerrar" data-ce="cerrar" aria-label="Cerrar">&times;</button>
      <header class="ce-cab" id="gcCab"></header>
      <div class="gc-tabs" role="tablist" aria-label="Qué quieres gestionar">${pestanasDe(d).map(([k, t, i]) => bloqueada(k, d)
        ? `<button type="button" class="gc-tab gc-tab-bloqueada" role="tab" aria-label="${t}" id="gcTab-${k}" data-gc-tab="${k}" aria-controls="gcPan-${k}" aria-selected="false" aria-disabled="true" disabled tabindex="-1" title="Los Responsables no tienen equipo ni nivel: se dedican solo a serlo">${ICO[i]}${textoPestana(k, t)}${ICO.candado}</button>`
        : `<button type="button" class="gc-tab" role="tab" aria-label="${t}" id="gcTab-${k}" data-gc-tab="${k}" aria-controls="gcPan-${k}" aria-selected="false" tabindex="-1">${ICO[i]}${textoPestana(k, t)}</button>`).join("")}</div>
      <div class="ce-cuerpo gc-cuerpo">
        ${pestanasDe(d).map(([k]) => `<div class="gc-panel" role="tabpanel" id="gcPan-${k}" aria-labelledby="gcTab-${k}" hidden>${k === "actividad" ? `<div id="gcActAvisos"></div><div class="gc-act-est" id="gcActEst"></div><div id="gcActExc"></div>` : ""}</div>`).join("")}
      </div>
      <p class="gc-msg" id="gcMsg" role="alert" hidden></p>
      <footer class="ce-pie" id="gcPie"></footer>
    </div>`;
    pintarDinamicos();
    pintarPanelEq();
    if (bloqueada(pestana, d)) pestana = "cargos"; // p. ej. al pasar a Responsable desde «Equipo y nivel»
    mostrarPestana(pestana);
  }

  function mostrarPestana(k) {
    if (!modal) return;
    if (bloqueada(k, datosPersona(personaId))) k = "cargos";
    const cuerpo = modal.querySelector(".gc-cuerpo");
    if (cuerpo && pestana !== k) scrollDe[pestana] = cuerpo.scrollTop; // cada pestaña recuerda por dónde iba
    const cambia = pestana !== k;
    pestana = k;
    cerrarDesplegables();
    pestanasDe().forEach(([clave]) => {
      const t = modal.querySelector(`#gcTab-${clave}`);
      const p = modal.querySelector(`#gcPan-${clave}`);
      const on = clave === k;
      if (t) { t.setAttribute("aria-selected", on ? "true" : "false"); t.tabIndex = on ? 0 : -1; }
      if (p) p.hidden = !on;
    });
    // En móvil la barra de pestañas se desplaza de lado: la activa debe quedar a la vista.
    const barra = modal.querySelector(".gc-tabs"); const activa = modal.querySelector(`#gcTab-${k}`);
    if (barra && activa) barra.scrollLeft = Math.max(0, activa.offsetLeft - (barra.clientWidth - activa.offsetWidth) / 2);
    const caja = modal.querySelector(".gc-caja");
    if (caja) caja.classList.toggle("gc-sin-pie", k !== "equipo"); // en móvil el pie solo sale donde hay algo que guardar
    if (cuerpo && cambia) cuerpo.scrollTop = scrollDe[k] || 0;
    aviso("");
    pintarPie();
    if (k === "actividad") { pintarAvisosActividad(); cargarEstadisticas(); cargarActividad(); }
    if (k === "estadisticas") cargarEstadisticas();
    if (k === "info" || k === "cuenta") cargarFicha();
  }

  function aviso(texto, tipo) {
    const m = modal && modal.querySelector("#gcMsg");
    if (!m) return;
    m.textContent = texto || "";
    m.hidden = !texto;
    m.className = "gc-msg" + (tipo === "ok" ? " gc-msg-ok" : tipo ? " gc-msg-err" : "");
    // En móvil la caja entera hace scroll: sin esto el error quedaba fuera de pantalla y parecía que no pasaba nada.
    if (texto) { try { m.scrollIntoView({ block: "nearest" }); } catch { /* sin scroll */ } }
  }

  function claveFoco(el) {
    if (!el || !el.closest || !el.closest("#gcPan-cargos,#gcPan-cuenta")) return "";
    if (el.dataset.ceArea) return `[data-ce-area="${CSS.escape(el.dataset.ceArea)}"]`;
    if (el.dataset.ceLider) return `[data-ce-lider="${CSS.escape(el.dataset.ceLider)}"]`;
    if (el.dataset.gcSw) return `[data-gc-sw="${CSS.escape(el.dataset.gcSw)}"]`;
    if (el.dataset.gc) return `[data-gc="${CSS.escape(el.dataset.gc)}"]`;
    if (el.hasAttribute("data-ce-grupo")) return "[data-ce-grupo]";
    if (el.hasAttribute("data-gc-rol")) return "[data-gc-rol]";
    return "";
  }

  // Repinta lo que cambia solo (cabecera, cargos, cuenta, pie) SIN tocar la pestaña «Equipo y nivel»,
  // para no perder lo que se esté editando en ella.
  function pintarDinamicos(forzar) {
    if (!modal || personaId == null) return;
    if (!datosPersona(personaId)) { cerrar(); return; }
    // Si la persona tiene abierto un desplegable o un selector, no se le quita de debajo: se repinta al soltarlo.
    if (!forzar && usandoControl()) { repintarPendiente = true; return; }
    repintarPendiente = false;
    forzarPintado = !!forzar;
    try { pintarDinamicosAhora(); } finally { forzarPintado = false; }
  }
  function pintarDinamicosAhora() {
    // En escritorio el que hace scroll es el cuerpo de la pestaña; en móvil, la caja entera.
    const caja0 = modal.querySelector(".ce-caja");
    const cuerpo0 = modal.querySelector(".gc-cuerpo");
    const scroll0 = caja0 ? caja0.scrollTop : 0;
    const scrollC0 = cuerpo0 ? cuerpo0.scrollTop : 0;
    const enfoque = modal.contains(document.activeElement) ? document.activeElement : null;
    const clave = claveFoco(enfoque);
    pintarCab();
    pintarInfo();
    pintarCargos();
    pintarCuenta();
    pintarAvisosActividad();
    pintarPie();
    const caja1 = modal.querySelector(".ce-caja");
    if (caja1 && scroll0) caja1.scrollTop = scroll0;
    const cuerpo1 = modal.querySelector(".gc-cuerpo");
    if (cuerpo1 && scrollC0) cuerpo1.scrollTop = scrollC0;
    if (clave) { const n = modal.querySelector(clave); if (n && !n.disabled && n !== document.activeElement) { try { n.focus({ preventScroll: true }); } catch { n.focus(); } } }
  }

  function pintarCab() {
    const cab = modal.querySelector("#gcCab");
    const d = datosPersona(personaId);
    if (!cab || !d) return;
    const u = usuarioDe(personaId) || {};
    const p = construirPersonas().find((x) => x.id === d.id);
    const cargos = p && p.cargos.length ? p.cargos.map((c) => `<span class="ce-cargo ce-cargo-${c.tipo}"${c.color ? ` style="--gt:${esc(c.color)}"` : ""}>${c.tipo === "resp" ? "" : ICO.estrella}${esc(c.texto)}</span>`).join("") : "";
    const sub = [u.username ? "@" + esc(u.username) : "", u.email ? esc(u.email) : ""].filter(Boolean).join(" · ");
    ponerHtml(cab, `${avatar(d, "ce-av-xl")}
      <div class="ce-cab-txt"><span class="ce-eyebrow">Gestionar colaborador</span><h3 id="ceTitulo">${esc(d.nombre)}${soyYo(d.id) ? " <em>(tú)</em>" : ""}</h3>
        ${sub ? `<span class="gc-sub">${sub}</span>` : ""}
        <div class="ce-cargos"><span class="gc-chip gc-rol-${esc(d.rol)}">${esc(rolEtiqueta(d.rol))}</span><span class="gc-chip ${d.activo ? "gc-chip-ok" : "gc-chip-off"}">${d.activo ? "Activo" : "Inactivo"}</span>${cargos}</div>
        <a class="gc-perfil" href="../autor.html?id=${Number(d.id)}" target="_blank" rel="noopener" aria-label="Ver perfil público">${ICO.ojo}<span>Ver perfil público</span></a></div>
      <div class="gc-nav" role="group" aria-label="Cambiar de persona"><button type="button" data-gc="anterior" title="Persona anterior" aria-label="Persona anterior">${ICO.ant}</button><button type="button" data-gc="siguiente" title="Persona siguiente" aria-label="Persona siguiente">${ICO.sig}</button></div>`);
  }

  function pintarPie() {
    const pie = modal && modal.querySelector("#gcPie");
    if (!pie) return;
    if (pestana === "equipo") {
      ponerHtml(pie, `<span class="ce-pie-nota">${ICO.ok}Equipos, categoría y nivel se guardan juntos</span><button type="button" class="ce-btn ce-btn-pri" data-gc="guardar"${ocupado ? " disabled" : ""}>Guardar cambios</button>`);
    } else if (pestana === "info") {
      ponerHtml(pie, `<span class="ce-pie-nota">Solo para Responsables</span><button type="button" class="ce-btn ce-btn-pri" data-ce="cerrar">Listo</button>`);
    } else {
      ponerHtml(pie, `<span class="ce-pie-nota">${ICO.ok}Los cambios se guardan al instante</span><button type="button" class="ce-btn ce-btn-pri" data-ce="cerrar">Listo</button>`);
    }
  }

  // ---------- pestaña «Rol y cargos» ----------
  function seccionRol(d) {
    const yo = soyYo(d.id);
    const opt = (v, t) => `<option value="${v}"${d.rol === v ? " selected" : ""}>${t}</option>`;
    return `<section class="ce-sec"><h4><span>${ICO.persona}</span>Rol</h4>
      <label class="ce-campo"><span class="ce-sr">Rol de ${esc(d.nombre)}</span>
        <select data-gc-rol${yo || ocupado ? " disabled" : ""}${yo ? ' title="No puedes cambiar tu propio rol"' : ""}>${opt("redactor", "Redactor")}${opt("fotografo", "Fotógrafo")}${opt("admin", "Responsable")}</select></label>
      ${yo ? `<p class="ce-nota">No puedes cambiar tu propio rol.</p>` : ""}
    </section>`;
  }

  function pintarCargos() {
    const cont = modal.querySelector("#gcPan-cargos");
    const d = datosPersona(personaId);
    if (!cont || !d) return;
    const grupos = GT() ? GT().datos().grupos : [];
    const areas = AS() && AS().cargado() ? AS().areas() : [];
    if (d.rol === "fotografo") {
      ponerHtml(cont, seccionRol(d) + `<section class="ce-sec"><h4><span>${ICO.grupo}</span>Grupo y cargos</h4>
        <p class="ce-nota">Los fotógrafos no tienen grupo de trabajo ni cargos de área.</p></section>`);
      return;
    }
    ponerHtml(cont, seccionRol(d) + seccionGrupo(d, grupos) + seccionAreas(d, areas) + seccionFunciones(d));
  }


  // ---------- pestaña «Actividad»: excepcionalidades de actividad ----------
  // Un Responsable concede a un redactor 3 días o 1 semana de margen extra de inactividad por una causa
  // justificable (estudios, fallecimiento de un familiar, salud…). Mientras dura no recibe avisos de inactividad,
  // esos días no cuentan como tiempo sin subir nada y se le manda un correo automático. Endpoints (solo
  // Responsables): GET/POST /api/users/:id/excepcionalidades y DELETE /api/users/:id/excepcionalidades/:eid.
  let act = { id: null, cargando: false, error: "", datos: null };

  const fechaExc = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ""); return m ? `${m[3]}/${m[2]}/${m[1]}` : esc(iso || ""); };
  const ESTADO_EXC = { vigente: ["En vigor", "gc-exc-vigente"], programada: ["Programada", "gc-exc-programada"], finalizada: ["Finalizada", "gc-exc-fin"], cancelada: ["Cancelada", "gc-exc-cancelada"] };

  // Desplegable propio para «Causa» (el <select> nativo no admite iconos ni descripciones y en móvil queda pobre).
  // Mantiene un <input type="hidden" data-gc-exc="causa"> para que el resto del código siga leyendo .value, y lanza
  // un evento «change» al elegir para que alCambioModal siga mostrando u ocultando «Indefinida».
  const CAUSA_VISUAL = {
    estudios: ["🎓", "Exámenes, trabajos o entregas"],
    fallecimiento_familiar: ["🕊️", "Admite duración indefinida"],
    salud: ["🩺", "Enfermedad o lesión"],
    familiar: ["👨‍👩‍👧", "Asuntos de familia"],
    laboral: ["💼", "Carga de trabajo"],
    viaje: ["✈️", "Viaje o vacaciones"],
    otra: ["✍️", "Obliga a escribir el motivo"],
  };
  const ICO_CHEVRON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
  function desplegableCausa(causas, valor) {
    const vis = (id) => CAUSA_VISUAL[id] || ["•", ""];
    const act = causas.find((c) => c.id === valor) || causas[0] || { id: "", etiqueta: "" };
    const fila = (c) => `<li role="option" class="gc-dd-op" id="gcDdOp-${esc(c.id)}" data-gc-dd-val="${esc(c.id)}" aria-selected="${c.id === act.id ? "true" : "false"}"><span class="gc-dd-ico">${vis(c.id)[0]}</span><span class="gc-dd-txt"><b>${esc(c.etiqueta)}</b>${vis(c.id)[1] ? `<small>${esc(vis(c.id)[1])}</small>` : ""}</span><span class="gc-dd-ok">${ICO.ok}</span></li>`;
    return `<div class="gc-dd" data-gc-dd>
      <input type="hidden" data-gc-exc="causa" value="${esc(act.id)}">
      <button type="button" class="gc-dd-btn" data-gc-dd-btn aria-haspopup="listbox" aria-expanded="false" aria-controls="gcDdLista" aria-label="Causa"><span class="gc-dd-ico">${vis(act.id)[0]}</span><span class="gc-dd-txt"><b>${esc(act.etiqueta)}</b></span><span class="gc-dd-chev">${ICO_CHEVRON}</span></button>
      <ul class="gc-dd-lista" id="gcDdLista" role="listbox" tabindex="-1" hidden>${causas.map(fila).join("")}</ul>
    </div>`;
  }
  function cerrarDesplegables(salvo) {
    if (!modal) return false;
    let hubo = false;
    modal.querySelectorAll("[data-gc-dd]").forEach((dd) => {
      if (dd === salvo) return;
      const l = dd.querySelector(".gc-dd-lista");
      if (l && !l.hidden) { l.hidden = true; hubo = true; }
      const b = dd.querySelector("[data-gc-dd-btn]"); if (b) b.setAttribute("aria-expanded", "false");
    });
    if (hubo) setTimeout(repintarSiPendiente, 0);
    return hubo;
  }
  function abrirDesplegable(dd) {
    const l = dd.querySelector(".gc-dd-lista"); const b = dd.querySelector("[data-gc-dd-btn]");
    if (!l || !b || b.disabled) return;
    cerrarDesplegables(dd);
    l.hidden = false; b.setAttribute("aria-expanded", "true");
    const sel = l.querySelector('[aria-selected="true"]') || l.querySelector(".gc-dd-op");
    marcarOpcion(l, sel);
    try { l.scrollIntoView({ block: "nearest" }); } catch { /* sin scroll */ }
  }
  function marcarOpcion(l, op) {
    l.querySelectorAll(".gc-dd-op.gc-dd-foco").forEach((n) => n.classList.remove("gc-dd-foco"));
    if (!op) return;
    op.classList.add("gc-dd-foco"); l.setAttribute("aria-activedescendant", op.id);
    try { op.scrollIntoView({ block: "nearest" }); } catch { /* sin scroll */ }
  }
  function elegirCausa(dd, op) {
    const val = op.dataset.gcDdVal;
    const inp = dd.querySelector('[data-gc-exc="causa"]'); const b = dd.querySelector("[data-gc-dd-btn]");
    if (!inp || !b) return;
    inp.value = val;
    dd.querySelectorAll(".gc-dd-op").forEach((n) => n.setAttribute("aria-selected", n === op ? "true" : "false"));
    b.querySelector(".gc-dd-ico").innerHTML = op.querySelector(".gc-dd-ico").innerHTML;
    b.querySelector(".gc-dd-txt").innerHTML = `<b>${op.querySelector("b").innerHTML}</b>`;
    cerrarDesplegables(); b.focus();
    inp.dispatchEvent(new Event("change", { bubbles: true }));
  }
  // Atajos de fecha (hoy, mañana, próximo lunes), siempre dentro de [hoy, hoy + antelación máxima].
  function atajosFecha(hoy, maxDias) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(hoy || ""); if (!m) return "";
    const base = Date.UTC(+m[1], +m[2] - 1, +m[3]);
    const iso = (ms) => new Date(ms).toISOString().slice(0, 10);
    const dow = new Date(base).getUTCDay(); // 0 = domingo
    const aLunes = ((8 - dow) % 7) || 7;
    const opts = [["Hoy", 0], ["Mañana", 1], ["Próximo lunes", aLunes]].filter(([, n], i, a) => n <= (maxDias || 30) && a.findIndex((x) => x[1] === n) === i);
    return `<div class="gc-exc-atajos" role="group" aria-label="Atajos de fecha">${opts.map(([t, n]) => `<button type="button" class="gc-exc-atajo" data-gc-fecha="${iso(base + n * 86400000)}">${t}</button>`).join("")}</div>`;
  }

  async function cargarActividad(forzar) {
    const d = datosPersona(personaId);
    if (!d || !modal) return;
    if (!forzar && act.id === personaId && (act.datos || act.cargando)) { pintarActividad(); return; }
    act = { id: personaId, cargando: true, error: "", datos: null };
    pintarActividad();
    const id = personaId;
    try {
      if (d.rol === "admin") {
        // Responsable: excepcionalidad del guardián (obligatoria) + excepcionalidades de actividad (se mezclan en act.datos).
        const [g, e] = await Promise.allSettled([apiFetch(`/api/users/${id}/guardian-exencion`), apiFetch(`/api/users/${id}/excepcionalidades`)]);
        if (act.id !== id) return;
        if (g.status !== "fulfilled") throw g.reason;
        act.datos = Object.assign({}, e.status === "fulfilled" ? e.value : {}, g.value);
        act.errorExc = e.status === "fulfilled" ? "" : ((e.reason && e.reason.message) || "No se han podido cargar las excepcionalidades de actividad");
      } else {
        const r = await apiFetch(`/api/users/${id}/excepcionalidades`);
        if (act.id !== id) return;
        act.datos = r;
      }
    } catch (err) {
      if (act.id !== id) return;
      act.error = (err && err.message) || "No se han podido cargar las excepcionalidades";
    }
    act.cargando = false;
    if (modal && personaId === id) pintarActividad();
  }

  // El formulario de «Conceder» conserva lo escrito (causa, duración, fecha, mensaje) cuando se repinta.
  function capturarFormActividad() {
    const f = modal && modal.querySelector("#gcPan-actividad .gc-exc-form");
    if (!f) return null;
    const q = (sel) => f.querySelector(sel);
    const dur = q('input[name="gcExcDias"]:checked');
    return { causa: (q('[data-gc-exc="causa"]') || {}).value, dias: dur ? dur.value : "", desde: (q('[data-gc-exc="desde"]') || {}).value, nota: (q('[data-gc-exc="nota"]') || {}).value };
  }
  function fijarCausa(dd, val) {
    const op = [...dd.querySelectorAll(".gc-dd-op")].find((n) => n.dataset.gcDdVal === val);
    const inp = dd.querySelector('[data-gc-exc="causa"]'); const b = dd.querySelector("[data-gc-dd-btn]");
    if (!op || !inp || !b) return;
    inp.value = val;
    dd.querySelectorAll(".gc-dd-op").forEach((n) => n.setAttribute("aria-selected", n === op ? "true" : "false"));
    b.querySelector(".gc-dd-ico").innerHTML = op.querySelector(".gc-dd-ico").innerHTML;
    b.querySelector(".gc-dd-txt").innerHTML = `<b>${op.querySelector("b").innerHTML}</b>`;
  }
  // «Indefinida» solo existe para el fallecimiento de un familiar: se muestra u oculta según la causa elegida.
  function sincronizarIndefinida() {
    if (!modal) return;
    const ind = modal.querySelector("[data-gc-exc-indef]");
    const inp = modal.querySelector('#gcPan-actividad [data-gc-exc="causa"]');
    if (!ind || !inp) return;
    const ok = ((act.datos && act.datos.indefinida_causas) || []).includes(inp.value);
    ind.hidden = !ok;
    if (!ok) { const r = ind.querySelector("input"); if (r && r.checked) { const primero = modal.querySelector('input[name="gcExcDias"]'); if (primero) primero.checked = true; } }
  }
  function restaurarFormActividad(st) {
    const f = modal && modal.querySelector("#gcPan-actividad .gc-exc-form");
    if (!f || !st) return;
    const dd = f.querySelector("[data-gc-dd]"); if (dd && st.causa) fijarCausa(dd, st.causa);
    sincronizarIndefinida();
    const r = [...f.querySelectorAll('input[name="gcExcDias"]')].find((n) => n.value === st.dias && !(n.closest("[hidden]")));
    if (r) r.checked = true;
    const de = f.querySelector('[data-gc-exc="desde"]'); if (de && st.desde) de.value = st.desde;
    const no = f.querySelector('[data-gc-exc="nota"]'); if (no && st.nota) no.value = st.nota;
  }
  function sumarDiasIso(iso, n) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ""); if (!m) return "";
    const t = Date.UTC(+m[1], +m[2] - 1, +m[3]) + Number(n || 0) * 86400000;
    return new Date(t).toISOString().slice(0, 10);
  }

  function pintarActividad(forzar) {
    const cont = modal && (modal.querySelector("#gcActExc") || modal.querySelector("#gcPan-actividad"));
    const d = datosPersona(personaId);
    if (!cont || !d) return;
    // No se reescribe el formulario mientras se usa el desplegable o se escribe: se aplaza hasta soltarlo.
    if (!forzar && usandoControl()) { repintarPendiente = true; return; }
    const estadoForm = act.reiniciarForm ? null : capturarFormActividad();
    act.reiniciarForm = false;
    forzarPintado = !!forzar;
    try { pintarActividadAhora(cont, d); } finally { forzarPintado = false; }
    if (estadoForm) restaurarFormActividad(estadoForm);
  }
  // Responsables: excepcionalidad del guardián (la cuenta queda fuera de la retirada automática del rol).
  function pintarExencionGuardian(cont, extra) {
    const cab = `<h4><span>${ICO.reloj}</span>Excepcionalidad del guardián</h4>`;
    if (act.cargando && !act.datos) { ponerHtml(cont, `<section class="ce-sec"><p class="ce-nota">Cargando…</p></section>`); return; }
    if (act.error && !act.datos) {
      ponerHtml(cont, `<section class="ce-sec">${cab}<p class="ce-nota gc-exc-err">${esc(act.error)}</p><button type="button" class="ce-btn ce-btn-peq" data-gc-act="recargar">Reintentar</button></section>`);
      return;
    }
    const x = act.datos || {};
    const cuando = x.hasta ? new Date(x.hasta).toLocaleString("es-ES", { dateStyle: "long", timeStyle: "short" }) : "";
    const estado = x.indefinida
      ? (x.por_defecto ? "Cuenta exenta siempre (la del dueño del medio): el guardián nunca actúa sobre ella." : "Excepcionalidad indefinida en vigor: el guardián no actúa sobre esta cuenta hasta que la quites.")
      : (x.exento ? `Excepcionalidad en vigor hasta el ${esc(cuando)}: el guardián no actúa sobre esta cuenta hasta entonces.` : "Sin excepcionalidad: el guardián vigila esta cuenta con normalidad.");
    const bloqueo = ocupado ? " disabled" : "";
    const opciones = (x.duraciones || [3, 7]).map((n, i) => `<label class="gc-exc-dur"><input type="radio" name="gcGuaDias" value="${Number(n)}"${i === 0 ? " checked" : ""}><span>${n === 7 ? "1 semana" : n + " días"}</span></label>`).join("") + `<label class="gc-exc-dur"><input type="radio" name="gcGuaDias" value="indefinida"><span>Indefinida</span></label>`;
    const form = x.es_propia
      ? `<p class="ce-nota gc-exc-aviso">No puedes cambiar tu propia excepcionalidad: tiene que concedértela otro Responsable.</p>`
      : `<div class="gc-gua-form"><div class="ce-campo"><span class="gc-exc-lbl">Duración</span><div class="gc-exc-durs">${opciones}</div></div>
          <button type="button" class="ce-btn ce-btn-pri" data-gc-act="guardian-dar"${bloqueo}>${x.exento ? "Cambiar excepcionalidad" : "Conceder excepcionalidad"}</button>
          ${x.exento && !x.por_defecto ? `<button type="button" class="ce-btn ce-btn-peq" data-gc-act="guardian-quitar"${bloqueo}>Quitar excepcionalidad</button>` : ""}</div>`;
    ponerHtml(cont, `<section class="ce-sec">${cab}
      <p class="ce-nota">El guardián quita automáticamente el rol de Responsable a una cuenta que borra muchas cosas o hace muchas acciones raras en poco tiempo. Con una excepcionalidad esta cuenta queda fuera de esa vigilancia (por ejemplo, para una limpieza masiva). Se avisa a los demás Responsables de cada cambio.</p>
      ${x.guardian_activo === false ? `<p class="ce-nota gc-exc-aviso">El guardián está desactivado ahora mismo.</p>` : ""}
      <p class="ce-nota"><b>${estado}</b></p>${form}</section>${extra || ""}`);
  }
  function pintarActividadAhora(cont, d) {
    if (d.rol === "admin") {
      if (act.cargando && !act.datos) { pintarExencionGuardian(cont); return; }
      const extra = (act.datos && act.datos.causas)
        ? htmlExcepcionesActividad(true)
        : (act.errorExc ? `<section class="ce-sec"><h4><span>${ICO.reloj}</span>Excepcionalidades de actividad</h4><p class="ce-nota gc-exc-err">${esc(act.errorExc)}</p><button type="button" class="ce-btn ce-btn-peq" data-gc-act="recargar">Reintentar</button></section>` : "");
      pintarExencionGuardian(cont, extra);
      return;
    }
    if (d.rol !== "redactor" && d.rol !== "fotografo") {
      ponerHtml(cont, `<section class="ce-sec"><h4><span>${ICO.reloj}</span>Excepcionalidades de actividad</h4>
        <p class="ce-nota">Los avisos de inactividad solo se envían a redactores y fotógrafos, así que un Responsable no necesita excepcionalidades.</p></section>`);
      return;
    }
    if (act.cargando && !act.datos) { ponerHtml(cont, `<section class="ce-sec"><p class="ce-nota">Cargando…</p></section>`); return; }
    if (act.error && !act.datos) {
      ponerHtml(cont, `<section class="ce-sec"><h4><span>${ICO.reloj}</span>Excepcionalidades de actividad</h4><p class="ce-nota gc-exc-err">${esc(act.error)}</p>
        <button type="button" class="ce-btn ce-btn-peq" data-gc-act="recargar">Reintentar</button></section>`);
      return;
    }
    ponerHtml(cont, htmlExcepcionesActividad(false));
  }

  function htmlExcepcionesActividad(esResp) {
    const x = act.datos || { causas: [], duraciones: [3, 7], items: [], hoy: "", max_antelacion_dias: 30 };
    const sinCorreo = x.tiene_correo === false;
    const vigente = (x.items || []).find((i) => i.estado === "vigente");
    const indefOk = (x.indefinida_causas || []).length > 0;
    const optDias = x.duraciones.map((n, i) => `<label class="gc-exc-dur"><input type="radio" name="gcExcDias" value="${Number(n)}"${i === 0 ? " checked" : ""}><span>${n === 7 ? "1 semana" : n + " días"}</span></label>`).join("") + (indefOk ? `<label class="gc-exc-dur" data-gc-exc-indef hidden><input type="radio" name="gcExcDias" value="indefinida"><span>Indefinida</span></label>` : "");
    const lista = (x.items || []).length
      ? `<ul class="gc-exc-lista">${x.items.map((i) => {
          const [txt, cls] = ESTADO_EXC[i.estado] || [i.estado, ""];
          const puedeCancelar = i.estado === "vigente" || i.estado === "programada";
          return `<li class="gc-exc-item ${cls}"><div class="gc-exc-item-cab"><b>${esc(i.causa_etiqueta)}</b><span class="gc-exc-estado">${esc(txt)}</span></div>
            <div class="gc-exc-item-det">${i.indefinida ? `desde el ${fechaExc(i.desde)} · sin fecha de fin` : `${fechaExc(i.desde)} – ${fechaExc(i.hasta)} · ${i.dias === 7 ? "1 semana" : i.dias + " días"}`}${i.concedida_por ? ` · concedida por ${esc(i.concedida_por)}` : ""}</div>
            ${i.nota ? `<div class="gc-exc-item-nota">«${esc(i.nota)}»</div>` : ""}
            <div class="gc-exc-item-pie"><span>${i.correo_enviado ? "Correo enviado al colaborador" : "Correo no enviado"}</span>${puedeCancelar ? `<button type="button" class="ce-btn ce-btn-peq" data-gc-act="cancelar" data-exc-id="${Number(i.id)}"${ocupado ? " disabled" : ""}>${i.indefinida && i.estado === "vigente" ? "Finalizar" : "Cancelar"}</button>` : ""}</div></li>`;
        }).join("")}</ul>`
      : `<p class="ce-nota">Todavía no se le ha concedido ninguna excepcionalidad.</p>`;
    const maxDesde = sumarDiasIso(x.hoy, x.max_antelacion_dias);
    return `<section class="ce-sec"><h4><span>${ICO.reloj}</span>Conceder una excepcionalidad de actividad</h4>
        ${esResp ? `<p class="ce-nota">Margen de inactividad por una causa justificable. Los avisos de inactividad solo se envían a redactores y fotógrafos, así que para un Responsable no cambia ningún aviso: queda registrado en su ficha y se le avisa por correo.</p>` : `<p class="ce-nota">Tiempo extra de inactividad por una causa justificable. Mientras dure no recibirá avisos de inactividad y esos días no cuentan como tiempo sin colaborar. Se le avisa por correo.</p>`}
        ${act.ultima ? `<p class="ce-nota gc-exc-aviso gc-exc-ok">${act.ultima.sin_correo ? "Excepcionalidad concedida. La cuenta no tiene correo, así que no se ha podido avisar." : (act.ultima.correo_enviado ? "Excepcionalidad concedida y correo enviado ahora mismo. No hace falta volver a enviarla." : "Excepcionalidad concedida, pero el correo no ha salido.")}</p>` : (vigente ? `<p class="ce-nota gc-exc-aviso">${vigente.indefinida ? "Ya tiene una indefinida en vigor: finalízala antes de conceder otra." : `Ya tiene una en vigor hasta el ${fechaExc(vigente.hasta)}: solo puedes programar otra que no se solape.`}</p>` : "")}
        ${sinCorreo ? `<p class="ce-nota gc-exc-aviso">Esta cuenta no tiene correo: se concederá, pero no se le podrá avisar.</p>` : ""}
        <div class="gc-exc-form">
          <div class="ce-campo"><span class="gc-exc-lbl">Causa</span>${desplegableCausa(x.causas, (x.causas[0] || {}).id)}</div>
          <div class="ce-campo"><span class="gc-exc-lbl">Duración</span><div class="gc-exc-durs">${optDias}</div></div>
          <label class="ce-campo"><span class="gc-exc-lbl">Empieza el</span><input type="date" data-gc-exc="desde" value="${esc(x.hoy)}" min="${esc(x.hoy)}"${maxDesde ? ` max="${esc(maxDesde)}"` : ""}></label>
          ${atajosFecha(x.hoy, x.max_antelacion_dias)}
          <label class="ce-campo"><span class="gc-exc-lbl">Mensaje opcional (saldrá en el correo)</span><textarea data-gc-exc="nota" rows="2" maxlength="300" placeholder="Obligatorio si eliges «Otra causa justificada»"></textarea></label>
          <button type="button" class="ce-btn ce-btn-pri" data-gc-act="conceder"${ocupado || (vigente && vigente.indefinida) ? " disabled" : ""}>${vigente && vigente.indefinida ? "Ya concedida (indefinida en vigor)" : "Conceder y avisar por correo"}</button>
        </div>
      </section>
      <section class="ce-sec"><h4><span>${ICO.reloj}</span>Historial de excepcionalidades</h4>${lista}</section>`;
  }

  async function accionActividad(btn) {
    const que = btn.dataset.gcAct;
    if (que === "recargar") { cargarActividad(true); return; }
    if (ocupado) return;
    const id = personaId;
    const d = datosPersona(id);
    if (!d) return;
    try {
      if (que === "guardian-dar" || que === "guardian-quitar") {
        if (que === "guardian-quitar") {
          const ok = window.EOF && window.EOF.confirmar ? await window.EOF.confirmar("¿Quitar la excepcionalidad? El guardián volverá a vigilar esta cuenta.", { textoConfirmar: "Quitar excepcionalidad" }) : true;
          if (!ok) return;
        }
        const dv = (modal.querySelector('#gcPan-actividad input[name="gcGuaDias"]:checked') || {}).value;
        if (que === "guardian-dar" && !dv) { aviso("Elige una duración", "err"); return; }
        ocupado = true; pintarActividad(true);
        const r = que === "guardian-dar"
          ? await apiFetch(`/api/users/${id}/guardian-exencion`, { method: "POST", body: JSON.stringify({ dias: dv === "indefinida" ? "indefinida" : Number(dv) }) })
          : await apiFetch(`/api/users/${id}/guardian-exencion`, { method: "DELETE" });
        act.datos = Object.assign({}, act.datos, r);
        toast(que === "guardian-dar" ? "Excepcionalidad del guardián concedida." : "Excepcionalidad del guardián quitada.", "exito");
      } else if (que === "conceder") {
        const q = (sel) => modal.querySelector(`#gcPan-actividad ${sel}`);
        const causa = q('[data-gc-exc="causa"]').value;
        const dv = (q('input[name="gcExcDias"]:checked') || {}).value;
        const dias = dv === "indefinida" ? "indefinida" : Number(dv);
        const desde = q('[data-gc-exc="desde"]').value;
        const nota = q('[data-gc-exc="nota"]').value.trim();
        if (!causa || !dias) { aviso("Elige una causa y una duración", "err"); return; }
        const hoyIso = (act.datos && act.datos.hoy) || "";
        const maxIso = hoyIso ? sumarDiasIso(hoyIso, act.datos.max_antelacion_dias) : "";
        if (!/^\d{4}-\d{2}-\d{2}$/.test(desde || "")) { aviso("Elige la fecha en la que empieza", "err"); return; }
        if (hoyIso && desde < hoyIso) { aviso("La fecha de inicio no puede ser anterior a hoy", "err"); return; }
        if (maxIso && desde > maxIso) { aviso("Solo se puede programar con hasta " + act.datos.max_antelacion_dias + " días de antelación", "err"); return; }
        if (causa === "otra" && !nota) { aviso("Con «Otra causa justificada» escribe el motivo en el mensaje", "err"); return; }
        btn.disabled = true; // un segundo clic no puede lanzar otra petición mientras la primera está en curso
        ocupado = true; pintarActividad(true);
        const r = await apiFetch(`/api/users/${id}/excepcionalidades`, { method: "POST", body: JSON.stringify({ causa, dias, desde, nota }) });
        act.datos = Object.assign({}, act.datos, { items: r.items || [] });
        act.ultima = { correo_enviado: !!r.correo_enviado, sin_correo: !!r.sin_correo };
        act.reiniciarForm = true; // concedida: el formulario vuelve a sus valores iniciales
        toast(r.sin_correo ? "Excepcionalidad concedida (la cuenta no tiene correo: no se ha podido avisar)." : (r.correo_enviado ? "Excepcionalidad concedida y correo enviado." : "Excepcionalidad concedida, pero el correo no ha salido."), r.correo_enviado ? "exito" : "info");
      } else if (que === "cancelar") {
        const ok = window.EOF && window.EOF.confirmar ? await window.EOF.confirmar(btn.textContent.trim() === "Finalizar" ? "¿Finalizar esta excepcionalidad indefinida? Se cerrará hoy y los avisos de inactividad volverán a contar con normalidad." : "¿Cancelar esta excepcionalidad? Los avisos de inactividad volverán a contar con normalidad.", { textoConfirmar: btn.textContent.trim() === "Finalizar" ? "Finalizar excepcionalidad" : "Cancelar excepcionalidad" }) : true;
        if (!ok) return;
        ocupado = true; pintarActividad(true);
        const r = await apiFetch(`/api/users/${id}/excepcionalidades/${Number(btn.dataset.excId)}`, { method: "DELETE" });
        act.datos = Object.assign({}, act.datos, { items: r.items || [] });
        act.ultima = null;
        toast(btn.textContent.trim() === "Finalizar" ? "Excepcionalidad finalizada." : "Excepcionalidad cancelada.", "exito");
      }
      aviso("");
    } catch (err) {
      aviso((err && err.message) || "No se ha podido completar la acción", "err");
    } finally {
      ocupado = false;
      if (modal && personaId === id) { pintarActividad(true); }
      recargar();
    }
  }

  // ---------- pestaña «Info» ----------
  // Solo lectura. Junta lo que ya trae la lista de Usuarios (se pinta al instante) con GET /api/users/:id/ficha
  // (perfil, accesos, trabajo en curso, acreditaciones…). Si la ficha falla o el Worker aún no la tiene,
  // se ven igualmente los datos de la lista y un aviso con «Reintentar».
  let ficha = { id: null, cargando: false, error: "", datos: null };
  const REDES_NOMBRE = { twitter: "X", instagram: "Instagram", tiktok: "TikTok", youtube: "YouTube", linkedin: "LinkedIn", threads: "Threads", facebook: "Facebook", web: "Web" };

  async function cargarFicha(forzar) {
    if (!modal || personaId == null) return;
    if (!forzar && ficha.id === personaId && (ficha.datos || ficha.cargando)) { pintarInfo(); return; }
    const id = personaId;
    const esta = ficha = { id, cargando: true, error: "", datos: null };
    pintarInfo();
    try { esta.datos = await apiFetch(`/api/users/${id}/ficha`); }
    catch (err) { esta.error = (err && err.message) || "No se ha podido cargar la ficha"; }
    esta.cargando = false;
    if (modal && ficha === esta && personaId === id) { pintarInfo(); pintarCuenta(); }
  }

  async function copiarCorreo() {
    const u = usuarioDe(personaId);
    if (!u || !u.email) return;
    try { await navigator.clipboard.writeText(u.email); toast("Correo copiado.", "exito"); }
    catch { toast("No se ha podido copiar el correo", "error"); }
  }

  // Fechas de la base de datos: «2026-11-07 14:30:00» (UTC) o ISO. Con solo el día no se cambia de zona horaria.
  function aFecha(s) {
    const t = String(s || "");
    if (!t) return null;
    const f = new Date(t.length <= 10 ? `${t}T12:00:00` : t.replace(" ", "T") + (/([zZ]|[+-]\d\d:?\d\d)$/.test(t) ? "" : "Z"));
    return isNaN(f) ? null : f;
  }
  const diaLargo = (s) => { const f = aFecha(s); return f ? f.toLocaleDateString("es-ES", { day: "numeric", month: "long", year: "numeric" }) : ""; };
  const diaYHora = (s) => { const f = aFecha(s); return f ? f.toLocaleString("es-ES", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : ""; };
  const plural = (n, uno, varios) => `${Number(n).toLocaleString("es-ES")} ${Number(n) === 1 ? uno : varios}`;
  function haceCuanto(s) {
    const f = aFecha(s);
    if (!f) return "";
    const min = Math.max(0, Math.floor((Date.now() - f.getTime()) / 60000));
    if (min < 2) return "ahora mismo";
    if (min < 60) return `hace ${min} min`;
    if (min < 1440) return `hace ${Math.floor(min / 60)} h`;
    return `hace ${tiempoDesde(f)}`;
  }
  function tiempoDesde(f) {
    const dias = Math.max(0, Math.floor((Date.now() - f.getTime()) / 86400000));
    if (dias < 31) return plural(dias, "día", "días");
    if (dias < 365) return plural(Math.floor(dias / 30.44) || 1, "mes", "meses");
    return plural(Math.floor(dias / 365.25) || 1, "año", "años");
  }

  // ---------- acciones de la ficha: escribirle, editar sus datos, notas internas y accesos directos ----------
  let modoInfo = ""; // "" | "mensaje" | "editar"
  const MENSAJES = [
    ["Bienvenida", "¡Ya formas parte del equipo!", "¡Hola, {n}!\n\nYa tienes tu cuenta lista. Entra al panel, completa tu perfil y echa un vistazo a la ruta de bienvenida.\n\nCualquier duda, responde a este correo."],
    ["¿Cómo vas?", "¿Cómo vas, {n}?", "Hola, {n}:\n\nHace unos días que no sabemos de ti y queríamos saber si va todo bien. Si necesitas parar una temporada, dínoslo sin problema.\n\nUn abrazo."],
    ["Completa tu perfil", "Nos falta un poco de tu perfil", "Hola, {n}:\n\nA tu perfil público le falta: {f}. Se rellena en un par de minutos desde Ajustes de cuenta y los lectores te conocerán mejor.\n\n¡Gracias!"],
    ["Buen trabajo", "Gran trabajo, {n}", "Hola, {n}:\n\nQueríamos darte las gracias por lo que has hecho estos días. Se nota.\n\n¡A seguir así!"],
  ];
  const faltanPerfil = () => { const u = usuarioDe(personaId), p = ficha.datos && ficha.datos.perfil; return !p ? [] : [["foto", urlAvatar(u.avatar_url)], ["biografía", p.bio], ["experiencia", p.experiencia], ["cargo", p.cargo], ["ciudad", p.ciudad], ["redes", Object.keys(p.redes || {}).length]].filter(([, v]) => !v).map(([t]) => t); };
  function htmlAcciones(u) {
    const b = (k, ico, t) => `<button type="button" data-gc-info="${k}"${modoInfo === k ? ' aria-pressed="true"' : ""}>${ico}<span>${t}</span></button>`;
    return `<div class="gc-acc-r">${u.email ? b("mensaje", ICO.sobre, "Escribirle") : ""}${b("editar", ICO.lapiz, "Editar datos")}${b("historial", ICO.reloj, "Ver historial")}${u.rol === "admin" ? "" : b("incidencia", ICO.alerta, "Abrir incidencia")}${b("copiar-ficha", ICO.copiar, "Copiar ficha")}</div>`;
  }
  function htmlModo(u) {
    const pie = (t) => `<div class="gc-form-b"><button type="button" class="ce-btn ce-btn-peq" data-gc-info="cancelar">Cancelar</button><button type="submit" class="ce-btn ce-btn-pri">${t}</button></div>`;
    if (modoInfo === "mensaje") return `<form class="ce-sec gc-form" data-gc-form="mensaje"><h4><span>${ICO.sobre}</span>Escribir a ${esc(u.nombre)}</h4>
      <div class="gc-plant" role="group" aria-label="Plantillas">${MENSAJES.map((m, i) => `<button type="button" data-gc-info="plantilla" data-i="${i}">${m[0]}</button>`).join("")}</div>
      <label>Asunto<input name="asunto" data-gc-campo="asunto" maxlength="120" required></label><label>Mensaje<textarea name="texto" data-gc-campo="texto" rows="7" maxlength="3000" required></textarea></label>
      <p class="ce-nota">Le llega a ${esc(u.email)} con el diseño del medio. Si responde, la respuesta va a tu correo.</p>${pie("Enviar correo")}</form>`;
    if (modoInfo === "editar") return `<form class="ce-sec gc-form" data-gc-form="editar"><h4><span>${ICO.lapiz}</span>Editar datos</h4>
      <label>Nombre y apellidos<input name="nombre" data-gc-campo="nombre" maxlength="100" required value="${esc(u.nombre)}"></label><label>Correo<input type="email" name="email" data-gc-campo="email" maxlength="150" value="${esc(u.email || "")}"></label>
      <p class="ce-nota">El correo también sirve para recuperar la contraseña: compruébalo bien. Biografía, foto y redes las cambia la propia persona.</p>${pie("Guardar")}</form>`;
    return "";
  }
  function htmlNotas(f) {
    if (!f || !Array.isArray(f.notas)) return "";
    return `<section class="ce-sec"><h4><span>${ICO.nota}</span>Notas internas</h4><p class="ce-nota">Solo las veis los Responsables.</p>
      <form class="gc-form gc-nota-f" data-gc-form="nota"><label><span class="ce-sr">Nueva nota</span><textarea name="texto" data-gc-campo="nota" rows="2" maxlength="1000" required placeholder="Disponibilidad, acuerdos, cosas a tener en cuenta…"></textarea></label><button type="submit" class="ce-btn ce-btn-peq">Añadir</button></form>
      ${f.notas.length ? `<ul class="gc-notas">${f.notas.map((n) => `<li><p>${esc(n.texto)}</p><small>${esc([n.autor, diaLargo(n.fecha)].filter(Boolean).join(" · "))}</small><button type="button" data-gc-info="borrar-nota" data-nota="${esc(n.id)}" aria-label="Borrar la nota" title="Borrar la nota">${ICO.papelera}</button></li>`).join("")}</ul>` : ""}</section>`;
  }
  function ponerModo(m) {
    modoInfo = modoInfo === m ? "" : m;
    pintarInfo();
    const c = modal.querySelector("#gcPan-info .gc-form [data-gc-campo]");
    if (modoInfo && c) { c.focus(); c.closest("form").scrollIntoView({ block: "nearest" }); }
  }
  async function accionInfo(b) {
    const k = b.dataset.gcInfo, u = usuarioDe(personaId), id = personaId;
    if (!u) return;
    if (k === "recargar") cargarFicha(true);
    else if (k === "copiar") copiarCorreo();
    else if (k === "mensaje" || k === "editar") ponerModo(k);
    else if (k === "cancelar") { modoInfo = ""; pintarInfo(); }
    else if (k === "plantilla") {
      const m = MENSAJES[Number(b.dataset.i)], f = b.closest("form"), falta = faltanPerfil();
      const poner = (t) => t.replace(/\{n\}/g, String(u.nombre).split(" ")[0]).replace("{f}", falta.length ? falta.join(", ") : "algún dato");
      f.asunto.value = poner(m[1]); f.texto.value = poner(m[2]); f.texto.focus();
    } else if (k === "copiar-ficha") {
      const p = (ficha.id === id && ficha.datos && ficha.datos.perfil) || {}, per = construirPersonas().find((x) => x.id === id);
      const l = [["Nombre", u.nombre], ["Usuario", "@" + u.username], ["Rol", rolEtiqueta(u.rol)], ["Cargos", per && per.cargos.map((c) => c.texto).join(", ")], ["Correo", u.email], ["Equipos", [].concat(u.equipo || []).join(", ")], ["Ciudad", p.ciudad], ["Alta", diaLargo(u.created_at)]];
      try { await navigator.clipboard.writeText(l.filter(([, v]) => v).map(([t, v]) => `${t}: ${v}`).join("\n")); toast("Ficha copiada.", "exito"); } catch { toast("No se ha podido copiar", "error"); }
    } else if (k === "historial" || k === "incidencia") {
      if (hayCambiosSinGuardar()) { await intentarCerrar(); if (personaId != null) return; } else cerrar();
      if (k === "historial") irAHistorial(id);
      else { if (typeof eofIrASeccion === "function") eofIrASeccion("incidencias", new URLSearchParams()); toast(`Pulsa «Nueva incidencia» y elige a ${u.nombre}.`); }
    } else if (k === "borrar-nota") {
      const ok = window.EOF && window.EOF.confirmar ? await window.EOF.confirmar("¿Borrar esta nota? No se puede deshacer.", { textoConfirmar: "Borrar nota" }) : true;
      if (!ok) return;
      try { const r = await apiFetch(`/api/users/${id}/notas/${b.dataset.nota}`, { method: "DELETE" }); if (ficha.id === id && ficha.datos) ficha.datos.notas = r.notas; pintarInfo(); } catch (e) { toast(e.message, "error"); }
    }
  }
  // La lista de personas del Historial llega con la primera carga: se espera un momento a que exista.
  function irAHistorial(id) {
    if (typeof eofIrASeccion === "function") eofIrASeccion("funcionalidades.historial", new URLSearchParams());
    let n = 0;
    const t = setInterval(() => {
      const s = document.getElementById("hist_usuario"), o = s && [...s.options].some((x) => x.value === String(id));
      if (!o && ++n < 30) return;
      clearInterval(t);
      if (!o) { toast("Esta persona no tiene actividad en los últimos 90 días."); return; }
      s.value = String(id); document.getElementById("btnFiltrarHistorial").click();
    }, 150);
  }
  async function enviarInfo(f) {
    const q = f.dataset.gcForm, id = personaId, b = f.querySelector("[type=submit]"), v = Object.fromEntries(new FormData(f));
    if (b.disabled) return;
    b.disabled = true; aviso("");
    try {
      if (q === "nota") {
        const r = await apiFetch(`/api/users/${id}/notas`, { method: "POST", body: JSON.stringify(v) });
        f.reset(); if (ficha.id === id && ficha.datos) ficha.datos.notas = r.notas;
      } else if (q === "mensaje") {
        await apiFetch(`/api/users/${id}/mensaje`, { method: "POST", body: JSON.stringify(v) });
        f.reset(); modoInfo = ""; toast("Correo enviado.", "exito");
      } else {
        await apiFetch(`/api/users/${id}`, { method: "PUT", body: JSON.stringify({ nombre: v.nombre, email: v.email }) });
        modoInfo = ""; await recargar(); toast("Datos guardados.", "exito");
      }
      if (document.activeElement && modal.contains(document.activeElement)) document.activeElement.blur();
      if (personaId === id) pintarDinamicos(true);
    } catch (e) { if (personaId === id) aviso(e.message || "No se ha podido guardar", "err"); }
    b.disabled = false;
  }
  // ‹ › pasa a la siguiente persona activa por orden alfabético, sin salir de la pestaña.
  async function irAPersona(paso) {
    const l = listaUsuarios().filter((x) => Number(x.activo) === 1 || x.activo === true || Number(x.id) === personaId).slice().sort((a, b) => String(a.nombre).localeCompare(String(b.nombre), "es"));
    const i = l.findIndex((x) => Number(x.id) === personaId);
    if (l.length < 2 || i < 0) return;
    const tab = pestana, sig = l[(i + paso + l.length) % l.length].id;
    if (hayCambiosSinGuardar()) { await intentarCerrar(); if (personaId != null) return; }
    const previo = focoPrevio;
    await abrir(sig, tab);
    focoPrevio = previo;
    const n = modal.querySelector(`[data-gc="${paso > 0 ? "siguiente" : "anterior"}"]`); if (n) n.focus({ preventScroll: true });
  }

  function pintarInfo() {
    const cont = modal && modal.querySelector("#gcPan-info");
    const d = datosPersona(personaId);
    const u = usuarioDe(personaId);
    if (!cont || !d || !u) return;
    const f = (ficha.id === personaId && ficha.datos) || null;
    const cargando = ficha.id === personaId && ficha.cargando;
    const esAdmin = d.rol === "admin";
    const vacio = (t) => `<span class="gc-inf-vacio">${t || "Sin rellenar"}</span>`;
    // Un dato de la ficha: mientras carga se ve un hueco; si el bloque no está disponible, la fila no sale.
    const deFicha = (bloque, fn) => (cargando ? `<span class="gc-inf-esq" aria-hidden="true"></span>` : (f && f[bloque] != null ? fn(f[bloque]) : null));
    const dato = (titulo, valor, ancho) => (valor == null ? "" : `<div class="gc-inf-dato${ancho ? " gc-inf-ancho" : ""}"><dt>${titulo}</dt><dd>${valor}</dd></div>`);
    const seccion = (icono, titulo, datos) => { const h = datos.join(""); return h ? `<section class="ce-sec"><h4><span>${icono}</span>${titulo}</h4><dl class="gc-inf-datos">${h}</dl></section>` : ""; };
    const conFecha = (s, sinNada) => (aFecha(s) ? `${esc(diaYHora(s))}<small>${esc(haceCuanto(s))}</small>` : vacio(sinNada));
    const lista = (xs) => xs.map((x) => `<span class="gc-inf-chip">${esc(x)}</span>`).join("");

    const perfil = f && f.perfil;
    const equipos = Array.isArray(u.equipo) ? u.equipo : (u.equipo ? [u.equipo] : []);
    const cats = (Array.isArray(u.categorias_fijas) ? u.categorias_fijas : []).map((c) => { try { return categoriaLabel(c); } catch { return c; } });
    const p = construirPersonas().find((x) => x.id === d.id);
    const cargos = p ? p.cargos.map((c) => c.texto) : [];
    const grupo = p && p.grupo ? p.grupo.nombre : "";
    const redes = perfil ? Object.entries(perfil.redes || {}).filter(([k, v]) => REDES_NOMBRE[k] && /^https:\/\//i.test(v)) : [];
    const alta = aFecha(u.created_at);

    // Cuánto tiene relleno de su perfil público, para saber qué pedirle.
    let perfilTxt = null, faltan = [];
    if (perfil) {
      const puntos = [["foto", urlAvatar(u.avatar_url)], ["biografía", perfil.bio], ["experiencia", perfil.experiencia], ["cargo", perfil.cargo], ["ciudad", perfil.ciudad], ["redes", redes.length]];
      faltan = puntos.filter(([, v]) => !v).map(([t]) => t);
      perfilTxt = `${puntos.length - faltan.length} de ${puntos.length}`;
    }
    const cifra = (valor, texto) => (valor == null ? "" : `<div class="gc-inf-cifra"><b>${valor}</b><span>${texto}</span></div>`);
    const ultimoUso = (x) => [x.ultimo_uso, x.ultimo_login].filter((s) => aFecha(s)).sort((a, b) => aFecha(b) - aFecha(a))[0] || "";
    const cifras = `<div class="gc-inf-cifras">
      ${cifra(alta ? esc(tiempoDesde(alta)) : null, "en el medio")}
      ${cifra(deFicha("contenido", (c) => Number(c.publicadas).toLocaleString("es-ES")), "publicaciones")}
      ${cifra(deFicha("accesos", (a) => esc(haceCuanto(ultimoUso(a)) || "Nunca")), "última conexión")}
      ${cifra(cargando ? deFicha("perfil") : perfilTxt, "datos del perfil")}</div>`;

    const error = !cargando && ficha.id === personaId && ficha.error
      ? `<section class="ce-sec"><p class="ce-nota gc-exc-err">Solo se ven los datos básicos: ${esc(ficha.error)}</p><button type="button" class="ce-btn ce-btn-peq" data-gc-info="recargar">Reintentar</button></section>` : "";

    const personales = seccion(ICO.persona, "Datos personales", [
      dato("Nombre", esc(d.nombre)),
      dato("Usuario", `@${esc(u.username)}`),
      dato("Correo", u.email ? `<span class="gc-inf-correo"><a href="mailto:${esc(u.email)}">${esc(u.email)}</a><button type="button" class="gc-inf-copiar" data-gc-info="copiar" aria-label="Copiar el correo" title="Copiar el correo">${ICO.copiar}</button></span>` : vacio("Sin correo"), true),
      dato("Ciudad", deFicha("perfil", (x) => (x.ciudad ? esc(x.ciudad) : vacio()))),
      dato("Cargo en su perfil", deFicha("perfil", (x) => (x.cargo ? esc(x.cargo) : vacio()))),
      dato("Biografía", deFicha("perfil", (x) => (x.bio ? `<span class="gc-inf-texto">${esc(x.bio)}</span>` : vacio())), true),
      dato("Experiencia", deFicha("perfil", (x) => (x.experiencia ? `<span class="gc-inf-texto">${esc(x.experiencia)}</span>` : vacio())), true),
      dato("Redes sociales", deFicha("perfil", () => (redes.length ? redes.map(([k, v]) => `<a class="gc-inf-chip" href="${esc(v)}" target="_blank" rel="noopener noreferrer">${REDES_NOMBRE[k]}</a>`).join("") : vacio())), true),
      dato("Le falta por rellenar", faltan.length ? esc(faltan.join(", ")) : null, true),
      dato("Currículum", deFicha("curriculum", (x) => (x.actualizado ? `Hecho<small>${esc(diaLargo(x.actualizado))}</small>` : vacio("Sin hacer")))),
    ]);

    const nivelTxt = d.rol === "fotografo" ? `F${Math.min(Number(u.nivel) || 1, 2)}` : `Nivel ${Number(u.nivel) || 1}`;
    const exc = u.excepcionalidad && u.excepcionalidad.vigente;
    const enElMedio = seccion(ICO.grupo, "En el medio", [
      dato("Rol", esc(rolEtiqueta(d.rol))),
      dato("Nivel", esAdmin ? "Máximo" : esc(nivelTxt)),
      dato("Cargos", cargos.length ? lista(cargos) : vacio("Ninguno"), true),
      esAdmin || d.rol === "fotografo" ? "" : dato("Grupo de trabajo", grupo ? esc(grupo) : vacio("Sin grupo")),
      esAdmin ? "" : dato("Equipos que cubre", equipos.length ? lista(equipos) : vacio("Sin especificar"), true),
      cats.length ? dato("Categoría complementaria", lista(cats), true) : "",
      u.nivel_nota ? dato("Nota del nivel", `<span class="gc-inf-texto">${esc(u.nivel_nota)}</span>`, true) : "",
      esAdmin ? "" : dato("Gestiona la tienda", deFicha("tienda", (x) => (x ? "Sí" : "No"))),
      exc ? dato("Excepcionalidad en vigor", `${esc(exc.causa_etiqueta || "Sí")}<small>${exc.indefinida ? "sin fecha de fin" : `hasta el ${esc(diaLargo(exc.hasta))}`}</small>`) : "",
    ]);

    const cuenta = seccion(ICO.candado, "Cuenta y accesos", [
      dato("Estado", d.activo ? `<span class="gc-estado gc-ok">Activa</span>` : "Desactivada"),
      dato("ID", String(d.id)),
      dato("Alta", alta ? esc(diaLargo(u.created_at)) : vacio("Sin fecha")),
      dato("Primer acceso", u.primer_acceso_at ? esc(diaLargo(u.primer_acceso_at)) : vacio("Todavía no ha entrado")),
      dato("Último inicio de sesión", deFicha("accesos", (x) => conFecha(x.ultimo_login, "Sin registro"))),
      dato("Última vez en el panel", deFicha("accesos", (x) => conFecha(ultimoUso(x), "Sin registro"))),
      dato("Última acción", deFicha("accesos", (x) => (x.ultima_accion ? `${esc(x.ultima_accion.texto)}<small>${esc(haceCuanto(x.ultima_accion.fecha))}</small>` : vacio("Ninguna"))), true),
      dato("Dispositivos en las últimas 24 h", deFicha("accesos", (x) => (x.dispositivos.length ? lista(x.dispositivos.map((s) => `${s.nombre} · ${haceCuanto(s.ultimo_uso)}`)) : vacio("Ninguno"))), true),
      dato("Verificación en dos pasos", Number(u.totp_activo) ? `<span class="gc-estado gc-ok">Activa</span>` : (esAdmin ? "Pendiente" : "No la usa")),
      dato("Avisos en el móvil o navegador", deFicha("avisos_movil", (x) => (Number(x) ? `Activados en ${plural(x, "dispositivo", "dispositivos")}` : "No activados"))),
      dato("Firma", Number(u.anonimo) === 1 ? "Como «Colaborador anónimo»" : (Number(u.sin_apellidos) === 1 ? "Solo con su nombre" : "Con nombre y apellidos")),
    ]);

    const trabajo = seccion(ICO.lapiz, "Trabajo y compromiso", [
      dato("Última publicación", deFicha("contenido", (x) => (x.ultima ? `${esc(diaLargo(x.ultima))}<small>${esc(haceCuanto(x.ultima))}</small>` : vacio("Ninguna")))),
      dato("Sin publicar", deFicha("contenido", (x) => {
        const t = [x.borradores && plural(x.borradores, "borrador", "borradores"), x.por_revisar && `${x.por_revisar} por revisar`, x.programadas && plural(x.programadas, "programada", "programadas")].filter(Boolean);
        return t.length ? esc(t.join(" · ")) : vacio("Nada pendiente");
      })),
      dato("Correcciones recibidas", deFicha("correcciones", (x) => `${Number(x.total)}${x.sin_leer ? `<small>${Number(x.sin_leer)} sin leer</small>` : ""}`)),
      dato("Acreditaciones", deFicha("acreditaciones", (x) => {
        const t = [[x.aprobada, "aprobada", "aprobadas"], [x.solicitada, "pedida al club", "pedidas al club"], [x.pendiente, "pendiente", "pendientes"], [x.rechazada, "rechazada", "rechazadas"], [x.cancelada, "cancelada", "canceladas"]].filter(([c]) => c).map(([c, a, b]) => plural(c, a, b));
        return x.total ? `${Number(x.total)}<small>${esc(t.join(" · "))}</small>` : vacio("Ninguna");
      })),
      dato("Reuniones", deFicha("reuniones", (x) => (x.si + x.no ? `${plural(x.si, "confirmada", "confirmadas")} · ${plural(x.no, "excusada", "excusadas")}` : vacio("Sin respuestas")))),
      dato("Tareas de reuniones", deFicha("tareas_pendientes", (x) => (Number(x) ? plural(x, "pendiente", "pendientes") : vacio("Ninguna pendiente")))),
      esAdmin ? "" : dato("Incidencias", deFicha("incidencias", (x) => (x.total
        ? `${Number(x.total)}${x.abiertas ? ` · ${plural(x.abiertas, "abierta", "abiertas")}` : ""}<ul class="gc-inf-lista">${x.ultimas.map((i) => `<li><b>${esc(i.titulo)}</b><small>${esc([i.gravedad, i.estado, diaLargo(i.fecha)].filter(Boolean).join(" · "))}</small></li>`).join("")}</ul>`
        : vacio("Ninguna"))), true),
    ]);

    cont.setAttribute("aria-busy", cargando ? "true" : "false");
    // Lo que se esté escribiendo (mensaje, nota…) sobrevive al repintado.
    const escrito = [...cont.querySelectorAll("[data-gc-campo]")].map((x) => [x.dataset.gcCampo, x.value]);
    const antes = cont._gcHtml;
    ponerHtml(cont, htmlAcciones(u) + htmlModo(u) + cifras + error + personales + enElMedio + cuenta + trabajo + htmlNotas(f));
    if (cont._gcHtml !== antes) escrito.forEach(([k, v]) => { const x = cont.querySelector(`[data-gc-campo="${k}"]`); if (x && v) x.value = v; });
  }

  // ---------- pestaña «Estadísticas» ----------
  // Solo lectura: GET /api/users/:id/estadisticas (Responsables). Se pinta con estadisticas-cuenta.js.
  let est = { id: null, cargando: false, error: "", datos: null };
  async function cargarEstadisticas(forzar) {
    if (!modal || !modal.querySelector("#gcPan-estadisticas")) return;
    if (!forzar && est.id === personaId && (est.datos || est.cargando)) { pintarEstadisticas(); return; }
    est = { id: personaId, cargando: true, error: "", datos: null };
    pintarEstadisticas();
    const id = personaId;
    try {
      const r = await apiFetch(`/api/users/${id}/estadisticas`);
      if (est.id !== id) return;
      est.datos = r;
    } catch (err) {
      if (est.id !== id) return;
      est.error = (err && err.message) || "No se han podido cargar las estadísticas";
    }
    est.cargando = false;
    if (modal && personaId === id) pintarEstadisticas();
  }
  // Los mismos datos se pintan en dos sitios: pestaña «Estadísticas» (completa) y arriba de «Actividad» (compacta).
  function pintarEstadisticas() {
    if (!modal) return;
    const destinos = [["#gcPan-estadisticas", "responsable"], ["#gcActEst", "actividad"]]
      .map(([sel, vista]) => [modal.querySelector(sel), vista]).filter(([c]) => c);
    destinos.forEach(([cont, vista]) => {
      if (est.cargando && !est.datos) { cont.innerHTML = `<div class="ec-est ec-cargando" aria-busy="true"><div class="ec-esq ec-esq-cab"></div><div class="ec-esq-kpis"><i class="ec-esq"></i><i class="ec-esq"></i><i class="ec-esq"></i><i class="ec-esq"></i></div></div>`; return; }
      if (est.error && !est.datos) {
        cont.innerHTML = `<section class="ce-sec"><p class="ce-nota gc-exc-err">${esc(est.error)}</p><button type="button" class="ce-btn ce-btn-peq" data-gc-est="recargar">Reintentar</button></section>`;
        return;
      }
      if (window.EOFEstadisticas && est.datos) window.EOFEstadisticas.pintar(cont, est.datos, { vista });
    });
  }

  // ---------- pestaña «Equipo y nivel» ----------
  const NIVELES_OPC = [["1", "🟢 Nivel 1 — Principiante"], ["2", "🔵 Nivel 2 — Aprendiz"], ["3", "🟣 Nivel 3 — Maestro"], ["4", "🟠 Nivel 4 — Experto"]];
  const NIVELES_OPC_FOTO = [["1", "📷 F1 — Fotógrafo colaborador"], ["2", "🌟 F2 — Fotógrafo de referencia"]];
  const AYUDA_NIVEL = "Cumplir las cifras mínimas no sube el nivel solo: valora también la calidad del trabajo, la puntualidad y el cumplimiento de las normas antes de decidir el ascenso.";
  const AYUDA_NIVEL_FOTO = "En fotografía no hay mínimo de partidos ni de fotografías: valora de forma global la calidad técnica, el criterio periodístico, la variedad, la fiabilidad, la autonomía, la profesionalidad y la evolución. La pérdida de nivel solo ante problemas reiterados, y de forma proporcional.";

  function htmlProgreso(pr) {
    if (!pr) return `<p class="sesiones-vacio">Sin datos de progreso.</p>`;
    try {
      if (pr.es_fotografo) {
        const info = pr.nivel_info || NIVELES_FOTO_ETIQUETA[pr.nivel_actual] || NIVELES_FOTO_ETIQUETA[1];
        const crit = Array.isArray(pr.criterios) && pr.criterios.length ? pr.criterios : NIVELES_FOTO_CRITERIOS_RESPALDO;
        return `<p class="ce-nota"><strong>${esc(info.etiqueta || "")} — ${esc(info.nombre)}.</strong> ${pr.nivel_maximo ? "Es el nivel más alto de fotografía." : "Criterios de la valoración global para subir de nivel:"}</p>
          <ul class="foto-criterios foto-criterios-compacta">${crit.map((c) => `<li class="foto-criterio"><strong>${esc(c.nombre)}</strong><span>${esc(c.descripcion || "")}</span></li>`).join("")}</ul>`;
      }
      const filas = Object.entries(NIVELES_TIPO_LABEL).map(([tipo, label]) => `<div class="nivel-stat nivel-stat-compacta"><div class="nivel-stat-icono">${NIVELES_TIPO_ICONO[tipo] || ""}</div><div class="nivel-stat-num">${(pr.publicaciones && pr.publicaciones[tipo]) || 0}</div><div class="nivel-stat-label">${esc(label)}</div></div>`).join("");
      let sig = "";
      if (!pr.nivel_maximo && pr.progreso) {
        sig = `<p class="ce-nota">${pr.progreso.cumple_requisitos ? "✅ Ya cumple las cifras mínimas para el siguiente nivel." : `Todavía no cumple todas las cifras para ${esc(pr.siguiente_nivel_info.emoji)} Nivel ${esc(pr.siguiente_nivel)} — ${esc(pr.siguiente_nivel_info.nombre)}.`}</p>`;
      }
      return `<div class="nivel-stats-grid nivel-stats-grid-compacta">${filas}</div>${sig}`;
    } catch { return `<p class="sesiones-vacio">No se ha podido mostrar el progreso.</p>`; }
  }

  function fechaCorta(s) {
    try { if (typeof formatearFechaSesion === "function") return formatearFechaSesion(s); } catch { /* respaldo */ }
    const f = new Date(String(s || "").replace(" ", "T") + (/[zZ]|[+-]\d\d:?\d\d$/.test(String(s || "")) ? "" : "Z"));
    return isNaN(f) ? "" : f.toLocaleDateString("es-ES");
  }
  function htmlHistorial(hist, esFoto) {
    if (!hist.length) return `<p class="sesiones-vacio">Todavía no ha tenido ningún cambio de nivel.</p>`;
    return hist.map((h) => `<div class="fila-sesion"><div class="datos-sesion">
      <div class="dispositivo-nombre">${esFoto ? `F${esc(h.nivel_anterior)} → F${esc(h.nivel_nuevo)}` : `Nivel ${esc(h.nivel_anterior)} → Nivel ${esc(h.nivel_nuevo)}`}</div>
      <div class="detalle-sesion">${esc(fechaCorta(h.created_at))} · por ${esc(h.cambiado_por_nombre)}${h.motivo ? ` · ${esc(h.motivo)}` : ""}</div></div></div>`).join("");
  }

  async function cargarNivel(id) {
    try {
      const r = await apiFetch(`/api/users/${id}/nivel-historial`);
      const cont = modal && modal.querySelector("#gcNivelHist");
      if (cont && personaId === Number(id) && eq) cont.innerHTML = htmlHistorial((r && r.historial) || [], eq.esFoto);
    } catch {
      const cont = modal && modal.querySelector("#gcNivelHist");
      if (cont) cont.innerHTML = `<p class="sesiones-vacio">No se ha podido cargar el historial.</p>`;
    }
  }

  function pintarPanelEq() {
    const cont = modal && modal.querySelector("#gcPan-equipo");
    const u = usuarioDe(personaId);
    const d = datosPersona(personaId);
    if (!cont) return;
    if (!u || !d) { cont.innerHTML = ""; return; }
    const esAdmin = d.rol === "admin";
    const esFoto = d.rol === "fotografo";
    const equipos = Array.isArray(u.equipo) ? u.equipo.slice() : (u.equipo ? [u.equipo] : []);
    const cats = Array.isArray(u.categorias_fijas) ? u.categorias_fijas.slice() : [];
    const nivel0 = esAdmin ? 4 : (esFoto ? Math.min(Math.max(u.nivel || 1, 1), 2) : (u.nivel || 1));
    eq = { equipos0: equipos, cats0: cats, nivel0, esAdmin, esFoto, pickerEq: null, pickerCat: null };
    const opciones = (esFoto ? NIVELES_OPC_FOTO : NIVELES_OPC).map(([v, t]) => {
      const m = String(t).match(/^(\S+)\s+(.*?)\s+—\s+(.*)$/) || [];
      const emoji = m[1] || "", etq = m[2] || t, nom = m[3] || "";
      return `<label class="gc-niv-op${esAdmin ? " gc-niv-dis" : ""}"><input type="radio" name="gcNivel" value="${v}"${String(nivel0) === v ? " checked" : ""}${esAdmin ? " disabled" : ""}><span class="gc-niv-card"><span class="gc-niv-emo" aria-hidden="true">${emoji}</span><span class="gc-niv-txt"><b>${esc(etq)}</b><small>${esc(nom)}</small></span><span class="gc-niv-ok" aria-hidden="true">${ICO.ok}</span></span></label>`;
    }).join("");
    cont.innerHTML = `
      <section class="ce-sec"><h4><span>${ICO.grupo}</span>Equipos</h4>
        <p class="ce-nota">Opcional. Puedes dejarlo sin especificar o elegir hasta 3 equipos.</p>
        <div class="equipos-picker">
          <div class="equipos-picker-cabecera"><span class="equipos-picker-contador" id="gcEqContador">0 seleccionados</span></div>
          <input type="text" class="equipos-picker-buscador" id="gcEqBuscador" placeholder="Buscar equipo…" aria-label="Buscar equipo">
          <div class="equipos-picker-lista" id="gcEqLista"></div>
          <p class="equipos-picker-ayuda" id="gcEqAyuda">Puedes elegir hasta 3 equipos (o ninguno).</p>
        </div>
      </section>
      <section class="ce-sec"><h4><span>${ICO.estrella}</span>Categoría complementaria</h4>
        <p class="ce-nota">Opcional. Añade una categoría (p. ej. «Arbitraje» o «Jurisdicción deportiva») como complemento de sus equipos. No limita lo que puede publicar.</p>
        <div class="equipos-picker">
          <div class="equipos-picker-cabecera"><span class="equipos-picker-contador" id="gcCatContador">0 seleccionadas</span></div>
          <input type="text" class="equipos-picker-buscador" id="gcCatBuscador" placeholder="Buscar categoría…" aria-label="Buscar categoría">
          <div class="equipos-picker-lista" id="gcCatLista"></div>
          <p class="equipos-picker-ayuda" id="gcCatAyuda">Puedes dejarlo sin especificar.</p>
        </div>
      </section>
      <section class="ce-sec"><h4><span>${ICO.nivel}</span>Nivel</h4>
        <div class="gc-nivel-prog">${htmlProgreso(u.progreso_nivel)}</div>
        ${esAdmin ? `<p class="ce-nota">Los Responsables están siempre en el nivel máximo y no se puede editar.</p>` : ""}
        <div class="gc-niv" role="radiogroup" aria-label="Nivel de ${esc(d.nombre)}" id="gcNivelGrupo">${opciones}</div>
        ${esAdmin ? "" : `<p class="ce-nota">${esFoto ? AYUDA_NIVEL_FOTO : AYUDA_NIVEL}</p>
        <label class="ce-campo"><span class="gc-lbl">Nota (opcional)</span>
          <textarea id="gcNivelNota" rows="2" maxlength="500" placeholder="${u.nivel_nota ? esc("Nota actual: " + u.nivel_nota) : "Motivo del cambio, algo a mejorar, por qué todavía no sube aunque cumpla las cifras…"}"></textarea></label>`}
        <details class="gc-hist"><summary>Historial de niveles</summary><div id="gcNivelHist" class="lista-sesiones"><p class="sesiones-vacio">Cargando…</p></div></details>
      </section>`;
    try {
      eq.pickerEq = iniciarEquiposPicker({ contadorEl: cont.querySelector("#gcEqContador"), buscadorEl: cont.querySelector("#gcEqBuscador"), listaEl: cont.querySelector("#gcEqLista"), ayudaEl: cont.querySelector("#gcEqAyuda") }, equipos);
      eq.pickerCat = iniciarCategoriasFijasPicker({ contadorEl: cont.querySelector("#gcCatContador"), buscadorEl: cont.querySelector("#gcCatBuscador"), listaEl: cont.querySelector("#gcCatLista"), ayudaEl: cont.querySelector("#gcCatAyuda") }, cats);
    } catch (err) { console.warn("[gestionar] pickers", err); }
    if (personaId != null) cargarNivel(personaId);
  }

  async function guardarEquipo() {
    if (ocupado || !eq || personaId == null) return;
    if (typeof usuariosPuedeEscribir === "function" && !usuariosPuedeEscribir()) return;
    if (!eq.pickerEq || !eq.pickerCat) { aviso("No se ha podido cargar la lista de equipos. Cierra y vuelve a abrir.", "err"); return; }
    if (!eq.pickerEq.esValido()) { aviso("Puedes dejarlo sin especificar o elegir hasta 3 equipos.", "err"); return; }
    const equipos = eq.pickerEq.obtenerSeleccion();
    const cats = eq.pickerCat.obtenerSeleccion();
    const mismo = (a, b) => JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());
    const cambiaEq = !mismo(equipos, eq.equipos0) || !mismo(cats, eq.cats0);
    const sel = modal.querySelector('input[name="gcNivel"]:checked');
    const notaEl = modal.querySelector("#gcNivelNota");
    const nivel = sel ? parseInt(sel.value, 10) : eq.nivel0;
    const nota = notaEl ? notaEl.value.trim() : "";
    const cambiaNivel = !eq.esAdmin && (nivel !== eq.nivel0 || !!nota);
    if (!cambiaEq && !cambiaNivel) { aviso("No hay cambios que guardar.", "ok"); return; }
    const id = personaId;
    ocupado = true; aviso(""); pintarPie();
    let error = "";
    try {
      if (cambiaEq) {
        await apiFetch(`/api/users/${id}`, { method: "PUT", body: JSON.stringify({ categorias_fijas: cats, equipo: equipos }) });
        eq.equipos0 = equipos.slice(); eq.cats0 = cats.slice();
      }
      if (cambiaNivel) {
        await apiFetch(`/api/users/${id}/nivel`, { method: "PUT", body: JSON.stringify({ nivel, nota: nota || undefined }) });
        eq.nivel0 = nivel;
        if (notaEl) notaEl.value = "";
      }
    } catch (err) { error = (err && err.message) || "No se ha podido guardar"; }
    try { await recargar(); } finally { ocupado = false; }
    if (personaId !== id || !modal) return;
    if (error) { aviso(error, "err"); pintarDinamicos(true); return; }
    toast("Cambios guardados correctamente.", "exito");
    cerrar();
  }

  // Avisos de inactividad en la pestaña «Actividad»: el estado es clicable y abre el mismo modal de detalle
  // (avisos y correos enviados) que «Ver detalle» en la pestaña «Cuenta».
  function pintarAvisosActividad() {
    const cont = modal && modal.querySelector("#gcActAvisos");
    if (!cont) return;
    let html = "";
    try {
      const u = usuarioDe(personaId);
      const est = u && typeof estadoInactividadUsuario === "function" ? estadoInactividadUsuario(u) : null;
      const hay = u && typeof USUARIOS_INACTIVIDAD !== "undefined" && USUARIOS_INACTIVIDAD && USUARIOS_INACTIVIDAD.has && USUARIOS_INACTIVIDAD.has(Number(u.id));
      if (!est || !hay || !u.inactividad) { ponerHtml(cont, ""); return; }
      const n = Number(u.inactividad.avisos_enviados) || 0;
      html = `<section class="ce-sec"><h4><span>${ICO.sobre}</span>Avisos de inactividad</h4>
        <div class="ce-filas"><div class="ce-fila gc-fila"><div class="ce-fila-txt"><b>${n === 1 ? "1 aviso enviado" : n + " avisos enviados"}</b><small>Toca para ver el detalle de los avisos y de los correos enviados.</small></div>
        <button type="button" class="ce-btn ce-btn-peq gc-av-abrir gc-av-${esc(est.clase)}" data-gc="avisos" title="${esc(est.titulo || "")} · clic para ver el detalle">${ICO.sobre}${esc(est.texto)}</button></div></div></section>`;
    } catch { html = ""; }
    ponerHtml(cont, html);
  }

  // ---------- pestaña «Cuenta» ----------
  function pintarCuenta() {
    const cont = modal.querySelector("#gcPan-cuenta");
    const u = usuarioDe(personaId);
    if (!cont || !u) return;
    const yo = soyYo(u.id);
    const esAdmin = u.rol === "admin";
    const activo = Number(u.activo) === 1 || u.activo === true;
    const sinAp = Number(u.sin_apellidos) === 1;
    const fila = (titulo, ayuda, control) => `<div class="ce-fila gc-fila"><div class="ce-fila-txt"><b>${titulo}</b>${ayuda ? `<small>${ayuda}</small>` : ""}</div>${control}</div>`;
    const boton = (attrs, txt, extra) => `<button type="button" class="ce-btn ce-btn-peq${extra ? " " + extra : ""}" ${attrs}${ocupado ? " disabled" : ""}>${txt}</button>`;

    let dos = "";
    if (u.totp_activo) {
      dos = yo
        ? fila("Verificación en dos pasos", "Activa. Es tu cuenta: gestiónala en Ajustes de cuenta > Seguridad.", `<span class="gc-estado gc-ok">Activa</span>`)
        : fila("Verificación en dos pasos", esAdmin ? "Activa. Si ha perdido el móvil y los códigos, restablécela: la configurará de nuevo en su próximo acceso." : "Activa. Si ha perdido el móvil y los códigos, quítala: volverá a entrar solo con contraseña.", boton('data-gc="dos-pasos"', esAdmin ? "Restablecer 2FA" : "Quitar 2FA"));
    } else if (esAdmin) {
      dos = fila("Verificación en dos pasos", "Pendiente: la configurará en su próximo acceso.", `<span class="gc-estado gc-pend">Pendiente</span>`);
    }

    let avisos = "";
    try {
      const est = typeof estadoInactividadUsuario === "function" ? estadoInactividadUsuario(u) : null;
      if (est) {
        const hay = typeof USUARIOS_INACTIVIDAD !== "undefined" && USUARIOS_INACTIVIDAD && USUARIOS_INACTIVIDAD.has && USUARIOS_INACTIVIDAD.has(Number(u.id));
        avisos = fila("Avisos de inactividad", `<span class="gc-estado gc-av-${esc(est.clase)}">${esc(est.texto)}</span>`, hay && u.inactividad ? boton('data-gc="avisos"', ICO.sobre + "Ver detalle") : "");
      }
    } catch { avisos = ""; }

    const sinApFila = esAdmin ? "" : interruptor(`data-gc-sw="sinap" data-gc-val="${sinAp ? 0 : 1}"`, sinAp, "Firma solo con su nombre", sinAp ? "No se le piden apellidos. Desactívalo para volver a exigirlos." : "Actívalo para que no se le pidan apellidos al firmar.");
    const anon = Number(u.anonimo) === 1;
    const anonFila = esAdmin ? "" : interruptor(`data-gc-sw="anonimo" data-gc-val="${anon ? 0 : 1}"`, anon, "Colaborador anónimo", anon ? "Lo que publica sale sin su nombre (solo los Responsables saben quién es). Desactívalo para que vuelva a firmar." : "Actívalo para que nadie vea quién escribe lo suyo: saldrá como «Colaborador anónimo».");
    const activoFila = interruptor(`data-gc-sw="activo" data-gc-val="${activo ? 0 : 1}"${yo ? ' disabled title="No puedes desactivar tu propia cuenta"' : ""}`, activo, "Cuenta activa", activo ? "Puede entrar y publicar." : "Desactivada: no puede entrar al panel.");

    const fd = ficha.id === personaId ? ficha.datos : null;
    const nDisp = fd && fd.accesos ? fd.accesos.dispositivos.length : null;
    const sesionesTxt = nDisp === null ? "Si ha perdido el móvil o ha entrado en un ordenador que no es suyo." : nDisp ? `Ha usado el panel en ${plural(nDisp, "dispositivo", "dispositivos")} en las últimas 24 h.` : "Nadie ha usado esta cuenta en las últimas 24 h.";
    const tiendaFila = esAdmin || !fd || fd.tienda == null ? "" : interruptor(`data-gc-sw="tienda" data-gc-val="${fd.tienda ? 0 : 1}"`, fd.tienda, "Gestiona la tienda", fd.tienda ? "Puede ver los pedidos y cambiar los productos." : "Actívalo para que lleve productos y pedidos.");

    ponerHtml(cont, `
      <section class="ce-sec"><h4><span>${ICO.candado}</span>Acceso y seguridad</h4>
        <div class="ce-filas">
          ${fila("Contraseña", "Genera una contraseña nueva para pasársela.", boton('data-gc="password"', ICO.candado + "Nueva contraseña"))}
          ${dos}
          ${yo ? "" : fila("Sesiones abiertas", sesionesTxt, boton('data-gc="sesiones"', ICO.pc + "Cerrar todas"))}
        </div>
      </section>
      <section class="ce-sec"><h4><span>${ICO.persona}</span>Estado y firma</h4>
        <div class="ce-filas">${activoFila}${sinApFila}${anonFila}${avisos}</div>
      </section>
      ${tiendaFila ? `<section class="ce-sec"><h4><span>${ICO.bolsa}</span>Permisos extra</h4><div class="ce-filas">${tiendaFila}</div></section>` : ""}
      <section class="ce-sec gc-peligro"><h4><span>${ICO.papelera}</span>Zona de peligro</h4>
        <div class="ce-filas">${fila("Eliminar colaborador", "Borra la cuenta de forma definitiva. Si solo quieres que deje de entrar, desactívala arriba.", boton(`data-gc="eliminar"${yo ? ' disabled title="No puedes eliminar tu propia cuenta"' : ""}`, ICO.papelera + "Eliminar", "ce-btn-peligro"))}</div>
      </section>`);
  }

  async function hacer(fn, opciones) {
    if (ocupado) return;
    ocupado = true; pintarDinamicos(true);
    try { await fn(); } catch (err) { toast((err && err.message) || "No se ha podido guardar el cambio", "error"); } finally { ocupado = false; }
    if (!modal || personaId == null) return;
    if (opciones && opciones.eq) pintarPanelEq();
    pintarDinamicos(true);
  }

  async function ponerUsuario(campos) {
    await apiFetch(`/api/users/${personaId}`, { method: "PUT", body: JSON.stringify(campos) });
    await recargar();
  }

  let pulsadoEnFondo = false;
  function alClickModal(e) {
    if (e.target === modal) { const solo = pulsadoEnFondo; pulsadoEnFondo = false; if (solo) intentarCerrar(); return; }
    const sw = e.target.closest && e.target.closest(".ce-switch");
    if (sw && !sw.disabled) {
      const quitar = sw.dataset.ceQuitar === "1";
      if (sw.dataset.ceArea) {
        const area = sw.dataset.ceArea;
        hacer(() => (quitar ? AS().quitar(area, personaId) : AS().nombrar(area, personaId)));
      } else if (sw.dataset.ceLider) {
        const gid = sw.dataset.ceLider;
        hacer(() => GT().fijarLider(gid, quitar ? null : personaId));
      } else if (sw.dataset.gcSw === "sinap") {
        const valor = sw.dataset.gcVal === "1";
        hacer(async () => { await ponerUsuario({ sin_apellidos: valor }); toast(valor ? "Listo: ya puede firmar solo con su nombre." : "Se le volverán a pedir nombre y apellidos.", "exito"); });
      } else if (sw.dataset.gcSw === "anonimo") {
        const valor = sw.dataset.gcVal === "1";
        hacer(async () => { await ponerUsuario({ anonimo: valor }); toast(valor ? "Listo: lo que publique saldrá como «Colaborador anónimo»." : "Volverá a firmar con su nombre.", "exito"); });
      } else if (sw.dataset.gcSw === "tienda") {
        const valor = sw.dataset.gcVal === "1", id = personaId;
        hacer(async () => { await apiFetch(`/api/users/${id}/tienda`, { method: "POST", body: JSON.stringify({ valor }) }); if (ficha.id === id && ficha.datos) ficha.datos.tienda = valor; toast(valor ? "Ya puede gestionar la tienda." : "Ya no puede gestionar la tienda.", "exito"); });
      } else if (sw.dataset.gcSw === "activo") {
        const valor = sw.dataset.gcVal === "1";
        hacer(async () => { await ponerUsuario({ activo: valor }); toast(valor ? "Cuenta activada." : "Cuenta desactivada.", "exito"); });
      }
      return;
    }
    const ddb = e.target.closest && e.target.closest("[data-gc-dd-btn]");
    if (ddb) { const dd = ddb.closest("[data-gc-dd]"); const l = dd.querySelector(".gc-dd-lista"); if (l.hidden) abrirDesplegable(dd); else cerrarDesplegables(); return; }
    const ddo = e.target.closest && e.target.closest(".gc-dd-op");
    if (ddo) { elegirCausa(ddo.closest("[data-gc-dd]"), ddo); return; }
    cerrarDesplegables();
    const fch = e.target.closest && e.target.closest("[data-gc-fecha]");
    if (fch) { const inp = modal.querySelector('#gcPan-actividad [data-gc-exc="desde"]'); if (inp) { inp.value = fch.dataset.gcFecha; inp.dispatchEvent(new Event("input", { bubbles: true })); } return; }
    const tab = e.target.closest && e.target.closest("[data-gc-tab]");
    if (tab) { mostrarPestana(tab.dataset.gcTab); return; }
    const re = e.target.closest && e.target.closest("[data-gc-est]");
    if (re) { cargarEstadisticas(true); return; }
    const inf = e.target.closest && e.target.closest("[data-gc-info]");
    if (inf) { accionInfo(inf); return; }
    const ac = e.target.closest && e.target.closest("[data-gc-act]");
    if (ac && !ac.disabled) { accionActividad(ac); return; }
    const g = e.target.closest && e.target.closest("[data-gc]");
    if (g && !g.disabled) { accion(g.dataset.gc); return; }
    const b = e.target.closest && e.target.closest("[data-ce]");
    if (!b) return;
    if (b.dataset.ce === "cerrar") intentarCerrar();
    else if (b.dataset.ce === "funciones") { const id = personaId; cerrar(); if (GT()) GT().abrirFunciones(id); }
  }

  async function accion(que) {
    const u = usuarioDe(personaId);
    if (!u) return;
    if (que === "guardar") { guardarEquipo(); return; }
    if (que === "anterior" || que === "siguiente") { irAPersona(que === "siguiente" ? 1 : -1); return; }
    if (typeof usuariosPuedeEscribir === "function" && que !== "avisos" && !usuariosPuedeEscribir()) return;
    const id = personaId;
    if (que === "password") { if (typeof restablecerPasswordUsuario === "function") restablecerPasswordUsuario(u.id, u.username, u.nombre); return; }
    if (que === "sesiones") {
      const ok = window.EOF && window.EOF.confirmar ? await window.EOF.confirmar(`¿Cerrar la sesión de ${u.nombre} en todos sus dispositivos? Tendrá que volver a entrar con su contraseña.`, { textoConfirmar: "Cerrar sesiones" }) : true;
      if (!ok) return;
      await hacer(async () => { await apiFetch(`/api/users/${id}/cerrar-sesiones`, { method: "POST" }); toast("Sesiones cerradas.", "exito"); });
      if (personaId === id) cargarFicha(true);
      return;
    }
    if (que === "avisos") { if (typeof abrirModalAvisosUsuario === "function") abrirModalAvisosUsuario(u.id); return; }
    if (que === "dos-pasos") {
      await restablecerDosPasosUsuario(u.id, u.username, u.rol);
      await recargar();
      if (modal && personaId === id) pintarDinamicos(true);
      return;
    }
    if (que === "eliminar") {
      await eliminarUsuario(u.id, u.username);
      await recargar();
      if (!modal || personaId !== id) return;
      if (!usuarioDe(id)) cerrar(); else pintarDinamicos(true);
    }
  }

  function alCambioModal(e) {
    const causaSel = e.target.closest && e.target.closest('[data-gc-exc="causa"]');
    if (causaSel) {
      sincronizarIndefinida();
      return;
    }
    const r = e.target.closest && e.target.closest("[data-gc-rol]");
    if (r) {
      const rol = r.value;
      hacer(async () => {
        await ponerUsuario({ rol });
        try { if (GT()) await GT().cargar(true); } catch { /* se actualizará solo */ }
      }, { eq: true });
      return;
    }
    const s = e.target.closest && e.target.closest("[data-ce-grupo]");
    if (s) { const gid = s.value || null; hacer(() => GT().asignar(personaId, gid)); }
  }

  function alEnviarModal(e) {
    const fi = e.target.closest && e.target.closest("[data-gc-form]");
    if (fi) { e.preventDefault(); enviarInfo(fi); return; }
    const f = e.target.closest && e.target.closest("[data-ce-form='area']");
    if (!f) return;
    e.preventDefault();
    const inp = f.querySelector("input");
    const nombre = inp ? inp.value.replace(/\s+/g, " ").trim() : "";
    if (!nombre) { toast("Escribe el nombre del área (con artículo: «el Diseño»)", "error"); return; }
    const antes = new Set(AS().areas().map((a) => a.id));
    hacer(async () => {
      await AS().crearArea(nombre);
      const nueva = AS().areas().find((a) => !antes.has(a.id));
      if (nueva) await AS().nombrar(nueva.id, personaId);
    });
  }

  // Flechas / Inicio / Fin entre pestañas (patrón WAI-ARIA).
  function alSoltarTecla(e) {
    // El espacio sobre el botón del desplegable ya se atendió al pulsar: sin esto el «clic» al soltar lo cerraba.
    if (e.key === " " && e.target.closest && e.target.closest("[data-gc-dd-btn]")) e.preventDefault();
  }
  function alTeclaModal(e) {
    // El foco no se escapa a la página de detrás mientras el modal está abierto.
    if (e.key === "Tab" && modal) {
      const f = [...modal.querySelectorAll('button,[href],input,select,textarea,[tabindex]')].filter((n) => !n.disabled && n.type !== "hidden" && n.tabIndex >= 0 && n.offsetParent !== null);
      if (f.length) {
        const primero = f[0], ultimo = f[f.length - 1], a = document.activeElement;
        if (e.shiftKey && (a === primero || !modal.contains(a))) { e.preventDefault(); ultimo.focus(); return; }
        if (!e.shiftKey && (a === ultimo || !modal.contains(a))) { e.preventDefault(); primero.focus(); return; }
      }
    }
    const dd = e.target.closest && e.target.closest("[data-gc-dd]");
    if (dd) {
      const l = dd.querySelector(".gc-dd-lista");
      const ops = [...l.querySelectorAll(".gc-dd-op")];
      const i = ops.findIndex((n) => n.classList.contains("gc-dd-foco"));
      if (l.hidden) {
        if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) { e.preventDefault(); abrirDesplegable(dd); }
        return;
      }
      if (e.key === "ArrowDown") { e.preventDefault(); marcarOpcion(l, ops[Math.min(ops.length - 1, i + 1)]); }
      else if (e.key === "ArrowUp") { e.preventDefault(); marcarOpcion(l, ops[Math.max(0, i - 1)]); }
      else if (e.key === "Home") { e.preventDefault(); marcarOpcion(l, ops[0]); }
      else if (e.key === "End") { e.preventDefault(); marcarOpcion(l, ops[ops.length - 1]); }
      else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); if (ops[i]) elegirCausa(dd, ops[i]); }
      else if (e.key === "Tab") cerrarDesplegables();
      return;
    }
    const t = e.target.closest && e.target.closest(".gc-tab");
    if (!t) return;
    const dp = datosPersona(personaId);
    const claves = pestanasDe().map((p) => p[0]).filter((k) => !bloqueada(k, dp));
    let i = claves.indexOf(t.dataset.gcTab);
    if (e.key === "ArrowRight" || e.key === "ArrowDown") i = (i + 1) % claves.length;
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp") i = (i - 1 + claves.length) % claves.length;
    else if (e.key === "Home") i = 0;
    else if (e.key === "End") i = claves.length - 1;
    else return;
    e.preventDefault();
    mostrarPestana(claves[i]);
    const n = modal.querySelector(`#gcTab-${claves[i]}`);
    if (n) n.focus();
  }

  // ---------- eventos globales ----------
  document.addEventListener("click", (e) => {
    const v = e.target.closest && e.target.closest("[data-ce-vista]");
    if (v) { filtro.vista = v.dataset.ceVista; pintarLista(); return; }
    const b = e.target.closest && e.target.closest("[data-ce='cargos']");
    if (b) { e.preventDefault(); abrir(b.dataset.ceUser, b.dataset.ceTab); }
  });
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && modal && modal.classList.contains("abierto")) {
      if (document.querySelector("#modalAvisosUsuario.abierto,#modalPasswordGenerada.abierto,.eof-modal-overlay")) return; // hay otro modal o una confirmación encima: Escape cierra ese
      if (cerrarDesplegables()) { e.stopPropagation(); e.preventDefault(); return; } // primero se cierra el desplegable abierto
      e.stopPropagation(); intentarCerrar();
    }
  }, true);
  document.addEventListener("DOMContentLoaded", () => { pintarEquipo(); });

  window.EOFCargos = { abrir, cerrar, pintarEquipo };
})();
