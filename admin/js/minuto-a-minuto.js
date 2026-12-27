// ---------- PANEL DE MINUTO A MINUTO ----------
// Panel a pantalla completa, con botones cuadrados grandes para ir
// registrando en vivo todo lo que pasa en un partido (goles, tarjetas,
// cambios, descanso, inicio/fin...). Cada botón dispara inmediatamente
// una llamada a la API (POST /api/results/:id/eventos) usando el minuto
// que marca el cronómetro en ese instante, así que lo que ve el redactor
// en pantalla y lo que ya está guardado (y visible en la web pública)
// van prácticamente a la vez.
//
// Solo se puede entrar el día del partido (con margen de unas horas
// antes/después): el backend ya lo exige en /api/results/:id/cronometro
// y en la creación de eventos vía puedeEditar + la comprobación de fecha,
// así que aquí solo replicamos la comprobación para no mostrar el botón
// de entrada si no toca (ver dentroDelDiaDelPartidoFrontend en admin.js).

let MAM_RESULTADO = null; // resultado (partido) que se está gestionando ahora mismo
let MAM_EVENTOS = [];     // caché de sus eventos, más recientes al final
let MAM_TICK_INTERVAL = null;
// Sincronización periódica con el servidor (ver mamSincronizarConServidor).
let MAM_SYNC_INTERVAL = null;
let MAM_SYNC_EN_CURSO = false;
let MAM_EQUIPO_SELECCIONADO = null; // 'local' | 'visitante' | null, para los tipos que necesitan elegir equipo antes (tarjetas, cambios...)

// La cruz de cerrar se regenera cada vez que se pinta el panel (con
// innerHTML), así que un onclick inline en el propio botón puede quedar
// "muerto" si algo en el HTML generado dinámicamente (nombre de equipo o
// URL de escudo con caracteres especiales, etc.) llega a corromper el
// parseo de ese trozo de HTML. Para que cerrar el panel sea a prueba de
// bombas, el cierre no depende de un único mecanismo: además del
// onclick que se añade directamente al botón al pintarlo (ver
// renderPanelMinutoAMinuto), hay este listener delegado en el propio
// documento, en fase de captura (antes que cualquier otro overlay pueda
// interceptar o detener el evento), que también busca el botón por su
// id. Con dos vías independientes, si una falla por lo que sea, la otra
// sigue funcionando.
document.addEventListener("click", (e) => {
  try {
    if (e.target.closest("#mamBotonCerrar")) cerrarPanelMinutoAMinuto();
  } catch (err) {
    console.error("Listener delegado de cierre del panel MAM:", err);
  }
}, true);

document.addEventListener("keydown", (e) => {
  // Con el modal de "Penalti pitado" abierto, Escape solo cierra ese modal.
  if (e.key === "Escape" && document.getElementById("mamModalPenalti")?.classList.contains("mam-abierto")) {
    mamCerrarPenalti();
    return;
  }
  if (e.key === "Escape" && document.getElementById("panelMinutoAMinuto")?.classList.contains("mam-abierto")) {
    cerrarPanelMinutoAMinuto();
  }
});

// Con el panel abierto, recargar o cerrar la pestaña por accidente (F5,
// Ctrl+R, cerrar el navegador...) tira todo el registro en curso del
// partido. Se avisa con el diálogo nativo de "salir de la página" para
// que la única salida "de verdad" sea la cruz (que sí limpia el estado
// correctamente vía cerrarPanelMinutoAMinuto). El propio navegador
// decide el texto del aviso; el que se pone aquí es el estándar que
// algunos navegadores todavía muestran.
window.addEventListener("beforeunload", (e) => {
  if (document.getElementById("panelMinutoAMinuto")?.classList.contains("mam-abierto")) {
    e.preventDefault();
    e.returnValue = "";
    return "";
  }
});

const MAM_ETIQUETAS = {
  gol: "Gol",
  gol_pp: "Gol en propia puerta",
  gol_var: "Gol anulado (VAR)",
  amarilla: "Tarjeta amarilla",
  doble_amarilla: "Doble amarilla",
  roja: "Tarjeta roja",
  tarjeta_anulada: "Tarjeta anulada",
  nota: "Nota",
  cambio: "Cambio",
  penalti_fallado: "Penalti fallado",
  var: "Revisión VAR",
  inicio_partido: "Comienza el partido",
  descanso: "Descanso",
  fin_descanso: "Comienza la 2ª parte",
  pausa_hidratacion: "Pausa de hidratación",
  fin_pausa_hidratacion: "Se reanuda el partido",
  partido_retrasado: "Partido retrasado",
  partido_anulado: "Partido anulado",
  penalti_marcado: "Penalti (tanda)",
  penalti_fallado_tanda: "Penalti fallado (tanda)",
  fin_partido: "Final del partido",
  anadido: "Tiempo añadido",
  otro: "Otra incidencia",
};

// Revisión VAR: qué jugada se revisa y en qué punto está la revisión.
// Los valores (claves) se guardan tal cual en match_events.var_motivo /
// var_decision y deben coincidir con VAR_MOTIVOS_VALIDOS /
// VAR_DECISIONES_VALIDAS del Worker y con las etiquetas públicas de
// config.js (VAR_MOTIVOS_PUBLICO / VAR_DECISIONES_PUBLICO).
const MAM_VAR_MOTIVOS = {
  gol: "Posible gol",
  penalti: "Posible penalti",
  roja: "Posible tarjeta roja",
  amarilla: "Posible tarjeta amarilla",
  doble_amarilla: "Segunda amarilla",
  identidad: "Confusión de identidad",
  falta: "Posible falta",
  fuera_juego: "Posible fuera de juego",
  mano: "Posible mano",
  otra: "Otra jugada",
};
const MAM_VAR_DECISIONES = {
  revisando: "En revisión",
  mantiene: "Se mantiene la decisión",
  cambia: "Se cambia la decisión",
};

const MAM_TIPOS_SIN_EQUIPO = [
  "inicio_partido", "descanso", "fin_descanso",
  "pausa_hidratacion", "fin_pausa_hidratacion",
  "partido_retrasado", "partido_anulado",
  "fin_partido", "otro", "anadido", "nota",
];

// Tipos de la tanda de penaltis: se registran con su propio botón/modal
// (mamAbrirTandaPenaltis), no con el mini-formulario normal de eventos,
// porque piden un número de lanzamiento en vez de un minuto y no
// dependen del cronómetro del partido (se tiran con el partido ya
// "Final").
// Tarjetas que admiten "motivo" (texto libre corto, columna motivo_tarjeta).
const MAM_TIPOS_TARJETA = ["amarilla", "doble_amarilla", "roja"];
const MAM_MOTIVOS_TARJETA = ["Falta", "Juego peligroso", "Protestas", "Pérdida de tiempo", "Simulación", "Mano", "Conducta antideportiva", "Entrada por detrás", "Celebración"];

const MAM_TIPOS_TANDA_PENALTIS = ["penalti_marcado", "penalti_fallado_tanda"];

// Clave de sessionStorage donde se guarda qué partido tiene abierto el
// panel de Minuto a Minuto. Sirve para volver a abrirlo automáticamente
// si se recarga la página (F5, Ctrl+R...) mientras se está gestionando
// un partido en vivo: sin esto, un recargar accidental hacía perder de
// vista el partido en curso y había que buscarlo de nuevo en la tabla.
//
// Importante: es sessionStorage, NO localStorage. localStorage se
// comparte entre todas las pestañas del mismo origen, así que con él
// esta reapertura automática "se filtraba" de una pestaña a otra: un
// redactor con el minuto a minuto abierto en la pestaña A y la crónica
// en la pestaña B veía cómo, en cuanto la B recargaba o navegaba (por
// ejemplo al volver de previsualizar), el panel de minuto a minuto se
// le abría también ahí encima, tapando la crónica. sessionStorage es
// propio de cada pestaña (aunque sea el mismo origen y la misma
// sesión), así que cada una solo reabre el panel si fue ELLA quien lo
// tenía abierto, sin interferir con las demás.
const MAM_STORAGE_KEY = "mam_resultado_abierto";

async function abrirPanelMinutoAMinuto(resultadoId) {
  // Si algo impide abrir el panel (partido no encontrado, sin permiso,
  // fuera del día del partido, error de red...) y se había entrado en
  // modo "página independiente" (ver abrirMinutoAMinutoDesdeUrl en
  // admin.js), hay que deshacer ese modo: si no, body.mam-standalone se
  // queda puesto con la cabecera y las pestañas ocultas (ver admin.css)
  // pero sin ningún overlay que mostrar, dejando una pantalla en blanco
  // sin forma de volver al panel.
  const salirDelModoStandaloneSiFalla = () => {
    if (!document.body.classList.contains("mam-standalone")) return;
    document.body.classList.remove("mam-standalone");
    const historyUrl = new URL(location.href);
    historyUrl.searchParams.delete("minuto_a_minuto");
    history.replaceState(null, "", historyUrl.pathname + historyUrl.search);
  };
  try {
    const { resultado: r } = await apiFetch(`/api/results/${resultadoId}`);
    if (!r) { salirDelModoStandaloneSiFalla(); return EOF.toast("No se ha encontrado ese partido", "error"); }
    MAM_RESULTADO = r;
    await cargarPermisosTemporalesVigentes();
    if (!puedeGestionarResultado(r)) {
      salirDelModoStandaloneSiFalla();
      return EOF.toast("No puedes gestionar el minuto a minuto de este partido porque no es tuyo.", "error");
    }
    if (!dentroDelDiaDelPartidoFrontend(r.fecha_partido)) {
      salirDelModoStandaloneSiFalla();
      return EOF.toast("Solo puedes acceder al panel de Minuto a Minuto el día del partido.", "error");
    }
    renderPanelMinutoAMinuto();
    mamPintarAvisosPush();
    await recargarEventosMinutoAMinuto();
    document.getElementById("panelMinutoAMinuto").classList.add("mam-abierto");
    document.body.style.overflow = "hidden";
    iniciarTickCronometro();
    try { sessionStorage.setItem(MAM_STORAGE_KEY, String(resultadoId)); } catch {}
  } catch (err) {
    EOF.toast("Error abriendo el panel: " + err.message, "error");
    salirDelModoStandaloneSiFalla();
    // Si el partido guardado ya no se puede abrir (borrado, finalizado,
    // permisos cambiados...), se limpia para no quedar reintentando
    // abrirlo en cada recarga.
    try { sessionStorage.removeItem(MAM_STORAGE_KEY); } catch {}
  }
}

function cerrarPanelMinutoAMinuto() {
  // Lo primero de todo, pase lo que pase después: quitar la clase que
  // mantiene el panel visible Y vaciar su contenido. Esto último es
  // crítico: .mam-overlay tiene position:fixed;inset:0 en su propia
  // clase CSS, así que si se dejaba dentro del DOM (aunque el
  // contenedor padre perdiera "mam-abierto") seguía cubriendo TODA la
  // pantalla y bloqueando cualquier clic posterior, incluida la propia
  // cruz la siguiente vez que se abriera el panel. Vaciar el innerHTML
  // elimina ese overlay fantasma por completo.
  const panel = document.getElementById("panelMinutoAMinuto");
  panel?.classList.remove("mam-abierto");
  if (panel) panel.innerHTML = "";
  document.body.style.overflow = "";
  try { sessionStorage.removeItem(MAM_STORAGE_KEY); } catch {}
  try {
    // Si el modal rápido de evento (gol/tarjeta/cambio) estaba abierto
    // por encima, se limpia también (aunque al vaciar el innerHTML de
    // arriba ya desaparece con todo lo demás).
    mamCerrarFormularioEvento();
    if (MAM_TICK_INTERVAL) clearInterval(MAM_TICK_INTERVAL);
    MAM_TICK_INTERVAL = null;
    if (MAM_SYNC_INTERVAL) clearInterval(MAM_SYNC_INTERVAL);
    MAM_SYNC_INTERVAL = null;
    document.removeEventListener("visibilitychange", mamAlCambiarVisibilidad);
    MAM_RESULTADO = null;
    MAM_EVENTOS = [];
    // Si se llegó aquí como página independiente (panel.html?minuto_a_minuto=
    // ...), no tiene sentido dejar el dashboard completo oculto detrás
    // (ver body.mam-standalone en admin.css): se vuelve al panel normal,
    // ya en la pestaña de Resultados y con su listado recién cargado, en
    // vez de dejar una pantalla en blanco.
    if (document.body.classList.contains("mam-standalone")) {
      document.body.classList.remove("mam-standalone");
      const historyUrl = new URL(location.href);
      historyUrl.searchParams.delete("minuto_a_minuto");
      history.replaceState(null, "", historyUrl.pathname + historyUrl.search);
      document.querySelector('.tabs button[data-tab="resultados"]')?.click();
      return;
    }
    // Refresca la tabla de resultados de fondo para reflejar el marcador y
    // el estado (en juego/finalizado) que se hayan podido cambiar.
    if (document.getElementById("subpanel-listaResultados")?.classList.contains("activo")) {
      cargaListaResultados();
    }
  } catch (err) {
    console.error("cerrarPanelMinutoAMinuto: error en la limpieza (el panel ya se ha cerrado igualmente):", err);
  }
}

// ---------- Cronómetro ----------
// El minuto "en vivo" se calcula en el propio navegador a partir de
// inicio_cronometro_at (instante UTC en que se pulsó "Iniciar partido"),
// para no tener que preguntar al servidor cada segundo. Si el cronómetro
// está pausado (descanso o final), se queda fijo en
// cronometro_pausado_en.
// ---------- Tiempo añadido anunciado ----------
// El redactor puede anunciar el añadido en cuanto lo da el árbitro (botón
// "Tiempo añadido"): se guarda en results.anadido_minutos / anadido_parte, la
// web pública lo enseña y el cron para el reloj solo al terminar ese añadido
// (descanso en 45+N, final en 90+N).
function mamAnadidoAnunciado(parte) {
  const r = MAM_RESULTADO;
  if (!r) return 0;
  const n = Number(r.anadido_minutos);
  if (!Number.isInteger(n) || n <= 0 || n > 15) return 0;
  // Un añadido de la 1ª parte deja de valer en cuanto empieza la 2ª (evento fin_descanso):
  // si el panel aún guarda el dato viejo, no debe frenar el reloj en 45+N ni enseñar el "+N".
  if (parte === 1 && Array.isArray(MAM_EVENTOS) && MAM_EVENTOS.some((ev) => ev.tipo === "fin_descanso")) return 0;
  return Number(r.anadido_parte) === parte ? n : 0;
}

// Minuto del reloj en el que termina el añadido anunciado (45+N o 90+N), o
// null si no hay ninguno que aplique a la parte que se está jugando. El cron
// para el reloj en ese minuto como mucho con un minuto de retraso; mientras
// tanto el reloj no pasa de aquí, para que nadie vea un "45+4" con "+3".
function mamParteDelAnadido() {
  // La parte a la que pertenece el añadido sale del PROPIO añadido anunciado
  // (results.anadido_parte), que es lo que usa el servidor para pararlo. Antes
  // se deducía de los eventos cargados (descanso / fin_descanso): si el panel
  // no los tenía (p. ej. el descanso se registró sin evento, o el partido se
  // abrió ya empezada la 2ª parte), el límite salía null y el reloj nunca se
  // paraba por su cuenta.
  const parte = Number(MAM_RESULTADO?.anadido_parte);
  return parte === 1 || parte === 2 ? parte : (mamEnSegundaParte() ? 2 : 1);
}

// "Seguir jugando": el redactor ha decidido que el reloj siga pasado el añadido
// anunciado SIN cambiar la cifra (+6 se queda en +6). Con eso puesto no hay tope
// ni cierre automático: el descanso / el final los pita él a mano.
function mamSigueTrasAnadido() {
  const r = MAM_RESULTADO;
  return !!(r && Number(r.anadido_seguir) === 1 && mamAnadidoAnunciado(mamParteDelAnadido()) > 0);
}

function mamLimiteAnadido() {
  const parte = mamParteDelAnadido();
  const n = mamAnadidoAnunciado(parte);
  if (n > 0 && mamSigueTrasAnadido()) return null;
  return n > 0 ? (parte === 2 ? 90 : 45) + n : null;
}

// Minuto del reloj SIN el tope del añadido anunciado (lo que marcaría el
// servidor si nadie lo parase). Sirve para detectar que el añadido se ha
// agotado y avisar al servidor al instante (ver mamComprobarFinAnadido).
function mamMinutoBruto() {
  const r = MAM_RESULTADO;
  if (!r) return 0;
  if (r.cronometro_pausado_en !== null && r.cronometro_pausado_en !== undefined) {
    return r.cronometro_pausado_en;
  }
  if (!r.inicio_cronometro_at) return 0;
  const inicio = mamInicioCronometroMs();
  if (inicio === null) return 0;
  // Si se ha corregido a mano el minuto mientras el cronómetro estaba
  // corriendo (ver mamEditarMinuto/ajustar_minuto en el backend), el
  // desplazamiento queda guardado en ajuste_cronometro_minutos y hay
  // que sumarlo aquí; si no, el reloj seguía mostrando el minuto de
  // antes de la corrección hasta que se reiniciaba el cronómetro.
  const ajuste = Number.isInteger(r.ajuste_cronometro_minutos) ? r.ajuste_cronometro_minutos : 0;
  return Math.max(0, Math.floor((Date.now() - inicio) / 60000) + ajuste);
}

// Instante (ms) en que arrancó el cronómetro, o null si falta o no se puede
// leer. Lo usan el minuto del reloj y la cuenta atrás del fin del añadido.
function mamInicioCronometroMs() {
  const r = MAM_RESULTADO;
  if (!r || !r.inicio_cronometro_at) return null;
  // Normaliza el formato antes de parsear: el backend manda
  // "YYYY-MM-DD HH:MM:SS" (sin T ni Z), pero por robustez aceptamos
  // también variantes que ya traigan "T" y/o zona horaria, en vez de
  // limitarnos a un único patrón y devolver silenciosamente 0 si no
  // encaja exactamente (que es lo que hacía que el reloj se quedase
  // pillado en el minuto 0 sin ningún aviso de error).
  let raw = String(r.inicio_cronometro_at).trim();
  if (!/[zZ]|[+-]\d\d:?\d\d$/.test(raw)) {
    raw = raw.includes("T") ? raw + "Z" : raw.replace(" ", "T") + "Z";
  }
  const inicio = new Date(raw).getTime();
  if (isNaN(inicio)) {
    console.error("minutoEnVivo: no se ha podido parsear inicio_cronometro_at =", r.inicio_cronometro_at);
    return null;
  }
  return inicio;
}

