// Ficha de jugador, SOLO con datos de Flashscore: ?c=hypermotion&e=cd-tenerife&f=zc8vwd36
// (la enlazan /estadisticas y /plantilla). Sale de dos ficheros estáticos: data/jugadores/{club}.json (la
// plantilla del club) y data/estadisticas/{competicion}.json (para los puestos en la liga).
const COMPETICIONES_FICHA = {
  hypermotion: "LaLiga Hypermotion",
  primera_federacion: "Primera Federación",
  segunda_federacion: "Segunda Federación",
};
const PARAMS_FICHA = new URLSearchParams(location.search);
const COMP_FICHA = COMPETICIONES_FICHA[PARAMS_FICHA.get("c")] ? PARAMS_FICHA.get("c") : "";
const CLUB_FS = /^[a-z0-9-]{1,80}$/.test(PARAMS_FICHA.get("e") || "") ? PARAMS_FICHA.get("e") : "";
const ID_FS = /^[A-Za-z0-9]{4,24}$/.test(PARAMS_FICHA.get("f") || "") ? PARAMS_FICHA.get("f") : "";
const TIPO_VUELTA = PARAMS_FICHA.get("t") || "goleadores";
const contFicha = document.getElementById("fichaCont");
const URL_FLASHSCORE = /^https:\/\/(www\.)?flashscore\.(com|es)\//;

function rutaCanonicaFicha() {
  return `/jugador?c=${encodeURIComponent(COMP_FICHA)}&e=${encodeURIComponent(CLUB_FS)}&f=${encodeURIComponent(ID_FS)}`;
}

fijarSeoBasico({
  titulo: "Ficha de jugador | ELOTROFÚTBOLTV",
  descripcion: "Ficha de jugador: partidos, minutos, goles, asistencias y tarjetas de la temporada.",
  urlPath: rutaCanonicaFicha(),
  noindex: !ID_FS,
});

function enlaceVolverEstadisticas() {
  const q = new URLSearchParams();
  if (COMP_FICHA) q.set("c", COMP_FICHA);
  q.set("t", TIPO_VUELTA);
  return `${baseHref()}estadisticas?${q.toString()}`;
}
function enlacePlantillaClub(club, comp) {
  return `${baseHref()}plantilla?c=${encodeURIComponent(comp)}&club=${encodeURIComponent(club)}`;
}

