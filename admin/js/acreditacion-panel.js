// ---------- Formulario de acreditaciones DENTRO del panel (sin iframe) ----------
// Es el formulario de /acreditacion (public/acreditacion.html) pintado directamente en la pestaña «Formulario de
// acreditaciones»: el marcado vive en panel.html (#acrRaiz), los estilos en css/acreditacion-panel.css (todo con el
// prefijo «acr-») y esta lógica va en una función propia para no chocar con las globales de admin.js.
// - Acceso: no hay pantalla de PIN ni de login; se usa la sesión del panel (eof_token) y el servidor sigue siendo
//   quien decide (POST /api/acreditaciones/pin y /api/acreditaciones comprueban rol y nivel en cada petición).
// - Peticiones: window.eofApiFetch (el motor con failover de config.js, que devuelve la Response tal cual).
//   El apiFetch de admin.js devuelve JSON ya leído y no sirve para este formulario.
// - Turnstile: js/turnstile.js. El contenedor se monta a mano al abrir el formulario (si estuviera marcado con
//   data-eof-turnstile se pintaría en cada carga del panel).
(function () {
  "use strict";
  const raiz = document.getElementById("acrRaiz");
  if (!raiz) return;
  // Los avisos (conflicto / Hypermotion) son ventanas a pantalla completa: fuera del panel para que ningún
  // contenedor con transform o overflow las recorte.
  const capa = document.getElementById("acrModales");
  if (capa && capa.parentNode !== document.body) document.body.appendChild(capa);
  const panel = raiz.closest(".panel");

  const idDe = (x) => "acr" + x.charAt(0).toUpperCase() + x.slice(1);
  const $ = (id) => document.getElementById(idDe(id));
  const q = (sel) => raiz.querySelector(sel);
  const qa = (sel) => raiz.querySelectorAll(sel);
  const api = (path, options) => window.eofApiFetch(path, options);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  let customClubs = {};      // clubes personalizados dados de alta en el panel (por categoría)
  let TOKEN_ACRED = "";      // sesión del panel, solo en memoria
  let USUARIO_ACRED = null;
  let accesoOk = false, comprobando = false, configCargada = false;

// Valores por defecto; el panel (Solicitudes > Formularios > Acreditaciones) puede cambiarlos
// y se cargan de /api/acreditaciones/config. Si esa petición falla se usan estos.
let EVENTOS = ["Rueda de prensa","Partido de fútbol","Presentación oficial","Acto"];
let ACREDITACIONES = ["Prensa / Pupitre","Fotógrafo / Césped","Cabina de prensa (si el club dispone de ella)"];
let EVENTO_OTRO = true;
// Preguntas del formulario (textos, visibles y obligatorias); el panel las puede cambiar.
const PREG_DEFECTO = {
  nombre: { etiqueta: "Nombre completo", ayuda: "Nombre y apellidos", error: "Indica tu nombre completo (nombre y apellidos).", activa: true, obligatoria: true },
  email: { etiqueta: "Correo electrónico", ayuda: "Tu respuesta", error: "Introduce un correo electrónico válido.", activa: true, obligatoria: true },
  dni: { etiqueta: "DNI / NIE", ayuda: "Tu respuesta", error: "Introduce un DNI / NIE válido.", activa: true, obligatoria: true },
  equipo: { etiqueta: "Equipo que deseas cubrir", ayuda: "Elige un equipo…", error: "Elige o escribe el equipo que deseas cubrir.", activa: true, obligatoria: true },
  tipo_evento: { etiqueta: "Tipo de evento", ayuda: "", error: "Elige el tipo de evento.", activa: true, obligatoria: true },
  tipo_acreditacion: { etiqueta: "Tipo de acreditación", ayuda: "", error: "Elige el tipo de acreditación.", activa: true, obligatoria: true },
  funciones: { etiqueta: "Describe brevemente las funciones que realizarás durante la cobertura", ayuda: "Tu respuesta", error: "Describe brevemente tus funciones.", activa: true, obligatoria: true },
  jornada_partido: { etiqueta: "Indica la jornada y partido que quieres cubrir", ayuda: "Tu respuesta", error: "Indica la jornada y el partido.", activa: true, obligatoria: true },
};
let PREG = JSON.parse(JSON.stringify(PREG_DEFECTO));
let SECC = { solicitante: "Datos del solicitante", cobertura: "Información de la cobertura", confirmacion: "Confirmación" };
const ORDEN_PREG = ["nombre", "email", "dni", "equipo", "tipo_evento", "tipo_acreditacion", "funciones", "jornada_partido"];
const pActiva = (k) => !!(PREG[k] && PREG[k].activa);
const pObligatoria = (k) => pActiva(k) && !!PREG[k].obligatoria;

// Pinta etiquetas, ayudas y errores, oculta las preguntas desactivadas y numera las visibles.
function aplicarPreguntas() {
  let n = 0;
  ORDEN_PREG.forEach((k) => {
    const card = q('[data-campo="' + k + '"]');
    if (!card) return;
    const p = PREG[k] || PREG_DEFECTO[k];
    card.style.display = p.activa ? "" : "none";
    if (!p.activa) return;
    n++;
    const et = card.querySelector(".acr-et-txt"); if (et) et.textContent = n + ". " + p.etiqueta;
    const req = card.querySelector(".acr-req"); if (req) req.style.display = p.obligatoria ? "" : "none";
    const err = card.querySelector(".acr-error-campo"); if (err) err.textContent = p.error;
    const campo = card.querySelector("input[type=text], input[type=email], textarea");
    if (campo && k !== "equipo") campo.placeholder = p.ayuda || "";
    if (k === "equipo" && selEquipo.options[0]) selEquipo.options[0].textContent = p.ayuda || "Elige un equipo…";
  });
  const h = (id, t) => { const e = $(id) && $(id).querySelector("h2"); if (e && t) e.textContent = t; };
  h("secSolicitante", SECC.solicitante); h("secCobertura", SECC.cobertura); h("secConfirmacion", SECC.confirmacion);
  // Si no queda ninguna pregunta de cobertura, se oculta también su cabecera.
  $("secCobertura").style.display = (pActiva("funciones") || pActiva("jornada_partido")) ? "" : "none";
  actualizarProgreso();
}


  // ---------- Acceso: sesión del panel + Nivel 2 ----------
  const NIVELES = [
    { n: 1, nombre: "Principiante" }, { n: 2, nombre: "Aprendiz" },
    { n: 3, nombre: "Maestro" }, { n: 4, nombre: "Experto" },
  ];
  const NIVEL_MINIMO = 2;
  const TIPOS_REQUISITO = { noticia: "Noticias", cronica: "Crónicas", opinion: "Artículos de opinión", entrevista: "Entrevistas", previa: "Previas", analisis: "Análisis" };
  const tokenPanel = () => { try { return localStorage.getItem("eof_token") || ""; } catch { return ""; } };
  const cabecerasAcred = (extra) => Object.assign({}, extra || {}, TOKEN_ACRED ? { Authorization: "Bearer " + TOKEN_ACRED } : {});

  // Una sola vista visible cada vez: estado (comprobando / sin acceso), formulario o «solicitud enviada».
  function vista(cual) {
    $("vistaEstado").style.display = cual === "estado" ? "block" : "none";
    $("vistaFormulario").style.display = cual === "form" ? "block" : "none";
    $("vistaGracias").style.display = cual === "gracias" ? "block" : "none";
    $("progresoBarra").parentNode.style.display = cual === "form" ? "block" : "none";
    if (cual !== "estado") return;
  }
  function pintarProgreso(prog) {
    const cont = $("nvProgreso");
    prog = Array.isArray(prog) ? prog : [];
    cont.hidden = !prog.length;
    cont.innerHTML = prog.map((p) => {
      const pct = Math.min(100, Math.round(((p.actual || 0) / Math.max(1, p.necesarios)) * 100));
      return '<div class="acr-nv-fila-prog' + (p.cumple ? " acr-cumple" : "") + '"><div class="acr-nv-cab"><span>' + esc(TIPOS_REQUISITO[p.tipo] || p.tipo) + '</span><span>' + Math.min(p.actual || 0, p.necesarios) + " / " + p.necesarios + (p.cumple ? " ✓" : "") + '</span></div><div class="acr-nv-barra"><i data-pct="' + pct + '"></i></div></div>';
    }).join("");
    requestAnimationFrame(() => requestAnimationFrame(() => cont.querySelectorAll(".acr-nv-barra i").forEach((i) => { i.style.width = i.dataset.pct + "%"; })));
  }
  function mostrarEstado(titulo, texto, opciones) {
    const o = opciones || {};
    accesoOk = false; USUARIO_ACRED = null; TOKEN_ACRED = ""; comprobando = false;
    $("estadoTitulo").textContent = titulo;
    $("estadoTexto").textContent = texto || "";
    pintarProgreso(o.progreso);
    $("btnReintentar").hidden = !o.reintentar;
    vista("estado");
  }
  function sesionCaducada() {
    mostrarEstado("Tu sesión ha caducado", "Vuelve a iniciar sesión en el panel para poder pedir una acreditación.");
  }
  // Cuenta válida pero sin nivel suficiente: se explica qué le falta, en vez de un simple error.
  function mostrarBloqueo(b, mensaje) {
    const fotografo = b && b.rol === "fotografo";
    const nivel = Number(b && b.nivel) || 1;
    const nombre = (b && b.nombre ? String(b.nombre).split(" ")[0] : "");
    const niv = NIVELES.find((x) => x.n === nivel);
    const prog = Array.isArray(b && b.progreso) ? b.progreso : [];
    let texto = fotografo
      ? "El formulario se abre a partir del nivel F2 de fotografía. Sigue subiendo galerías de partido para llegar."
      : "Estás en el Nivel " + nivel + (niv ? " (" + niv.nombre + ")" : "") + ". Publica contenido para llegar al Nivel " + NIVEL_MINIMO + " (Aprendiz) y se desbloquea al momento.";
    if (mensaje && !prog.length && !fotografo) texto = mensaje;
    mostrarEstado((nombre ? nombre + ", t" : "T") + "odavía no puedes pedir acreditaciones", texto, { progreso: prog, reintentar: true });
  }
  function etiquetaUsuario(u) {
    if (!u) return "";
    if (u.rol === "admin") return "Responsable";
    if (u.rol === "fotografo") return "Fotógrafo F" + (u.nivel || 2);
    const nv = NIVELES.find((x) => x.n === Number(u.nivel));
    return "Nivel " + (u.nivel || NIVEL_MINIMO) + (nv ? " · " + nv.nombre : "");
  }

  // Pregunta al servidor si esta sesión puede usar el formulario. Si no, lanza un Error con .status y .data.
  async function comprobarAcceso() {
    const res = await api("/api/acreditaciones/pin", {
      method: "POST",
      headers: cabecerasAcred({ "Content-Type": "application/json" }),
      body: JSON.stringify({}),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) { const e = new Error(data.error || "No se ha podido comprobar el acceso."); e.status = res.status; e.data = data; throw e; }
    return data;
  }

  function entrarComoColaborador(usuario) {
    accesoOk = true; USUARIO_ACRED = usuario || null;
    // Se rellena lo que ya sabemos de la cuenta (la persona puede cambiarlo).
    if (usuario) {
      if (usuario.nombre && !$("nombre").value) $("nombre").value = usuario.nombre;
      if (usuario.email && !$("email").value) $("email").value = usuario.email;
      const chip = $("sesionChip");
      chip.textContent = "✓ " + (usuario.nombre || "Sesión iniciada") + " · " + etiquetaUsuario(usuario);
      chip.hidden = false;
    }
    vista("form");
    actualizarProgreso();
    if (window.EOFTurnstile && window.EOFTurnstile.precalentar) window.EOFTurnstile.precalentar($("turnstile"));
  }

  // Se llama al abrir la pestaña (y al volver a ella mientras no se haya podido entrar): comprueba el acceso
  // y, la primera vez, pide la configuración del formulario y los clubes personalizados.
  async function abrir() {
    if (comprobando || accesoOk) return;
    comprobando = true;
    $("estadoTitulo").textContent = "Comprobando tu acceso…";
    $("estadoTexto").textContent = "";
    pintarProgreso(null);
    $("btnReintentar").hidden = true;
    vista("estado");
    const token = tokenPanel();
    if (!token) { sesionCaducada(); return; }
    TOKEN_ACRED = token;
    if (!configCargada) {
      configCargada = true;
      cargarConfig();
      cargarClubesPersonalizados();
    }
    try {
      const r = await comprobarAcceso();
      comprobando = false;
      entrarComoColaborador(r.usuario);
    } catch (err) {
      if (err.data && err.data.motivo === "nivel") { mostrarBloqueo(err.data.bloqueo, err.data.error); return; }
      if (err.status === 401) { sesionCaducada(); return; }
      if (err.status === 403) { mostrarEstado("No puedes pedir acreditaciones", err.message, { reintentar: true }); return; }
      mostrarEstado("No se ha podido comprobar tu acceso", "Revisa tu conexión e inténtalo de nuevo.", { reintentar: true });
    }
  }
  async function cargarClubesPersonalizados() {
    try {
      const res = await api("/api/custom-clubs");
      const { clubes } = await res.json();
      const o = {};
      for (const c of clubes || []) (o[c.categoria] = o[c.categoria] || []).push(c);
      customClubs = o;
      pintarEquipos();
    } catch { /* se queda la lista fija */ }
  }

// Equipo: todos los clubes de CLUBS_BY_CATEGORY (Hypermotion, Primera y Segunda
// Federación; sin Copa del Rey, sin duplicados, en orden alfabético) + los clubes personalizados que haya
// dado de alta el panel + "Otro".
function listaEquipos() {
  const nombres = new Set();
  Object.values(CLUBS_BY_CATEGORY).forEach((lista) => lista.forEach((n) => nombres.add(n)));
  // Clubes personalizados: solo los de esas mismas tres categorías.
  Object.keys(CLUBS_BY_CATEGORY).forEach((cat) => (customClubs[cat] || []).forEach((c) => nombres.add(c.nombre)));
  return [...nombres].sort((a, b) => a.localeCompare(b, "es", { sensitivity: "base" }));
}
const selEquipo = $("equipo");
function pintarEquipos() {
  const actual = selEquipo.value;
  selEquipo.innerHTML = '<option value="">' + ((PREG.equipo && PREG.equipo.ayuda) || "Elige un equipo…") + '</option>';
  listaEquipos().forEach((e) => { const o = document.createElement("option"); o.value = e; o.textContent = e; selEquipo.appendChild(o); });
  const otro = document.createElement("option"); otro.value = "__otro__"; otro.textContent = "Otro…"; selEquipo.appendChild(otro);
  if (actual) selEquipo.value = actual;
}
pintarEquipos();
selEquipo.addEventListener("change", () => {
  const otro = selEquipo.value === "__otro__";
  $("equipoOtro").style.display = otro ? "block" : "none";
  if (otro) $("equipoOtro").focus();
});

// ---------- Partidos del equipo (desplegable de "jornada y partido") ----------
// Al elegir equipo se piden sus próximos partidos a /api/results (la misma API
// pública que usa el calendario). El valor guardado es siempre
// "Jornada N: Local - Visitante (dd/mm/aaaa hh:mm)", fácil de leer y de procesar
// después (p. ej. para el correo al club). "Otro partido…" deja escribirlo a mano.
const selJornada = $("jornadaSel");
const inpJornada = $("jornada");
let jornadaToken = 0;
let valoresCopa = new Set(); // partidos de Copa del Rey elegibles cuando el equipo es de Hypermotion
const DIAS_ES = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];

function partesFecha(f) {
  const m = String(f || "").match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/);
  if (!m) return null;
  return { y: +m[1], mo: +m[2], d: +m[3], hh: m[4], mm: m[5] };
}
function fechaCorta(f) {
  const p = partesFecha(f); if (!p) return "";
  const dia = DIAS_ES[new Date(p.y, p.mo - 1, p.d).getDay()];
  const base = dia + " " + String(p.d).padStart(2, "0") + "/" + String(p.mo).padStart(2, "0");
  return p.hh ? base + " " + p.hh + ":" + p.mm : base;
}
function fechaLarga(f) {
  const p = partesFecha(f); if (!p) return "";
  const base = String(p.d).padStart(2, "0") + "/" + String(p.mo).padStart(2, "0") + "/" + p.y;
  return p.hh ? base + " " + p.hh + ":" + p.mm : base;
}
function claveFecha(r) {
  const p = partesFecha(r.fecha_partido);
  return p ? p.y * 1e8 + p.mo * 1e6 + p.d * 1e4 + (p.hh ? +p.hh * 100 + +p.mm : 0) : Infinity;
}
function modoJornada(modo, aviso) {
  // modo: "esperando" (sin equipo), "lista" (desplegable) o "libre" (texto a mano)
  inpJornada.style.display = modo === "libre" ? "block" : "none";
  mostrarCampoFecha();
  const ay = $("ayudaJornada");
  ay.style.display = aviso ? "block" : "none";
  ay.textContent = aviso || "";
}
// Fecha obligatoria cuando el partido se escribe a mano (copas, etc.): sin ella el panel no puede clasificar por urgencia.
const jornadaManual = () => inpJornada.style.display === "block" && pActiva("jornada_partido");
function hoyLocalISO() {
  const d = new Date();
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}
function mostrarCampoFecha() {
  const card = $("campoFechaPartido");
  if (!card) return;
  const ver = jornadaManual();
  card.style.display = ver ? "" : "none";
  if (!ver) card.classList.remove("acr-invalido");
  $("fechaPartido").min = hoyLocalISO();
}
// AAAA-MM-DD → dd/mm/aaaa
function fechaDMA(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || "");
  return m ? m[3] + "/" + m[2] + "/" + m[1] : "";
}
// Fecha (AAAA-MM-DD) del partido: la que elige la persona si lo escribe a mano; si lo elige de la lista, la del calendario.
let fechasLista = new Map();
function fechaPartidoActual() {
  if (jornadaManual()) return $("fechaPartido").value || "";
  return fechasLista.get(selJornada.value) || "";
}
function valorJornada() {
  if (selJornada.value === "__otro__" || selJornada.disabled) {
    const t = inpJornada.value.trim();
    const f = jornadaManual() ? fechaDMA($("fechaPartido").value) : "";
    return t && f && !t.includes(f) ? t + " (" + f + ")" : t;
  }
  return selJornada.value;
}
async function cargarPartidosEquipo() {
  const equipo = selEquipo.value;
  const token = ++jornadaToken;
  selJornada.innerHTML = "";
  inpJornada.value = "";
  fechasLista = new Map();
  const opt = (v, t) => { const o = document.createElement("option"); o.value = v; o.textContent = t; selJornada.appendChild(o); };
  if (!equipo) {
    selJornada.disabled = true; opt("", "Elige primero un equipo…"); modoJornada("esperando"); actualizarProgreso(); return;
  }
  if (equipo === "__otro__") {
    selJornada.disabled = true; opt("", "Escríbelo abajo"); modoJornada("libre", "Como has elegido otro equipo, escribe la jornada y el partido."); actualizarProgreso(); return;
  }
  // Clubes de LaLiga Hypermotion: solo se tramitan sus partidos de Copa del Rey (en LaLiga no), así que
  // únicamente se piden y se enseñan esos y no hay "Otro partido…" a mano.
  const soloCopa = esHypermotion(equipo);
  valoresCopa = new Set();
  selJornada.disabled = true; opt("", "Cargando partidos…"); modoJornada("esperando");
  let partidos = null;
  try {
    const ayer = new Date(Date.now() - 86400000);
    const desde = ayer.getFullYear() + "-" + String(ayer.getMonth() + 1).padStart(2, "0") + "-" + String(ayer.getDate()).padStart(2, "0");
    const res = await api("/api/results?club=" + encodeURIComponent(equipo) + "&desde_fecha=" + desde + "&limit=100" + (soloCopa ? "&competicion=copa_del_rey" : ""));
    if (!res.ok) throw new Error("http " + res.status);
    const data = await res.json();
    partidos = (data.results || [])
      .filter((r) => ["programado", "en_juego", "retrasado"].includes(r.estado))
      .filter((r) => !soloCopa || r.competicion === "copa_del_rey")
      .sort((a, b) => claveFecha(a) - claveFecha(b));
  } catch { partidos = null; }
  if (token !== jornadaToken) return; // el usuario cambió de equipo mientras cargaba
  selJornada.innerHTML = "";
  if (soloCopa) {
    // Sin conexión o sin ese partido todavía en el calendario: NO se bloquea el equipo. Se deja escribir el
    // partido de Copa del Rey a mano (debe decir "Copa del Rey"); el servidor lo vuelve a comprobar.
    if (!partidos || !partidos.length) {
      selJornada.disabled = true;
      opt("", partidos === null ? "No se han podido cargar los partidos" : "No hay partidos de Copa del Rey en el calendario");
      modoJornada("libre", equipo + " juega en LaLiga Hypermotion: solo tramitamos su Copa del Rey. Escribe el partido de Copa del Rey, por ejemplo «Copa del Rey: " + equipo + " - Rival (dd/mm/aaaa)».");
      actualizarProgreso();
      return;
    }
  } else if (partidos === null) {
    selJornada.disabled = true; opt("", "No se han podido cargar los partidos");
    modoJornada("libre", "No hemos podido cargar los partidos. Escribe la jornada y el partido a mano."); actualizarProgreso(); return;
  }
  if (!partidos.length) {
    selJornada.disabled = true; opt("", "No hay partidos programados");
    modoJornada("libre", "No hay partidos programados para este equipo. Escribe la jornada y el partido a mano."); actualizarProgreso(); return;
  }
  selJornada.disabled = false;
  opt("", soloCopa ? "Elige el partido de Copa del Rey…" : "Elige el partido…");
  partidos.forEach((r) => {
    const j = r.jornada ? "Jornada " + r.jornada : "";
    const f = fechaCorta(r.fecha_partido);
    const par = r.equipo_local + " - " + r.equipo_visitante;
    const etiqueta = [j ? "J" + r.jornada : "", par, f].filter(Boolean).join(" · ");
    const fl = fechaLarga(r.fecha_partido);
    const valor = (j ? j + ": " : "") + par + (fl ? " (" + fl + ")" : "");
    opt(valor, etiqueta);
    const pf = partesFecha(r.fecha_partido);
    if (pf) fechasLista.set(valor, pf.y + "-" + String(pf.mo).padStart(2, "0") + "-" + String(pf.d).padStart(2, "0"));
    if (soloCopa) valoresCopa.add(valor);
  });
  opt("__otro__", soloCopa ? "Otro partido de Copa del Rey…" : "Otro partido…");
  modoJornada("lista", soloCopa ? equipo + " juega en LaLiga Hypermotion: solo tramitamos acreditaciones para sus partidos de Copa del Rey." : "");
  actualizarProgreso();
}
$("fechaPartido").addEventListener("input", () => { $("campoFechaPartido").classList.remove("acr-invalido"); });
selJornada.addEventListener("change", () => {
  const otro = selJornada.value === "__otro__";
  modoJornada(otro ? "libre" : "lista");
  if (otro) inpJornada.focus();
});
selEquipo.addEventListener("change", cargarPartidosEquipo);

