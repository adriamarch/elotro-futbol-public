// Inicio > Misiones de la semana.
//  - Colaboradores: tres misiones propias (fácil, normal y reto) que se marcan solas, más la especial si la hay.
//  - Responsables: cómo va cada persona, objetivos del equipo y misión especial de la semana.
//  - Todos: los objetivos del equipo.
// API: /api/me/misiones (worker/src/misiones.js). Se coloca en #iniMisiones (lo crea inicio-resumen.js).
(function () {
  "use strict";
  if (typeof USER === "undefined" || !USER) return;
  const ADMIN = USER.rol === "admin";
  const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const svg = (x) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${x}</svg>`;
  const ICO = {
    calendario: svg('<rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M8 3v4M16 3v4M3.5 10h17"/>'),
    lupa: svg('<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/>'),
    escudo: svg('<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>'),
    flechas: svg('<path d="M4 8h14M14 4l4 4-4 4M20 16H6M10 12l-4 4 4 4"/>'),
    doc: svg('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/>'),
    reloj: svg('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'),
    camara: svg('<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>'),
    imagen: svg('<rect x="3.5" y="4" width="17" height="16" rx="2"/><path d="m5 17 4.5-4.5 3 3 3-3L20 17"/><circle cx="9" cy="9" r="1.3"/>'),
    balon: svg('<circle cx="12" cy="12" r="9"/><path d="m12 7.5 4 3-1.5 4.7h-5L8 10.5zM12 3v4.5M16 10.5l4.5-1.5M14.5 15.2l2.8 4M9.5 15.2l-2.8 4M8 10.5 3.5 9"/>'),
    directo: svg('<circle cx="12" cy="12" r="2.5"/><path d="M7.5 16.5a6.4 6.4 0 0 1 0-9M16.5 7.5a6.4 6.4 0 0 1 0 9M4.7 19.3a10.4 10.4 0 0 1 0-14.6M19.3 4.7a10.4 10.4 0 0 1 0 14.6"/>'),
    lapiz: svg('<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>'),
    estrella: svg('<path d="m12 3 2.7 5.7 6.3.8-4.6 4.3 1.2 6.2-5.6-3.1-5.6 3.1 1.2-6.2L3 9.5l6.3-.8z"/>'),
    copa: svg('<path d="M7 4h10v6a5 5 0 0 1-10 0z"/><path d="M7 6H4v1a4 4 0 0 0 3.5 4M17 6h3v1a4 4 0 0 1-3.5 4M12 15v3M8.5 20.5h7M10 18h4v2.500h-4z"/>'.replace(".500", ".5")),
    ok: svg('<path d="m5 12.5 4.5 4.5L19 7.5"/>'), cambiar: svg('<path d="M4 11a8 8 0 0 1 14-4l2 2M20 4v5h-5M20 13a8 8 0 0 1-14 4l-2-2M4 20v-5h5"/>'),
  };
  const DIF = ["", "Fácil", "Normal", "Reto"];
  let d = null, leido = 0, pidiendo = false, nuevas = new Set(), form = "";

  const caja = () => {
    const h = document.getElementById("iniMisiones"); if (!h) return null;
    let c = document.getElementById("misiones");
    if (!c) { c = document.createElement("section"); c.id = "misiones"; c.className = "mi"; c.setAttribute("aria-labelledby", "miTit"); }
    if (c.parentNode !== h) h.replaceChildren(c);
    return c;
  };
  const avatar = (p) => { const u = p.avatar_url ? (typeof fotoOptimizada === "function" ? fotoOptimizada(p.avatar_url, 80) : p.avatar_url) : ""; return `<span class="sb-av mi-av" aria-hidden="true">${u ? `<img src="${esc(u)}" alt="" loading="lazy">` : esc(String(p.nombre || "?").trim().charAt(0).toUpperCase())}</span>`; };

  // Anillo de progreso alrededor de la insignia. Hasta 6 partes se ven por tramos; con más, seguido.
  function anillo(hechas, total) {
    const tramos = total <= 6, L = 100, c = (cl, largo, desde) => `<circle class="${cl}" cx="50" cy="50" r="45" pathLength="${L}" stroke-dasharray="${largo} ${L - largo}" stroke-dashoffset="${-desde}"/>`;
    let h = "";
    if (tramos && total > 1) { const t = L / total, hueco = 5; for (let i = 0; i < total; i++) h += c(i < hechas ? "si" : "no", t - hueco, i * t + hueco / 2); }
    else h = `<circle class="no" cx="50" cy="50" r="45"/>${hechas ? c("si", (L * hechas) / total, 0) : ""}`;
    return `<svg class="mi-anillo" viewBox="0 0 100 100" aria-hidden="true">${h}</svg>`;
  }
  const avanceDe = (m) => (m.pasos ? [m.pasos.filter((p) => p.hecho).length, m.pasos.length] : [m.actual, m.objetivo]);
  const DIFICULTAD = (n) => `<span class="mi-dif"><i class="${n > 0 ? "si" : ""}"></i><i class="${n > 1 ? "si" : ""}"></i><i class="${n > 2 ? "si" : ""}"></i>${DIF[n]}</span>`;
  function mision(m, primera) {
    const [a, t] = avanceDe(m), esp = m.id === "especial";
    return `<li class="mi-m${m.hecha ? " hecha" : ""}${esp ? " esp" : ""}${nuevas.has(m.id) ? " nueva" : ""}">
      <div class="mi-chapa" role="img" aria-label="${m.hecha ? "Conseguida" : `${a} de ${t}`}">${anillo(m.hecha ? t : a, t)}<span>${m.hecha ? ICO.ok : ICO[m.ico] || ICO.estrella}</span></div>
      <div class="mi-txt"><h4>${esc(m.titulo)}</h4><p>${esc(m.texto)}</p>
        ${m.pasos && !m.hecha ? `<ul class="mi-pasos">${m.pasos.map((p) => `<li class="${p.hecho ? "si" : ""}"><i>${p.hecho ? ICO.ok : ""}</i>${esc(p.t)}</li>`).join("")}</ul>` : ""}
        <p class="mi-dato">${m.hecha ? "<b>Conseguida</b>" : `<b>${a} de ${t}</b>`}${esp || m.hecha ? "" : DIFICULTAD(m.dificultad)}</p></div>
      ${m.hecha ? "" : `<div class="mi-acc"><button type="button" class="mi-ir${primera ? " pri" : ""}" data-mi="ir" data-ir="${esc(m.ir)}">${a ? "Seguir" : "Empezar"}</button>${!esp && d.puede_cambiar ? `<button type="button" class="mi-cambiar" data-mi="cambiar" data-id="${esc(m.id)}" title="Cambiarla por otra (una vez por semana)">${ICO.cambiar}<span>Cambiar</span></button>` : ""}</div>`}</li>`;
  }
  const quedan = (n) => (n <= 1 ? "Último día" : `Quedan ${n} días`);
  // La semana de un vistazo: lo pasado, hoy y lo que queda.
  function dias() {
    const hoy = 7 - Math.min(7, Math.max(1, d.semana.quedan));
    return `<ol class="mi-dias" aria-hidden="true">${["L", "M", "X", "J", "V", "S", "D"].map((x, i) => `<li class="${i < hoy ? "fue" : i === hoy ? "hoy" : ""}">${x}</li>`).join("")}</ol>`;
  }

  function personal() {
    const falta = d.total - d.hechas, pend = d.misiones.filter((m) => !m.hecha);
    // El botón fuerte va en una sola: la que más avanzada está.
    const sig = pend.slice().sort((x, y) => { const f = (m) => { const [a, t] = avanceDe(m); return a / t; }; return f(y) - f(x) || x.dificultad - y.dificultad; })[0];
    const premio = falta ? `Te ${falta === 1 ? "falta una" : `faltan ${falta}`}.` : "¡Conseguida! El lunes, otras tres.";
    const pasadas = d.historial.slice(-7);
    return `<header class="mi-cab"><div><h3 id="miTit">Misiones de la semana</h3><p>${quedan(d.semana.quedan)}. Se marcan solas cuando las haces.</p></div>${dias()}</header>
      <ul class="mi-ruta" style="--n:${d.total + 1}">${d.misiones.slice().sort((x, y) => Number(y.hecha) - Number(x.hecha)).map((m) => mision(m, m === sig)).join("")}
        <li class="mi-m mi-premio${falta ? "" : " hecha"}"><div class="mi-chapa">${anillo(d.hechas, d.total)}<span>${ICO.copa}</span></div><div class="mi-txt"><h4>Semana perfecta</h4><p>${premio}${d.perfectas ? ` Llevas ${d.perfectas} en total.` : ""}</p></div></li></ul>
      ${d.especial ? `<ul class="mi-extra">${mision(d.especial, false)}</ul>` : ""}
      ${pasadas.length ? `<div class="mi-hist"><span>Semanas anteriores</span><ol>${pasadas.map((h) => { const f = new Date(h.semana + "T12:00:00").toLocaleDateString("es-ES", { day: "numeric", month: "short" }); return `<li class="${h.hechas >= h.total ? "llena" : ""}" style="--p:${h.hechas / h.total}" title="Semana del ${f}: ${h.hechas} de ${h.total}"><span class="ini-sr">Semana del ${f}: ${h.hechas} de ${h.total}</span>${h.hechas >= h.total ? ICO.ok : ""}</li>`; }).join("")}</ol></div>` : ""}`;
  }
  function responsables() {
    const l = d.personas, con = l.filter((p) => p.hechas).length, todo = l.filter((p) => p.vistas && p.hechas >= p.total).length;
    return `<header class="mi-cab"><div><h3 id="miTit">Misiones de la semana</h3><p>${quedan(d.semana.quedan)}. ${con ? `${con} de ${l.length} ${l.length === 1 ? "colaborador ha" : "colaboradores han"} conseguido alguna${todo ? ` y ${todo} ${todo === 1 ? "tiene" : "tienen"} la semana perfecta` : ""}.` : "Cada colaborador tiene tres, a su medida. Aún nadie ha conseguido ninguna."}</p></div>
        <div class="mi-cab-b">${dias()}<button type="button" class="mi-btn" data-mi="form" data-f="especial">${d.especial ? "Cambiar la especial" : "Poner una especial"}</button></div></header>
      ${d.especial && form !== "especial" ? `<div class="mi-esp"><span class="mi-ico">${ICO.estrella}</span><div><b>${esc(d.especial.titulo)}</b><small>${esc((d.medidas.find((m) => m.k === d.especial.medida) || {}).t)}: ${d.especial.objetivo}. Para ${{ todos: "todo el equipo", redactor: "redactores", fotografo: "fotógrafos" }[d.especial.rol]}.</small></div><button type="button" class="ini-link" data-mi="quitar">Quitar</button></div>` : ""}
      ${form === "especial" ? formEspecial() : ""}
      ${l.length ? `<ul class="mi-gente">${l.slice(0, form === "gente" ? 999 : 12).map((p) => `<li><button type="button" class="${p.vistas && p.hechas >= p.total ? "llena" : p.vistas ? "" : "fuera"}" data-mi="persona" data-id="${p.id}"><span class="mi-chapa">${anillo(p.hechas, p.total)}${avatar(p)}</span><b>${esc(String(p.nombre).split(" ")[0])}</b><small>${p.vistas ? `${p.hechas} de ${p.total}` : "Sin entrar"}</small><span class="ini-sr">Ver a ${esc(p.nombre)}</span></button></li>`).join("")}</ul>${l.length > 12 ? `<button type="button" class="ini-link mi-mas" data-mi="form" data-f="gente">${form === "gente" ? "Ver menos" : `Ver a los ${l.length}`}</button>` : ""}` : ""}`;
  }
  function formEspecial() {
    const e = d.especial || { titulo: "", medida: "cronicas", objetivo: 1, rol: "todos" };
    const op = (l, v) => l.map(([k, t]) => `<option value="${k}"${k === v ? " selected" : ""}>${esc(t)}</option>`).join("");
    return `<form class="mi-form" data-form="especial"><label class="ancha">Misión<input name="titulo" required minlength="4" maxlength="80" value="${esc(e.titulo)}" placeholder="Todos con la Copa: una crónica por cabeza"></label>
      <label>Qué se cuenta<select name="medida">${op(d.medidas.map((m) => [m.k, m.t]), e.medida)}</select></label><label>Cantidad<input type="number" name="objetivo" min="1" max="100" required value="${e.objetivo}"></label>
      <label>Para quién<select name="rol">${op([["todos", "Todo el equipo"], ["redactor", "Redactores"], ["fotografo", "Fotógrafos"]], e.rol)}</select></label>
      <p class="mi-err" role="alert" hidden></p><div class="mi-form-b"><button type="button" class="mi-btn" data-mi="form" data-f="">Cancelar</button><button type="submit" class="mi-btn mi-pri">Guardar</button></div></form>`;
  }
  function delEquipo() {
    if (form === "equipo") return `<form class="mi-form mi-equipo" data-form="equipo">${d.equipo.map((e) => `<label>${esc(e.titulo)}<input type="number" name="${e.k}" min="1" max="5000" required value="${e.objetivo}"></label>`).join("")}<p class="mi-err" role="alert" hidden></p><div class="mi-form-b"><button type="button" class="mi-btn" data-mi="form" data-f="">Cancelar</button><button type="submit" class="mi-btn mi-pri">Guardar</button></div></form>`;
    return `<div class="mi-equipo"><h4>Entre todos ${ADMIN ? '<button type="button" class="ini-link" data-mi="form" data-f="equipo">Cambiar objetivos</button>' : ""}</h4><ul>${d.equipo.map((e) => `<li class="${e.actual >= e.objetivo ? "hecha" : ""}"><span>${esc(e.titulo)}</span><b>${e.actual}<small>/${e.objetivo}</small></b><div class="mi-barra" aria-hidden="true"><i style="width:${Math.min(100, Math.round((e.actual / e.objetivo) * 100))}%"></i></div></li>`).join("")}</ul></div>`;
  }
  function pintar() {
    const c = caja(); if (!c) return;
    if (!d) { c.innerHTML = '<div class="ini-sk ini-sk-lin"></div><div class="ini-sk ini-sk-lin"></div>'; return; }
    c.classList.toggle("perfecta", !ADMIN && d.hechas >= d.total);
    c.innerHTML = (d.aplica ? personal() : responsables()) + delEquipo();
    nuevas = new Set();
  }

  function celebrar() {
    const l = (d.nuevas || []).slice(); if (!l.length) return;
    nuevas = new Set(l);
    const ms = d.misiones.concat(d.especial || []).filter((m) => l.includes(m.id));
    const perfecta = d.hechas >= d.total && l.some((x) => x !== "especial");
    const op = { tipo: "mision", clave: "mision", titulo: perfecta ? "¡Semana perfecta!" : ms.length === 1 ? ms[0].titulo : `${ms.length} misiones conseguidas`, texto: perfecta ? "Has conseguido todas tus misiones" : `Misión conseguida. Llevas ${d.hechas} de ${d.total}`, ir };
    if (window.EOF && EOF.notiVivo) EOF.notiVivo(op);
    document.dispatchEvent(new CustomEvent("eof:ruta-refrescar"));
  }
  async function cargar(siPasa = 0) {
    if (pidiendo || Date.now() - leido < siPasa) return;
    pidiendo = true;
    try { const r = await apiFetch("/api/me/misiones"); if (r && r.equipo) { d = r; leido = Date.now(); if (d.aplica) celebrar(); if (!form) pintar(); } }
    catch (e) { const c = !d && caja(); if (c) c.innerHTML = '<p class="mi-fallo">No se han podido cargar las misiones. <button type="button" class="ini-link" data-mi="recargar">Reintentar</button></p>'; }
    pidiendo = false;
  }
  function ir() {
    eofIrASeccion("inicio", new URLSearchParams());
    setTimeout(() => { const c = document.getElementById("misiones"); if (c) c.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); }, 250);
  }
  const guardar = async (ruta, method, cuerpo) => { const r = await apiFetch(ruta, { method, ...(cuerpo ? { body: JSON.stringify(cuerpo) } : {}) }); d = r; form = ""; leido = Date.now(); pintar(); };

  document.addEventListener("click", async (e) => {
    const b = e.target.closest("#misiones [data-mi]"); if (!b) return;
    const k = b.dataset.mi;
    if (k === "ir") eofIrASeccion(b.dataset.ir, new URLSearchParams());
    else if (k === "recargar") cargar();
    else if (k === "persona") { if (window.EOFCargos) EOFCargos.abrir(Number(b.dataset.id), "info"); }
    else if (k === "form") { form = form === b.dataset.f ? "" : b.dataset.f; pintar(); const i = document.querySelector("#misiones .mi-form input"); if (i) i.focus(); }
    else if (k === "cambiar" || k === "quitar") {
      const ok = await EOF.confirmar(k === "cambiar" ? "¿Cambiar esta misión por otra parecida? Solo se puede una vez por semana." : "¿Quitar la misión especial de esta semana?", { textoConfirmar: k === "cambiar" ? "Cambiarla" : "Quitarla" });
      if (!ok) return;
      try { await (k === "cambiar" ? guardar("/api/me/misiones/cambiar", "POST", { id: b.dataset.id }) : guardar("/api/misiones/especial", "DELETE")); } catch (x) { EOF.toast(x.message, "error"); }
    }
  });
  document.addEventListener("submit", async (e) => {
    const f = e.target.closest("#misiones [data-form]"); if (!f) return;
    e.preventDefault();
    const v = Object.fromEntries(new FormData(f)), b = f.querySelector("[type=submit]"), err = f.querySelector(".mi-err");
    ["objetivo", "pub", "par", "fot"].forEach((k) => { if (k in v) v[k] = Number(v[k]); });
    b.disabled = true; err.hidden = true;
    try { await guardar("/api/misiones/" + f.dataset.form, "PUT", v); EOF.toast("Guardado. El equipo ya lo ve.", "exito"); }
    catch (x) { err.textContent = x.message; err.hidden = false; b.disabled = false; }
  });

  // Cuándo se mira: al ver Inicio, poco después de hacer algo en el panel y cada 5 minutos con la pestaña a la vista.
  document.addEventListener("eof:inicio-montado", () => { pintar(); cargar(20000); });
  document.addEventListener("eof:inicio-visible", () => cargar(20000));
  if (!ADMIN && typeof window.apiFetch === "function") {
    const original = window.apiFetch; let t = null;
    window.apiFetch = Object.assign(function (ruta, o) {
      const r = original.apply(this, arguments);
      if (String((o && o.method) || "GET").toUpperCase() !== "GET" && /^\/api\/(articles|results|media|galer|match-gallery|rumores|club-info|admin\/club-info)/.test(String(ruta)))
        Promise.resolve(r).then(() => { clearTimeout(t); t = setTimeout(() => cargar(), 2500); }, () => {});
      return r;
    }, original);
  }
  setInterval(() => { if (!document.hidden) cargar(300000); }, 60000);
  if (document.getElementById("iniMisiones")) pintar();
  setTimeout(() => cargar(20000), 1200);
  window.EOFMisiones = { ir, recargar: cargar };
})();
