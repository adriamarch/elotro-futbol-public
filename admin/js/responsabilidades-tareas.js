// Responsabilidades > tareas de cada área (compartidas entre Responsables).
// Backend: GET/POST /api/responsabilidades/tareas
(function () {
  "use strict";
  const AREAS = {
    respRelaciones: ["relaciones", ["Revisar contactos de prensa de los clubes", "Presentar el medio a un club nuevo", "Pedir acreditaciones de temporada"]],
    respRrhh: ["rrhh", ["Contactar con nuevos colaboradores", "Revisar quién lleva semanas sin publicar", "Buscar fotógrafos para clubes sin cubrir"]],
    respRedaccion: ["redaccion", ["Repartir las previas de la jornada", "Revisar crónicas pendientes", "Proponer una entrevista"]],
    respFotografia: ["fotografia", ["Repartir los partidos del fin de semana", "Revisar galerías sin publicar", "Dar feedback a los fotógrafos"]],
    respRedes: ["redes", ["Revisar las estadísticas de la semana", "Apuntar los seguidores del mes", "Responder mensajes y menciones"]],
  };
  const esc = (t) => String(t == null ? "" : t).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const hoy = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid" }).format(new Date());
  let datos = null, error = "", ocupado = false;

  function pintar() {
    for (const [sub, [area, ideas]] of Object.entries(AREAS)) {
      const cont = document.getElementById(`rt-${area}`);
      if (!cont) continue;
      if (!datos) { cont.innerHTML = `<p class="solicitudes-vacio">${esc(error || "Cargando tareas…")}</p>`; continue; }
      const lista = datos.tareas.filter((t) => t.area === area)
        .sort((a, b) => a.hecha - b.hecha || (a.fecha || "9999").localeCompare(b.fecha || "9999"));
      const filas = lista.map((t) => {
        const vence = !t.hecha && t.fecha && t.fecha < hoy();
        const quien = (datos.admins.find((x) => x.id === t.admin) || {}).nombre || "Sin asignar";
        return `<li class="rt-fila${t.hecha ? " hecha" : ""}${vence ? " vencida" : ""}">
          <input type="checkbox" data-rt="hecha" data-id="${esc(t.id)}" ${t.hecha ? "checked" : ""} aria-label="Hecha">
          <span><b>${esc(t.texto)}</b><small>${esc(quien)}${t.fecha ? ` · ${esc(t.fecha.split("-").reverse().join("/"))}` : ""}${t.mensual ? " · cada mes" : ""}${vence ? " · atrasada" : ""}</small></span>
          <button type="button" data-rt="borrar" data-id="${esc(t.id)}" aria-label="Borrar">✕</button></li>`;
      }).join("");
      cont.innerHTML = `<form class="rt-form" data-area="${area}">
          <input name="texto" maxlength="200" required placeholder="Nueva tarea">
          <select name="admin" aria-label="Responsable"><option value="0">Sin asignar</option>${datos.admins.map((a) => `<option value="${a.id}">${esc(a.nombre)}</option>`).join("")}</select>
          <input type="date" name="fecha" aria-label="Fecha límite">
          <label><input type="checkbox" name="mensual"> Cada mes</label>
          <button class="resp-btn">Añadir</button></form>
        <div class="rt-ideas">${ideas.filter((i) => !lista.some((t) => t.texto === i)).map((i) => `<button type="button" data-rt="idea" data-area="${area}">${esc(i)}</button>`).join("")}</div>
        ${filas ? `<ul class="rt-lista">${filas}</ul>` : `<p class="solicitudes-vacio">Todavía no hay tareas en esta área.</p>`}`;
    }
  }

  async function pedir(cuerpo) {
    if (ocupado) return;
    ocupado = true;
    try {
      const d = await apiFetch("/api/responsabilidades/tareas", cuerpo ? { method: "POST", body: JSON.stringify(cuerpo) } : undefined);
      if (!d || !Array.isArray(d.tareas)) throw new Error("No se han podido cargar las tareas.");
      datos = d; error = "";
    } catch (err) {
      error = err.message;
      if (datos) try { window.EOF.toast(error, "error", 4000); } catch { /* sin toast */ }
    }
    ocupado = false;
    pintar();
  }

  function iniciar() {
    for (const [sub, [area]] of Object.entries(AREAS)) {
      const panel = document.getElementById(`subpanel-${sub}`);
      if (!panel) continue;
      panel.insertAdjacentHTML("afterbegin", `<section class="info-seccion"><h4 class="info-titulo">Tareas del área</h4><div id="rt-${area}"></div></section>`);
      const boton = document.querySelector(`#subtabsResponsabilidades [data-subtab="${sub}"]`);
      if (boton) boton.addEventListener("click", () => pedir());
      panel.addEventListener("submit", (e) => {
        const f = e.target.closest(".rt-form");
        if (!f) return;
        e.preventDefault();
        const v = new FormData(f);
        pedir({ accion: "crear", area: f.dataset.area, texto: v.get("texto"), admin: Number(v.get("admin")), fecha: v.get("fecha"), mensual: v.has("mensual") });
      });
      panel.addEventListener("click", (e) => {
        const b = e.target.closest("[data-rt]");
        if (!b) return;
        if (b.dataset.rt === "idea") pedir({ accion: "crear", area: b.dataset.area, texto: b.textContent });
        else if (b.dataset.rt === "hecha") pedir({ accion: "hecha", id: b.dataset.id, hecha: b.checked });
        else if (window.confirm("¿Borrar esta tarea?")) pedir({ accion: "borrar", id: b.dataset.id });
      });
    }
    pintar();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", iniciar); else iniciar();
})();