// Radios (con "Otro" opcional con texto)
function pintarRadios(contId, name, valores, conOtro) {
  const cont = $(contId);
  valores.forEach((v) => {
    const l = document.createElement("label"); l.className = "acr-opcion";
    const i = document.createElement("input"); i.type = "radio"; i.name = "acr_" + name; i.value = v;
    const s = document.createElement("span"); s.textContent = v;
    l.append(i, s); cont.appendChild(l);
  });
  if (conOtro) {
    const l = document.createElement("label"); l.className = "acr-opcion acr-opcion-otro";
    const i = document.createElement("input"); i.type = "radio"; i.name = "acr_" + name; i.value = "__otro__";
    const s = document.createElement("span"); s.textContent = "Otro:";
    const t = document.createElement("input"); t.type = "text"; t.maxLength = 150; t.id = idDe(name + "Otro"); t.setAttribute("aria-label", "Otro");
    t.addEventListener("focus", () => { i.checked = true; });
    l.append(i, s, t); cont.appendChild(l);
  }
}
function pintarOpciones() {
  $("opcionesEvento").innerHTML = ""; $("opcionesAcreditacion").innerHTML = "";
  pintarRadios("opcionesEvento", "tipo_evento", EVENTOS, EVENTO_OTRO);
  pintarRadios("opcionesAcreditacion", "tipo_acreditacion", ACREDITACIONES, false);
}
pintarOpciones();
aplicarPreguntas();
// Textos y listas editables desde el panel (se piden al abrir el formulario por primera vez).
async function cargarConfig() {
  try {
    const res = await api("/api/acreditaciones/config");
    if (!res.ok) return;
    const c = await res.json();
    if (Array.isArray(c.eventos)) EVENTOS = c.eventos;
    if (Array.isArray(c.acreditaciones) && c.acreditaciones.length) ACREDITACIONES = c.acreditaciones;
    EVENTO_OTRO = c.evento_otro !== false;
    if (c.preguntas) PREG = c.preguntas;
    if (c.secciones) SECC = c.secciones;
    aplicarPreguntas();
    pintarOpciones();
    const poner = (id, v) => { if (v && $(id)) $(id).textContent = v; };
    poner("cfgTitulo", c.titulo); poner("cfgIntro", c.intro); poner("cfgAviso", c.aviso);
    poner("cfgConfirmacion", c.confirmacion); poner("cfgGracias", c.gracias);
  } catch {}
}

