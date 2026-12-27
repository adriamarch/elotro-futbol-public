// Plantilla de un club, SOLO con datos de Flashscore: la plantilla (js/plantilla-lp.js) y,
// de data/estadisticas/{competicion}.json, el grupo y la lista de clubes del selector.
const COMPETICIONES_PLANTILLA = {
  hypermotion: "LaLiga Hypermotion",
  primera_federacion: "Primera Federación",
  segunda_federacion: "Segunda Federación",
};
const PARAMS_PL = new URLSearchParams(location.search);
const COMP_PL = COMPETICIONES_PLANTILLA[PARAMS_PL.get("c")] ? PARAMS_PL.get("c") : "hypermotion";
let clubPl = (PARAMS_PL.get("club") || "").slice(0, 120);
let DATOS_PL = null;
let LP_DOC = null; // plantilla completa de Flashscore (opcional, ver plantilla-lp.js)
let peticionPl = 0;

const contPl = document.getElementById("plantillaCont");
const notaPl = document.getElementById("plantillaNota");
const selClubPl = document.getElementById("plantillaClub");
document.getElementById("plantillaVolver").href = `${baseHref()}estadisticas?c=${encodeURIComponent(COMP_PL)}${clubPl ? "&club=" + encodeURIComponent(clubPl) : ""}`;

fijarSeoBasico({
  titulo: `${clubPl || "Plantilla"} — plantilla | ELOTROFÚTBOLTV`,
  descripcion: `Plantilla completa de ${clubPl || "cada club"}: jugadores, edades, partidos, minutos, goles y tarjetas.`,
  urlPath: rutaCanonicaPl(),
});

// Dirección canónica de la plantilla: sin parámetros de más (temp, orden...) para no duplicar páginas.
function rutaCanonicaPl() {
  return clubPl ? `/plantilla?c=${encodeURIComponent(COMP_PL)}&club=${encodeURIComponent(clubPl)}` : "/plantilla";
}

function urlPlantilla() {
  const p = new URLSearchParams({ c: COMP_PL, club: clubPl });
  return `${location.pathname}?${p.toString()}`;
}

function pintarPlantilla() {
  const d = DATOS_PL;
  if (!d) return;
  const compNombre = COMPETICIONES_PLANTILLA[d.competicion] || "";
  fijarSeoBasico({
    titulo: `${d.club} — plantilla | ELOTROFÚTBOLTV`,
    descripcion: `Plantilla completa de ${d.club}${compNombre ? " en " + compNombre : ""}: jugadores, edades, partidos, minutos, goles y tarjetas.`,
    urlPath: rutaCanonicaPl(),
  });
  // Por si una versión anterior de la página dejó un noindex puesto.
  const metaRobotsPl = document.querySelector('meta[name="robots"]');
  if (metaRobotsPl && /noindex/.test(metaRobotsPl.content)) metaRobotsPl.remove();
  if (!LP_DOC) {
    contPl.innerHTML = estadoHTML({
      titulo: "Plantilla no disponible",
      texto: "Todavía no tenemos la plantilla de este club.",
    });
    notaPl.hidden = true;
    return;
  }
  contPl.innerHTML = `
    <header class="plantilla-cabecera">
      <img class="plantilla-escudo" src="${getEscudoUrl(d.club, d.escudo_url)}" alt="Escudo de ${escapeHtml(d.club)}" onerror="manejarErrorEscudo(this);">
      <div>
        <h1>${escapeHtml(d.club)}</h1>
        <p class="plantilla-sub">${[compNombre, d.grupo, LP_DOC.temporada].filter(Boolean).map(escapeHtml).join(" · ")} · <a href="${enlaceEquipoHref(d.club, d.competicion)}">Ver noticias del club</a></p>
      </div>
    </header>
    ${lpHtmlPlantilla(LP_DOC)}`;
  notaPl.hidden = true;
}

function poblarClubesPl(clubes) {
  const lista = (clubes || []).filter(Boolean);
  if (clubPl && !lista.includes(clubPl)) lista.unshift(clubPl);
  selClubPl.innerHTML = lista.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join("");
  selClubPl.value = clubPl;
}

let LIGA_PL = null;
async function cargarLigaPl() {
  if (LIGA_PL) return LIGA_PL;
  try {
    const res = await fetch(`${baseHref()}data/estadisticas/${COMP_PL}.json`);
    if (res.ok && /json/i.test(res.headers.get("Content-Type") || "")) LIGA_PL = await res.json();
  } catch (e) { /* sin lista de clubes: se ve igualmente la plantilla pedida */ }
  return LIGA_PL;
}

async function cargarPlantilla(silencioso = false) {
  if (!clubPl) {
    contPl.innerHTML = estadoHTML({
      titulo: "Elige un club",
      texto: "El enlace no indica ningún club. Elígelo desde las estadísticas.",
      tipo: "error",
      cta: `<a href="${baseHref()}estadisticas" class="btn-volver">Ir a estadísticas</a>`,
    });
    return;
  }
  const id = ++peticionPl;
  if (!silencioso) contPl.innerHTML = spinnerHTML();
  try {
    const [lp, liga] = await Promise.all([lpCargarPlantilla(clubPl), cargarLigaPl()]); // ninguna lanza: null si no hay datos
    if (id !== peticionPl) return;
    const clubes = (liga && liga.clubes) || [];
    DATOS_PL = { club: clubPl, competicion: COMP_PL, escudo_url: null, grupo: (clubes.find((c) => c.c === clubPl) || {}).g || (lp && lp.grupo) || null };
    LP_DOC = lp;
    poblarClubesPl(clubes.map((c) => c.c).sort((a, b) => a.localeCompare(b, "es")));
    pintarPlantilla();
  } catch (err) {
    if (id !== peticionPl || silencioso) return;
    contPl.innerHTML = estadoHTML({
      titulo: "No se ha podido conectar",
      texto: "Ha habido un problema al cargar la plantilla. Comprueba tu conexión e inténtalo de nuevo.",
      tipo: "error",
      cta: `<a href="javascript:location.reload()" class="btn-volver">Reintentar</a>`,
    });
  }
}

selClubPl.addEventListener("change", () => {
  clubPl = selClubPl.value;
  history.replaceState(null, "", urlPlantilla());
  cargarPlantilla();
});
cargarPlantilla();
