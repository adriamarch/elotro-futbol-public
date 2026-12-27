// ---------- Calendario de acreditaciones (dentro de Mis acreditaciones) ----------
// Dos ámbitos: «Las mías» (lo que ya carga mis-acreditaciones.js) y «Del medio» (GET /api/acreditaciones/calendario).
// mis-acreditaciones.js pide el HTML con EOFCalAcred.html(misAcreditaciones, repintar). Depende de apiFetch (admin.js).
(function () {
  "use strict";
  const panel = document.getElementById("panel-misAcreditaciones");
  if (!panel) return;

  const esc = (t) => String(t == null ? "" : t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const ESTADOS = { aprobada: "Aprobada", solicitada: "Solicitada", pendiente: "Pendiente" };
  const MESES = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
  const DIAS = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"];
  const z = (n) => String(n).padStart(2, "0");
  const clave = (y, m, d) => y + "-" + z(m + 1) + "-" + z(d);
  const hoyClave = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());

  let ambito = "mias";
  let mes = null;          // { y, m }
  let elegido = "";        // AAAA-MM-DD
  let medio = null, errorMedio = "", cargando = false, cargadoEn = 0;
  let mias = [], repintar = () => {};

  // Fecha de fecha_partido o, si falta, del «(DD/MM/AAAA HH:MM)» final de la jornada; la hora solo sale de ahí.
  function cuando(a) {
    const iso = String(a.fecha_partido || "").match(/^\d{4}-\d{2}-\d{2}/);
    const j = String(a.jornada_partido || "").match(/\((\d{2})\/(\d{2})\/(\d{4})(?:\s+(\d{2}:\d{2}))?\)\s*$/);
    const deJornada = j ? j[3] + "-" + j[2] + "-" + j[1] : "";
    const dia = iso ? iso[0] : deJornada;
    return { dia, hora: j && j[4] && dia === deJornada ? j[4] : "" };
  }
  const nombrePartido = (a) => String(a.jornada_partido || a.equipo || "Partido").replace(/\s*\(\d{2}\/\d{2}\/\d{4}.*\)\s*$/, "");

  function porDia(lista) {
    const dias = new Map();
    let sinFecha = 0;
    lista.filter((a) => ESTADOS[a.estado]).forEach((a) => {
      const { dia, hora } = cuando(a);
      if (!dia) { sinFecha++; return; }
      if (!dias.has(dia)) dias.set(dia, new Map());
      const k = (nombrePartido(a) + "|" + (a.equipo || "")).toLowerCase();
      const partidos = dias.get(dia);
      if (!partidos.has(k)) partidos.set(k, { nombre: nombrePartido(a), equipo: a.equipo || "", hora, gente: [] });
      partidos.get(k).gente.push(a);
      if (hora) partidos.get(k).hora = hora;
    });
    return { dias, sinFecha };
  }
  // El color de un partido es el de su acreditación más avanzada.
  const estadoDe = (p) => ["aprobada", "solicitada", "pendiente"].find((e) => p.gente.some((a) => a.estado === e && !a.no_asiste)) || "baja";

  async function cargarMedio() {
    if (cargando) return;
    cargando = true;
    try {
      const d = await apiFetch("/api/acreditaciones/calendario");
      if (!d || !Array.isArray(d.acreditaciones)) throw new Error("respuesta no válida");
      medio = d.acreditaciones;
      errorMedio = "";
    } catch (err) {
      errorMedio = err && err.status === 404 ? "falta desplegar el Worker" : ((err && err.message) || "error de red");
    } finally {
      cargando = false;
      cargadoEn = Date.now();
      repintar();
    }
  }

  function escudo(equipo) {
    const url = typeof escudoUrlAdmin === "function" ? escudoUrlAdmin(equipo, "") : "";
    return '<span class="calacr-escudo">' + esc(String(equipo || "?").trim().charAt(0).toUpperCase()) +
      (url ? '<img src="' + esc(url) + '" alt="" loading="lazy" onerror="this.remove()">' : "") + '</span>';
  }

  const iniciales = (n) => String(n || "?").trim().split(/\s+/).slice(0, 2).map((p) => p[0]).join("").toUpperCase();

  function tarjetaPartido(p) {
    return '<article class="calacr-partido e-' + estadoDe(p) + '"><header>' + escudo(p.equipo) +
      '<div><h4>' + esc(p.nombre) + '</h4><p>' + esc(p.equipo) + '</p></div>' +
      (p.hora ? '<time>' + esc(p.hora) + '</time>' : "") + '</header><ul>' +
      p.gente.map((a) => {
        const quien = ambito === "medio" ? a.nombre + (a.mia ? " (tú)" : "") : (a.tipo_acreditacion || "Acreditación");
        return '<li' + (a.mia ? ' class="mia"' : "") + '>' + (ambito === "medio" ? '<i aria-hidden="true">' + esc(iniciales(a.nombre)) + '</i>' : "") +
          '<span>' + esc(quien) + (ambito === "medio" && a.tipo_acreditacion ? '<small>' + esc(a.tipo_acreditacion) + '</small>' : "") + '</span>' +
          '<em class="e-' + (a.no_asiste ? "baja" : a.estado) + '">' + (a.no_asiste ? "No asiste" : ESTADOS[a.estado]) + '</em></li>';
      }).join("") + '</ul></article>';
  }
  const ordenados = (partidos) => Array.from(partidos.values()).sort((a, b) => (a.hora || "99").localeCompare(b.hora || "99"));
  const fechaLarga = (k) => {
    const f = new Date(+k.slice(0, 4), +k.slice(5, 7) - 1, +k.slice(8));
    return DIAS[(f.getDay() + 6) % 7] + " " + f.getDate() + " de " + MESES[f.getMonth()].toLowerCase();
  };

  // Columna lateral: el día elegido y, debajo, los tres siguientes días con partido.
  function agenda(dias, hoy) {
    const desde = elegido || hoy;
    const proximos = Array.from(dias.keys()).filter((k) => k > desde && k >= hoy).sort();
    let out = '<aside class="calacr-agenda">';
    if (elegido) {
      out += '<h3>' + fechaLarga(elegido) + '</h3>' + (dias.has(elegido) ? ordenados(dias.get(elegido)).map(tarjetaPartido).join("")
        : '<p class="calacr-nada">Sin partidos con acreditación este día.</p>');
    }
    if (proximos.length) {
      out += '<h3>Próximos partidos</h3>' + proximos.map((k) => {
        const ps = ordenados(dias.get(k));
        return '<button type="button" class="calacr-prox e-' + estadoDe(ps[0]) + '" data-calacr="ir" data-v="' + k + '">' +
          '<b>' + (+k.slice(8)) + '<small>' + MESES[+k.slice(5, 7) - 1].slice(0, 3) + '</small></b>' +
          '<span>' + esc(ps[0].nombre) + '<small>' + (ps.length > 1 ? "y " + (ps.length - 1) + " más" : esc(ps[0].hora || "Hora por confirmar")) + '</small></span></button>';
      }).join("");
    }
    return out + '</aside>';
  }

  // El siguiente partido, dibujado como un pase de prensa.
  function pase(dias, hoy) {
    const k = Array.from(dias.keys()).filter((d) => d >= hoy).sort()[0];
    if (!k) return '<div class="calacr-pase vacio">No hay próximos partidos con acreditación.</div>';
    const partidos = ordenados(dias.get(k)), p = partidos[0];
    const faltan = Math.round((Date.parse(k) - Date.parse(hoy)) / 86400000);
    const gente = p.gente.filter((a) => !a.no_asiste);
    return '<button type="button" class="calacr-pase e-' + estadoDe(p) + '" data-calacr="ir" data-v="' + k + '">' +
      escudo(p.equipo) + '<span class="calacr-pase-txt"><span>Próximo partido</span><strong>' + esc(p.nombre) + '</strong>' +
      '<span>' + fechaLarga(k) + (p.hora ? ", " + esc(p.hora) : "") + (partidos.length > 1 ? ". Ese día hay " + (partidos.length - 1) + " más" : "") + '</span></span>' +
      (ambito === "medio" ? '<span class="calacr-caras">' + gente.slice(0, 4).map((a) => '<i title="' + esc(a.nombre) + '">' + esc(iniciales(a.nombre)) + '</i>').join("") +
        (gente.length > 4 ? '<i>+' + (gente.length - 4) + '</i>' : "") + '</span>' : "") +
      '<span class="calacr-talon"><b>' + (faltan === 0 ? "Hoy" : faltan) + '</b>' + (faltan === 0 ? "" : '<span>' + (faltan === 1 ? "día" : "días") + '</span>') + '</span></button>';
  }

  function html(lista, alCambiar) {
    mias = lista.map((a) => Object.assign({}, a, { mia: false, no_asiste: a.asistencia === "no_asiste" }));
    repintar = alCambiar;
    if (ambito === "medio" && Date.now() - cargadoEn > 60000) cargarMedio();
    const hoy = hoyClave();
    if (!mes) { mes = { y: +hoy.slice(0, 4), m: +hoy.slice(5, 7) - 1 }; elegido = hoy; }

    const btn = (v, t) => '<button type="button" data-calacr="ambito" data-v="' + v + '" aria-pressed="' + (ambito === v) + '">' + t + '</button>';
    const selector = '<div class="calacr-selector" role="group" aria-label="De quién">' + btn("mias", "Las mías") + btn("medio", "Del medio") + '</div>';
    const arriba = '<div class="calacr-arriba"><div class="calacr-selector" role="group" aria-label="Vista">' +
      '<button type="button" data-misacr="vista" data-vista="lista" aria-pressed="false">Lista</button>' +
      '<button type="button" data-misacr="vista" data-vista="calendario" aria-pressed="true">Calendario</button></div>' +
      '<div><button type="button" class="calacr-accion" data-misacr="recargar" aria-label="Actualizar" title="Actualizar">↻</button>' +
      '<button type="button" class="calacr-accion principal" data-misacr="nueva">+ Pedir</button></div></div>';
    let out = '<section class="calacr">';
    if (ambito === "medio" && !medio) {
      return out + '<header class="calacr-portada">' + arriba + selector + '<p class="calacr-pase vacio">' + (errorMedio && !cargando ? "No se ha podido cargar el calendario del medio: " + esc(errorMedio) + '. Pulsa «Actualizar».' : "Cargando el calendario del medio…") + '</p></header></section>';
    }
    if (ambito === "medio" && errorMedio) out += '<p class="misacr-aviso">No se ha podido actualizar (' + esc(errorMedio) + ').</p>';

    const { dias, sinFecha } = porDia(ambito === "medio" ? medio : mias);
    const { y, m } = mes;
    const hueco = (new Date(y, m, 1).getDay() + 6) % 7;
    const total = new Date(y, m + 1, 0).getDate();
    let delMes = 0;
    const cuenta = { aprobada: 0, solicitada: 0, pendiente: 0 };
    let celdas = "<span></span>".repeat(hueco);
    for (let d = 1; d <= total; d++) {
      const k = clave(y, m, d);
      const partidos = dias.has(k) ? Array.from(dias.get(k).values()) : [];
      delMes += partidos.length;
      partidos.forEach((p) => p.gente.forEach((a) => { if (!a.no_asiste) cuenta[a.estado]++; }));
      celdas += '<button type="button" class="calacr-dia' + (k === hoy ? " hoy" : "") + (k < hoy ? " pasado" : "") + '" data-calacr="dia" data-v="' + k + '" aria-pressed="' + (k === elegido) + '"' +
        ' aria-label="' + d + " de " + MESES[m].toLowerCase() + ", " + partidos.length + (partidos.length === 1 ? " partido" : " partidos") + '">' +
        '<b>' + d + '</b>' + (partidos.length ? '<span class="calacr-marcas">' + partidos.slice(0, 2).map((p) => '<span class="e-' + estadoDe(p) + '">' + escudo(p.equipo) + '<span>' + esc(p.equipo || p.nombre) + '</span></span>').join("") +
        (partidos.length > 2 ? '<small>+' + (partidos.length - 2) + ' más</small>' : "") + '</span>' : "") + '</button>';
    }
    const cifra = (e, n, t) => '<div class="e-' + e + '"><b>' + n + '</b><span>' + t + '</span></div>';

    out += '<header class="calacr-portada">' + arriba +
      '<div class="calacr-nav"><h3>' + MESES[m] + ' <span>' + y + '</span></h3>' +
      '<div class="calacr-flechas"><button type="button" data-calacr="mes" data-v="-1" aria-label="Mes anterior">‹</button>' +
      '<button type="button" data-calacr="hoy">Hoy</button>' +
      '<button type="button" data-calacr="mes" data-v="1" aria-label="Mes siguiente">›</button></div>' + selector + '</div>' +
      '<div class="calacr-cifras">' + cifra("total", delMes, delMes === 1 ? "partido este mes" : "partidos este mes") +
      cifra("aprobada", cuenta.aprobada, "aprobadas") + cifra("solicitada", cuenta.solicitada, "solicitadas") + cifra("pendiente", cuenta.pendiente, "pendientes") + '</div>' +
      pase(dias, hoy) + '</header><div class="calacr-hoja">' +
      '<div class="calacr-cuerpo"><div><div class="calacr-rejilla">' + DIAS.map((d) => '<abbr title="' + d + '">' + d.slice(0, 3) + '</abbr>').join("") +
      celdas + "<span></span>".repeat((7 - (hueco + total) % 7) % 7) + '</div>' +
      (sinFecha ? '<p class="calacr-nota">' + sinFecha + (sinFecha === 1 ? " acreditación sin fecha no aparece" : " acreditaciones sin fecha no aparecen") + ' en el calendario.</p>' : "") +
      '</div>' + agenda(dias, hoy) + '</div></div></section>';
    return out;
  }

  panel.addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-calacr]");
    if (!b) return;
    const acc = b.getAttribute("data-calacr"), v = b.getAttribute("data-v");
    const hoy = hoyClave();
    if (acc === "ambito") ambito = v;
    if (acc === "dia") elegido = v;
    if (acc === "ir") { elegido = v; mes = { y: +v.slice(0, 4), m: +v.slice(5, 7) - 1 }; }
    if (acc === "hoy") { mes = { y: +hoy.slice(0, 4), m: +hoy.slice(5, 7) - 1 }; elegido = hoy; }
    if (acc === "mes") {
      const f = new Date(mes.y, mes.m + Number(v), 1);
      mes = { y: f.getFullYear(), m: f.getMonth() };
      elegido = "";
    }
    repintar();
    // El repintado recrea los botones: se devuelve el foco al pulsado.
    const nuevo = panel.querySelector('[data-calacr="' + acc + '"]' + (v === null ? "" : '[data-v="' + v + '"]'));
    if (nuevo) nuevo.focus({ preventScroll: true });
  });

  window.EOFCalAcred = { html, caducar: () => { cargadoEn = 0; } };
})();
