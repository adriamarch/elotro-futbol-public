// Lazo negro sobre el logo del panel: solo lo ve la persona a la que se le concedió una excepcionalidad de
// actividad por el fallecimiento de un familiar, durante 48 h (GET /api/me/luto). Nadie más lo ve.
(function () {
  "use strict";
  const LAZO_SVG = '<svg class="luto-lazo" viewBox="0 0 32 46" aria-hidden="true" focusable="false"><g fill="none"><path stroke="#fff" stroke-width="8" stroke-linecap="square" d="M8.4 41.5C13 30 23.5 18 23.5 10 23.5 5.5 20.3 3.8 16 3.8S8.5 5.5 8.5 10C8.5 18 19 30 23.6 41.5"/><path stroke="#000" stroke-width="5.6" stroke-linecap="square" d="M8.4 41.5C13 30 23.5 18 23.5 10 23.5 5.5 20.3 3.8 16 3.8S8.5 5.5 8.5 10C8.5 18 19 30 23.6 41.5"/></g></svg>';
  const LAZO_CSS = ".luto-logo{position:relative;display:inline-flex;flex:none}.luto-lazo{position:absolute;left:-8%;bottom:-14%;width:36%;min-width:15px;max-width:26px;height:auto;transform:rotate(13deg);transform-origin:50% 25%;filter:drop-shadow(0 1px 1.5px rgba(0,0,0,.38));pointer-events:none;animation:lutoEntra .7s cubic-bezier(.2,.9,.3,1.2) both}@keyframes lutoEntra{from{opacity:0;transform:rotate(13deg) translateY(-6px) scale(.6)}to{opacity:1;transform:rotate(13deg)}}@media(prefers-reduced-motion:reduce){.luto-lazo{animation:none}}";
  async function pintar() {
    try {
      if (typeof apiFetch !== "function") return;
      const r = await apiFetch("/api/me/luto");
      if (!r || !r.luto) return;
      const img = document.querySelector(".brand-admin img");
      if (!img || img.parentNode.classList.contains("luto-logo")) return;
      if (!document.getElementById("lutoCss")) {
        const st = document.createElement("style");
        st.id = "lutoCss";
        st.textContent = LAZO_CSS;
        document.head.appendChild(st);
      }
      const w = document.createElement("span");
      w.className = "luto-logo";
      w.title = "Un abrazo muy fuerte de parte de todo el equipo";
      img.parentNode.insertBefore(w, img);
      w.appendChild(img);
      w.insertAdjacentHTML("beforeend", LAZO_SVG);
    } catch (e) { /* sin lazo */ }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", pintar); else pintar();
})();