// Margen (en minutos) que da el servidor tras agotarse el añadido anunciado
// antes de poner solo el descanso / el final. Debe coincidir con
// MINUTOS_GRACIA_FIN_ANADIDO del worker. Durante ese minuto el panel enseña el
// aviso con cuenta atrás (mamGestionarFinAnadido).
const MAM_GRACIA_FIN_ANADIDO_MIN = 1;

// Milisegundos que faltan para que el servidor cierre el añadido (el reloj
// real llega a límite + margen), o null si no hay añadido que cerrar. Sale del
// propio reloj y no de un temporizador local: si se recarga la página dentro
// del margen, el aviso reaparece con el tiempo que de verdad queda.
function mamMsParaCierreAnadido() {
  const r = MAM_RESULTADO;
  const limite = mamLimiteAnadido();
  const inicio = mamInicioCronometroMs();
  if (!r || limite === null || inicio === null) return null;
  const ajuste = Number.isInteger(r.ajuste_cronometro_minutos) ? r.ajuste_cronometro_minutos : 0;
  return inicio + (limite + MAM_GRACIA_FIN_ANADIDO_MIN - ajuste) * 60000 - Date.now();
}

function minutoEnVivo() {
  const r = MAM_RESULTADO;
  if (!r) return 0;
  const minutos = mamMinutoBruto();
  if (r.cronometro_pausado_en !== null && r.cronometro_pausado_en !== undefined) return minutos;
  const limite = mamLimiteAnadido();
  return limite !== null ? Math.min(minutos, limite) : minutos;
}

// ---------- Fin automático del añadido ----------
// Al agotarse el añadido anunciado (45+N / 90+N) NO se cierra al instante: el
// panel abre un aviso con cuenta atrás de 1 minuto (mamGestionarFinAnadido) en
// el que el redactor puede seguir jugando (+1') o pitar ya. Si no hace nada,
// al acabar la cuenta se avisa al servidor (acción "cerrar_anadido", que
// vuelve a comprobar el reloj real y es idempotente, igual que el cron, y que
// también espera ese margen) y se repinta todo al momento. El servidor (cron)
// pasa solo una vez por minuto y el panel solo se entera cada 15 s, así que no
// se espera a ellos. Si el aviso falla (red) se reintenta cada 3 s; el cron
// sigue siendo la red de seguridad.
let MAM_CIERRE_ANADIDO_EN_CURSO = false;
let MAM_CIERRE_ANADIDO_ULTIMO = 0;
let MAM_CIERRE_ANADIDO_ERROR_AVISADO = "";
// Pausa entre reintentos. Corta (3 s) porque el reloj del navegador puede ir
// unos segundos por delante del del servidor: el servidor responde "todavía no"
// y basta con volver a preguntar enseguida, no esperar 8 s.
const MAM_CIERRE_ANADIDO_REINTENTO_MS = 3000;

function mamAnadidoAgotado() {
  const r = MAM_RESULTADO;
  if (!r || r.estado !== "en_juego" || !r.inicio_cronometro_at) return false;
  if (r.cronometro_pausado_en !== null && r.cronometro_pausado_en !== undefined) return false;
  const limite = mamLimiteAnadido();
  return limite !== null && mamMinutoBruto() >= limite;
}

async function mamComprobarFinAnadido(forzar) {
  if (MAM_CIERRE_ANADIDO_EN_CURSO || !mamAnadidoAgotado()) return;
  if (Date.now() - MAM_CIERRE_ANADIDO_ULTIMO < MAM_CIERRE_ANADIDO_REINTENTO_MS) return;
  MAM_CIERRE_ANADIDO_ULTIMO = Date.now();
  MAM_CIERRE_ANADIDO_EN_CURSO = true;
  const id = MAM_RESULTADO.id;
  const parte = mamParteDelAnadido();
  const n = mamAnadidoAnunciado(parte);
  try {
    const { resultado } = await apiFetch(`/api/results/${id}/cronometro`, { method: "POST", body: JSON.stringify(forzar ? { accion: "cerrar_anadido", forzar: true } : { accion: "cerrar_anadido" }) });
    if (!MAM_RESULTADO || MAM_RESULTADO.id !== id) return;
    if (resultado) MAM_RESULTADO = resultado;
    await recargarResultadoYEventos();
    if (!MAM_RESULTADO || MAM_RESULTADO.id !== id) return;
    MAM_CIERRE_ANADIDO_ERROR_AVISADO = "";
    renderBotoneraMinutoAMinuto();
    renderTimelineMinutoAMinuto();
    actualizarRelojEnPantalla();
    const parado = MAM_RESULTADO.estado === "finalizado" || (MAM_RESULTADO.cronometro_pausado_en !== null && MAM_RESULTADO.cronometro_pausado_en !== undefined);
    if (parado) {
      EOF.toast(parte === 1
        ? `Fin del añadido: descanso puesto automáticamente en el 45+${n}'`
        : `Fin del añadido: partido finalizado automáticamente en el 90+${n}'`, "exito");
    }
  } catch (err) {
    // Antes este fallo se tragaba en silencio y el reloj se quedaba clavado en
    // el límite sin que nadie supiera por qué (sin permiso, fuera del día del
    // partido, API caída...). Se avisa UNA vez por motivo y se sigue
    // reintentando; el cron del servidor sigue de respaldo.
    const motivo = err?.message || "error de red";
    if (motivo !== MAM_CIERRE_ANADIDO_ERROR_AVISADO) {
      MAM_CIERRE_ANADIDO_ERROR_AVISADO = motivo;
      EOF.toast(`No se ha podido parar el reloj al acabar el añadido: ${motivo}. Se reintenta; si no, pita el ${parte === 1 ? "descanso" : "final"} a mano.`, "error");
    }
  }
  finally { MAM_CIERRE_ANADIDO_EN_CURSO = false; }
}

// ---------- Aviso de fin de añadido (modal con cuenta atrás) ----------
// Se llama cada segundo desde actualizarRelojEnPantalla. Mientras el añadido
// está agotado y queda margen, enseña el modal con los segundos que faltan; al
// llegar a 0 (o si se pidió "Pitar ya") cierra la parte llamando al servidor;
// y si el añadido deja de estar agotado (se prolongó, se pitó a mano, otro
// panel lo cerró...) lo esconde.
let MAM_FIN_ANADIDO_PROLONGANDO = false;
let MAM_FIN_ANADIDO_FORZADO = false;

function mamGestionarFinAnadido(agotado) {
  if (!agotado) {
    MAM_FIN_ANADIDO_FORZADO = false;
    mamCerrarAvisoFinAnadido();
    return;
  }
  if (MAM_FIN_ANADIDO_PROLONGANDO) return;
  const resto = mamMsParaCierreAnadido();
  if (MAM_FIN_ANADIDO_FORZADO || resto === null || resto <= 0) {
    mamCerrarAvisoFinAnadido();
    mamComprobarFinAnadido(MAM_FIN_ANADIDO_FORZADO);
    return;
  }
  mamPintarAvisoFinAnadido(resto);
}

function mamCerrarAvisoFinAnadido() {
  document.getElementById("mamModalFinAnadido")?.classList.remove("mam-abierto");
}

function mamPintarAvisoFinAnadido(resto) {
  const modal = document.getElementById("mamModalFinAnadido");
  if (!modal) return;
  const parte = mamParteDelAnadido();
  const n = mamAnadidoAnunciado(parte);
  const base = parte === 2 ? 90 : 45;
  const total = MAM_GRACIA_FIN_ANADIDO_MIN * 60000;
  const seg = Math.max(0, Math.ceil(Math.min(resto, total) / 1000));
  const poner = (id, txt) => { const el = document.getElementById(id); if (el && el.textContent !== txt) el.textContent = txt; };
  const que = parte === 1 ? "el descanso" : "el final del partido";
  poner("mamFinParte", `${parte}ª parte`);
  poner("mamFinSub", `Se han cumplido los ${base}+${n}' de añadido`);
  poner("mamFinCuenta", `${Math.floor(seg / 60)}:${String(seg % 60).padStart(2, "0")}`);
  poner("mamFinSeguir", "Seguir jugando");
  poner("mamFinCerrar", parte === 1 ? "Pitar descanso ya" : "Pitar final ya");
  const info = document.getElementById("mamFinInfo");
  const html = `<span class="mam-an-info-icono">⏱</span><span>Si no haces nada, ${que} se pondrá solo en el <b>${base}+${n}'</b> al acabar la cuenta atrás. ¿Sigue el juego? Pulsa <b>Seguir jugando</b>: el reloj continúa, el añadido anunciado se queda en <b>+${n}'</b> y ${parte === 1 ? "el descanso" : "el final"} lo pitas tú.</span>`;
  if (info && info.dataset.html !== html) { info.innerHTML = html; info.dataset.html = html; }
  const barra = document.getElementById("mamFinBarra");
  if (barra) barra.style.width = `${Math.max(0, Math.min(100, (resto / total) * 100))}%`;
  document.getElementById("mamFinCuenta")?.classList.toggle("mam-fin-urgente", seg <= 10);
  if (!modal.classList.contains("mam-abierto")) {
    modal.classList.add("mam-abierto");
    // El foco va al botón principal, salvo que el redactor esté escribiendo
    // (un evento, un nombre...): así una pulsación de espacio o intro no
    // activa "Seguir jugando" sin querer.
    const activo = document.activeElement;
    const escribiendo = activo && /^(INPUT|TEXTAREA|SELECT)$/.test(activo.tagName);
    if (!escribiendo) setTimeout(() => document.getElementById("mamFinSeguir")?.focus({ preventScroll: true }), 60);
  }
}

// "Seguir jugando": el reloj sigue corriendo y el añadido anunciado NO cambia
// (+6 se queda en +6). No vuelve a salir el aviso ni se cierra solo: el
// descanso / el final se pitan a mano.
async function mamProlongarAnadido() {
  if (!MAM_RESULTADO || MAM_FIN_ANADIDO_PROLONGANDO) return;
  const id = MAM_RESULTADO.id;
  MAM_FIN_ANADIDO_PROLONGANDO = true;
  const boton = document.getElementById("mamFinSeguir");
  if (boton) boton.disabled = true;
  try {
    const { resultado } = await apiFetch(`/api/results/${id}/cronometro`, { method: "POST", body: JSON.stringify({ accion: "prolongar_anadido" }) });
    if (!MAM_RESULTADO || MAM_RESULTADO.id !== id) return;
    if (resultado) MAM_RESULTADO = resultado;
    mamCerrarAvisoFinAnadido();
    await recargarResultadoYEventos();
    if (!MAM_RESULTADO || MAM_RESULTADO.id !== id) return;
    renderBotoneraMinutoAMinuto();
    renderTimelineMinutoAMinuto();
    actualizarRelojEnPantalla();
    const parte = mamParteDelAnadido();
    EOF.toast(`El reloj sigue corriendo. El añadido anunciado se queda en +${mamAnadidoAnunciado(parte)}'; pita tú ${parte === 1 ? "el descanso" : "el final"}.`, "exito");
  } catch (err) {
    mamCerrarAvisoFinAnadido();
    EOF.toast("No se ha podido seguir: " + (err?.message || "error de red"), "error");
    // Puede que el servidor ya lo haya cerrado: se pone el panel al día.
    try {
      await recargarResultadoYEventos();
      renderBotoneraMinutoAMinuto();
      renderTimelineMinutoAMinuto();
      actualizarRelojEnPantalla();
    } catch { /* se reintenta en el siguiente sondeo */ }
  } finally {
    MAM_FIN_ANADIDO_PROLONGANDO = false;
    if (boton) boton.disabled = false;
  }
}

// "Pitar ya": cierra la parte sin esperar a que acabe la cuenta atrás.
function mamCerrarAnadidoAhora() {
  MAM_FIN_ANADIDO_FORZADO = true;
  mamCerrarAvisoFinAnadido();
  mamComprobarFinAnadido(true);
}

// Los navegadores limitan (throttle) los setInterval de las pestañas en
// segundo plano —normalmente a 1 vez por minuto, o incluso los pausan
// del todo—, para ahorrar batería/CPU. El cálculo de minutoEnVivo() en
// sí siempre es correcto porque se basa en Date.now() y no en contar
// ticks, así que el cronómetro real nunca se "para"; lo que sí ocurre es
// que la pantalla deja de refrescarse mientras la pestaña está en
// segundo plano, dando la sensación de que el minutero se ha quedado
// congelado. Para evitarlo: además del intervalo normal, escuchamos
// "visibilitychange" para repintar inmediatamente en cuanto la pestaña
// vuelve a primer plano (sin esperar al siguiente tick, que podría
// tardar hasta un minuto), y usamos requestAnimationFrame como apoyo
// para refrescar tan pronto el navegador vuelva a pintar con fluidez.
function iniciarTickCronometro() {
  if (MAM_TICK_INTERVAL) clearInterval(MAM_TICK_INTERVAL);
  actualizarRelojEnPantalla();
  MAM_TICK_INTERVAL = setInterval(actualizarRelojEnPantalla, 1000);
  if (MAM_SYNC_INTERVAL) clearInterval(MAM_SYNC_INTERVAL);
  MAM_SYNC_INTERVAL = setInterval(mamSincronizarConServidor, 15000);
  document.addEventListener("visibilitychange", mamAlCambiarVisibilidad);
}

// El panel carga el partido UNA vez al abrirse y luego solo lo vuelve a
// pedir cuando el propio redactor registra un evento. Pero el servidor
// también cambia el estado por su cuenta: el cron pone el descanso solo
// al llegar al 45' (pausa el cronómetro) y, a los 15 minutos, reanuda la
// 2ª parte solo (arranca el cronómetro y añade "Comienza la 2ª parte").
// Sin esta comprobación, el panel se quedaba con el estado viejo: el reloj
// seguía corriendo durante el descanso automático y, al reanudarse el
// partido en el servidor, el panel seguía enseñando "Comienza la 2ª parte"
// y el reloj desfasado (parecía que el partido no se reanudaba solo).
// Cada 15 s (igual que la página pública de minuto a minuto) se pide el
// resultado y, solo si ha cambiado algo del cronómetro o del estado, se
// recarga todo y se repinta la botonera.
async function mamSincronizarConServidor() {
  if (!MAM_RESULTADO || MAM_SYNC_EN_CURSO) return;
  const id = MAM_RESULTADO.id;
  MAM_SYNC_EN_CURSO = true;
  try {
    const { resultado } = await apiFetch(`/api/results/${id}`);
    if (!resultado || !MAM_RESULTADO || MAM_RESULTADO.id !== id) return;
    const campos = ["cronometro_pausado_en", "inicio_cronometro_at", "ajuste_cronometro_minutos", "estado", "anadido_minutos", "anadido_parte", "anadido_seguir"];
    const cambio = campos.some((k) => (MAM_RESULTADO[k] ?? null) !== (resultado[k] ?? null));
    if (!cambio) return;
    await recargarResultadoYEventos();
    if (!MAM_RESULTADO || MAM_RESULTADO.id !== id) return;
    renderBotoneraMinutoAMinuto();
    actualizarRelojEnPantalla();
  } catch { /* fallo de red puntual: se reintenta en el siguiente ciclo */ }
  finally { MAM_SYNC_EN_CURSO = false; }
}

function mamAlCambiarVisibilidad() {
  if (document.visibilityState === "visible" && MAM_TICK_INTERVAL) {
    // Repinta al instante (no hace falta esperar al siguiente tick del
    // setInterval) y reinicia el intervalo para que vuelva a marcar cada
    // segundo con normalidad ahora que la pestaña está en primer plano.
    actualizarRelojEnPantalla();
    clearInterval(MAM_TICK_INTERVAL);
    MAM_TICK_INTERVAL = setInterval(actualizarRelojEnPantalla, 1000);
    // Al volver a la pestaña, ponerse al día al instante con el servidor
    // (puede haber habido descanso/reanudación automáticos mientras tanto).
    mamSincronizarConServidor();
  }
}

const MAM_MINUTO_DESCANSO_DISPONIBLE = 40;

// ¿Va ya la 2ª parte? Sí en cuanto existe el evento "Comienza la 2ª parte"
// (fin_descanso). Durante el descanso el reloj sigue siendo el de la 1ª.
function mamEnSegundaParte() {
  if (MAM_EVENTOS.some((ev) => ev.tipo === "fin_descanso")) return true;
  // Añadido anunciado para la 2ª parte: solo se puede anunciar en ella.
  if (MAM_RESULTADO && mamAnadidoAnunciado(2) > 0) return true;
  // Descanso automatico: el cron reanuda la 2a parte solo. Si el panel aun no
  // ha recargado el evento "fin_descanso" pero ya hubo descanso y el reloj
  // corre de nuevo, es la 2a parte (46', 47'...), no un 45+1', 45+2'.
  // Durante el propio descanso el reloj esta parado, asi que no entra aqui.
  const r = MAM_RESULTADO;
  const corriendo = !!(r && r.inicio_cronometro_at && (r.cronometro_pausado_en === null || r.cronometro_pausado_en === undefined));
  return corriendo && MAM_EVENTOS.some((ev) => ev.tipo === "descanso");
}

// Minuto del reloj en texto: 93 => "90+3'", 47 en la 1ª => "45+2'".
function mamTextoMinutoReloj(minuto) {
  const d = dividirMinutoConAñadido(minuto, null, mamEnSegundaParte());
  const texto = d.minutoExtra ? `${d.minuto}+${d.minutoExtra}'` : `${d.minuto}'`;
  // Con añadido anunciado se ve también la cifra: "45+1' (+3)".
  const anunciado = mamAnadidoAnunciado(mamEnSegundaParte() ? 2 : 1);
  return anunciado > 0 ? `${texto} (+${anunciado})` : texto;
}

