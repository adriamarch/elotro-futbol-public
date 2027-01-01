// Responsabilidades > un registro propio en cada área. Backend: GET/POST /api/responsabilidades/registros
(function () {
  "use strict";
  // sub-pestaña: [área, título, qué, quién, fecha, estados]
  const CFG = {
    respRelaciones: ["relaciones", "Seguimiento de convenios", "Club o entidad", "Persona de contacto", "Próximo paso", ["Por contactar", "En conversaciones", "Acordado", "Descartado"]],
    respRrhh: ["rrhh", "Ausencias y disponibilidad", "Colaborador", "Quién le cubre", "Vuelve el", ["Avisada", "En curso", "Terminada"]],
    respRedaccion: ["redaccion", "Banco de temas", "Tema o idea", "Quién lo hace", "Para el", ["Idea", "Asignado", "En redacción", "Publicado"]],
    respFotografia: ["fotografia", "Material y acreditaciones físicas", "Material (cámara, peto, carné…)", "Quién lo tiene", "Devolver el", ["Disponible", "Prestado", "Devuelto"]],
    respRedes: ["redes", "Colaboraciones y campañas", "Cuenta o campaña", "Persona de contacto", "Próximo paso", ["Por contactar", "Hablando", "En marcha", "Terminada"]],
  };
  const esc = (t) => String(t == null ? "" : t).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  let filas = null, permisos = [], ocupado = false;
  const fecha = (f) => f.split("-").reverse().join("/");
  function htmlPermisos() {
    if (!permisos.length) return `<p class="solicitudes-vacio">Nadie tiene ahora un permiso de inactividad.</p>`;
    return `<ul class="rt-lista">${permisos.map((p) => `<li class="rt-fila"><span><b>${esc(p.nombre)}</b>
      <small>${p.rol === "fotografo" ? "Fotografía" : p.rol === "redactor" ? "Redacción" : "Responsable"} · ${esc(p.causa)} · desde el ${esc(fecha(p.desde))} ${p.hasta ? `hasta el ${esc(fecha(p.hasta))}` : "sin fecha de fin"}</small></span>
      <em>${p.programado ? "Programado" : "De permiso"}</em></li>`).join("")}</ul>`;
  }

  function pintar() {
    for (const [area, , , quien, cuando, estados] of Object.values(CFG)) {
      const el = document.getElementById(`rg-${area}`);
      if (!el) continue;
      if (!filas) { el.innerHTML = `<p class="solicitudes-vacio">Cargando…</p>`; continue; }
      const lista = filas.filter((f) => f.area === area);
      const auto = area === "rrhh" ? `<h5>Con permiso de inactividad</h5>${htmlPermisos()}<h5>Anotadas a mano</h5>` : "";
      el.innerHTML = auto + (lista.length ? `<ul class="rt-lista">${lista.map((f) => `<li class="rt-fila">
        <span><b>${esc(f.titulo)}</b><small>${f.quien ? `${esc(quien)}: ${esc(f.quien)}` : ""}${f.fecha ? ` · ${esc(cuando)} ${esc(f.fecha.split("-").reverse().join("/"))}` : ""}</small></span>
        <select data-rg="${esc(f.id)}" aria-label="Estado">${estados.map((e) => `<option${e === f.estado ? " selected" : ""}>${e}</option>`).join("")}</select>
        <button type="button" data-rg-borrar="${esc(f.id)}" aria-label="Borrar">✕</button></li>`).join("")}</ul>`
        : `<p class="solicitudes-vacio">Todavía no hay nada anotado.</p>`);
    }
  }

  async function pedir(cuerpo) {
    if (ocupado) return false;
    ocupado = true;
    let ok = false;
    try {
      const d = await apiFetch("/api/responsabilidades/registros", cuerpo ? { method: "POST", body: JSON.stringify(cuerpo) } : undefined);
      if (!d || !Array.isArray(d.filas)) throw new Error("No se han podido cargar los datos.");
      filas = d.filas; permisos = d.permisos || []; ok = true;
    } catch (err) {
      try { window.EOF.toast(err.message, "error", 4000); } catch { /* sin toast */ }
    }
    ocupado = false;
    pintar();
    return ok;
  }

  function iniciar() {
    for (const [sub, [area, titulo, que, quien, cuando]] of Object.entries(CFG)) {
      const panel = document.getElementById(`subpanel-${sub}`);
      if (!panel) continue;
      panel.insertAdjacentHTML("beforeend", `<section class="info-seccion"><h4 class="info-titulo">${titulo}</h4>
        <form class="rt-form rg-form"><input name="titulo" maxlength="150" required placeholder="${que}"><input name="quien" maxlength="80" placeholder="${quien}">
        <label>${cuando} <input type="date" name="fecha"></label><button class="resp-btn">Añadir</button></form><div id="rg-${area}"></div></section>`);
      const boton = document.querySelector(`#subtabsResponsabilidades [data-subtab="${sub}"]`);
      if (boton) boton.addEventListener("click", () => pedir());
      panel.addEventListener("submit", async (e) => {
        const f = e.target.closest(".rg-form");
        if (!f) return;
        e.preventDefault();
        if (await pedir({ accion: "crear", area, estado: CFG[sub][5][0], ...Object.fromEntries(new FormData(f)) })) f.reset();
      });
      panel.addEventListener("change", (e) => { const s = e.target.closest("select[data-rg]"); if (s) pedir({ accion: "estado", id: s.dataset.rg, estado: s.value }); });
      panel.addEventListener("click", (e) => {
        const b = e.target.closest("[data-rg-borrar]");
        if (b && window.confirm("¿Borrar esta anotación?")) pedir({ accion: "borrar", id: b.dataset.rgBorrar });
      });
    }
    pintar();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", iniciar); else iniciar();
})();
