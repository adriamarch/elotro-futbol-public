// ---------- Acreditaciones anuales (dentro de Acreditaciones) ----------
// Quién la ha pedido, con todos sus datos para copiar. Depende de apiFetch (admin.js).
(function () {
  "use strict";
  const caja = document.getElementById("acredAnuales");
  const vista = document.getElementById("formAcredVista");
  if (!caja || !vista) return;
  const esc = (t) => String(t == null ? "" : t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const ESTADOS = { si: "Por solicitar", solicitada: "Solicitada", concedida: "Concedida", denegada: "Denegada", enviada: "Sin responder", no: "No la quiere" };
  const campos = (o) => [["Nombre", o.nombre], ["Correo", o.email], ["DNI / NIE", o.dni], ["Cargo", o.cargo], ["Funciones", o.funciones], ["Temporada", o.temporada],
    ["Partidos acreditados", o.partidos.map((p) => p.equipo + ": " + p.partido).join("\n")]].filter((c) => c[1]);
  let lista = [];

  const boton = (datos, texto) => `<button type="button" class="acred-btn acred-btn-sec" ${datos}>${texto}</button>`;
  function ficha(o) {
    const filas = campos(o).map(([k, v], i) => `<div style="display:flex;gap:10px;align-items:flex-start;padding:6px 0;border-top:1px solid rgba(128,128,128,.25);">
      <div style="flex:1;min-width:0;overflow-wrap:anywhere;"><small style="opacity:.7;">${k}</small><div style="white-space:pre-line;">${esc(v)}</div></div>
      ${boton(`data-copiar="${o.id}" data-campo="${i}" aria-label="Copiar ${k}"`, "Copiar")}</div>`).join("");
    const acciones = o.estado === "enviada" || o.estado === "no" ? "" : ["si", "solicitada", "concedida", "denegada"]
      .filter((e) => e !== o.estado).map((e) => boton(`data-estado="${e}" data-id="${o.id}"`, "Marcar: " + ESTADOS[e].toLowerCase())).join("");
    return `<details ${o.estado === "si" ? "open" : ""} style="border:1px solid rgba(128,128,128,.35);border-radius:10px;padding:10px 14px;margin-top:8px;">
      <summary style="cursor:pointer;"><strong>${esc(o.nombre)}</strong>, ${esc(o.cargo)} (${ESTADOS[o.estado] || esc(o.estado)})</summary>
      ${filas}<div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:10px;">${boton(`data-copiar="${o.id}"`, "Copiar todo")}${acciones}</div></details>`;
  }
  function pintar() {
    caja.hidden = !lista.length;
    const pendientes = lista.filter((o) => o.estado === "si").length;
    const orden = Object.keys(ESTADOS);
    caja.innerHTML = `<section style="margin:0 0 18px;" aria-label="Acreditaciones anuales"><h4 style="margin:0;">Acreditaciones anuales${pendientes ? `: ${pendientes} por solicitar` : ""}</h4>
      ${[...lista].sort((a, b) => orden.indexOf(a.estado) - orden.indexOf(b.estado)).map(ficha).join("")}</section>`;
  }
  async function cargar() {
    try {
      const res = await apiFetch("/api/acreditaciones/anual");
      if (!res.ok) return;
      lista = (await res.json()).anuales || [];
      pintar();
    } catch (e) { console.error("[acreditaciones anuales]", e); }
  }
  caja.addEventListener("click", async (ev) => {
    const b = ev.target.closest("button");
    if (!b) return;
    if (b.dataset.copiar) {
      const o = lista.find((x) => String(x.id) === b.dataset.copiar);
      const c = campos(o);
      const texto = b.dataset.campo !== undefined ? c[Number(b.dataset.campo)][1] : c.map(([k, v]) => k + ": " + v).join("\n");
      const antes = b.textContent;
      try { await navigator.clipboard.writeText(texto); b.textContent = "Copiado"; }
      catch { b.textContent = "No se pudo copiar"; }
      setTimeout(() => { b.textContent = antes; }, 1500);
    } else if (b.dataset.estado) {
      b.disabled = true;
      try {
        await apiFetch("/api/acreditaciones/anual/" + b.dataset.id, { method: "PATCH", body: JSON.stringify({ estado: b.dataset.estado }) });
      } catch (e) { console.error("[acreditaciones anuales]", e); }
      cargar();
    }
  });
  new MutationObserver(() => { if (!vista.hidden) cargar(); }).observe(vista, { attributes: true, attributeFilter: ["hidden"] });
  if (!vista.hidden) cargar();
})();
