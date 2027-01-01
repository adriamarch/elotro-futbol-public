/* Página pública del mercado de rumores (/rumores). Datos: GET /api/rumores.
   Depende de config.js, lector-auth.js, aviso-lector.js, ui-alertas.js y rumores-comun.js. */
(function () {
  "use strict";
  var R = window.EOFRumores, esc = R.esc;
  var $ = function (id) { return document.getElementById(id); };
  var datos = null, elegido = "", filtro = { estado: "", tipo: "", q: "", orden: "nuevo", mios: false }, cargadoEn = 0, dlg = null;
  var VISTAS = ["rumores", "clubes", "hora", "ojeadores"], vista = "rumores", ojeadores = null;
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
    ["rumEstados", "rumTipo", "rumOrden"].forEach(function (x) { $(x).hidden = !datos.rumores.length || vista !== "rumores"; });
    $("rumBuscar").hidden = !datos.rumores.length || vista === "ojeadores"; if (vista !== "rumores") $("rumMios").hidden = true;
    $("rumVistas").hidden = $("rumBarra").hidden;
    $("rumVistas").querySelectorAll("button").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.verVista === vista)); });
  }
  function vacio(t, p, boton) { return '<div class="rum-vacio"><span class="rum-disco">' + R.ico("lupa") + "</span><h2>" + t + "</h2><p>" + p + "</p>" + (boton || "") + "</div>"; }
  /* ---------- otras vistas ---------- */
  function casan(r, q) { return !q || R.norma([r.jugador, r.origen, r.destino].join(" ")).indexOf(q) >= 0; }
  function movimiento(r, club) {
    return '<li><button type="button" data-abrir="' + r.id + '"><i class="e-' + r.estado + '" title="' + R.ESTADOS[r.estado].t + '"></i><span><b translate="no">' + esc(r.jugador) + "</b><small>" + (r.tipo === "cesion" ? "<span>Cesión</span>" : "<span>Fichaje</span>") + ' · <span translate="no">' + esc(club) + "</span></small></span></button></li>";
  }
  function vistaClubes() {
    var q = R.norma(filtro.q), m = {};
    datos.rumores.forEach(function (r) {
      if (r.oculto) return;
      [["destino", "altas"], ["origen", "bajas"]].forEach(function (x) { var k = R.norma(r[x[0]]); if (k === "sin equipo") return; (m[k] = m[k] || { nombre: r[x[0]], altas: [], bajas: [] })[x[1]].push(r); });
    });
    var l = Object.keys(m).filter(function (k) { return !q || k.indexOf(q) >= 0; }).map(function (k) { return m[k]; })
      .sort(function (a, b) { return b.altas.length + b.bajas.length - a.altas.length - a.bajas.length || a.nombre.localeCompare(b.nombre, "es"); });
    if (!l.length) return vacio("Ningún club encaja con esa búsqueda", "Prueba con otro nombre.");
    return '<div class="rum-clubs">' + l.map(function (c) {
      var col = function (t, rs, campo) { return "<div><h4><span>" + t + "</span> <b>" + rs.length + "</b></h4>" + (rs.length ? "<ul>" + rs.map(function (r) { return movimiento(r, r[campo]); }).join("") + "</ul>" : "<p>Nadie de momento</p>") + "</div>"; };
      return '<section class="rum-club" style="--c:' + R.color(c.nombre, "#3a5878") + '"><header>' + R.escudo(c.nombre, "rum-club-e") + '<h3 translate="no">' + esc(c.nombre) + '</h3></header><div class="rum-club-m">' + col("Llegarían", c.altas, "origen") + col("Saldrían", c.bajas, "destino") + "</div></section>";
    }).join("") + "</div>";
  }
  function vistaHora() {
    var q = R.norma(filtro.q), l = [], dia = "", h = "";
    datos.rumores.forEach(function (r) { if (!r.oculto && casan(r, q)) r.historial.forEach(function (x, i) { if (i && x.estado === r.historial[i - 1].estado && !x.nota) return; l.push({ r: r, x: x, i: i }); }); });
    if (!l.length) return vacio("Sin novedades con esa búsqueda", "Prueba con otro nombre.");
    l.sort(function (a, b) { return a.x.fecha < b.x.fecha ? 1 : a.x.fecha > b.x.fecha ? -1 : b.i - a.i; }).slice(0, 80).forEach(function (o) {
      var f = new Date(o.x.fecha), d = f.toLocaleDateString(document.documentElement.lang || "es", { timeZone: "Europe/Madrid", weekday: "long", day: "numeric", month: "long" });
      if (d !== dia) { h += (dia ? "</ol>" : "") + "<h3>" + d + '</h3><ol>'; dia = d; }
      h += '<li class="e-' + o.x.estado + '"><time datetime="' + esc(o.x.fecha) + '">' + f.toLocaleTimeString("es", { timeZone: "Europe/Madrid", hour: "2-digit", minute: "2-digit" }) + '</time><button type="button" data-abrir="' + o.r.id + '">' + R.escudo(o.r.destino, "rum-hora-e") +
        "<span><b>" + (o.i ? R.ESTADOS[o.x.estado].t : "Nuevo rumor") + '</b> <strong translate="no">' + esc(o.r.jugador) + '</strong><small translate="no">' + esc(o.r.origen) + " → " + esc(o.r.destino) + "</small>" + (o.x.nota ? '<em translate="no">' + esc(o.x.nota) + "</em>" : "") + "</span></button></li>";
    });
    return '<div class="rum-hora">' + h + "</ol></div>";
  }
  function vistaOjeadores() {
    if (!ojeadores || ojeadores.clave !== datos.viendo.clave) {
      var clave = datos.viendo.clave;
      pedir("/ojeadores?mercado=" + encodeURIComponent(clave)).then(function (d) { ojeadores = { clave: clave, d: d }; if (vista === "ojeadores") pintarLista(); }, function (e) { if (vista === "ojeadores") $("rumLista").innerHTML = vacio("No se ha podido cargar la clasificación", esc(e.message)); });
      return '<div class="eof-cargador"><span class="spinner"></span></div>';
    }
    var d = ojeadores.d, reglas = '<div class="rum-reglas"><h3>Cómo se puntúa</h3><ul><li><b>+5</b><span>Un rumor que enviaste se confirma</span></li><li><b>+1</b><span>Aciertas con tu voto</span></li><li><b>−1</b><span>Fallas con tu voto</span></li></ul><p>Solo cuentan los rumores resueltos, y tu voto a un rumor tuyo no suma.</p></div>';
    var fila = function (x) { return '<li class="' + (x.yo ? "yo" : "") + '"><span class="rum-oj-p">' + x.posicion + '</span><span class="rum-oj-n"><b' + (x.yo ? "" : ' translate="no"') + ">" + (x.yo ? "Tú" : esc(x.nombre)) + "</b><small>" + (x.confirmados ? "<span>" + x.confirmados + (x.confirmados === 1 ? " rumor confirmado" : " rumores confirmados") + "</span>" : "") + (x.confirmados && x.votos ? " · " : "") + (x.votos ? "<span>" + x.bien + " de " + x.votos + " votos acertados</span>" : "") + '</small></span><strong>' + x.puntos + "<small>puntos</small></strong></li>"; };
    var fuera = d.yo && !d.ojeadores.some(function (x) { return x.yo; });
    return '<div class="rum-ojos"><div>' + (d.ojeadores.length ? '<ol class="rum-oj">' + d.ojeadores.map(fila).join("") + (fuera ? fila(d.yo) : "") + "</ol>" : vacio("Aún no hay ojeadores", "La clasificación empieza cuando se resuelva el primer rumor.")) + "</div>" + reglas + "</div>";
  }

  function pintarLista() {
    if (vista !== "rumores" && datos.rumores.length) { $("rumLista").innerHTML = { clubes: vistaClubes, hora: vistaHora, ojeadores: vistaOjeadores }[vista](); return; }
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
      (r.oculto ? (r.mio && r.estado !== "descartado" ? botonSeguir(r.id, true) : "") : (r.estado === "confirmado" || cerrado() ? "" : botonSeguir(r.id)) + '<div class="rum-det-b"><button type="button" class="rum-bt" data-compartir="' + r.id + '">' + R.ico("enviar") + "<span>Compartir</span></button>"  +
        '<button type="button" class="rum-bt" data-imagen="' + r.id + '">' + R.ico("foto") + "<span>Descargar imagen</span></button></div>") + "</div></div>";
  }
  /* ---------- seguir un rumor: aviso push en este navegador, sin cuenta ---------- */
  var CLAVE_SEG = "eof_rumores_seguidos";
  function seguidos() { try { var l = JSON.parse(localStorage.getItem(CLAVE_SEG) || "[]"); return Array.isArray(l) ? l : []; } catch (e) { return []; } }
  function puedeAvisar() { return "serviceWorker" in navigator && "PushManager" in window && "Notification" in window; }
  // Si se han quitado los permisos después, ya no se está siguiendo nada.
  function sigo(id) { return seguidos().indexOf(id) >= 0 && puedeAvisar() && Notification.permission === "granted"; }
  function pintarSeguirTodo() {
    var b = $("rumSeguirTodo"), si = sigo(0); if (!b) return;
    b.setAttribute("aria-pressed", String(si)); b.innerHTML = R.ico("campana") + "<span>" + (si ? "Avisos activados" : "Avisarme de los rumores") + "</span>";
  }
  function botonSeguir(id, propio) {
    var si = sigo(id);
    return '<button type="button" class="rum-bt rum-seguir" data-seguir="' + id + '" aria-pressed="' + si + '">' + R.ico("campana") + "<span>" + (propio ? (si ? "Te avisaremos cuando lo revisemos" : "Avisarme cuando lo reviséis") : si ? "Siguiendo. Te avisaremos si cambia" : "Avisarme si cambia") + "</span></button>";
  }
  async function seguir(id, b) {
    if (!puedeAvisar()) {
      var ios = /iP(hone|ad|od)/.test(navigator.userAgent);
      return EOF.alertaModal(ios ? "En iPhone, los avisos funcionan con la app instalada: pulsa «Instalar app» en la cabecera y sigue el rumor desde ella." : "Este navegador no admite avisos. Prueba con Chrome, Edge o Firefox.");
    }
    var ya = sigo(id); b.disabled = true;
    try {
      var reg = await navigator.serviceWorker.register("/sw.js", { scope: "/" }); await navigator.serviceWorker.ready;
      var sub = await reg.pushManager.getSubscription();
      if (!ya && !sub) {
        if (await Notification.requestPermission() !== "granted") throw new Error("Las notificaciones están bloqueadas. Actívalas en los ajustes del navegador para esta web.");
        var c = await (await apiFetch("/api/push/clave")).json(); if (!c.clave) throw new Error("Los avisos no están disponibles ahora mismo. Inténtalo más tarde.");
        var bin = atob((c.clave + "===".slice((c.clave.length + 3) % 4)).replace(/-/g, "+").replace(/_/g, "/"));
        sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: Uint8Array.from(bin, function (x) { return x.charCodeAt(0); }) });
      }
      if (sub) await pedir("/" + id + "/seguir", "POST", { suscripcion: sub.toJSON(), seguir: !ya });
      var l = seguidos().filter(function (x) { return x !== id; }); if (!ya) l.push(id);
      try { localStorage.setItem(CLAVE_SEG, JSON.stringify(l.slice(-200))); } catch (e) { /* sin memoria local */ }
      if (!id) {
        pintarSeguirTodo();
        EOF.toast(ya ? "Ya no te avisaremos de los rumores." : "Hecho. Te avisaremos de cada rumor nuevo y de cada fichaje oficial.", "exito");
      } else if (dlg) { var t = document.createElement("div"); t.innerHTML = botonSeguir(id, !!(porId(id) || {}).oculto); b.replaceWith(t.firstChild); dlg.querySelector("[data-seguir]").focus(); }
      b.disabled = false;
    } catch (e) { b.disabled = false; EOF.alertaModal(/^(Abort|NotAllowed|NotSupported|InvalidState)Error$/.test(e.name) ? "Tu navegador no ha podido activar los avisos." : e.message); }
  }
  function url(id) { var u = new URL(location.href); u.hash = ""; u.search = ""; if (id) u.searchParams.set("r", id); else if (vista !== "rumores") u.searchParams.set("v", vista); return u; }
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
      titulo: "Enviar un rumor", intro: "La redacción lo revisa antes de publicarlo y luego va cambiando su estado.", boton: "Enviar rumor",
      enviar: async function (x) {
        try {
          var d = await pedir("", "POST", x);
          if (datos.viendo.clave !== datos.mercado.clave) await cargar(); else datos.rumores.unshift(d.rumor);
          filtro = { estado: "", tipo: "", q: "", orden: "nuevo", mios: false }; $("rumBuscar").value = ""; $("rumTipo").value = ""; $("rumOrden").value = "nuevo";
          pintar();
          EOF.toast(d.rumor.oculto ? "Rumor enviado. Ábrelo si quieres que te avisemos cuando lo revisemos." : "Rumor enviado. Ya está en el mercado.", "exito");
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
    else if (d.imagen) { b.disabled = true; R.bajarImagen(porId(d.imagen)).catch(function () { EOF.alertaModal("No se ha podido crear la imagen."); }).finally(function () { b.disabled = false; }); }
    else if (d.seguir) seguir(Number(d.seguir), b);
    else if (d.verVista) { vista = d.verVista; filtro.q = ""; $("rumBuscar").value = ""; ojeadores = null; pintarFiltros(); pintarLista(); history.replaceState(null, "", url()); }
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
    pintarSeguirTodo();
    $("rumMain").addEventListener("click", clic);
    $("rumBuscar").addEventListener("input", function (e) { filtro.q = e.target.value; if (datos) pintarLista(); });
    $("rumTipo").addEventListener("change", function (e) { filtro.tipo = e.target.value; pintarLista(); });
    $("rumOrden").addEventListener("change", function (e) { filtro.orden = e.target.value; pintarLista(); });
    $("rumMercado").addEventListener("change", function (e) { elegido = e.target.value; cargar(); });
    var par = new URLSearchParams(location.search), id = par.get("r"); if (VISTAS.indexOf(par.get("v")) > 0) vista = par.get("v");
    await cargar();
    if (id && datos && !porId(id)) {   // enlace a un rumor de otro mercado: se abre el suyo
      try { var u = await pedir("/" + encodeURIComponent(id)); if (u.mercado !== datos.viendo.clave) { elegido = u.mercado; await cargar(); } } catch (e) { /* ya no existe */ }
    }
    if (id && datos) { if (porId(id)) abrir(id); else { EOF.toast("Ese rumor ya no está disponible.", "info"); history.replaceState(null, "", url()); } }
    // Al volver a la pestaña después de un rato, se refresca solo.
    document.addEventListener("visibilitychange", function () { if (!document.hidden && Date.now() - cargadoEn > 60000 && !document.querySelector(".rum-dlg")) cargar(); });
  });
})();
