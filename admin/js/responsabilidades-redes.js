// ---------- Responsabilidades > Redes sociales (solo Responsables) ----------
// Qué hay que publicar hoy y esta semana, en qué red y en qué punto está; noticias que aún no se han compartido;
// ritmo semanal por red y seguidores de cada mes. Todo compartido entre Responsables.
// Backend: GET/POST /api/responsabilidades/redes (worker/src/responsabilidades-redes.js).
// Se carga ANTES que responsabilidades-tareas.js y -registros.js, que añaden aquí sus bloques como en las demás áreas.
(function () {
  "use strict";
  const raiz = document.getElementById("respRedes");
  if (!raiz) return;
  const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const num = (n) => Number(n || 0).toLocaleString("es-ES");
  const toast = (m, t) => { try { window.EOF.toast(m, t || "info", 4000); } catch { /* sin avisos */ } };
  const svg = (d, lleno) => `<svg viewBox="0 0 24 24" aria-hidden="true"${lleno ? ' class="lleno"' : ""}>${d}</svg>`;
  // red: [nombre, color, inicial, límite de texto]
  const REDES = {
    x: ["X", "#0f1419", "X", 280], instagram: ["Instagram", "#c13584", "Ig", 2200], tiktok: ["TikTok", "#0b8f95", "Tk", 2200], youtube: ["YouTube", "#d60000", "Yt", 2200],
    facebook: ["Facebook", "#1565d8", "Fb", 2200], threads: ["Threads", "#4b5563", "Th", 500], whatsapp: ["WhatsApp", "#128c4a", "Wa", 2200], telegram: ["Telegram", "#1c86c4", "Tg", 2200],
  };
  const PRINCIPALES = ["x", "instagram", "tiktok", "youtube"];
  const ESTADOS = { idea: "Idea", preparando: "Preparando", lista: "Lista", publicada: "Publicada" };
  const SIGUIENTE = { idea: ["preparando", "Empezar"], preparando: ["lista", "Ya está lista"], lista: ["publicada", "Publicada"] };
  const PLANTILLAS = [
    ["Previa", "Previa: ", ["x", "instagram"], "¡Día de partido!\n\n🆚 \n🕒 \n🏟️ \n\nToda la previa en la web 👇"], ["Once inicial", "Once: ", ["x", "instagram"], "Ya hay once:\n\n"],
    ["Resultado final", "Resultado: ", ["x", "instagram"], "Final.\n\n\n\nLa crónica, en la web 👇"], ["Galería", "Galería: ", ["instagram"], "Las fotos del partido, de \n\n"],
    ["Clip", "Clip: ", ["tiktok", "instagram", "youtube"], ""], ["Encuesta", "Encuesta: ", ["x", "instagram"], "¿Con quién te quedas?\n\n"],
  ];
  const I = {
    mas: svg('<path d="M12 5v14M5 12h14"/>'), copiar: svg('<rect x="8.5" y="8.5" width="11" height="11" rx="2"/><path d="M15.5 8.5V6A1.5 1.5 0 0 0 14 4.5H6A1.5 1.5 0 0 0 4.5 6v8A1.5 1.5 0 0 0 6 15.5h2.5"/>'),
    cerrar: svg('<path d="M6 6l12 12M18 6 6 18"/>'), ok: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
  };
  let d = null, error = "", red = "", vista = "semana", ocupado = false, pidiendo = false;

  const chip = (r) => { const x = REDES[r]; return x ? `<span class="rs-red" style="--r:${x[1]}" title="${x[0]}">${x[2]}</span>` : ""; };
  const sumar = (iso, n) => new Date(Date.parse(iso + "T12:00:00Z") + n * 86400000).toISOString().slice(0, 10);
  const lunes = (iso) => sumar(iso, -((new Date(iso + "T12:00:00Z").getUTCDay() + 6) % 7));
  const nombreDia = (iso) => iso === d.hoy ? "Hoy" : iso === sumar(d.hoy, 1) ? "Mañana" : new Date(iso + "T12:00:00Z").toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "short", timeZone: "UTC" });
  const hechasSemana = (r) => { const l = lunes(d.hoy); return d.publicaciones.filter((p) => p.estado === "publicada" && p.redes.includes(r) && p.publicada_el >= l).length; };
  const atrasada = (p) => p.estado !== "publicada" && p.fecha && p.fecha < d.hoy;

  function fila(p) {
    const s = SIGUIENTE[p.estado];
    return `<li class="rs-pub e-${p.estado}${atrasada(p) ? " tarde" : ""}" data-id="${esc(p.id)}">
      <span class="rs-hora">${p.hora || "—"}</span>
      <div><button type="button" class="rs-tit" data-rs="editar">${esc(p.titulo)}</button>
        <span class="rs-linea">${p.redes.map(chip).join("")}<em class="rs-est">${ESTADOS[p.estado]}</em>${p.por ? `<small>${esc(p.por)}</small>` : ""}</span></div>
      <div class="rs-acc">${p.texto ? `<button type="button" class="rs-ico" data-rs="copiar" aria-label="Copiar el texto" title="Copiar el texto">${I.copiar}</button>` : ""}${s ? `<button type="button" class="rs-btn" data-rs="avanzar" data-e="${s[0]}">${s[1]}</button>` : ""}</div></li>`;
  }
  function plan() {
    const l = d.publicaciones.filter((p) => !red || p.redes.includes(red));
    const orden = (a, b) => (a.fecha || "9999").localeCompare(b.fecha || "9999") || (a.hora || "99").localeCompare(b.hora || "99");
    if (vista === "publicada") {
      const h = l.filter((p) => p.estado === "publicada").sort((a, b) => String(b.publicada_el).localeCompare(String(a.publicada_el))).slice(0, 40);
      return h.length ? `<ul class="rs-lista">${h.map(fila).join("")}</ul>` : `<p class="rs-nada">Aún no habéis marcado nada como publicado.</p>`;
    }
    const pend = l.filter((p) => p.estado !== "publicada").sort(orden), fin = sumar(d.hoy, 7), g = new Map();
    const meter = (k, p) => { if (!g.has(k)) g.set(k, []); g.get(k).push(p); };
    pend.forEach((p) => meter(atrasada(p) ? "Se ha pasado la fecha" : !p.fecha ? "Sin fecha" : p.fecha < fin ? nombreDia(p.fecha) : "Más adelante", p));
    l.filter((p) => p.estado === "publicada" && p.publicada_el === d.hoy).forEach((p) => meter("Hecho hoy", p));
    return g.size ? [...g].map(([t, x]) => `<section class="rs-dia${t === "Se ha pasado la fecha" ? " tarde" : ""}"><h5>${esc(t)}</h5><ul class="rs-lista">${x.map(fila).join("")}</ul></section>`).join("")
      : `<p class="rs-nada">No hay nada planificado. Empieza con una plantilla o con una noticia sin compartir.</p>`;
  }
  function tarjetaRed(r) {
    const x = REDES[r], obj = Number(d.objetivos[r]) || 0, h = hechasSemana(r), serie = d.seguidores[r] || [], u = serie[serie.length - 1], a = serie[serie.length - 2];
    const dif = u && a ? u.n - a.n : null;
    return `<article class="rs-tarj" style="--r:${x[1]}"><header>${chip(r)}<b>${x[0]}</b></header>
      <p class="rs-ritmo"><b>${h}</b>${obj ? ` de ${obj}` : ""} esta semana</p>
      <span class="rs-barra" role="img" aria-label="${obj ? Math.min(100, Math.round(h / obj * 100)) : 0}% del objetivo"><i style="width:${obj ? Math.min(100, h / obj * 100) : 0}%"></i></span>
      <label>Objetivo semanal<input type="number" min="0" max="100" inputmode="numeric" data-rs-n="objetivo" data-r="${r}" value="${obj || ""}" placeholder="0"></label>
      <label>Seguidores<input type="number" min="0" inputmode="numeric" data-rs-n="seguidores" data-r="${r}" value="${u ? u.n : ""}" placeholder="—"></label>
      ${dif !== null ? `<small class="${dif < 0 ? "baja" : "sube"}">${dif > 0 ? "+" : ""}${num(dif)} desde la anterior</small>` : u ? `<small>Apuntado en ${esc(new Date(u.mes + "-15").toLocaleDateString("es-ES", { month: "long" }))}</small>` : ""}</article>`;
  }
  function pintar() {
    if (!d) { raiz.innerHTML = error ? `<div class="info-seccion"><p>${esc(error)}</p><button type="button" class="rs-btn" data-rs="recargar">Reintentar</button></div>` : `<div class="rs-esq" aria-busy="true" aria-label="Cargando"></div>`; return; }
    // No se repinta mientras se escribe una cifra.
    if (raiz.contains(document.activeElement) && document.activeElement.matches("input")) return;
    const pend = d.publicaciones.filter((p) => p.estado !== "publicada"), hoy = pend.filter((p) => p.fecha === d.hoy).length, tarde = pend.filter(atrasada).length;
    const sin = d.sin_compartir || [], enUso = Object.keys(REDES).filter((r) => PRINCIPALES.includes(r) || d.objetivos[r] || d.seguidores[r] || d.publicaciones.some((p) => p.redes.includes(r)));
    const frase = tarde ? `${tarde === 1 ? "Hay 1 publicación atrasada" : `Hay ${tarde} publicaciones atrasadas`}${hoy ? ` y ${hoy} para hoy` : ""}.` : hoy ? `Hoy ${hoy === 1 ? "toca 1 publicación" : `tocan ${hoy} publicaciones`}.` : "Hoy no hay nada pendiente.";
    raiz.innerHTML = `
      <section class="info-seccion rs-plan" id="respSecRedesPlan"><div class="rs-cab"><div><h4 class="info-titulo">Plan de publicaciones</h4><p class="info-sub">${frase}</p></div><button type="button" class="rs-btn rs-pri" data-rs="nueva">${I.mas}Planificar</button></div>
        <div class="rs-plantillas" role="group" aria-label="Empezar con una plantilla">${PLANTILLAS.map((p, i) => `<button type="button" data-rs="plantilla" data-i="${i}">${p[0]}</button>`).join("")}</div>
        <div class="rs-filtros"><div role="group" aria-label="Qué ver">${[["semana", "Por hacer"], ["publicada", "Publicadas"]].map(([k, t]) => `<button type="button" data-rs="vista" data-v="${k}" aria-pressed="${vista === k}">${t}</button>`).join("")}</div>
          <div role="group" aria-label="Red"><button type="button" data-rs="red" data-v="" aria-pressed="${!red}">Todas</button>${enUso.map((r) => `<button type="button" data-rs="red" data-v="${r}" aria-pressed="${red === r}">${REDES[r][0]}</button>`).join("")}</div></div>
        ${plan()}</section>
      <section class="info-seccion" id="respSecRedesSin"><h4 class="info-titulo">Noticias sin compartir${sin.length ? ` <span class="rs-n">${sin.length}</span>` : ""}</h4><p class="info-sub">Publicadas en los últimos 4 días y que nadie ha compartido con el botón «Compartir».</p>
        ${d.sin_compartir === null ? `<p class="rs-nada">Ahora mismo no se pueden consultar.</p>` : sin.length ? `<ul class="rs-lista rs-sin">${sin.map((a) => `<li data-art="${a.id}"><div><b>${esc(a.titulo)}</b></div><div class="rs-acc"><button type="button" class="rs-btn" data-rs="de-noticia">Planificar</button></div></li>`).join("")}</ul>` : `<p class="rs-nada bien">${I.ok}Todo lo reciente está compartido.</p>`}</section>
      <section class="info-seccion" id="respSecRedesRitmo"><h4 class="info-titulo">Ritmo y seguidores</h4><p class="info-sub">El ritmo cuenta lo que marcáis como publicado desde el lunes. Apunta los seguidores una vez al mes y verás cómo evolucionan.</p>
        <div class="rs-redes">${enUso.map(tarjetaRed).join("")}</div>
        ${enUso.length < 8 ? `<p class="rs-otras">Añadir: ${Object.keys(REDES).filter((r) => !enUso.includes(r)).map((r) => `<button type="button" data-rs="anadir" data-r="${r}">${REDES[r][0]}</button>`).join("")}</p>` : ""}</section>`;
  }

  async function pedir(cuerpo) {
    const r = await apiFetch("/api/responsabilidades/redes", cuerpo ? { method: "POST", body: JSON.stringify(cuerpo) } : undefined);
    if (!r || !Array.isArray(r.publicaciones)) throw new Error("No se han podido cargar las redes.");
    d = r; error = "";
  }
  async function cargar() {
    if (pidiendo) return;
    pidiendo = true;
    if (!d) pintar();
    try { await pedir(); } catch (e) { error = e.message; }
    pidiendo = false;
    pintar();
  }
  async function cambiar(cuerpo, aviso) {
    if (ocupado) return;
    ocupado = true;
    try { await pedir(cuerpo); if (aviso) toast(aviso, "exito"); } catch (e) { toast(e.message, "error"); }
    ocupado = false;
    pintar();
  }

  // ---------- ventana ----------
  function abrir(p, base) {
    const v = p || { titulo: "", redes: ["x", "instagram"], estado: "idea", fecha: d.hoy, hora: "", texto: "", enlace: "", ...base };
    const dlg = document.createElement("dialog");
    dlg.className = "rs-dlg";
    dlg.innerHTML = `<form method="dialog"><button type="button" class="rs-x" data-x aria-label="Cerrar">${I.cerrar}</button><h3>${p ? "Editar publicación" : "Planificar publicación"}</h3>
      <label>Qué se publica<input name="titulo" required maxlength="140" value="${esc(v.titulo)}" placeholder="Previa: Córdoba - Andorra"></label>
      <fieldset><legend>Dónde</legend>${Object.entries(REDES).map(([k, x]) => `<label style="--r:${x[1]}"><input type="checkbox" name="redes" value="${k}"${v.redes.includes(k) ? " checked" : ""}><span>${x[0]}</span></label>`).join("")}</fieldset>
      <div class="rs-tres"><label>Día<input type="date" name="fecha" value="${esc(v.fecha)}"></label><label>Hora<input type="time" name="hora" value="${esc(v.hora)}"></label><label>Estado<select name="estado">${Object.entries(ESTADOS).map(([k, t]) => `<option value="${k}"${v.estado === k ? " selected" : ""}>${t}</option>`).join("")}</select></label></div>
      <label>Texto <small data-cont></small><textarea name="texto" rows="6" maxlength="2200">${esc(v.texto)}</textarea></label>
      <label>Enlace<input type="url" name="enlace" maxlength="300" value="${esc(v.enlace)}" placeholder="https://elotrofutbol.eu/…"></label>
      <p class="rs-err" role="alert" hidden></p>
      <div class="rs-dlg-b">${p ? `<button type="button" class="rs-btn rs-borrar" data-borrar>Borrar</button>` : ""}<button type="button" class="rs-btn" data-copiar>${I.copiar}Copiar texto</button><button type="submit" class="rs-btn rs-pri">Guardar</button></div></form>`;
    document.body.appendChild(dlg);
    const f = dlg.querySelector("form"), cont = f.querySelector("[data-cont]");
    const completo = () => [f.texto.value.trim(), f.enlace.value.trim()].filter(Boolean).join("\n\n");
    const contar = () => {
      const sel = [...f.querySelectorAll("[name=redes]:checked")].map((x) => x.value);
      const max = Math.min(2200, ...sel.map((r) => REDES[r][3])), cual = sel.find((r) => REDES[r][3] === max);
      // En X cualquier enlace cuenta como 23 caracteres.
      const n = [...f.texto.value.trim()].length + (f.enlace.value.trim() ? (f.texto.value.trim() ? 2 : 0) + 23 : 0);
      cont.textContent = `${n} de ${max}${cual && max < 2200 ? ` (${REDES[cual][0]})` : ""}`;
      cont.classList.toggle("pasa", n > max);
    };
    f.addEventListener("input", contar); contar();
    dlg.addEventListener("close", () => dlg.remove());
    // accesibilidad.js se queda con Escape en todo el panel: aquí se cierra a mano.
    dlg.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); dlg.close(); } });
    dlg.addEventListener("click", async (e) => {
      if (e.target.closest("[data-x]")) dlg.close();
      else if (e.target.closest("[data-copiar]")) copiar(completo());
      else if (e.target.closest("[data-borrar]")) { const b = e.target.closest("[data-borrar]"); if (b.dataset.seguro) { dlg.close(); cambiar({ accion: "borrar", id: p.id }, "Borrada."); } else { b.dataset.seguro = "1"; b.textContent = "¿Seguro? Borrar"; } }
    });
    f.addEventListener("submit", async (e) => {
      e.preventDefault();
      const err = f.querySelector(".rs-err"), fd = new FormData(f), b = f.querySelector("[type=submit]");
      err.hidden = true; b.disabled = true;
      try { await pedir({ accion: p ? "editar" : "crear", id: p && p.id, ...Object.fromEntries(fd), redes: fd.getAll("redes") }); dlg.close(); pintar(); toast("Guardada.", "exito"); }
      catch (x) { err.textContent = x.message; err.hidden = false; }
      b.disabled = false;
    });
    dlg.showModal();
    f.titulo.focus(); f.titulo.setSelectionRange(f.titulo.value.length, f.titulo.value.length);
  }
  async function copiar(t) {
    if (!t) { toast("No hay texto que copiar"); return; }
    try { await navigator.clipboard.writeText(t); toast("Texto copiado.", "exito"); } catch { toast("No se ha podido copiar", "error"); }
  }

  raiz.addEventListener("click", (e) => {
    const b = e.target.closest("[data-rs]");
    if (!b) return;
    const q = b.dataset.rs, c = b.closest("[data-id]"), p = c && d.publicaciones.find((x) => x.id === c.dataset.id);
    if (q === "recargar") { error = ""; cargar(); }
    else if (q === "nueva") abrir(null);
    else if (q === "plantilla") { const t = PLANTILLAS[Number(b.dataset.i)]; abrir(null, { titulo: t[1], redes: t[2], texto: t[3], estado: "preparando" }); }
    else if (q === "vista") { vista = b.dataset.v; pintar(); }
    else if (q === "red") { red = b.dataset.v; pintar(); }
    else if (q === "anadir") cambiar({ accion: "objetivo", red: b.dataset.r, n: 1 });
    else if (q === "de-noticia") { const a = d.sin_compartir.find((x) => x.id === Number(b.closest("[data-art]").dataset.art)); abrir(null, { titulo: a.titulo.slice(0, 140), texto: a.titulo, enlace: a.slug && typeof urlNoticia === "function" ? new URL(urlNoticia(a.categoria, a.slug), "https://elotrofutbol.eu/").href : "", estado: "lista" }); }
    else if (q === "editar") abrir(p);
    else if (q === "copiar") copiar([p.texto, p.enlace].filter(Boolean).join("\n\n"));
    else if (q === "avanzar") cambiar({ accion: "estado", id: p.id, estado: b.dataset.e }, b.dataset.e === "publicada" ? "¡Publicada! Suma al ritmo de la semana." : "");
  });
  raiz.addEventListener("change", (e) => {
    const i = e.target.closest("[data-rs-n]");
    if (!i || i.value === "") return;
    i.blur();
    cambiar({ accion: i.dataset.rsN, red: i.dataset.r, n: i.value }, "Guardado.");
  });
  const boton = document.querySelector('#subtabsResponsabilidades [data-subtab="respRedes"]');
  if (boton) boton.addEventListener("click", cargar);

  // Cifras para la pestaña «Resumen» (responsabilidades-organizacion.js).
  window.EOFRespRedes = {
    leer: async () => { if (!d) { try { await pedir(); pintar(); } catch (e) { error = e.message; throw e; } } },
    cifras: () => d && {
      hoy: d.publicaciones.filter((p) => p.estado !== "publicada" && p.fecha === d.hoy).length, tarde: d.publicaciones.filter(atrasada).length,
      listas: d.publicaciones.filter((p) => p.estado === "lista").length, sin: (d.sin_compartir || []).length,
      semana: d.publicaciones.filter((p) => p.estado === "publicada" && p.publicada_el >= lunes(d.hoy)).length,
    },
  };
  pintar();
})();