function valorRadio(name) {
  const marcado = q(`input[name="acr_${name}"]:checked`);
  if (!marcado) return "";
  if (marcado.value === "__otro__") {
    const t = ($(name + "Otro").value || "").trim();
    return t ? "Otro: " + t : "";
  }
  return marcado.value;
}

function marcar(campo, malo) {
  const el = q(`[data-campo="${campo}"]`);
  if (el) {
    el.classList.remove("acr-invalido");
    if (malo) { void el.offsetWidth; el.classList.add("acr-invalido"); }
  }
  return !malo;
}

// Nombre completo: al menos nombre y apellido (dos palabras).
const NOMBRES_DE_PILA = new Set("jose juan luis miguel manuel jesus maria angel carlos antonio francisco javier alberto ramon pedro pablo ana carmen david daniel alejandro fernando rafael sergio adrian ruben ivan oscar victor raul diego jorge andres enrique ignacio mario joaquin eduardo jaime roberto laura lucia marta paula sara cristina elena isabel patricia rosa teresa pilar beatriz nuria irene silvia eva alba".split(" "));
function nombreCompletoOk(n) {
  const p = String(n || "").trim().split(/\s+/).filter(Boolean);
  if (p.length < 2) return false;
  // "Jose Luis" o "Miguel Ángel" son dos palabras pero solo nombre de pila: faltan apellidos.
  const sin = (t) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  return !(p.length === 2 && p.every((w) => NOMBRES_DE_PILA.has(sin(w))));
}

