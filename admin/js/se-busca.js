// ---------- Pestaña «Se busca»: lo que necesita el medio ----------
// Los Responsables marcan qué roles y ayudas hacen falta; todo el equipo lo ve y responde «Me interesa» o
// «Conozco a alguien». Solo los Responsables ven quién ha respondido y llevan el seguimiento.
// Backend: /api/necesidades* (worker/src/se-busca.js). Depende de globales: USER, apiFetch, escudoUrlAdmin, EOF.
(function () {
  "use strict";
  const panel = document.getElementById("panel-seBusca");
  if (!panel || typeof USER === "undefined" || !USER) return;
  const ADMIN = USER.rol === "admin";
  const CLAVE_VISTAS = "eof_sebusca_vistas_" + USER.id;
  const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const toast = (m, t) => { try { window.EOF.toast(m, t || "info"); } catch { /* sin avisos */ } };
  const plural = (n, a, b) => `${n} ${n === 1 ? a : b}`;
  const svg = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
  // área: [nombre, rol que se pide, icono, color, requisitos de ejemplo]
  const AREAS = {
    redaccion: ["Redacción", "Redactor/a", '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>', "#1d6fd1", "Escribir con buena ortografía\nSeguir al equipo cada semana"],
    fotografia: ["Fotografía", "Fotógrafo/a", '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>', "#7c3aed", "Cámara propia\nPoder ir a los partidos en casa"],
    redes: ["Redes sociales", "Community manager", '<circle cx="6" cy="12" r="3"/><circle cx="18" cy="6" r="3"/><circle cx="18" cy="18" r="3"/><path d="M8.6 10.6l6.8-3.2M8.6 13.4l6.8 3.2"/>', "#c02677", "Manejar X e Instagram con soltura\nDisponibilidad en días de partido"],
    video: ["Vídeo", "Editor/a de vídeo", '<rect x="2.5" y="5.5" width="13" height="13" rx="2"/><path d="m21.5 8-6 4 6 4z"/>', "#c2410c", "Editar clips verticales\nEntregar en el día"],
    podcast: ["Podcast", "Voz para el podcast", '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>', "#b00f26", "Micrófono decente\nPoder grabar una tarde a la semana"],
    diseno: ["Diseño", "Diseñador/a gráfico", '<path d="M12 3a9 9 0 1 0 0 18c1.5 0 2-1 1.6-2.2-.5-1.4.3-2.8 1.9-2.8H18a3 3 0 0 0 3-3c0-5.5-4-10-9-10z"/><circle cx="8" cy="10" r="1"/><circle cx="12" cy="7.5" r="1"/><circle cx="16" cy="10" r="1"/>', "#0f766e", "Hacer plantillas para redes\nEnseñar algún trabajo anterior"],
    web: ["Web y datos", "Ayuda con la web", '<path d="m8 8-4 4 4 4M16 8l4 4-4 4M13.5 5l-3 14"/>', "#334155", "Conocimientos básicos de web"],
    otro: ["Otra ayuda", "Otra ayuda", '<path d="M12 21s-7-4.6-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 11c0 5.4-7 10-7 10z"/>', "#4d7c0f", ""],
  };
  const I = {
    mas: svg('<path d="M12 5v14M5 12h14"/>'), ok: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>'), lapiz: svg('<path d="M4 20h4L19 9l-4-4L4 16z"/>'),
    mano: svg('<path d="M7 11V6.5a1.5 1.5 0 0 1 3 0V11V4.5a1.5 1.5 0 0 1 3 0V11V5.5a1.5 1.5 0 0 1 3 0V13c0 4.5-2 8-6 8-3 0-4.5-1.5-6-4.5L2.6 13a1.6 1.6 0 0 1 2.8-1.5z"/>'),
    gente: svg('<circle cx="9" cy="8" r="3.2"/><path d="M3 20c.6-3.4 3-5 6-5s5.4 1.6 6 5"/><path d="M16 5.2a3.2 3.2 0 0 1 0 5.6M18 15c1.8.5 2.7 2 3 5"/>'),
    cerrar: svg('<path d="M6 6l12 12M18 6 6 18"/>'), ojo: svg('<path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="2.8"/>'),
  };
  const ESTADO_INT = { nuevo: "Sin ver", hablando: "Hablando", elegido: "Elegido", descartado: "No encaja" };
  let d = null, error = "", vista = "abierta", area = "", comoEquipo = false, ocupado = false;

  const leerVistas = () => { try { return new Set(JSON.parse(localStorage.getItem(CLAVE_VISTAS) || "[]")); } catch { return new Set(); } };
  function dia(iso) {
    const f = new Date(String(iso).length <= 10 ? iso + "T12:00:00" : iso);
    return isNaN(f) ? "" : f.toLocaleDateString("es-ES", { day: "numeric", month: "long" });
  }
  function plazo(iso) {
    if (!iso) return "";
    const n = Math.ceil((new Date(iso + "T23:59:59") - Date.now()) / 86400000);
    return n < 0 ? "Plazo terminado" : n <= 1 ? "Último día" : n <= 14 ? `Quedan ${n} días` : `Hasta el ${dia(iso)}`;
  }
  const gestiono = () => ADMIN && !comoEquipo;
  const porId = (id) => d && d.necesidades.find((x) => x.id === Number(id));
  // Urgentes primero; después las de plazo más cercano y las más nuevas.
  const ordenar = (l) => l.slice().sort((a, b) => (b.estado === "abierta") - (a.estado === "abierta") || b.urgente - a.urgente || (a.fecha_limite || "9999").localeCompare(b.fecha_limite || "9999") || String(b.creada).localeCompare(String(a.creada)));

  // ---------- tarjetas ----------
  function escudo(club) {
    let src = "";
    try { src = club && typeof escudoUrlAdmin === "function" ? escudoUrlAdmin(club) : ""; } catch { src = ""; }
    return src ? `<img class="sb-escudo" src="${esc(src)}" alt="" loading="lazy" width="30" height="30">` : "";
  }
  function interesados(x) {
    const l = x.interesados || [];
    if (!l.length) return `<p class="sb-nadie">Todavía no ha respondido nadie.</p>`;
    return `<ul class="sb-personas">${l.map((p) => `<li class="e-${esc(p.estado)}">
      <span class="sb-av">${/^https:\/\//.test(p.avatar) ? `<img src="${esc(p.avatar)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : esc((p.nombre || "?").slice(0, 1).toUpperCase())}</span>
      <div><b>${esc(p.nombre)}</b><small>${p.tipo === "yo" ? "Se ofrece" : "Conoce a alguien"}</small>${p.mensaje ? `<p>${esc(p.mensaje)}</p>` : ""}
      <span class="sb-p-acc">${p.email ? `<a href="mailto:${esc(p.email)}?subject=${encodeURIComponent("Se busca: " + x.titulo)}">Escribir</a>` : ""}<button type="button" data-sb="ficha" data-uid="${p.uid}">Ver ficha</button></span></div>
      <label><span class="sb-sr">Seguimiento de ${esc(p.nombre)}</span><select data-sb-int="${x.id}" data-uid="${p.uid}">${Object.entries(ESTADO_INT).map(([k, t]) => `<option value="${k}"${p.estado === k ? " selected" : ""}>${t}</option>`).join("")}</select></label></li>`).join("")}</ul>`;
  }
  function tarjeta(x) {
    const a = AREAS[x.tipo] || AREAS.otro, abierta = x.estado === "abierta", mia = x.mi_interes, nueva = !ADMIN && abierta && !vistasAlEntrar.has(x.id);
    const meta = [x.plazas > 1 ? `${x.plazas} plazas` : "1 plaza", x.dedicacion, abierta ? plazo(x.fecha_limite) : ""].filter(Boolean);
    const nuevos = (x.interesados || []).filter((p) => p.estado === "nuevo").length;
    return `<article class="sb-carta${x.urgente && abierta ? " sb-urgente" : ""}${abierta ? "" : " sb-pasada"}" style="--a:${a[3]}" data-id="${x.id}">
      <header><span class="sb-ico">${svg(a[2])}</span><span class="sb-area">${a[0]}</span>
        ${!abierta ? `<em class="sb-sello">${x.estado === "cubierta" ? "Cubierta" : "Cerrada"}</em>` : x.urgente ? `<em class="sb-sello urg">Nos corre prisa</em>` : nueva ? `<em class="sb-sello">Nueva</em>` : ""}</header>
      <h3>${esc(x.titulo)}</h3>
      ${x.club ? `<p class="sb-club">${escudo(x.club)}${esc(x.club)}</p>` : ""}
      ${x.descripcion ? `<p class="sb-desc">${esc(x.descripcion)}</p>` : ""}
      ${x.requisitos.length ? `<ul class="sb-req">${x.requisitos.map((r) => `<li>${I.ok}${esc(r)}</li>`).join("")}</ul>` : ""}
      <p class="sb-meta">${meta.map((m) => `<span>${esc(m)}</span>`).join("")}</p>
      ${gestiono() ? `<details class="sb-resp"${nuevos ? " open" : ""}><summary>${I.gente}${plural(x.interesados.length, "respuesta", "respuestas")}${nuevos ? `<b>${plural(nuevos, "nueva", "nuevas")}</b>` : ""}</summary>${interesados(x)}</details>
        <footer>${abierta ? `<button type="button" class="sb-btn sb-pri" data-sb="cubierta">${I.ok}Ya está cubierta</button>` : `<button type="button" class="sb-btn" data-sb="abierta">Volver a abrir</button>`}
          <button type="button" class="sb-btn" data-sb="editar">${I.lapiz}Editar</button>${abierta ? `<button type="button" class="sb-btn sb-liso" data-sb="cerrada">Retirar</button>` : `<button type="button" class="sb-btn sb-liso" data-sb="borrar">Borrar</button>`}</footer>`
      : !abierta ? `<footer><p class="sb-gracias">Ya tenemos a alguien. Gracias a quienes ayudasteis.</p></footer>`
      : mia ? `<footer class="sb-hecho"><p>${I.ok}<span><b>${mia.tipo === "yo" ? "Te has apuntado" : "Nos has propuesto a alguien"}</b>Un Responsable hablará contigo.</span></p><button type="button" class="sb-btn sb-liso" data-sb="retirar">Retirar</button></footer>`
      : `<footer><button type="button" class="sb-btn sb-pri" data-sb="yo">${I.mano}Me interesa</button><button type="button" class="sb-btn" data-sb="conozco">${I.gente}Conozco a alguien</button></footer>`}
    </article>`;
  }

  let vistasAlEntrar = leerVistas();
  const esqueleto = `<div class="sb-rejilla" aria-busy="true" aria-label="Cargando">${"<div class='sb-esq'></div>".repeat(3)}</div>`;
  function pintar() {
    if (!d) { panel.innerHTML = `<div class="sb">${error ? `<div class="sb-vacio"><h3>No se ha podido cargar</h3><p>${esc(error)}</p><button type="button" class="sb-btn" data-sb="recargar">Reintentar</button></div>` : esqueleto}</div>`; return; }
    const todas = d.necesidades, abiertas = todas.filter((x) => x.estado === "abierta");
    const filtro = gestiono() ? vista : "";
    const lista = ordenar(todas.filter((x) => (!area || x.tipo === area) && (gestiono() ? (filtro === "abierta" ? x.estado === "abierta" : x.estado !== "abierta") : x.estado !== "cerrada")));
    const usadas = Object.keys(AREAS).filter((k) => abiertas.some((x) => x.tipo === k));
    const plazas = abiertas.reduce((s, x) => s + x.plazas, 0);
    const cab = `<header class="sb-cab"><div><h2>Se busca</h2><p>${gestiono()
      ? "Marca lo que os hace falta. Todo el equipo lo verá aquí y en su Inicio."
      : abiertas.length ? `Ahora mismo nos ${plazas === 1 ? "falta 1 persona" : `faltan ${plazas} personas`}. Si te ves en algo, o conoces a alguien, dínoslo.` : "Cuando nos haga falta alguien, lo verás aquí."}</p></div>
      ${ADMIN ? `<div class="sb-cab-b"><button type="button" class="sb-btn" data-sb="alternar" aria-pressed="${comoEquipo}">${I.ojo}${comoEquipo ? "Volver a gestionar" : "Verlo como el equipo"}</button>${comoEquipo ? "" : `<button type="button" class="sb-btn sb-pri" data-sb="nueva">${I.mas}Nueva búsqueda</button>`}</div>` : ""}</header>`;
    const roles = gestiono() ? `<section class="sb-roles" aria-labelledby="sbRolesT"><h3 id="sbRolesT">¿Qué rol necesitamos?</h3><div>${Object.entries(AREAS).map(([k, a]) => {
      const n = abiertas.filter((x) => x.tipo === k).reduce((s, x) => s + x.plazas, 0);
      return `<button type="button" class="sb-rol${n ? " activo" : ""}" style="--a:${a[3]}" data-sb="rol" data-area="${k}"><span class="sb-ico">${svg(a[2])}</span><b>${a[1]}</b><small>${n ? `Buscando ${n}` : "Marcar"}</small></button>`;
    }).join("")}</div></section>` : "";
    const filtros = `<div class="sb-filtros">${gestiono() ? `<div class="sb-seg" role="group" aria-label="Estado">${[["abierta", "Abiertas", abiertas.length], ["pasada", "Cubiertas y retiradas", todas.length - abiertas.length]].map(([k, t, n]) => `<button type="button" data-sb="vista" data-v="${k}" aria-pressed="${vista === k}">${t} <i>${n}</i></button>`).join("")}</div>` : ""}
      ${usadas.length > 1 ? `<div class="sb-chips" role="group" aria-label="Área"><button type="button" data-sb="area" data-v="" aria-pressed="${!area}">Todo</button>${usadas.map((k) => `<button type="button" data-sb="area" data-v="${k}" aria-pressed="${area === k}">${AREAS[k][0]}</button>`).join("")}</div>` : ""}</div>`;
    const vacio = gestiono()
      ? `<div class="sb-vacio"><h3>${vista === "abierta" ? "No estáis buscando a nadie" : "Nada por aquí todavía"}</h3><p>${vista === "abierta" ? "Pulsa arriba el rol que necesitáis: se rellena casi solo." : "Aquí quedan las búsquedas que ya habéis cubierto o retirado."}</p></div>`
      : `<div class="sb-vacio"><h3>Ahora mismo no falta nadie</h3><p>¿Se te ocurre algo en lo que podrías ayudar? Díselo a cualquier Responsable.</p></div>`;
    panel.innerHTML = `<div class="sb">${cab}${roles}${filtros}${lista.length ? `<div class="sb-rejilla">${lista.map(tarjeta).join("")}</div>` : vacio}</div>`;
  }

  // ---------- datos ----------
  const aLaVista = () => panel.classList.contains("activo");
  async function cargar() {
    if (!d) pintar();
    try { d = await apiFetch("/api/necesidades"); if (!Array.isArray(d.necesidades)) throw new Error("Respuesta no válida"); error = ""; }
    catch (e) { error = (e && e.message) || "Sin conexión"; if (d) return; }
    pintar();
    anotarVistas(); insignia(); pintarInicio();
  }
  function anotarVistas() {
    if (ADMIN || !d || !aLaVista()) return;
    const ids = d.necesidades.filter((x) => x.estado === "abierta").map((x) => x.id);
    try { localStorage.setItem(CLAVE_VISTAS, JSON.stringify(ids)); } catch { /* sin almacenamiento */ }
  }
  function ponerInsignia(n) {
    const b = document.getElementById("badgeSeBusca");
    if (b) { b.textContent = n; b.style.display = n ? "" : "none"; }
  }
  function insignia() {
    if (!d) return;
    const ab = d.necesidades.filter((x) => x.estado === "abierta");
    ponerInsignia(ADMIN ? ab.reduce((s, x) => s + x.interesados.filter((p) => p.estado === "nuevo").length, 0) : ab.filter((x) => !leerVistas().has(x.id)).length);
  }
  async function contar() {
    try {
      const r = await apiFetch("/api/necesidades/pendientes");
      ponerInsignia(ADMIN ? Number(r.nuevos) || 0 : (r.abiertas || []).filter((id) => !leerVistas().has(id)).length);
    } catch { /* el contador es un extra */ }
  }
  async function enviar(ruta, method, cuerpo, aviso) {
    if (ocupado) return false;
    ocupado = true;
    try {
      await apiFetch("/api/necesidades" + ruta, { method, ...(cuerpo ? { body: JSON.stringify(cuerpo) } : {}) });
      if (aviso) toast(aviso, "exito");
      await cargar();
      return true;
    } finally { ocupado = false; }
  }
  const intentar = (...a) => enviar(...a).catch((e) => toast(e.message || "No se ha podido guardar", "error"));

  // ---------- ventana (formulario y respuesta) ----------
  let dlg = null;
  function ventana(html, alEnviar) {
    if (dlg) dlg.remove();
    dlg = document.createElement("dialog");
    dlg.className = "sb-dlg";
    dlg.innerHTML = `<form method="dialog"><button type="button" class="sb-x" data-sb-cerrar aria-label="Cerrar">${I.cerrar}</button>${html}<p class="sb-err" role="alert" hidden></p></form>`;
    document.body.appendChild(dlg);
    const f = dlg.querySelector("form");
    dlg.addEventListener("close", () => { dlg.remove(); dlg = null; });
    // accesibilidad.js se queda con Escape en todo el panel: aquí se cierra a mano.
    dlg.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); dlg.close(); } });
    dlg.addEventListener("click", (e) => { if (e.target.closest("[data-sb-cerrar]")) dlg.close(); });
    f.addEventListener("submit", async (e) => {
      e.preventDefault();
      const b = f.querySelector("[type=submit]"), err = f.querySelector(".sb-err");
      b.disabled = true; err.hidden = true;
      try { if (await alEnviar(new FormData(f)) !== false && dlg) dlg.close(); } catch (x) { err.textContent = x.message || "No se ha podido guardar"; err.hidden = false; }
      b.disabled = false;
    });
    dlg.showModal();
    return f;
  }
  const clubes = () => { try { return [...new Set(Object.values(CLUBS_BY_CATEGORY).flat())].sort((a, b) => a.localeCompare(b, "es")); } catch { return []; } };
  function formulario(x, areaNueva) {
    const k0 = x ? x.tipo : areaNueva || "redaccion";
    const v = x || { titulo: areaNueva ? AREAS[k0][1] : "", requisitos: areaNueva ? AREAS[k0][4].split("\n").filter(Boolean) : [], plazas: 1 };
    const f = ventana(`<h3>${x ? "Editar la búsqueda" : "¿A quién buscamos?"}</h3>
      <fieldset class="sb-tipos"><legend>Área</legend>${Object.entries(AREAS).map(([k, a]) => `<label style="--a:${a[3]}"><input type="radio" name="tipo" value="${k}"${k === k0 ? " checked" : ""}><span>${svg(a[2])}${a[0]}</span></label>`).join("")}</fieldset>
      <label>Qué buscamos<input name="titulo" required minlength="4" maxlength="90" value="${esc(v.titulo)}" placeholder="Fotógrafo para los partidos del FC Andorra"></label>
      <label>Explícalo un poco<textarea name="descripcion" rows="3" maxlength="1200" placeholder="Qué haría, con quién trabajaría, qué se lleva a cambio…">${esc(v.descripcion || "")}</textarea></label>
      <label><span class="sb-lab">Qué pedimos <small>una cosa por línea</small></span><textarea name="requisitos" rows="3">${esc(v.requisitos.join("\n"))}</textarea></label>
      <div class="sb-dos"><label><span class="sb-lab">Club <small>si es para uno</small></span><input name="club" list="sbClubes" maxlength="80" value="${esc(v.club || "")}" autocomplete="off"><datalist id="sbClubes">${clubes().map((c) => `<option value="${esc(c)}">`).join("")}</datalist></label>
        <label>Dedicación<input name="dedicacion" maxlength="80" value="${esc(v.dedicacion || "")}" placeholder="Un partido cada dos semanas"></label>
        <label>Plazas<input type="number" name="plazas" min="1" max="50" required value="${v.plazas}"></label>
        <label><span class="sb-lab">Fecha límite <small>opcional</small></span><input type="date" name="fecha_limite" value="${esc(v.fecha_limite || "")}"></label></div>
      <label class="sb-check"><input type="checkbox" name="urgente"${v.urgente ? " checked" : ""}><span><b>Nos corre prisa</b>Sale destacada y la primera de la lista.</span></label>
      <div class="sb-dlg-b"><button type="button" class="sb-btn" data-sb-cerrar>Cancelar</button><button type="submit" class="sb-btn sb-pri">${x ? "Guardar" : "Publicar para el equipo"}</button></div>`, (fd) => {
      const c = Object.fromEntries(fd); c.urgente = fd.has("urgente");
      vista = "abierta"; area = "";
      return enviar(x ? `/${x.id}` : "", x ? "PUT" : "POST", c, x ? "Cambios guardados." : "Publicado: el equipo ya lo ve.");
    });
    // Al cambiar de área se cambia el ejemplo, solo si no se ha tocado.
    let ult = k0;
    f.addEventListener("change", (e) => {
      if (e.target.name !== "tipo") return;
      const a = AREAS[ult], b = AREAS[e.target.value];
      if (!f.titulo.value || f.titulo.value === a[1]) f.titulo.value = b[1];
      if (!f.requisitos.value.trim() || f.requisitos.value.trim() === a[4]) f.requisitos.value = b[4];
      ult = e.target.value;
    });
    const t = f.querySelector("[name=titulo]"); t.focus(); t.setSelectionRange(t.value.length, t.value.length);
  }
  function responder(x, tipo) {
    const yo = tipo === "yo";
    ventana(`<h3>${yo ? "¡Genial! ¿Nos cuentas algo?" : "¿A quién conoces?"}</h3><p class="sb-dlg-p">${esc(x.titulo)}</p>
      <label>${yo ? "Mensaje para los Responsables <small>opcional</small>" : "Quién es y cómo le escribimos"}<textarea name="mensaje" rows="4" maxlength="500"${yo ? "" : " required"} placeholder="${yo ? "Tu experiencia, cuándo puedes, lo que quieras contar" : "Un amigo que hace fotos. Su Instagram es… y ya le he avisado"}"></textarea></label>
      ${yo ? "" : `<p class="sb-nota">Pregúntale antes si le parece bien que le escribamos.</p>`}
      <div class="sb-dlg-b"><button type="button" class="sb-btn" data-sb-cerrar>Cancelar</button><button type="submit" class="sb-btn sb-pri">Enviar</button></div>`,
    (fd) => enviar(`/${x.id}/interes`, "POST", { tipo, mensaje: fd.get("mensaje") }, "Enviado. Un Responsable hablará contigo."));
  }

  // ---------- eventos ----------
  panel.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-sb]");
    if (!b) return;
    const c = b.closest("[data-id]"), x = c && porId(c.dataset.id), q = b.dataset.sb;
    if (q === "recargar") { d = null; error = ""; cargar(); }
    else if (q === "nueva") formulario(null);
    else if (q === "rol") formulario(null, b.dataset.area);
    else if (q === "alternar") { comoEquipo = !comoEquipo; area = ""; pintar(); }
    else if (q === "vista") { vista = b.dataset.v; pintar(); }
    else if (q === "area") { area = b.dataset.v; pintar(); }
    else if (q === "ficha") { if (window.EOFCargos) window.EOFCargos.abrir(b.dataset.uid, "info"); }
    else if (!x) return;
    else if (q === "editar") formulario(x);
    else if (q === "yo" || q === "conozco") responder(x, q);
    else if (q === "retirar") intentar(`/${x.id}/interes`, "DELETE", null, "Respuesta retirada.");
    else if (q === "cubierta" || q === "cerrada" || q === "abierta") intentar(`/${x.id}/estado`, "POST", { estado: q }, { cubierta: "¡Cubierta! El equipo lo verá durante 30 días.", cerrada: "Retirada: el equipo ya no la ve.", abierta: "Abierta otra vez." }[q]);
    else if (q === "borrar") {
      const ok = window.EOF && window.EOF.confirmar ? await window.EOF.confirmar(`¿Borrar «${x.titulo}» y sus respuestas? No se puede deshacer.`, { textoConfirmar: "Borrar", tipo: "peligro" }) : window.confirm("¿Borrar?");
      if (ok) intentar(`/${x.id}`, "DELETE", null, "Borrada.");
    }
  });
  panel.addEventListener("change", (e) => {
    const s = e.target.closest("[data-sb-int]");
    if (s) intentar(`/${s.dataset.sbInt}/interes/${s.dataset.uid}`, "POST", { estado: s.value });
  });
  panel.addEventListener("error", (e) => { if (e.target.matches && e.target.matches("img")) e.target.remove(); }, true);

  // ---------- en el Inicio: lo que buscamos, a la vista de todos ----------
  // Justo debajo del saludo: la primera (la urgente, si la hay) en grande y las demás al lado. Se puede responder desde aquí, sin entrar en la pestaña.
  function pintarInicio() {
    const ini = document.getElementById("panel-inicio"), ref = ini && ini.querySelector(".ini-lanzador");
    let caja = document.getElementById("sbInicio");
    const l = d ? ordenar(d.necesidades.filter((x) => x.estado === "abierta" && !(x.mi_interes && !ADMIN))) : [];
    if (!ref || !l.length) { if (caja) caja.remove(); return; }
    if (!caja) {
      caja = document.createElement("section");
      caja.id = "sbInicio"; caja.className = "sb-ini"; caja.setAttribute("aria-labelledby", "sbIniT");
      caja.addEventListener("click", (e) => {
        const b = e.target.closest("[data-sbi]"); if (!b) return;
        const x = porId(b.dataset.id);
        if (x && (b.dataset.sbi === "yo" || b.dataset.sbi === "conozco")) responder(x, b.dataset.sbi);
        else { const t = document.getElementById("tabSeBusca"); if (t) t.click(); }
      });
      caja.addEventListener("error", (e) => { if (e.target.matches("img")) e.target.remove(); }, true);
    }
    if (caja.nextElementSibling !== ref) ref.parentNode.insertBefore(caja, ref);
    const plazas = l.reduce((t, x) => t + x.plazas, 0), ver = l.slice(0, 3);
    const nuevas = ADMIN ? l.reduce((t, x) => t + x.interesados.filter((p) => p.estado === "nuevo").length, 0) : 0;
    caja.innerHTML = `<header><div><h3 id="sbIniT">Se busca</h3><p>${plazas === 1 ? "Nos falta 1 persona." : `Nos faltan ${plazas} personas.`} ${ADMIN ? (nuevas ? `Tenéis ${plural(nuevas, "respuesta nueva", "respuestas nuevas")}.` : "Así lo ve el equipo en su Resumen.") : "¿Te ves en algo, o conoces a alguien?"}</p></div>
        <button type="button" class="sb-ini-mas" data-sbi="ver">${ADMIN ? (nuevas ? "Ver respuestas" : "Gestionar") : l.length > 3 ? `Ver las ${l.length}` : "Ver todo"}</button></header>
      <ul class="n${ver.length}">${ver.map((x, i) => {
        const a = AREAS[x.tipo] || AREAS.otro, n = ADMIN ? x.interesados.length : 0;
        const meta = [x.club ? "" : a[0], x.plazas > 1 ? `${x.plazas} plazas` : "1 plaza", plazo(x.fecha_limite)].filter(Boolean).join(" · ");
        return `<li style="--a:${a[3]}"${i ? "" : ' class="uno"'}>${i ? "" : `<span class="sb-ini-fondo" aria-hidden="true">${svg(a[2])}</span>`}<div class="sb-ini-t"><span class="sb-ico">${svg(a[2])}</span><h4>${esc(x.titulo)}</h4></div>
          ${!i && x.descripcion ? `<p class="sb-ini-d">${esc(x.descripcion)}</p>` : ""}
          <p>${x.urgente ? "<em>Nos corre prisa</em>" : ""}${x.club ? `<span class="sb-club">${escudo(x.club)}${esc(x.club)}</span>` : ""}<span>${esc(meta)}</span></p>
          <div class="sb-ini-f">${ADMIN ? `<button type="button" class="sb-ini-b" data-sbi="ver">${n ? plural(n, "respuesta", "respuestas") : "Sin respuestas aún"}</button>` : `<button type="button" class="sb-ini-b pri" data-sbi="yo" data-id="${x.id}">${I.mano}Me interesa</button><button type="button" class="sb-ini-b" data-sbi="conozco" data-id="${x.id}">Conozco a alguien</button>`}</div></li>`;
      }).join("")}</ul>`;
  }
  document.addEventListener("eof:inicio-montado", () => setTimeout(() => { if (d) pintarInicio(); else cargar(); }, 0));

  const tab = document.getElementById("tabSeBusca");
  if (tab) tab.addEventListener("click", () => { vistasAlEntrar = leerVistas(); setTimeout(cargar, 0); });
  setTimeout(() => { if (document.querySelector("#panel-inicio .ini-grid") && !d) cargar(); else if (!d) contar(); }, 2500);
  setInterval(() => { if (!document.hidden) contar(); }, 120000);
  window.EOFSeBusca = { cargar, contar };
})();