// Reloj de la cabecera: minuto grande (45) con el añadido jugado como
// superíndice (+1) y, aparte, una pastilla con el añadido anunciado (+3).
// El punto de la izquierda late solo mientras el reloj corre.
function mamHtmlReloj(minuto, corriendo) {
  const d = dividirMinutoConAñadido(minuto, null, mamEnSegundaParte());
  const anunciado = mamAnadidoAnunciado(mamParteDelAnadido());
  return `${corriendo ? '<span class="mam-reloj-punto" aria-hidden="true"></span>' : '<span class="mam-reloj-pausa" aria-hidden="true">❚❚</span>'}`
    + `<span class="mam-reloj-min">${d.minuto}${d.minutoExtra ? `<sup>+${d.minutoExtra}</sup>` : ""}<small>'</small></span>`
    + (anunciado > 0 ? `<span class="mam-reloj-anadido" title="Añadido anunciado">+${anunciado}</span>` : "");
}

// Etiqueta de fase y barra del añadido que acompañan al reloj.
function mamActualizarCajaReloj({ corriendo, anulado, finalizado, previa }) {
  const parte = document.getElementById("mamRelojParte");
  const barra = document.getElementById("mamRelojBarra");
  if (parte) {
    let txt = "";
    if (!anulado && !finalizado && !previa) {
      if (corriendo) txt = mamEnSegundaParte() ? "2ª parte" : "1ª parte";
      else {
        const ultima = [...MAM_EVENTOS].reverse().find((ev) => ["descanso", "fin_descanso", "pausa_hidratacion", "fin_pausa_hidratacion"].includes(ev.tipo));
        txt = ultima?.tipo === "pausa_hidratacion" ? "Pausa de hidratación" : ultima?.tipo === "descanso" ? "Descanso" : "Reloj parado";
      }
    }
    if (parte.textContent !== txt) parte.textContent = txt;
  }
  if (barra) {
    const n = corriendo ? mamAnadidoAnunciado(mamParteDelAnadido()) : 0;
    barra.hidden = !n;
    if (n) barra.firstElementChild.style.width = `${mamPorcentajeAnadido(mamParteDelAnadido(), n)}%`;
  }
}

function actualizarRelojEnPantalla() {
  const el = document.getElementById("mamReloj");
  if (!el || !MAM_RESULTADO) return;
  const corriendo = MAM_RESULTADO.inicio_cronometro_at && (MAM_RESULTADO.cronometro_pausado_en === null || MAM_RESULTADO.cronometro_pausado_en === undefined);
  const minuto = minutoEnVivo();
  // Antes de empezar y una vez terminado, el reloj deja de enseñar un
  // "0'" o un minuto congelado sin contexto y dice en qué punto está el
  // partido (Por jugar / Retrasado / Final / Anulado), con su propio
  // estilo en CSS (mam-reloj-previa / -final / -anulado).
  const anulado = MAM_RESULTADO.estado === "anulado";
  const finalizado = !anulado && (MAM_RESULTADO.estado === "finalizado" || MAM_EVENTOS.some((ev) => ev.tipo === "fin_partido"));
  const previa = !anulado && !finalizado && !MAM_RESULTADO.inicio_cronometro_at;
  if (anulado || finalizado || previa) {
    el.textContent = anulado ? "Anulado" : finalizado ? "Final" : (MAM_RESULTADO.estado === "retrasado" ? "Retrasado" : "Por jugar");
  } else {
    const html = mamHtmlReloj(minuto, Boolean(corriendo));
    if (el.dataset.html !== html) { el.innerHTML = html; el.dataset.html = html; }
  }
  if (anulado || finalizado || previa) delete el.dataset.html;
  mamActualizarCajaReloj({ corriendo: Boolean(corriendo), anulado, finalizado, previa });
  el.classList.toggle("mam-reloj-previa", previa);
  el.classList.toggle("mam-reloj-final", finalizado);
  el.classList.toggle("mam-reloj-anulado", anulado);
  const agotado = Boolean(corriendo) && !finalizado && !anulado && mamAnadidoAgotado();
  el.classList.toggle("mam-reloj-corriendo", Boolean(corriendo) && !finalizado && !anulado && !agotado);
  el.classList.toggle("mam-reloj-agotado", agotado);
  mamGestionarFinAnadido(agotado);
  mamActualizarEventoAnadido();
  // El botón de "Descanso" pasa de deshabilitado a habilitado justo al
  // llegar al minuto 40, sin esperar a que se repinte la botonera por
  // otro motivo (p.ej. al registrar un evento).
  const btnDescanso = document.querySelector(".mam-boton-descanso");
  if (btnDescanso && corriendo) {
    const yaDisponible = minuto >= MAM_MINUTO_DESCANSO_DISPONIBLE;
    if (yaDisponible === btnDescanso.disabled) renderBotoneraMinutoAMinuto();
  }
  const btnAnadido = document.querySelector(".mam-boton-anadido");
  if (btnAnadido && corriendo && btnAnadido.disabled === mamPuedeAnunciarAnadido()) renderBotoneraMinutoAMinuto();
}

async function mamIniciarPartido() {
  try {
    // Si el cron ya había arrancado el partido solo al llegar su hora
    // (inicio_cronometro_at ya venía relleno), no hace falta volver a
    // registrar el evento "Comienza el partido": ya existe. El backend
    // también está protegido contra el duplicado (ver POST /eventos),
    // pero se evita aquí además la llamada de red innecesaria.
    const yaEstabaEnMarcha = Boolean(MAM_RESULTADO?.inicio_cronometro_at);
    const { resultado } = await apiFetch(`/api/results/${MAM_RESULTADO.id}/cronometro`, { method: "POST", body: JSON.stringify({ accion: "iniciar" }) });
    if (resultado) MAM_RESULTADO = resultado;
    if (!yaEstabaEnMarcha) {
      await registrarEventoMinutoAMinuto("inicio_partido", null, { minutoForzado: 0 });
    } else {
      await recargarResultadoYEventos();
      renderBotoneraMinutoAMinuto();
    }
    actualizarCabeceraMinutoAMinuto();
  } catch (err) {
    EOF.toast("Error: " + err.message, "error");
  }
}

// Devuelven true/false según si la llamada al backend ha tenido éxito,
// para que quien las llama (mamPitarDescanso, mamComenzarSegundaParte,
// mamPitarFinal) pueda abortar y no registrar un evento "descanso" /
// "fin_descanso" / "fin_partido" si el cronómetro no se ha podido
// pausar o reanudar de verdad en el servidor (si no, el panel y la
// base de datos quedarían desincronizados: el evento se vería en el
// timeline pero el cronómetro seguiría corriendo, o viceversa).
async function mamPausarCronometro(minuto) {
  // Defensa: si el panel se ha cerrado (MAM_RESULTADO a null) entre que
  // se pulsó el botón y que se ejecuta esto (p.ej. tras esperar a un
  // EOF.confirmar()), no tiene sentido seguir ni tiene sentido el error
  // técnico "Cannot read properties of null" en el toast.
  if (!MAM_RESULTADO) {
    EOF.toast("El panel de Minuto a Minuto se ha cerrado. Ábrelo de nuevo para continuar.", "error");
    return false;
  }
  try {
    const { resultado } = await apiFetch(`/api/results/${MAM_RESULTADO.id}/cronometro`, { method: "POST", body: JSON.stringify({ accion: "pausar", minuto }) });
    if (resultado) MAM_RESULTADO = resultado;
    actualizarRelojEnPantalla();
    return true;
  } catch (err) {
    EOF.toast("Error al pausar el cronómetro: " + err.message, "error");
    return false;
  }
}

// "Reanudar" (p.ej. tras el descanso) retoma el cronómetro desde el
// minuto en que estaba pausado, en vez de reiniciar a 0: se le pasa al
// backend cuántos minutos ya jugados hay que respetar.
async function mamReanudarCronometro(minutoInicial, segundaParte = false) {
  if (!MAM_RESULTADO) {
    EOF.toast("El panel de Minuto a Minuto se ha cerrado. Ábrelo de nuevo para continuar.", "error");
    return false;
  }
  try {
    const { resultado } = await apiFetch(`/api/results/${MAM_RESULTADO.id}/cronometro`, { method: "POST", body: JSON.stringify({ accion: "iniciar", minuto_inicial: minutoInicial, segunda_parte: segundaParte }) });
    if (resultado) MAM_RESULTADO = resultado;
    actualizarRelojEnPantalla();
    return true;
  } catch (err) {
    EOF.toast("Error al reanudar el cronómetro: " + err.message, "error");
    return false;
  }
}

// Permite corregir a mano el minuto que marca el cronómetro AHORA MISMO
// (no el minuto de un evento concreto, que ya era editable en su propio
// mini-formulario). Útil si el reloj se ha desviado de la realidad del
// partido. Se pide confirmación con el minuto actual precargado.
async function mamEditarMinuto() {
  if (!MAM_RESULTADO) return;
  if (!MAM_RESULTADO.inicio_cronometro_at) {
    return EOF.toast("El cronómetro todavía no se ha iniciado.", "error");
  }
  const actual = minutoEnVivo();
  let texto;
  if (window.EOFModalesPartido) {
    const dato = await EOFModalesPartido.pedirMinuto(MAM_RESULTADO, actual); // modal bonito (modales-partido.js)
    if (!dato) return; // cancelado
    texto = String(dato.minuto);
  } else {
    texto = await EOF.preguntar("Corregir el minuto del cronómetro a:", String(actual), { placeholder: "Ej. 23" });
    if (texto === null) return; // cancelado
  }
  const minuto = parseInt(texto, 10);
  if (isNaN(minuto) || minuto < 0 || minuto > 130) {
    return EOF.toast("El minuto debe ser un número entre 0 y 130.", "error");
  }
  try {
    const { resultado } = await apiFetch(`/api/results/${MAM_RESULTADO.id}/cronometro`, {
      method: "POST",
      // "referencia_at" es el instante (ISO) en que efectivamente
      // corre "minutoEnVivo()" pedido arriba, no el momento en que se
      // envía la petición: entre precargar el prompt y que el usuario
      // confirme (piensa el minuto, escribe, revisa...) pueden pasar
      // varios segundos, y sin esto el servidor recalculaba
      // "minutosTranscurridos" con la hora de llegada de la petición,
      // ya más tardía, restando de más el ajuste (el típico "-2" al
      // corregir). Al mandar el instante real de referencia, el
      // servidor calcula el desplazamiento sobre ESE momento exacto.
      body: JSON.stringify({ accion: "ajustar_minuto", minuto, referencia_at: new Date().toISOString() }),
    });
    if (resultado) MAM_RESULTADO = resultado;
    actualizarRelojEnPantalla();
    EOF.toast(`Minuto corregido a ${minuto}'`, "exito");
  } catch (err) {
    EOF.toast("Error al corregir el minuto: " + err.message, "error");
  }
}

// ---------- Pausa de hidratación ----------
// Reutiliza el mismo mecanismo que el descanso (pausar/reanudar el
// cronómetro), pero con su propio tipo de evento para distinguirla en
// el timeline de un descanso real. El minuto que se guarda es el minuto
// en vivo real (a diferencia del descanso, que siempre fuerza el 45,
// una pausa de hidratación puede pitarse en cualquier momento del
// partido).
async function mamPitarPausaHidratacion() {
  if (!MAM_RESULTADO) return;
  const minuto = minutoEnVivo();
  const ok = await mamPausarCronometro(minuto);
  if (!ok) return;
  await registrarEventoMinutoAMinuto("pausa_hidratacion", null, { minutoForzado: minuto });
  renderBotoneraMinutoAMinuto();
}

async function mamReanudarTrasHidratacion() {
  const minutoPausado = MAM_RESULTADO.cronometro_pausado_en ?? minutoEnVivo();
  const ok = await mamReanudarCronometro(minutoPausado);
  if (!ok) return;
  await registrarEventoMinutoAMinuto("fin_pausa_hidratacion", null, { minutoForzado: minutoPausado });
  renderBotoneraMinutoAMinuto();
}

// ---------- Partido retrasado / anulado ----------
// "Retrasado": pide la nueva hora y la manda junto con el evento; el
// backend cambia el estado a "retrasado" (el cronómetro NO arranca:
// sigue "programado" a todos los efectos hasta la nueva hora, y el cron
// que arranca partidos por hora programada solo mira fecha_partido, así
// que si aquí se quisiera que arrancase solo a la nueva hora habría que
// editar el partido con esa fecha desde "Editar" — este botón dentro
// del panel MAM se limita a avisar/registrar el retraso).
async function mamMarcarRetrasado() {
  if (!MAM_RESULTADO) return;
  const actual = MAM_RESULTADO.fecha_partido ? MAM_RESULTADO.fecha_partido.slice(11, 16) : "";
  let nuevaHora;
  if (window.EOFModalesPartido) {
    const dato = await EOFModalesPartido.pedirHora(MAM_RESULTADO); // modal bonito (modales-partido.js)
    if (!dato) return; // cancelado
    nuevaHora = dato.hora;
  } else {
    nuevaHora = await EOF.preguntar("Nueva hora prevista de inicio (HH:MM):", actual, { placeholder: "Ej. 17:30" });
  }
  if (nuevaHora === null) return; // cancelado
  if (!/^\d{1,2}:\d{2}$/.test(nuevaHora.trim())) {
    return EOF.toast("Formato de hora no válido. Usa HH:MM (ej. 17:30).", "error");
  }
  const fecha = MAM_RESULTADO.fecha_partido ? MAM_RESULTADO.fecha_partido.slice(0, 10) : "";
  const fechaPartidoRetrasado = fecha ? `${fecha}T${nuevaHora.trim().padStart(5, "0")}` : null;
  try {
    await apiFetch(`/api/results/${MAM_RESULTADO.id}`, {
      method: "PUT",
      body: JSON.stringify({ ...cuerpoResultadoActualParaPut(), estado: "retrasado", fecha_partido_retrasado: fechaPartidoRetrasado }),
    });
    await registrarEventoMinutoAMinuto("partido_retrasado", null, { minutoForzado: 0 });
    if (MAM_RESULTADO) MAM_RESULTADO.estado = "retrasado";
    renderBotoneraMinutoAMinuto();
    EOF.toast(`Partido marcado como retrasado a las ${nuevaHora.trim()}`, "exito");
  } catch (err) {
    EOF.toast("Error: " + err.message, "error");
  }
}

async function mamMarcarAnulado() {
  if (!MAM_RESULTADO) return;
  const confirmadoAnular = window.EOFModalesPartido
    ? await EOFModalesPartido.confirmarAnular(MAM_RESULTADO) // modal bonito (modales-partido.js)
    : await EOF.confirmar("¿Anular este partido? Se marcará como \"Anulado\" y el cronómetro se detendrá.", { peligroso: true, textoConfirmar: "Anular" });
  if (!confirmadoAnular) return;
  const minuto = minutoEnVivo();
  try {
    await mamPausarCronometro(minuto);
    await registrarEventoMinutoAMinuto("partido_anulado", null, { minutoForzado: minuto });
    if (MAM_RESULTADO) MAM_RESULTADO.estado = "anulado";
    renderBotoneraMinutoAMinuto();
    EOF.toast("Partido marcado como anulado", "exito");
  } catch (err) {
    EOF.toast("Error: " + err.message, "error");
  }
}

// Reconstruye el cuerpo mínimo que espera PUT /api/results/:id a partir
// del resultado que ya tenemos en memoria, para no perder el resto de
// campos (equipos, competición...) al mandar solo el cambio de estado
// desde el panel MAM.
function cuerpoResultadoActualParaPut() {
  const r = MAM_RESULTADO;
  return {
    competicion: r.competicion, grupo: r.grupo, jornada: r.jornada,
    equipo_local: r.equipo_local, equipo_visitante: r.equipo_visitante,
    goles_local: r.goles_local, goles_visitante: r.goles_visitante,
    penaltis_local: r.penaltis_local, penaltis_visitante: r.penaltis_visitante,
    fecha_partido: r.fecha_partido, ubicacion: r.ubicacion,
    flashscore_url: r.flashscore_url,
    escudo_local_url: r.escudo_local_url, escudo_visitante_url: r.escudo_visitante_url,
  };
}

// ---------- Eventos ----------
async function recargarEventosMinutoAMinuto() {
  const cont = document.getElementById("mamTimeline");
  try {
    const { eventos = [] } = await apiFetch(`/api/results/${MAM_RESULTADO.id}/eventos`);
    MAM_EVENTOS = eventos;
    renderTimelineMinutoAMinuto();
    actualizarCabeceraMinutoAMinuto();
    if (document.getElementById("mamModalTanda")?.classList.contains("mam-abierto")) {
      renderTandaPenaltisMAM();
    }
  } catch (err) {
    if (cont) cont.innerHTML = `<p class="mam-sin-eventos">Error cargando eventos: ${err.message}</p>`;
  }
}