function recoger() {
  let equipo = selEquipo.value;
  if (equipo === "__otro__") equipo = ($("equipoOtro").value || "").trim();
  return {
    nombre: $("nombre").value.trim(),
    email: $("email").value.trim(),
    dni: $("dni").value.trim(),
    equipo,
    tipo_evento: valorRadio("tipo_evento"),
    tipo_acreditacion: valorRadio("tipo_acreditacion"),
    funciones: $("funciones").value.trim(),
    jornada_partido: valorJornada(),
    fecha_partido: fechaPartidoActual(),
    confirmo: $("confirmo").checked,
    web: $("web").value,
  };
}

// Progreso y marca de "campo completo" mientras se rellena.
function estadoCampos(d) {
  const dni = d.dni.replace(/[\s.-]/g, "");
  return {
    nombre: nombreCompletoOk(d.nombre),
    email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email),
    dni: dni.length >= 5 && /^[A-Za-z0-9]+$/.test(dni),
    equipo: !!d.equipo,
    tipo_evento: !!d.tipo_evento,
    tipo_acreditacion: !!d.tipo_acreditacion,
    funciones: !!d.funciones,
    jornada_partido: !!d.jornada_partido,
    confirmo: !!d.confirmo,
  };
}
function actualizarProgreso() {
  const est = estadoCampos(recoger());
  let hechos = 0, total = 0;
  Object.keys(est).forEach((campo) => {
    const el = q(`[data-campo="${campo}"]`);
    const visible = campo === "confirmo" || pActiva(campo);
    const cuenta = campo === "confirmo" || pObligatoria(campo);
    if (el) {
      el.classList.toggle("acr-completo", visible && est[campo]);
      if (est[campo]) el.classList.remove("acr-invalido");
    }
    if (cuenta) { total++; if (est[campo]) hechos++; }
  });
  $("progresoBarra").style.width = Math.round((hechos / Math.max(1, total)) * 100) + "%";
}
["input", "change"].forEach((ev) => $("form").addEventListener(ev, actualizarProgreso));

