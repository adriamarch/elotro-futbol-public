// ---------- BORRADORES SEGUROS: nada de lo que se escribe en el panel se pierde ----------
// Antes había UN SOLO hueco de borrador en localStorage para todas las noticias. Si se abría otra noticia,
// esa pisaba el hueco; y al cerrar la segunda, el formulario vacío lo borraba. Aquí cada formulario que se
// abre tiene SU PROPIO borrador, y se cumplen siempre estas reglas:
//   1. Un borrador nunca pisa a otro (tampoco entre dos pestañas del navegador).
//   2. Un formulario vacío o sin cambios nunca borra nada.
//   3. Un borrador solo desaparece si el servidor confirma el guardado, si la persona lo descarta a mano
//      (con confirmación) o a los 60 días.
//   4. Recuperar un borrador no lo borra: se sigue guardando sobre él hasta que se guarde de verdad.
//   5. Si de golpe desaparece más de la mitad del texto, la versión larga se conserva aparte.
// Este archivo es solo el almacén y la lista «Sin guardar»; cómo se lee y se rellena cada formulario está en
// admin.js (noticias, noticias rápidas y resultados) y comunicados-admin.js. Se carga ANTES que admin.js.
(function () {
  "use strict";

  var PREFIJO = "eof_bs1:";
  var PREFIJO_VIVO = "eof_bsvivo:";
  var CADUCA_MS = 60 * 24 * 3600 * 1000;
  var CADUCA_TEXTO_MS = 3 * 24 * 3600 * 1000;
  var VIVO_MS = 3 * 60 * 1000; // en segundo plano el navegador ralentiza los temporizadores a 1/min
  var MIN_PROTEGER = 300;      // por debajo de esto no se guarda copia por recorte de texto

  function azar() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  }
  // Uno por carga de página: identifica quién escribió por última vez cada borrador.
  var ESCRITOR = azar();
  var sesiones = [];
  var tipos = {};     // tipo -> { nombre, restaurar(registro) }
  var sueltos = [];   // { el, id }: cuadros de texto sueltos con copia (ver más abajo)
  var avisos = [];    // contenedores donde se pinta la lista
  var falloAvisado = false;

  function usuario() {
    try { return typeof USER !== "undefined" && USER ? String(USER.id != null ? USER.id : USER.username) : ""; } catch (e) { return ""; }
  }
  function clave(id) { return PREFIJO + usuario() + ":" + id; }
  function leerClave(k) {
    try { var r = JSON.parse(localStorage.getItem(k) || "null"); return r && r.id && r.datos ? r : null; } catch (e) { return null; }
  }
  function leer(id) { return leerClave(clave(id)); }
  // Escribe y RELEE: solo se da por guardado lo que de verdad está en el navegador.
  function escribir(reg) {
    try {
      var k = clave(reg.id), texto = JSON.stringify(reg);
      localStorage.setItem(k, texto);
      return localStorage.getItem(k) === texto;
    } catch (e) { return false; }
  }
  function borrar(id) { try { localStorage.removeItem(clave(id)); } catch (e) { /* nada */ } }
  function claves(prefijo) {
    var r = [];
    try { for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (k && k.indexOf(prefijo) === 0) r.push(k); } } catch (e) { /* nada */ }
    return r;
  }

  function listar(tipo) {
    return claves(PREFIJO + usuario() + ":").map(leerClave)
      .filter(function (r) { return r && (!tipo || r.tipo === tipo); })
      .sort(function (a, b) { return String(b.guardado_en).localeCompare(String(a.guardado_en)); });
  }
  function abiertoAqui(id) {
    return sesiones.some(function (s) { return s.id === id; })
      || sueltos.some(function (t) { return t.id === id && t.el.isConnected && t.el.offsetParent !== null; });
  }
  // Los que se pueden ofrecer: todos menos el que ya se está escribiendo en esta misma pestaña.
  function pendientes(tipo) { return listar(tipo).filter(function (r) { return !abiertoAqui(r.id); }); }

  // ---------- Qué borradores están abiertos ahora mismo en otra pestaña ----------
  function latir() {
    try { localStorage.setItem(PREFIJO_VIVO + ESCRITOR, JSON.stringify({ t: Date.now(), ids: sesiones.map(function (s) { return s.id; }) })); } catch (e) { /* nada */ }
  }
  // Si el navegador se cuelga o el móvil mata la página, su marca de «abierto en otra pestaña» se queda puesta unos
  // minutos y escondería el aviso. Cada pestaña viva tiene un candado; sin candado, la marca es de una muerta.
  if (navigator.locks) try { navigator.locks.request(PREFIJO_VIVO + ESCRITOR, function () { return new Promise(function () {}); }).catch(function () {}); } catch (e) { /* nada */ }
  function olvidarPestanasCerradas() {
    if (!navigator.locks || !navigator.locks.query) return Promise.resolve();
    return navigator.locks.query().then(function (e) {
      var vivas = e.held.concat(e.pending).map(function (l) { return l.name; });
      claves(PREFIJO_VIVO).forEach(function (k) { if (vivas.indexOf(k) === -1) try { localStorage.removeItem(k); } catch (err) { /* nada */ } });
      latir();
    }).catch(function () { /* se espera a que caduque sola */ });
  }
  function callar() { try { localStorage.removeItem(PREFIJO_VIVO + ESCRITOR); } catch (e) { /* nada */ } }
  function abiertoEnOtraPestana(id) {
    return claves(PREFIJO_VIVO).some(function (k) {
      if (k === PREFIJO_VIVO + ESCRITOR) return false;
      try { var v = JSON.parse(localStorage.getItem(k)); return v && Date.now() - v.t < VIVO_MS && v.ids.indexOf(id) !== -1; } catch (e) { return false; }
    });
  }

  function limpiarViejos() {
    claves(PREFIJO).forEach(function (k) {
      var r = leerClave(k);
      if (r && Date.now() - new Date(r.guardado_en).getTime() > (r.tipo === "texto" ? CADUCA_TEXTO_MS : CADUCA_MS)) try { localStorage.removeItem(k); } catch (e) { /* nada */ }
    });
    claves(PREFIJO_VIVO).forEach(function (k) {
      try { if (Date.now() - JSON.parse(localStorage.getItem(k)).t > VIVO_MS) localStorage.removeItem(k); } catch (e) { try { localStorage.removeItem(k); } catch (e2) { /* nada */ } }
    });
  }

  // ---------- Sesión de escritura de un formulario ----------
  // op.leer()      -> datos del formulario (objeto serializable)
  // op.titulo(d)   -> texto para reconocerlo en la lista
  // op.texto(d)    -> lo escrito a mano, para medir cuánto hay
  // op.nucleo(d)   -> parte de los datos que decide si hay cambios
  // op.hayTrabajo(d) -> false si es un formulario en blanco
  // op.articleId(d)  -> id en el servidor si se está editando algo que ya existe
  // op.formulario  -> elemento (o función) cuyos cambios hechos por la persona cuentan como cambios
  function Sesion(tipo, op) {
    this.tipo = tipo;
    this.op = op;
    this.pausas = 0;
    this.fallo = false;
    this.empezar();
    sesiones.push(this);
  }
  Sesion.prototype.nucleo = function (d) { return JSON.stringify(this.op.nucleo(d || this.op.leer())); };
  // Formulario recién abierto o vaciado: lo que hay ahora es el punto de partida. No toca ningún borrador.
  Sesion.prototype.empezar = function (base) {
    this.id = azar();
    this.marca = null;
    this.ultimo = null;
    this.mayor = null;
    this.tocado = false;
    this.fallo = false;
    this.base = base != null ? base : null;
    if (this.base === null) { try { this.base = this.nucleo(); } catch (e) { this.base = null; } }
    cambio();
  };
  Sesion.prototype.sucio = function (d) {
    try {
      d = d || this.op.leer();
      if (!this.op.hayTrabajo(d)) return false;
      return this.tocado || this.base === null || this.nucleo(d) !== this.base;
    } catch (e) { return true; } // ante la duda, hay algo que proteger
  };
  Sesion.prototype.registro = function (d) {
    return {
      v: 1, id: this.id, tipo: this.tipo, guardado_en: new Date().toISOString(), escritor: ESCRITOR, marca: azar(),
      titulo: String(this.op.titulo(d) || "").trim(), largo: this.op.texto(d).length,
      articleId: String((this.op.articleId && this.op.articleId(d)) || ""), base: this.base, datos: d,
    };
  };
  // Devuelve true si no había nada que proteger o si la copia está hecha y comprobada.
  Sesion.prototype.guardar = function (op) {
    if (this.pausas && !(op && op.forzar)) return true;
    var d;
    try { d = this.op.leer(); } catch (e) { console.error("Borrador: no se ha podido leer el formulario", e); return this.marcarFallo(); }
    if (!this.sucio(d)) return true;
    var huella = JSON.stringify(d);
    var guardado = leer(this.id);
    if (huella === this.ultimo && guardado && guardado.marca === this.marca) return true;
    // Otra pestaña ha escrito en este mismo borrador: se sigue en uno nuevo, sin pisar el suyo.
    if (guardado && guardado.marca !== this.marca) { this.id = azar(); this.mayor = null; }
    var reg = this.registro(d);
    if (this.mayor && this.mayor.largo > MIN_PROTEGER && reg.largo < this.mayor.largo * 0.5) {
      this.copiaAparte(this.mayor, "antes de borrar texto");
      this.mayor = null;
    }
    if (!escribir(reg)) return this.marcarFallo();
    this.fallo = false;
    this.marca = reg.marca;
    this.ultimo = huella;
    if (!this.mayor || reg.largo >= this.mayor.largo) this.mayor = reg;
    if (this.op.alGuardar) this.op.alGuardar(reg);
    return true;
  };
  Sesion.prototype.copiaAparte = function (reg, nota) {
    var copia = Object.assign({}, reg, { id: azar(), marca: azar(), nota: nota || "", guardado_en: new Date().toISOString() });
    var ok = escribir(copia);
    cambio();
    return ok;
  };
  // Copia independiente de lo que hay AHORA, para antes de sustituir el texto (plantilla, versión antigua...).
  Sesion.prototype.fotografiar = function (nota) {
    try {
      var d = this.op.leer();
      if (!this.sucio(d)) return true;
      return this.copiaAparte(this.registro(d), nota);
    } catch (e) { return false; }
  };
  Sesion.prototype.marcarFallo = function () {
    this.fallo = true;
    if (this.op.alFallar) this.op.alFallar();
    if (!falloAvisado) {
      falloAvisado = true;
      try { EOF.toast("Este navegador no deja guardar la copia de seguridad de lo que escribes (sin espacio o modo privado). Guárdalo en la web antes de salir.", "error", 15000); } catch (e) { /* nada */ }
    }
    return false;
  };
  // El servidor ha confirmado el guardado: es el único borrado automático.
  // enviado: nucleo() de lo que se mandó. Si mientras tanto se ha seguido escribiendo, esa parte no está en el
  // servidor: la copia se conserva.
  Sesion.prototype.confirmado = function (enviado) {
    if (enviado != null && this.nucleo() !== enviado) {
      this.tocado = true;
      this.guardar({ forzar: true });
      this.empezar();
      try { EOF.toast("Guardado. Lo que escribiste mientras se guardaba no se ha incluido: lo tienes en «Sin guardar».", "info", 10000); } catch (e) { /* nada */ }
      return;
    }
    var g = leer(this.id);
    if (g && g.marca === this.marca) borrar(this.id);
    this.empezar();
  };
  // El formulario ya se ha rellenado con este borrador: se sigue escribiendo sobre él.
  Sesion.prototype.adoptar = function (reg) {
    var base = this.base;
    if (abiertoEnOtraPestana(reg.id)) { this.empezar(base); } // se trabaja sobre una copia
    else { this.id = reg.id; this.marca = reg.marca; this.ultimo = null; this.mayor = reg; }
    this.tocado = true;
    latir();
    var ok = this.guardar({ forzar: true });
    cambio();
    return ok;
  };
  Sesion.prototype.pausar = function () { this.pausas++; };
  Sesion.prototype.reanudar = function () { this.pausas = Math.max(0, this.pausas - 1); };

  // ---------- Cualquier otro cuadro de texto largo del panel (actas, incidencias, anuncios, notas...) ----------
  // No se sabe rellenar cada formulario, pero sí que no se pierda lo escrito: se guarda el texto y se puede copiar
  // desde «Sin guardar», en Inicio. Se borra solo cuando la web confirma un envío que lo contiene, o a los 3 días.
  var MIN_SUELTO = 80;
  var SIN_COPIA = ["acredPegar", "formInvNombres"]; // listas de personas con DNI o correo: no se dejan en el navegador
  function apuntarSuelto(el) {
    if (!el || el.tagName !== "TEXTAREA" || el.readOnly || SIN_COPIA.indexOf(el.id) !== -1) return;
    var propio = sesiones.some(function (s) { var f = typeof s.op.formulario === "function" ? s.op.formulario() : s.op.formulario; return f && f.contains(el); });
    if (propio) return;
    var t = sueltos.filter(function (x) { return x.el === el; })[0];
    if (!t) sueltos.push(t = { el: el, id: azar() });
    t.pendiente = true;
  }
  function dondeEsta(el) {
    var tab = document.querySelector(".tabs button.activo");
    var rotulo = (el.labels && el.labels[0] && el.labels[0].textContent) || el.getAttribute("aria-label") || el.placeholder || "";
    return [tab && tab.textContent, rotulo].map(function (x) { return String(x || "").replace(/\s+/g, " ").trim().slice(0, 60); }).filter(Boolean).join(" › ");
  }
  function guardarSueltos() {
    sueltos.forEach(function (t) {
      if (!t.pendiente) return;
      var texto = t.el.value.trim();
      if (texto.length < MIN_SUELTO) return; // si se vacía, se queda la última copia larga
      var previo = leer(t.id);
      if (previo && previo.largo > MIN_PROTEGER && texto.length < previo.largo * 0.5) t.id = azar(); // no pisa la larga
      if (escribir({ v: 1, id: t.id, tipo: "texto", guardado_en: new Date().toISOString(), escritor: ESCRITOR, marca: azar(),
        titulo: texto.replace(/\s+/g, " ").slice(0, 70), largo: texto.length, articleId: "", base: null, nota: "",
        datos: { texto: texto, donde: t.el.isConnected ? dondeEsta(t.el) : (previo && previo.datos.donde) || "" } })) t.pendiente = false;
    });
  }
  // Un envío al servidor ha ido bien: se borran las copias de los textos que llevaba dentro.
  function enviado(cuerpo) {
    try {
      listar("texto").forEach(function (r) {
        var va = r.datos.texto.split(/\n+/).map(function (l) { return l.trim(); }).filter(Boolean)
          .every(function (l) { return cuerpo.indexOf(JSON.stringify(l).slice(1, -1)) !== -1; });
        if (!va) return;
        borrar(r.id);
        sueltos.forEach(function (t) { if (t.id === r.id) t.pendiente = false; });
      });
      cambio();
    } catch (e) { /* se queda la copia */ }
  }
  function verTexto(r) {
    var d = document.createElement("dialog");
    d.className = "bs-dialogo";
    d.appendChild(nodo("h3", "bs-titulo", "Texto sin guardar"));
    if (r.datos.donde) d.appendChild(nodo("p", "bs-ayuda", r.datos.donde));
    var ta = nodo("textarea", "bs-area");
    ta.readOnly = true;
    ta.value = r.datos.texto;
    ta.setAttribute("aria-label", "Texto sin guardar");
    d.appendChild(ta);
    var pie = nodo("div", "bs-pie");
    var copiar = nodo("button", "btn-primari bs-btn", "Copiar texto");
    var cerrar = nodo("button", "btn-secundari bs-btn", "Cerrar");
    copiar.type = cerrar.type = "button";
    copiar.addEventListener("click", function () {
      ta.select();
      Promise.resolve().then(function () { return navigator.clipboard.writeText(ta.value); }).catch(function () { return document.execCommand("copy"); })
        .then(function () { copiar.textContent = "Copiado"; });
    });
    cerrar.addEventListener("click", function () { d.close(); });
    d.addEventListener("close", function () { d.remove(); });
    pie.appendChild(copiar); pie.appendChild(cerrar);
    d.appendChild(pie);
    document.body.appendChild(d);
    d.showModal();
    return true;
  }
  tipos.texto = { nombre: "Texto", muestra: function (d) { return { texto: d.donde || "" }; }, restaurar: verTexto, boton: "Ver y copiar" };

  // ---------- Ventanas que se cerraban sin querer ----------
  // 1. Seleccionar texto dentro de una ventana y soltar el ratón fuera contaba como «clic en el fondo» y la cerraba.
  // 2. Un clic en el fondo con algo escrito la cerraba sin avisar. Ahora hace falta usar × o Cancelar.
  var FONDOS = ".modal-overlay, .modal, dialog";
  var pulsadoEn = null;
  var tocadas = new WeakSet();
  var vigiladas = new WeakSet();
  document.addEventListener("pointerdown", function (ev) { pulsadoEn = ev.target; }, true);
  document.addEventListener("input", function (ev) {
    var v = ev.isTrusted && ev.target.closest && ev.target.closest(".modal-overlay");
    if (!v || ev.target.type === "search") return;
    tocadas.add(v);
    if (vigiladas.has(v)) return;
    vigiladas.add(v);
    new MutationObserver(function () { if (!v.classList.contains("abierto")) tocadas.delete(v); }).observe(v, { attributes: true, attributeFilter: ["class"] });
  }, true);
  document.addEventListener("click", function (ev) {
    var el = ev.target;
    if (!ev.isTrusted || !el.matches || !el.matches(FONDOS)) return;
    var arrastre = pulsadoEn && pulsadoEn !== el && el.contains(pulsadoEn);
    var conCambios = el.classList.contains("abierto") && tocadas.has(el);
    if (!arrastre && !conCambios) return;
    ev.stopImmediatePropagation();
    ev.preventDefault();
    if (!arrastre) try { EOF.toast("Tienes algo escrito en esta ventana. Para salir sin guardar, usa × o Cancelar.", "info", 4500); } catch (e) { /* nada */ }
  }, true);

  // ---------- Aviso de conexión ----------
  window.addEventListener("offline", function () {
    guardarTodo();
    try { EOF.toast("Te has quedado sin conexión. Puedes seguir escribiendo: se guarda copia en este navegador.", "error", 8000); } catch (e) { /* nada */ }
  });
  window.addEventListener("online", function () {
    try { EOF.toast("Vuelves a tener conexión. Ya puedes guardar en la web.", "exito", 5000); } catch (e) { /* nada */ }
  });

  // ---------- Cuándo se guarda: al escribir, cada 8 s, al ocultar la pestaña y al salir ----------
  function guardarTodo() {
    var bien = true;
    guardarSueltos();
    sesiones.forEach(function (s) { try { if (!s.guardar()) bien = false; } catch (e) { bien = false; } });
    return bien;
  }
  var espera = null;
  function alCambiar(ev) {
    var el = ev.target;
    sesiones.forEach(function (s) {
      var f = typeof s.op.formulario === "function" ? s.op.formulario() : s.op.formulario;
      if (f && el && f.contains(el)) { if (ev.isTrusted) s.tocado = true; }
    });
    if (ev.isTrusted) apuntarSuelto(el);
    clearTimeout(espera);
    espera = setTimeout(guardarTodo, 700);
  }
  document.addEventListener("input", alCambiar, true);
  document.addEventListener("change", alCambiar, true);
  setInterval(function () { guardarTodo(); latir(); }, 8000);
  document.addEventListener("visibilitychange", function () { if (document.hidden) guardarTodo(); else { latir(); cambio(); } });
  window.addEventListener("pagehide", function () { guardarTodo(); callar(); });
  window.addEventListener("pageshow", latir);
  window.addEventListener("beforeunload", function (ev) {
    guardarTodo();
    // Con la copia hecha no se molesta. Si NO se ha podido hacer, el navegador pregunta antes de salir.
    if (sesiones.some(function (s) { return s.fallo && s.sucio(); })) { ev.preventDefault(); ev.returnValue = ""; }
  });

  // ---------- Lista «Sin guardar» ----------
  function hace(iso) {
    var m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
    if (m < 1) return "ahora mismo";
    if (m < 60) return "hace " + m + " min";
    if (m < 60 * 24) return "hace " + Math.round(m / 60) + " h";
    return new Date(iso).toLocaleDateString("es-ES", { day: "numeric", month: "short" });
  }
  function nodo(etiqueta, clase, texto) {
    var n = document.createElement(etiqueta);
    if (clase) n.className = clase;
    if (texto != null) n.textContent = texto;
    return n;
  }
  // El título se calcula al enseñarlo: así las frases de la plantilla («Escribe aquí la entradilla...») no pasan por titular.
  function tituloDe(r) {
    var t = r.titulo;
    try { if (tipos[r.tipo] && tipos[r.tipo].titulo) t = tipos[r.tipo].titulo(r.datos); } catch (e) { /* el que se guardó */ }
    return t || ((tipos[r.tipo] && tipos[r.tipo].nombre) || "Copia") + " sin título";
  }
  function descripcion(r) {
    var partes = [(tipos[r.tipo] && tipos[r.tipo].nombre) || r.tipo, "guardado " + hace(r.guardado_en)];
    if (r.largo) partes.push(r.largo.toLocaleString("es-ES") + " caracteres");
    if (r.articleId) partes.push("cambios sobre una ya creada");
    if (r.nota) partes.push("copia " + r.nota);
    if (r.tipo === "texto" && r.datos.donde) partes.push(r.datos.donde);
    if (abiertoEnOtraPestana(r.id)) partes.push("abierto en otra pestaña");
    return partes.join(" · ");
  }
  function pintar(aviso) {
    var lista = pendientes().filter(function (r) { return aviso.tipos.indexOf(r.tipo) !== -1 && tipos[r.tipo]; });
    var firma = JSON.stringify(lista.map(function (r) { return r.marca + descripcion(r); })) + aviso.todas;
    if (firma === aviso.firma) return;
    aviso.firma = firma;
    aviso.el.textContent = "";
    aviso.el.hidden = !lista.length;
    if (!lista.length) return;
    var cab = nodo("div", "bs-cab");
    var ico = nodo("span", "bs-ico");
    ico.setAttribute("aria-hidden", "true");
    ico.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z"/><path d="m13.5 6.5 4 4"/></svg>';
    var cabTxt = nodo("div", "bs-cab-texto");
    cab.appendChild(ico); cab.appendChild(cabTxt);
    aviso.el.appendChild(cab);
    cabTxt.appendChild(nodo("h3", "bs-titulo", lista.length === 1 ? "Tienes algo sin guardar" : "Tienes " + lista.length + " cosas sin guardar"));
    cabTxt.appendChild(nodo("p", "bs-ayuda", (lista.length === 1 ? "Está a salvo en este navegador hasta que lo publiques o lo descartes." : "Están a salvo en este navegador hasta que las publiques o las descartes.")
      + (lista.some(function (r) { return r.tipo === "texto"; }) ? " Los textos sueltos se guardan 3 días." : "")));
    var ul = nodo("ul", "bs-lista");
    (aviso.todas ? lista : lista.slice(0, 3)).forEach(function (r) {
      var li = nodo("li", "bs-item");
      var txt = nodo("div", "bs-texto");
      txt.appendChild(nodo("strong", "", tituloDe(r)));
      txt.appendChild(nodo("small", "", descripcion(r)));
      var rec = nodo("button", "btn-primari bs-btn", (tipos[r.tipo] && tipos[r.tipo].boton) || "Recuperar");
      rec.type = "button";
      rec.addEventListener("click", function () { rec.disabled = true; recuperar(r.id).then(function () { rec.disabled = false; }); });
      var des = nodo("button", "btn-secundari bs-btn", "Descartar");
      des.type = "button";
      des.addEventListener("click", function () { descartar(r.id); });
      li.appendChild(txt); li.appendChild(rec); li.appendChild(des);
      ul.appendChild(li);
    });
    aviso.el.appendChild(ul);
    if (lista.length > 3) {
      var mas = nodo("button", "bs-mas", aviso.todas ? "Ver menos" : "Ver las " + lista.length);
      mas.type = "button";
      mas.addEventListener("click", function () { aviso.todas = !aviso.todas; pintar(aviso); });
      aviso.el.appendChild(mas);
    }
  }
  var pendientePintar = false;
  function cambio() {
    if (pendientePintar) return;
    pendientePintar = true;
    setTimeout(function () { pendientePintar = false; avisos.forEach(pintar); }, 0);
  }
  function montarAviso(ancla, listaTipos, op) {
    if (!ancla) return;
    var el = nodo("section", "bs-aviso" + (op && op.clase ? " " + op.clase : ""));
    el.setAttribute("aria-label", "Sin guardar");
    el.hidden = true;
    ancla.insertAdjacentElement(op && op.antes ? "beforebegin" : "afterend", el);
    // El Resumen se vuelve a pintar entero: cada vez, la lista se coloca de nuevo en su sitio (debajo de los accesos).
    if (op && op.dentroDe) document.addEventListener("eof:inicio-montado", function () {
      var sitio = document.querySelector(op.dentroDe);
      if (sitio) sitio.insertAdjacentElement("afterend", el);
    });
    avisos.push({ el: el, tipos: listaTipos, todas: false, firma: null });
    cambio();
  }
  window.addEventListener("storage", function (ev) { if (!ev.key || ev.key.indexOf(PREFIJO) === 0) cambio(); });
  setInterval(cambio, 30000);

  // ---------- Aviso al entrar en el panel ----------
  // Usa la ventana de EOF.confirmar (cola con otros avisos, Escape, foco) y le pone dentro lo que se dejó a medias.
  // Devuelve { id } con lo elegido. Si se aparta o se cierra, no hay nada más que hacer: la copia sigue en el Resumen.
  var MAX_ENTRADA = 4;
  // Van aquí y no en un .css aparte para que la ventana y sus estilos lleguen siempre juntos.
  var CSS_ENTRADA = `
html body .eof-modal-caja.bs-entrada{display:flex;flex-direction:column;max-width:540px;overflow:hidden;padding:26px 28px 24px;border-radius:14px;text-align:left;}
html body .eof-modal-caja.bs-entrada::before,html body .eof-modal-caja.bs-entrada .eof-modal-icono{display:none;}
html body .eof-modal-caja.bs-entrada .eof-modal-mensaje{margin:0 0 16px;font:700 1.35rem/1.25 var(--font-text);color:var(--marino-texto,var(--texto));}
.bs-entrada-lista{display:grid;gap:10px;min-height:0;margin:0 -6px;padding:3px 6px;overflow-y:auto;overscroll-behavior:contain;}
.bs-ficha{display:flex;flex:1;gap:16px;min-width:0;align-items:flex-start;}
.bs-entrada-lista>.bs-ficha{padding:16px;border:1px solid var(--borde);border-radius:10px;background:var(--fondo-alt,var(--fondo));}
.bs-ficha-foto{flex:none;width:120px;aspect-ratio:4/3;object-fit:cover;border-radius:7px;background:var(--gris-claro);}
.bs-ficha-texto{display:grid;gap:5px;flex:1;min-width:0;}
.bs-ficha strong{font:700 1.15rem/1.3 var(--font-headline);overflow-wrap:anywhere;color:var(--marino-texto,var(--texto));}
.bs-ficha-extracto{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;font:400 .95rem/1.5 var(--font-body);overflow-wrap:anywhere;color:var(--texto);}
.bs-ficha small{font-size:.86rem;line-height:1.4;color:var(--texto-suave);}
.bs-opcion{display:flex;align-items:flex-start;gap:14px;padding:14px;border:1px solid var(--borde);border-radius:10px;cursor:pointer;}
.bs-opcion:hover{border-color:var(--texto-suave);}
.bs-opcion:has(input:checked){border-color:var(--rojo);box-shadow:inset 0 0 0 1px var(--rojo);}
.bs-opcion:has(input:focus-visible){outline:3px solid var(--celeste);outline-offset:2px;}
.bs-opcion input{flex:none;width:20px;height:20px;margin:2px 0 0;accent-color:var(--rojo);}
.bs-opcion .bs-ficha-foto{width:76px;}
.bs-opcion strong{font-size:1.04rem;}
.bs-opcion .bs-ficha-extracto{-webkit-line-clamp:1;}
html body .eof-modal-caja.bs-entrada .eof-btn-peligro{flex:1;border:0;background:var(--rojo);color:#fff;}
html body .eof-modal-caja.bs-entrada .eof-btn-peligro:hover{background:var(--rojo-oscuro);}
html body .eof-modal-caja.bs-entrada .eof-btn:focus-visible{outline:3px solid var(--celeste);outline-offset:2px;}
html body .eof-modal-caja.bs-borrar{max-width:500px;}
.bs-entrada-nota{flex:none;margin:14px 0 20px;font-size:.92rem;line-height:1.5;color:var(--texto-suave);}
html body .eof-modal-caja.bs-entrada .eof-btn{min-height:50px;padding:0 18px;border-radius:10px;box-shadow:none;font:700 1rem/1 var(--font-text);letter-spacing:0;text-transform:none;}
html body .eof-modal-caja.bs-entrada .eof-btn-secundario{border:1px solid var(--borde);background:transparent;color:var(--texto);}
html body .eof-modal-caja.bs-entrada .eof-btn-secundario:hover{border-color:var(--texto-suave);}
html body .eof-modal-caja.bs-entrada .eof-btn-primario{flex:1.6;background:var(--rojo);color:#fff;}
html body .eof-modal-caja.bs-entrada .eof-btn-primario:hover{background:var(--rojo-oscuro);}
@media (max-width:480px){
  html body .eof-modal-caja.bs-entrada{padding:22px 18px 18px;}
  html body .eof-modal-caja.bs-entrada .eof-btn{flex:none!important;width:100%;}
  .bs-entrada-lista>.bs-ficha{flex-direction:column;}
  .bs-entrada-lista>.bs-ficha .bs-ficha-foto{width:100%;aspect-ratio:16/9;}
}
html body .eof-modal-caja.bs-entrada .bs-entrada-fallo{flex:none;margin:0 0 14px;padding:11px 14px;border-radius:8px;background:color-mix(in srgb,#f5b301 20%,var(--tarjeta));font-size:.94rem;line-height:1.45;color:var(--texto);}
`;
  function ponerCssVentana() {
    if (document.getElementById("bsEntradaCss")) return;
    var st = nodo("style", "", CSS_ENTRADA);
    st.id = "bsEntradaCss";
    document.head.appendChild(st);
  }
  // Pregunta antes de borrar algo, enseñando qué es: foto, titular y cuándo. Devuelve true si se confirma.
  // op: { pregunta, foto, titulo, texto, detalle, nota, si, no }
  function confirmarBorrado(op) {
    ponerCssVentana();
    var p = EOF.confirmar(op.pregunta, { textoConfirmar: op.si, textoCancelar: op.no, peligroso: true });
    var cajas = document.querySelectorAll(".eof-modal-confirmar"), caja = cajas[cajas.length - 1];
    if (caja) {
      caja.classList.add("bs-entrada", "bs-borrar");
      var cuerpo = nodo("div", "bs-entrada-lista");
      cuerpo.appendChild(ficha(op.foto, op.titulo, op.texto, op.detalle));
      caja.querySelector(".eof-modal-mensaje").insertAdjacentElement("afterend", cuerpo);
      cuerpo.insertAdjacentElement("afterend", nodo("p", "bs-entrada-nota", op.nota));
      // Lo primero que recibe el foco es «conservar»: un Intro de más no borra nada.
      setTimeout(function () { var b = caja.querySelector(".eof-btn-secundario"); if (b) b.focus(); }, 80);
    }
    return p;
  }
  function detalleDe(r) {
    return ((tipos[r.tipo] && tipos[r.tipo].nombre) || r.tipo) + ", " + hace(r.guardado_en) + (r.articleId ? ", ya estaba creada" : "");
  }
  function muestraDe(r) {
    try { return (tipos[r.tipo] && tipos[r.tipo].muestra && tipos[r.tipo].muestra(r.datos)) || {}; } catch (e) { return {}; }
  }
  function fichaEntrada(r) { var m = muestraDe(r); return ficha(m.foto, tituloDe(r), m.texto, detalleDe(r)); }
  function ficha(foto, titulo, texto, detalle) {
    var m = { foto: foto, texto: texto };
    var f = nodo("span", "bs-ficha");
    if (m.foto) {
      var img = nodo("img", "bs-ficha-foto");
      img.alt = "";
      img.addEventListener("error", function () { img.remove(); });
      img.src = m.foto;
      f.appendChild(img);
    }
    var t = nodo("span", "bs-ficha-texto");
    t.appendChild(nodo("strong", "", titulo));
    if (m.texto) t.appendChild(nodo("span", "bs-ficha-extracto", String(m.texto).slice(0, 220)));
    if (detalle) t.appendChild(nodo("small", "", detalle));
    f.appendChild(t);
    return f;
  }
  // La ventana interrumpe, así que sale poco. Lo demás se ve en el Resumen, en «sin guardar», y nunca se borra:
  //   - solo por noticias, comunicados o podcasts con texto de verdad y de los últimos 3 días;
  //   - una vez por copia (otra si después se siguió escribiendo en ella) y como mucho una ventana al día,
  //     da igual cómo se cierre o cuántas veces se entre.
  var DIA_MS = 24 * 3600 * 1000;
  var AVISO_TIPOS = ["noticia", "rapida", "comunicado", "podcast"];
  var AVISO_MIN_LARGO = 120;
  function paraAvisar(lista) {
    var k = "eof_bs_avisado:" + usuario(), m = null, ahora = Date.now();
    try { m = JSON.parse(localStorage.getItem(k) || "null"); } catch (e) { /* como si no se hubiera avisado */ }
    var ids = (m && m.ids) || {};
    if (m && ahora - m.t < DIA_MS) return [];
    var l = lista.filter(function (r) {
      var escrita = new Date(r.guardado_en).getTime();
      return AVISO_TIPOS.indexOf(r.tipo) !== -1 && r.largo >= AVISO_MIN_LARGO && ahora - escrita < 3 * DIA_MS && !(ids[r.id] >= escrita);
    });
    if (!l.length) return l;
    var nuevos = {};
    Object.keys(ids).forEach(function (id) { if (ahora - ids[id] < 7 * DIA_MS) nuevos[id] = ids[id]; });
    l.forEach(function (r) { nuevos[r.id] = ahora; });
    try { localStorage.setItem(k, JSON.stringify({ t: ahora, ids: nuevos })); } catch (e) { return []; } // sin memoria saldría siempre
    return l;
  }
  function preguntarAlEntrar(lista, haFallado) {
    // Sin respuesta pendiente a propósito: quien llama (admin.js) enseñaría otro aviso al recibirla.
    var callado = new Promise(function () {});
    if (!haFallado) lista = paraAvisar(lista);
    if (!lista.length) return callado;
    ponerCssVentana();
    var elegido = lista[0].id;
    var uno = lista.length === 1;
    var pregunta = EOF.confirmar(uno ? "Dejaste esto sin guardar" : "Dejaste " + lista.length + " cosas sin guardar", { textoConfirmar: "Recuperar", textoCancelar: "Ahora no" });
    var cajas = document.querySelectorAll(".eof-modal-confirmar");
    var caja = cajas[cajas.length - 1];
    if (caja) {
      caja.classList.add("bs-entrada");
      if (haFallado) caja.querySelector(".eof-modal-mensaje").insertAdjacentElement("afterend", nodo("p", "bs-entrada-fallo", "La última vez no se ha podido recuperar. La copia sigue intacta: prueba otra vez."));
      var cuerpo = nodo("div", "bs-entrada-lista");
      if (uno) cuerpo.appendChild(fichaEntrada(lista[0]));
      else {
        cuerpo.setAttribute("role", "radiogroup");
        cuerpo.setAttribute("aria-label", "Cuál quieres recuperar");
        lista.slice(0, MAX_ENTRADA).forEach(function (r, i) {
          var l = nodo("label", "bs-opcion");
          var radio = nodo("input");
          radio.type = "radio"; radio.name = "bsEntrada"; radio.checked = !i;
          radio.addEventListener("change", function () { elegido = r.id; });
          l.appendChild(radio); l.appendChild(fichaEntrada(r));
          cuerpo.appendChild(l);
        });
      }
      var sobran = lista.length - MAX_ENTRADA;
      (caja.querySelector(".bs-entrada-fallo") || caja.querySelector(".eof-modal-mensaje")).insertAdjacentElement("afterend", cuerpo);
      cuerpo.insertAdjacentElement("afterend", nodo("p", "bs-entrada-nota", (sobran > 0 ? "Hay " + sobran + " más en el Resumen. " : "")
        + "Si ahora no te viene bien, no se borra: te espera en el Resumen."));
    }
    return pregunta.then(function (si) { return si ? { id: elegido } : callado; });
  }

  var recuperando = false;
  function recuperar(id) {
    var r = leer(id);
    if (!r || !tipos[r.tipo] || recuperando) return Promise.resolve(false);
    // Recuperar sustituye lo que haya en el formulario: si eso no se puede copiar antes, no se sigue.
    if (!guardarTodo()) {
      try { EOF.toast("No hay espacio en el navegador para copiar lo que tienes abierto. Guárdalo antes de recuperar otra cosa.", "error", 10000); } catch (e) { /* nada */ }
      return Promise.resolve(false);
    }
    recuperando = true;
    return Promise.resolve().then(function () { return tipos[r.tipo].restaurar(r); }).catch(function (e) {
      console.error("No se ha podido recuperar el borrador:", e);
      try { EOF.toast("No se ha podido recuperar ahora. La copia sigue guardada: inténtalo de nuevo.", "error", 9000); } catch (e2) { /* nada */ }
      return false;
    }).then(function (ok) { recuperando = false; cambio(); return ok; });
  }
  function descartar(id) {
    var r = leer(id);
    if (!r) { cambio(); return Promise.resolve(); }
    var m = muestraDe(r);
    return confirmarBorrado({ pregunta: "¿Descartar lo que tenías a medias?", foto: m.foto, titulo: tituloDe(r), texto: m.texto, detalle: detalleDe(r),
      nota: "Esta copia se borra de tu navegador y no se puede recuperar." + (r.articleId ? " La noticia que ya está en la web no se toca." : ""), si: "Descartar", no: "Conservar" })
      .then(function (ok) { if (ok) borrar(id); cambio(); });
  }

  // ---------- Volver directamente a lo que se estaba escribiendo cuando la sesión se cerró SOLA ----------
  // (inactividad, caducada, cerrada desde otro sitio). Al cerrarla uno mismo no se marca: ahí se pregunta.
  var VUELTA_MS = 24 * 3600 * 1000;
  function claveVuelta() { return "eof_bsvuelta:" + usuario(); }
  function marcarVuelta() {
    guardarTodo();
    var s = sesiones.filter(function (x) {
      var f = typeof x.op.formulario === "function" ? x.op.formulario() : x.op.formulario;
      return f && f.offsetParent !== null && x.sucio() && leer(x.id); // solo el formulario que está a la vista
    })[0];
    if (s) try { localStorage.setItem(claveVuelta(), JSON.stringify({ t: Date.now(), id: s.id })); } catch (e) { /* se preguntará al entrar */ }
  }
  // Id de la copia a la que hay que volver, o "" (la marca se usa una sola vez).
  function recogerVuelta() {
    try {
      var m = JSON.parse(localStorage.getItem(claveVuelta()) || "null");
      localStorage.removeItem(claveVuelta());
      return m && Date.now() - m.t < VUELTA_MS && leer(m.id) ? m.id : "";
    } catch (e) { return ""; }
  }

  // Pasa un borrador del sistema antiguo (hueco único) a este. El viejo solo se borra si el nuevo está escrito.
  function importar(claveVieja, tipo, convertir) {
    try {
      var bruto = localStorage.getItem(claveVieja);
      if (!bruto) return;
      var viejo = JSON.parse(bruto);
      var c = viejo && convertir(viejo);
      if (!c) return;
      var ok = escribir({
        v: 1, id: azar(), tipo: tipo, guardado_en: viejo.guardado_en || new Date().toISOString(), escritor: "", marca: azar(),
        titulo: c.titulo || "", largo: c.largo || 0, articleId: String(c.articleId || ""), base: null, datos: c.datos,
      });
      if (ok) { localStorage.removeItem(claveVieja); cambio(); }
    } catch (e) { /* se deja como estaba */ }
  }

  limpiarViejos();
  window.EOFBorradores = {
    crearSesion: function (tipo, op) { return new Sesion(tipo, op); },
    registrarTipo: function (tipo, op) { tipos[tipo] = op; cambio(); },
    preguntarAlEntrar: preguntarAlEntrar, confirmarBorrado: confirmarBorrado, olvidarPestanasCerradas: olvidarPestanasCerradas, montarAviso: montarAviso, listar: listar, pendientes: pendientes, recuperar: recuperar,
    abiertoEnOtraPestana: abiertoEnOtraPestana, guardarTodo: guardarTodo, importar: importar, refrescar: cambio,
    enviado: enviado, marcarVuelta: marcarVuelta, recogerVuelta: recogerVuelta,
  };
})();