// Registra un evento con el minuto actual del cronómetro (o el forzado,
// para "inicio_partido" que siempre es el minuto 0). Tras guardarlo,
// recarga el marcador (el backend ya recalcula goles_local/visitante
// automáticamente si el tipo es "gol") y el timeline.
async function registrarEventoMinutoAMinuto(tipo, equipo, opciones = {}) {
  if (!MAM_RESULTADO) return;
  // 93' del reloj => minuto 90 + añadido 3 (no todo en el minuto). Si el
  // minuto lo ha tecleado el redactor (minutoManual) solo se parte lo que
  // pasa de 90; si viene del reloj, también la 1ª parte (47' => 45+2).
  const { minuto, minutoExtra } = dividirMinutoConAñadido(
    opciones.minutoForzado ?? minutoEnVivo(), opciones.minutoExtraForzado, opciones.minutoManual ? null : mamEnSegundaParte());
  const body = {
    tipo,
    equipo: MAM_TIPOS_SIN_EQUIPO.includes(tipo) ? "local" /* ignorado por el backend para estos tipos */ : equipo,
    minuto,
    minuto_extra: minutoExtra,
    jugador: opciones.jugador || null,
    jugador_sale: opciones.jugadorSale || null,
    jugador_asistencia: opciones.jugadorAsistencia || null,
    // Solo aplica a "gol_var": si el redactor marcó "Bajar 1 gol al
    // marcador", el backend resta un gol al equipo de este evento. Si
    // no, el gol anulado se registra en el timeline sin tocar el
    // marcador (porque nunca llegó a sumar).
    bajar_gol: opciones.bajarGol === true,
    var_motivo: opciones.varMotivo || null,
    var_decision: opciones.varDecision || null,
    motivo_tarjeta: MAM_TIPOS_TARJETA.includes(tipo) ? (opciones.motivoTarjeta || null) : null,
    // Solo para tipo "gol": el gol fue de penalti (ver mamAbrirPenalti).
    es_penalti: tipo === "gol" && opciones.esPenalti === true,
    // Permite forzar el desempate dentro de un mismo minuto/minuto_extra
    // (ver ORDER BY minuto, minuto_extra, orden en el backend). Se usa,
    // por ejemplo, para que "Comienza la 2ª parte" quede siempre después
    // de "Descanso" aunque ambos compartan el mismo "45+X'".
    orden: opciones.orden ?? 0,
  };
  try {
    await apiFetch(`/api/results/${MAM_RESULTADO.id}/eventos`, { method: "POST", body: JSON.stringify(body) });
    await recargarResultadoYEventos();
    renderBotoneraMinutoAMinuto();
    EOF.toast(`${mamEtiquetaTipo(tipo, opciones.esPenalti === true)} registrado (${minutoExtra ? `${minuto}+${minutoExtra}` : minuto}')`, "exito");
  } catch (err) {
    EOF.toast("Error registrando el evento: " + err.message, "error");
  }
}

async function recargarResultadoYEventos() {
  try {
    // Se pide el resultado directamente por id (en vez de buscarlo dentro
    // de la lista general con "?limit=200"): esa lista tiene su propio
    // orden/límite en el backend y, si el partido quedaba fuera, aquí se
    // silenciaba el fallo y el panel se quedaba con los datos ANTERIORES
    // en memoria (por ejemplo sin inicio_cronometro_at recién guardado),
    // así que el cronómetro no arrancaba a contar aunque el backend ya
    // tuviera el cronómetro corriendo.
    const { resultado } = await apiFetch(`/api/results/${MAM_RESULTADO.id}`);
    if (resultado) MAM_RESULTADO = resultado;
  } catch { /* si falla, seguimos con los datos que ya teníamos en memoria */ }
  mamPintarAvisosPush();
  await recargarEventosMinutoAMinuto();
}

// ---------- Interruptor de notificaciones push ----------
// results.avisos_push: 0 = este partido no manda notificaciones; NULL/1 = sí (por defecto).
// Lo respeta el servidor en TODOS los avisos del partido (goles, descanso, final, VAR,
// correcciones y añadido, también los automáticos), no solo los de este panel.
function mamAvisosPushActivos() {
  const v = MAM_RESULTADO ? MAM_RESULTADO.avisos_push : null;
  return !(v === 0 || v === "0" || v === false);
}

function mamPintarAvisosPush() {
  const input = document.getElementById("mamAvisosPush");
  if (!input || !MAM_RESULTADO) return;
  const on = mamAvisosPushActivos();
  input.checked = on;
  const sub = document.getElementById("mamAvisosPushSub");
  if (sub) sub.textContent = on ? "Se avisará a los suscriptores" : "Este partido no avisará a nadie";
  document.getElementById("mamPush")?.classList.toggle("mam-push-off", !on);
}

async function mamCambiarAvisosPush(input) {
  if (!MAM_RESULTADO) return;
  const activos = input.checked;
  input.disabled = true;
  try {
    await apiFetch(`/api/results/${MAM_RESULTADO.id}/avisos-push`, { method: "POST", body: JSON.stringify({ activos }) });
    MAM_RESULTADO.avisos_push = activos ? 1 : 0;
    mamPintarAvisosPush();
    EOF.toast(activos ? "Notificaciones push activadas para este partido" : "Notificaciones push desactivadas: no se avisará a los suscriptores", "exito");
  } catch (err) {
    input.checked = !activos;
    EOF.toast("No se pudo cambiar el aviso: " + err.message, "error");
  }
  input.disabled = false;
}

async function mamEliminarEvento(eventoId) {
  if (!(await EOF.confirmar("¿Eliminar este evento del minuto a minuto?", { peligroso: true, textoConfirmar: "Eliminar" }))) return;
  try {
    await apiFetch(`/api/results/${MAM_RESULTADO.id}/eventos/${eventoId}`, { method: "DELETE" });
    await recargarResultadoYEventos();
    renderBotoneraMinutoAMinuto();
  } catch (err) {
    EOF.toast("Error: " + err.message, "error");
  }
}

// ---------- Botones que necesitan un pequeño formulario (gol con
// jugador, tarjeta con jugador, cambio con quién entra/sale) ----------
// Id del evento que se está editando (null si el formulario se abrió
// para crear uno nuevo). Cuando hay un id, mamGuardarFormularioEvento
// hace PUT contra el evento existente en vez de crear uno nuevo, para
// poder corregir minuto/jugador/etc. de eventos que ya se registraron
// (por ejemplo si al pulsar el botón se picó algo mal), sin tener que
// borrar el evento y volver a crearlo desde cero.
let MAM_EVENTO_EDITANDO_ID = null;
// Orden original del evento que se está editando (0 si no se está
// editando ninguno o si el evento no lo llevaba). Se guarda aparte del
// formulario visible porque no tiene un input propio: solo se usa para
// que corregir un evento no le haga perder su posición de desempate
// dentro del mismo minuto (ver mamComenzarSegundaParte).
let MAM_EVENTO_EDITANDO_ORDEN = 0;

// Etiqueta de un tipo de evento. El gol de penalti es un "gol" con
// es_penalti = 1 (cuenta como cualquier otro gol en marcador y
// goleadores) pero se rotula aparte.
function mamEtiquetaTipo(tipo, esPenalti) {
  if (tipo === "gol" && esPenalti) return "Gol de penalti";
  return MAM_ETIQUETAS[tipo] || tipo;
}

// ---------- Penalti pitado ----------
// Botón "Penalti pitado" de cada equipo (el equipo es el que lo lanza):
// abre un modal con dos opciones grandes, Metido / Fallado, y al elegir
// una se abre el formulario de siempre (minuto + jugador) ya preparado:
//   · Metido  -> evento "gol" con es_penalti = 1 (suma al marcador).
//   · Fallado -> evento "penalti_fallado" (no toca el marcador).
// La tanda de penaltis de un partido eliminatorio es otra cosa y tiene
// su propio botón (mamAbrirTandaPenaltis).
let MAM_PENALTI_EQUIPO = null;

function mamAbrirPenalti(equipo) {
  if (!MAM_RESULTADO) return;
  MAM_PENALTI_EQUIPO = equipo;
  document.getElementById("mamPenaltiEquipo").textContent =
    equipo === "local" ? MAM_RESULTADO.equipo_local : MAM_RESULTADO.equipo_visitante;
  document.getElementById("mamModalPenalti").classList.add("mam-abierto");
}

function mamCerrarPenalti() {
  MAM_PENALTI_EQUIPO = null;
  document.getElementById("mamModalPenalti")?.classList.remove("mam-abierto");
}

function mamResolverPenalti(resultado) {
  const equipo = MAM_PENALTI_EQUIPO;
  mamCerrarPenalti();
  if (!equipo) return;
  if (resultado === "metido") mamAbrirFormularioEvento("gol", equipo, { penalti: true });
  else mamAbrirFormularioEvento("penalti_fallado", equipo);
}

// Casilla "Gol de penalti" del formulario (solo para tipo "gol"). La
// deja marcada o no según el origen (botón Penalti pitado / botón Gol /
// evento que se edita) y ajusta lo que depende de ella: un gol de
// penalti no lleva asistencia, y el jugador pasa a ser el lanzador.
function mamPrepararFilaPenalti(tipo, activo) {
  const fila = document.getElementById("mamFilaEsPenalti");
  const casilla = document.getElementById("mamFormEsPenalti");
  if (!fila || !casilla) return;
  fila.style.display = tipo === "gol" ? "flex" : "none";
  casilla.checked = tipo === "gol" && activo === true;
  mamActualizarFormPenalti();
}

function mamActualizarFormPenalti() {
  const tipo = document.getElementById("mamFormTipo").value;
  const esPenalti = tipo === "gol" && document.getElementById("mamFormEsPenalti").checked;
  const conAsistencia = (tipo === "gol" && !esPenalti) || tipo === "gol_var";
  document.getElementById("mamFilaAsistencia").style.display = conAsistencia ? "flex" : "none";
  if (!conAsistencia) document.getElementById("mamFormAsistencia").value = "";
  const labelJugador = document.getElementById("mamFormLabelJugador");
  if (labelJugador) {
    labelJugador.textContent = (esPenalti || tipo === "penalti_fallado") ? "Lanzador"
      : (tipo === "var" ? "Jugador implicado" : "Jugador");
  }
}

function mamAbrirFormularioEvento(tipo, equipo, opciones = {}) {
  MAM_EVENTO_EDITANDO_ID = null;
  MAM_EVENTO_EDITANDO_ORDEN = 0;
  const esCambio = tipo === "cambio";
  const esGol = tipo === "gol" || tipo === "gol_var" || tipo === "gol_pp";
  const esGolVar = tipo === "gol_var";
  const esGolPP = tipo === "gol_pp";
  // La asistencia solo tiene sentido para un gol a favor; en propia
  // puerta no hay asistencia posible.
  const esGolConAsistencia = tipo === "gol" || tipo === "gol_var";
  document.getElementById("mamFormTipo").value = tipo;
  document.getElementById("mamFormEquipo").value = equipo || "";
  document.getElementById("mamFormTitulo").textContent = `${mamEtiquetaTipo(tipo, opciones.penalti === true)}${equipo ? " — " + (equipo === "local" ? MAM_RESULTADO.equipo_local : MAM_RESULTADO.equipo_visitante) : ""}`;
  const minutoReloj = dividirMinutoConAñadido(minutoEnVivo(), null, mamEnSegundaParte());
  document.getElementById("mamFormMinuto").value = minutoReloj.minuto;
  document.getElementById("mamFormMinutoExtra").value = minutoReloj.minutoExtra ?? "";
  document.getElementById("mamFormDorsal").value = "";
  document.getElementById("mamFormJugador").value = "";
  document.getElementById("mamFormDorsalSale").value = "";
  document.getElementById("mamFormJugadorSale").value = "";
  document.getElementById("mamFormAsistencia").value = "";
  document.getElementById("mamFilaJugadorSale").style.display = esCambio ? "flex" : "none";
  document.getElementById("mamFilaAsistencia").style.display = esGolConAsistencia ? "flex" : "none";
  document.getElementById("mamFormJugador").placeholder = esCambio ? "Jugador que entra (opcional)" : "Nombre del jugador (opcional)";
  // En "Gol en propia puerta" el jugador que se elige es el del equipo
  // que se lo mete en su propia portería: se aclara con una nota, para
  // que no se confunda con un gol a favor de ese equipo (el marcador
  // sumará al rival).
  document.getElementById("mamFilaAyudaGolPP").style.display = esGolPP ? "block" : "none";
  // Solo en "Gol anulado (VAR)" se ofrece la opción de bajar el
  // marcador: si el gol ya se había pitado y sumado antes de que el VAR
  // lo revisara, hay que restarlo; si se registra directamente sin que
  // llegara a sumar (p.ej. el árbitro ni lo da por bueno hasta que pasa
  // la revisión), no hay nada que bajar. Se deja sin marcar por
  // defecto: el redactor decide caso por caso.
  document.getElementById("mamFilaBajarGol").style.display = esGolVar ? "flex" : "none";
  document.getElementById("mamFormBajarGol").checked = false;
  mamPrepararFilaVar(tipo, null);
  mamPrepararFilaIncidencia(tipo, null);
  mamPrepararFilaPenalti(tipo, opciones.penalti === true);
  document.querySelector("#mamFormEvento .btn-primari").textContent = "Guardar";
  document.getElementById("mamModalEvento").classList.add("mam-abierto");
}

// "Otra incidencia" no es de un jugador: el texto libre se guarda en
// "jugador" (así lo lee la web pública), pero el formulario lo pedía como
// "Nombre del jugador (opcional)" con un campo de dorsal, y al editar el
// texto se partía por " · ". Aquí se convierte en una descripción
// obligatoria, sin dorsal, y se respeta el texto tal cual.
function mamPrepararFilaIncidencia(tipo, ev) {
  const esOtro = tipo === "otro";
  // Motivo de la tarjeta: solo en amarilla / doble amarilla / roja.
  const filaMotivo = document.getElementById("mamFilaMotivo");
  if (filaMotivo) {
    filaMotivo.style.display = MAM_TIPOS_TARJETA.includes(tipo) ? "flex" : "none";
    document.getElementById("mamFormMotivo").value = (ev && ev.motivo_tarjeta) || "";
  }
  const inp = document.getElementById("mamFormJugador");
  const divDorsal = document.getElementById("mamDivDorsal");
  if (divDorsal) divDorsal.style.display = esOtro ? "none" : "";
  inp.required = esOtro;
  if (!esOtro) return;
  document.getElementById("mamFormDorsal").value = "";
  const label = document.getElementById("mamFormLabelJugador");
  if (label) label.textContent = "Descripción de la incidencia *";
  inp.placeholder = "Ej. Lesión de un jugador, partido parado por la grada...";
  if (ev) inp.value = ev.jugador || "";
}

// Muestra u oculta los campos propios de la "Revisión VAR" (equipo,
// jugada revisada y estado de la revisión) y, si se está editando un
// evento ya guardado (ev), los rellena con sus datos. Se llama siempre
// al abrir el modal, para que al pasar de un VAR a otro tipo de evento
// no queden campos o etiquetas del VAR a la vista.
function mamPrepararFilaVar(tipo, ev) {
  const esVar = tipo === "var";
  document.getElementById("mamFilaVar").style.display = esVar ? "flex" : "none";
  document.getElementById("mamFilaVarDecision").style.display = esVar ? "flex" : "none";
  const labelJugador = document.getElementById("mamFormLabelJugador");
  if (labelJugador) labelJugador.textContent = esVar ? "Jugador implicado" : "Jugador";
  if (!esVar) return;
  const selEquipo = document.getElementById("mamFormVarEquipo");
  selEquipo.innerHTML = "";
  [["", "Elige equipo…"], ["local", MAM_RESULTADO.equipo_local], ["visitante", MAM_RESULTADO.equipo_visitante]].forEach(([valor, texto]) => {
    const op = document.createElement("option");
    op.value = valor;
    op.textContent = texto;
    selEquipo.appendChild(op);
  });
  selEquipo.value = ev && (ev.equipo === "local" || ev.equipo === "visitante") ? ev.equipo : "";
  document.getElementById("mamFormVarMotivo").value = (ev && ev.var_motivo) || "";
  document.getElementById("mamFormVarDecision").value = (ev && ev.var_decision) || "revisando";
  document.getElementById("mamFormJugador").placeholder = "Jugador implicado (opcional)";
}

// Abre el mismo modal que mamAbrirFormularioEvento pero precargado con
// los datos de un evento ya existente (ev, tal cual llega de la API),
// para poder corregirlo. Se usa tanto desde el botón "editar" del
// timeline normal como desde el de la tanda de penaltis.
function mamAbrirFormularioEdicionEvento(ev) {
  if (!ev) return;
  MAM_EVENTO_EDITANDO_ID = ev.id;
  MAM_EVENTO_EDITANDO_ORDEN = ev.orden ?? 0;
  const tipo = ev.tipo;
  const esCambio = tipo === "cambio";
  const esGol = tipo === "gol" || tipo === "gol_var" || tipo === "gol_pp";
  const esGolVar = tipo === "gol_var";
  const esGolPP = tipo === "gol_pp";
  const esGolConAsistencia = tipo === "gol" || tipo === "gol_var";
  const sinEquipo = MAM_TIPOS_SIN_EQUIPO.includes(tipo);
  document.getElementById("mamFormTipo").value = tipo;
  document.getElementById("mamFormEquipo").value = sinEquipo ? "" : (ev.equipo || "");
  document.getElementById("mamFormTitulo").textContent = `Editar: ${mamEtiquetaTipo(tipo, !!ev.es_penalti)}${!sinEquipo && ev.equipo ? " — " + (ev.equipo === "local" ? MAM_RESULTADO.equipo_local : MAM_RESULTADO.equipo_visitante) : ""}`;
  document.getElementById("mamFormMinuto").value = ev.minuto ?? 0;
  document.getElementById("mamFormMinutoExtra").value = ev.minuto_extra ?? "";
  const { dorsal, nombre } = separarDorsalYJugadorMAM(esCambio ? null : ev.jugador);
  document.getElementById("mamFormDorsal").value = esCambio ? "" : dorsal;
  document.getElementById("mamFormJugador").value = esCambio ? (ev.jugador || "") : nombre;
  const { dorsal: dorsalSale, nombre: nombreSale } = separarDorsalYJugadorMAM(esCambio ? ev.jugador_sale : null);
  document.getElementById("mamFormDorsalSale").value = dorsalSale;
  document.getElementById("mamFormJugadorSale").value = esCambio ? (ev.jugador_sale || "") : nombreSale;
  document.getElementById("mamFormAsistencia").value = ev.jugador_asistencia || "";
  document.getElementById("mamFilaJugadorSale").style.display = esCambio ? "flex" : "none";
  document.getElementById("mamFilaAsistencia").style.display = esGolConAsistencia ? "flex" : "none";
  document.getElementById("mamFormJugador").placeholder = esCambio ? "Jugador que entra (opcional)" : "Nombre del jugador (opcional)";
  document.getElementById("mamFilaAyudaGolPP").style.display = esGolPP ? "block" : "none";
  document.getElementById("mamFilaBajarGol").style.display = esGolVar ? "flex" : "none";
  document.getElementById("mamFormBajarGol").checked = !!ev.bajar_gol;
  mamPrepararFilaVar(tipo, ev);
  mamPrepararFilaIncidencia(tipo, ev);
  mamPrepararFilaPenalti(tipo, !!ev.es_penalti);
  document.querySelector("#mamFormEvento .btn-primari").textContent = "Guardar cambios";
  document.getElementById("mamModalEvento").classList.add("mam-abierto");
}