function validar(d) {
  const dniLimpio = d.dni.replace(/[\s.-]/g, "");
  const dniMal = pActiva("dni") && (dniLimpio ? (dniLimpio.length < 5 || !/^[A-Za-z0-9]+$/.test(dniLimpio)) : pObligatoria("dni"));
  const resultados = [
    marcar("nombre", !nombreCompletoOk(d.nombre)),
    marcar("email", !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email)),
    marcar("dni", dniMal),
    marcar("equipo", !d.equipo),
    marcar("tipo_evento", pObligatoria("tipo_evento") && !d.tipo_evento),
    marcar("tipo_acreditacion", !d.tipo_acreditacion),
    marcar("funciones", pObligatoria("funciones") && !d.funciones),
    marcar("jornada_partido", pObligatoria("jornada_partido") && !d.jornada_partido),
    marcar("fecha_partido", jornadaManual() && (!d.fecha_partido || d.fecha_partido < hoyLocalISO())),
    marcar("confirmo", !d.confirmo),
  ];
  const errF = $("errFechaPartido");
  if (errF) errF.textContent = d.fecha_partido && d.fecha_partido < hoyLocalISO() ? "La fecha del partido no puede ser anterior a hoy." : "Indica la fecha del partido (es obligatoria).";
  return resultados.every(Boolean);
}

