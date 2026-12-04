// ---------- Formulario obligatorio al entrar al panel ----------
// Si un Responsable ha fijado un formulario obligatorio (ajuste "formulario_obligatorio" y formulario ACTIVO, ver
// formularioObligatorioPendiente en el Worker), quien aún no lo ha rellenado ve al abrir el panel una pantalla
// que tapa todo y no se puede cerrar: solo desaparece al enviarlo. La respuesta es anónima (no se liga a la cuenta).
// Si no se puede consultar (sin conexión, servidor caído) NO se bloquea a nadie.
// Depende de globales de admin.js: USER y apiFetch. Pinta los tipos de campo del constructor de formularios.
(function () {
  "use strict";
  if (typeof USER === "undefined" || !USER || typeof apiFetch !== "function") return;
  if (document.getElementById("foOverlay")) return;

  const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const TIPOS_INPUT = { texto: "text", email: "email", telefono: "tel", numero: "number", fecha: "date" };

  const css = `
  #foOverlay{position:fixed;inset:0;z-index:2147483000;display:flex;align-items:flex-start;justify-content:center;overflow-y:auto;overscroll-behavior:contain;padding:max(16px,env(safe-area-inset-top)) 14px max(32px,env(safe-area-inset-bottom));background:radial-gradient(900px 420px at 50% -80px,rgba(200,16,46,.22),rgba(200,16,46,0) 70%),rgba(8,18,40,.86);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);font-family:inherit;animation:foFade .25s ease-out both}
  #foOverlay *,#foOverlay *::before,#foOverlay *::after{box-sizing:border-box}
  #foOverlay .fo-caja{--fo-fondo:#fff;--fo-texto:#0c1b2e;--fo-suave:#5a6270;--fo-borde:#d5dae3;--fo-campo:#fff;--fo-tarjeta:#f6f8fb;--fo-acento:#c8102e;--fo-acento-suave:rgba(200,16,46,.08);--fo-anillo:rgba(200,16,46,.22);--fo-radio:12px;position:relative;width:100%;max-width:660px;margin:auto;padding:34px 28px 26px;border-radius:20px;background:linear-gradient(var(--fo-acento),var(--fo-acento)) top/100% 6px no-repeat,var(--fo-fondo);color:var(--fo-texto);box-shadow:0 1px 0 rgba(255,255,255,.5) inset,0 30px 70px rgba(0,0,0,.5);line-height:1.5;animation:foSube .4s cubic-bezier(.22,1,.36,1) both}
  @media (prefers-color-scheme:dark){#foOverlay .fo-caja{--fo-fondo:#14233b;--fo-texto:#eef2f8;--fo-suave:#a9b4c6;--fo-borde:#33445f;--fo-campo:#0d1a2e;--fo-tarjeta:#101f35;--fo-acento:#ff5a70;--fo-acento-suave:rgba(255,90,112,.12);--fo-anillo:rgba(255,90,112,.3)}}
  #foOverlay h2{margin:0 0 8px;font-size:1.5rem;line-height:1.2;letter-spacing:-.01em;font-weight:800}
  #foOverlay .fo-sub{margin:0;color:var(--fo-suave);font-size:.98rem;line-height:1.55}
  #foOverlay .fo-aviso{margin:18px 0 6px;padding:12px 14px 12px 16px;border-radius:12px;background:var(--fo-acento-suave);border-left:4px solid var(--fo-acento);font-size:.87rem;line-height:1.5}
  #foOverlay .fo-campo{display:block;width:100%;margin:14px 0 0;padding:18px 18px 16px;border:1px solid var(--fo-borde);border-radius:var(--fo-radio);background:var(--fo-tarjeta);min-width:0;transition:border-color .2s,box-shadow .2s}
  #foOverlay .fo-campo:focus-within{border-color:var(--fo-acento);box-shadow:0 0 0 4px var(--fo-anillo)}
  #foOverlay legend,#foOverlay label.fo-et{display:block;width:100%;padding:0;margin:0 0 4px;font-weight:700;font-size:1rem;line-height:1.35}
  #foOverlay legend{float:left}
  #foOverlay legend+*{clear:both}
  #foOverlay .fo-ayuda{margin:0 0 12px;color:var(--fo-suave);font-size:.84rem;line-height:1.45}
  #foOverlay legend+.fo-op{margin-top:12px}
  #foOverlay .fo-req{color:var(--fo-acento);margin-left:4px;font-weight:800}
  #foOverlay input[type=text],#foOverlay input[type=email],#foOverlay input[type=tel],#foOverlay input[type=number],#foOverlay input[type=date],#foOverlay select,#foOverlay textarea{display:block;width:100%;margin-top:8px;padding:12px 14px;border:1.5px solid var(--fo-borde);border-radius:10px;background:var(--fo-campo);color:var(--fo-texto);font:inherit;font-size:1rem;line-height:1.4;transition:border-color .15s,box-shadow .15s}
  #foOverlay input::placeholder,#foOverlay textarea::placeholder{color:var(--fo-suave);opacity:.7}
  #foOverlay input[type=text]:focus,#foOverlay input[type=email]:focus,#foOverlay input[type=tel]:focus,#foOverlay input[type=number]:focus,#foOverlay input[type=date]:focus,#foOverlay select:focus,#foOverlay textarea:focus{outline:0;border-color:var(--fo-acento);box-shadow:0 0 0 3px var(--fo-anillo)}
  #foOverlay textarea{min-height:110px;resize:vertical}
  #foOverlay .fo-op{position:relative;display:flex;align-items:center;gap:12px;margin:0 0 8px;padding:12px 14px;border:1.5px solid var(--fo-borde);border-radius:10px;cursor:pointer;line-height:1.35;background:var(--fo-campo);transition:border-color .15s,background-color .15s,transform .15s;-webkit-tap-highlight-color:transparent;user-select:none}
  #foOverlay .fo-op:last-child{margin-bottom:0}
  #foOverlay .fo-op:hover{border-color:var(--fo-acento);background:var(--fo-acento-suave)}
  #foOverlay .fo-op:active{transform:scale(.99)}
  #foOverlay .fo-op:has(input:checked){border-color:var(--fo-acento);background:var(--fo-acento-suave);box-shadow:inset 0 0 0 1px var(--fo-acento);font-weight:600}
  #foOverlay .fo-op:has(input:focus-visible){outline:3px solid var(--fo-anillo);outline-offset:2px}
  #foOverlay .fo-op input:is([type=radio],[type=checkbox]){appearance:none;-webkit-appearance:none;flex:none;width:22px;height:22px;margin:0;border:2px solid var(--fo-borde);border-radius:50%;background:var(--fo-campo) center/14px no-repeat;display:grid;place-content:center;cursor:pointer;transition:border-color .15s,background-color .15s,box-shadow .15s}
  #foOverlay .fo-op input[type=checkbox]{border-radius:7px}
  #foOverlay .fo-op:hover input{border-color:var(--fo-acento)}
  #foOverlay .fo-op input:checked{border-color:var(--fo-acento);background-color:var(--fo-acento)}
  #foOverlay .fo-op input[type=radio]:checked{box-shadow:inset 0 0 0 4px var(--fo-campo)}
  #foOverlay .fo-op input[type=checkbox]:checked{background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23fff' stroke-width='3.5' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M5 12.5l4.5 4.5L19 7.5'/%3E%3C/svg%3E")}
  #foOverlay .fo-op input:focus-visible{outline:0}
  #foOverlay .fo-op span{flex:1;min-width:0;overflow-wrap:anywhere}
  #foOverlay .fo-op-otro .fo-otro-et{flex:none}
  #foOverlay .fo-op-otro input.fo-otro-txt{flex:1;min-width:0;width:auto;margin:0;padding:8px 10px;font-size:.95rem}
  #foOverlay .fo-sec{margin:30px 0 0;padding-top:18px;border-top:1px solid var(--fo-borde);font-size:1.05rem;font-weight:800}
  #foOverlay ul{margin:8px 0 0;padding-left:20px}
  #foOverlay a{color:var(--fo-acento);font-weight:600}
  #foOverlay .fo-error{margin:16px 0 0;padding:11px 14px;border-radius:10px;border:1px solid rgba(179,23,46,.4);background:rgba(179,23,46,.08);color:#b3172e;font-weight:600;font-size:.92rem;line-height:1.4;animation:foSacude .35s ease-in-out}
  #foOverlay .fo-error[hidden]{display:none}
  @media (prefers-color-scheme:dark){#foOverlay .fo-error{color:#ff9aa8;border-color:rgba(255,138,154,.4);background:rgba(255,90,112,.12)}}
  #foOverlay .fo-btn{position:sticky;bottom:max(10px,env(safe-area-inset-bottom));display:block;width:100%;margin-top:22px;padding:15px 18px;border:0;border-radius:12px;background:var(--fo-acento);color:#fff;font:inherit;font-weight:800;font-size:1.02rem;letter-spacing:.01em;cursor:pointer;box-shadow:0 8px 22px -6px var(--fo-anillo),0 0 0 6px var(--fo-fondo);transition:filter .15s,transform .15s,box-shadow .15s}
  #foOverlay .fo-btn:hover:not(:disabled){filter:brightness(1.08);transform:translateY(-1px)}
  #foOverlay .fo-btn:active:not(:disabled){transform:translateY(0)}
  #foOverlay .fo-btn:focus-visible{outline:3px solid var(--fo-anillo);outline-offset:3px}
  #foOverlay .fo-btn:disabled{opacity:.6;cursor:progress}
  #foOverlay .fo-ok{text-align:center;padding:28px 0 8px}
  #foOverlay .fo-ok::before{content:"✓";display:grid;place-content:center;width:64px;height:64px;margin:0 auto 18px;border-radius:50%;background:var(--fo-acento);color:#fff;font-size:2rem;font-weight:800;animation:foPop .5s cubic-bezier(.22,1,.36,1) both}
  #foOverlay .fo-ok .fo-btn{position:static;box-shadow:none;margin-top:24px}
  @keyframes foFade{from{opacity:0}to{opacity:1}}
  @keyframes foSube{from{opacity:0;transform:translateY(16px) scale(.98)}to{opacity:1;transform:none}}
  @keyframes foPop{from{transform:scale(.4);opacity:0}to{transform:none;opacity:1}}
  @keyframes foSacude{0%,100%{transform:translateX(0)}25%{transform:translateX(-5px)}75%{transform:translateX(5px)}}
  @media (max-width:520px){#foOverlay{padding-left:8px;padding-right:8px}#foOverlay .fo-caja{padding:28px 16px 20px;border-radius:16px}#foOverlay h2{font-size:1.3rem}#foOverlay .fo-campo{padding:15px 13px 13px}#foOverlay .fo-op{padding:13px 12px}}
  @media (prefers-reduced-motion:reduce){#foOverlay,#foOverlay *{animation:none!important;transition:none!important}}
  body.fo-bloqueado{overflow:hidden}`;

  function campoHTML(c) {
    const id = "fo_" + c.id;
    const req = c.obligatorio ? '<span class="fo-req" aria-hidden="true">*</span>' : "";
    const ayuda = c.ayuda ? `<p class="fo-ayuda">${esc(c.ayuda)}</p>` : "";
    if (c.tipo === "seccion") return `<h3 class="fo-sec">${esc(c.etiqueta)}</h3>${ayuda}`;
    if (c.tipo === "enlaces") return `<div class="fo-campo"><strong>${esc(c.etiqueta)}</strong>${ayuda}<ul>${(c.enlaces || []).map((e) => `<li><a href="${esc(e.url)}" target="_blank" rel="noopener">${esc(e.texto)}</a></li>`).join("")}</ul></div>`;
    const op = (c.opciones || []);
    if (c.tipo === "opcion" || c.tipo === "casillas") {
      const t = c.tipo === "opcion" ? "radio" : "checkbox";
      // «Otras» con texto libre (permitir_otro): una fila más con su propia caja de texto; se guarda como «Otro: texto».
      const otras = c.permitir_otro ? `<label class="fo-op fo-op-otro"><input type="${t}" name="${esc(id)}" value="__otro__"><span class="fo-otro-et">Otras</span><input type="text" class="fo-otro-txt" maxlength="150" placeholder="Escribe cuál" aria-label="Otras: ${esc(c.etiqueta)}" autocomplete="off"></label>` : "";
      return `<fieldset class="fo-campo" data-id="${esc(c.id)}"><legend>${esc(c.etiqueta)}${req}</legend>${ayuda}${op.map((o) => `<label class="fo-op"><input type="${t}" name="${esc(id)}" value="${esc(o)}"><span>${esc(o)}</span></label>`).join("")}${otras}</fieldset>`;
    }
    if (c.tipo === "confirmacion") return `<div class="fo-campo" data-id="${esc(c.id)}"><label class="fo-op"><input type="checkbox" name="${esc(id)}" value="1"><span>${esc(c.etiqueta)}${req}</span></label>${ayuda}</div>`;
    let ctrl;
    if (c.tipo === "parrafo") ctrl = `<textarea id="${esc(id)}" name="${esc(id)}" maxlength="5000"></textarea>`;
    else if (c.tipo === "desplegable") ctrl = `<select id="${esc(id)}" name="${esc(id)}"><option value="">Elige una opción</option>${op.map((o) => `<option value="${esc(o)}">${esc(o)}</option>`).join("")}</select>`;
    else ctrl = `<input id="${esc(id)}" name="${esc(id)}" type="${TIPOS_INPUT[c.tipo] || "text"}" maxlength="300" autocomplete="off">`;
    return `<div class="fo-campo" data-id="${esc(c.id)}"><label class="fo-et" for="${esc(id)}">${esc(c.etiqueta)}${req}</label>${ayuda}${ctrl}</div>`;
  }

  // Recoge las respuestas y valida lo obligatorio. Devuelve { respuestas } o { error }.
  function leer(form, campos) {
    const respuestas = {};
    for (const c of campos) {
      if (c.tipo === "seccion" || c.tipo === "enlaces") continue;
      const nombre = "fo_" + c.id;
      const els = [...form.querySelectorAll(`[name="${nombre}"]`)];
      let v;
      // Si marca «Otras» hay que escribir cuál: se envía como «Otro: texto».
      const otra = (e) => { const t = (e.closest(".fo-op").querySelector(".fo-otro-txt") || {}).value; return t && t.trim() ? "Otro: " + t.trim() : null; };
      if (c.tipo === "casillas" || c.tipo === "opcion") {
        const marcadas = els.filter((e) => e.checked);
        v = [];
        for (const e of marcadas) {
          if (e.value !== "__otro__") { v.push(e.value); continue; }
          const o = otra(e);
          if (!o) return { error: `Escribe cuál en «Otras»: ${c.etiqueta}` };
          v.push(o);
        }
        if (c.tipo === "opcion") v = v[0] || "";
      }
      else if (c.tipo === "confirmacion") v = !!(els[0] && els[0].checked);
      else v = els[0] ? els[0].value.trim() : "";
      const vacio = v === "" || v === false || (Array.isArray(v) && !v.length);
      if (vacio) { if (c.obligatorio) return { error: c.tipo === "confirmacion" ? `Debes marcar: ${c.etiqueta}` : `Falta responder: ${c.etiqueta}` }; continue; }
      respuestas[c.id] = v;
    }
    return { respuestas };
  }

  function mostrar(f) {
    const estilo = document.createElement("style");
    estilo.id = "foEstilo";
    estilo.textContent = css;
    document.head.appendChild(estilo);
    const ov = document.createElement("div");
    ov.id = "foOverlay";
    ov.setAttribute("role", "dialog");
    ov.setAttribute("aria-modal", "true");
    ov.setAttribute("aria-labelledby", "foTitulo");
    ov.innerHTML = `<div class="fo-caja"><h2 id="foTitulo">${esc(f.titulo)}</h2>
      ${f.descripcion ? `<p class="fo-sub">${esc(f.descripcion)}</p>` : ""}
      <p class="fo-aviso">Es obligatorio para seguir usando el panel. Tu respuesta es <strong>anónima</strong>: no queda ligada a tu cuenta.</p>
      <form novalidate>${f.campos.map(campoHTML).join("")}
        <p class="fo-error" role="alert" hidden></p>
        <button type="submit" class="fo-btn">${esc(f.texto_boton || "Enviar")}</button>
      </form></div>`;
    document.body.appendChild(ov);
    document.body.classList.add("fo-bloqueado");
    const form = ov.querySelector("form"), err = ov.querySelector(".fo-error"), btn = ov.querySelector(".fo-btn");
    ov.querySelectorAll(".fo-op-otro").forEach((fila) => {
      const marca = fila.querySelector("input:not(.fo-otro-txt)"), txt = fila.querySelector(".fo-otro-txt");
      txt.addEventListener("focus", () => { marca.checked = true; });
      marca.addEventListener("change", () => { if (marca.checked) txt.focus(); });
    });
    const primero = form.querySelector("input,select,textarea");
    if (primero) primero.focus({ preventScroll: true });
    const cerrar = () => { ov.remove(); estilo.remove(); document.body.classList.remove("fo-bloqueado"); };
    form.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      err.hidden = true;
      const r = leer(form, f.campos);
      if (r.error) { err.textContent = r.error; err.hidden = false; return; }
      btn.disabled = true;
      try {
        await apiFetch("/api/me/formulario-obligatorio", { method: "POST", body: JSON.stringify({ respuestas: r.respuestas }) });
        ov.querySelector(".fo-caja").innerHTML = `<div class="fo-ok"><h2>¡Gracias!</h2><p class="fo-sub">${esc(f.mensaje_final || "Tu respuesta se ha enviado.")}</p><button type="button" class="fo-btn">Entrar al panel</button></div>`;
        ov.querySelector(".fo-btn").addEventListener("click", cerrar);
      } catch (e) {
        err.textContent = (e && e.message) || "No se pudo enviar. Inténtalo de nuevo.";
        err.hidden = false;
        btn.disabled = false;
      }
    });
  }

  async function comprobar() {
    try {
      const r = await apiFetch("/api/me/formulario-obligatorio");
      if (r && r.pendiente && r.formulario && Array.isArray(r.formulario.campos) && r.formulario.campos.length) mostrar(r.formulario);
    } catch { /* sin conexión o servidor caído: no se bloquea a nadie */ }
  }
  comprobar();
})();