function fechaLarga(f) {
  const m = String(f || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return "";
  return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).toLocaleDateString("es-ES", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}
const n1 = (v) => Number(v || 0).toLocaleString("es-ES");
const dec2 = (v) => v.toLocaleString("es-ES", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const plural = (n, uno, varios) => `${n1(n)} ${n === 1 ? uno : varios}`;

// ---------- Piezas comunes ----------
// Las tarjetas se dibujan con CSS (un rectángulo de color), no con emojis.
const TARJETA_A = `<i class="tj tj-a" aria-hidden="true"></i>`;
const TARJETA_R = `<i class="tj tj-r" aria-hidden="true"></i>`;
const EVENTO = {
  gol: { txt: "Gol", html: "Gol" },
  asistencia: { txt: "Asistencia", html: "Asist." },
  amarilla: { txt: "Tarjeta amarilla", html: TARJETA_A },
  doble_amarilla: { txt: "Expulsión por doble amarilla", html: TARJETA_A + TARJETA_R },
  roja: { txt: "Tarjeta roja", html: TARJETA_R },
};

function migasHTML(partes) {
  return `<nav class="ficha-migas" aria-label="Migas de pan">${partes.filter(Boolean).join('<span aria-hidden="true">/</span>')}</nav>`;
}

// Franja de 3-4 cifras destacadas dentro de la cabecera.
function cifrasHeroHTML(items) {
  return `<dl class="ficha-hero-cifras">${items.map(([valor, et, fuerte]) =>
    `<div class="${fuerte ? "fuerte" : ""}"><dt>${et}</dt><dd>${valor}</dd></div>`).join("")}</dl>`;
}

// =====================================================================
//  FICHA DE FLASHSCORE
// =====================================================================
// Filiales cuya plantilla de Flashscore es la del primer equipo (mantener igual que LP_SIN_FICHA).
const FILIALES_SIN_FICHA = new Set(["bilbao-athletic", "real-madrid-castilla", "atletico-madrileno", "fc-barcelona-atletic", "valencia-mestalla"]);
const POS_CLASE = { Portero: "por", Defensa: "def", Centrocampista: "cen", Delantero: "del" };
const MIN_PARA_RATIOS = 270;      // por 90' solo con 3 partidos completos o más
const MIN_PARA_MEDIAS = 300;      // para entrar en la media de su puesto

const FILAS_STATS = [
  { k: "pj", et: "Partidos" },
  { k: "min", et: "Minutos" },
  { k: "gol", et: "Goles", ratio: true },
  { k: "as", et: "Asistencias", ratio: true },
  { k: "ta", et: "Amarillas", ratio: true },
  { k: "tr", et: "Rojas", ratio: true },
];

function compactar(p) {
  return { id: p.id, n: p.alias || p.nombre || "", d: p.dorsal, pos: p.posicion, pj: p.pj || 0, min: p.min || 0, gol: p.goles || 0, as: p.asistencias || 0, ta: p.ta || 0, tr: p.tr || 0, u: p.url };
}

// Puesto de «valor» dentro de «lista» (solo cuentan los que tienen más de 0).
function puesto(valor, lista, k) {
  if (!(valor > 0)) return null;
  const mayores = lista.filter((x) => x[k] > valor).length;
  const iguales = lista.filter((x) => x[k] === valor).length;
  return { pos: mayores + 1, empate: iguales > 1, de: lista.filter((x) => x[k] > 0).length };
}
function puestoHTML(r) {
  if (!r) return `<span class="ficha-nd">—</span>`;
  return `<span class="${r.pos <= 3 ? "ficha-top" : ""}" title="${r.empate ? "Empatado con otros jugadores" : ""}">${r.empate ? "=" : ""}${r.pos}.º</span><small> de ${r.de}</small>`;
}

const PLURAL_POS = { Portero: "porteros", Defensa: "defensas", Centrocampista: "centrocampistas", Delantero: "delanteros" };

// Media por 90' de los jugadores de la misma demarcación con minutos suficientes.
function mediaDelPuesto(listaComp, pos) {
  const grupo = listaComp.filter((x) => x.pos === pos && x.min >= MIN_PARA_MEDIAS);
  const minutos = grupo.reduce((a, x) => a + x.min, 0);
  if (grupo.length < 5 || !minutos) return null;
  const por90 = (k) => (grupo.reduce((a, x) => a + x[k], 0) / minutos) * 90;
  return { n: grupo.length, gol: por90("gol"), as: por90("as"), ta: por90("ta"), tr: por90("tr") };
}

// Un par de frases con lo esencial, escritas como las escribiría un redactor.
function resumenTexto(p, club) {
  if (!p.pj && !p.min) return `Todavía no tiene minutos con el ${club} esta temporada.`;
  const porPartido = p.pj ? Math.round(p.min / p.pj) : 0;
  let t = `${plural(p.pj, "partido", "partidos")} y ${plural(p.min, "minuto", "minutos")} con el ${club}`;
  if (p.pj > 1) t += `, ${porPartido} por partido`;
  t += ".";
  const aportes = [];
  if (p.gol) aportes.push(plural(p.gol, "gol", "goles"));
  if (p.as) aportes.push(plural(p.as, "asistencia", "asistencias"));
  if (aportes.length) {
    t += ` Suma ${aportes.join(" y ")}`;
    if (p.gol && p.min >= MIN_PARA_RATIOS) t += `: un gol cada ${n1(Math.round(p.min / p.gol))} minutos`;
    t += ".";
  } else if (p.pos !== "Portero" && p.min >= MIN_PARA_RATIOS) {
    t += " Aún no ha intervenido en ningún gol.";
  }
  if (p.tr) t += ` Ha visto ${plural(p.tr, "roja", "rojas")}.`;
  return t;
}

// Barras «peso en el equipo»: cada cifra frente al máximo del club en ese apartado.
function medidoresHTML(p, plantilla) {
  const defs = [
    { k: "pj", et: "Partidos" }, { k: "min", et: "Minutos" },
    { k: "gol", et: "Goles" }, { k: "as", et: "Asistencias" },
  ].filter((d) => !(p.pos === "Portero" && (d.k === "gol" || d.k === "as")));
  const filas = defs.map((d) => {
    const max = plantilla.reduce((m, x) => Math.max(m, x[d.k] || 0), 0);
    if (!max) return "";
    const v = p[d.k] || 0;
    const pct = Math.max(v ? 3 : 0, Math.round((v / max) * 100));
    const lider = v > 0 && v === max;
    return `
      <li class="ficha-medidor${lider ? " ficha-medidor--lider" : ""}">
        <span class="ficha-medidor-et">${d.et}</span>
        <span class="ficha-medidor-pista" aria-hidden="true"><span style="width:${pct}%"></span></span>
        <span class="ficha-medidor-val"><b>${n1(v)}</b><small> / ${n1(max)}</small></span>
      </li>`;
  }).join("");
  if (!filas) return "";
  return `
    <section class="ficha-bloque ficha-panel" aria-labelledby="fj-peso">
      <h2 class="ficha-titulo" id="fj-peso">Peso en el equipo</h2>
      <ul class="ficha-medidores">${filas}</ul>
      <p class="ficha-nota">Cada barra compara al jugador con el máximo de su club en ese apartado.</p>
    </section>`;
}

// Tarjetas dibujadas con CSS (el mismo recurso que en la ficha de la redacción).
function disciplinaHTML(p) {
  const trozo = (cls, n, et) => `<div class="ficha-disc ${n ? "" : "ficha-disc--cero"}"><i class="tj ${cls}" aria-hidden="true"></i><b>${n1(n)}</b><span>${et}</span></div>`;
  const por90 = p.min >= MIN_PARA_RATIOS && p.ta ? `<p class="ficha-nota">Una amarilla cada ${n1(Math.round(p.min / p.ta))} minutos.</p>` : "";
  return `
    <section class="ficha-bloque ficha-panel" aria-labelledby="fj-disc">
      <h2 class="ficha-titulo" id="fj-disc">Disciplina</h2>
      <div class="ficha-disc-fila">${trozo("tj-a", p.ta, p.ta === 1 ? "Amarilla" : "Amarillas")}${trozo("tj-r", p.tr, p.tr === 1 ? "Roja" : "Rojas")}</div>
      ${por90}
    </section>`;
}

// Mientras carga: esqueleto con la forma de la ficha (evita el salto de maquetación).
function esqueletoHTML() {
  return `<div class="ficha-esqueleto" role="status" aria-live="polite"><span class="sr-only">Cargando la ficha del jugador…</span>
    <div class="fe-cab"></div><div class="fe-linea"></div><div class="fe-fila"><div></div><div></div></div><div class="fe-tabla"></div></div>`;
}

// Datos estructurados (Person) para buscadores.
function jsonLdJugador(p, club, urlCanonica) {
  const o = {
    "@context": "https://schema.org", "@type": "Person", name: p.n, jobTitle: p.pos ? `Futbolista (${p.pos})` : "Futbolista",
    affiliation: { "@type": "SportsTeam", name: club, sport: "Soccer" }, url: urlCanonica,
  };
  if (p.u && URL_FLASHSCORE.test(p.u)) o.sameAs = [p.u];
  return JSON.stringify(o).replace(/</g, "\\u003c");
}

function activarCompartir() {
  const b = document.getElementById("fichaCompartir");
  if (!b) return;
  b.addEventListener("click", async () => {
    const url = location.href.split("#")[0];
    const titulo = document.title;
    try {
      if (navigator.share) { await navigator.share({ title: titulo, url }); return; }
      await navigator.clipboard.writeText(url);
      const t = b.textContent; b.textContent = "Enlace copiado ✓";
      setTimeout(() => { b.textContent = t; }, 1800);
    } catch (e) { /* cancelado por la persona o sin permisos */ }
  });
}

// =====================================================================
//  CARTA DE JUGADOR (valoración calculada con los datos de Flashscore)
// =====================================================================
const POS_ABREV = { Portero: "POR", Defensa: "DEF", Centrocampista: "MED", Delantero: "DEL" };
const MIN_PARA_NOTA = 270;      // por debajo no hay valoración: muestra demasiado pequeña

// Percentil (0-100) de «valor» entre los de su misma demarcación con minutos suficientes.
function percentilDe(valor, grupo, fn) {
  if (!grupo.length) return null;
  let menos = 0, iguales = 0;
  grupo.forEach((x) => { const v = fn(x); if (v < valor) menos++; else if (v === valor) iguales++; });
  return Math.round(((menos + iguales * 0.5) / grupo.length) * 100);
}

// Atributos 0-100 de la carta. Todo sale de PJ, MIN, G, A, TA y TR de Flashscore.
function atributosCarta(p, liga) {
  if (!(p.min >= MIN_PARA_NOTA)) return null;
  let grupo = liga.filter((x) => x.pos === p.pos && x.min >= MIN_PARA_MEDIAS);
  if (grupo.length < 8) grupo = liga.filter((x) => x.min >= MIN_PARA_MEDIAS);
  if (grupo.length < 8) return null;
  const p90 = (x, k) => (x[k] / x.min) * 90;
  const disc = (x) => ((x.ta + 2 * x.tr) / x.min) * 90;
  const base = [
    { k: "PAR", et: "Partidos", v: percentilDe(p.pj, grupo, (x) => x.pj) },
    { k: "MIN", et: "Minutos", v: percentilDe(p.min, grupo, (x) => x.min) },
    { k: "REG", et: "Minutos por partido", v: percentilDe(p.min / Math.max(1, p.pj), grupo, (x) => x.min / Math.max(1, x.pj)) },
    { k: "DIS", et: "Disciplina", v: 100 - percentilDe(disc(p), grupo, disc) },
  ];
  const ataque = p.pos === "Portero" ? [] : [
    { k: "GOL", et: "Gol", v: percentilDe(p90(p, "gol"), grupo, (x) => p90(x, "gol")) },
    { k: "ASI", et: "Asistencias", v: percentilDe(p90(p, "as"), grupo, (x) => p90(x, "as")) },
  ];
  const lista = p.pos === "Portero" ? base : [ataque[0], ataque[1], ...base];
  return lista;
}

// Media 40-99 a partir de los atributos; los de ataque pesan más en los delanteros, etc.
function notaCarta(attrs, pos) {
  if (!attrs) return null;
  const peso = (a) => (pos === "Delantero" && (a.k === "GOL" || a.k === "ASI") ? 2
    : pos === "Centrocampista" && a.k === "ASI" ? 1.6
    : pos === "Defensa" && (a.k === "DIS" || a.k === "REG") ? 1.4
    : pos === "Portero" && (a.k === "REG" || a.k === "MIN") ? 1.5 : 1);
  const tot = attrs.reduce((m, a) => m + peso(a), 0);
  const media = attrs.reduce((m, a) => m + a.v * peso(a), 0) / tot;
  // Sin paradas ni goles encajados en Flashscore, el portero solo se valora por presencia: techo más bajo.
  return Math.round(40 + media * (pos === "Portero" ? 0.5 : 0.59));
}
const tierDe = (n) => (n === null ? "base" : n >= 85 ? "elite" : n >= 72 ? "oro" : n >= 60 ? "plata" : "bronce");
const TIER_NOMBRE = { base: "Sin valoración", bronce: "Bronce", plata: "Plata", oro: "Oro", elite: "Élite" };

function siluetaSvg() {
  return `<svg class="fc-silueta" viewBox="0 0 120 150" aria-hidden="true"><defs><linearGradient id="fcSil" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="currentColor" stop-opacity=".55"/><stop offset="1" stop-color="currentColor" stop-opacity=".05"/></linearGradient></defs><circle cx="60" cy="40" r="25" fill="url(#fcSil)"/><path d="M8 150c2-38 22-62 52-62s50 24 52 62Z" fill="url(#fcSil)"/></svg>`;
}

function cartaHTML({ p, club, escudo, attrs, nota, compNombre }) {
  const tier = tierDe(nota);
  const abrev = POS_ABREV[p.pos] || "JUG";
  const celdas = attrs ? attrs.map((a) => `<div class="fc-attr"><b>${a.v}</b><span>${a.k}</span></div>`).join("") : "";
  const vacio = attrs ? "" : `<p class="fc-vacio">Valoración desde ${MIN_PARA_NOTA} minutos jugados</p>`;
  const hayDorsal = p.d !== null && p.d !== undefined && p.d !== "";
  const resumen = `Carta de ${p.n}, ${club}. ${nota === null ? "Sin valoración todavía." : "Valoración " + nota + " sobre 99, nivel " + TIER_NOMBRE[tier] + "."}`;
  return `
    <div class="fc-carta-marco" id="fcCartaMarco">
      <article class="fc-carta fc-carta--${tier} fc-pos--${POS_CLASE[p.pos] || "otros"}" id="fcCarta" role="img" aria-label="${escapeHtml(resumen)}">
        <div class="fc-brillo" aria-hidden="true"></div>
        <header class="fc-carta-cab" aria-hidden="true">
          <div class="fc-nota"><b>${nota === null ? "—" : nota}</b><span>${abrev}</span></div>
          <img class="fc-escudo" src="${getEscudoUrl(club, escudo)}" alt="" onerror="manejarErrorEscudo(this);">
        </header>
        <div class="fc-retrato" aria-hidden="true">
          ${hayDorsal ? `<span class="fc-dorsal-gigante">${escapeHtml(String(p.d))}</span>` : ""}
          ${siluetaSvg()}
        </div>
        <div class="fc-nombre" aria-hidden="true">${escapeHtml(p.n)}</div>
        <div class="fc-franja" aria-hidden="true"><span>${escapeHtml(club)}</span><i></i><span>${TIER_NOMBRE[tier]}</span></div>
        <div class="fc-attrs" aria-hidden="true">${celdas}${vacio}</div>
      </article>
    </div>`;
}

// Radar SVG: un eje por atributo; el anillo discontinuo es la media de su puesto (percentil 50).
function radarHTML(attrs) {
  if (!attrs || attrs.length < 3) return "";
  const n = attrs.length, c = 150, R = 98;
  const punto = (i, f) => { const a = (-Math.PI / 2) + (i * 2 * Math.PI) / n; return [c + Math.cos(a) * R * f, c + Math.sin(a) * R * f]; };
  const poli = (f) => Array.from({ length: n }, (_, i) => punto(i, f).map((v) => v.toFixed(1)).join(",")).join(" ");
  const anillos = [0.25, 0.5, 0.75, 1].map((f) => `<polygon class="fc-rd-anillo${f === 0.5 ? " fc-rd-media" : ""}" points="${poli(f)}"/>`).join("");
  const ejes = attrs.map((_, i) => { const [x, y] = punto(i, 1); return `<line class="fc-rd-eje" x1="${c}" y1="${c}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}"/>`; }).join("");
  const datos = attrs.map((a, i) => punto(i, Math.max(0.04, a.v / 100)).map((v) => v.toFixed(1)).join(",")).join(" ");
  const nodos = attrs.map((a, i) => { const [x, y] = punto(i, Math.max(0.04, a.v / 100)); return `<circle class="fc-rd-nodo" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4"/>`; }).join("");
  const etiquetas = attrs.map((a, i) => { const [x, y] = punto(i, 1.2); const anc = x < c - 8 ? "end" : x > c + 8 ? "start" : "middle"; return `<text class="fc-rd-et" x="${x.toFixed(1)}" y="${(y + 4).toFixed(1)}" text-anchor="${anc}">${a.k} <tspan class="fc-rd-val">${a.v}</tspan></text>`; }).join("");
  const sr = attrs.map((a) => `${a.et}: ${a.v}`).join("; ");
  return `
    <figure class="fc-radar">
      <svg viewBox="-20 -6 340 312" role="img" aria-label="Radar de atributos. ${escapeHtml(sr)}">${anillos}${ejes}<polygon class="fc-rd-area" points="${datos}"/>${nodos}${etiquetas}</svg>
      <figcaption>Percentil frente a los de su puesto en la liga (50 = media). Índice propio con datos de Flashscore, no oficial.</figcaption>
    </figure>`;
}

function heroCartaHTML({ p, club, nombreComp, kicker, linea, cifras, attrs, nota, acciones }) {
  const chips = linea.filter(Boolean).map((c) => `<li class="ficha-chip">${c}</li>`).join("");
  return `
    <header class="fc-hero fc-hero--${POS_CLASE[p.pos] || "otros"}">
      <div class="fc-hero-carta">${cartaHTML({ p, club, escudo: null, attrs, nota, compNombre: nombreComp })}</div>
      <div class="fc-hero-info">
        ${kicker ? `<p class="ficha-kicker">${kicker}</p>` : ""}
        <h1 class="fc-h1">${escapeHtml(p.n)}</h1>
        ${chips ? `<ul class="ficha-chips">${chips}</ul>` : ""}
        ${acciones ? `<div class="ficha-acciones">${acciones}</div>` : ""}
      </div>
      <div class="fc-hero-radar">${radarHTML(attrs)}</div>
      <div class="fc-hero-cifras">${cifrasHeroHTML(cifras).replace("ficha-hero-cifras", "ficha-hero-cifras fc-cifras")}</div>
    </header>`;
}

// Inclinación 3D de la carta con el puntero (solo con ratón y sin «reducir movimiento»).
function activarInclinacion() {
  const m = document.getElementById("fcCartaMarco"), c = document.getElementById("fcCarta");
  if (!m || !c || !window.matchMedia || matchMedia("(prefers-reduced-motion: reduce)").matches || !matchMedia("(hover: hover)").matches) return;
  m.addEventListener("pointermove", (e) => {
    const r = m.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    c.style.setProperty("--ry", ((x - 0.5) * 16).toFixed(1) + "deg");
    c.style.setProperty("--rx", ((0.5 - y) * 14).toFixed(1) + "deg");
    c.style.setProperty("--mx", (x * 100).toFixed(0) + "%");
    c.style.setProperty("--my", (y * 100).toFixed(0) + "%");
  });
  m.addEventListener("pointerleave", () => { c.style.removeProperty("--rx"); c.style.removeProperty("--ry"); });
}

function tablaStatsHTML(p, rClub, rLiga, media, etiquetaLiga) {
  const portero = p.pos === "Portero";
  const filas = FILAS_STATS.filter((f) => !(portero && (f.k === "gol" || f.k === "as") && !p[f.k])).map((f) => {
    const v = p[f.k];
    const por90 = f.ratio && p.min >= MIN_PARA_RATIOS ? dec2((v / p.min) * 90) : "";
    const med = f.ratio && media ? dec2(media[f.k]) : "";
    return `
      <tr>
        <th scope="row">${f.et}</th>
        <td class="num fuerte">${n1(v)}</td>
        <td class="num col-r90">${por90 || (f.ratio ? '<span class="ficha-nd">—</span>' : "")}</td>
        <td class="num col-med">${med}</td>
        <td class="num col-puesto">${puestoHTML(puesto(v, rClub.lista, f.k))}</td>
        <td class="num col-puesto">${f.ratio ? puestoHTML(puesto(v, rLiga.lista, f.k)) : ""}</td>
      </tr>`;
  }).join("");
  return `
    <div class="clasificacion-tabla-wrap">
      <table class="ficha-stats">
        <thead>
          <tr>
            <th scope="col"><span class="sr-only">Estadística</span></th>
            <th scope="col" class="num">Total</th>
            <th scope="col" class="num col-r90" title="Por cada 90 minutos jugados">Por 90'</th>
            <th scope="col" class="num col-med" title="Media por 90' de los de su misma demarcación">Media del puesto</th>
            <th scope="col" class="num col-puesto" title="Puesto entre los jugadores de su club">Club</th>
            <th scope="col" class="num col-puesto" title="Puesto entre los jugadores de su competición (o grupo)">${escapeHtml(etiquetaLiga)}</th>
          </tr>
        </thead>
        <tbody>${filas}</tbody>
      </table>
    </div>`;
}

function hrefFichaFs(c, e, f) {
  return `${baseHref()}jugador?c=${encodeURIComponent(c)}&e=${encodeURIComponent(e)}&f=${encodeURIComponent(f)}`;
}

function plantelHTML(club, jugadores, yo, comp, slugClub) {
  const otros = jugadores.filter((x) => x.id !== yo.id && (x.pj > 0 || x.min > 0))
    .sort((a, b) => b.min - a.min || b.gol - a.gol).slice(0, 12);
  if (!otros.length) return "";
  const filas = otros.map((x) => `
    <tr>
      <td class="num">${x.d !== null && x.d !== undefined ? x.d : ""}</td>
      <th scope="row"><a href="${hrefFichaFs(comp, slugClub, x.id)}">${escapeHtml(x.n)}</a></th>
      <td class="col-pos"><span class="ficha-punto ficha-punto--${POS_CLASE[x.pos] || "otros"}" aria-hidden="true"></span>${escapeHtml(x.pos || "")}</td>
      <td class="num">${x.pj}</td><td class="num">${x.gol}</td><td class="num">${x.as}</td>
    </tr>`).join("");
  return `
    <section class="ficha-bloque">
      <h2 class="ficha-titulo">Resto de la plantilla <a class="ficha-ver-plantilla" href="${enlacePlantillaClub(club, comp)}">Plantilla completa</a></h2>
      <div class="clasificacion-tabla-wrap">
        <table class="ficha-plantel">
          <thead><tr><th class="num" scope="col">N.º</th><th scope="col">Jugador</th><th scope="col" class="col-pos">Demarcación</th><th class="num" scope="col" title="Partidos">PJ</th><th class="num" scope="col" title="Goles">G</th><th class="num" scope="col" title="Asistencias">A</th></tr></thead>
          <tbody>${filas}</tbody>
        </table>
      </div>
    </section>`;
}

async function pedirJsonEstatico(ruta) {
  const res = await fetch(`${baseHref()}${ruta}`);
  if (res.status === 404) return null;
  if (!res.ok || !/json/i.test(res.headers.get("Content-Type") || "")) throw new Error("HTTP " + res.status);
  return res.json();
}

function estadoNoEncontrado(texto) {
  contFicha.innerHTML = estadoHTML({
    titulo: "Jugador no encontrado",
    texto,
    tipo: "error",
    cta: `<a href="${baseHref()}estadisticas${COMP_FICHA ? "?c=" + encodeURIComponent(COMP_FICHA) : ""}" class="btn-volver">Ir a estadísticas</a>`,
  });
}

async function cargarFichaFlashscore() {
  if (!COMP_FICHA || !CLUB_FS) { estadoNoEncontrado("El enlace no es válido. Abre la ficha desde las estadísticas o desde la plantilla de su club."); return; }
  contFicha.innerHTML = esqueletoHTML();
  try {
    const [comp, club] = await conReintento(() => Promise.all([
      pedirJsonEstatico(`data/estadisticas/${COMP_FICHA}.json`),
      pedirJsonEstatico(`data/jugadores/${CLUB_FS}.json`),
    ]));
    const infoClub = comp && (comp.clubes || []).find((c) => c.s === CLUB_FS);
    const fuenteOk = club && /flashscore/i.test(String(club.fuente || "")) && URL_FLASHSCORE.test(String(club.fuente_url || ""));
    const crudo = fuenteOk && infoClub ? (club.jugadores || []).find((x) => x.id === ID_FS) : null;
    if (!crudo) { estadoNoEncontrado("No tenemos datos de este jugador en Flashscore."); return; }

    const p = compactar(crudo);
    const plantilla = club.jugadores.map(compactar);
    const grupo = infoClub.g || "";
    const listaLiga = (comp.jugadores || []).filter((x) => !grupo || x.g === grupo);
    const etiquetaLiga = grupo || "Liga";
    const media = p.pos && p.pos !== "Portero" ? mediaDelPuesto(comp.jugadores || [], p.pos) : null;
    const compNombre = COMPETICIONES_FICHA[COMP_FICHA];

    const lead = resumenTexto(p, club.club);
    const attrs = atributosCarta(p, listaLiga);
    const nota = notaCarta(attrs, p.pos);
    fijarSeoBasico({
      titulo: `${p.n} (${club.club}): estadísticas ${club.temporada || ""} | ELOTROFÚTBOLTV`.replace("  ", " "),
      descripcion: `${p.n}, ${club.club}${compNombre ? " (" + compNombre + ")" : ""}. ${lead}`,
      urlPath: rutaCanonicaFicha(),
      migas: [
        { nombre: "Estadísticas", urlPath: `estadisticas?c=${COMP_FICHA}` },
        { nombre: club.club, urlPath: `plantilla?c=${COMP_FICHA}&club=${encodeURIComponent(club.club)}` },
        { nombre: p.n },
      ],
    });

    const linea = [
      p.pos ? escapeHtml(p.pos) : "",
      crudo.edad ? `${crudo.edad} años` : "",
      `<a href="${enlacePlantillaClub(club.club, COMP_FICHA)}">${escapeHtml(club.club)}</a>`,
    ];
    const kicker = escapeHtml(compNombre + (grupo ? " · " + grupo : ""));
    // Porteros: sus goles y asistencias casi nunca cuentan, mejor las tarjetas.
    const cifras = p.pos === "Portero"
      ? [[n1(p.pj), "Partidos", true], [n1(p.min), "Minutos"], [n1(p.ta), "Amarillas"], [n1(p.tr), "Rojas"]]
      : [[n1(p.pj), "Partidos"], [n1(p.min), "Minutos"], [n1(p.gol), "Goles", true], [n1(p.as), "Asistencias", true]];
    const enlaceFs = p.u && URL_FLASHSCORE.test(p.u)
      ? ` <a href="${escapeHtml(p.u)}" target="_blank" rel="noopener nofollow">Ficha en Flashscore ↗</a>` : "";
    const acciones = (p.u && URL_FLASHSCORE.test(p.u)
      ? `<a class="ficha-btn" href="${escapeHtml(p.u)}" target="_blank" rel="noopener nofollow">Ver en Flashscore <span aria-hidden="true">↗</span></a>` : "")
      + `<button type="button" class="ficha-btn ficha-btn--sec" id="fichaCompartir">Compartir</button>`;
    const notaMedia = media
      ? ` La media del puesto es la de los ${media.n} ${PLURAL_POS[p.pos] || "jugadores"} de ${escapeHtml(compNombre)} con ${MIN_PARA_MEDIAS} minutos o más.` : "";

    contFicha.innerHTML = `
      ${migasHTML([
        `<a href="${enlaceVolverEstadisticas()}">Estadísticas</a>`,
        `<a href="${baseHref()}estadisticas?c=${encodeURIComponent(COMP_FICHA)}">${escapeHtml(compNombre)}</a>`,
        `<a href="${enlacePlantillaClub(club.club, COMP_FICHA)}">${escapeHtml(club.club)}</a>`,
      ])}
      ${heroCartaHTML({ p, club: club.club, nombreComp: compNombre, kicker, linea, cifras, attrs, nota, acciones })}
      <p class="ficha-lead">${escapeHtml(lead)}</p>
      <div class="ficha-dos">
        ${medidoresHTML(p, plantilla)}
        ${disciplinaHTML(p)}
      </div>
      <section class="ficha-bloque" aria-label="Estadísticas de la temporada ${escapeHtml(club.temporada || "")}">
        <h2 class="ficha-titulo">Temporada ${escapeHtml(club.temporada || "")}</h2>
        ${tablaStatsHTML(p, { lista: plantilla }, { lista: listaLiga }, media, etiquetaLiga)}
        <p class="ficha-nota">Datos no oficiales de Flashscore, actualizados el ${escapeHtml(fechaLarga(club.actualizado))}. Suman todas las competiciones del club, y el nombre aparece como lo escribe Flashscore (apellido primero). Los puestos cuentan solo a jugadores con al menos una cifra en esa fila; «por 90'» se calcula desde ${MIN_PARA_RATIOS} minutos.${notaMedia}${enlaceFs}</p>
      </section>
      ${plantelHTML(club.club, plantilla, p, COMP_FICHA, CLUB_FS)}
      <script type="application/ld+json">${jsonLdJugador(p, club.club, "https://elotrofutbol.eu" + rutaCanonicaFicha())}<\/script>`;
    activarCompartir();
    activarInclinacion();
  } catch (err) {
    contFicha.innerHTML = estadoHTML({
      titulo: "No se ha podido conectar",
      texto: "Ha habido un problema al cargar la ficha. Comprueba tu conexión e inténtalo de nuevo.",
      tipo: "error",
      cta: `<a href="javascript:location.reload()" class="btn-volver">Reintentar</a>`,
    });
  }
}

if (ID_FS) cargarFichaFlashscore();
else if (PARAMS_FICHA.get("j")) location.replace(enlaceVolverEstadisticas()); // enlaces antiguos a fichas de la redacción (ya no existen)
else estadoNoEncontrado("El enlace no es válido. Abre la ficha desde las estadísticas o desde la plantilla de su club.");