// Ventana de aviso genérica. opciones = [{ btn, valor }]: la primera es la opción segura (Escape y clic fuera
// la eligen). Devuelve el valor de la opción pulsada. Foco dentro del aviso, Tab en bucle y devuelve el foco al cerrar.
function abrirAviso(fondo, caja, opciones) {
  return new Promise((resolve) => {
    const previo = document.activeElement;
    const botones = opciones.map((o) => o.btn);
    let cerrado = false;
    const cerrar = (valor, devolverFoco) => {
      if (cerrado) return; cerrado = true;
      document.removeEventListener("keydown", teclas, true);
      fondo.removeEventListener("mousedown", fuera);
      botones.forEach((b) => { b.onclick = null; });
      fondo.hidden = true;
      document.body.classList.remove("acr-conf-abierto");
      if (devolverFoco && previo && previo.focus) { try { previo.focus(); } catch (e) {} }
      resolve(valor);
    };
    const teclas = (ev) => {
      if (ev.key === "Escape") { ev.preventDefault(); ev.stopPropagation(); cerrar(opciones[0].valor, true); return; }
      if (ev.key !== "Tab") return;
      ev.preventDefault();
      const i = botones.indexOf(document.activeElement);
      botones[(i + (ev.shiftKey ? botones.length - 1 : 1)) % botones.length].focus();
    };
    const fuera = (ev) => { if (ev.target === fondo) cerrar(opciones[0].valor, true); };
    opciones.forEach((o, i) => { o.btn.onclick = () => cerrar(o.valor, i === 0); });
    document.addEventListener("keydown", teclas, true);
    fondo.addEventListener("mousedown", fuera);
    document.body.classList.add("acr-conf-abierto");
    fondo.hidden = false;
    caja.scrollTop = 0;
    botones[0].focus();
  });
}

