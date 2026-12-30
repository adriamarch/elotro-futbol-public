// ---------- Papelera (borrado recuperable) ----------
// Pestaña "Papelera" del panel: noticias y archivos eliminados, recuperables
// durante unos días. Backend: /api/papelera* (worker y worker-secondary; esquema en
// worker/migracion_papelera.sql):
//   GET    /api/papelera                -> { items, dias, es_admin }  (admin: todo; el resto: lo que borró)
//   POST   /api/papelera/:id/restaurar  -> noticia vuelve como BORRADOR; archivo, a la mediateca
//   DELETE /api/papelera/:id            -> borrado definitivo (solo admin)
//   POST   /api/papelera/lote           -> { accion, ids } varios a la vez (borrar de 40 en 40, restaurar de 20 en 20)
// Depende de globales de admin.js: apiFetch(path, options), window.EOF.toast / EOF.confirmar.
(function () {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const esc = (t) => String(t == null ? "" : t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  const toast = (m, t) => { if (window.EOF && window.EOF.toast) window.EOF.toast(m, t || "info"); };
  const ICONO = {
    articulo: '<path d="M19 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1V5a1 1 0 0 0-1-1Z"/><path d="M8 9h8M8 13h8M8 17h4"/>',
    media: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/>',
    video: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m10 9 5 3-5 3z"/>',
  };
  const svg = (d) => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + "</svg>";

  let items = [];
  let esAdmin = false;
  let filtro = "todos"; // todos | articulo | media
  let ocupado = new Set();
  let elegidos = new Set();
  let ultimo = null;        // última casilla pulsada, para elegir un tramo con Mayús
  let enLote = false;
  let filas = [];           // tarjetas pintadas: { id, li, casilla, si }

  // SQLite guarda "YYYY-MM-DD HH:MM:SS" en UTC; purgar_despues ya viene en ISO.
  const aFecha = (s) => new Date(/Z$|[+-]\d\d:?\d\d$/.test(s) ? s : String(s).replace(" ", "T") + "Z");
  function hace(s) {
    const min = Math.max(0, Math.round((Date.now() - aFecha(s).getTime()) / 60000));
    if (min < 1) return "hace un momento";
    if (min < 60) return "hace " + min + " min";
    const h = Math.round(min / 60);
    if (h < 24) return "hace " + h + (h === 1 ? " hora" : " horas");
    const d = Math.round(h / 24);
    return "hace " + d + (d === 1 ? " día" : " días");
  }
  function quedan(s) {
    const d = Math.ceil((aFecha(s).getTime() - Date.now()) / 86400000);
    if (d <= 0) return { texto: "Se borrará hoy", urgente: true };
    return { texto: "Se borra definitivamente en " + d + (d === 1 ? " día" : " días"), urgente: d <= 3 };
  }

  function tarjeta(it) {
    const q = quedan(it.purgar_despues);
    const esNoticia = it.tipo === "articulo";
    const icono = esNoticia ? ICONO.articulo : (it.subtipo === "video" ? ICONO.video : ICONO.media);
    const mini = it.miniatura
      ? '<img src="' + esc(it.miniatura) + '" alt="" loading="lazy" onerror="this.replaceWith(Object.assign(document.createElement(\'span\'),{className:\'pap-mini-vacia\'}))">'
      : '<span class="pap-mini-vacia">' + svg(icono) + "</span>";
    const quien = it.eliminado_por_nombre ? " por " + esc(it.eliminado_por_nombre) : "";
    const bloqueado = enLote || ocupado.has(it.id) ? " disabled" : "";
    const marcado = elegidos.has(it.id);
    return '<li class="pap-item' + (marcado ? " pap-elegido" : "") + (q.urgente ? " pap-cerca" : "") + '" data-id="' + it.id + '">' +
      '<label class="pap-casilla"><input type="checkbox"' + (marcado ? " checked" : "") + (enLote ? " disabled" : "") + ' aria-label="Seleccionar ' + esc(it.titulo || "sin título") + '"></label>' +
      '<div class="pap-mini">' + mini + "</div>" +
      '<div class="pap-cuerpo">' +
        '<div class="pap-tipo">' + svg(icono) + (esNoticia ? "Noticia" : (it.subtipo === "video" ? "Vídeo" : "Foto")) + "</div>" +
        '<div class="pap-titulo">' + esc(it.titulo || "(sin título)") + "</div>" +
        '<div class="pap-meta">Eliminada ' + hace(it.created_at) + quien + ' · <span class="' + (q.urgente ? "pap-urgente" : "") + '">' + q.texto + "</span></div>" +
      "</div>" +
      '<div class="pap-acciones">' +
        '<button type="button" class="pap-btn pap-restaurar" data-act="restaurar"' + bloqueado + ">Restaurar</button>" +
        (esAdmin ? '<button type="button" class="pap-btn pap-borrar" data-act="borrar"' + bloqueado + ">Borrar ya</button>" : "") +
      "</div></li>";
  }

  function pintar() {
    const lista = $("papLista");
    if (!lista) return;
    const visibles = enVista();
    const n = (t) => items.filter((i) => t === "todos" || i.tipo === t).length;
    document.querySelectorAll("#papFiltros button").forEach((b) => {
      b.classList.toggle("activo", b.dataset.filtro === filtro);
      b.setAttribute("aria-pressed", String(b.dataset.filtro === filtro));
      const c = b.querySelector(".pap-n");
      if (c) c.textContent = n(b.dataset.filtro);
    });
    lista.innerHTML = visibles.length
      ? visibles.map(tarjeta).join("")
      : '<li class="pap-vacio">' + svg('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 12.2a2 2 0 0 0 2 1.8h6a2 2 0 0 0 2-1.8L18 7M9 7V4.5h6V7"/>') +
        "<p>" + (items.length ? "No hay nada de este tipo en la papelera." : "La papelera está vacía.") + "</p></li>";
    filas = [].map.call(lista.querySelectorAll(".pap-item"), (li) => {
      const casilla = li.querySelector(".pap-casilla input");
      return { id: Number(li.dataset.id), li: li, casilla: casilla, si: casilla.checked };
    });
    pintarSeleccion();
  }

  // ---------- Varios a la vez ----------
  const enVista = () => items.filter((i) => filtro === "todos" || i.tipo === filtro);
  const cuantos = (n, tipo) => n + " " + (tipo === "articulo" ? (n === 1 ? "noticia" : "noticias") : tipo === "media" ? (n === 1 ? "archivo" : "archivos") : (n === 1 ? "elemento" : "elementos"));

  // Solo toca marcas, contador y botones: no vuelve a pintar la lista.
  function pintarSeleccion() {
    const vista = enVista(), n = elegidos.size;
    // Se compara con lo ya pintado: solo se toca la tarjeta que cambia.
    filas.forEach((f) => {
      const si = elegidos.has(f.id);
      if (f.si === si) return;
      f.si = si;
      f.li.classList.toggle("pap-elegido", si);
      f.casilla.checked = si;
    });
    const barra = $("papBarra");
    if (barra) { barra.hidden = !vista.length; barra.classList.toggle("pap-con-seleccion", n > 0); }
    const todo = $("papTodo");
    if (todo) {
      const enSel = vista.filter((i) => elegidos.has(i.id)).length;
      todo.checked = !!vista.length && enSel === vista.length;
      todo.indeterminate = enSel > 0 && enSel < vista.length;
      todo.disabled = enLote;
    }
    const cuenta = $("papCuenta");
    if (cuenta && !enLote) cuenta.textContent = n ? n + (n === 1 ? " seleccionado" : " seleccionados") : "Seleccionar todo";
    const acc = $("papAccLote");
    if (acc) acc.hidden = !n;
    const borrar = $("papLoteBorrar");
    if (borrar) borrar.hidden = !esAdmin;
    const vaciar = $("papVaciar");
    if (vaciar) {
      vaciar.hidden = !esAdmin || !!n;
      vaciar.textContent = filtro === "articulo" ? "Vaciar noticias" : filtro === "media" ? "Vaciar archivos" : "Vaciar papelera";
    }
    ["papLoteQuitar", "papLoteRestaurar", "papLoteBorrar", "papVaciar"].forEach((id) => { if ($(id)) $(id).disabled = enLote; });
  }

  async function lote(accion, ids) {
    if (enLote || !ids.length) return;
    enLote = true;
    let hechos = 0, recientes = 0, ventana = 0;
    const tanda = accion === "borrar" ? 40 : 20;
    const fallos = [], tipos = new Set(), cuenta = $("papCuenta");
    pintar();
    try {
      for (let i = 0; i < ids.length; i += tanda) {
        if (cuenta) cuenta.textContent = (accion === "borrar" ? "Borrando " : "Restaurando ") + Math.min(i + tanda, ids.length) + " de " + ids.length + "…";
        const r = await apiFetch("/api/papelera/lote", { method: "POST", body: JSON.stringify({ accion: accion, ids: ids.slice(i, i + tanda) }) });
        const fuera = new Set(r.hechos || []);
        items.forEach((x) => { if (fuera.has(x.id)) tipos.add(x.tipo); });
        items = items.filter((x) => !fuera.has(x.id));
        fuera.forEach((id) => elegidos.delete(id));
        hechos += fuera.size;
        recientes += (r.recientes || []).length;
        ventana = r.ventana_min || ventana;
        fallos.push(...(r.fallos || []));
      }
    } catch (err) {
      fallos.push({ error: err.message });
    }
    enLote = false;
    pintar();
    if (hechos) toast(accion === "borrar" ? cuantos(hechos) + (hechos === 1 ? " borrado definitivamente." : " borrados definitivamente.") : cuantos(hechos) + (hechos === 1 ? " restaurado." : " restaurados.") + (tipos.has("articulo") ? " Las noticias vuelven como borrador." : ""), "exito");
    if (recientes) toast(cuantos(recientes) + (recientes === 1 ? " sigue" : " siguen") + " en la papelera porque se " + (recientes === 1 ? "acaba" : "acaban") + " de eliminar. Por seguridad hay que esperar " + ventana + " minutos.", "info");
    if (fallos.length) toast((fallos.length > 1 ? "No se han podido completar " + fallos.length + ". " : "") + fallos[0].error, "error");
    if (accion === "restaurar" && hechos) {
      if (tipos.has("articulo") && typeof cargaListaArticulos === "function") cargaListaArticulos();
      if (tipos.has("media") && typeof cargaContenido === "function") cargaContenido();
    }
    cargar(); // si había más de los que caben en la lista, aparecen los siguientes
  }

  async function preguntarBorrado(lista, pregunta, si) {
    const nt = lista.filter((i) => i.tipo === "articulo").length, na = lista.length - nt;
    const que = [nt ? cuantos(nt, "articulo") : "", na ? cuantos(na, "media") : ""].filter(Boolean).join(" y ");
    if (await EOF.confirmar(pregunta + " Se " + (lista.length === 1 ? "borrará " : "borrarán ") + que + " para siempre. No se podrá recuperar nada.", { peligroso: true, textoConfirmar: si })) lote("borrar", lista.map((i) => i.id));
  }

  async function cargar() {
    const lista = $("papLista");
    if (lista && !items.length) lista.innerHTML = '<li class="pap-vacio"><p>Cargando…</p></li>';
    try {
      const r = await apiFetch("/api/papelera");
      items = r.items || [];
      const quedan = new Set(items.map((i) => i.id));
      elegidos.forEach((id) => { if (!quedan.has(id)) elegidos.delete(id); });
      esAdmin = !!r.es_admin;
      const dias = $("papDias");
      if (dias) dias.textContent = r.dias || 30;
      const aviso = $("papAvisoAdmin");
      if (aviso) aviso.hidden = !esAdmin;
      pintar();
    } catch (err) {
      if (lista) lista.innerHTML = '<li class="pap-vacio"><p>No se pudo cargar la papelera: ' + esc(err.message) + '</p><button type="button" class="pap-btn" data-act="reintentar">Reintentar</button></li>';
    }
  }

  async function restaurar(it) {
    ocupado.add(it.id); pintar();
    try {
      const r = await apiFetch("/api/papelera/" + it.id + "/restaurar", { method: "POST" });
      items = items.filter((x) => x.id !== it.id); elegidos.delete(it.id);
      if (it.tipo === "articulo") {
        // Si su enlace antiguo lo había ocupado otra noticia, vuelve con uno nuevo (lo avisa el servidor en r.slug).
        toast("Noticia restaurada como borrador.", "exito");
        if (typeof cargaListaArticulos === "function") cargaListaArticulos();
      } else {
        toast("Archivo restaurado en Contenido.", "exito");
        if (typeof cargaContenido === "function") cargaContenido();
      }
    } catch (err) {
      toast(err.message, "error");
    } finally {
      ocupado.delete(it.id); pintar();
    }
  }

  async function borrarYa(it) {
    const ok = await EOF.confirmar(
      "¿Borrar «" + (it.titulo || "este elemento") + "» definitivamente? " + (it.tipo === "media" ? "El archivo se destruye también. " : "") + "No se podrá recuperar.",
      { peligroso: true, textoConfirmar: "Borrar definitivamente" }
    );
    if (!ok) return;
    ocupado.add(it.id); pintar();
    try {
      await apiFetch("/api/papelera/" + it.id, { method: "DELETE" });
      items = items.filter((x) => x.id !== it.id); elegidos.delete(it.id);
      toast("Borrado definitivamente.", "exito");
    } catch (err) {
      toast(err.message, "error");
    } finally {
      ocupado.delete(it.id); pintar();
    }
  }

  document.addEventListener("click", (e) => {
    const f = e.target.closest("#papFiltros button");
    // Al cambiar de filtro se suelta la selección: nada fuera de la vista se borra sin querer.
    if (f) { if (enLote) return; filtro = f.dataset.filtro; elegidos.clear(); ultimo = null; pintar(); return; }
    let casilla = e.target.closest("#papLista .pap-casilla input");
    // Pulsar la foto o el título también selecciona.
    const tarj = !casilla && !enLote && e.target.closest("#papLista :is(.pap-mini,.pap-cuerpo)");
    if (tarj) {
      if (String(window.getSelection())) return; // estaba copiando texto
      casilla = tarj.closest(".pap-item").querySelector(".pap-casilla input");
      casilla.checked = !casilla.checked;
    }
    if (casilla) {
      const id = Number(casilla.closest(".pap-item").dataset.id), vista = enVista().map((i) => i.id);
      const a = vista.indexOf(ultimo), z = vista.indexOf(id);
      const tramo = e.shiftKey && a >= 0 ? vista.slice(Math.min(a, z), Math.max(a, z) + 1) : [id];
      tramo.forEach((x) => { if (casilla.checked) elegidos.add(x); else elegidos.delete(x); });
      filas.forEach((x) => { if (x.id === id) x.si = null; }); // el navegador ya la ha marcado: que se repase
      ultimo = id;
      pintarSeleccion();
      return;
    }
    if (e.target.id === "papTodo") { const si = e.target.checked; enVista().forEach((i) => { if (si) elegidos.add(i.id); else elegidos.delete(i.id); }); pintarSeleccion(); return; }
    const enSel = () => items.filter((i) => elegidos.has(i.id));
    const bl = e.target.closest("#papBarra button");
    if (bl) {
      if (bl.id === "papLoteQuitar") { elegidos.clear(); pintarSeleccion(); $("papTodo").focus(); }
      if (bl.id === "papLoteRestaurar") lote("restaurar", enSel().map((i) => i.id));
      if (bl.id === "papLoteBorrar") { const s = enSel(); preguntarBorrado(s, "¿Borrar definitivamente " + (s.length === 1 ? "este elemento" : "estos " + s.length + " elementos") + "?", "Borrar definitivamente"); }
      if (bl.id === "papVaciar") preguntarBorrado(enVista(), filtro === "articulo" ? "¿Vaciar las noticias de la papelera?" : filtro === "media" ? "¿Vaciar los archivos de la papelera?" : "¿Vaciar la papelera?", "Vaciar");
      return;
    }
    const b = e.target.closest("#panel-papelera [data-act]");
    if (!b) return;
    if (b.dataset.act === "reintentar") { cargar(); return; }
    const li = b.closest(".pap-item");
    const it = li && items.find((x) => x.id === Number(li.dataset.id));
    if (!it) return;
    if (b.dataset.act === "restaurar") restaurar(it);
    if (b.dataset.act === "borrar") borrarYa(it);
  });

  const pestana = $("tabPapelera");
  if (pestana) pestana.addEventListener("click", cargar);
})();
