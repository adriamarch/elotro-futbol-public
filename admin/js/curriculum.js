// ---------- Currículum con ElOtroFutbol (solo redactores de Nivel 4) ----------
// Cada persona diseña su currículum desde el panel: se rellena con sus datos de ElOtroFutbol
// (nivel, antigüedad, publicaciones, lecturas, insignias, publicaciones más leídas), se edita con vista
// previa en vivo, cuatro plantillas, colores, foto, experiencia, formación, cursos, proyectos, habilidades con
// nivel e idiomas, y se descarga en PDF (A4) con el diálogo de impresión del navegador.
// Solo frontend: lee /api/me/estadisticas y guarda el borrador en este navegador (localStorage, por usuario);
// «Guardar copia» / «Abrir copia» (archivo .json) permiten llevarlo a otro dispositivo.
// Además, una copia (diseño + hoja maquetada) se envía a PUT /api/me/curriculum: si la cuenta se elimina, el Worker
// se la manda por correo adjunta a la despedida; y si se abre desde un navegador sin borrador, se recupera de ahí.
// Depende de globales de admin.js: USER, apiFetch y, opcionalmente, nivelUsuarioConectado.
(function () {
  "use strict";
  if (typeof USER === "undefined" || !USER) return;
  const panel = document.getElementById("panel-curriculum");
  const tab = document.getElementById("tabCurriculum");
  if (!panel) return;

  const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const num = (n) => Number(n || 0).toLocaleString("es-ES");
  const nivel = () => (typeof nivelUsuarioConectado === "function" ? nivelUsuarioConectado() : (USER.rol === "admin" ? 4 : (USER.nivel || 1)));
  // Solo lo ven los redactores de Nivel 4 o superior: los Responsables/admins (por encima del Nivel 4) también.
  // Los redactores de niveles 1-3 y los fotógrafos no ven ni la pestaña ni el menú lateral.
  const INCLUIR_RESPONSABLES = true;
  const permitido = () => (USER.rol === "redactor" && nivel() >= 4) || (INCLUIR_RESPONSABLES && USER.rol === "admin");
  const LOGO = "/img/logo.png"; // logo blanco con transparencia: se tiñe con CSS (máscara) del color de cada plantilla
  const CLAVE = "eof_curriculum_" + (USER.id || USER.username || "yo");
  const ACENTOS = ["#0b2a5b", "#1d6fd8", "#0f8b6d", "#c0392b", "#7b3fc4", "#222222"];
  const PLANTILLAS = [
    { id: "marino", nombre: "Cabecera" },
    { id: "lateral", nombre: "Lateral" },
    { id: "minimal", nombre: "Elegante" },
    { id: "ejecutivo", nombre: "Ejecutivo" },
  ];
  const DENS = [["normal", "Normal"], ["compacta", "Compacta"], ["muy", "Muy compacta"]];
  const SECCIONES = {
    perfil: "Perfil", experiencia: "Experiencia", destacadas: "Publicaciones destacadas", formacion: "Formación",
    cursos: "Cursos y certificaciones", proyectos: "Proyectos", extra: "Información adicional",
  };
  const ORDEN = Object.keys(SECCIONES);
  const SUG_EXP = ["Crónicas de partido", "Cobertura en directo", "Entrevistas a jugadores y técnicos", "Redacción de previas y análisis", "Gestión de redes sociales", "Fotografía deportiva", "Edición de vídeo", "Coordinación de colaboradores"];
  const SUG_HAB = ["Redacción periodística", "Entrevistas", "Crónica deportiva", "Fotografía deportiva", "Edición de vídeo", "Premiere Pro", "Photoshop", "Redes sociales", "SEO", "Locución", "Estadística de fútbol"];

  function mostrarTab() {
    if (tab) tab.style.display = permitido() ? "" : "none";
    if (!permitido() && panel.classList.contains("activo")) { const t = document.querySelector('.tabs button[data-tab="inicio"]'); if (t) t.click(); }
  }
  mostrarTab();
  [1500, 4000, 9000].forEach((ms) => setTimeout(mostrarTab, ms));
  setInterval(mostrarTab, 30000);

  // ---------- Estado ----------
  const vacio = () => ({
    v: 2, plantilla: "marino", acento: ACENTOS[0], densidad: "normal", foto: "", mostrarFoto: true,
    nombre: USER.nombre || "", titular: "Periodista deportivo", email: USER.email || "", telefono: "", ciudad: "", web: "", linkedin: "",
    perfil: "", experiencia: [], formacion: [], cursos: [], proyectos: [], habilidades: [], idiomas: [], extra: "",
    mostrarEOF: true, mostrarLogo: true, eofTexto: "", eofHasta: "", recomTexto: "", mostrarRecom: true, mostrarLogros: true, mostrarTop: true, orden: ORDEN.slice(), ocultas: [],
  });
  function migrar(g) {
    const o = { ...vacio(), ...(g && typeof g === "object" ? g : {}) };
    if (typeof o.habilidades === "string") o.habilidades = o.habilidades.split(/[,\n]/).map((x) => x.trim()).filter(Boolean).map((n) => ({ nombre: n, nivel: 0 }));
    ["experiencia", "formacion", "cursos", "proyectos", "idiomas", "habilidades", "ocultas"].forEach((k) => { if (!Array.isArray(o[k])) o[k] = []; });
    if (!Array.isArray(o.orden)) o.orden = ORDEN.slice();
    o.orden = o.orden.filter((k) => ORDEN.includes(k));
    ORDEN.forEach((k) => { if (!o.orden.includes(k)) o.orden.push(k); });
    if (!PLANTILLAS.some((p) => p.id === o.plantilla)) o.plantilla = "marino";
    if (!DENS.some((d) => d[0] === o.densidad)) o.densidad = "normal";
    return o;
  }
  let cv = vacio();
  let datos = null;       // /api/me/estadisticas
  let iniciado = false;
  let guardarT = null;
  let vista = "editar";   // en móvil/tablet: "editar" o "previa" (en escritorio se ven las dos a la vez)
  const abiertas = { diseno: true, personales: true, experiencia: true, formacion: false, cursos: false, proyectos: false, habilidades: false, orden: false };

  function cargarLocal() {
    try { cv = migrar(JSON.parse(localStorage.getItem(CLAVE) || "null")); } catch { cv = vacio(); }
  }
  function guardarLocal() {
    clearTimeout(guardarT);
    guardarT = setTimeout(() => {
      try { localStorage.setItem(CLAVE, JSON.stringify(cv)); setEstado("Guardado en este navegador"); }
      catch { setEstado("No se pudo guardar (la foto pesa demasiado)"); }
      programarSubida();
    }, 350);
  }
  // Copia en el servidor (ver cabecera). Con calma (3 s tras el último cambio) y solo si algo ha cambiado.
  // Si falla (sin conexión, foto demasiado pesada) no molesta: se reintenta con el siguiente cambio.
  // La hoja que se guarda en el servidor lleva un marcador en lugar de «Actualidad»: el Worker lo cambia por el año
  // de la baja al eliminar la cuenta, y el currículum sale en pasado («2024 – 2026») en vez de «sigue en el medio».
  // Si la persona ya indicó su fecha de salida, se respeta tal cual. Mantener igual que CURRICULUM_MARCA_SALIDA (Worker).
  const MARCA_SALIDA = "§§FIN-EOF§§";
  function htmlHojaParaServidor() {
    if (haSalido()) return htmlHoja();
    const previo = cv.eofHasta;
    cv.eofHasta = MARCA_SALIDA;
    try { return htmlHoja(); } finally { cv.eofHasta = previo; }
  }
  let subidaT = null, ultimaSubida = "";
  // true = no se ha podido leer la copia de la cuenta. Mientras tanto NO se sube nada: en un ordenador nuevo, el
  // currículum vacío borraba el bueno en cuanto fallaba esa lectura.
  let copiaSinLeer = false;
  async function leerCopiaCuenta() {
    const r = await apiFetch("/api/me/curriculum");
    if (!r || !("curriculum" in r)) throw new Error("respuesta incompleta");
    copiaSinLeer = false;
    return r.curriculum;
  }
  async function subirServidor() {
    if (!iniciado) return;
    if (copiaSinLeer) {
      try {
        if (await leerCopiaCuenta()) { copiaSinLeer = true; setEstado("Tienes un currículum guardado en tu cuenta. Recarga la página para verlo: hasta entonces no se sustituye."); return; }
      } catch { copiaSinLeer = true; return; }
    }
    let cuerpo;
    try { cuerpo = JSON.stringify({ curriculum: cv, html: htmlHojaParaServidor() }); } catch { return; }
    if (cuerpo === ultimaSubida) return;
    try { await apiFetch("/api/me/curriculum", { method: "PUT", body: cuerpo }); ultimaSubida = cuerpo; }
    catch { /* se reintenta en el siguiente cambio */ }
  }
  function programarSubida() { clearTimeout(subidaT); subidaT = setTimeout(subirServidor, 3000); }
  function setEstado(t) { const e = document.getElementById("cvEstado"); if (e) e.textContent = t; }

  // ---------- Datos de ElOtroFutbol ----------
  const etiquetaRol = () => (USER.rol === "admin" ? "Responsable de la redacción" : `Redactor · Nivel ${nivel()}${nivel() >= 4 ? " (Experto)" : ""}`);
  const etiquetaCorta = () => (USER.rol === "admin" ? "Responsable de redacción" : `Redactor · Nivel ${nivel()}`);
  const logoHTML = (extra) => `<span class="cv-logo${extra ? " " + extra : ""}" role="img" aria-label="ElOtroFutbol"></span>`;
  function desdeAnio() { const a = datos && datos.usuario && datos.usuario.alta; return a ? String(a).slice(0, 4) : ""; }
  // La banda «Recomendación de ElOtroFutbol» es un respaldo del medio: solo aparece si la persona se la ha ganado.
  // Los Responsables (admin) siempre cumplen. Ajusta estos mínimos si cambian los criterios del medio.
  const REC_MIN_DIAS = 90, REC_MIN_PUBLICACIONES = 5;
  function recomRequisitos() {
    if (USER.rol === "admin") return { ok: true };
    if (!datos) return { ok: false, motivo: "" };
    const t = datos.totales || {}, alta = datos.usuario && datos.usuario.alta;
    const dias = alta && !isNaN(new Date(alta)) ? Math.floor((Date.now() - new Date(alta).getTime()) / 864e5) : 0;
    const faltan = [];
    if (dias < REC_MIN_DIAS) faltan.push(`al menos ${REC_MIN_DIAS} días en el medio`);
    if ((t.publicaciones || 0) < REC_MIN_PUBLICACIONES) faltan.push(`${REC_MIN_PUBLICACIONES} publicaciones`);
    return faltan.length ? { ok: false, motivo: `La recomendación se incluye cuando se cumple lo mínimo para respaldarla: ${faltan.join(" y ")}. Todavía no aparece en tu currículum.` } : { ok: true };
  }
  const recomVisible = () => cv.mostrarRecom && recomRequisitos().ok;
  const haSalido = () => !!(cv.eofHasta || "").trim();
  function logros() {
    if (!datos || !datos.totales) return [];
    const t = datos.totales, l = [];
    if (t.publicaciones) l.push([num(t.publicaciones), t.publicaciones === 1 ? "publicación" : "publicaciones"]);
    if (t.visitas) l.push([num(t.visitas), "lecturas"]);
    if (t.contenido && t.contenido.fotos) l.push([num(t.contenido.fotos), "fotos subidas"]);
    if (t.contenido && t.contenido.videos) l.push([num(t.contenido.videos), "vídeos"]);
    if (t.resultados_creados) l.push([num(t.resultados_creados), "partidos cubiertos"]);
    return l.slice(0, 6);
  }
  const insigniasGanadas = () => ((datos && datos.insignias) || []).filter((i) => i.conseguida).slice(0, 8);
  const topPublicaciones = () => ((datos && datos.top_articulos) || []).filter((a) => a.titulo).slice(0, 4);
  function textoEOFAuto() {
    const t = datos && datos.totales;
    const partes = [];
    if (t && t.publicaciones) partes.push(`${num(t.publicaciones)} publicaciones${t.visitas ? ` con ${num(t.visitas)} lecturas` : ""}`);
    if (t && t.resultados_creados) partes.push(`cobertura de ${num(t.resultados_creados)} partidos`);
    return partes.length ? `- Redacción y cobertura de fútbol: ${partes.join(", ")}.\n- Trabajo en equipo con periodistas y fotógrafos en un medio digital.` : "- Redacción y cobertura de fútbol en un medio digital.";
  }

  // Recomendación de ElOtroFutbol: si alguien lee este currículum es porque la persona ha pasado mucho
  // tiempo en el medio, se lo ha currado y ha ganado experiencia. Texto automático editable.
  function textoRecomAuto() {
    const t = datos && datos.totales, desde = desdeAnio();
    const nombre = (cv.nombre || "").trim() || "Este periodista";
    const anios = desde ? new Date().getFullYear() - Number(desde) : 0;
    const tiempo = anios >= 1 ? `${anios === 1 ? "más de un año" : `${anios} años`} de trayectoria` : "una trayectoria continuada";
    const cifras = [];
    if (t && t.publicaciones) cifras.push(`${num(t.publicaciones)} publicaciones`);
    if (t && t.visitas) cifras.push(`${num(t.visitas)} lecturas`);
    if (t && t.resultados_creados) cifras.push(`${num(t.resultados_creados)} partidos cubiertos`);
    const hasta = (cv.eofHasta || "").trim(), rol = nivel() >= 4 || USER.rol === "admin";
    const actividad = cifras.length ? `Su actividad en el medio (${cifras.join(", ")})` : "Su actividad en el medio";
    const cierre = "al que recomendamos con plena confianza para cualquier proyecto editorial.";
    if (hasta) {
      const rango = desde ? `entre ${desde} y ${hasta}` : `hasta ${hasta}`;
      const p1 = `${nombre} formó parte de la redacción de ElOtroFutbol, medio digital de fútbol no profesional, ${rango}. Durante ese tiempo desempeñó su labor con rigor y constancia, adquiriendo experiencia real en crónica, cobertura de partidos y trabajo en equipo dentro de una redacción en activo.`;
      const p2 = `${actividad} reflejó compromiso y regularidad${rol ? ", y le llevó a asumir responsabilidades de mayor nivel dentro del equipo" : ""}. Es un perfil fiable, responsable y con criterio periodístico, ${cierre}`;
      return `${p1}\n${p2}`;
    }
    const p1 = `${nombre} forma parte de la redacción de ElOtroFutbol, medio digital de fútbol no profesional, con ${tiempo}. Durante este tiempo ha desempeñado su labor con rigor y constancia, adquiriendo experiencia real en crónica, cobertura de partidos y trabajo en equipo dentro de una redacción en activo.`;
    const p2 = `${actividad} refleja compromiso y regularidad${rol ? ", y le ha llevado a asumir responsabilidades de mayor nivel dentro del equipo" : ""}. Es un perfil fiable, responsable y con criterio periodístico, ${cierre}`;
    return `${p1}\n${p2}`;
  }

  // ---------- Vista previa ----------
  const linea = (x) => /^[-•*]\s*/.test(x);
  function bullets(texto) {
    const lineas = String(texto || "").split("\n").map((x) => x.trim()).filter(Boolean);
    if (!lineas.length) return "";
    const out = []; let lis = [];
    const cerrar = () => { if (lis.length) { out.push(`<ul>${lis.join("")}</ul>`); lis = []; } };
    lineas.forEach((x) => { if (linea(x)) lis.push(`<li>${esc(x.replace(/^[-•*]\s*/, ""))}</li>`); else { cerrar(); out.push(`<p>${esc(x)}</p>`); } });
    cerrar();
    return out.join("");
  }
  const periodo = (e) => [e.desde, e.actual ? "Actualidad" : e.hasta].filter(Boolean).join(" – ");
  const sec = (tit, cuerpo) => (cuerpo ? `<section class="cv-sec"><h2>${esc(tit)}</h2>${cuerpo}</section>` : "");
  const item = (tit, per, sub, cuerpo) => `<article class="cv-item"><div class="cv-item-cab"><h3>${esc(tit)}</h3>${per ? `<em>${esc(per)}</em>` : ""}</div>${sub ? `<div class="cv-lugar">${esc(sub)}</div>` : ""}${cuerpo || ""}</article>`;

  function seccionesMain() {
    const ex = [];
    if (cv.mostrarEOF) ex.push({ puesto: etiquetaRol(), lugar: "ElOtroFutbol", desde: desdeAnio(), hasta: (cv.eofHasta || "").trim(), actual: !haSalido(), texto: cv.eofTexto.trim() ? cv.eofTexto : textoEOFAuto() });
    cv.experiencia.forEach((e) => ex.push(e));
    const top = cv.mostrarTop ? topPublicaciones() : [];
    return {
      perfil: () => sec("Perfil", cv.perfil.trim() ? `<p class="cv-perfil">${esc(cv.perfil).replace(/\n/g, "<br>")}</p>` : ""),
      experiencia: () => sec("Experiencia profesional", ex.map((e) => item(e.puesto || "Puesto", periodo(e), [e.lugar, e.ciudad].filter(Boolean).join(" · "), bullets(e.texto))).join("")),
      destacadas: () => sec("Publicaciones destacadas", top.length ? `<ul class="cv-destacadas">${top.map((a) => `<li><b>${esc(a.titulo)}</b><span>${num(a.visitas)} lecturas</span></li>`).join("")}</ul>` : ""),
      formacion: () => sec("Formación", cv.formacion.map((e) => item(e.titulo || "Titulación", periodo(e), e.centro, e.nota ? `<p>${esc(e.nota)}</p>` : "")).join("")),
      cursos: () => sec("Cursos y certificaciones", cv.cursos.length ? `<ul class="cv-cursos">${cv.cursos.filter((c) => c.titulo).map((c) => `<li><b>${esc(c.titulo)}</b>${c.centro ? ` · ${esc(c.centro)}` : ""}${c.anio ? `<span>${esc(c.anio)}</span>` : ""}</li>`).join("")}</ul>` : ""),
      proyectos: () => sec("Proyectos", cv.proyectos.filter((p) => p.titulo).map((p) => item(p.titulo, "", p.enlace, p.detalle ? bullets(p.detalle) : "")).join("")),
      extra: () => sec("Información adicional", cv.extra.trim() ? bullets(cv.extra.split("\n").map((x) => (linea(x.trim()) ? x : "- " + x)).join("\n")) : ""),
    };
  }
  // Banda final «Recomendación de ElOtroFutbol»: a todo el ancho, encima del pie, en todas las plantillas.
  function htmlRecomendacion() {
    const texto = cv.recomTexto.trim() ? cv.recomTexto : textoRecomAuto();
    return `<section class="cv-rec" aria-label="Recomendación de ElOtroFutbol">
        <div class="cv-rec-marca" aria-hidden="true">“</div>
        <div class="cv-rec-cuerpo">
          <div class="cv-rec-cab"><h2>Recomendación de ElOtroFutbol</h2><span class="cv-rec-sello">Recomendado</span></div>
          <div class="cv-rec-texto">${bullets(texto)}</div>
          <div class="cv-rec-firma">${cv.mostrarLogo ? logoHTML("cv-logo--rec") : ""}<div><strong>El equipo de ElOtroFutbol</strong><span>Medio digital de fútbol no profesional</span></div></div>
        </div>
      </section>`;
  }
  function htmlHoja() {
    const l = cv.mostrarLogros ? logros() : [];
    const ins = cv.mostrarLogros ? insigniasGanadas() : [];
    const hab = cv.habilidades.filter((h) => h.nombre);
    const contacto = [
      cv.email && ["✉", cv.email], cv.telefono && ["☎", cv.telefono], cv.ciudad && ["⌖", cv.ciudad],
      cv.linkedin && ["in", cv.linkedin], cv.web && ["↗", cv.web],
    ].filter(Boolean);
    const inicial = esc((cv.nombre || "?").trim().charAt(0).toUpperCase());
    const S = seccionesMain();
    const main = cv.orden.filter((k) => !cv.ocultas.includes(k)).map((k) => S[k]()).join("");
    const desde = desdeAnio();
    const cred = cv.mostrarEOF ? `<div class="cv-cred">${logoHTML()}<div><strong>${esc(etiquetaCorta())}</strong><span>${nivel() >= 4 ? "Experto · " : ""}Medio digital de fútbol no profesional${desde ? (haSalido() ? ` · ${esc(desde)} – ${esc(cv.eofHasta.trim())}` : ` · desde ${esc(desde)}`) : ""}</span></div></div>` : "";
    const dots = (n) => `<span class="cv-dots" aria-hidden="true">${[1, 2, 3, 4, 5].map((i) => `<u${i <= n ? ' class="on"' : ""}></u>`).join("")}</span>`;
    const conNivel = hab.filter((h) => Number(h.nivel) > 0), sinNivel = hab.filter((h) => !(Number(h.nivel) > 0));
    return `<div class="cv-hoja cv-t-${esc(cv.plantilla)} cv-d-${esc(cv.densidad)}" style="--cv-a:${esc(cv.acento)}">
      <header class="cv-cab">
        ${cv.mostrarFoto ? `<div class="cv-foto">${cv.foto ? `<img src="${esc(cv.foto)}" alt="">` : `<span>${inicial}</span>`}</div>` : ""}
        <div class="cv-id">
          <h1>${esc(cv.nombre || "Tu nombre")}</h1>
          ${cv.titular ? `<p class="cv-titular">${esc(cv.titular)}</p>` : ""}
          ${contacto.length ? `<ul class="cv-contacto">${contacto.map((c) => `<li><b>${c[0]}</b>${esc(c[1])}</li>`).join("")}</ul>` : ""}
        </div>
        ${cv.mostrarLogo ? logoHTML("cv-logo--cab") : ""}
      </header>
      <aside class="cv-lado">
        ${sec("En ElOtroFutbol", cred || l.length || ins.length ? `${cred}${l.length ? `<div class="cv-stats">${l.map((x) => `<div><strong>${esc(x[0])}</strong><span>${esc(x[1])}</span></div>`).join("")}</div>` : ""}${ins.length ? `<div class="cv-ins">${ins.map((i) => `<span>${esc(i.emoji || "🏅")} ${esc(i.nombre)}</span>`).join("")}</div>` : ""}` : "")}
        ${sec("Habilidades", hab.length ? `${conNivel.map((h) => `<div class="cv-hab"><span>${esc(h.nombre)}</span>${dots(Number(h.nivel))}</div>`).join("")}${sinNivel.length ? `<div class="cv-chips">${sinNivel.map((h) => `<span>${esc(h.nombre)}</span>`).join("")}</div>` : ""}` : "")}
        ${sec("Idiomas", cv.idiomas.some((i) => i.nombre) ? `<ul class="cv-idi">${cv.idiomas.filter((i) => i.nombre).map((i) => `<li><b>${esc(i.nombre)}</b>${i.nivel ? `<span>${esc(i.nivel)}</span>` : ""}</li>`).join("")}</ul>` : "")}
      </aside>
      <main class="cv-main">${main}</main>
      ${recomVisible() ? htmlRecomendacion() : ""}
      <div class="cv-pie">${cv.mostrarLogo ? logoHTML("cv-logo--pie") : ""}<span>Currículum creado con ElOtroFutbol · elotrofutbol.eu</span></div>
    </div>`;
  }
  function pintarPreview() {
    const cont = document.getElementById("cvPreview");
    if (!cont) return;
    cont.innerHTML = htmlHoja();
    const ra = document.getElementById("cvRecAviso");
    if (ra) { const r = recomRequisitos(); ra.hidden = r.ok || !r.motivo || !cv.mostrarRecom; ra.textContent = r.motivo || ""; }
    ajustarEscala();
  }
  function ajustarEscala() {
    const caja = document.getElementById("cvCaja"), hoja = document.querySelector("#cvPreview .cv-hoja");
    if (!caja || !hoja) return;
    if (!caja.clientWidth) return; // vista oculta (móvil en «Editar»): se recalcula al mostrarla
    const cs = getComputedStyle(caja), pad = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
    const k = Math.max(0.2, Math.min(1, (caja.clientWidth - pad) / 794));
    hoja.style.transform = `scale(${k})`;
    const alto = hoja.offsetHeight;
    document.getElementById("cvPreview").style.height = Math.ceil(alto * k) + "px";
    const aviso = document.getElementById("cvAviso");
    if (aviso) {
      const pag = Math.ceil((alto - 4) / 1123);
      aviso.hidden = pag <= 1;
      aviso.textContent = `Ocupa ${pag} páginas A4. Pulsa «Ajustar a 1 página» o acorta algún texto; si no, se partirá al descargar.`;
    }
  }
  function ajustarAUnaPagina() {
    for (const d of DENS) {
      cv.densidad = d[0];
      pintarPreview();
      const hoja = document.querySelector("#cvPreview .cv-hoja");
      if (hoja && hoja.offsetHeight <= 1127) break;
    }
    panel.querySelectorAll("[data-dens]").forEach((b) => b.classList.toggle("on", b.dataset.dens === cv.densidad));
    guardarLocal();
  }

  // ---------- Editor ----------
  const inp = (c, et, v, extra) => `<label class="cv-f"><span>${et}</span><input data-c="${c}" value="${esc(v)}" ${extra || ""}></label>`;
  const campo = (k, et, extra) => `<label class="cv-f"><span>${et}</span><input data-k="${k}" value="${esc(cv[k])}" ${extra || ""}></label>`;
  const botonesBloque = (n, i) => `<div class="cv-bloque-acc"><button type="button" data-acc="sube" ${i === 0 ? "disabled" : ""} aria-label="Subir">↑</button><button type="button" data-acc="baja" ${i === n - 1 ? "disabled" : ""} aria-label="Bajar">↓</button><button type="button" class="cv-quitar" data-acc="quitar">Quitar</button></div>`;
  function listaExp() {
    return cv.experiencia.map((e, i) => `<div class="cv-bloque" data-lista="experiencia" data-i="${i}">
      <div class="cv-fila2">${inp("puesto", "Puesto", e.puesto, 'placeholder="Redactor, fotógrafo, editor…"')}${inp("lugar", "Medio / empresa", e.lugar)}</div>
      <div class="cv-fila3">${inp("ciudad", "Ciudad", e.ciudad)}${inp("desde", "Desde", e.desde, 'placeholder="2023"')}${inp("hasta", "Hasta", e.hasta, `placeholder="2025" ${e.actual ? "disabled" : ""}`)}</div>
      <label class="cv-check cv-check--s"><input type="checkbox" data-c="actual" ${e.actual ? "checked" : ""}> Trabajo aquí actualmente</label>
      <label class="cv-f"><span>Funciones y logros (una línea por viñeta)</span><textarea rows="4" data-c="texto" placeholder="- Crónicas semanales de fútbol base&#10;- 40 entrevistas a técnicos">${esc(e.texto)}</textarea></label>
      <div class="cv-sug">${SUG_EXP.map((s) => `<button type="button" data-acc="sug" data-t="${esc(s)}">+ ${esc(s)}</button>`).join("")}</div>
      ${botonesBloque(cv.experiencia.length, i)}</div>`).join("");
  }
  function listaFor() {
    return cv.formacion.map((e, i) => `<div class="cv-bloque" data-lista="formacion" data-i="${i}">
      <div class="cv-fila2">${inp("titulo", "Titulación", e.titulo)}${inp("centro", "Centro", e.centro)}</div>
      <div class="cv-fila2">${inp("desde", "Desde", e.desde)}${inp("hasta", "Hasta", e.hasta)}</div>
      ${inp("nota", "Nota o mención (opcional)", e.nota)}
      ${botonesBloque(cv.formacion.length, i)}</div>`).join("");
  }
  function listaCur() {
    return cv.cursos.map((e, i) => `<div class="cv-bloque cv-bloque--mini" data-lista="cursos" data-i="${i}">
      <div class="cv-fila3">${inp("titulo", "Curso o certificado", e.titulo)}${inp("centro", "Entidad", e.centro)}${inp("anio", "Año", e.anio)}</div>
      ${botonesBloque(cv.cursos.length, i)}</div>`).join("");
  }
  function listaPro() {
    return cv.proyectos.map((e, i) => `<div class="cv-bloque" data-lista="proyectos" data-i="${i}">
      <div class="cv-fila2">${inp("titulo", "Proyecto", e.titulo)}${inp("enlace", "Enlace (opcional)", e.enlace)}</div>
      <label class="cv-f"><span>Qué es o qué hiciste</span><textarea rows="3" data-c="detalle">${esc(e.detalle)}</textarea></label>
      ${botonesBloque(cv.proyectos.length, i)}</div>`).join("");
  }
  function listaHab() {
    return cv.habilidades.map((e, i) => `<div class="cv-bloque cv-bloque--mini cv-hab-ed" data-lista="habilidades" data-i="${i}">
      <div class="cv-fila-hab">${inp("nombre", "Habilidad", e.nombre)}<label class="cv-f"><span>Nivel</span><select data-c="nivel">${[["0", "Sin barra"], ["1", "Básico"], ["2", "Medio"], ["3", "Bueno"], ["4", "Alto"], ["5", "Experto"]].map((o) => `<option value="${o[0]}" ${String(e.nivel) === o[0] ? "selected" : ""}>${o[1]}</option>`).join("")}</select></label><button type="button" class="cv-quitar" data-acc="quitar" aria-label="Quitar habilidad">✕</button></div></div>`).join("");
  }
  function listaIdi() {
    return cv.idiomas.map((e, i) => `<div class="cv-bloque cv-bloque--mini" data-lista="idiomas" data-i="${i}">
      <div class="cv-fila2">${inp("nombre", "Idioma", e.nombre)}${inp("nivel", "Nivel", e.nivel, 'placeholder="Nativo, B2…"')}</div>
      <div class="cv-bloque-acc"><button type="button" class="cv-quitar" data-acc="quitar">Quitar</button></div></div>`).join("");
  }
  function listaOrden() {
    return cv.orden.map((k, i) => `<div class="cv-ord${cv.ocultas.includes(k) ? " off" : ""}" data-k="${k}"><span>${esc(SECCIONES[k])}</span>
      <button type="button" data-acc="o-sube" ${i === 0 ? "disabled" : ""} aria-label="Subir">↑</button><button type="button" data-acc="o-baja" ${i === cv.orden.length - 1 ? "disabled" : ""} aria-label="Bajar">↓</button>
      <button type="button" data-acc="o-vis" aria-label="Mostrar u ocultar">${cv.ocultas.includes(k) ? "Mostrar" : "Ocultar"}</button></div>`).join("");
  }
  const det = (id, titulo, cuerpo) => `<details class="cv-card" data-det="${id}" ${abiertas[id] ? "open" : ""}><summary>${titulo}</summary><div class="cv-card-c">${cuerpo}</div></details>`;

  // Interruptor (casilla con aspecto de «switch»): el input conserva data-chk, así que el manejador no cambia.
  const interruptor = (k, t, d, on) => `<label class="cv-sw"><input type="checkbox" data-chk="${k}" ${on ? "checked" : ""}><span class="cv-sw-pista" aria-hidden="true"></span><span class="cv-sw-t">${t}${d ? `<small>${d}</small>` : ""}</span></label>`;
  // El color elegido se pasa al panel para que las miniaturas de plantilla se vean con él.
  const aplicarAcento = () => { const r = panel.querySelector(".cv-raiz"); if (r) r.style.setProperty("--cv-pa", cv.acento); };
  function montar() {
    panel.innerHTML = `<div class="cv-raiz">
      <div class="cv-top">
        <div class="cv-marca">
          ${logoHTML()}
          <div>
            <h2 class="cv-tit">Mi currículum <span class="cv-pill">${esc(etiquetaCorta())}</span></h2>
            <p class="cv-sub">Diséñalo con tus datos de ElOtroFutbol y descárgalo en PDF. <span id="cvEstado"></span></p>
          </div>
        </div>
        <div class="cv-acc">
          <button type="button" class="cv-btn cv-btn--sec" data-acc="exportar">Guardar copia</button>
          <button type="button" class="cv-btn cv-btn--sec" data-acc="importar">Abrir copia</button>
          <button type="button" class="cv-btn cv-btn--sec" data-acc="reset">Empezar de cero</button>
          <button type="button" class="cv-btn" data-acc="pdf">Descargar PDF</button>
          <input type="file" id="cvCopiaArchivo" accept="application/json,.json" hidden>
        </div>
      </div>
      <div class="cv-vistas" role="tablist" aria-label="Qué quieres ver">
        <button type="button" role="tab" data-vista="editar" class="${vista === "editar" ? "on" : ""}" aria-selected="${vista === "editar"}">Editar</button>
        <button type="button" role="tab" data-vista="previa" class="${vista === "previa" ? "on" : ""}" aria-selected="${vista === "previa"}">Vista previa</button>
      </div>
      <div class="cv-grid" data-vista="${vista}">
        <div class="cv-editor">
          ${det("diseno", "Diseño", `
            <div class="cv-opt"><div class="cv-opt-t">Plantilla</div>
              <div class="cv-plantillas">${PLANTILLAS.map((p) => `<button type="button" class="cv-plt cv-plt-${p.id}${cv.plantilla === p.id ? " on" : ""}" data-plt="${p.id}" aria-pressed="${cv.plantilla === p.id}"><i></i><span>${p.nombre}</span></button>`).join("")}</div></div>
            <div class="cv-opt"><div class="cv-opt-t">Color</div>
              <div class="cv-colores">${ACENTOS.map((c) => `<button type="button" class="cv-col${cv.acento === c ? " on" : ""}" data-col="${c}" style="background:${c}" aria-label="Color ${c}" aria-pressed="${cv.acento === c}"></button>`).join("")}<label class="cv-col cv-col--otro" title="Elegir otro color"><input type="color" id="cvColorLibre" value="${esc(cv.acento)}" aria-label="Elegir otro color"></label></div></div>
            <div class="cv-opt"><div class="cv-opt-t">Densidad del texto</div>
              <div class="cv-seg" role="group" aria-label="Densidad">${DENS.map((d) => `<button type="button" data-dens="${d[0]}" class="${cv.densidad === d[0] ? "on" : ""}">${d[1]}</button>`).join("")}</div>
              <button type="button" class="cv-fit" data-acc="fit">Ajustar a 1 página</button></div>
            <div class="cv-opt"><div class="cv-opt-t">Foto</div>
              <div class="cv-foto-ed"><button type="button" class="cv-btn cv-btn--sec" data-acc="foto">${cv.foto ? "Cambiar foto" : "Añadir foto"}</button>${cv.foto ? `<button type="button" class="cv-btn cv-btn--sec" data-acc="sinfoto">Quitar foto</button>` : ""}<input type="file" id="cvFotoArchivo" accept="image/*" hidden></div></div>
            <div class="cv-opt"><div class="cv-opt-t">Mostrar en el currículum</div>
              <div class="cv-sws">
                ${interruptor("mostrarFoto", "Foto o inicial", "En la cabecera", cv.mostrarFoto)}
                ${interruptor("mostrarLogo", "Logo de ElOtroFutbol", "Sello del medio", cv.mostrarLogo)}
                ${interruptor("mostrarLogros", "Mis cifras e insignias", "Publicaciones, lecturas, logros", cv.mostrarLogros)}
                ${interruptor("mostrarTop", "Mis publicaciones más leídas", "Las que más han funcionado", cv.mostrarTop)}
                ${interruptor("mostrarRecom", "Recomendación de ElOtroFutbol", "Banda al final de la hoja", cv.mostrarRecom)}
              </div></div>`)}
          ${det("personales", "Datos personales", `
            ${campo("nombre", "Nombre completo")}${campo("titular", "Titular profesional")}
            <div class="cv-fila2">${campo("email", "Correo", 'type="email"')}${campo("telefono", "Teléfono")}</div>
            <div class="cv-fila2">${campo("ciudad", "Ciudad")}${campo("linkedin", "LinkedIn")}</div>
            ${campo("web", "Web, portfolio o redes")}
            <label class="cv-f"><span>Perfil profesional (2–4 frases: quién eres, qué sabes hacer, qué buscas)</span><textarea data-k="perfil" rows="4">${esc(cv.perfil)}</textarea></label>`)}
          ${det("experiencia", "Experiencia", `
            ${interruptor("mostrarEOF", "Incluir mi puesto en ElOtroFutbol", "Se rellena solo con tus datos", cv.mostrarEOF)}
            <label class="cv-f"><span>¿Ya no formas parte de ElOtroFutbol? Indica hasta cuándo (p. ej. 2027). Vacío = sigues en el medio</span><input type="text" data-k="eofHasta" maxlength="20" value="${esc(cv.eofHasta)}" placeholder="Vacío si sigues en el medio"></label>
            <label class="cv-f"><span>Texto de mi puesto en ElOtroFutbol (vacío = automático con mis cifras)</span><textarea data-k="eofTexto" rows="3" placeholder="${esc(textoEOFAuto())}">${esc(cv.eofTexto)}</textarea></label>
            <label class="cv-f"><span>Recomendación de ElOtroFutbol al final del currículum (vacío = texto automático)</span><textarea data-k="recomTexto" rows="5" placeholder="${esc(textoRecomAuto())}">${esc(cv.recomTexto)}</textarea></label>
            <p class="cv-aviso" id="cvRecAviso" hidden></p>
            <div id="cvListaExp">${listaExp()}</div><button type="button" class="cv-btn cv-btn--sec" data-acc="add-exp">+ Añadir experiencia</button>`)}
          ${det("formacion", "Formación", `<div id="cvListaFor">${listaFor()}</div><button type="button" class="cv-btn cv-btn--sec" data-acc="add-for">+ Añadir formación</button>`)}
          ${det("cursos", "Cursos y certificaciones", `<div id="cvListaCur">${listaCur()}</div><button type="button" class="cv-btn cv-btn--sec" data-acc="add-cur">+ Añadir curso</button>`)}
          ${det("proyectos", "Proyectos", `<div id="cvListaPro">${listaPro()}</div><button type="button" class="cv-btn cv-btn--sec" data-acc="add-pro">+ Añadir proyecto</button>
            <label class="cv-f cv-f--mt"><span>Información adicional (carnet, disponibilidad, premios…)</span><textarea data-k="extra" rows="3">${esc(cv.extra)}</textarea></label>`)}
          ${det("habilidades", "Habilidades e idiomas", `
            <div id="cvListaHab">${listaHab()}</div>
            <div class="cv-sug">${SUG_HAB.map((s) => `<button type="button" data-acc="sug-hab" data-t="${esc(s)}">+ ${esc(s)}</button>`).join("")}</div>
            <button type="button" class="cv-btn cv-btn--sec" data-acc="add-hab">+ Añadir habilidad</button>
            <div id="cvListaIdi" class="cv-f--mt">${listaIdi()}</div><button type="button" class="cv-btn cv-btn--sec" data-acc="add-idi">+ Añadir idioma</button>`)}
          ${det("orden", "Orden de las secciones", `<div id="cvListaOrden">${listaOrden()}</div>`)}
        </div>
        <div class="cv-lado-prev"><div class="cv-aviso" id="cvAviso" hidden></div><div class="cv-caja" id="cvCaja"><div id="cvPreview"></div></div></div>
      </div></div>`;
    aplicarAcento();
    aplicarAcento();
    pintarPreview();
  }

  // Mantiene la posición de la página al repintar: al reconstruir listas o la hoja la altura
  // cambia un instante y el navegador recoloca el scroll (arriba del todo). Se guarda y se restaura
  // con behavior «instant» porque el CSS global del panel usa scroll suave.
  function conScroll(fn) {
    const y = window.scrollY, x = window.scrollX;
    const volver = () => { if (Math.abs(window.scrollY - y) > 2) window.scrollTo({ top: y, left: x, behavior: "instant" }); };
    try { fn(); } finally {
      volver();
      requestAnimationFrame(() => { volver(); requestAnimationFrame(volver); });
    }
  }
  function remontarListas() {
    const m = { cvListaExp: listaExp, cvListaFor: listaFor, cvListaCur: listaCur, cvListaPro: listaPro, cvListaHab: listaHab, cvListaIdi: listaIdi, cvListaOrden: listaOrden };
    // El botón pulsado se destruye al reconstruir la lista y el foco se pierde: se devuelve al mismo sitio.
    const ae = document.activeElement;
    const bl = ae && ae.closest ? ae.closest("[data-lista]") : null;
    const foco = bl && ae.dataset ? { lista: bl.dataset.lista, i: bl.dataset.i, acc: ae.dataset.acc, c: ae.dataset.c } : null;
    conScroll(() => {
      Object.keys(m).forEach((id) => { const e = document.getElementById(id); if (e) e.innerHTML = m[id](); });
      if (foco) {
        const nb = [...document.querySelectorAll("[data-lista]")].find((n) => n.dataset.lista === foco.lista && n.dataset.i === foco.i)
          || [...document.querySelectorAll("[data-lista=\"" + foco.lista + "\"]")].pop();
        const el = nb && (foco.acc ? nb.querySelector("[data-acc=\"" + foco.acc + "\"]:not([disabled])") : foco.c ? nb.querySelector("[data-c=\"" + foco.c + "\"]") : null);
        if (el) el.focus({ preventScroll: true });
      }
    });
  }
  const cambiado = () => { aplicarAcento(); conScroll(pintarPreview); guardarLocal(); };
  const NUEVOS = {
    experiencia: () => ({ puesto: "", lugar: "", ciudad: "", desde: "", hasta: "", actual: false, texto: "" }),
    formacion: () => ({ titulo: "", centro: "", desde: "", hasta: "", nota: "" }),
    cursos: () => ({ titulo: "", centro: "", anio: "" }),
    proyectos: () => ({ titulo: "", enlace: "", detalle: "" }),
    habilidades: () => ({ nombre: "", nivel: 0 }),
    idiomas: () => ({ nombre: "", nivel: "" }),
  };
  const mover = (arr, i, d) => { const j = i + d; if (j < 0 || j >= arr.length) return; const t = arr[i]; arr[i] = arr[j]; arr[j] = t; };

  // ---------- Foto (se reduce para que quepa en el navegador) ----------
  function procesarFoto(archivo) {
    if (!archivo || !/^image\//.test(archivo.type)) return;
    const lector = new FileReader();
    lector.onload = () => {
      const img = new Image();
      img.onload = () => {
        const lado = 420, c = document.createElement("canvas");
        c.width = c.height = lado;
        const m = Math.min(img.width, img.height);
        const ctx = c.getContext("2d");
        ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, lado, lado); // el JPG no tiene transparencia: sin esto un logo salía sobre negro
        ctx.drawImage(img, (img.width - m) / 2, (img.height - m) / 2, m, m, 0, 0, lado, lado);
        cv.foto = c.toDataURL("image/jpeg", 0.85);
        montar(); guardarLocal();
      };
      img.src = String(lector.result);
    };
    lector.readAsDataURL(archivo);
  }

  // ---------- PDF y copias ----------
  function descargarPDF() {
    if (!document.querySelector("#cvPreview .cv-hoja")) return;
    const copia = document.createElement("div");
    copia.id = "cvImpresion";
    copia.innerHTML = htmlHoja();
    const h = copia.querySelector(".cv-hoja");
    document.body.appendChild(copia);
    // Con varias páginas, la hoja ocupa páginas enteras para que las bandas de color lleguen hasta abajo.
    if (h) h.style.minHeight = Math.max(1, Math.ceil((h.offsetHeight - 4) / 1123)) * 297 + "mm";
    document.body.classList.add("cv-imprimiendo");
    const titulo = document.title;
    document.title = `Curriculum ${cv.nombre || ""}`.trim();
    const limpiar = () => { document.body.classList.remove("cv-imprimiendo"); copia.remove(); document.title = titulo; window.removeEventListener("afterprint", limpiar); };
    window.addEventListener("afterprint", limpiar);
    // Se espera a que el logo esté cargado para que salga en el PDF; si tarda, se imprime igualmente a los 1,5 s.
    let impreso = false;
    const imprimir = () => { if (impreso) return; impreso = true; setTimeout(() => window.print(), 80); };
    const pre = new Image();
    pre.onload = pre.onerror = imprimir;
    pre.src = LOGO;
    setTimeout(imprimir, 1500);
  }
  function exportarCopia() {
    const blob = new Blob([JSON.stringify(cv)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `curriculum-${(cv.nombre || "elotrofutbol").toLowerCase().replace(/[^a-z0-9]+/g, "-")}.json`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  function importarCopia(archivo) {
    if (!archivo) return;
    const l = new FileReader();
    l.onload = () => {
      try { cv = migrar(JSON.parse(String(l.result))); montar(); guardarLocal(); setEstado("Copia abierta"); }
      catch { setEstado("Ese archivo no es una copia válida"); }
    };
    l.readAsText(archivo);
  }

  // ---------- Eventos ----------
  panel.addEventListener("input", (ev) => {
    const t = ev.target;
    if (t.type === "checkbox") return;
    if (t.id === "cvColorLibre") { cv.acento = t.value; panel.querySelectorAll(".cv-col.on").forEach((b) => b.classList.remove("on")); return cambiado(); }
    if (t.dataset.k) { cv[t.dataset.k] = t.value; return cambiado(); }
    const bl = t.closest("[data-lista]");
    if (bl && t.dataset.c) { const l = cv[bl.dataset.lista]; if (l && l[Number(bl.dataset.i)]) { l[Number(bl.dataset.i)][t.dataset.c] = t.dataset.c === "nivel" && bl.dataset.lista === "habilidades" ? Number(t.value) : t.value; cambiado(); } }
  });
  panel.addEventListener("change", (ev) => {
    const t = ev.target;
    if (t.dataset.chk) { cv[t.dataset.chk] = t.checked; return cambiado(); }
    if (t.id === "cvFotoArchivo") return procesarFoto(t.files && t.files[0]);
    if (t.id === "cvCopiaArchivo") { importarCopia(t.files && t.files[0]); t.value = ""; return; }
    const bl = t.closest("[data-lista]");
    if (bl && t.type === "checkbox" && t.dataset.c) { cv[bl.dataset.lista][Number(bl.dataset.i)][t.dataset.c] = t.checked; remontarListas(); cambiado(); }
    else if (bl && t.tagName === "SELECT" && t.dataset.c) { cv[bl.dataset.lista][Number(bl.dataset.i)][t.dataset.c] = Number(t.value); cambiado(); }
  });
  // Abrir o cerrar una sección («Datos personales», etc.) no debe mover la página:
  // se guarda la posición al pulsar el título y se restaura cuando el diseño ya cambió.
  let yAntes = null;
  const yVistas = {};
  const guardarY = (ev) => { if (ev.target.closest && ev.target.closest(".cv-card > summary")) yAntes = window.scrollY; };
  panel.addEventListener("pointerdown", guardarY, true);
  panel.addEventListener("keydown", (ev) => { if (ev.key === "Enter" || ev.key === " ") guardarY(ev); }, true);
  panel.addEventListener("toggle", (ev) => {
    const d = ev.target;
    if (d && d.dataset && d.dataset.det) abiertas[d.dataset.det] = d.open;
    if (yAntes === null) return;
    const y = yAntes; yAntes = null;
    // behavior «instant» porque el CSS global del panel usa scroll suave (se vería un salto animado).
    const volver = () => { if (Math.abs(window.scrollY - y) > 2) window.scrollTo({ top: y, left: 0, behavior: "instant" }); };
    requestAnimationFrame(() => { volver(); requestAnimationFrame(volver); });
    setTimeout(volver, 150);
  }, true);
  panel.addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-acc],[data-plt],[data-col],[data-dens],[data-vista]");
    if (!b) return;
    if (b.dataset.vista) {
      // Cada vista recuerda su posición: al ocultar una columna la página se acorta y el navegador
      // te llevaba arriba del todo; ahora al volver a «Editar» (o «Vista previa») sigues donde estabas.
      if (b.dataset.vista === vista) return;
      yVistas[vista] = window.scrollY;
      vista = b.dataset.vista;
      const g = panel.querySelector(".cv-grid"); if (g) g.dataset.vista = vista;
      panel.querySelectorAll(".cv-vistas button").forEach((x) => { const on = x.dataset.vista === vista; x.classList.toggle("on", on); x.setAttribute("aria-selected", String(on)); });
      requestAnimationFrame(() => {
        pintarPreview();
        let y = yVistas[vista];
        if (typeof y !== "number") { const gr = panel.querySelector(".cv-grid"); y = gr ? Math.max(0, gr.getBoundingClientRect().top + window.scrollY - 64) : 0; }
        window.scrollTo({ top: y, left: 0, behavior: "instant" });
      });
      return;
    }
    if (b.dataset.plt) { cv.plantilla = b.dataset.plt; panel.querySelectorAll(".cv-plt").forEach((x) => { const on = x.dataset.plt === cv.plantilla; x.classList.toggle("on", on); x.setAttribute("aria-pressed", String(on)); }); return cambiado(); }
    if (b.dataset.col) { cv.acento = b.dataset.col; panel.querySelectorAll(".cv-col").forEach((x) => { x.classList.toggle("on", x.dataset.col === cv.acento); x.setAttribute("aria-pressed", String(x.dataset.col === cv.acento)); }); const l = document.getElementById("cvColorLibre"); if (l) l.value = cv.acento; return cambiado(); }
    if (b.dataset.dens) { cv.densidad = b.dataset.dens; panel.querySelectorAll("[data-dens]").forEach((x) => x.classList.toggle("on", x.dataset.dens === cv.densidad)); return cambiado(); }
    const a = b.dataset.acc, bl = b.closest("[data-lista]"), i = bl ? Number(bl.dataset.i) : -1;
    if (a === "pdf") descargarPDF();
    else if (a === "fit") ajustarAUnaPagina();
    else if (a === "exportar") exportarCopia();
    else if (a === "importar") document.getElementById("cvCopiaArchivo").click();
    else if (a === "foto") document.getElementById("cvFotoArchivo").click();
    else if (a === "sinfoto") { cv.foto = ""; conScroll(montar); guardarLocal(); }
    else if (a && a.startsWith("add-")) { const k = { exp: "experiencia", for: "formacion", cur: "cursos", pro: "proyectos", hab: "habilidades", idi: "idiomas" }[a.slice(4)]; if (k) { cv[k].push(NUEVOS[k]()); remontarListas(); cambiado(); } }
    else if (a === "quitar" && bl) { cv[bl.dataset.lista].splice(i, 1); remontarListas(); cambiado(); }
    else if ((a === "sube" || a === "baja") && bl) { mover(cv[bl.dataset.lista], i, a === "sube" ? -1 : 1); remontarListas(); cambiado(); }
    else if (a === "sug" && bl) { const e = cv.experiencia[i]; e.texto = (e.texto.trim() ? e.texto.replace(/\s+$/, "") + "\n" : "") + "- " + b.dataset.t; const ta = bl.querySelector('textarea[data-c="texto"]'); if (ta) ta.value = e.texto; cambiado(); }
    else if (a === "sug-hab") { if (!cv.habilidades.some((h) => h.nombre.toLowerCase() === b.dataset.t.toLowerCase())) { cv.habilidades.push({ nombre: b.dataset.t, nivel: 0 }); remontarListas(); cambiado(); } }
    else if (a === "o-sube" || a === "o-baja" || a === "o-vis") {
      const k = b.closest("[data-k]").dataset.k, j = cv.orden.indexOf(k);
      if (a === "o-vis") cv.ocultas = cv.ocultas.includes(k) ? cv.ocultas.filter((x) => x !== k) : cv.ocultas.concat(k);
      else mover(cv.orden, j, a === "o-sube" ? -1 : 1);
      remontarListas(); cambiado();
    }
    else if (a === "reset") { if (window.confirm("¿Empezar de cero? Se borra tu borrador de este navegador.")) { cv = vacio(); montar(); guardarLocal(); } }
  });
  window.addEventListener("resize", () => { if (panel.classList.contains("activo")) ajustarEscala(); });
  window.addEventListener("orientationchange", () => setTimeout(() => { if (panel.classList.contains("activo")) ajustarEscala(); }, 250));

  // ---------- Arranque (al abrir la sección por primera vez) ----------
  async function abrir() {
    if (!permitido()) return;
    if (!iniciado) {
      iniciado = true;
      const habiaLocal = (() => { try { return localStorage.getItem(CLAVE) !== null; } catch { return true; } })();
      cargarLocal();
      // Sin borrador en este navegador (otro dispositivo, datos borrados): se recupera la copia de la cuenta.
      if (!habiaLocal) {
        try {
          const copia = await leerCopiaCuenta();
          if (copia) { cv = migrar(copia); setEstado("Recuperado de tu cuenta"); }
        } catch { copiaSinLeer = true; }
      }
      montar();
      try { datos = await apiFetch("/api/me/estadisticas"); pintarPreview(); } catch { /* sin cifras: el currículum sigue funcionando */ }
      programarSubida(); // los borradores anteriores a esta función también se copian al servidor
    } else ajustarEscala();
  }
  if (tab) tab.addEventListener("click", () => setTimeout(abrir, 0));
  new MutationObserver(() => { if (panel.classList.contains("activo")) abrir(); }).observe(panel, { attributes: true, attributeFilter: ["class"] });
  if (panel.classList.contains("activo")) abrir();
})();