// Aviso "otra persona ya pidió esta acreditación". Devuelve "volver" (cambiar la solicitud) o "forzar".
function avisarConflicto(d) {
  // Los valores los escribió la persona: siempre con textContent, nunca como HTML.
  $("confFuncion").textContent = d.tipo_acreditacion;
  $("confEquipo").textContent = d.equipo;
  $("confJornada").textContent = d.jornada_partido;
  $("confJornada").hidden = !d.jornada_partido;
  $("confTipo").textContent = d.tipo_acreditacion;
  return abrirAviso($("confFondo"), $("confCaja"), [
    { btn: $("confVolver"), valor: "volver" },
    { btn: $("confForzar"), valor: "forzar" },
  ]);
}

// ---------- LaLiga Hypermotion: solo Copa del Rey ----------
// En liga es fútbol profesional y LaLiga exige requisitos muy altos; en Copa del Rey no. Con un club de Hypermotion
// solo se ofrecen sus partidos de Copa del Rey (si no hay ninguno, se avisa). El servidor lo comprueba otra vez
// y devuelve 422 si el partido no es de Copa del Rey, aunque se salten este aviso.
const HYPERMOTION_ALIAS = ["Celta B", "Celta de Vigo B", "Celta Vigo B", "RC Celta B", "Sporting", "Sporting de Gijón", "Sporting Gijón", "Real Sporting de Gijón",
  "Albacete", "Almería", "Tenerife", "Mallorca", "Burgos", "Las Palmas", "Castellón", "Girona", "Cádiz", "Granada", "Sabadell",
  "Córdoba", "Eibar", "Valladolid", "Eldense", "Ceuta", "Leganés", "Andorra", "Oviedo", "Real Sociedad B"];
function claveEquipo(t) {
  const SIGLAS = ["cd", "ud", "sd", "cf", "rc", "rcd", "ce", "ad", "fc"];
  return String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, " ").trim().split(" ").filter((p) => p && !SIGLAS.includes(p)).join(" ");
}
function esHypermotion(equipo) {
  const k = claveEquipo(equipo);
  if (!k || k === "otro") return false;
  const nombres = [...(CLUBS_BY_CATEGORY.hypermotion || []), ...((customClubs.hypermotion || []).map((c) => c.nombre)), ...HYPERMOTION_ALIAS];
  return nombres.some((n) => claveEquipo(n) === k);
}
function avisarHypermotion(equipo, motivo) {
  $("hmEquipo").textContent = equipo;
  $("hmChipEquipo").textContent = equipo;
  $("hmMotivo").textContent = motivo === "error"
    ? " No hemos podido comprobar ahora si tiene algún partido de Copa del Rey programado. Inténtalo de nuevo en unos minutos."
    : motivo === "sin_copa" ? " Ahora mismo no hay ningún partido de Copa del Rey programado para este equipo."
    : " El partido que has indicado no es de Copa del Rey.";
  return abrirAviso($("hmFondo"), $("hmCaja"), [{ btn: $("hmEntendido"), valor: "entendido" }]);
}
// Enseña el aviso y deja el equipo en blanco para que se elija otro (no se puede seguir con uno de Hypermotion).
let hmAbierto = false;
async function bloquearHypermotion(equipo, motivo) {
  if (hmAbierto) return;
  hmAbierto = true;
  try { await avisarHypermotion(equipo, motivo); } finally { hmAbierto = false; }
  $("equipoOtro").value = ""; $("equipoOtro").style.display = "none";
  selEquipo.value = "";
  selEquipo.dispatchEvent(new Event("change", { bubbles: true }));
  actualizarProgreso();
  selEquipo.focus();
}
// Elegir un club de Hypermotion ya no se bloquea al momento: sigue el formulario y solo se ofrecen sus partidos
// de Copa del Rey (cargarPartidosEquipo). Si el equipo se escribe en "Otro…", decide el servidor al enviar.