// Busca el evento por id dentro de MAM_EVENTOS (la caché ya cargada del
// timeline) y abre el formulario de edición con sus datos. Se usa desde
// el botón "✎" de cada fila del timeline en vez de pasar el evento
// entero por el atributo onclick, para no tener que escapar comillas ni
// HTML dentro de un atributo inline.
function mamAbrirFormularioEdicionEventoPorId(eventoId) {
  const ev = MAM_EVENTOS.find((e) => e.id === eventoId);
  if (!ev) return EOF.toast("No se ha encontrado el evento", "error");
  // "Tiempo añadido" no tiene formulario propio: se cambia con el selector de +N.
  if (ev.tipo === "anadido") return mamAnunciarAnadido(ev.minuto === 45 ? 1 : 2);
  mamAbrirFormularioEdicionEvento(ev);
}

// Igual que separarDorsalYJugador (admin.js), duplicada aquí en pequeño
// para no depender de que admin.js esté cargado antes que este fichero:
// separa el texto guardado en "jugador" en {dorsal, nombre} para poder
// repoblar los dos inputs del formulario al editar.
function separarDorsalYJugadorMAM(jugador) {
  if (!jugador) return { dorsal: "", nombre: "" };
  const partes = jugador.split(" · ");
  if (partes.length === 2) return { dorsal: partes[0], nombre: partes[1] };
  return /^\d+$/.test(jugador.trim()) ? { dorsal: jugador.trim(), nombre: "" } : { dorsal: "", nombre: jugador };
}

function mamCerrarFormularioEvento() {
  MAM_EVENTO_EDITANDO_ID = null;
  MAM_EVENTO_EDITANDO_ORDEN = 0;
  document.getElementById("mamModalEvento")?.classList.remove("mam-abierto");
}

async function mamGuardarFormularioEvento(e) {
  e.preventDefault();
  const tipo = document.getElementById("mamFormTipo").value;
  const esVar = tipo === "var";
  // En la Revisión VAR el equipo se elige en su propio desplegable; en
  // el resto de eventos viene ya fijado por el botón que se pulsó.
  const equipo = (esVar ? document.getElementById("mamFormVarEquipo").value : document.getElementById("mamFormEquipo").value) || null;
  const minuto = parseInt(document.getElementById("mamFormMinuto").value, 10);
  if (isNaN(minuto)) return EOF.toast("Falta el minuto", "error");
  let varMotivo = null;
  let varDecision = null;
  if (esVar) {
    if (!equipo) return EOF.toast("Elige el equipo de la revisión VAR", "error");
    varMotivo = document.getElementById("mamFormVarMotivo").value;
    if (!varMotivo) return EOF.toast("Elige qué jugada se revisa", "error");
    varDecision = document.getElementById("mamFormVarDecision").value || "revisando";
  }
  const minutoExtraTexto = document.getElementById("mamFormMinutoExtra").value;
  const minutoExtra = minutoExtraTexto.trim() === "" ? null : parseInt(minutoExtraTexto, 10);
  const jugador = combinarDorsalYJugador(document.getElementById("mamFormDorsal").value, document.getElementById("mamFormJugador").value);
  const jugadorSale = tipo === "cambio"
    ? combinarDorsalYJugador(document.getElementById("mamFormDorsalSale").value, document.getElementById("mamFormJugadorSale").value)
    : null;
  // Gol de penalti: casilla del formulario (solo existe para tipo "gol").
  // Un gol de penalti no lleva asistencia.
  const esPenalti = tipo === "gol" && document.getElementById("mamFormEsPenalti").checked;
  const jugadorAsistencia = ((tipo === "gol" && !esPenalti) || tipo === "gol_var")
    ? (document.getElementById("mamFormAsistencia").value.trim() || null)
    : null;
  // Solo relevante para "gol_var": si estaba marcado, el backend resta 1
  // gol al marcador del equipo; si no, el evento se registra sin tocar
  // el marcador (ver recalcularMarcadorDesdeEventos en el worker).
  const bajarGol = tipo === "gol_var" ? document.getElementById("mamFormBajarGol").checked : false;
  if (tipo === "otro" && !jugador) return EOF.toast("Describe la incidencia", "error");
  const motivoTarjeta = MAM_TIPOS_TARJETA.includes(tipo) ? (document.getElementById("mamFormMotivo").value.trim() || null) : null;
  const eventoIdEditando = MAM_EVENTO_EDITANDO_ID;
  const ordenEditando = MAM_EVENTO_EDITANDO_ORDEN;
  mamCerrarFormularioEvento();
  if (eventoIdEditando) {
    await mamActualizarEvento(eventoIdEditando, tipo, equipo, {
      minutoForzado: minuto, minutoExtraForzado: minutoExtra, jugador, jugadorSale, jugadorAsistencia, bajarGol, esPenalti, varMotivo, varDecision, motivoTarjeta, orden: ordenEditando,
    });
  } else {
    await registrarEventoMinutoAMinuto(tipo, equipo, { minutoManual: true, minutoForzado: minuto, minutoExtraForzado: minutoExtra, jugador, jugadorSale, jugadorAsistencia, bajarGol, esPenalti, varMotivo, varDecision, motivoTarjeta });
  }
}

// Igual que registrarEventoMinutoAMinuto pero hace PUT sobre un evento
// que ya existe, para poder corregirlo (minuto, jugador, tipo...) sin
// tener que borrarlo y crear uno nuevo, que perdería su posición
// original en el timeline.
async function mamActualizarEvento(eventoId, tipo, equipo, opciones = {}) {
  if (!MAM_RESULTADO) return;
  const { minuto, minutoExtra } = dividirMinutoConAñadido(opciones.minutoForzado ?? minutoEnVivo(), opciones.minutoExtraForzado, null);
  const body = {
    tipo,
    equipo: MAM_TIPOS_SIN_EQUIPO.includes(tipo) ? "local" : equipo,
    minuto,
    minuto_extra: minutoExtra,
    jugador: opciones.jugador || null,
    jugador_sale: opciones.jugadorSale || null,
    jugador_asistencia: opciones.jugadorAsistencia || null,
    bajar_gol: opciones.bajarGol === true,
    var_motivo: opciones.varMotivo || null,
    var_decision: opciones.varDecision || null,
    motivo_tarjeta: MAM_TIPOS_TARJETA.includes(tipo) ? (opciones.motivoTarjeta || null) : null,
    es_penalti: tipo === "gol" && opciones.esPenalti === true,
    // Se conserva el "orden" que ya tuviera el evento (p.ej. el 1 que
    // fuerza "fin_descanso" para quedar detrás de "descanso" en el
    // timeline), para que corregir un evento no le haga perder su
    // posición relativa dentro del mismo minuto.
    orden: opciones.orden ?? 0,
  };
  try {
    await apiFetch(`/api/results/${MAM_RESULTADO.id}/eventos/${eventoId}`, { method: "PUT", body: JSON.stringify(body) });
    await recargarResultadoYEventos();
    renderBotoneraMinutoAMinuto();
    EOF.toast(`${mamEtiquetaTipo(tipo, opciones.esPenalti === true)} actualizado (${minutoExtra ? `${minuto}+${minutoExtra}` : minuto}')`, "exito");
  } catch (err) {
    EOF.toast("Error actualizando el evento: " + err.message, "error");
  }
}

// ---------- Pintado del panel ----------
function renderPanelMinutoAMinuto() {
  const r = MAM_RESULTADO;
  const cont = document.getElementById("panelMinutoAMinuto");
  cont.innerHTML = `
    <div class="mam-overlay">
      <div class="mam-cabecera">
        <button type="button" class="mam-cerrar" id="mamBotonCerrar" onclick="cerrarPanelMinutoAMinuto()" aria-label="Cerrar panel">✕</button>
        <div class="mam-cabecera-partido">
          <div class="mam-equipo">
            <img src="${escudoUrlAdmin(r.equipo_local, r.escudo_local_url)}" alt="" onerror="this.src='${ESCUDO_GENERICO_ADMIN}';this.onerror=null;">
            <span>${escapeHtml(r.equipo_local)}</span>
          </div>
          <div class="mam-marcador-central">
            <span id="mamMarcador">${r.goles_local ?? 0} - ${r.goles_visitante ?? 0}</span>
            <div class="mam-reloj-caja">
              <span id="mamRelojParte" class="mam-reloj-parte"></span>
              <span id="mamReloj" class="mam-reloj" title="Toca para corregir el minuto" onclick="mamEditarMinuto()">0'</span>
              <span class="mam-reloj-barra" id="mamRelojBarra" hidden><i></i></span>
            </div>
          </div>
          <div class="mam-equipo">
            <img src="${escudoUrlAdmin(r.equipo_visitante, r.escudo_visitante_url)}" alt="" onerror="this.src='${ESCUDO_GENERICO_ADMIN}';this.onerror=null;">
            <span>${escapeHtml(r.equipo_visitante)}</span>
          </div>
        </div>
        <div class="mam-cabecera-controles" id="mamControlesCronometro">
          <label class="mam-push" id="mamPush" title="Si lo desactivas, este partido no enviará ninguna notificación push (goles, descanso, final, VAR, añadido…)">
            <input type="checkbox" id="mamAvisosPush" onchange="mamCambiarAvisosPush(this)">
            <span class="mam-push-interruptor" aria-hidden="true"></span>
            <span class="mam-push-texto"><b>Notificaciones push</b><small id="mamAvisosPushSub"></small></span>
          </label>
        </div>
      </div>

      <div class="mam-cuerpo">
        <div class="mam-botonera" id="mamBotonera"></div>
        <div class="mam-timeline-wrap">
          <h4>Minuto a minuto</h4>
          <div class="mam-timeline" id="mamTimeline"><p class="mam-sin-eventos">Cargando...</p></div>
        </div>
      </div>

      <div class="mam-modal-overlay" id="mamModalEvento" onclick="if(event.target===this) mamCerrarFormularioEvento()">
      <div class="mam-modal-caja" role="dialog" aria-modal="true" aria-labelledby="mamFormTitulo">
        <button type="button" class="modal-cerrar" onclick="mamCerrarFormularioEvento()" aria-label="Cerrar">&times;</button>
        <h4 id="mamFormTitulo">Evento</h4>
        <form id="mamFormEvento" onsubmit="mamGuardarFormularioEvento(event)">
          <input type="hidden" id="mamFormTipo">
          <input type="hidden" id="mamFormEquipo">
          <div class="mam-fila-jugador">
            <div>
              <label>Minuto *</label>
              <input type="number" id="mamFormMinuto" min="0" max="130" required>
            </div>
            <div>
              <label>Añadido</label>
              <input type="number" id="mamFormMinutoExtra" min="0" max="15" placeholder="Ej. 2">
            </div>
          </div>
          <div class="mam-fila-jugador" id="mamFilaVar" style="display:none">
            <div>
              <label>Equipo *</label>
              <select id="mamFormVarEquipo"></select>
            </div>
            <div>
              <label>Jugada revisada *</label>
              <select id="mamFormVarMotivo">
                <option value="">Elige la jugada…</option>
                ${Object.entries(MAM_VAR_MOTIVOS).map(([valor, texto]) => `<option value="${valor}">${texto}</option>`).join("")}
              </select>
            </div>
          </div>
          <div class="mam-fila-jugador" id="mamFilaVarDecision" style="display:none">
            <div style="flex:1">
              <label>Estado de la revisión</label>
              <select id="mamFormVarDecision">
                ${Object.entries(MAM_VAR_DECISIONES).map(([valor, texto]) => `<option value="${valor}">${texto}</option>`).join("")}
              </select>
            </div>
          </div>
          <div class="mam-fila-jugador">
            <div id="mamDivDorsal">
              <label>Dorsal</label>
              <input type="text" id="mamFormDorsal" inputmode="numeric" placeholder="9">
            </div>
            <div>
              <label id="mamFormLabelJugador">Jugador</label>
              <input type="text" id="mamFormJugador" placeholder="Nombre (opcional)">
            </div>
          </div>
          <div class="mam-fila-jugador" id="mamFilaMotivo" style="display:none">
            <div style="flex:1">
              <label>Motivo (opcional)</label>
              <input type="text" id="mamFormMotivo" maxlength="80" list="mamListaMotivos" placeholder="Ej. Falta, protestas, pérdida de tiempo..." autocomplete="off">
              <datalist id="mamListaMotivos">${MAM_MOTIVOS_TARJETA.map((m) => `<option value="${m}"></option>`).join("")}</datalist>
            </div>
          </div>
          <div class="mam-fila-jugador" id="mamFilaJugadorSale" style="display:none">
            <div>
              <label>Dorsal (sale)</label>
              <input type="text" id="mamFormDorsalSale" inputmode="numeric" placeholder="14">
            </div>
            <div>
              <label>Jugador que sale</label>
              <input type="text" id="mamFormJugadorSale" placeholder="Nombre (opcional)">
            </div>
          </div>
          <div class="mam-fila-jugador" id="mamFilaAsistencia" style="display:none">
            <div style="flex:1">
              <label>Asistencia</label>
              <input type="text" id="mamFormAsistencia" placeholder="Jugador que da la asistencia (opcional)">
            </div>
          </div>
          <div class="mam-fila-checkbox mam-fila-penalti" id="mamFilaEsPenalti" style="display:none">
            <label class="mam-checkbox-label">
              <input type="checkbox" id="mamFormEsPenalti" onchange="mamActualizarFormPenalti()">
              Gol de penalti
            </label>
          </div>
          <p class="mam-ayuda-golpp" id="mamFilaAyudaGolPP" style="display:none">El jugador indicado arriba es el de este equipo que se lo mete en su propia portería: el gol sumará en el marcador al equipo contrario.</p>
          <div class="mam-fila-checkbox" id="mamFilaBajarGol" style="display:none">
            <label class="mam-checkbox-label">
              <input type="checkbox" id="mamFormBajarGol">
              Bajar 1 gol al marcador (el gol ya se había contado antes de anularse)
            </label>
          </div>
          <div class="mam-form-acciones">
            <button type="submit" class="btn-primari">Guardar</button>
            <button type="button" class="btn-secundari" onclick="mamCerrarFormularioEvento()">Cancelar</button>
          </div>
        </form>
      </div>
    </div>

      <div class="mam-modal-overlay" id="mamModalAnadido" onclick="if(event.target===this) mamCerrarModalAnadido()">
      <div class="mam-modal-caja" role="dialog" aria-modal="true" aria-labelledby="mamAnadidoTitulo">
        <div class="mam-anadido-cabecera">
          <span class="mam-anadido-parte" id="mamAnadidoParte">1ª parte</span>
          <h4 id="mamAnadidoTitulo">Tiempo añadido</h4>
          <p class="mam-anadido-sub" id="mamAnadidoSub">Los minutos que indica el árbitro</p>
          <div class="mam-anadido-vista" id="mamAnadidoVista" aria-live="polite">45'</div>
          <div class="mam-an-pista" id="mamAnadidoPista" aria-hidden="true"></div>
        </div>
        <div class="mam-anadido-cuerpo">
          <div class="mam-an-stepper">
            <button type="button" class="mam-an-paso" id="mamAnadidoMenos" onclick="mamAnadidoPaso(-1)" aria-label="Un minuto menos">−</button>
            <div class="mam-an-valor">
              <span class="mam-an-signo">+</span>
              <input type="number" id="mamAnadidoOtro" min="0" max="15" inputmode="numeric" placeholder="0" oninput="mamAnadidoEscribir()" onkeydown="if(event.key==='Enter'){event.preventDefault();mamAnadidoConfirmar();}" aria-label="Minutos de añadido">
              <span class="mam-an-unidad">min</span>
            </div>
            <button type="button" class="mam-an-paso" id="mamAnadidoMas" onclick="mamAnadidoPaso(1)" aria-label="Un minuto más">+</button>
          </div>
          <div class="mam-anadido-rejilla" id="mamAnadidoRejilla"></div>
          <div class="mam-an-info" id="mamAnadidoInfo"></div>
          <div class="mam-an-acciones">
            <button type="button" class="btn-primari mam-an-confirmar" id="mamAnadidoConfirmar" onclick="mamAnadidoConfirmar()">Anunciar</button>
            <div class="mam-an-secundarias">
              <button type="button" class="btn-secundari" onclick="mamCerrarModalAnadido()">Cancelar</button>
              <button type="button" class="btn-secundari mam-anadido-quitar" id="mamAnadidoQuitar" onclick="mamEnviarAnadido(0)">Quitar añadido</button>
            </div>
          </div>
        </div>
      </div>
    </div>

      <div class="mam-modal-overlay" id="mamModalFinAnadido">
      <div class="mam-modal-caja" role="alertdialog" aria-modal="true" aria-labelledby="mamFinTitulo" aria-describedby="mamFinSub">
        <div class="mam-anadido-cabecera">
          <span class="mam-anadido-parte" id="mamFinParte">1ª parte</span>
          <h4 id="mamFinTitulo">Se acabó el añadido</h4>
          <p class="mam-anadido-sub" id="mamFinSub"></p>
          <div class="mam-anadido-vista mam-fin-cuenta" id="mamFinCuenta" role="timer" aria-live="off">1:00</div>
          <div class="mam-fin-barra" aria-hidden="true"><i id="mamFinBarra"></i></div>
        </div>
        <div class="mam-anadido-cuerpo">
          <div class="mam-an-info mam-an-info-ok" id="mamFinInfo"></div>
          <div class="mam-an-acciones">
            <button type="button" class="btn-primari mam-an-confirmar" id="mamFinSeguir" onclick="mamProlongarAnadido()">Seguir jugando</button>
            <div class="mam-an-secundarias">
              <button type="button" class="btn-secundari" id="mamFinCerrar" onclick="mamCerrarAnadidoAhora()">Pitar descanso ya</button>
            </div>
          </div>
        </div>
      </div>
    </div>

      <div class="mam-modal-overlay" id="mamModalPenalti" onclick="if(event.target===this) mamCerrarPenalti()">
      <div class="mam-modal-caja" role="dialog" aria-modal="true" aria-labelledby="mamPenaltiTitulo">
        <div class="mam-penalti-cabecera">
          <span class="mam-penalti-pito" aria-hidden="true">🎯</span>
          <h4 id="mamPenaltiTitulo">Penalti pitado</h4>
          <p class="mam-penalti-equipo" id="mamPenaltiEquipo"></p>
        </div>
        <div class="mam-penalti-cuerpo">
          <p class="mam-penalti-pregunta">¿Cómo ha acabado el penalti?</p>
          <div class="mam-penalti-opciones">
            <button type="button" class="mam-penalti-opcion mam-penalti-metido" onclick="mamResolverPenalti('metido')">
              <span class="mam-penalti-icono" aria-hidden="true">⚽</span>
              <b>Metido</b>
              <small>Gol de penalti</small>
            </button>
            <button type="button" class="mam-penalti-opcion mam-penalti-fallado" onclick="mamResolverPenalti('fallado')">
              <span class="mam-penalti-icono" aria-hidden="true">❌</span>
              <b>Fallado</b>
              <small>Parado o fuera</small>
            </button>
          </div>
          <button type="button" class="btn-secundari mam-penalti-cancelar" onclick="mamCerrarPenalti()">Cancelar</button>
        </div>
      </div>
    </div>

      <div class="mam-modal-overlay" id="mamModalTanda" onclick="if(event.target===this) mamCerrarTandaPenaltis()">
      <div class="mam-modal-caja" role="dialog" aria-modal="true" aria-labelledby="mamTandaTitulo">
        <div class="mam-tanda-cabecera">
          <h4 id="mamTandaTitulo">🥅⚽ Tanda de penaltis</h4>
          <span id="mamTandaMarcador" class="mam-tanda-marcador-titulo">0 - 0</span>
        </div>
        <div class="mam-tanda-cuerpo">
          <div class="mam-timeline" id="mamListaTanda"><p class="mam-sin-eventos">Cargando...</p></div>
          <form id="mamFormTanda" onsubmit="mamGuardarTanda(event)">
            <input type="hidden" id="mamTandaId">
            <div class="mam-tanda-form-caja">
              <div class="mam-fila-jugador">
                <div>
                  <label>Equipo que tira</label>
                  <select id="mamTandaEquipo">
                    <option value="local">Local</option>
                    <option value="visitante">Visitante</option>
                  </select>
                </div>
                <div>
                  <label>Resultado</label>
                  <select id="mamTandaResultado">
                    <option value="penalti_marcado">Marcado</option>
                    <option value="penalti_fallado_tanda">Fallado / parado</option>
                  </select>
                </div>
              </div>
              <div class="mam-fila-jugador">
                <div>
                  <label>Nº de lanzamiento *</label>
                  <input type="number" id="mamTandaOrden" min="1" max="30" required>
                </div>
              </div>
              <div class="mam-fila-jugador">
                <div>
                  <label>Dorsal</label>
                  <input type="text" id="mamTandaDorsal" inputmode="numeric" placeholder="9">
                </div>
                <div>
                  <label>Jugador</label>
                  <input type="text" id="mamTandaJugador" placeholder="Nombre (opcional)">
                </div>
              </div>
            </div>
            <div class="mam-form-acciones">
              <button type="submit" class="btn-primari">Añadir lanzamiento</button>
              <button type="button" class="btn-secundari" onclick="mamCerrarTandaPenaltis()">Cerrar</button>
            </div>
          </form>
        </div>
      </div>
    </div>
    </div>`;
  renderBotoneraMinutoAMinuto();
  actualizarCabeceraMinutoAMinuto();
}

