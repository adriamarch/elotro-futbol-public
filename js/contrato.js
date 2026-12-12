(async function () {
  const caja = document.getElementById("contrato");
  const token = localStorage.getItem("eof_token");
  const el = (t) => { const d = document.createElement("div"); d.textContent = t; return d.innerHTML; };
  const aviso = (t) => { caja.innerHTML = `<div class="ct-aviso"><h1>Contrato privado</h1><p>${el(t)}</p><a class="ct-btn" href="/admin/login.html">Entrar con mi cuenta</a></div>`; };
  if (!token) return aviso("Solo pueden verlo los colaboradores con una acreditación aprobada.");
  const api = async (opciones) => {
    const r = await fetch(API_URL + "/api/acreditaciones/condiciones", Object.assign({ headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" } }, opciones));
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || "No se ha podido abrir el contrato. Recarga la página.");
    return d;
  };
  let d;
  try { d = await api(); } catch (e) { return aviso(e.message); }

  caja.innerHTML = `<div class="ct-barra"><span id="ctCuenta"></span><progress id="ctProg" value="0"></progress></div>
    <article class="ct-hoja"><header><svg class="ct-escudo" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="46" pathLength="1"/><circle cx="50" cy="50" r="38" pathLength="1"/><path pathLength="1" d="M50 24l8 17 18 2-13 13 4 19-17-10-17 10 4-19-13-13 18-2z"/></svg><h1>Contrato de acreditación</h1><p>ElOtroFútbol y ${el(d.nombre)}. Versión ${el(d.version)}</p></header>${d.html}<footer class="ct-firma"></footer></article>`;
  caja.querySelectorAll("[data-legal]").forEach((s) => { s.textContent = (window.EOF_LEGAL || {})[s.dataset.legal] || ""; });

  const pie = caja.querySelector(".ct-firma");
  const sellar = (f) => {
    caja.querySelector(".ct-barra").remove();
    caja.querySelectorAll(".ct-leido").forEach((x) => x.remove());
    pie.innerHTML = `<p class="ct-rubrica">${el(f.nombre)}</p><p>Firmado el ${new Date(f.firmado_at).toLocaleDateString("es-ES", { dateStyle: "long" })}</p><div class="ct-sello">Firmado</div>`;
  };
  const quieto = matchMedia("(prefers-reduced-motion: reduce)").matches;
  // Cada bloque aparece al llegar a él.
  if (!quieto && "IntersectionObserver" in window) {
    const ver = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("ct-visto"); ver.unobserve(e.target); } }), { rootMargin: "0px 0px -8% 0px" });
    caja.querySelectorAll('.ct-hoja > :not(header), .cond-resumen > *').forEach((x) => { if (!x.matches(".cond-resumen")) { x.classList.add("ct-entra"); ver.observe(x); } });
  }
  const confeti = () => {
    if (quieto) return;
    for (let i = 0; i < 90; i++) {
      const c = document.createElement("i");
      c.className = "ct-confeti";
      c.style.cssText = `left:${Math.random() * 100}vw;background:${["#e3b94a", "#0b2342", "#2f6fed", "#a3262a"][i % 4]};animation-delay:${Math.random() * 0.6}s;--giro:${Math.random() * 900 - 450}deg;--x:${Math.random() * 160 - 80}px`;
      document.body.appendChild(c);
      setTimeout(() => c.remove(), 3800);
    }
  };
  if (d.firma) return sellar(d.firma);

  const titulos = [...caja.querySelectorAll('h3[id^="sec-"]')];
  titulos.forEach((h, i) => {
    let fin = h;
    while (fin.nextElementSibling && !fin.nextElementSibling.matches('h3[id^="sec-"], footer')) fin = fin.nextElementSibling;
    fin.insertAdjacentHTML("afterend", `<label class="ct-leido"><input type="checkbox"> He leído la cláusula ${i + 1}</label>`);
  });
  pie.innerHTML = `<label for="ctNombre">Firma con tu nombre completo</label><input id="ctNombre" class="ct-rubrica" autocomplete="name" placeholder="${el(d.nombre)}">
    <button type="button" class="ct-btn" disabled>Firmar contrato</button><p role="alert"></p>`;
  const casillas = [...caja.querySelectorAll(".ct-leido input")];
  const nombre = pie.querySelector("input"), boton = pie.querySelector("button"), error = pie.querySelector("[role=alert]");
  const pintar = () => {
    const n = casillas.filter((c) => c.checked).length;
    const prog = document.getElementById("ctProg");
    prog.max = casillas.length; prog.value = n;
    document.getElementById("ctCuenta").textContent = `${n} de ${casillas.length} cláusulas leídas`;
    boton.disabled = n < casillas.length || !nombre.value.trim();
    boton.classList.toggle("ct-listo", !boton.disabled);
  };
  caja.addEventListener("input", pintar);
  casillas.forEach((c, i) => c.addEventListener("change", () => {
    if (c.checked && titulos[i + 1]) setTimeout(() => titulos[i + 1].scrollIntoView({ behavior: quieto ? "auto" : "smooth" }), 450);
  }));
  boton.addEventListener("click", async () => {
    boton.disabled = true;
    try { sellar((await api({ method: "POST", body: JSON.stringify({ nombre: nombre.value }) })).firma); confeti(); }
    catch (e) { error.textContent = e.message; boton.disabled = false; }
  });
  pintar();
})();