// forzar = true cuando la persona ya vio el aviso de conflicto y decidió enviarla igualmente.
async function enviarSolicitud(datos, forzar) {
  const estado = $("estado");
  const boton = $("btnEnviar");
  const reponerBoton = () => { boton.disabled = false; boton.classList.remove("acr-cargando"); boton.textContent = "Enviar solicitud"; };
  boton.disabled = true; boton.classList.add("acr-cargando"); boton.textContent = forzar ? "Enviando forzada..." : "Enviando...";
  try {
    const contTs = $("turnstile");
    const turnstileToken = window.EOFTurnstile ? await window.EOFTurnstile.esperarToken(contTs) : "";
    const res = await api("/api/acreditaciones", {
      method: "POST",
      headers: cabecerasAcred({ "Content-Type": "application/json" }),
      body: JSON.stringify(forzar ? { ...datos, turnstileToken, forzar: true } : { ...datos, turnstileToken }),
    });
    if (window.EOFTurnstile) window.EOFTurnstile.reiniciar(contTs);
    const data = await res.json().catch(() => ({}));
    if (res.status === 401) { sesionCaducada(); return; }
    if (res.status === 403 && (data.motivo === "nivel" || data.motivo === "rol")) {
      // Le han bajado el nivel (o cambiado el rol) mientras rellenaba el formulario.
      if (data.motivo === "nivel") mostrarBloqueo(data.bloqueo, data.error); else mostrarEstado("No puedes pedir acreditaciones", data.error || "Tu cuenta ya no tiene acceso al formulario.");
      return;
    }
    if (res.status === 422 && data.categoria_no_cubierta === "hypermotion") {
      // El servidor también rechaza Hypermotion (por si se saltaron el aviso): mismo aviso, y a elegir otro equipo.
      reponerBoton();
      await bloquearHypermotion(data.equipo || datos.equipo, "liga");
      return;
    }
    if (res.status === 409 && data.conflicto && !forzar) {
      // Otra persona ya pidió exactamente lo mismo: no se ha guardado nada. Se avisa y se deja elegir.
      reponerBoton();
      const eleccion = await avisarConflicto(datos);
      if (eleccion === "forzar") await enviarSolicitud(datos, true);
      return;
    }
    if (!res.ok) throw new Error(data.error || "No se ha podido enviar la solicitud.");
    vista("gracias");
  } catch (err) {
    estado.textContent = err.message || "No se ha podido enviar la solicitud. Inténtalo de nuevo en unos minutos.";
    estado.classList.add("acr-error");
  } finally {
    reponerBoton();
  }
}

$("form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const estado = $("estado"); estado.textContent = ""; estado.className = "acr-estado";
  const datos = recoger();
  // Club de Hypermotion elegido de la lista: solo vale con uno de sus partidos de Copa del Rey.
  // (también vale un partido escrito a mano si dice "Copa del Rey": puede no estar aún en el calendario)
  if (selEquipo.value !== "__otro__" && esHypermotion(datos.equipo) && !valoresCopa.has(datos.jornada_partido) && !/copa\s+del\s+rey/i.test(datos.jornada_partido || "")) {
    if (datos.jornada_partido) { await bloquearHypermotion(datos.equipo, "liga"); return; }
  }
  if (!validar(datos)) {
    const primero = q(".acr-campo.acr-invalido");
    if (primero) primero.scrollIntoView({ behavior: "smooth", block: "center" });
    estado.textContent = "Revisa los campos marcados en rojo.";
    estado.classList.add("acr-error");
    return;
  }
  await enviarSolicitud(datos, false);
});

  // ---------- Montaje ----------
  $("btnReintentar").addEventListener("click", () => { accesoOk = false; abrir(); });
  $("btnOtra").addEventListener("click", () => {
    $("form").reset();
    $("equipoOtro").style.display = "none";
    selEquipo.dispatchEvent(new Event("change", { bubbles: true }));
    $("estado").textContent = ""; $("estado").className = "acr-estado";
    qa(".acr-campo.acr-invalido").forEach((el) => el.classList.remove("acr-invalido"));
    entrarComoColaborador(USUARIO_ACRED);
    raiz.scrollIntoView({ behavior: "smooth", block: "start" });
  });
  const tab = document.querySelector('.tabs button[data-tab="formAcreditaciones"]');
  if (tab) tab.addEventListener("click", () => { abrir(); });
  // También si la pestaña se activa sin pulsar su botón (p. ej. al volver a donde estabas al recargar el panel).
  if (panel && window.MutationObserver) {
    new MutationObserver(() => { if (panel.classList.contains("activo")) abrir(); }).observe(panel, { attributes: true, attributeFilter: ["class"] });
  }
  if (panel && panel.classList.contains("activo")) abrir();
})();