// ---------- Datos para las pantallas de "previa" y "cierre" ----------
// Hora HH:MM de una fecha guardada como "YYYY-MM-DDTHH:MM".
function mamHoraDe(fecha) {
  return fecha && fecha.length >= 16 ? fecha.slice(11, 16) : "";
}

// "Grupo 1" / "Jornada 4": si el dato es solo un número se le pone la
// palabra delante; si ya trae texto ("Grupo B", "Semifinal") se deja tal cual.
function mamEtiquetaNumerada(palabra, valor) {
  if (valor === null || valor === undefined || valor === "") return "";
  return /^\d+$/.test(String(valor).trim()) ? `${palabra} ${String(valor).trim()}` : String(valor);
}

// Tarjeta con los datos del partido que se ven antes de arrancar el
// cronómetro (competición, hora y lugar), para poder confirmar de un
// vistazo que se está a punto de narrar el partido correcto.
function mamDatosPrevia(r) {
  const retrasado = r.estado === "retrasado";
  const horaOriginal = mamHoraDe(r.fecha_partido);
  const horaNueva = retrasado ? mamHoraDe(r.fecha_partido_retrasado) : "";
  const competicion = [(typeof categoriaLabel === "function" ? categoriaLabel(r.competicion) : r.competicion), mamEtiquetaNumerada("Grupo", r.grupo), mamEtiquetaNumerada("Jornada", r.jornada)].filter(Boolean).join(" · ");
  const fila = (icono, etiqueta, valor, extra = "") => valor
    ? `<li class="mam-previa-dato"><span class="mam-previa-dato-icono" aria-hidden="true">${icono}</span><span class="mam-previa-dato-texto"><small>${etiqueta}</small><b>${escapeHtml(valor)}</b>${extra}</span></li>`
    : "";
  return [
    fila("🏆", "Competición", competicion),
    horaNueva
      ? fila("🕒", "Nueva hora de inicio", horaNueva, horaOriginal ? `<s class="mam-previa-hora-tachada">${escapeHtml(horaOriginal)}</s>` : "")
      : fila("🕒", retrasado ? "Hora prevista" : "Hora de inicio", horaOriginal),
    fila("📍", "Campo", r.ubicacion),
  ].join("");
}

// Números del partido para la tarjeta de resumen del cierre. Los goles
// salen del marcador del resultado (que ya cuenta propia puerta y VAR);
// tarjetas y cambios, de los eventos registrados.
function mamEstadisticasCierre() {
  const r = MAM_RESULTADO;
  const cuenta = (tipos, equipo) => MAM_EVENTOS.filter((ev) => tipos.includes(ev.tipo) && ev.equipo === equipo).length;
  return [
    { etiqueta: "Goles", local: r.goles_local ?? 0, visitante: r.goles_visitante ?? 0 },
    { etiqueta: "Amarillas", local: cuenta(["amarilla", "doble_amarilla"], "local"), visitante: cuenta(["amarilla", "doble_amarilla"], "visitante") },
    { etiqueta: "Expulsiones", local: cuenta(["roja", "doble_amarilla"], "local"), visitante: cuenta(["roja", "doble_amarilla"], "visitante") },
    { etiqueta: "Cambios", local: cuenta(["cambio"], "local"), visitante: cuenta(["cambio"], "visitante") },
  ];
}

// La botonera cambia según el estado del partido/cronómetro:
//  - Anulado: panel de solo lectura, con aviso (no se puede reanudar).
//  - Finalizado: panel de solo lectura (sin botones), con aviso.
//  - Todavía no iniciado (programado o retrasado): "Iniciar partido" +
//    (si no está ya retrasado) el botón de marcarlo como tal.
//  - En descanso: solo "Comienza la 2ª parte".
//  - En pausa de hidratación: solo "Se reanuda el partido".
//  - En juego: todos los botones de eventos + Descanso/Hidratación/
//    Retrasado(no aplica)/Anulado/Final.
function renderBotoneraMinutoAMinuto() {
  const cont = document.getElementById("mamBotonera");
  const r = MAM_RESULTADO;
  const finalizado = r.estado === "finalizado" || MAM_EVENTOS.some((ev) => ev.tipo === "fin_partido");
  const anulado = r.estado === "anulado";
  // Clase de fase en el propio contenedor de la botonera, para poder dar
  // a cada momento del partido (previa / pausa / en juego / cierre) su
  // propia disposición en CSS en vez de que las cuatro compartan el
  // mismo layout centrado -pensado en realidad solo para "en juego"-.
  cont.classList.remove("mam-fase-previa", "mam-fase-pausa", "mam-fase-vivo", "mam-fase-cierre", "mam-fase-anulado");
  // Se usa el cronómetro (fuente de verdad en el servidor) para saber si
  // estamos en una pausa, en vez de mirar el último evento del array:
  // los eventos se ordenan por minuto (no por orden de inserción), así
  // que si se corrige a mano un evento con un minuto anterior al de la
  // pausa, "el último evento" dejaría de ser esa pausa aunque el
  // partido siga parado, y la botonera mostraría por error los botones
  // de "en juego" en pleno descanso/hidratación.
  const enPausa = !finalizado && !anulado && (r.cronometro_pausado_en !== null && r.cronometro_pausado_en !== undefined);
  // Para saber si la pausa activa es un descanso o una pausa de
  // hidratación, se mira cuál de los dos eventos de inicio de pausa es
  // el más reciente sin su correspondiente evento de reanudación —más
  // fiable que comparar contra el minuto fijo 45, ya que la pausa de
  // hidratación puede pitarse en cualquier minuto.
  const ultimaPausaDescanso = [...MAM_EVENTOS].reverse().find((ev) => ev.tipo === "descanso" || ev.tipo === "fin_descanso");
  const esPausaHidratacion = enPausa && !(ultimaPausaDescanso && ultimaPausaDescanso.tipo === "descanso");

  if (anulado) {
    cont.classList.add("mam-fase-cierre", "mam-fase-anulado");
    cont.innerHTML = `
      <div class="mam-cierre-banner mam-cierre-banner-anulado">
        <span class="mam-cierre-check" aria-hidden="true">🚫</span>
        <div class="mam-cierre-banner-texto">
          <strong>Partido anulado</strong>
          <p class="mam-finalizado-aviso">Este partido está marcado como anulado.</p>
        </div>
      </div>`;
    return;
  }

  if (finalizado) {
    cont.classList.add("mam-fase-cierre");
    const mvpTexto = r.mvp_jugador
      ? `<b>${escapeHtml(r.mvp_jugador)}</b> (${r.mvp_equipo === "local" ? escapeHtml(r.equipo_local) : escapeHtml(r.equipo_visitante)})`
      : "Todavía no se ha marcado ningún MVP.";
    const hayTanda = r.penaltis_local !== null && r.penaltis_local !== undefined && r.penaltis_visitante !== null && r.penaltis_visitante !== undefined;
    const filasStats = mamEstadisticasCierre().map((f) => {
      const max = Math.max(f.local, f.visitante, 1);
      return `
        <div class="mam-stat-fila">
          <span class="mam-stat-valor">${f.local}</span>
          <div class="mam-stat-centro">
            <span class="mam-stat-etiqueta">${f.etiqueta}</span>
            <div class="mam-stat-barras">
              <div class="mam-stat-mitad mam-stat-mitad-local"><i style="--p:${Math.round((f.local / max) * 100)}%"></i></div>
              <div class="mam-stat-mitad mam-stat-mitad-visitante"><i style="--p:${Math.round((f.visitante / max) * 100)}%"></i></div>
            </div>
          </div>
          <span class="mam-stat-valor">${f.visitante}</span>
        </div>`;
    }).join("");
    cont.innerHTML = `
      <div class="mam-cierre-banner">
        <span class="mam-cierre-check" aria-hidden="true">✓</span>
        <div class="mam-cierre-banner-texto">
          <strong>Partido finalizado</strong>
          <p class="mam-finalizado-aviso">Este partido ya está marcado como finalizado. Si necesitas corregir algún gol o tarjeta, hazlo desde "Editar" en la lista de resultados.</p>
        </div>
      </div>
      <div class="mam-cierre-stats">
        <div class="mam-stat-cabecera">
          <span>${escapeHtml(r.equipo_local)}</span>
          <span>Resumen</span>
          <span>${escapeHtml(r.equipo_visitante)}</span>
        </div>
        ${filasStats}
      </div>
      <div class="mam-cierre-tarjeta">
        <span class="mam-cierre-titulo">Tanda de penaltis</span>
        <p class="mam-finalizado-aviso mam-cierre-dato">${hayTanda ? `<b>${r.penaltis_local} - ${r.penaltis_visitante}</b>` : "Sin tanda registrada."}</p>
        <button type="button" class="mam-boton mam-boton-grande mam-boton-tanda-penaltis" onclick="mamAbrirTandaPenaltis()"><span class="mam-boton-icono" aria-hidden="true">🥅⚽</span><span>${hayTanda ? "Abrir la tanda" : "Registrar tanda"}</span></button>
      </div>
      <div class="mam-cierre-tarjeta mam-cierre-tarjeta-mvp">
        <span class="mam-cierre-titulo">MVP del partido</span>
        <p class="mam-finalizado-aviso mam-cierre-dato" id="mamMvpTexto">${mvpTexto}</p>
        <button type="button" class="mam-boton mam-boton-grande mam-boton-mvp" onclick="mamMarcarMvp()"><span class="mam-boton-icono" aria-hidden="true">🏅</span><span>${r.mvp_jugador ? "Cambiar MVP" : "Marcar MVP"}</span></button>
        ${r.mvp_jugador ? `<button type="button" class="mam-cierre-quitar" onclick="mamQuitarMvp()">✕ Quitar MVP</button>` : ""}
      </div>`;
    return;
  }

  if (!r.inicio_cronometro_at) {
    cont.classList.add("mam-fase-previa");
    const retrasado = r.estado === "retrasado";
    const datosPrevia = mamDatosPrevia(r);
    cont.innerHTML = `
      <div class="mam-previa-tarjeta${retrasado ? " mam-previa-retrasada" : ""}">
        <span class="mam-previa-estado">${retrasado ? "Partido retrasado" : "Antes del pitido inicial"}</span>
        ${datosPrevia ? `<ul class="mam-previa-datos">${datosPrevia}</ul>` : ""}
        <button type="button" class="mam-boton mam-boton-grande mam-boton-iniciar" onclick="mamIniciarPartido()"><span class="mam-boton-icono" aria-hidden="true">▶</span><span>Iniciar partido</span></button>
        <p class="mam-previa-ayuda">El cronómetro empezará a contar desde el minuto 0. Podrás corregir el minuto tocando el reloj.</p>
      </div>
      <div class="mam-previa-secundarios">
        <button type="button" class="mam-boton mam-boton-retrasado" onclick="mamMarcarRetrasado()"><span class="mam-boton-icono" aria-hidden="true">🕒</span><span>Partido retrasado</span></button>
        <button type="button" class="mam-boton mam-boton-anulado" onclick="mamMarcarAnulado()"><span class="mam-boton-icono" aria-hidden="true">🚫</span><span>Anular partido</span></button>
      </div>`;
    return;
  }

  if (enPausa) {
    cont.classList.add("mam-fase-pausa");
    cont.innerHTML = esPausaHidratacion
      ? `<button type="button" class="mam-boton mam-boton-grande mam-boton-iniciar" onclick="mamReanudarTrasHidratacion()">▶<br>Se reanuda el partido</button>`
      : `<button type="button" class="mam-boton mam-boton-grande mam-boton-iniciar" onclick="mamComenzarSegundaParte()">▶<br>Comienza la 2ª parte</button>`;
    return;
  }

  cont.classList.add("mam-fase-vivo");

  const local = escapeHtml(r.equipo_local);
  const visitante = escapeHtml(r.equipo_visitante);
  // El botón de "Descanso" solo tiene sentido a partir de que se acerca
  // el final de la 1ª parte: se habilita desde el minuto 40 en adelante,
  // para no permitir pitarlo por error a los 10 minutos de partido. La
  // pausa de hidratación, en cambio, puede pitarse en cualquier minuto.
  const puedeDescanso = minutoEnVivo() >= MAM_MINUTO_DESCANSO_DISPONIBLE;
  const parteActual = mamEnSegundaParte() ? 2 : 1;
  const anadidoActual = mamAnadidoAnunciado(parteActual);
  const botonAnadido = mamPuedeAnunciarAnadido()
    ? `<button type="button" class="mam-boton mam-boton-anadido" onclick="mamAnunciarAnadido()">⏱<br>Tiempo añadido<br><small>${anadidoActual ? `+${anadidoActual}' anunciado · cambiar` : "cuando lo dé el árbitro"}</small></button>`
    : `<button type="button" class="mam-boton mam-boton-anadido" disabled title="Disponible a partir del minuto ${mamMinutoAnadidoDisponible()}">⏱<br>Tiempo añadido<br><small>(desde ${mamMinutoAnadidoDisponible()}')</small></button>`;
  const botonDescanso = puedeDescanso
    ? `<button type="button" class="mam-boton mam-boton-descanso" onclick="mamPitarDescanso()">⏸<br>Descanso</button>`
    : `<button type="button" class="mam-boton mam-boton-descanso" disabled title="Disponible a partir del minuto ${MAM_MINUTO_DESCANSO_DISPONIBLE}">⏸<br>Descanso<br><small>(desde ${MAM_MINUTO_DESCANSO_DISPONIBLE}')</small></button>`;
  cont.innerHTML = `
    <div class="mam-columna-equipo">
      <h5>${local}</h5>
      <div class="mam-grid-botones">
        <button type="button" class="mam-boton mam-boton-gol" onclick="mamAbrirFormularioEvento('gol','local')">⚽<br>Gol</button>
        <button type="button" class="mam-boton mam-boton-golpp" onclick="mamAbrirFormularioEvento('gol_pp','local')">🥅<br>Gol en propia puerta</button>
        <button type="button" class="mam-boton mam-boton-amarilla" onclick="mamAbrirFormularioEvento('amarilla','local')">🟨<br>Amarilla</button>
        <button type="button" class="mam-boton mam-boton-doble" onclick="mamAbrirFormularioEvento('doble_amarilla','local')">🟨🟥<br>2ª amarilla</button>
        <button type="button" class="mam-boton mam-boton-roja" onclick="mamAbrirFormularioEvento('roja','local')">🟥<br>Roja</button>
        <button type="button" class="mam-boton mam-boton-cambio" onclick="mamAbrirFormularioEvento('cambio','local')">🔄<br>Cambio</button>
        <button type="button" class="mam-boton mam-boton-penalti" onclick="mamAbrirPenalti('local')">🎯<br>Penalti pitado</button>
        <button type="button" class="mam-boton mam-boton-golvar" onclick="mamAbrirFormularioEvento('gol_var','local')">🚫⚽<br>Gol anulado (VAR)</button>
      </div>
    </div>

    <div class="mam-columna-central">
      <button type="button" class="mam-boton mam-boton-var" onclick="mamAbrirFormularioEvento('var', null)">📺<br>VAR</button>
      <button type="button" class="mam-boton mam-boton-otro" onclick="mamAbrirFormularioEvento('otro', null)">✏️<br>Otra incidencia</button>
      ${botonAnadido}
      ${botonDescanso}
      <button type="button" class="mam-boton mam-boton-hidratacion" onclick="mamPitarPausaHidratacion()">💧<br>Pausa de hidratación</button>
      <button type="button" class="mam-boton mam-boton-tanda-penaltis" onclick="mamAbrirTandaPenaltis()">🥅⚽<br>Tanda de penaltis</button>
      <button type="button" class="mam-boton mam-boton-anulado" onclick="mamMarcarAnulado()">🚫<br>Anular partido</button>
      <button type="button" class="mam-boton mam-boton-final" onclick="mamPitarFinal()">⏹<br>Final del partido</button>
    </div>

    <div class="mam-columna-equipo">
      <h5>${visitante}</h5>
      <div class="mam-grid-botones">
        <button type="button" class="mam-boton mam-boton-gol" onclick="mamAbrirFormularioEvento('gol','visitante')">⚽<br>Gol</button>
        <button type="button" class="mam-boton mam-boton-golpp" onclick="mamAbrirFormularioEvento('gol_pp','visitante')">🥅<br>Gol en propia puerta</button>
        <button type="button" class="mam-boton mam-boton-amarilla" onclick="mamAbrirFormularioEvento('amarilla','visitante')">🟨<br>Amarilla</button>
        <button type="button" class="mam-boton mam-boton-doble" onclick="mamAbrirFormularioEvento('doble_amarilla','visitante')">🟨🟥<br>2ª amarilla</button>
        <button type="button" class="mam-boton mam-boton-roja" onclick="mamAbrirFormularioEvento('roja','visitante')">🟥<br>Roja</button>
        <button type="button" class="mam-boton mam-boton-cambio" onclick="mamAbrirFormularioEvento('cambio','visitante')">🔄<br>Cambio</button>
        <button type="button" class="mam-boton mam-boton-penalti" onclick="mamAbrirPenalti('visitante')">🎯<br>Penalti pitado</button>
        <button type="button" class="mam-boton mam-boton-golvar" onclick="mamAbrirFormularioEvento('gol_var','visitante')">🚫⚽<br>Gol anulado (VAR)</button>
      </div>
    </div>`;
}

