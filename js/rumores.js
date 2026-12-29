/* Página pública del mercado de rumores (/rumores). Datos: GET /api/rumores.
   Depende de config.js, lector-auth.js, aviso-lector.js, ui-alertas.js y rumores-comun.js. */
(function () {
  "use strict";
  var R = window.EOFRumores, esc = R.esc;
  var $ = function (id) { return document.getElementById(id); };
  var datos = null, elegido = "", filtro = { estado: "", tipo: "", q: "", orden: "nuevo", mios: false }, cargadoEn = 0, dlg = null;
  var sesion = function () { return typeof sesionLectorActual === "function" ? sesionLectorActual() : null; };
  var abierto = function () { return datos.mercado.abierto && datos.viendo.clave === datos.mercado.clave; };
  var cerrado = function () { return !abierto(); };
  var porId = function (id) { return datos.rumores.filter(function (r) { return r.id === Number(id); })[0]; };

  async function pedir(ruta, metodo, cuerpo) {
    var o = metodo ? { method: metodo, headers: { "Content-Type": "application/json" }, body: JSON.stringify(cuerpo) } : {};
    var r = await (sesion() ? apiFetchLector : apiFetch)("/api/rumores" + ruta, o);
    var d = await r.json().catch(function () { return {}; });
    if (!r.ok) { var e = new Error(d.error || "No se ha podido conectar. Inténtalo de nuevo."); e.datos = d; e.campo = d.campo; e.estado = r.status; throw e; }
    return d;
  }

  /* ---------- pintar ---------- */
  function pintarCabecera() {
    var m = datos.mercado, vivos = datos.rumores.filter(function (r) { return !r.oculto; }).length;
    R.tablilla($("rumTablilla"), m, vivos, cargar);
    $("rumTitular").textContent = m.abierto ? m.nombre : m.proximo;
    document.querySelector(".rum-hero").classList.toggle("cerrado", !m.abierto);
    $("rumEntrada").textContent = m.abierto ? "¿Has oído que alguien cambia de camiseta? Cuéntalo, vota si te lo crees y sigue cada rumor hasta que sea oficial."
      : datos.rumores.length ? "Los rumores vuelven cuando el marcador llegue a cero. Mientras tanto, mira cómo acabaron los del último mercado." : "Los rumores empiezan cuando el marcador llegue a cero.";
    $("rumEnviar").hidden = !m.abierto;
  }
  function filtrados() {
    var q = R.norma(filtro.q);
    var l = datos.rumores.filter(function (r) {
      if (filtro.mios ? !r.mio : r.oculto && !r.mio) return false;
      if (filtro.estado && (r.estado !== filtro.estado || r.oculto)) return false;
      if (filtro.tipo && r.tipo !== filtro.tipo) return false;
      return !q || R.norma([r.jugador, r.origen, r.destino].join(" ")).indexOf(q) >= 0;
    });
    var fe = function (r) { return (r.si + 1) / (r.si + r.no + 2); };   // con pocos votos no se dispara
    var por = { nuevo: function (a, b) { return a.actualizado < b.actualizado ? 1 : -1; }, votados: function (a, b) { return b.si + b.no - a.si - a.no; }, creibles: function (a, b) { return fe(b) - fe(a); } };
    return l.sort(por[filtro.orden]);
  }
  function pintarFiltros() {
    var vis = datos.rumores.filter(function (r) { return !r.oculto; });
    $("rumEstados").innerHTML = [["", "Todos"], ["verificando", "Verificando"], ["por_confirmar", "Por confirmar"], ["confirmado", "Confirmados"]].map(function (e) {
      var n = e[0] ? vis.filter(function (r) { return r.estado === e[0]; }).length : vis.length;
      return '<button type="button" class="' + (e[0] ? "e-" + e[0] : "") + '" data-estado="' + e[0] + '" aria-pressed="' + (filtro.estado === e[0]) + '"><span>' + e[1] + "</span><b>" + n + "</b></button>";
    }).join("");
    var hay = datos.rumores.some(function (r) { return r.mio; });
    $("rumMios").hidden = !hay; if (!hay) filtro.mios = false;
    $("rumMios").setAttribute("aria-pressed", String(filtro.mios));
    var ms = datos.mercados.slice(), sel = $("rumMercado");
    [datos.mercado, datos.viendo].forEach(function (x) { if (!ms.some(function (m) { return m.clave === x.clave; })) ms.unshift(x); });
    sel.parentNode.hidden = ms.length < 2;
    sel.innerHTML = ms.map(function (m) { return '<option value="' + esc(m.clave) + '"' + (m.clave === datos.viendo.clave ? " selected" : "") + ">" + esc(m.nombre) + "</option>"; }).join("");
    $("rumBarra").hidden = !datos.rumores.length && !datos.mercados.length;
    ["rumEstados", "rumBuscar", "rumTipo", "rumOrden"].forEach(function (x) { $(x).hidden = !datos.rumores.length; });
  }
  function vacio(t, p, boton) { return '<div class="rum-vacio"><span class="rum-disco">' + R.ico("lupa") + "</span><h2>" + t + "</h2><p>" + p + "</p>" + (boton || "") + "</div>"; }
  function pintarLista() {
    var l = filtrados(), c = $("rumLista");
    if (!datos.rumores.length) {
      c.innerHTML = abierto() ? vacio("Todavía no se mueve nada", "Sé quien cuente el primer rumor de este mercado.", '<button type="button" class="rum-bt pri" data-enviar>' + R.ico("mas") + "<span>Enviar un rumor</span></button>")
        : datos.mercados.length ? vacio("Aquí no hay rumores", "En este mercado no quedó ninguno publicado.") : "";
      return;
    }
    c.innerHTML = l.length ? '<div class="rum-rejilla">' + l.map(function (r) { return R.tarjeta(r, { cerrado: cerrado() }); }).join("") + "</div>"
      : vacio("Ningún rumor encaja con esa búsqueda", "Prueba con otro club o quita algún filtro.", '<button type="button" class="rum-bt" data-quitar>Quitar filtros</button>');
  }
  function pintar() { pintarCabecera(); pintarFiltros(); pintarLista(); }

  /* ---------- detalle ---------- */
  function detalleHTML(r) {
    var u = r.fuente_url && urlExternaSegura(r.fuente_url), n = r.noticia_url && urlExternaSegura(r.noticia_url);
    return '<div class="rum-det e-' + r.estado + '">' + R.franja(r) + '<div class="rum-det-c"><p class="rum-tipo"><span>' + (r.tipo === "cesion" ? "Cesión" : "Fichaje") + "</span>" + (r.posicion ? " · <span>" + esc(r.posicion) + "</span>" : "") + "</p>" +
      '<h2 class="rum-jugador" translate="no">' + esc(r.jugador) + "</h2>" + (r.oculto ? "" : R.pasos(r.estado)) + '<p class="rum-det-e">' + R.ESTADOS[r.estado].d + "</p>" +
      (n ? '<a class="rum-bt pri" href="' + n + '">' + R.ico("periodico") + "<span>Leer la noticia</span></a>" : "") +
      (r.detalles ? '<div class="rum-det-t" translate="no">' + esc(r.detalles).split(/\n+/).map(function (p) { return "<p>" + p + "</p>"; }).join("") + "</div>" : "") +
      '<dl class="rum-datos"><div><dt>Fuente</dt><dd translate="no">' + (u ? '<a href="' + u + '" target="_blank" rel="noopener nofollow ugc">' + esc(r.fuente) + R.ico("fuera") + "</a>" : esc(r.fuente)) + "</dd></div><div><dt>Lo cuenta</dt><dd>" +
      (r.de === "redaccion" ? "Redacción" : r.quien ? '<span translate="no">' + esc(r.quien) + "</span>" : "Un lector") + "</dd></div></dl>" +
      (r.oculto ? "" : R.votos(r, cerrado())) + (r.historial.length ? '<h3 class="rum-h">Cómo ha evolucionado</h3>' + R.historial(r) : "") +
      (r.oculto ? "" : '<button type="button" class="rum-bt" data-compartir="' + r.id + '">' + R.ico("enviar") + "<span>Compartir</span></button>") + "</div></div>";
  }
  function url(id) { var u = new URL(location.href); u.hash = ""; u.search = ""; if (id) u.searchParams.set("r", id); return u; }
  function abrir(id) {
    var r = porId(id); if (!r) return;
    if (dlg) dlg.close();
    dlg = R.ventana(detalleHTML(r), "rum-dlg-det"); dlg.dataset.id = r.id;
    var este = dlg;
    history.replaceState(null, "", url(r.oculto ? null : r.id));
    dlg.addEventListener("click", clic);
    dlg.addEventListener("close", function () { if (dlg === este) dlg = null; history.replaceState(null, "", url()); });
  }

  /* ---------- acciones ---------- */
  function pedirCuenta(titulo, texto) {
    var d = R.ventana(EOFAvisoLector.html("general", { titulo: titulo, texto: texto, ventajas: ["Envía los rumores que oigas", "Vota si te los crees", "Sigue qué ha pasado con los tuyos"], compacto: true }), "rum-dlg-cuenta");
    d.querySelector("[data-aviso-acceso]").focus();
  }
  function enviar() {
    if (!sesion()) return pedirCuenta("Entra para enviar un rumor", "Con tu cuenta de lector puedes contar lo que has oído y ver en qué acaba.");
    R.formulario({
      titulo: "Enviar un rumor", intro: "Entra como «Verificando». La redacción lo comprueba y va cambiando su estado.", boton: "Enviar rumor",
      enviar: async function (x) {
        try {
          var d = await pedir("", "POST", x);
          if (datos.viendo.clave !== datos.mercado.clave) await cargar(); else datos.rumores.unshift(d.rumor);
          filtro = { estado: "", tipo: "", q: "", orden: "nuevo", mios: false }; $("rumBuscar").value = ""; $("rumTipo").value = ""; $("rumOrden").value = "nuevo";
          pintar();
          EOF.toast(d.rumor.oculto ? "Rumor enviado. Lo revisaremos antes de publicarlo." : "Rumor enviado. Ya está en el mercado.", "exito");
          var c = document.querySelector('.rum-carta[data-id="' + d.rumor.id + '"]');
          setTimeout(function () { if (c) { c.classList.add("nueva"); c.scrollIntoView({ block: "center", behavior: "smooth" }); if (window.eofConfeti) window.eofConfeti(c); } }, 60);
        } catch (e) {
          if (e.estado === 401) e.message = "Tu sesión ha caducado. Vuelve a entrar para enviarlo.";
          if (e.datos && e.datos.existente) e.accion = ' <a href="' + esc(url(e.datos.existente).href) + '">Ver ese rumor</a>';
          throw e;
        }
      }
    });
  }
  async function votar(id, v) {
    var r = porId(id); if (!r || r.enviando) return;
    if (!sesion()) return pedirCuenta("Entra para votar", "Con tu cuenta de lector tu voto cuenta una sola vez y puedes cambiarlo cuando quieras.");
    var antes = { si: r.si, no: r.no, mi_voto: r.mi_voto || 0 }, nuevo = antes.mi_voto === v ? 0 : v;
    // Se ve al instante; si el servidor falla, vuelve a como estaba.
    if (antes.mi_voto === 1) r.si--; if (antes.mi_voto === -1) r.no--; if (nuevo === 1) r.si++; if (nuevo === -1) r.no++;
    r.mi_voto = nuevo; r.enviando = true; repintarVoto(r);
    try { var d = await pedir("/" + id + "/voto", "POST", { voto: nuevo }); r.si = d.si; r.no = d.no; }
    catch (e) { Object.assign(r, antes); EOF.toast(e.estado === 401 ? "Tu sesión ha caducado. Vuelve a entrar para votar." : e.message, "error"); }
    r.enviando = false; repintarVoto(r);
  }
  function repintarVoto(r) {
    document.querySelectorAll('.rum-carta[data-id="' + r.id + '"] .rum-votos, .rum-dlg-det[data-id="' + r.id + '"] .rum-votos').forEach(function (x) {
      var foco = x.contains(document.activeElement) && document.activeElement.dataset.voto, t = document.createElement("div");
      t.innerHTML = R.votos(r, cerrado());
      var n = t.firstChild, b = n.querySelector(".rum-fe"), fin = b.style.getPropertyValue("--fe");
      b.style.setProperty("--fe", x.querySelector(".rum-fe").style.getPropertyValue("--fe")); x.replaceWith(n);
      requestAnimationFrame(function () { requestAnimationFrame(function () { b.style.setProperty("--fe", fin); }); });
      if (foco) n.querySelector('[data-voto="' + foco + '"]').focus();
    });
  }
  async function compartir(id) {
    var r = porId(id), u = url(id).href, t = r.jugador + ": " + r.origen + " → " + r.destino;
    try {
      if (navigator.share) await navigator.share({ title: t, text: t, url: u });
      else { await navigator.clipboard.writeText(u); var s = dlg.querySelector("[data-compartir] span"); s.textContent = "Enlace copiado"; }
    } catch (e) { /* cancelado */ }
  }
  function clic(e) {
    var b = e.target.closest("button"), carta = e.target.closest("[data-id]");
    if (!b) { if (carta && carta.classList.contains("rum-carta") && !e.target.closest("a") && !String(getSelection())) abrir(carta.dataset.id); return; }
    var d = b.dataset;
    if (d.voto) votar(carta.dataset.id, Number(d.voto));
    else if (d.abrir) abrir(d.abrir);
    else if (d.compartir) compartir(d.compartir);
    else if (d.enviar !== undefined) enviar();
    else if (d.estado !== undefined) { filtro.estado = d.estado; pintarFiltros(); pintarLista(); $("rumEstados").querySelector('[data-estado="' + d.estado + '"]').focus(); }
    else if (d.mios !== undefined) { filtro.mios = !filtro.mios; pintarFiltros(); pintarLista(); }
    else if (d.quitar !== undefined) { filtro = { estado: "", tipo: "", q: "", orden: filtro.orden, mios: false }; $("rumBuscar").value = ""; $("rumTipo").value = ""; pintarFiltros(); pintarLista(); }
    else if (d.reintentar !== undefined) cargar();
  }

  async function cargar() {
    try {
      datos = await pedir(elegido ? "?mercado=" + encodeURIComponent(elegido) : ""); cargadoEn = Date.now();
      pintar();
    } catch (e) {
      if (!datos) $("rumLista").innerHTML = vacio("No se han podido cargar los rumores", "Puede ser un corte momentáneo.", '<button type="button" class="rum-bt" data-reintentar>Reintentar</button>');
    }
  }
  document.addEventListener("DOMContentLoaded", async function () {
    $("rumMain").addEventListener("click", clic);
    $("rumBuscar").addEventListener("input", function (e) { filtro.q = e.target.value; if (datos) pintarLista(); });
    $("rumTipo").addEventListener("change", function (e) { filtro.tipo = e.target.value; pintarLista(); });
    $("rumOrden").addEventListener("change", function (e) { filtro.orden = e.target.value; pintarLista(); });
    $("rumMercado").addEventListener("change", function (e) { elegido = e.target.value; cargar(); });
    await cargar();
    var id = new URLSearchParams(location.search).get("r");
    if (id && datos) { if (porId(id)) abrir(id); else { EOF.toast("Ese rumor ya no está en el mercado actual.", "info"); history.replaceState(null, "", url()); } }
    // Al volver a la pestaña después de un rato, se refresca solo.
    document.addEventListener("visibilitychange", function () { if (!document.hidden && Date.now() - cargadoEn > 60000 && !document.querySelector(".rum-dlg")) cargar(); });
  });
})();
