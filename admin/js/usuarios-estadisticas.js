// ---------- Usuarios: cifras de actividad para el filtro «Sin actividad» de Colaboradores ----------
// Solo Responsables. Ya NO pinta ninguna columna en la tabla de Usuarios: únicamente pide las cifras de cada persona
// (noticias publicadas y galerías de partido) y se las ofrece a admin.js (filtro «Sin actividad»).
// Datos: GET /api/users/estadisticas-resumen (una sola petición para todo el equipo, caché de 2 minutos).
(function () {
  "use strict";
  const TTL = 2 * 60 * 1000;
  let datos = null;      // { t, d }
  let pidiendo = null;   // promesa en curso

  const soyAdmin = () => typeof USER !== "undefined" && !!USER && USER.rol === "admin";

  async function cargar(forzar) {
    if (!soyAdmin() || typeof apiFetch !== "function") return;
    if (!forzar && datos && !datos.error && Date.now() - datos.t < TTL) return;
    if (pidiendo) return pidiendo;
    pidiendo = (async () => {
      try {
        const d = await apiFetch("/api/users/estadisticas-resumen");
        datos = { t: Date.now(), d };
      } catch {
        datos = { t: Date.now(), d: null, error: true };
      }
      pidiendo = null;
      // El filtro «Sin actividad» de Colaboradores depende de estos datos: se le avisa al llegar.
      try { window.dispatchEvent(new CustomEvent("eof:usuarios-actividad")); } catch { /* sin eventos */ }
    })();
    return pidiendo;
  }

  function iniciar() {
    if (!soyAdmin()) return;
    cargar(false);
    // Al volver a la pestaña Usuarios se renueva si la caché ha caducado.
    document.addEventListener("click", (e) => {
      if (e.target.closest && e.target.closest('[data-tab="redactores"], [data-subtab="redactores"]')) cargar(false);
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", iniciar); else iniciar();

  // Noticias publicadas y galerías de partido de una persona. null = todavía no se sabe (datos sin cargar,
  // error o consulta incompleta en el servidor): quien filtre por «cero» no debe fiarse de un valor desconocido.
  function actividad(id) {
    if (!datos || datos.error || !datos.d || datos.d.actividad_ok !== true) return null;
    const u = (datos.d.usuarios || {})[String(Number(id))];
    return { publicaciones: Number(u && u.publicaciones) || 0, galerias: Number(u && u.galerias) || 0 };
  }
  window.EOFUsuariosEstadisticas = { recargar: () => cargar(true), cargar: () => cargar(false), actividad };
})();
