// ---------- Pestaña "Podcast" del panel ----------
// Backend: /api/podcast* (worker/src/index.js y worker-secondary/src/index.js).
// Depende de globales de admin.js / ui-alertas.js: apiFetch(path, options), window.EOF.toast / confirmar.
(function () {
  "use strict";

  let items = [];
  let editando = null; // id en edición, o "nuevo"
  let cargado = false;
  let filtro = "todos"; // todos | episodio | entrevista | clip | borrador | revisar
  let buscar = "";
  let orden = "nuevo"; // nuevo | viejo | titulo
  let ocupado = false;
  const CLAVE_CACHE = "eof_podcast_panel"; // última lista vista: la pestaña se abre al momento y se refresca por detrás

  const $ = (id) => document.getElementById(id);
  const esc = (t) => String(t == null ? "" : t)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  const toast = (m, tipo) => { if (window.EOF && window.EOF.toast) window.EOF.toast(m, tipo || "info"); };
  const TIPOS = { episodio: "Episodio", entrevista: "Entrevista", clip: "Clip" };
  const PLAT = { youtube: "YouTube", spotify: "Spotify", ivoox: "iVoox", audio: "Audio" };
  const ICO = {
    cal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4.5" width="18" height="16.5" rx="3"/><path d="M8 2.8v3.4M16 2.8v3.4M3 10h18"/></svg>',
    reloj: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
    link: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/></svg>',
    user: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="3.6"/><path d="M4.5 20.5a7.5 7.5 0 0 1 15 0"/></svg>',
    play: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13l11-6.5z"/></svg>',
    estrella: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="m12 2.8 2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.1 6.3 20.3l1.2-6.4-4.7-4.4 6.4-.8z"/></svg>',
    lapiz: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19.5 8.5a2.1 2.1 0 0 0-3-3L5 17z"/></svg>',
    papelera: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12.2a2 2 0 0 0 2 1.8h6a2 2 0 0 0 2-1.8L18 7M9 7V4.5h6V7"/></svg>',
    ojo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="2.8"/></svg>',
    lupa: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/></svg>',
    subir: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15.5V4M12 4 8 8M12 4l4 4M4.5 16v2.5a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V16"/></svg>',
    mic: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="2.5" width="6" height="11" rx="3"/><path d="M5 10.5a7 7 0 0 0 14 0M12 17.5v4"/></svg>',
  };
  const fechaCorta = (f) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(f || ""));
    if (!m) return esc(f || "Sin fecha");
    const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    return esc(d.toLocaleDateString("es-ES", { day: "numeric", month: "short", year: "numeric" }).replace(/\./g, ""));
  };

  // Portada automática de la marca (la «buena»). Se usa cuando no hay portada propia y también cuando la que hay
  // no carga o es el hueco gris que YouTube devuelve para vídeos sin miniatura (120×90).
  const portadaAuto = (datos) => (window.EOFPortadaPodcast ? window.EOFPortadaPodcast.html(datos) : '<span class="pca-sin">' + ICO.mic + "</span>");
  let datosPrevia = null;   // datos con los que se dibuja la vista previa del formulario
  // YouTube no tiene todas las calidades de todos los vídeos: se prueba de mejor a peor y, si no hay ninguna
  // (o devuelve su hueco gris de 120 px), se dibuja la portada de la marca.
  const YT = /^(https:\/\/i\.ytimg\.com\/vi(?:_webp)?\/[\w-]+\/)(maxresdefault|hq720|sddefault|hqdefault|mqdefault|default)(\.\w+)/;
  const CALIDADES = ["maxresdefault", "sddefault", "hqdefault"];
  const mejorPortada = (u) => String(u || "").replace(YT, "$1" + CALIDADES[0] + "$3");
  function peorPortada(u) {
    const m = YT.exec(u || "");
    const i = m ? CALIDADES.indexOf(m[2]) : -1;
    return i >= 0 && i < CALIDADES.length - 1 ? u.replace(YT, "$1" + CALIDADES[i + 1] + "$3") : "";
  }
  const imgHtml = (u) => '<img src="' + esc(mejorPortada(u)) + '" alt="" loading="lazy" decoding="async">';
  function falloPortada(img) {
    const thumb = img.closest(".pca-thumb");
    if (!thumb || thumb.classList.contains("pca-auto")) return;
    const otra = peorPortada(img.src);
    if (otra) { img.src = otra; return; }
    const fila = thumb.closest(".pca-fila");
    const datos = fila ? items.find((x) => String(x.id) === fila.dataset.id) : datosPrevia;
    if (!datos) return;
    img.remove();
    thumb.classList.remove("pca-cargando");
    thumb.classList.add("pca-auto");
    thumb.insertAdjacentHTML("afterbegin", portadaAuto(datos));
    if (!fila && $("pcPrevNota")) $("pcPrevNota").textContent = "Esa imagen no carga: se usará la portada automática.";
  }
  // Los eventos error/load de <img> no burbujean: se escuchan en captura.
  document.addEventListener("error", (e) => { if (e.target && e.target.tagName === "IMG" && e.target.closest(".pca-thumb")) falloPortada(e.target); }, true);
  document.addEventListener("load", (e) => {
    const im = e.target;
    if (!im || im.tagName !== "IMG" || !im.closest(".pca-thumb")) return;
    if (im.naturalWidth > 0 && im.naturalWidth <= 120 && /ytimg\.com/.test(im.src)) falloPortada(im);
    else im.closest(".pca-thumb").classList.remove("pca-cargando");
  }, true);

  function enlaceDe(it) {
    const e = it.embed;
    if (!e) return "";
    if (e.plataforma === "youtube") return "https://www.youtube.com/watch?v=" + e.id;
    if (e.plataforma === "spotify") return "https://open.spotify.com/" + e.id;
    if (e.plataforma === "audio") return e.url;
    // Sin esto, al editar algo de iVoox el enlace salía vacío y se perdía al guardar.
    if (e.plataforma === "ivoox") return "https://www.ivoox.com/episodio_rf_" + e.id + "_1.html";
    return "";
  }

  const esqueleto = () => '<div class="pca-esq" aria-busy="true" aria-label="Cargando el podcast">' + '<div class="pca-fila pca-hueso"><div class="pca-thumb"></div><div class="pca-info"><i></i><i></i><i></i></div></div>'.repeat(4) + "</div>";
  async function cargar() {
    const cont = $("pcAdminLista");
    if (!cont) return;
    if (!items.length) {
      try { const c = JSON.parse(sessionStorage.getItem(CLAVE_CACHE) || "null"); if (Array.isArray(c) && c.length) { items = c; pintarLista(); } } catch { /* sin copia */ }
      if (!items.length) cont.innerHTML = esqueleto();
    }
    try {
      const r = await apiFetch("/api/podcast/admin");
      const nuevos = Array.isArray(r.items) ? r.items : [];
      const igual = cargado && JSON.stringify(nuevos) === JSON.stringify(items);
      items = nuevos;
      cargado = true;
      try { sessionStorage.setItem(CLAVE_CACHE, JSON.stringify(items)); } catch { /* sin almacenamiento */ }
      if (!igual) pintarLista();
    } catch (e) {
      if (items.length) { toast("No se ha podido actualizar el podcast: ves la última copia.", "error"); return; }
      cont.innerHTML = '<div class="pca-vacio pca-vacio-grande"><strong>No se ha podido cargar el podcast</strong><p>' + esc(e.message || "Sin conexión") + '</p><button type="button" class="pca-btn" data-act="recargar">Reintentar</button></div>';
    }
  }

  // Lo que le falta a una pieza para salir bien en /podcast.
  const faltaEn = (it) => [!it.embed && "el enlace", !it.descripcion && "la descripción", !it.duracion && "la duración"].filter(Boolean);
  const sinTildes = (t) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

  function pintarResumen() {
    const cont = $("pcAdminResumen");
    if (!cont) return;
    if (!items.length) { cont.hidden = true; cont.innerHTML = ""; return; }
    const n = (fn) => items.filter(fn).length;
    const filtros = [
      ["todos", "Todo", items.length],
      ["episodio", "Episodios", n((x) => x.tipo === "episodio")],
      ["entrevista", "Entrevistas", n((x) => x.tipo === "entrevista")],
      ["clip", "Clips", n((x) => x.tipo === "clip")],
      ["borrador", "Borradores", n((x) => !x.publicado)],
      ["revisar", "Por completar", n((x) => faltaEn(x).length)],
    ].filter((f) => f[2] || f[0] === "todos" || f[0] === filtro);
    // El buscador no se vuelve a crear al escribir: solo cambian los contadores.
    if (!$("pcBuscar")) {
      cont.innerHTML = '<div class="pca-barra"><label class="pca-buscar">' + ICO.lupa + '<span class="pca-sr">Buscar en el podcast</span><input type="search" id="pcBuscar" placeholder="Buscar por título o invitado" autocomplete="off"></label>' +
        '<label class="pca-orden"><span class="pca-sr">Ordenar</span><select id="pcOrden"><option value="nuevo">Más recientes</option><option value="viejo">Más antiguos</option><option value="titulo">Por título</option></select></label></div><div class="pca-filtros" id="pcFiltros" role="group" aria-label="Filtrar contenido"></div>';
      $("pcBuscar").value = buscar; $("pcOrden").value = orden;
      $("pcBuscar").addEventListener("input", (e) => { buscar = e.target.value; pintarLista(); });
      $("pcOrden").addEventListener("change", (e) => { orden = e.target.value; pintarLista(); });
    }
    cont.hidden = false;
    $("pcFiltros").innerHTML = filtros.map((f) => '<button type="button" class="pca-filtro' + (filtro === f[0] ? " activo" : "") + '" data-filtro="' + f[0] + '" aria-pressed="' + (filtro === f[0]) + '">' + f[1] + " <i>" + f[2] + "</i></button>").join("");
  }

  function visibles() {
    const q = sinTildes(buscar).split(/\s+/).filter(Boolean);
    return items.filter((it) => (filtro === "todos" ? true : filtro === "borrador" ? !it.publicado : filtro === "revisar" ? faltaEn(it).length : it.tipo === filtro)
      && q.every((p) => sinTildes([it.titulo, it.invitado, it.descripcion, it.numero ? "ep " + it.numero : ""].join(" ")).includes(p)))
      .sort((a, b) => orden === "titulo" ? a.titulo.localeCompare(b.titulo, "es") : (orden === "viejo" ? 1 : -1) * String(a.fecha).localeCompare(String(b.fecha)));
  }

  function pintarLista() {
    const cont = $("pcAdminLista");
    pintarResumen();
    if (!items.length) {
      cont.innerHTML = '<div class="pca-vacio pca-vacio-grande"><span class="pca-vacio-ico">' + ICO.mic + '</span><strong>Estrena el podcast</strong><p>Pega el enlace de YouTube o Spotify y rellenamos el título y la miniatura.</p><button type="button" class="pca-btn pca-primario" data-act="nuevo">Añadir el primero</button></div>';
      return;
    }
    const lista = visibles();
    if (!lista.length) {
      cont.innerHTML = '<div class="pca-vacio"><p>' + (buscar ? "Nada coincide con «" + esc(buscar) + "»." : "No hay contenido en este filtro.") + '</p><button type="button" class="pca-btn" data-act="limpiar">Ver todo</button></div>';
      return;
    }
    cont.innerHTML = lista.map((it) => {
      const plat = it.embed ? PLAT[it.embed.plataforma] || "" : "";
      const falta = faltaEn(it);
      const meta = [TIPOS[it.tipo] || it.tipo, (it.temporada ? "T" + it.temporada : "") + (it.temporada && it.numero ? " · " : "") + (it.numero ? "Ep. " + it.numero : ""), fechaCorta(it.fecha), plat, it.invitado ? "con " + it.invitado : ""].filter(Boolean);
      return '<article class="pca-fila' + (it.publicado ? "" : " pca-borrador") + (it.destacado ? " pca-destacada" : "") + '" data-id="' + esc(it.id) + '">' +
        '<button type="button" class="pca-thumb' + (it.portada ? " pca-cargando" : " pca-auto") + '" data-act="editar" aria-label="Editar ' + esc(it.titulo) + '">' + (it.portada ? imgHtml(it.portada) : portadaAuto(it)) +
        (it.duracion ? '<span class="pca-dur">' + esc(it.duracion) + "</span>" : "") + (it.destacado ? '<span class="pca-dest">' + ICO.estrella + "Destacado</span>" : "") + "</button>" +
        '<div class="pca-info"><strong title="' + esc(it.titulo) + '">' + esc(it.titulo) + "</strong>" +
        '<p class="pca-metas">' + meta.map((m) => "<span>" + esc(m) + "</span>").join("") + "</p>" +
        (it.descripcion ? '<p class="pca-desc">' + esc(it.descripcion) + "</p>" : "") +
        (falta.length ? '<button type="button" class="pca-falta" data-act="editar">Falta ' + esc(falta.length > 1 ? falta.slice(0, -1).join(", ") + " y " + falta[falta.length - 1] : falta[0]) + "</button>" : "") + "</div>" +
        '<div class="pca-acc"><button type="button" class="pca-pub" role="switch" aria-checked="' + !!it.publicado + '" data-act="publicar"' + (ocupado ? " disabled" : "") + '><i></i><span>' + (it.publicado ? "Publicado" : "Borrador") + "</span></button>" +
        '<span class="pca-acc-i"><button type="button" class="pca-i' + (it.destacado ? " on" : "") + '" data-act="destacar" aria-pressed="' + !!it.destacado + '" title="' + (it.destacado ? "Quitar de destacado" : "Destacar en /podcast") + '" aria-label="Destacar">' + ICO.estrella + "</button>" +
        (it.publicado ? '<a class="pca-i" href="/podcast?ep=' + encodeURIComponent(it.id) + '" target="_blank" rel="noopener" title="Ver en la web" aria-label="Ver en la web">' + ICO.ojo + "</a>" : "") +
        '<button type="button" class="pca-i" data-act="editar" title="Editar" aria-label="Editar">' + ICO.lapiz + "</button>" +
        '<button type="button" class="pca-i pca-peligro" data-act="borrar" title="Borrar" aria-label="Borrar">' + ICO.papelera + "</button></span></div></article>";
    }).join("");
    // Las que ya estaban en la caché del navegador pueden haber cargado antes de escuchar el evento.
    cont.querySelectorAll(".pca-cargando img").forEach((im) => { if (im.complete && im.naturalWidth > 120) im.parentNode.classList.remove("pca-cargando"); });
  }

  // Publicar y destacar sin abrir el formulario: se manda la pieza entera con ese único cambio.
  async function cambioRapido(id, cambio, aviso) {
    const it = items.find((x) => x.id === id);
    if (!it || ocupado) return;
    ocupado = true;
    const cuerpo = { tipo: it.tipo, fecha: it.fecha, titulo: it.titulo, enlace: enlaceDe(it), descripcion: it.descripcion, duracion: it.duracion, invitado: it.invitado, temporada: it.temporada, numero: it.numero,
      portada: YT.test(it.portada || "") ? "" : it.portada, destacado: it.destacado, publicado: it.publicado, ...cambio };
    try { await apiFetch("/api/podcast/" + encodeURIComponent(id), { method: "PUT", body: JSON.stringify(cuerpo) }); toast(aviso, "exito"); }
    catch (e) { toast(e.message || "No se ha podido guardar", "error"); }
    ocupado = false;
    await cargar();
    pintarLista();
  }

  function campo(id, etiqueta, valor, extra) {
    return '<label class="pca-campo"><span>' + etiqueta + '</span><input id="' + id + '" value="' + esc(valor) + '" ' + (extra || "") + "></label>";
  }

  // Vista previa de la portada dentro del formulario: la propia (URL), la del vídeo o la automática de la marca.
  const idYoutube = (t) => (/(?:youtu\.be\/|[?&]v=|\/(?:shorts|embed|live)\/)([\w-]{6,20})/.exec(t || "") || [])[1] || "";
  function pintarPrevia(base) {
    const cont = $("pcPrev"); if (!cont) return;
    const val = (id) => ($(id) ? $(id).value.trim() : "");
    const url = val("pcPortada"), yt = idYoutube(val("pcEnlace"));
    const propia = /^https:\/\//i.test(url) ? url : yt ? "https://i.ytimg.com/vi/" + yt + "/hqdefault.jpg" : "";
    const datos = { id: base.id || "nuevo", tipo: val("pcTipo") || base.tipo, titulo: val("pcTitulo"), temporada: val("pcTemp"), numero: val("pcNum"), invitado: val("pcInv") };
    const clave = propia || JSON.stringify(datos);
    datosPrevia = datos;
    if (cont.dataset.clave === clave) return;
    cont.dataset.clave = clave;
    cont.className = "pca-thumb pca-prev-thumb " + (propia ? "pca-cargando" : "pca-auto");
    cont.innerHTML = propia ? imgHtml(propia) : portadaAuto(datos);
    const nota = $("pcPrevNota");
    if (nota) nota.textContent = url && propia ? "Portada propia." : yt ? "La miniatura del vídeo de YouTube." : "Portada automática: se dibuja con el tipo, el número y el título.";
    const q = $("pcPortadaQuitar"); if (q) q.hidden = !url;
  }

  // Al pegar un enlace de YouTube o Spotify se trae el título y la miniatura. Nunca pisa lo ya escrito.
  let pidiendoMeta = "";
  async function traerDatos(base, aMano) {
    const enlace = $("pcEnlace") ? $("pcEnlace").value.trim() : "", nota = $("pcEnlaceNota");
    if (!/^https:\/\/\S+/.test(enlace) || (!aMano && (enlace === enlaceDe(base) || enlace === pidiendoMeta))) return;
    pidiendoMeta = enlace;
    nota.className = "pca-nota"; nota.textContent = "Buscando el título y la miniatura…";
    try {
      const m = await apiFetch("/api/podcast/metadatos?enlace=" + encodeURIComponent(enlace));
      if (!$("pcEnlace") || $("pcEnlace").value.trim() !== enlace) return;
      const puesto = [];
      if (m.titulo && !$("pcTitulo").value.trim()) { $("pcTitulo").value = m.titulo; puesto.push("el título"); }
      if (m.plataforma !== "youtube" && m.portadas && m.portadas[0] && !$("pcPortada").value.trim()) $("pcPortada").value = m.portadas[0];
      if (m.portadas && m.portadas[0]) puesto.push("la miniatura");
      nota.textContent = puesto.length ? "Hemos puesto " + puesto.join(" y ") + "." : m.encontrado ? "Enlace correcto: " + m.titulo : "Enlace válido. Escribe tú el título.";
      nota.classList.add("bien");
      $("pcTitulo").dispatchEvent(new Event("input", { bubbles: true }));
    } catch (e) {
      if (!$("pcEnlaceNota")) return;
      nota.textContent = e.message || "No se ha podido leer el enlace."; nota.classList.add("mal");
    }
    pintarPrevia(base);
  }

  async function subirPortada(file, base) {
    const nota = $("pcPrevNota");
    if (!file || !/^image\//.test(file.type)) { toast("Elige una imagen", "error"); return; }
    if (typeof subirImagenSuelta !== "function") { toast("No se puede subir ahora mismo: recarga la página", "error"); return; }
    nota.textContent = "Subiendo la portada…";
    $("pcPrev").classList.add("pca-cargando");
    try {
      const url = await subirImagenSuelta(file);
      if (!$("pcPortada")) return;
      $("pcPortada").value = url;
      $("pcPortada").dispatchEvent(new Event("input", { bubbles: true }));
    } catch (e) {
      toast(e.message || "No se ha podido subir", "error");
      if ($("pcPrev")) { $("pcPrev").dataset.clave = ""; pintarPrevia(base); }
    }
  }

  // Copia automática de lo que se escribe (ver borradores-seguros.js).
  const CAMPOS_COPIA = ["pcTipo", "pcFecha", "pcTitulo", "pcEnlace", "pcDesc", "pcDur", "pcInv", "pcTemp", "pcNum", "pcPortada"];
  const sesion = EOFBorradores.crearSesion("podcast", {
    formulario: () => $("pcAdminForm"),
    leer: () => {
      const d = { id: editando === null || editando === "nuevo" ? "" : editando, campos: {}, destacado: !!($("pcDest") && $("pcDest").checked), publicado: !!($("pcPub") && $("pcPub").checked) };
      CAMPOS_COPIA.forEach((id) => { d.campos[id] = $(id) ? $(id).value : ""; });
      return d;
    },
    titulo: (d) => d.campos.pcTitulo || d.campos.pcEnlace,
    texto: (d) => [d.campos.pcTitulo, d.campos.pcDesc].join(" ").trim(),
    articleId: (d) => d.id,
    nucleo: (d) => d.campos,
    hayTrabajo: (d) => !!(d.campos.pcTitulo.trim() || d.campos.pcDesc.trim() || d.campos.pcEnlace.trim()),
  });
  async function restaurarCopia(copia) {
    const d = copia.datos;
    const tab = $("tabPodcast");
    if (tab) tab.click();
    if (d.id) {
      if (!cargado) await cargar();
      if (!items.some((x) => x.id === d.id)) { toast("Ese contenido ya no está en la web. La copia sigue en «Sin guardar».", "error"); return false; }
    }
    cambiarFormulario(d.id || "nuevo");
    CAMPOS_COPIA.forEach((id) => { $(id).value = d.campos[id] || ""; });
    document.querySelectorAll("[name=pcTipoR]").forEach((el) => { el.checked = el.value === $("pcTipo").value; });
    $("pcDest").checked = d.destacado; $("pcPub").checked = d.publicado;
    $("pcTitulo").dispatchEvent(new Event("input", { bubbles: true }));
    sesion.adoptar(copia);
    toast("Contenido recuperado. Aún no está guardado en la web.", "exito");
    return true;
  }
  function cambiarFormulario(nuevo) {
    conservarAntesDeCambiar(sesion);
    editando = nuevo;
    pintarFormulario();
  }

  function pintarFormulario() { pintarFormularioSinCopia(); sesion.empezar(); }
  function pintarFormularioSinCopia() {
    const cont = $("pcAdminForm");
    if (editando === null) { cont.innerHTML = ""; cont.hidden = true; return; }
    const it = editando === "nuevo" ? { tipo: "episodio", fecha: new Date().toISOString().slice(0, 10), publicado: true } : items.find((x) => x.id === editando) || {};
    cont.hidden = false;
    cont.innerHTML =
      '<div class="pca-form-cab"><span class="pca-form-ico">' + (editando === "nuevo" ? ICO.mic : ICO.lapiz) + '</span><div><h3>' + (editando === "nuevo" ? "Nuevo contenido" : "Editar contenido") + '</h3><p>Los campos con * son obligatorios.</p></div>' +
      '<button type="button" class="pca-cerrar" data-act="cancelar" aria-label="Cerrar">✕</button></div>' +
      '<div class="pca-form-2"><div class="pca-grid">' +
      '<div class="pca-ancho">' + campo("pcEnlace", "1. Pega el enlace", enlaceDe(it), 'placeholder="YouTube, Spotify, iVoox o un .mp3" inputmode="url"') + '<p class="pca-nota" id="pcEnlaceNota" role="status">' + "Con YouTube y Spotify ponemos solos el título y la miniatura." + "</p></div>" +
      '<div class="pca-ancho">' + campo("pcTitulo", "2. Título *", it.titulo || "", 'maxlength="150"') + "</div>" +
      '<fieldset class="pca-tipos pca-ancho"><legend>3. Qué es</legend>' + Object.keys(TIPOS).map((k) => '<label><input type="radio" name="pcTipoR" value="' + k + '"' + (it.tipo === k ? " checked" : "") + "><span>" + TIPOS[k] + "</span></label>").join("") + '<input type="hidden" id="pcTipo" value="' + esc(it.tipo || "episodio") + '"></fieldset>' +
      '<label class="pca-campo pca-ancho"><span>Descripción</span><textarea id="pcDesc" rows="4" maxlength="2000" placeholder="De qué se habla y por qué merece la pena escucharlo">' + esc(it.descripcion || "") + "</textarea></label>" +
      campo("pcFecha", "Fecha", it.fecha || "", 'type="date"') +
      campo("pcDur", "Duración", it.duracion || "", 'maxlength="12" placeholder="42:10"') +
      campo("pcInv", "Invitado", it.invitado || "", 'maxlength="100"') +
      '<div class="pca-par">' + campo("pcTemp", "Temporada", it.temporada || "", 'type="number" min="1"') + campo("pcNum", "Episodio", it.numero || "", 'type="number" min="1"') + "</div></div>" +
      '<aside class="pca-prev" id="pcSuelta"><span class="pca-prev-etq">Así se verá la portada</span><div class="pca-thumb pca-prev-thumb" id="pcPrev"></div><small class="pca-prev-nota" id="pcPrevNota" role="status"></small>' +
      '<div class="pca-prev-b"><label class="pca-btn">' + ICO.subir + 'Subir otra<input type="file" id="pcArchivo" accept="image/*"></label><button type="button" class="pca-btn" id="pcPortadaQuitar" hidden>Quitar</button></div>' +
      '<small class="pca-prev-nota">También puedes arrastrar una imagen aquí.</small><details class="pca-url"><summary>Usar la dirección de una imagen</summary>' +
      campo("pcPortada", "Dirección https", it.embed && it.embed.plataforma === "youtube" && /ytimg\.com/.test(it.portada || "") ? "" : (it.portada || ""), 'placeholder="https://…" inputmode="url"') + "</details></aside></div>" +
      '<div class="pca-seccion">Visibilidad</div>' +
      '<div class="pca-checks"><label class="pca-switch"><input type="checkbox" id="pcDest"' + (it.destacado ? " checked" : "") + '><span class="pca-pista"></span><span class="pca-switch-txt"><strong>Destacado</strong><small>Sale en grande en /podcast</small></span></label>' +
      '<label class="pca-switch"><input type="checkbox" id="pcPub"' + (it.publicado !== false ? " checked" : "") + '><span class="pca-pista"></span><span class="pca-switch-txt"><strong>Publicado</strong><small>Visible para los lectores</small></span></label></div>' +
      '<div class="pca-botones"><button type="button" class="pca-btn pca-primario" data-act="guardar">Guardar</button>' +
      '<button type="button" class="pca-btn" data-act="cancelar">Cancelar</button></div>';
    ['pcTipo', 'pcTitulo', 'pcEnlace', 'pcPortada', 'pcTemp', 'pcNum', 'pcInv'].forEach((id) => {
      const el = $(id); if (el) { el.addEventListener('input', () => pintarPrevia(it)); el.addEventListener('change', () => pintarPrevia(it)); }
    });
    cont.querySelectorAll("[name=pcTipoR]").forEach((el) => el.addEventListener("change", () => { $("pcTipo").value = el.value; $("pcTipo").dispatchEvent(new Event("input", { bubbles: true })); }));
    $("pcEnlace").addEventListener("input", () => { clearTimeout(cont._meta); cont._meta = setTimeout(() => traerDatos(it), 600); });
    $("pcArchivo").addEventListener("change", (e) => { subirPortada(e.target.files[0], it); e.target.value = ""; });
    $("pcPortadaQuitar").addEventListener("click", () => { $("pcPortada").value = ""; $("pcPortada").dispatchEvent(new Event("input", { bubbles: true })); });
    const suelta = $("pcSuelta");
    ["dragover", "dragleave", "drop"].forEach((ev) => suelta.addEventListener(ev, (e) => {
      if (ev !== "dragleave") { e.preventDefault(); e.stopPropagation(); }
      suelta.classList.toggle("encima", ev === "dragover");
      if (ev === "drop" && e.dataTransfer.files[0]) subirPortada(e.dataTransfer.files[0], it);
    }));
    pintarPrevia(it);
    $(editando === "nuevo" ? "pcEnlace" : "pcTitulo").focus({ preventScroll: true });
    cont.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  async function guardar() {
    const val = (id) => ($(id) ? $(id).value.trim() : "");
    const cuerpo = {
      tipo: val("pcTipo"), fecha: val("pcFecha"), titulo: val("pcTitulo"), enlace: val("pcEnlace"), descripcion: val("pcDesc"),
      duracion: val("pcDur"), invitado: val("pcInv"), temporada: val("pcTemp"), numero: val("pcNum"), portada: val("pcPortada"),
      destacado: $("pcDest").checked, publicado: $("pcPub").checked,
    };
    if (!cuerpo.titulo) { toast("Falta el título", "error"); $("pcTitulo").focus(); return; }
    const btn = document.querySelector('#pcAdminForm [data-act="guardar"]');
    btn.disabled = true; btn.textContent = "Guardando…";
    sesion.guardar();
    const enviado = sesion.nucleo();
    try {
      if (editando === "nuevo") await apiFetch("/api/podcast", { method: "POST", body: JSON.stringify(cuerpo) });
      else await apiFetch("/api/podcast/" + encodeURIComponent(editando), { method: "PUT", body: JSON.stringify(cuerpo) });
      toast("Guardado", "exito");
      sesion.confirmado(enviado);
      editando = null; pintarFormulario(); await cargar();
    } catch (e) {
      toast(e.message || "No se pudo guardar", "error");
    } finally { btn.disabled = false; btn.textContent = "Guardar"; }
  }

  async function borrar(id) {
    const it = items.find((x) => x.id === id);
    const ok = await (window.EOF && window.EOF.confirmar
      ? window.EOF.confirmar('¿Borrar "' + (it ? it.titulo : "") + '"? No se puede deshacer.', { tipo: "peligro" })
      : Promise.resolve(window.confirm("¿Borrar este contenido?")));
    if (!ok) return;
    try {
      await apiFetch("/api/podcast/" + encodeURIComponent(id), { method: "DELETE" });
      toast("Borrado", "exito");
      await cargar();
    } catch (e) { toast(e.message || "No se pudo borrar", "error"); }
  }

  function iniciar() {
    const panel = $("panel-podcast");
    if (!panel) return;
    EOFBorradores.registrarTipo("podcast", { nombre: "Podcast", restaurar: restaurarCopia });
    EOFBorradores.montarAviso($("pcAdminForm"), ["podcast"]);
    panel.addEventListener("click", (ev) => {
      const f = ev.target.closest("[data-filtro]");
      if (f) { filtro = f.dataset.filtro; pintarLista(); return; }
      const b = ev.target.closest("[data-act]");
      if (!b) return;
      const fila = b.closest("[data-id]");
      const act = b.dataset.act;
      if (act === "nuevo") cambiarFormulario("nuevo");
      else if (act === "recargar") cargar();
      else if (act === "limpiar") { filtro = "todos"; buscar = ""; if ($("pcBuscar")) $("pcBuscar").value = ""; pintarLista(); }
      else if (act === "publicar" && fila) { const it = items.find((x) => x.id === fila.dataset.id); cambioRapido(it.id, { publicado: !it.publicado }, it.publicado ? "Pasado a borrador: ya no se ve en la web." : "Publicado en /podcast."); }
      else if (act === "destacar" && fila) { const it = items.find((x) => x.id === fila.dataset.id); cambioRapido(it.id, { destacado: !it.destacado }, it.destacado ? "Ya no está destacado." : "Destacado: sale en grande en /podcast."); }
      else if (act === "editar" && fila) cambiarFormulario(fila.dataset.id);
      else if (act === "borrar" && fila) borrar(fila.dataset.id);
      else if (act === "guardar") guardar();
      else if (act === "cancelar") cambiarFormulario(null);
    });
    const tab = $("tabPodcast");
    if (tab) tab.addEventListener("click", () => cargar());
    if (tab && tab.classList.contains("activo")) cargar();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", iniciar);
  else iniciar();
})();