// Al pitar el descanso se pide (opcionalmente) el tiempo de añadido de
// la 1ª parte. El evento del timeline se sigue etiquetando SIEMPRE con
// el minuto reglamentario 45 (más el añadido si lo hay, como "45+2'"),
// independientemente del minuto real que marque el cronómetro en ese
// instante, para que se lea bien en el timeline. PERO el cronómetro en
// sí se pausa en 45+añadido (no siempre en 45 a secas): si no, un
// descanso con "+2" pausaba el reloj en el minuto 45 y la 2ª parte
// arrancaba también desde el 45, "pisando" el propio descanso -de ahí
// que "Se reanuda el partido" pareciera aparecer siempre en el 45,
// coincidiendo con el propio descanso en vez de con lo que de verdad se
// jugó de más-.
// Minuto del reloj desde el que se puede anunciar el añadido de cada parte
// (mismo criterio que el botón de Descanso: no ofrecerlo a los 10 minutos).
function mamMinutoAnadidoDisponible() {
  return mamEnSegundaParte() ? 85 : MAM_MINUTO_DESCANSO_DISPONIBLE;
}
function mamPuedeAnunciarAnadido() {
  if (!MAM_RESULTADO) return false;
  const parte = mamEnSegundaParte() ? 2 : 1;
  // Si ya hay uno anunciado siempre se puede cambiar (el árbitro lo alarga).
  return mamAnadidoAnunciado(parte) > 0 || minutoEnVivo() >= mamMinutoAnadidoDisponible();
}

// Anuncia el tiempo añadido en cuanto lo da el árbitro, sin parar el reloj.
// La web pública lo enseña al momento y, al llegar el reloj al final de ese
// añadido, el servidor pone solo el descanso (1ª parte) o el final (2ª). Si
// el árbitro lo alarga hay que volver a pulsar con la cifra nueva ANTES de que
// se agote; con 0 o en blanco se quita y todo vuelve a ser manual.
// Estado del selector abierto. modo: "anunciar" (botón Tiempo añadido: se
// envía al servidor y el reloj sigue) | "descanso" | "final" (pitar a mano:
// el selector solo devuelve los minutos jugados, ver mamPedirAnadido).
const MAM_AN = { parte: 1, n: 0, modo: "anunciar", resolver: null };
// Se mantiene por compatibilidad con el resto del panel.
let MAM_ANADIDO_PARTE = 1;

// Abre el selector de tiempo añadido: contador −/+, atajos +1…+8 y barra con
// los minutos. Elegir solo PREVISUALIZA; se envía al pulsar el botón grande
// (o Enter). Con "Anunciar" el reloj sigue y pasa a 45+1', 45+2'… y el timeline
// recibe un evento "Tiempo añadido +N'".
function mamAnunciarAnadido(parteForzada) {
  if (!MAM_RESULTADO) return;
  const parte = parteForzada || (mamEnSegundaParte() ? 2 : 1);
  mamAbrirModalAnadido(parte, "anunciar", mamAnadidoAnunciado(parte));
}

// Igual que el selector, pero para Descanso / Final del partido: devuelve una
// promesa con los minutos jugados (0 = sin añadido) o null si se cancela.
function mamPedirAnadido(parte, modo) {
  return new Promise((resolve) => {
    if (MAM_AN.resolver) MAM_AN.resolver(null);
    MAM_AN.resolver = resolve;
    mamAbrirModalAnadido(parte, modo, mamAnadidoAnunciado(parte));
  });
}

function mamAbrirModalAnadido(parte, modo, inicial) {
  MAM_AN.parte = parte; MAM_AN.modo = modo; MAM_AN.n = Math.max(0, Math.min(15, inicial || 0));
  MAM_ANADIDO_PARTE = parte;
  const pitar = modo !== "anunciar";
  const actual = mamAnadidoAnunciado(parte);
  document.getElementById("mamAnadidoParte").textContent = `${parte}ª parte`;
  document.getElementById("mamAnadidoTitulo").textContent = modo === "descanso" ? "Pitar el descanso" : modo === "final" ? "Final del partido" : "Tiempo añadido";
  document.getElementById("mamAnadidoSub").textContent = pitar
    ? `¿Cuántos minutos de añadido se han jugado en la ${parte}ª parte?`
    : "Los minutos que indica el árbitro";
  document.getElementById("mamAnadidoRejilla").innerHTML = [1, 2, 3, 4, 5, 6, 7, 8].map((n) =>
    `<button type="button" class="mam-anadido-chip" data-n="${n}" onclick="mamAnadidoElegir(${n})">+${n}</button>`).join("");
  document.getElementById("mamAnadidoQuitar").style.display = !pitar && actual ? "" : "none";
  // Si el campo conservaba el foco de la vez anterior, mamAnadidoPintar no
  // lo repintaría (para no pisar lo que se está tecleando): se suelta antes.
  document.getElementById("mamAnadidoOtro").blur();
  mamAnadidoPintar();
  document.getElementById("mamModalAnadido").classList.add("mam-abierto");
  setTimeout(() => { const i = document.getElementById("mamAnadidoOtro"); if (i) { i.focus(); i.select(); } }, 60);
}

// Repinta marcador, barra, atajos, resumen y botón según MAM_AN.n.
function mamAnadidoPintar() {
  const { parte, n, modo } = MAM_AN;
  const base = parte === 2 ? 90 : 45;
  const pitar = modo !== "anunciar";
  const actual = mamAnadidoAnunciado(parte);
  const vista = document.getElementById("mamAnadidoVista");
  vista.innerHTML = n > 0 ? `${base}<span class="mam-an-mas">+${n}</span>'` : `${base}'`;
  // Barra: un punto por minuto de añadido; los ya jugados (si el reloj de
  // esa parte sigue corriendo) salen rellenos y el actual late.
  const enEstaParte = (mamEnSegundaParte() ? 2 : 1) === parte && MAM_RESULTADO && MAM_RESULTADO.inicio_cronometro_at;
  const jugados = enEstaParte ? Math.max(0, Math.min(n, mamMinutoBruto() - base)) : 0;
  const pista = document.getElementById("mamAnadidoPista");
  pista.innerHTML = n > 0
    ? `<span class="mam-an-pista-base">${base}'</span>` + Array.from({ length: n }, (_, i) =>
        `<i class="mam-an-punto${i < jugados ? " hecho" : i === jugados && enEstaParte && !pitar ? " actual" : ""}"></i>`).join("")
      + `<span class="mam-an-pista-fin">${base}+${n}'</span>`
    : `<span class="mam-an-pista-vacia">Sin añadido</span>`;
  const input = document.getElementById("mamAnadidoOtro");
  if (document.activeElement !== input) input.value = n > 0 ? n : "";
  document.querySelectorAll("#mamAnadidoRejilla .mam-anadido-chip").forEach((b) => b.classList.toggle("activo", Number(b.dataset.n) === n));
  document.getElementById("mamAnadidoMenos").disabled = n <= 0;
  document.getElementById("mamAnadidoMas").disabled = n >= 15;
  const info = document.getElementById("mamAnadidoInfo");
  const confirmar = document.getElementById("mamAnadidoConfirmar");
  if (pitar) {
    const que = modo === "descanso" ? "El descanso" : "El final";
    info.className = "mam-an-info";
    info.innerHTML = n > 0
      ? `<span class="mam-an-info-icono">⏸</span><span>${que} quedará registrado en el <b>${base}+${n}'</b>.</span>`
      : `<span class="mam-an-info-icono">⏸</span><span>${que} quedará registrado en el <b>${base}'</b>, sin añadido.</span>`;
    confirmar.textContent = modo === "descanso"
      ? (n > 0 ? `Pitar descanso (${base}+${n}')` : "Pitar descanso")
      : (n > 0 ? `Pitar final (${base}+${n}')` : "Pitar final");
  } else {
    const cambia = actual > 0 && n !== actual;
    info.className = "mam-an-info" + (n > 0 ? " mam-an-info-ok" : "");
    info.innerHTML = n > 0
      ? `<span class="mam-an-info-icono">⏱</span><span>El reloj <b>se parará solo</b> en el <b>${base}+${n}'</b> y pondrá ${parte === 1 ? "el descanso" : "el final del partido"}.${cambia ? ` <em>Ahora: +${actual}'.</em>` : ""}</span>`
      : `<span class="mam-an-info-icono">⏱</span><span>Elige los minutos que ha indicado el árbitro. Si no anuncias nada, ${parte === 1 ? "el descanso" : "el final"} lo pitas tú a mano.</span>`;
    confirmar.textContent = n > 0 ? (actual === n ? `Mantener +${n}'` : `Anunciar +${n}'`) : "Anunciar";
  }
  confirmar.disabled = !pitar && n < 1;
}

function mamAnadidoElegir(n) { MAM_AN.n = n; mamAnadidoPintar(); }
function mamAnadidoPaso(delta) { MAM_AN.n = Math.max(0, Math.min(15, MAM_AN.n + delta)); mamAnadidoPintar(); }
function mamAnadidoEscribir() {
  const v = parseInt(document.getElementById("mamAnadidoOtro").value, 10);
  MAM_AN.n = isNaN(v) ? 0 : Math.max(0, Math.min(15, v));
  mamAnadidoPintar();
}

function mamAnadidoConfirmar() {
  const n = MAM_AN.n;
  if (MAM_AN.modo === "anunciar") {
    if (n < 1 || n > 15) return EOF.toast("El tiempo añadido debe ser un número entre 1 y 15.", "error");
    return mamEnviarAnadido(n);
  }
  // Descanso / final: devuelve los minutos a quien abrió el selector.
  const resolver = MAM_AN.resolver;
  MAM_AN.resolver = null;
  document.getElementById("mamModalAnadido")?.classList.remove("mam-abierto");
  if (resolver) resolver(n);
}

function mamCerrarModalAnadido() {
  document.getElementById("mamModalAnadido")?.classList.remove("mam-abierto");
  // Cancelar en descanso/final: la promesa se resuelve con null.
  if (MAM_AN.resolver) { const r = MAM_AN.resolver; MAM_AN.resolver = null; r(null); }
}

async function mamEnviarAnadido(minutos) {
  if (!MAM_RESULTADO) return;
  const parte = MAM_AN.parte;
  try {
    const { resultado } = await apiFetch(`/api/results/${MAM_RESULTADO.id}/cronometro`, {
      method: "POST",
      body: JSON.stringify({ accion: "anadido", parte, minutos }),
    });
    if (resultado) MAM_RESULTADO = resultado;
    mamCerrarModalAnadido();
    // Recarga también los eventos: se ve el nuevo "Tiempo añadido +N'" y, si
    // el cron acababa de poner el descanso automático, el servidor lo retira.
    await recargarResultadoYEventos();
    renderBotoneraMinutoAMinuto();
    actualizarRelojEnPantalla();
    EOF.toast(minutos > 0
      ? `Añadido de +${minutos}' anunciado: ${parte === 1 ? "el descanso" : "el final"} se pondrá solo en el ${parte === 1 ? 45 : 90}+${minutos}`
      : "Añadido quitado", "exito");
  } catch (err) {
    EOF.toast("Error: " + err.message, "error");
  }
}

async function mamPitarDescanso() {
  const añadido = await mamPedirAnadido(1, "descanso");
  if (añadido === null) return; // cancelado
  const minutoPausa = 45 + añadido;
  const ok = await mamPausarCronometro(minutoPausa);
  if (!ok) return; // si no se ha podido pausar en el servidor, no se registra el evento
  await registrarEventoMinutoAMinuto("descanso", null, {
    minutoForzado: 45,
    minutoExtraForzado: añadido > 0 ? añadido : null,
  });
  renderBotoneraMinutoAMinuto();
}

async function mamComenzarSegundaParte() {
  // La 2ª parte arranca SIEMPRE en el 45, aunque el descanso se pitara en 45+N.
  const ok = await mamReanudarCronometro(45, true);
  if (!ok) return;
  // El evento "Comienza la 2ª parte" se etiqueta SIEMPRE como 45' (sin
  // añadido), aunque el descanso se pitara en "45+2'": el reloj
  // también retoma en el 45, y el descanso queda en el timeline en 45+2'. Para que aun así quede DESPUÉS del "Descanso" (45+N), el
  // ORDER BY de los eventos del backend coloca siempre "fin_descanso"
  // detrás de todo lo que lleve minuto 45 (con o sin añadido), y "orden: 1"
  // lo mantiene detrás de "Descanso" cuando comparten minuto y extra.
  await registrarEventoMinutoAMinuto("fin_descanso", null, {
    minutoForzado: 45,
    minutoExtraForzado: null,
    orden: 1,
  });
  renderBotoneraMinutoAMinuto();
}

async function mamPitarFinal() {
  const añadido = await mamPedirAnadido(2, "final");
  if (añadido === null) return; // cancelado
  const confirmadoFinal = window.EOFModalesPartido && MAM_RESULTADO
    ? await EOFModalesPartido.confirmarFinalizar(MAM_RESULTADO) // modal bonito (modales-partido.js)
    : await EOF.confirmar("¿Dar el partido por finalizado? El resultado pasará a estado \"Finalizado\".", { textoConfirmar: "Finalizar" });
  if (!confirmadoFinal) return;
  if (!MAM_RESULTADO) {
    return EOF.toast("El panel de Minuto a Minuto se ha cerrado. Ábrelo de nuevo para continuar.", "error");
  }
  const minuto = minutoEnVivo();
  const ok = await mamPausarCronometro(minuto);
  if (!ok) return;
  // Reloj en 94' y 4 de añadido => 90+4', no 94+4'.
  const dividido = dividirMinutoConAñadido(minuto, null, true);
  await registrarEventoMinutoAMinuto("fin_partido", null, {
    minutoForzado: dividido.minuto,
    minutoExtraForzado: dividido.minutoExtra ?? (añadido > 0 ? añadido : null),
    minutoManual: true,
  });
  if (MAM_RESULTADO) MAM_RESULTADO.estado = "finalizado";
  renderBotoneraMinutoAMinuto();
}

// Marcar/cambiar el MVP (jugador destacado) directamente desde el panel
// de Minuto a Minuto, sin tener que salir a "Editar" el resultado. Solo
// se ofrece una vez el partido está finalizado (ver renderBotoneraMinutoAMinuto),
// aunque el endpoint del backend no lo exige. Usa el mismo endpoint
// ligero PUT /api/results/:id/mvp que el panel normal de edición.
async function mamMarcarMvp() {
  if (!MAM_RESULTADO) return;
  const equipo = await EOF.preguntar(
    `¿De qué equipo es el MVP? Escribe "local" (${MAM_RESULTADO.equipo_local}) o "visitante" (${MAM_RESULTADO.equipo_visitante}):`,
    MAM_RESULTADO.mvp_equipo || "local",
    { placeholder: "local o visitante" }
  );
  if (equipo === null) return; // cancelado
  const equipoNormalizado = equipo.trim().toLowerCase();
  if (!["local", "visitante"].includes(equipoNormalizado)) {
    return EOF.toast("El equipo debe ser \"local\" o \"visitante\"", "error");
  }
  const { dorsal, nombre } = separarDorsalYJugadorMAM(MAM_RESULTADO.mvp_jugador);
  const valorPrevio = combinarDorsalYJugador(dorsal, nombre) || "";
  const jugadorTexto = await EOF.preguntar("Dorsal y/o nombre del jugador MVP:", valorPrevio, { placeholder: "Ej. 9 · Rodrigo" });
  if (jugadorTexto === null) return; // cancelado
  const jugador = jugadorTexto.trim();
  if (!jugador) return EOF.toast("Falta el dorsal y/o el nombre del jugador", "error");
  try {
    await apiFetch(`/api/results/${MAM_RESULTADO.id}/mvp`, {
      method: "PUT",
      body: JSON.stringify({ mvp_jugador: jugador, mvp_equipo: equipoNormalizado }),
    });
    MAM_RESULTADO.mvp_jugador = jugador;
    MAM_RESULTADO.mvp_equipo = equipoNormalizado;
    EOF.toast("MVP guardado", "exito");
    renderBotoneraMinutoAMinuto();
  } catch (err) {
    EOF.toast("Error: " + err.message, "error");
  }
}

