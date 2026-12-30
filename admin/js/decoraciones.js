// Funcionalidades > Más > Decoraciones (solo Responsables): adornos de la web en fechas señaladas.
// Lee y guarda GET/PUT /api/decoraciones; el catálogo de dibujos y las fechas de serie están en /js/temporada.js.
(function () {
  "use strict";
  const raiz = document.getElementById("decoRaiz"), T = window.EOFTemporada;
  const barra = document.getElementById("decoPie"), formLuto = document.getElementById("formLuto");
  if (!raiz || !T || !barra || !formLuto) return;
  const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
  const DIAS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  const N_ADORNO = { gorro: "Gorro", fuegos: "Fuegos artificiales", corona: "Corona", corazon: "Corazón", rosa: "Rosa", hoguera: "Hoguera", calabaza: "Calabaza", globos: "Globos", trofeo: "Trofeo", balon: "Balón", estrella: "Estrella" };
  const N_LLUVIA = { nieve: "Nieve", estrellas: "Estrellas", confeti: "Confeti", corazones: "Corazones", petalos: "Pétalos", chispas: "Chispas", murcielagos: "Murciélagos" };
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const copia = (x) => JSON.parse(JSON.stringify(x));
  const dibujo = (k) => T.adornos[k] ? `<svg viewBox="0 0 48 44" aria-hidden="true">${T.adornos[k]}</svg>` : "";
  const gota = (k) => T.lluvias[k] ? `<svg viewBox="0 0 20 20" aria-hidden="true">${T.lluvias[k][0]}</svg>` : "";
  const NADA = '<svg viewBox="0 0 24 24" class="deco-nada" aria-hidden="true"><circle cx="12" cy="12" r="8"/><path d="M6.5 17.5l11-11"/></svg>';

  let datos = null, guardado = "", abierta = "", vista = "", cargando = false;
  /* El luto está en su propio formulario, pero se guarda con el mismo botón. null = aún sin cargar. */
  let lutoGuardado = null;
  const lutoAhora = () => JSON.stringify(["lutoActivo", "lutoMensaje", "lutoDetalle", "lutoHasta"].map((id) => { const e = document.getElementById(id); return e.type === "checkbox" ? e.checked : e.value.trim(); }));
  const lutoCambiado = () => lutoGuardado !== null && lutoAhora() !== lutoGuardado;
  const decoCambiado = () => !!datos && JSON.stringify(datos) !== guardado;
  const cambiado = () => decoCambiado() || lutoCambiado();
  const buscar = (id) => datos.fechas.find((f) => f.id === id);

  function fechaTxt(v) { const [m, d] = v.split("-").map(Number); return `${d} ${MESES[m - 1].slice(0, 3)}`; }
  function estado(f) {
    if (!datos.activo || !f.activo) return ["off", "Desactivada"];
    if (T.dentro(f, T.hoy())) { const h = T.deHoy(datos); return h && h.id === f.id ? ["hoy", "Se ve ahora"] : ["on", `Hoy se ve ${h.nombre}`]; }
    const [m, d] = f.de.split("-").map(Number), [hm, hd] = T.hoy().split("-").map(Number), anyo = new Date().getFullYear();
    let n = Math.round((Date.UTC(anyo, m - 1, d) - Date.UTC(anyo, hm - 1, hd)) / 864e5); if (n < 0) n += 365;
    return ["on", n === 1 ? "Empieza mañana" : `Faltan ${n} días`];
  }
  function selFecha(id, campo, v) {
    const [m, d] = v.split("-").map(Number), num = (n) => String(n).padStart(2, "0");
    return `<span class="deco-fecha"><select data-id="${id}" data-dia="${campo}" aria-label="Día">${Array.from({ length: DIAS[m - 1] }, (_, i) => `<option value="${num(i + 1)}"${i + 1 === d ? " selected" : ""}>${i + 1}</option>`).join("")}</select>` +
      `<select data-id="${id}" data-mes="${campo}" aria-label="Mes">${MESES.map((x, i) => `<option value="${num(i + 1)}"${i + 1 === m ? " selected" : ""}>${x}</option>`).join("")}</select></span>`;
  }
  function selector(f, campo, nombres, pinta, titulo) {
    return `<fieldset class="deco-elige"><legend>${titulo}</legend><div>${["", ...Object.keys(nombres)].map((k) =>
      `<label title="${k ? nombres[k] : "Ninguno"}"><input type="radio" name="deco-${campo}-${f.id}" data-id="${f.id}" data-campo="${campo}" value="${k}"${(f[campo] || "") === k ? " checked" : ""}><span>${k ? pinta(k) : NADA}</span><small>${k ? nombres[k] : "Ninguno"}</small></label>`).join("")}</div></fieldset>`;
  }
  function ficha(f) {
    const [cls, txt] = estado(f), ab = abierta === f.id;
    return `<article class="deco-ficha${f.activo ? "" : " apagada"}${ab ? " abierta" : ""}" data-ficha="${f.id}">
      <div class="deco-cab">
        <button type="button" class="deco-abrir" data-abrir="${f.id}" aria-expanded="${ab}">
          <span class="deco-dibujo">${dibujo(f.adorno) || NADA}</span>
          <span class="deco-nombre"><strong>${esc(f.nombre)}</strong><span>${f.de === f.a ? fechaTxt(f.de) : `${fechaTxt(f.de)} – ${fechaTxt(f.a)}`}</span></span>
          <span class="deco-estado ${cls}">${esc(txt)}</span>
          <svg class="deco-flecha" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>
        </button>
        <label class="deco-int"><input type="checkbox" role="switch" data-id="${f.id}" data-campo="activo" aria-label="Mostrar ${esc(f.nombre)}"${f.activo ? " checked" : ""}><span aria-hidden="true"></span></label>
      </div>
      ${ab ? `<div class="deco-editor">
        <div class="deco-campos">
          <label class="deco-campo"><span>Nombre</span><input type="text" maxlength="60" data-id="${f.id}" data-campo="nombre" value="${esc(f.nombre)}"></label>
          <label class="deco-campo"><span>Saludo en la barra de arriba</span><input type="text" maxlength="60" data-id="${f.id}" data-campo="saludo" value="${esc(f.saludo)}" placeholder="Sin saludo especial"></label>
          <div class="deco-campo"><span>Desde</span>${selFecha(f.id, "de", f.de)}</div>
          <div class="deco-campo"><span>Hasta (incluido)</span>${selFecha(f.id, "a", f.a)}</div>
        </div>
        ${selector(f, "adorno", N_ADORNO, dibujo, "Adorno del logo")}
        ${selector(f, "lluvia", N_LLUVIA, gota, "Qué cae en la portada")}
        <label class="deco-luces"><input type="checkbox" data-id="${f.id}" data-campo="luces"${f.luces ? " checked" : ""}><span>Luces de colores en la cabecera</span></label>
        <div class="deco-acciones"><a href="/?temporada=${encodeURIComponent(f.id)}" target="_blank" rel="noopener">Ver en la web</a><button type="button" data-borrar="${f.id}">Eliminar</button></div>
      </div>` : ""}
    </article>`;
  }
  function previa() {
    const f = buscar(vista) || T.deHoy(datos) || datos.fechas[0];
    const g = f && T.lluvias[f.lluvia] ? Array.from({ length: 14 }, (_, i) => `<svg viewBox="0 0 20 20" style="left:${(i * 37 + 5) % 97}%;width:${9 + (i * 5) % 8}px;animation-delay:${-((i * 7) % 60) / 10}s;animation-duration:${4 + (i % 4)}s">${T.lluvias[f.lluvia][i % T.lluvias[f.lluvia].length]}</svg>`).join("") : "";
    const luz = ["#e5293f", "#2fb56a", "#f6c445", "#3f9fe0"];
    return `<div class="deco-previa" aria-hidden="true"><div class="deco-pv-barra">${esc(f && f.saludo || "Buenos días")} · ${new Date().toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long" })}</div>
      <div class="deco-pv-cab"><span class="deco-pv-logo"><img src="/img/logo-blanco.png" alt=""><i>${f ? dibujo(f.adorno) : ""}</i></span><b>EL<em>OTROFÚTBOL</em>TV</b></div>
      <div class="deco-pv-nav">${f && f.luces ? `<span class="deco-pv-luces">${Array.from({ length: 16 }, (_, i) => `<i style="background:${luz[i % 4]}"></i>`).join("")}</span>` : ""}<u></u><u></u><u></u></div>
      <div class="deco-pv-cuerpo"><s></s><s></s><s></s>${g}</div></div>
      <p class="deco-pv-pie">Vista previa: <strong>${esc(f ? f.nombre : "ninguna")}</strong>. Abre otra decoración para verla aquí.</p>`;
  }
  function pie() {
    const c = cambiado(); barra.classList.toggle("pendiente", c);
    /* El interruptor del luto no guarda solo: se dice claro mientras está pendiente. */
    const on = document.getElementById("lutoActivo").checked, pend = lutoGuardado !== null && on !== JSON.parse(lutoGuardado)[0];
    if (lutoGuardado !== null) {
      document.getElementById("lutoEstadoTxt").textContent = pend ? (on ? "Se activará al guardar" : "Se quitará al guardar") : on ? "Activado: la web muestra el lazo a todo el mundo" : "Desactivado";
      document.getElementById("decoLutoEstado").textContent = pend ? "Sin guardar" : on ? "Activado" : "Desactivado";
    }
    barra.querySelector("[data-guardar]").disabled = !c;
    barra.querySelector("[data-serie]").hidden = !datos;
    const a = barra.querySelector(".deco-aviso"); a.textContent = c ? "Tienes cambios sin guardar." : "Todo guardado."; a.className = "deco-aviso";
  }
  function pintarPrevia() { raiz.querySelector(".deco-lado").innerHTML = previa(); }
  function pintar() {
    raiz.innerHTML = `
      <label class="deco-general${datos.activo ? " on" : ""}"><span><strong>Decoraciones en la web</strong><small>${datos.activo ? "Activadas: salen solas en las fechas de abajo" : "Desactivadas: no se ve ninguna, aunque toque"}</small></span>
        <span class="deco-int"><input type="checkbox" role="switch" id="decoActivo"${datos.activo ? " checked" : ""}><span aria-hidden="true"></span></span></label>
      <div class="deco-cuerpo"><div class="deco-lista${datos.activo ? "" : " todo-apagado"}">${datos.fechas.map(ficha).join("") || '<p class="deco-vacio">No hay ninguna decoración. Añade una o recupera las de serie.</p>'}
        <button type="button" class="deco-nueva" data-nueva><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>Añadir otra fecha</button></div>
      <div class="deco-lado">${previa()}</div></div>`;
    pie();
  }
  function aviso(ok, t) { const a = barra.querySelector(".deco-aviso"); a.textContent = t; a.className = "deco-aviso " + (ok ? "ok" : "mal"); }

  async function cargar() {
    if (cargando || datos) return;
    cargando = true; raiz.innerHTML = '<p class="deco-vacio">Cargando…</p>';
    try {
      const d = await apiFetch("/api/decoraciones");
      // Sin estos campos la respuesta no es buena: con ella se mostrarían (y guardarían) las de serie encima de las vuestras.
      if (!d || !("fechas" in d)) throw new Error("la web no ha respondido bien");
      datos = { activo: d.activo !== false, fechas: copia(Array.isArray(d.fechas) ? d.fechas : T.defecto.fechas) };
      guardado = JSON.stringify(datos); pintar();
    } catch (e) {
      raiz.innerHTML = `<p class="deco-vacio">No se han podido cargar las decoraciones: ${esc(e.message)} <button type="button" class="deco-serie" data-reintentar>Reintentar</button></p>`;
    }
    cargando = false;
  }
  window.EOFDecoraciones = { cargar };

  raiz.addEventListener("input", (e) => {
    const c = e.target.dataset.campo; if (c !== "nombre" && c !== "saludo") return;
    buscar(e.target.dataset.id)[c] = e.target.value; 
    if (c === "nombre") e.target.closest(".deco-ficha").querySelector(".deco-nombre strong").textContent = e.target.value || "Sin nombre";
    pintarPrevia(); pie();
  });
  raiz.addEventListener("change", (e) => {
    const x = e.target, f = x.dataset.id && buscar(x.dataset.id), foco = x.id ? "#" + x.id : f && !x.name ? `[data-id="${f.id}"]${x.dataset.campo ? `[data-campo="${x.dataset.campo}"]` : x.dataset.dia ? `[data-dia="${x.dataset.dia}"]` : `[data-mes="${x.dataset.mes}"]`}` : f ? `[name="${x.name}"]:checked` : "";
    if (x.id === "decoActivo") datos.activo = x.checked;
    else if (!f) return;
    else if (x.dataset.dia) f[x.dataset.dia] = f[x.dataset.dia].slice(0, 3) + x.value;
    else if (x.dataset.mes) { const d = Math.min(Number(f[x.dataset.mes].slice(3)), DIAS[Number(x.value) - 1]); f[x.dataset.mes] = `${x.value}-${String(d).padStart(2, "0")}`; }
    else if (x.dataset.campo === "activo" || x.dataset.campo === "luces") f[x.dataset.campo] = x.checked;
    else if (x.type === "radio") f[x.dataset.campo] = x.value;
    else return;
    pintar(); if (foco) raiz.querySelector(foco)?.focus({ preventScroll: true });
  });
  raiz.addEventListener("click", async (e) => {
    const b = e.target.closest("button"); if (!b) return;
    const d = b.dataset;
    if ("reintentar" in d) return cargar();
    if (d.abrir) { abierta = abierta === d.abrir ? "" : d.abrir; vista = d.abrir; pintar(); raiz.querySelector(`[data-abrir="${d.abrir}"]`).focus({ preventScroll: true }); return; }
    if (d.borrar) { const f = buscar(d.borrar); if (!(await EOF.confirmar(`¿Eliminar «${f.nombre}»? Se borra al guardar.`, { peligroso: true, textoConfirmar: "Eliminar" }))) return; datos.fechas = datos.fechas.filter((x) => x !== f); abierta = vista = ""; pintar(); return; }
    if ("nueva" in d) {
      if (datos.fechas.length >= 30) return aviso(false, "Has llegado al máximo de 30 fechas.");
      const id = "p" + Date.now().toString(36), h = T.hoy(); datos.fechas.push({ id, nombre: "Nueva fecha", de: h, a: h, saludo: "", adorno: "globos", lluvia: "confeti", luces: false, activo: true });
      abierta = vista = id; pintar(); const i = raiz.querySelector(`[data-id="${id}"][data-campo="nombre"]`); i.focus(); i.select(); i.scrollIntoView({ block: "center" }); return;
    }
  });
  /* ---------- Barra única de guardar ---------- */
  async function guardar() {
    const b = barra.querySelector("[data-guardar]"); if (b.disabled) return;
    const mal = datos && datos.fechas.find((f) => !f.nombre.trim()); if (mal) { abierta = mal.id; pintar(); return aviso(false, "Todas las decoraciones necesitan un nombre."); }
    b.disabled = true; b.textContent = "Guardando…";
    let error = "";
    if (lutoCambiado()) {
      const v = lutoAhora();
      try { await guardarLutoWeb(); lutoGuardado = v; } catch (e) { error = "Luto: " + (e.message || "no se ha podido guardar."); document.getElementById("subpanel-luto").open = true; }
    }
    if (decoCambiado()) {
      /* Si están tal cual las de serie, no se guarda copia: así siguen recibiendo mejoras. */
      const v = JSON.stringify(datos), serie = JSON.stringify(datos.fechas) === JSON.stringify(T.defecto.fechas);
      try { await apiFetch("/api/decoraciones", { method: "PUT", body: JSON.stringify({ activo: datos.activo, fechas: serie ? null : datos.fechas }) }); guardado = v; } catch (e) { error = (error ? error + " " : "") + "Decoraciones: " + (e.message || "no se han podido guardar."); }
    }
    b.textContent = "Guardar cambios"; pie();
    if (error) aviso(false, error); else if (!cambiado()) aviso(true, "Guardado. En la web se ve en unos minutos.");
  }
  barra.addEventListener("click", async (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if ("guardar" in b.dataset) return guardar();
    if ("serie" in b.dataset && datos && await EOF.confirmar("¿Recuperar las decoraciones de serie? Se pierden las que hayas añadido o cambiado (al guardar). El luto no se toca.", { peligroso: true, textoConfirmar: "Recuperar" })) { datos.fechas = copia(T.defecto.fechas); abierta = vista = ""; pintar(); }
  });
  formLuto.addEventListener("input", pie);
  formLuto.addEventListener("change", pie);
  formLuto.addEventListener("submit", (e) => { e.preventDefault(); guardar(); });
  document.addEventListener("eof:luto-cargado", (e) => { if (e.detail) return aviso(false, e.detail); lutoGuardado = lutoAhora(); pie(); });
  window.addEventListener("beforeunload", (e) => { if (cambiado()) { e.preventDefault(); e.returnValue = ""; } });
})();
