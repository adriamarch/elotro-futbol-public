/* Pestaña "Analíticas" del panel (panel.html > #panel-analiticas).
   Se carga una sola vez, la primera vez que se abre la pestaña (ver eofAbrirAnaliticas en
   admin.js), y solo expone window.eofAnaliticasPanel.abrir().

   Todos los datos llegan juntos de GET /api/admin/analiticas/panel?dias=N (cálculo en
   worker/src/analiticas-panel.js). Aparte: /gsc (Google), /mensual y /buscar-noticia.
   Los gráficos son SVG y barras propias: no se descarga ninguna librería. */
(function () {
  const $ = (id) => document.getElementById(id);
  const raiz = () => $("anCuerpo");
  const E = { dias: 28, vista: "resumen", modo: "pct", datos: null, gsc: null, mensual: null, orden: "visitas", busqueda: "", cache: new Map() };

  const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const num = (v, d = 0) => Number(v || 0).toLocaleString("es-ES", { maximumFractionDigits: d, useGrouping: "always" });
  const porc = (v, d = 1) => (v == null ? "—" : `${num(v, d)} %`);
  const tiempo = (s) => { s = Math.round(Number(s) || 0); return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min${s % 60 ? ` ${s % 60} s` : ""}`; };
  const mayus = (t) => { t = String(t || "").replace(/[_-]+/g, " ").trim(); return t ? t[0].toUpperCase() + t.slice(1) : ""; };

  const COMPE = { hypermotion: "LaLiga Hypermotion", primera_federacion: "Primera Federación", segunda_federacion: "Segunda Federación", tercera_federacion: "Tercera Federación", copa_del_rey: "Copa del Rey", copa_federacion: "Copa Federación", general: "General", amistoso: "Amistosos", arbitraje: "Arbitraje", jurisdiccion: "Jurisdicción deportiva" };
  const TIPO = { noticia: "Noticia", cronica: "Crónica", previa: "Previa", opinion: "Opinión", analisis: "Análisis", entrevista: "Entrevista", reportaje: "Reportaje", uno_por_uno: "Uno por uno", rdp_previa: "Rueda de prensa previa", rdp_post: "Rueda de prensa posterior" };
  const FUENTE = { directo: "Directo o sin identificar", interno: "Desde otra página de la web", buscador: "Buscadores", redes_sociales: "Redes sociales", referido: "Otras webs", boletin: "Boletín por correo", avisos: "Avisos en el móvil" };
  const APARATO = { movil: "Móvil", escritorio: "Ordenador", tablet: "Tableta" };
  const IDIOMA = { es: "Castellano", ca: "Catalán", eu: "Euskera", gl: "Gallego", en: "Inglés" };
  const PART = { reacciones: "Reacciones", comentarios: "Comentarios", guardados: "Noticias guardadas", cuentas: "Cuentas de lector nuevas", boletin: "Altas en el boletín", avisos: "Altas en avisos del móvil" };
  const DIAS = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];
  const rango = () => (E.dias === 1 ? "últimas 24 horas" : `últimos ${E.dias} días`);

  /* ---------- Red ---------- */
  async function pedir(url, opciones = {}) {
    const token = typeof TOKEN_ACTUAL === "function" ? TOKEN_ACTUAL() : localStorage.getItem("eof_token");
    const res = await window.eofApiFetch(url, { timeoutMs: 30000, ...opciones, headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` } });
    if (res.status === 401) { location.href = "/admin/login.html"; throw new Error("Sesión caducada"); }
    const datos = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(datos.error || `Error del servidor (${res.status})`);
    return datos;
  }
  // Se guarda 5 minutos en memoria: cambiar de periodo y volver no repite la consulta.
  async function guardado(url, forzar) {
    const c = E.cache.get(url);
    if (!forzar && c && Date.now() - c.t < 300000) return c.d;
    const d = await pedir(url);
    E.cache.set(url, { t: Date.now(), d });
    return d;
  }

  /* ---------- Piezas ---------- */
  // Variación frente al periodo anterior. `puntos`: el dato ya es un porcentaje.
  function variacion(act, ant, { puntos = false, alReves = false } = {}) {
    if (ant == null) return "";
    if (!puntos && !ant) return act ? `<span class="an-var igual">nuevo</span>` : "";
    const v = puntos ? act - ant : ((act - ant) / ant) * 100;
    const r = Math.abs(v) < 0.05 ? 0 : v;
    const clase = !r ? "igual" : (r > 0) !== alReves ? "sube" : "baja";
    return `<span class="an-var ${clase}" title="Frente a los ${E.dias === 1 ? "24 horas" : E.dias + " días"} anteriores">${r > 0 ? "▲" : r < 0 ? "▼" : "＝"} ${num(Math.abs(r), 1)}${!puntos ? " %" : Math.abs(r).toFixed(1) === "1.0" ? " punto" : " puntos"}</span>`;
  }
  const kpi = (titulo, valor, extra, nota) => `<article class="an-kpi"><h4>${titulo}</h4><strong>${valor}</strong>${extra || ""}<small>${nota}</small></article>`;
  const tarjeta = (titulo, sub, cuerpo, clase = "") => `<section class="an-tarjeta ${clase}"><header><h3>${titulo}</h3>${sub ? `<p>${sub}</p>` : ""}</header>${cuerpo}</section>`;
  const nada = (t = "Todavía no hay datos en este periodo.") => `<p class="an-nada">${t}</p>`;
  const barra = (v, max = 100, clase = "") => `<span class="an-barra ${clase}"><i style="width:${Math.max(0, Math.min(100, (v / (max || 1)) * 100))}%"></i></span>`;

  // Fila de reparto: etiqueta, barra proporcional al total, valor según el modo y variación en puntos.
  function reparto(filas, nombre) {
    if (!filas.length) return nada();
    return `<ul class="an-reparto">${filas.map((f) => `<li>
      <span class="an-eti" title="${esc(nombre(f))}">${esc(nombre(f))}</span>
      ${barra(f.pct)}
      <b>${E.modo === "pct" ? porc(f.pct) : num(f.visitas)}</b>
      ${variacion(f.pct, f.pct_anterior ?? null, { puntos: true }) || "<span></span>"}
    </li>`).join("")}</ul>`;
  }

  // Índice frente a la media (100 = media): barra que sale del centro hacia la derecha o la izquierda.
  function indice(v, fiable = true) {
    if (v == null) return `<span class="an-ind vacio">—</span>`;
    const d = v - 100, ancho = Math.min(50, Math.abs(d) / 4);
    return `<span class="an-ind ${d >= 0 ? "mas" : "menos"} ${fiable ? "" : "poco"}" title="${fiable ? "" : "Menos de 3 noticias: tómalo con cautela. "}${v} sobre 100, donde 100 es la media">
      <span class="an-ind-eje"><i style="${d >= 0 ? "left:50%" : `left:${50 - ancho}%`};width:${ancho}%"></i></span>
      <b>${d > 0 ? "+" : d < 0 ? "−" : ""}${num(Math.abs(d))} %</b></span>`;
  }

  function tablaRendimiento(filas, primera, nombre) {
    if (!filas.length) return nada();
    return `<div class="an-tabla-caja"><table class="an-tabla">
      <thead><tr><th>${primera}</th><th class="n">${E.modo === "pct" ? "% de lo publicado" : "Publicadas"}</th><th class="n">${E.modo === "pct" ? "% de las visitas" : "Visitas"}</th><th class="n">Visitas por noticia</th><th>Frente a la media</th><th class="n">Leída entera</th><th class="n">Tiempo</th></tr></thead>
      <tbody>${filas.map((f) => `<tr>
        <th scope="row">${esc(nombre(f.clave))}</th>
        <td class="n" data-t="${E.modo === "pct" ? "De lo publicado" : "Publicadas"}">${E.modo === "pct" ? porc(f.pct_noticias) : num(f.noticias)}</td>
        <td class="n" data-t="${E.modo === "pct" ? "De las visitas" : "Visitas"}">${E.modo === "pct" ? porc(f.pct_visitas) : num(f.visitas)}</td>
        <td class="n" data-t="Visitas por noticia">${f.noticias ? num(f.visitas_por_noticia, 1) : "—"}</td>
        <td data-t="Frente a la media">${indice(f.indice, f.fiable)}</td>
        <td class="n" data-t="Leída entera">${porc(f.pct_completa)}</td>
        <td class="n" data-t="Tiempo">${f.tiempo ? tiempo(f.tiempo) : "—"}</td></tr>`).join("")}</tbody></table></div>`;
  }

  /* ---------- Gráfico de líneas ---------- */
  const fechaCorta = (t) => (E.datos.serie_por === "hora" ? `${t.slice(11)}:00` : new Date(t + "T12:00:00").toLocaleDateString("es-ES", { day: "numeric", month: "short" }));
  function lineas(serie) {
    const W = 1000, H = 260, iz = 46, ab = 26, ar = 12;
    const max = Math.max(4, ...serie.map((p) => Math.max(p.visitas, p.anterior || 0)));
    const paso = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 2500, 5000, 10000, 20000, 50000, 100000].find((p) => max / p <= 4) || Math.ceil(max / 4);
    const tope = Math.ceil(max / paso) * paso;
    const x = (i) => iz + (i * (W - iz - 8)) / Math.max(1, serie.length - 1);
    const y = (v) => ar + (H - ar - ab) * (1 - v / tope);
    const via = (k) => serie.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(p[k]).toFixed(1)}`).join("");
    const ant = serie.some((p) => p.anterior != null);
    const cada = Math.ceil(serie.length / 7);
    let rejilla = "";
    for (let v = 0; v <= tope; v += paso) rejilla += `<line x1="${iz}" x2="${W - 8}" y1="${y(v)}" y2="${y(v)}"/><text x="${iz - 8}" y="${y(v) + 4}" text-anchor="end">${num(v)}</text>`;
    return `<div class="an-leyenda"><span class="act">Este periodo</span>${ant ? `<span class="ant">Periodo anterior</span>` : ""}</div>
      <div class="an-lineas" id="anLineas" tabindex="0" role="img" aria-label="Visitas ${esc(rango())}: ${num(serie.reduce((s, p) => s + p.visitas, 0))} en total">
      <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><g class="rejilla">${rejilla.replace(/<text.*?<\/text>/g, "")}</g>
        <path class="area" d="${via("visitas")}L${x(serie.length - 1)} ${y(0)}L${x(0)} ${y(0)}Z"/>
        ${ant ? `<path class="ant" d="${via("anterior")}"/>` : ""}<path class="act" d="${via("visitas")}"/></svg>
      ${[...Array(Math.round(tope / paso) + 1)].map((_, i) => `<em class="ey" style="top:${(y(i * paso) / H) * 100}%">${num(i * paso)}</em>`).join("")}
      ${serie.map((p, i) => ((serie.length - 1 - i) % cada === 0 ? `<em class="ex" style="left:${(x(i) / W) * 100}%">${fechaCorta(p.t)}</em>` : "")).join("")}
      <span class="guia" hidden></span><div class="an-globo" hidden></div></div>`;
  }
  function activarLineas() {
    const caja = $("anLineas"); if (!caja) return;
    const s = E.datos.serie, guia = caja.querySelector(".guia"), globo = caja.querySelector(".an-globo");
    let i = s.length - 1;
    const ver = (k) => {
      i = Math.max(0, Math.min(s.length - 1, k));
      const p = s[i], izq = (46 + (i * 946) / Math.max(1, s.length - 1)) / 10;
      guia.hidden = globo.hidden = false; guia.style.left = globo.style.left = izq + "%";
      globo.classList.toggle("dcha", izq > 70);
      globo.innerHTML = `<b>${fechaCorta(p.t)}</b><span>${num(p.visitas)} visitas</span>${p.anterior != null ? `<small>${num(p.anterior)} en el periodo anterior</small>` : ""}`;
    };
    caja.addEventListener("pointermove", (e) => { const r = caja.getBoundingClientRect(); ver(Math.round((((e.clientX - r.left) / r.width) * 1000 - 46) / (946 / Math.max(1, s.length - 1)))); });
    caja.addEventListener("pointerleave", () => { guia.hidden = globo.hidden = true; });
    caja.addEventListener("keydown", (e) => { if (e.key === "ArrowLeft") ver(i - 1); else if (e.key === "ArrowRight") ver(i + 1); else return; e.preventDefault(); });
  }

  /* ---------- Conclusiones redactadas a partir de los datos ---------- */
  function claves(d) {
    const c = [];
    const mejor = d.categorias.filter((x) => x.fiable && x.indice != null).sort((a, b) => b.indice - a.indice);
    if (mejor.length > 1 && mejor[0].indice > 110) c.push(`<b>${esc(COMPE[mejor[0].clave] || mayus(mejor[0].clave))}</b> es la categoría que mejor funciona: cada noticia tiene un ${num(mejor[0].indice - 100)} % más de visitas que la media, y solo es el ${porc(mejor[0].pct_noticias)} de lo publicado.`);
    const floja = mejor[mejor.length - 1];
    if (mejor.length > 1 && floja.indice < 80 && floja.pct_noticias >= 10) c.push(`<b>${esc(COMPE[floja.clave] || mayus(floja.clave))}</b> ocupa el ${porc(floja.pct_noticias)} de lo publicado, pero cada noticia se queda un ${num(100 - floja.indice)} % por debajo de la media.`);
    const len = d.idiomas.filter((l) => l.idioma !== "es" && l.disponibles >= 3).sort((a, b) => b.uso - a.uso)[0];
    if (len && len.uso > 0) c.push(`De los idiomas traducidos, el más usado es el <b>${IDIOMA[len.idioma].toLowerCase()}</b>: lo eligen en el ${porc(len.uso)} de las visitas a noticias que lo tienen.`);
    const lee = d.horas.slice().sort((a, b) => b.pct_lee - a.pct_lee)[0], pub = d.horas.slice().sort((a, b) => b.pct_publica - a.pct_publica)[0];
    if (lee?.pct_lee && pub?.pct_publica && Math.abs(lee.hora - pub.hora) >= 2) c.push(`La hora con más lectura son las <b>${lee.hora}:00</b> (${porc(lee.pct_lee)} de las visitas), pero lo que más se publica sale a las ${pub.hora}:00.`);
    if (d.catalogo.leidas > 20 && d.catalogo.pct_top10 >= 40) c.push(`Las 10 noticias más leídas se llevan el <b>${porc(d.catalogo.pct_top10)}</b> de todas las visitas.`);
    if (d.resumen.pct_fugaz >= 40) c.push(`En el <b>${porc(d.resumen.pct_fugaz)}</b> de las lecturas la noticia se cierra antes de 10 segundos.`);
    return c.slice(0, 4);
  }

  /* ---------- Vistas ---------- */
  const VISTAS = {
    resumen(d) {
      const r = d.resumen, a = d.anterior || {}, k = claves(d);
      return `<div class="an-kpis">
        ${kpi("Visitas", num(r.visitas), variacion(r.visitas, a.visitas), "Veces que se ha abierto una noticia")}
        ${kpi("Lectores", num(r.lectores), variacion(r.lectores, a.lectores), `${num(r.visitas_por_lector, 1)} noticias abiertas por persona`)}
        ${kpi("Noticias publicadas", num(d.publicadas.total), variacion(d.publicadas.total, d.publicadas.anterior), `${num(d.publicadas.visitas_por_noticia, 1)} visitas de media cada una`)}
        ${kpi("Tiempo de lectura", tiempo(r.tiempo), variacion(r.tiempo, a.tiempo), "Media por visita")}
        ${kpi("Leídas enteras", porc(r.pct_completa), variacion(r.pct_completa, a.pct_completa, { puntos: true }), "Lecturas que llegan al final de la página")}
        ${kpi("Lectores que vuelven", porc(r.pct_repiten), variacion(r.pct_repiten, a.pct_repiten, { puntos: true }), E.dias === 1 ? "Solo tiene sentido con varios días" : "Han entrado en más de un día distinto")}
      </div>
      ${tarjeta("Visitas " + (d.serie_por === "hora" ? "hora a hora" : "día a día"), d.con_anterior ? "Comparadas con el periodo anterior" : "Con 90 días no se calcula el periodo anterior", lineas(d.serie), "ancha")}
      ${k.length ? tarjeta("Lo más importante", "", `<ul class="an-claves">${k.map((t) => `<li>${t}</li>`).join("")}</ul>`, "ancha") : ""}
      <div class="an-dos">
        ${tarjeta("Cómo se lee", "Sobre el total de lecturas medidas", `<ul class="an-medidas">
          <li><span>Cierran antes de 10 segundos</span>${barra(r.pct_fugaz, 100, "roja")}<b>${porc(r.pct_fugaz)}</b>${variacion(r.pct_fugaz, a.pct_fugaz ?? null, { puntos: true, alReves: true })}</li>
          <li><span>Llegan al final</span>${barra(r.pct_completa)}<b>${porc(r.pct_completa)}</b>${variacion(r.pct_completa, a.pct_completa ?? null, { puntos: true })}</li>
          <li><span>Lectores que abren más de una noticia</span>${barra(r.pct_varias)}<b>${porc(r.pct_varias)}</b>${variacion(r.pct_varias, a.pct_varias ?? null, { puntos: true })}</li>
          <li><span>Parte de la página que se recorre</span>${barra(r.scroll)}<b>${porc(r.scroll, 0)}</b>${variacion(r.scroll, a.scroll ?? null, { puntos: true })}</li></ul>`)}
        ${tarjeta("Mes a mes", "Visitas medias por día, para que el mes en curso sea comparable", mensual())}
      </div>`;
    },

    noticias(d) {
      const orden = { visitas: (f) => f.visitas, pct_completa: (f) => f.pct_completa ?? -1, tiempo: (f) => f.tiempo, pct_participa: (f) => f.pct_participa };
      const filas = d.noticias.slice().sort((a, b) => orden[E.orden](b) - orden[E.orden](a));
      const maxV = Math.max(1, ...filas.map((f) => f.pct_visitas));
      return `${tarjeta("Noticias más leídas", `Las ${filas.length} con más visitas en los ${rango()}. Pulsa un titular para abrirlo.`, `
        <div class="an-herr"><label class="an-buscar"><input type="search" id="anBuscar" placeholder="Buscar cualquier noticia por el titular" value="${esc(E.busqueda)}" autocomplete="off" aria-label="Buscar una noticia"></label>
          <label class="an-orden">Ordenar por <select id="anOrden">${[["visitas", "Más visitas"], ["pct_completa", "Más leídas enteras"], ["tiempo", "Más tiempo de lectura"], ["pct_participa", "Más participación"]].map(([v, t]) => `<option value="${v}"${E.orden === v ? " selected" : ""}>${t}</option>`).join("")}</select></label></div>
        <div id="anBusqueda"></div>
        ${filas.length ? `<div class="an-tabla-caja"><table class="an-tabla an-noticias"><thead><tr><th>Noticia</th><th>${E.modo === "pct" ? "% de las visitas" : "Visitas"}</th><th>Frente a la media</th><th class="n">Leída entera</th><th class="n">Tiempo</th><th class="n">Participación</th></tr></thead><tbody>
          ${filas.slice(0, E.todas ? 50 : 15).map((f, i) => `<tr><th scope="row"><div><i>${i + 1}</i><span><a href="/noticia?slug=${encodeURIComponent(f.slug)}" target="_blank" rel="noopener">${esc(f.titulo)}</a><small>${esc([COMPE[f.categoria] || mayus(f.categoria), TIPO[f.tipo] || mayus(f.tipo), f.autor].filter(Boolean).join(" · "))}</small></span></div></th>
            <td data-t="Visitas"><span class="an-celda">${barra(f.pct_visitas, maxV)}<b>${E.modo === "pct" ? porc(f.pct_visitas) : num(f.visitas)}</b></span></td>
            <td data-t="Frente a la media">${indice(f.indice)}</td><td class="n" data-t="Leída entera">${porc(f.pct_completa)}</td><td class="n" data-t="Tiempo">${f.tiempo ? tiempo(f.tiempo) : "—"}</td><td class="n" data-t="Participación">${porc(f.pct_participa)}</td></tr>`).join("")}</tbody></table></div>${filas.length > 15 ? `<button type="button" class="an-mas" data-todas>${E.todas ? "Ver solo las 15 primeras" : `Ver las ${filas.length}`}</button>` : ""}
          <p class="an-pie">«Frente a la media» compara con la visita media de una noticia leída en este periodo. «Participación» es el porcentaje de visitas que dejan una reacción, un comentario o la guardan.</p>` : nada()}`, "ancha")}
      <div class="an-dos">
        ${tarjeta("Cuánto dura una noticia", "Cuándo llegan las visitas desde que se publica", d.vida.some((v) => v.pct) ? `<ul class="an-reparto simple">${d.vida.map((v) => `<li><span class="an-eti">${v.tramo}</span>${barra(v.pct)}<b>${porc(v.pct)}</b></li>`).join("")}</ul>` : nada("No se ha publicado nada con visitas en este periodo."))}
        ${tarjeta("Reparto de las visitas", "", `<ul class="an-reparto simple">
          <li><span class="an-eti">Noticias de este periodo</span>${barra(d.catalogo.pct_nuevas)}<b>${porc(d.catalogo.pct_nuevas)}</b></li>
          <li><span class="an-eti">Noticias de archivo</span>${barra(d.catalogo.pct_archivo)}<b>${porc(d.catalogo.pct_archivo)}</b></li>
          <li><span class="an-eti">Las 10 más leídas</span>${barra(d.catalogo.pct_top10)}<b>${porc(d.catalogo.pct_top10)}</b></li></ul>
          <p class="an-pie">Han tenido alguna visita ${num(d.catalogo.leidas)} noticias distintas.</p>`)}
      </div>`;
    },

    audiencia(d) {
      const maxM = Math.max(0.01, ...d.mapa.flat());
      const interno = d.fuentes.find((f) => f.clave === "interno");
      return `${tarjeta("Idiomas", "Cada idioma se mide sobre las noticias que hay en ese idioma, así se pueden comparar entre sí", `
        <div class="an-tabla-caja"><table class="an-tabla"><thead><tr><th>Idioma</th><th>Noticias que lo tienen</th><th>Lo eligen cuando está</th><th class="n">Noticias leídas en ese idioma</th><th class="n">Visitas por cada 100 noticias</th><th class="n">% de todas las visitas</th><th class="n">Leída entera</th></tr></thead><tbody>
        ${d.idiomas.map((l) => `<tr><th scope="row">${IDIOMA[l.idioma]}</th>
          <td data-t="Noticias que lo tienen"><span class="an-celda">${barra(l.cobertura)}<b>${E.modo === "pct" ? porc(l.cobertura) : num(l.disponibles)}</b></span></td>
          <td data-t="Lo eligen cuando está"><span class="an-celda">${barra(l.uso)}<b>${l.disponibles ? porc(l.uso) : "—"}</b></span></td>
          <td class="n" data-t="Noticias leídas en ese idioma">${l.disponibles ? porc(l.leidas_pct) : "—"}</td><td class="n" data-t="Visitas por cada 100 noticias">${l.disponibles ? num(l.por_cada_100, 1) : "—"}</td>
          <td class="n" data-t="De todas las visitas">${E.modo === "pct" ? porc(l.pct_visitas) : num(l.visitas)}</td><td class="n" data-t="Leída entera">${porc(l.pct_completa)}</td></tr>`).join("")}</tbody></table></div>
        <p class="an-pie">«Lo eligen cuando está»: de cada 100 visitas a noticias traducidas a ese idioma, cuántas se leen en él.</p>`, "ancha")}
      <div class="an-dos">
        ${tarjeta("De dónde llegan", d.con_anterior ? "La flecha son puntos ganados o perdidos" : "", reparto(d.fuentes, (f) => FUENTE[f.clave] || mayus(f.clave)) + (interno && interno.pct > 90 ? `<p class="an-pie">Las visitas guardadas antes de la última actualización de la web aparecen casi todas como «Desde otra página de la web» porque no se registraba bien su origen. Las nuevas ya salen bien.</p>` : ""))}
        ${tarjeta("Con qué aparato", "", reparto(d.dispositivos, (f) => APARATO[f.clave] || mayus(f.clave)) + (d.dispositivos.length ? `<table class="an-mini"><thead><tr><th></th><th>Tiempo</th><th>Leída entera</th></tr></thead><tbody>${d.dispositivos.map((f) => `<tr><th>${APARATO[f.clave] || mayus(f.clave)}</th><td>${f.tiempo ? tiempo(f.tiempo) : "—"}</td><td>${porc(f.pct_completa)}</td></tr>`).join("")}</tbody></table>` : ""))}
      </div>
      ${tarjeta("Cuándo os leen", "Porcentaje de las visitas según el día y la hora (hora peninsular)", `<div class="an-mapa-caja"><div class="an-mapa" role="table" aria-label="Visitas por día y hora">
        <span></span>${[...Array(24)].map((_, h) => `<span class="h">${h % 3 === 0 ? h : ""}</span>`).join("")}
        ${d.mapa.map((f, i) => `<span class="d">${DIAS[i]}</span>${f.map((v, h) => `<span class="c" style="--f:${(v / maxM).toFixed(3)}" title="${DIAS[i]}, ${h}:00 — ${porc(v, 2)} de las visitas"></span>`).join("")}`).join("")}</div></div>
        <p class="an-escala">Menos <i></i> Más (${porc(maxM, 1)})</p>`, "ancha")}
      <div class="an-dos">
        ${tarjeta("Webs que os traen lectores", "Porcentaje entre las que se han podido identificar", reparto(d.dominios, (f) => f.clave))}
        ${tarjeta("Participación", "Cuántas por cada 1.000 visitas, para comparar periodos con distinto tráfico", `<ul class="an-part">${d.participacion.map((p) => `<li><span>${PART[p.clave]}</span><b>${p.por_mil != null ? `${num(p.por_mil, 1)} <small>por 1.000</small>` : num(p.total)}</b><em>${p.por_mil != null ? `${num(p.total)} en total` : ""}</em>${p.por_mil != null ? variacion(p.por_mil, p.por_mil_anterior) : variacion(p.total, p.anterior)}</li>`).join("")}</ul>`)}
      </div>`;
    },

    contenido(d) {
      const maxH = Math.max(0.1, ...d.horas.flatMap((h) => [h.pct_lee, h.pct_publica]));
      const media = `La media del medio es de ${num(d.media_noticia, 1)} visitas por noticia publicada en este periodo`;
      return `${tarjeta("Por competición", media, tablaRendimiento(d.categorias, "Competición", (k) => COMPE[k] || mayus(k)), "ancha")}
      ${tarjeta("Por tipo de noticia", media, tablaRendimiento(d.tipos, "Tipo", (k) => TIPO[k] || mayus(k)), "ancha")}
      ${d.equipos.length ? tarjeta("Por equipo", "Los 15 equipos con más visitas", tablaRendimiento(d.equipos, "Equipo", (k) => k), "ancha") : ""}
      ${tarjeta("Cuándo se publica y cuándo se lee", "Si las barras no coinciden, se está publicando a una hora en la que hay menos gente", `
        <div class="an-leyenda"><span class="act">Se lee</span><span class="pub">Se publica</span></div>
        <div class="an-horas">${d.horas.map((h) => `<div title="${h.hora}:00 — se lee el ${porc(h.pct_lee)}, se publica el ${porc(h.pct_publica)}"><span><i class="lee" style="height:${(h.pct_lee / maxH) * 100}%"></i><i class="pub" style="height:${(h.pct_publica / maxH) * 100}%"></i></span><em>${h.hora % 3 === 0 ? h.hora : ""}</em></div>`).join("")}</div>`, "ancha")}
      <div class="an-dos">
        ${tarjeta("Partidos más seguidos", "Sobre las visitas a páginas de partido", d.partidos.length ? `<ul class="an-reparto simple partidos">${d.partidos.map((p) => `<li><span class="an-eti">${esc(p.equipo_local)} ${p.goles_local != null && p.goles_visitante != null ? `${p.goles_local}-${p.goles_visitante}` : "–"} ${esc(p.equipo_visitante)}<small>${esc(COMPE[p.competicion] || mayus(p.competicion))}${p.jornada ? ` · Jornada ${p.jornada}` : ""}</small></span>${barra(p.pct, d.partidos[0].pct)}<b>${E.modo === "pct" ? porc(p.pct) : num(p.visitas)}</b></li>`).join("")}</ul>` : nada("Nadie ha abierto la página de un partido en este periodo."))}
        ${tarjeta("Noticias rápidas", `${num(d.rapidas.total)} publicadas, ${num(d.rapidas.por_dia, 1)} al día ${variacion(d.rapidas.total, d.rapidas.anterior)}`, d.rapidas.top.length ? `<ul class="an-reparto simple partidos">${d.rapidas.top.map((r) => `<li><span class="an-eti">${esc(r.titulo)}</span>${barra(r.pct, d.rapidas.top[0].pct)}<b>${E.modo === "pct" ? porc(r.pct) : num(r.aperturas)}</b></li>`).join("")}</ul><p class="an-pie">Porcentaje de las ${num(d.rapidas.aperturas)} aperturas de noticias rápidas.</p>` : nada(d.rapidas.total ? "Las aperturas se cuentan desde la última actualización de la web; todavía no hay ninguna." : "No se ha publicado ninguna en este periodo."))}
      </div>`;
    },

    redaccion(d) {
      return `${tarjeta("Rendimiento por autor", `Quién publica más y a quién se lee más no es lo mismo: «Frente a la media» compara las visitas de cada noticia con las ${num(d.media_noticia, 1)} de media del medio`, tablaRendimiento(d.autores, "Autor", (k) => k) + `<p class="an-pie">Con menos de 3 noticias la comparación sale atenuada: un solo titular puede disparar el dato.</p>`, "ancha")}
      ${d.rapidas.autores.length ? tarjeta("Noticias rápidas por autor", "Porcentaje de las publicadas en el periodo", `<ul class="an-reparto simple">${d.rapidas.autores.map((a) => `<li><span class="an-eti">${esc(a.autor)}</span>${barra(a.pct)}<b>${E.modo === "pct" ? porc(a.pct) : num(a.total)}</b></li>`).join("")}</ul>`, "ancha") : ""}`;
    },

    google() {
      const g = E.gsc;
      if (!g) return nada("Cargando los datos de Google…");
      if (g.error || !g.totales) return tarjeta("Google", "", `<p class="an-nada">${esc(g.error || "No se han podido leer los datos.")}</p>`, "ancha");
      const t = g.totales, lista = (filas, k, nombre) => filas?.length ? `<div class="an-tabla-caja"><table class="an-tabla"><thead><tr><th>${k === "consulta" ? "Búsqueda" : "Página"}</th><th>% de los clics</th><th class="n">Clics por aparición</th><th class="n">Posición media</th></tr></thead><tbody>${filas.map((f) => `<tr><th scope="row">${esc(nombre(f[k]))}</th><td data-t="De los clics"><span class="an-celda">${barra(f.clics, filas[0].clics)}<b>${E.modo === "pct" ? porc(t.clics ? (f.clics / t.clics) * 100 : 0) : num(f.clics)}</b></span></td><td class="n" data-t="Clics por aparición">${porc(f.ctr)}</td><td class="n" data-t="Posición media">${num(f.posicion, 1)}</td></tr>`).join("")}</tbody></table></div>` : nada();
      return `<div class="an-kpis cuatro">${kpi("Clics desde Google", num(t.clics), "", "Personas que han entrado desde el buscador")}${kpi("Apariciones", num(t.impresiones), "", "Veces que ha salido la web en Google")}${kpi("Clics por aparición", porc(t.ctr), "", "De cada 100 veces que sale, cuántas pulsan")}${kpi("Posición media", num(t.posicion, 1), "", "1 es el primer resultado")}</div>
        ${tarjeta("Lo que busca la gente", "Google da los datos con 2 o 3 días de retraso", lista(g.consultas, "consulta", (v) => v), "ancha")}
        ${tarjeta("Páginas que más entran desde Google", "", lista(g.paginas, "pagina", (v) => { try { return decodeURIComponent(new URL(v).pathname) || "/"; } catch { return v; } }), "ancha")}`;
    },
  };

  function mensual() {
    const m = (E.mensual?.meses || []).slice(-6);
    if (!m.length) return nada(E.mensual ? "Todavía no hay datos de meses completos." : "Cargando…");
    const hoy = new Date(), actual = hoy.toISOString().slice(0, 7);
    const f = m.map((x) => { const [a, me] = x.mes.split("-").map(Number); const dias = x.mes === actual ? hoy.getUTCDate() : new Date(a, me, 0).getDate(); return { ...x, media: x.vistas / dias, nombre: new Date(a, me - 1, 1).toLocaleDateString("es-ES", { month: "short" }).replace(".", ""), curso: x.mes === actual }; });
    const max = Math.max(1, ...f.map((x) => x.media));
    return `<div class="an-meses">${f.map((x, i) => { const p = f[i - 1]; const v = p && p.media ? ((x.media - p.media) / p.media) * 100 : null; return `<div title="${num(x.vistas)} visitas en total"><b>${num(x.media, x.media < 10 ? 1 : 0)}</b><span><i class="${x.curso ? "curso" : ""}" style="height:${(x.media / max) * 100}%"></i></span><em>${mayus(x.nombre)}</em><small class="${v == null ? "" : v >= 0 ? "sube" : "baja"}">${v == null ? "" : `${v >= 0 ? "+" : "−"}${num(Math.abs(v))} %`}</small></div>`; }).join("")}</div>`;
  }

  /* ---------- Buscador ---------- */
  let esperaBusqueda;
  function buscar(q) {
    clearTimeout(esperaBusqueda);
    const caja = $("anBusqueda"); if (!caja) return;
    if (q.trim().length < 3) { caja.innerHTML = ""; return; }
    esperaBusqueda = setTimeout(async () => {
      caja.innerHTML = nada("Buscando…");
      try {
        const { noticias = [] } = await pedir(`/api/admin/analiticas/buscar-noticia?dias=${E.dias}&q=${encodeURIComponent(q.trim())}`);
        if (E.busqueda !== q) return;
        const total = E.datos.resumen.visitas;
        caja.innerHTML = noticias.length ? `<div class="an-resultado">${noticias.slice(0, 8).map((f) => `<div><a href="/noticia?slug=${encodeURIComponent(f.slug)}" target="_blank" rel="noopener">${esc(f.titulo)}</a><span><b>${num(f.vistas)}</b> visitas</span><span><b>${porc(total ? (f.vistas / total) * 100 : 0)}</b> del total</span><span><b>${tiempo(f.tiempo_medio_segundos)}</b> de lectura</span><span><b>${porc(f.scroll_medio, 0)}</b> recorrido</span></div>`).join("")}</div>` : nada("Ninguna noticia tiene eso en el titular.");
      } catch (err) { caja.innerHTML = nada(esc(err.message)); }
    }, 350);
  }

  /* ---------- Pintar ---------- */
  function pintar() {
    document.querySelectorAll("#panel-analiticas [data-vista]").forEach((b) => { const s = b.dataset.vista === E.vista; b.classList.toggle("activo", s); b.setAttribute("aria-selected", s); });
    document.querySelectorAll("#panel-analiticas [data-r]").forEach((b) => b.setAttribute("aria-pressed", Number(b.dataset.r) === E.dias));
    document.querySelectorAll("#panel-analiticas [data-modo]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.modo === E.modo));
    if (!E.datos) return;
    const d = E.datos;
    $("anAhora").innerHTML = `<i></i>${d.leyendo_ahora === 1 ? "1 persona leyendo" : `${num(d.leyendo_ahora)} personas leyendo`} en la última media hora`;
    raiz().innerHTML = VISTAS[E.vista](d);
    activarLineas();
    if (E.vista === "noticias" && E.busqueda) buscar(E.busqueda);
  }
  async function cargar(forzar) {
    const dias = E.dias;
    raiz().setAttribute("aria-busy", "true");
    if (!E.datos) raiz().innerHTML = `<div class="an-kpis">${"<article class='an-kpi hueso'></article>".repeat(6)}</div><div class="an-tarjeta hueso alto"></div>`;
    guardado("/api/admin/analiticas/mensual", forzar).then((m) => { E.mensual = m; if (E.vista === "resumen") pintar(); }).catch(() => { E.mensual = { meses: [] }; });
    guardado(`/api/admin/analiticas/gsc?dias=${dias}`, forzar).then((g) => {
      if (dias !== E.dias) return;
      E.gsc = g; const hay = !!(g && g.conectado);
      $("anTabGoogle").hidden = !hay; $("anSinGoogle").hidden = hay;
      if (!hay && E.vista === "google") E.vista = "resumen";
      if (E.vista === "google") pintar();
    }).catch(() => {});
    try {
      const d = await guardado(`/api/admin/analiticas/panel?dias=${dias}`, forzar);
      if (dias !== E.dias) return; // se ha cambiado de periodo mientras cargaba
      E.datos = d; pintar();
      $("anActualizado").textContent = `Datos de las ${new Date(d.generado).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" })}`;
    } catch (err) {
      if (dias !== E.dias) return;
      E.datos = null;
      raiz().innerHTML = `<div class="an-tarjeta ancha an-fallo"><h3>No se han podido cargar las analíticas</h3><p>${esc(err.message)}</p><button type="button" data-reintentar>Reintentar</button></div>`;
    } finally { if (dias === E.dias) raiz().removeAttribute("aria-busy"); }
  }

  /* ---------- Borrar datos ---------- */
  function prepararBorrado() {
    const modal = $("modalBorrarDatos"), todo = $("checkBorrarTodo"), texto = $("modalBorrarDatosTexto"), si = $("btnConfirmarBorrado");
    const cerrar = () => { modal.classList.remove("abierto"); $("btnBorrarDatos").focus(); };
    const decir = () => { texto.textContent = todo.checked ? "Se borrarán TODAS las visitas y tiempos de lectura guardados desde el principio. No se puede deshacer." : `Se borrarán las visitas y tiempos de lectura de los ${rango()}. No se puede deshacer.`; };
    $("btnBorrarDatos").addEventListener("click", () => { todo.checked = false; decir(); modal.classList.add("abierto"); $("btnCancelarBorrado").focus(); });
    todo.addEventListener("change", decir);
    $("btnCancelarBorrado").addEventListener("click", cerrar);
    modal.addEventListener("click", (e) => { if (e.target === modal) cerrar(); });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && modal.classList.contains("abierto")) cerrar(); });
    si.addEventListener("click", async () => {
      si.disabled = true; si.textContent = "Borrando…";
      try {
        const r = await pedir(`/api/admin/analiticas/datos${todo.checked ? "?todo=1" : `?dias=${E.dias}`}`, { method: "DELETE" });
        cerrar(); window.EOF?.toast?.(`Datos borrados: ${num(r.filas_borradas)} visitas`, "exito");
        E.cache.clear(); cargar(true);
      } catch (err) { window.EOF?.toast?.("No se pudieron borrar los datos: " + err.message, "error"); }
      finally { si.disabled = false; si.textContent = "Sí, borrar"; }
    });
  }

  /* ---------- Exportar lo que se está viendo ---------- */
  function exportar() {
    const tablas = [...raiz().querySelectorAll(".an-tabla")];
    if (!tablas.length) return window.EOF?.toast?.("En esta sección no hay ninguna tabla que descargar", "info");
    const celda = (c) => { let t = c.querySelector("a")?.textContent || c.textContent; t = t.replace(/\s+/g, " ").trim(); if (/^[=+@]/.test(t) && !/^\+[\d.,]+ %$/.test(t)) t = "'" + t; return `"${t.replace(/"/g, '""')}"`; };
    const csv = tablas.map((t) => `"${t.closest(".an-tarjeta").querySelector("h3").textContent}"\n` + [...t.rows].map((f) => [...f.cells].map(celda).join(";")).join("\n")).join("\n\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" }));
    a.download = `analiticas-${E.vista}-${E.dias}-dias.csv`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }

  let lista = false;
  function preparar() {
    const p = $("panel-analiticas");
    p.addEventListener("click", (e) => {
      const b = e.target.closest("button"); if (!b) return;
      if (b.dataset.r && Number(b.dataset.r) !== E.dias) { E.dias = Number(b.dataset.r); pintar(); cargar(); }
      else if (b.dataset.vista) { E.vista = b.dataset.vista; pintar(); }
      else if (b.dataset.modo) { E.modo = b.dataset.modo; pintar(); }
      else if (b.dataset.todas !== undefined) { E.todas = !E.todas; pintar(); }
      else if (b.dataset.reintentar !== undefined) cargar(true);
    });
    p.addEventListener("input", (e) => { if (e.target.id === "anBuscar") { E.busqueda = e.target.value; buscar(e.target.value); } });
    p.addEventListener("change", (e) => { if (e.target.id === "anOrden") { E.orden = e.target.value; pintar(); $("anOrden").focus(); } });
    $("btnActualizarAnaliticas").addEventListener("click", () => cargar(true));
    $("btnExportarAnaliticas").addEventListener("click", exportar);
    prepararBorrado();
  }
  window.eofAnaliticasPanel = { abrir() { if (!lista) { lista = true; preparar(); pintar(); cargar(); } } };
})();