async function mamQuitarMvp() {
  if (!MAM_RESULTADO) return;
  if (!(await EOF.confirmar("¿Quitar el MVP de este partido?", { textoConfirmar: "Quitar" }))) return;
  try {
    await apiFetch(`/api/results/${MAM_RESULTADO.id}/mvp`, {
      method: "PUT",
      body: JSON.stringify({ mvp_jugador: null, mvp_equipo: null }),
    });
    MAM_RESULTADO.mvp_jugador = null;
    MAM_RESULTADO.mvp_equipo = null;
    EOF.toast("MVP eliminado", "exito");
    renderBotoneraMinutoAMinuto();
  } catch (err) {
    EOF.toast("Error: " + err.message, "error");
  }
}

function actualizarCabeceraMinutoAMinuto() {
  const r = MAM_RESULTADO;
  const marcador = document.getElementById("mamMarcador");
  if (marcador) {
    const hayPenaltis = r.penaltis_local !== null && r.penaltis_local !== undefined && r.penaltis_visitante !== null && r.penaltis_visitante !== undefined;
    marcador.innerHTML = `${r.goles_local ?? 0} - ${r.goles_visitante ?? 0}${hayPenaltis ? `<span class="mam-penaltis-marcador">(${r.penaltis_local} - ${r.penaltis_visitante} pen.)</span>` : ""}`;
  }
  actualizarRelojEnPantalla();
}

// Progreso del añadido anunciado (0-100) y texto del estado en vivo de la
// tarjeta "Tiempo añadido". Se calculan con el reloj SIN tope (mamMinutoBruto)
// para que el tramo ya jugado y los minutos que quedan sean reales.
function mamPorcentajeAnadido(parte, n) {
  if (!n) return 0;
  const base = parte === 2 ? 90 : 45;
  const jugados = Math.max(0, Math.min(n, mamMinutoBruto() - base));
  return Math.round((jugados / n) * 100);
}

function mamTextoEstadoAnadido(parte, n) {
  const base = parte === 2 ? 90 : 45;
  const quedan = base + n - mamMinutoBruto();
  if (quedan <= 0) return `Fin del añadido en el ${base}+${n}' · parando el reloj…`;
  return `Se parará solo en el ${base}+${n}'`;
}

// Refresca (sin repintar toda la lista) la cuenta atrás y la barra de la
// tarjeta de añadido activa. Se llama desde el tick del reloj.
function mamActualizarEventoAnadido() {
  const tarjeta = document.querySelector("#mamTimeline .mam-evento-anadido.activo");
  if (!tarjeta) return;
  const parte = Number(tarjeta.dataset.mamAnParte);
  const n = Number(tarjeta.dataset.mamAnN);
  const texto = tarjeta.querySelector("[data-mam-an-estado]");
  const barra = tarjeta.querySelector("[data-mam-an-barra]");
  const nuevoTexto = mamTextoEstadoAnadido(parte, n);
  if (texto && texto.textContent !== nuevoTexto) texto.textContent = nuevoTexto;
  if (barra) barra.style.width = `${mamPorcentajeAnadido(parte, n)}%`;
}

function renderTimelineMinutoAMinuto() {
  const cont = document.getElementById("mamTimeline");
  if (!cont) return;
  // La tanda de penaltis se gestiona y se muestra en su propio bloque
  // (ver mamAbrirTandaPenaltis / renderTandaPenaltisMAM), no aquí: su
  // "minuto" es el número de lanzamiento, no un minuto real de partido.
  const eventosTimeline = MAM_EVENTOS.filter((ev) => !MAM_TIPOS_TANDA_PENALTIS.includes(ev.tipo));
  if (!eventosTimeline.length) {
    cont.innerHTML = `<p class="mam-sin-eventos">Todavía no se ha registrado ningún evento.</p>`;
    return;
  }
  // Más recientes primero, para ver de un vistazo lo último que ha pasado.
  const eventos = [...eventosTimeline].reverse();
  cont.innerHTML = eventos.map((ev) => {
    const sinEquipo = MAM_TIPOS_SIN_EQUIPO.includes(ev.tipo) || ev.equipo === "ninguno";
    const nombreEquipo = ev.equipo === "local" ? MAM_RESULTADO.equipo_local : MAM_RESULTADO.equipo_visitante;
    let detalle = "";
    if (ev.tipo === "cambio") {
      const entra = ev.jugador ? escapeHtml(ev.jugador) : "";
      const sale = ev.jugador_sale ? escapeHtml(ev.jugador_sale) : "";
      detalle = [entra && `Entra ${entra}`, sale && `Sale ${sale}`].filter(Boolean).join(" · ");
    } else if (ev.tipo === "gol" || ev.tipo === "gol_var") {
      const marcador = ev.jugador ? escapeHtml(ev.jugador) : "";
      const asistencia = ev.jugador_asistencia ? `Asistencia: ${escapeHtml(ev.jugador_asistencia)}` : "";
      // En "gol_var" se aclara si ha bajado el marcador o no, para que
      // quede claro en el timeline si ese gol anulado llegó a restar un
      // gol o solo se registró como incidencia.
      const notaBajarGol = ev.tipo === "gol_var" ? (ev.bajar_gol ? "Ha bajado 1 gol del marcador" : "No ha modificado el marcador") : "";
      detalle = [marcador, asistencia, notaBajarGol].filter(Boolean).join(" · ");
    } else if (ev.tipo === "gol_pp") {
      const marcador = ev.jugador ? escapeHtml(ev.jugador) : "";
      detalle = [marcador, "Gol para el rival"].filter(Boolean).join(" · ");
    } else if (ev.tipo === "var") {
      const motivo = MAM_VAR_MOTIVOS[ev.var_motivo] || "";
      const decision = MAM_VAR_DECISIONES[ev.var_decision] || "";
      const jugadorVar = ev.jugador ? escapeHtml(ev.jugador) : "";
      detalle = [motivo, decision, jugadorVar].filter(Boolean).join(" · ");
    } else if (ev.tipo === "anadido") {
      detalle = "";
    } else if (MAM_TIPOS_TARJETA.includes(ev.tipo)) {
      detalle = [ev.jugador ? escapeHtml(ev.jugador) : "", ev.motivo_tarjeta ? `Motivo: ${escapeHtml(ev.motivo_tarjeta)}` : ""].filter(Boolean).join(" · ");
    } else if (ev.jugador) {
      detalle = escapeHtml(ev.jugador);
    }
    if (ev.tipo === "anadido") {
      // Tarjeta propia: minutos grandes, hasta dónde llega, cuánto queda (en
      // vivo, ver mamActualizarEventoAnadido) y si ya ha terminado.
      const parteEv = ev.minuto === 45 ? 1 : 2;
      const nEv = parseInt(ev.jugador, 10) || 0;
      const activo = mamAnadidoAnunciado(parteEv) === nEv && nEv > 0;
      const corriendoEv = MAM_RESULTADO && MAM_RESULTADO.estado === "en_juego";
      const vivo = activo && corriendoEv;
      const estado = vivo
        ? `<span class="mam-an-ev-estado vivo" data-mam-an-estado>${mamTextoEstadoAnadido(parteEv, nEv)}</span>`
        : `<span class="mam-an-ev-estado cerrado">✔ ${parteEv}ª parte · terminó en el ${ev.minuto}+${nEv}'</span>`;
      const barra = vivo
        ? `<span class="mam-an-ev-barra" aria-hidden="true"><i data-mam-an-barra style="width:${mamPorcentajeAnadido(parteEv, nEv)}%"></i></span>`
        : "";
      return `
      <div class="mam-evento-item mam-evento-anadido${vivo ? " activo" : " terminado"}" ${vivo ? `data-mam-an-parte="${parteEv}" data-mam-an-n="${nEv}"` : ""}>
        <span class="mam-an-ev-icono" aria-hidden="true">⏱</span>
        <span class="mam-evento-texto">
          <b>Tiempo añadido</b><span class="mam-an-ev-n">+${nEv}'</span>
          ${estado}
          ${barra}
        </span>
        ${vivo ? `<button type="button" class="mam-evento-editar" title="Cambiar el añadido" onclick="mamAnunciarAnadido(${parteEv})">✎</button>` : ""}
        <button type="button" class="mam-evento-eliminar" title="Eliminar" onclick="mamEliminarEvento(${ev.id})">✕</button>
      </div>`;
    }
    return `
      <div class="mam-evento-item mam-evento-${ev.tipo}${ev.tipo === "gol" && ev.es_penalti ? " mam-evento-penalti" : ""}">
        <span class="mam-evento-minuto">${ev.minuto_extra ? `${ev.minuto}+${ev.minuto_extra}'` : `${ev.minuto}'`}</span>
        <span class="mam-evento-texto">
          <b>${escapeHtml(mamEtiquetaTipo(ev.tipo, !!ev.es_penalti))}</b>
          ${sinEquipo ? "" : ` · ${escapeHtml(nombreEquipo)}`}
          ${detalle ? ` · ${detalle}` : ""}
        </span>
        <button type="button" class="mam-evento-editar" title="Corregir" onclick="mamAbrirFormularioEdicionEventoPorId(${ev.id})">✎</button>
        <button type="button" class="mam-evento-eliminar" title="Eliminar" onclick="mamEliminarEvento(${ev.id})">✕</button>
      </div>`;
  }).join("");
}

// ---------- Tanda de penaltis ----------
// Se abre con su propio botón/modal en la botonera (normalmente tras
// "Final del partido" en un partido eliminatorio que acaba empatado,
// aunque no se obliga a que el partido esté ya finalizado, por si se
// quiere ir registrando la tanda a la vez). Cada lanzamiento se guarda
// como un evento con "minuto" = número de orden (1º, 2º, 3º...), y el
// backend recalcula penaltis_local/penaltis_visitante solo a partir de
// los marcados (ver recalcularPenaltisDesdeEventos en el Worker).
function mamAbrirTandaPenaltis() {
  if (!MAM_RESULTADO) return;
  document.getElementById("mamModalTanda").classList.add("mam-abierto");
  renderTandaPenaltisMAM();
  mamPrepararSiguienteLanzamiento();
}

function mamCerrarTandaPenaltis() {
  document.getElementById("mamModalTanda")?.classList.remove("mam-abierto");
}

// Precarga el formulario con el siguiente número de lanzamiento (uno más
// que el último registrado) y alterna el equipo propuesto (local,
// visitante, local...), ya que en una tanda real se van alternando los
// lanzamientos.
function mamPrepararSiguienteLanzamiento() {
  const lanzamientos = MAM_EVENTOS.filter((ev) => MAM_TIPOS_TANDA_PENALTIS.includes(ev.tipo));
  const siguienteOrden = lanzamientos.length + 1;
  const ultimoEquipo = lanzamientos.length ? [...lanzamientos].sort((a, b) => a.minuto - b.minuto).pop().equipo : "visitante";
  document.getElementById("mamTandaId").value = "";
  document.getElementById("mamTandaOrden").value = siguienteOrden;
  document.getElementById("mamTandaEquipo").value = ultimoEquipo === "local" ? "visitante" : "local";
  document.getElementById("mamTandaResultado").value = "penalti_marcado";
  document.getElementById("mamTandaDorsal").value = "";
  document.getElementById("mamTandaJugador").value = "";
  document.querySelector("#mamFormTanda .btn-primari").textContent = "Añadir lanzamiento";
}

async function mamGuardarTanda(e) {
  e.preventDefault();
  if (!MAM_RESULTADO) return;
  const id = document.getElementById("mamTandaId").value;
  const orden = parseInt(document.getElementById("mamTandaOrden").value, 10);
  if (isNaN(orden) || orden < 1) return EOF.toast("Falta el número de lanzamiento", "error");
  const body = {
    equipo: document.getElementById("mamTandaEquipo").value,
    tipo: document.getElementById("mamTandaResultado").value,
    minuto: orden,
    jugador: combinarDorsalYJugador(document.getElementById("mamTandaDorsal").value, document.getElementById("mamTandaJugador").value),
  };
  try {
    if (id) {
      await apiFetch(`/api/results/${MAM_RESULTADO.id}/eventos/${id}`, { method: "PUT", body: JSON.stringify(body) });
    } else {
      await apiFetch(`/api/results/${MAM_RESULTADO.id}/eventos`, { method: "POST", body: JSON.stringify(body) });
    }
    await recargarResultadoYEventos();
    renderTandaPenaltisMAM();
    mamPrepararSiguienteLanzamiento();
  } catch (err) {
    EOF.toast("Error: " + err.message, "error");
  }
}

function mamEditarLanzamientoTanda(eventoId) {
  const ev = MAM_EVENTOS.find((e) => e.id === eventoId);
  if (!ev) return;
  document.getElementById("mamTandaId").value = ev.id;
  document.getElementById("mamTandaOrden").value = ev.minuto;
  document.getElementById("mamTandaEquipo").value = ev.equipo;
  document.getElementById("mamTandaResultado").value = ev.tipo;
  // Usar la copia local (separarDorsalYJugadorMAM), no la de admin.js: es
  // la que se usa en el resto de este archivo precisamente para no
  // depender de su orden de carga (ver comentario junto a su definición).
  const { dorsal, nombre } = separarDorsalYJugadorMAM(ev.jugador);
  document.getElementById("mamTandaDorsal").value = dorsal;
  document.getElementById("mamTandaJugador").value = nombre;
  document.querySelector("#mamFormTanda .btn-primari").textContent = "Guardar cambios";
}

async function mamEliminarLanzamientoTanda(eventoId) {
  if (!MAM_RESULTADO) return;
  if (!(await EOF.confirmar("¿Eliminar este lanzamiento de la tanda?", { peligroso: true, textoConfirmar: "Eliminar" }))) return;
  try {
    await apiFetch(`/api/results/${MAM_RESULTADO.id}/eventos/${eventoId}`, { method: "DELETE" });
    await recargarResultadoYEventos();
    renderTandaPenaltisMAM();
    mamPrepararSiguienteLanzamiento();
  } catch (err) {
    EOF.toast("Error: " + err.message, "error");
  }
}

function renderTandaPenaltisMAM() {
  const cont = document.getElementById("mamListaTanda");
  if (!cont) return;
  const r = MAM_RESULTADO;
  const lanzamientos = [...MAM_EVENTOS].filter((ev) => MAM_TIPOS_TANDA_PENALTIS.includes(ev.tipo)).sort((a, b) => a.minuto - b.minuto);
  const marcadorTanda = document.getElementById("mamTandaMarcador");
  if (marcadorTanda) {
    const hayPenaltis = r.penaltis_local !== null && r.penaltis_local !== undefined && r.penaltis_visitante !== null && r.penaltis_visitante !== undefined;
    marcadorTanda.textContent = hayPenaltis ? `${r.penaltis_local} - ${r.penaltis_visitante}` : "0 - 0";
  }
  if (!lanzamientos.length) {
    cont.innerHTML = `<p class="mam-sin-eventos">Todavía no se ha registrado ningún lanzamiento.</p>`;
    return;
  }
  cont.innerHTML = lanzamientos.map((ev) => {
    const marcado = ev.tipo === "penalti_marcado";
    const nombreEquipo = ev.equipo === "local" ? r.equipo_local : r.equipo_visitante;
    return `
      <div class="mam-evento-item mam-evento-tanda ${marcado ? "mam-tanda-marcado" : "mam-tanda-fallado"}">
        <span class="mam-evento-minuto">${ev.minuto}º</span>
        <span class="mam-evento-texto">
          <b>${marcado ? "Marcado" : "Fallado / parado"}</b> · ${escapeHtml(nombreEquipo)}
          ${ev.jugador ? ` · ${escapeHtml(ev.jugador)}` : ""}
        </span>
        <button type="button" class="mam-evento-editar" title="Editar" onclick="mamEditarLanzamientoTanda(${ev.id})">✎</button>
        <button type="button" class="mam-evento-eliminar" title="Eliminar" onclick="mamEliminarLanzamientoTanda(${ev.id})">✕</button>
      </div>`;
  }).join("");
}

// ---------- Reapertura automática tras recargar ----------
// Si al recargar la página había un panel de Minuto a Minuto abierto
// para un partido concreto, se reabre solo, en vez de dejar al redactor
// de vuelta en la tabla de resultados sin más (que era muy fácil perder
// de vista el partido en curso con un F5 sin querer). Se lanza en un
// pequeño timeout porque admin.js necesita terminar primero de
// comprobar la sesión y cargar la tabla de resultados: abrirPanelMinutoAMinuto
// depende de apiFetch, cargarPermisosTemporalesVigentes y
// puedeGestionarResultado, todo ello inicializado en ese arranque.
(function reabrirPanelMinutoAMinutoTrasRecarga() {
  // Si se ha entrado con panel.html?minuto_a_minuto=<id> (ver
  // abrirMinutoAMinutoDesdeUrl en admin.js, que ya se ha ejecutado antes
  // que este bloque porque admin.js se carga primero), ese id manda: no
  // hay que competir con lo último que hubiera en localStorage de una
  // sesión anterior en OTRA pestaña, que podría ser un partido distinto.
  if (new URLSearchParams(location.search).get("minuto_a_minuto")) return;
  let resultadoId;
  try { resultadoId = sessionStorage.getItem(MAM_STORAGE_KEY); } catch { return; }
  if (!resultadoId) return;
  const intentarAbrir = () => {
    if (typeof apiFetch !== "function" || !document.getElementById("panelMinutoAMinuto")) {
      return setTimeout(intentarAbrir, 200);
    }
    abrirPanelMinutoAMinuto(resultadoId);
  };
  setTimeout(intentarAbrir, 300);
})();
