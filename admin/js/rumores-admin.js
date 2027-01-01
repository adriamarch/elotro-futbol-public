// Panel > Redacción > Rumores: el mercado de rumores visto desde dentro.
//  - Todo el equipo añade rumores (solo con el mercado abierto) y edita los suyos hasta que se publican.
//    Lo suyo y lo de los lectores no se ve en la web hasta que un Responsable le pone estado.
//  - Solo los Responsables cambian el estado, borran y tocan las fechas del mercado.
// API: /api/rumores/panel (worker/src/rumores.js). Tarjeta, ventana y formulario: /js/rumores-comun.js.
(function () {
  "use strict";
  const R = window.EOFRumores, panel = document.getElementById("panel-rumores");
  if (!R || !panel) return;
  const API = "/api/rumores/panel", esc = R.esc;
  const VISTAS = [["revisar", "Por revisar"], ["verificando", "Verificando"], ["por_confirmar", "Por confirmar"], ["confirmado", "Confirmados"], ["descartado", "Descartados"], ["", "Todos"]];
  const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
  let d = null, vista = "revisar", q = "", mercado = "";

  const pedir = (ruta = "", method = "GET", cuerpo) => apiFetch(API + ruta, { method, ...(cuerpo ? { body: JSON.stringify(cuerpo) } : {}) });
  // apiFetch deja en .data la respuesta del servidor; el formulario necesita saber qué campo falla.
  const conCampo = async (p) => { try { return await p; } catch (e) { e.campo = e.campo || (e.data && e.data.campo); throw e; } };
  // Lo que aún no está publicado va aparte, en «Por revisar».
  const enVista = (r, v) => !v || (v === "revisar" ? !r.visible : r.visible && r.estado === v);
  const porId = (id) => d.rumores.find((r) => r.id === Number(id));
  const poner = (r) => { const i = d.rumores.findIndex((x) => x.id === r.id); if (i < 0) d.rumores.unshift(r); else d.rumores[i] = r; pintar(); };
  const enlace = (u) => (u ? urlExternaSegura(u) : ""); // ya sale escapada

  function insignia() {
    const b = document.getElementById("badgeRumores"); if (!b || !d.es_responsable || d.viendo.clave !== d.mercado.clave) return;
    const n = d.rumores.filter((r) => !r.visible).length;
    b.textContent = n; b.style.display = n ? "" : "none";
  }

  // ---------- pintar ----------
  function estadoMercado() {
    const m = d.mercado, f = (iso) => new Date(iso).toLocaleString("es-ES", { timeZone: "Europe/Madrid", weekday: "long", day: "numeric", month: "long" });
    if (m.abierto) return [m.nombre, m.cierra ? `Abierto hasta el ${f(m.cierra)}, incluido.` : "Abierto a mano. No se cierra solo."];
    return ["Mercado cerrado", (m.modo === "cerrado" ? "Cerrado a mano: no se abrirá solo. " : "") + `${m.proximo}: abre el ${f(m.abre)}.`];
  }
  function fila(r) {
    const u = enlace(r.fuente_url), n = enlace(r.noticia_url), ultima = [...r.historial].reverse().find((h) => h.nota);
    const quien = r.de === "redaccion" ? esc(r.autor_nombre || "Redacción") : `${esc(r.autor_nombre || "Cuenta eliminada")} <em>lector</em>`;
    return `<article class="ruma-fila e-${r.estado}" data-id="${r.id}">
      <div class="ruma-esc" aria-hidden="true">${R.escudo(r.origen, "ruma-e")}${R.ico("flecha")}${R.escudo(r.destino, "ruma-e")}</div>
      <div class="ruma-c">
        <h4>${esc(r.jugador)}</h4>
        <p class="ruma-op">${r.tipo === "cesion" ? "Cesión" : "Fichaje"}: ${esc(r.origen)} → <b>${esc(r.destino)}</b>${r.posicion ? ` · ${esc(r.posicion)}` : ""}</p>
        ${r.detalles ? `<p class="ruma-det">${esc(r.detalles).replace(/\n+/g, "<br>")}</p>` : ""}
        <p class="ruma-meta"><span>Fuente: ${u ? `<a href="${u}" target="_blank" rel="noopener nofollow">${esc(r.fuente)}</a>` : `<b>${esc(r.fuente)}</b>`}</span><span>${quien}</span><span>${R.hace(r.creado)}</span>${r.si + r.no ? `<span>${Math.round(r.si * 100 / (r.si + r.no))} % se lo cree (${r.si + r.no})</span>` : ""}</p>
        ${ultima ? `<p class="ruma-nota">${ultima.estado === "descartado" ? "Nota interna" : "Nota pública"}: ${esc(ultima.nota)}</p>` : ""}${n ? `<p class="ruma-nota"><a href="${n}" target="_blank" rel="noopener">Noticia enlazada</a></p>` : ""}
        ${r.visible ? "" : `<p class="ruma-oculto">${d.es_responsable ? "No se ve en la web. Elige un estado para publicarlo." : "Pendiente de que un Responsable lo publique."}</p>`}
      </div>
      <div class="ruma-acc">${d.es_responsable ? `<div class="ruma-est" role="group" aria-label="Estado del rumor">${["verificando", "por_confirmar", "confirmado"].map((e) => `<button type="button" class="e-${e}" data-poner="${e}" aria-pressed="${r.visible && r.estado === e}">${R.ESTADOS[e].t}</button>`).join("")}</div>` : r.visible ? R.chip(r.estado) : ""}
        <div class="ruma-sec">${r.visible && r.estado !== "descartado" ? '<button type="button" data-imagen title="Imagen vertical para redes">Imagen</button><button type="button" data-texto title="Texto listo para redes">Copiar texto</button>' : ""}${r.editable ? '<button type="button" data-editar>Editar</button>' : ""}${d.es_responsable ? `${r.estado === "descartado" ? "" : '<button type="button" data-poner="descartado">Descartar</button>'}<button type="button" class="mal" data-borrar>Borrar</button>` : ""}</div>
      </div></article>`;
  }
  function pintarLista() {
    const n = R.norma(q), l = d.rumores.filter((r) => enVista(r, vista) && (!n || R.norma(`${r.jugador} ${r.origen} ${r.destino} ${r.autor_nombre || ""}`).includes(n)));
    panel.querySelector(".ruma-lista").innerHTML = l.length ? l.map(fila).join("")
      : `<div class="rum-vacio"><h2>${q ? "Ningún rumor encaja con la búsqueda" : vista === "revisar" ? "Nada por revisar" : "No hay rumores aquí"}</h2><p>${vista === "revisar" && !q ? "Los rumores nuevos, de lectores y del equipo, aparecerán en esta lista." : "Prueba con otra pestaña u otro nombre."}</p></div>`;
  }
  function pintar() {
    const [t, s] = estadoMercado(), ms = d.mercados.slice();
    [d.mercado, d.viendo].forEach((x) => { if (!ms.some((m) => m.clave === x.clave)) ms.unshift(x); });
    panel.innerHTML = `<header class="ruma-cab ${d.mercado.abierto ? "abierto" : "cerrado"}"><div><h3><i aria-hidden="true"></i>${esc(t)}</h3><p>${esc(s)}</p></div>
        <div class="ruma-cab-b"><a class="rum-bt" href="/rumores" target="_blank" rel="noopener">Ver la página</a>${d.es_responsable ? '<button type="button" class="rum-bt" data-ajustes>Ajustes del mercado</button>' : ""}${d.mercado.abierto ? `<button type="button" class="rum-bt pri" data-nuevo>${R.ico("mas")}<span>Añadir rumor</span></button>` : ""}</div></header>
      <div class="rum-barra"><div class="rum-estados" role="group" aria-label="Filtrar por estado">${VISTAS.map(([k, n]) => `<button type="button" class="${k ? "e-" + k : ""}" data-vista="${k}" aria-pressed="${vista === k}"><span>${n}</span><b>${d.rumores.filter((r) => enVista(r, k)).length}</b></button>`).join("")}</div>
        <input type="search" value="${esc(q)}" placeholder="Jugador, club o quién lo envía" aria-label="Buscar rumores">
        ${ms.length > 1 ? `<select aria-label="Mercado">${ms.map((m) => `<option value="${esc(m.clave)}"${m.clave === d.viendo.clave ? " selected" : ""}>${esc(m.nombre)}</option>`).join("")}</select>` : ""}</div>
      <div class="ruma-lista"></div>`;
    pintarLista(); insignia();
  }
  async function cargar() {
    if (!d) panel.innerHTML = '<p class="solicitudes-vacio">Cargando rumores…</p>';
    try { d = await pedir(mercado ? `?mercado=${encodeURIComponent(mercado)}` : ""); if (d && d.rumores) pintar(); }
    catch (e) { panel.innerHTML = `<div class="rum-vacio"><h2>No se han podido cargar los rumores</h2><p>${esc(e.message)}</p><button type="button" class="rum-bt" data-recargar>Reintentar</button></div>`; }
  }

  // ---------- acciones ----------
  const nuevo = () => R.formulario({
    titulo: "Añadir un rumor", intro: d.es_responsable ? "Se publica al momento, firmado por la redacción." : "No se publica hasta que lo revise un Responsable. Saldrá firmado por la redacción.",
    conEstado: d.es_responsable, boton: "Añadir rumor",
    enviar: async (x) => { const r = (await conCampo(pedir("", "POST", x))).rumor; mercado = ""; if (d.viendo.clave !== d.mercado.clave) await cargar(); vista = r.visible ? r.estado : "revisar"; poner(r); EOF.toast(r.visible ? "Rumor publicado." : "Rumor enviado. Un Responsable lo revisará antes de publicarlo.", "exito"); },
  });
  const editar = (r) => R.formulario({ titulo: "Editar el rumor", inicial: { ...r, posicion: r.posicion || "", fuente_url: r.fuente_url || "", detalles: r.detalles || "" }, boton: "Guardar cambios",
    enviar: async (x) => { poner((await conCampo(pedir(`/${r.id}`, "PUT", x))).rumor); EOF.toast("Cambios guardados.", "exito"); } });

  function cambiarEstado(r, estado) {
    const fin = estado === "confirmado", fuera = estado === "descartado", mismo = r.visible && r.estado === estado;
    const w = R.ventana(`<form class="rum-form" novalidate><header><h2>${mismo ? "Añadir una nota" : fuera ? "Descartar el rumor" : `${r.visible ? "Marcar" : "Publicar"} como «${R.ESTADOS[estado].t}»`}</h2>
        <p>${esc(r.jugador)}: ${esc(r.origen)} → ${esc(r.destino)}. ${fuera ? (r.visible ? "Dejará de verse en la web." : "No se publicará.") + " Podrás recuperarlo cuando quieras." : fin ? "Saldrá con el sello de oficial y se cerrará la votación." : "Se verá así en la página de rumores."}</p></header>
      <div class="rum-campo"><label for="rumaNota">Nota ${fuera ? "interna" : "para los lectores"} <em>opcional</em></label><div class="rum-in"><textarea id="rumaNota" rows="3" maxlength="300" placeholder="${fin ? "El club lo ha anunciado en su web." : fuera ? "Lo ha desmentido el club." : "Los dos clubes ya han hablado."}"></textarea></div></div>
      ${fuera ? "" : `<div class="rum-campo"><label for="rumaNoticia">Enlace a la noticia <em>opcional</em></label><div class="rum-in"><input id="rumaNoticia" type="url" inputmode="url" maxlength="500" placeholder="https://elotrofutbol.eu/…" value="${esc(r.noticia_url || "")}"></div></div>`}
      <p class="rum-error" role="alert" hidden></p><div class="rum-form-pie"><button type="submit" class="rum-bt pri">${mismo ? "Guardar" : fuera ? "Descartar" : R.ESTADOS[estado].t === "Confirmado" ? "Confirmar como oficial" : r.visible ? "Cambiar estado" : "Publicar"}</button></div></form>`);
    w.querySelector("form").addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const b = w.querySelector("[type=submit]"), err = w.querySelector(".rum-error"), url = w.querySelector("#rumaNoticia"); b.disabled = true; err.hidden = true;
      try { poner((await pedir(`/${r.id}/estado`, "POST", { estado, nota: w.querySelector("textarea").value, ...(url ? { noticia_url: url.value } : {}) })).rumor); w.close(); EOF.toast(mismo ? "Guardado." : !r.visible && !fuera ? "Rumor publicado." : `Ahora está en «${R.ESTADOS[estado].t}».`, "exito"); }
      catch (e) { err.textContent = e.message; err.hidden = false; b.disabled = false; }
    });
  }

  function ajustes() {
    const a = d.ajustes;
    const fecha = (t, k) => { const [m, dia] = a[t][k].split("-").map(Number), id = `rumaA_${t}_${k}`;
      return `<div class="rum-campo"><label for="${id}_d">${k === "desde" ? "Abre" : "Cierra"}</label><div class="rum-in ruma-fecha"><input id="${id}_d" type="number" min="1" max="31" value="${dia}" aria-label="Día" data-f="${t}.${k}.d"><select aria-label="Mes" data-f="${t}.${k}.m">${MESES.map((x, i) => `<option value="${i + 1}"${i + 1 === m ? " selected" : ""}>${x}</option>`).join("")}</select></div></div>`; };
    const op = (n, v, t, s) => `<label class="ruma-op-r"><input type="radio" name="${n}" value="${v}"${a[n] === v ? " checked" : ""}><span><b>${t}</b><small>${s}</small></span></label>`;
    const w = R.ventana(`<form class="rum-form" novalidate><header><h2>Ajustes del mercado</h2><p>Las fechas se repiten cada año, en hora de Madrid. El último día cuenta entero.</p></header>
      <fieldset class="ruma-set"><legend>Apertura</legend>${op("modo", "auto", "Según las fechas", "Se abre y se cierra solo.")}${op("modo", "abierto", "Abierto", "Admite rumores aunque no sea época de fichajes.")}${op("modo", "cerrado", "Cerrado", "Nadie puede enviar ni votar.")}</fieldset>
      <fieldset class="ruma-set"><legend>Mercado de invierno</legend><div class="rum-dos">${fecha("invierno", "desde")}${fecha("invierno", "hasta")}</div></fieldset>
      <fieldset class="ruma-set"><legend>Mercado de verano</legend><div class="rum-dos">${fecha("verano", "desde")}${fecha("verano", "hasta")}</div></fieldset>
      <p class="rum-error" role="alert" hidden></p><div class="rum-form-pie"><button type="submit" class="rum-bt pri">Guardar ajustes</button></div></form>`);
    w.querySelector("form").addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const val = (k) => w.querySelector(`[data-f="${k}"]`).value.padStart(2, "0"), marca = (n) => w.querySelector(`[name=${n}]:checked`).value;
      const x = { modo: marca("modo") };
      for (const t of ["invierno", "verano"]) x[t] = { desde: `${val(t + ".desde.m")}-${val(t + ".desde.d")}`, hasta: `${val(t + ".hasta.m")}-${val(t + ".hasta.d")}` };
      const b = w.querySelector("[type=submit]"), err = w.querySelector(".rum-error"); b.disabled = true; err.hidden = true;
      try { await pedir("/ajustes", "PUT", x); w.close(); mercado = ""; await cargar(); EOF.toast("Ajustes guardados.", "exito"); }
      catch (e) { err.textContent = e.message; err.hidden = false; b.disabled = false; }
    });
  }
  async function borrar(r) {
    if (!(await EOF.confirmar(`¿Borrar para siempre el rumor de ${r.jugador}? Se pierden también sus votos. Si solo quieres quitarlo de la web, descártalo.`, { textoConfirmar: "Borrar", tipo: "error" }))) return;
    try { await pedir(`/${r.id}`, "DELETE"); d.rumores = d.rumores.filter((x) => x.id !== r.id); pintar(); EOF.toast("Rumor borrado.", "exito"); } catch (e) { EOF.toast(e.message, "error"); }
  }

  panel.addEventListener("click", (ev) => {
    const b = ev.target.closest("button"); if (!b) return;
    const x = b.dataset, f = b.closest("[data-id]"), r = f && porId(f.dataset.id);
    if (x.recargar !== undefined) cargar();
    else if (x.nuevo !== undefined) nuevo();
    else if (x.ajustes !== undefined) ajustes();
    else if (x.vista !== undefined) { vista = x.vista; pintar(); panel.querySelector(`[data-vista="${vista}"]`).focus(); }
    else if (r && x.imagen !== undefined) { b.disabled = true; R.bajarImagen(r).catch(() => EOF.toast("No se ha podido crear la imagen.", "error")).finally(() => { b.disabled = false; }); }
    else if (r && x.texto !== undefined) navigator.clipboard.writeText(R.textoRedes(r)).then(() => EOF.toast("Texto copiado.", "exito"), () => EOF.alertaModal(R.textoRedes(r)));
    else if (r && x.poner) cambiarEstado(r, x.poner);
    else if (r && x.editar !== undefined) editar(r);
    else if (r && x.borrar !== undefined) borrar(r);
  });
  panel.addEventListener("input", (ev) => { if (ev.target.type === "search") { q = ev.target.value; pintarLista(); } });
  panel.addEventListener("change", (ev) => { if (ev.target.tagName === "SELECT") { mercado = ev.target.value; cargar(); } });

  // Se carga al abrir la sección; antes solo se pide el contador del menú (Responsables).
  let abierta = false;
  const abrir = () => { const ahora = panel.classList.contains("activo"); if (ahora === abierta) return; abierta = ahora; if (ahora) cargar(); };
  new MutationObserver(abrir).observe(panel, { attributes: true, attributeFilter: ["class"] });
  abrir();
  // Novedades de los rumores que ha enviado uno mismo: se avisa una vez de cada decisión, al entrar y cada dos minutos.
  if (typeof USER === "undefined" || !USER) return;
  const CLAVE_VISTO = "eof_rumores_visto_" + (USER.id || USER.uid || USER.username);
  const QUE = { verificando: "Publicado. Seguimos verificándolo", por_confirmar: "Marcado como «Por confirmar»", confirmado: "¡Confirmado! Ya es oficial", descartado: "Descartado: no se publica" };
  async function novedades() {
    if (document.visibilityState !== "visible") return;
    try {
      const r = await pedir("/pendientes"), b = document.getElementById("badgeRumores");
      if (b && USER.rol === "admin") { b.textContent = r.pendientes; b.style.display = r.pendientes ? "" : "none"; }
      let visto = ""; try { visto = localStorage.getItem(CLAVE_VISTO) || ""; } catch (e) { return; } // sin memoria se repetirían
      const nuevas = (r.novedades || []).filter((x) => x.fecha > visto);
      if (!nuevas.length) return;
      localStorage.setItem(CLAVE_VISTO, nuevas[0].fecha);
      nuevas.slice(0, 3).reverse().forEach((x) => {
        if (EOF.notiVivo) EOF.notiVivo({ tipo: "rumores", clave: "rumor-" + x.id, titulo: `Tu rumor de ${x.jugador}`, texto: QUE[x.estado], ir: () => { vista = x.estado; mercado = ""; q = ""; if (d) cargar(); eofIrASeccion("rumores", new URLSearchParams()); } });
      });
    } catch (e) { /* sin novedades: se reintenta luego */ }
  }
  setTimeout(novedades, 6000);
  setInterval(novedades, 120000);
})();
