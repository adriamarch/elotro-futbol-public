// ---------- Notificaciones «en vivo» del panel ----------
// Tarjetas que van llegando solas mientras trabajas (un pendiente nuevo, algo urgente…). Son distintas de los
// avisos breves de siempre (EOF.toast, abajo a la derecha, para «guardado», «error»…):
//   · salen ARRIBA a la derecha (en móvil, arriba a todo lo ancho), nunca encima de los avisos normales;
//   · cada tipo tiene su color y su icono (revisión, acreditaciones, ediciones, feedback, sin cubrir…);
//   · se pueden pulsar para ir directamente a donde toca, se pausan al pasar el ratón y llevan barra de tiempo;
//   · si llega otra del mismo tipo sustituye a la anterior (no se apilan repetidas) y como mucho se ven 3 a la vez.
// Uso:  EOF.notiVivo({ tipo: "revision", titulo: "2 noticias en revisión", texto: "Nuevo pendiente",
//                      detalle: "Ahora hay 5 en total", urgente: false, ir: () => {...}, duracion: 9000, clave: "revision" });
// Sin dependencias; si la página no lo carga, quien lo llama usa EOF.toast.
(function () {
  "use strict";
  window.EOF = window.EOF || {};
  if (typeof window.EOF.notiVivo === "function") return;

  const MAX_VISIBLES = 3;
  const DURACION_POR_DEFECTO = 9000;
  const DURACION_URGENTE = 14000;

  const svg = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  // Cada tipo: etiqueta corta que se ve arriba de la tarjeta + icono. El color lo pone el CSS con [data-tipo].
  const TIPOS = {
    revision: { etiqueta: "Revisión", ico: svg('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/><path d="m9 15 2 2 4-4"/>') },
    acreditaciones: { etiqueta: "Acreditaciones", ico: svg('<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="11" r="2.2"/><path d="M5.5 17c.6-1.7 2-2.5 3.5-2.5s2.9.8 3.5 2.5M15 9h3M15 13h3"/>') },
    ediciones: { etiqueta: "Edición", ico: svg('<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>') },
    feedback: { etiqueta: "Feedback", ico: svg('<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><path d="m9 10 2 2 4-4"/>') },
    sincubrir: { etiqueta: "Partido sin cubrir", ico: svg('<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/>') },
    anulados: { etiqueta: "Partido anulado", ico: svg('<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18M10 14l4 4M14 14l-4 4"/>') },
    fichas: { etiqueta: "Ficha de equipo", ico: svg('<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M12 8.5v4M12 15.5h.01"/>') },
    mision: { etiqueta: "Misiones", ico: svg('<path d="m12 3 2.7 5.7 6.3.8-4.6 4.3 1.2 6.2-5.6-3.1-5.6 3.1 1.2-6.2L3 9.5l6.3-.8z"/>') },
    rumores: { etiqueta: "Rumores", ico: svg('<path d="M4 8h14M14 4l4 4-4 4M20 16H6M10 12l-4 4 4 4"/>') },
    sebusca: { etiqueta: "Se busca", ico: svg('<path d="M3 11v2a1 1 0 0 0 1 1h2l5 4V6L6 10H4a1 1 0 0 0-1 1z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/>') },
    jornadas: { etiqueta: "Jornada", ico: svg('<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18M12 13v3M12 19h.01"/>') },
    urgente: { etiqueta: "Urgente", ico: svg('<path d="M12 2 2 20h20z" /><path d="M12 9v5M12 17.5h.01"/>') },
    general: { etiqueta: "Aviso", ico: svg('<path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/>') },
  };
  const ICO_FLECHA = svg('<path d="m9 6 6 6-6 6"/>');
  const ICO_CERRAR = svg('<path d="M18 6 6 18M6 6l12 12"/>');

  let pila = null;
  function obtenerPila() {
    if (pila && pila.isConnected) return pila;
    pila = document.getElementById("eof-noti-vivo");
    if (!pila) {
      pila = document.createElement("div");
      pila.id = "eof-noti-vivo";
      pila.className = "eof-nv-pila";
      pila.setAttribute("aria-label", "Notificaciones en vivo");
      document.body.appendChild(pila);
    }
    return pila;
  }

  const hora = () => {
    try { return new Date().toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" }); } catch { return ""; }
  };

  function quitar(tarjeta, sinAnimacion) {
    if (!tarjeta || tarjeta.__quitando) return;
    tarjeta.__quitando = true;
    clearTimeout(tarjeta.__t);
    if (sinAnimacion) { tarjeta.remove(); return; }
    tarjeta.classList.remove("eof-nv-visible");
    tarjeta.classList.add("eof-nv-saliendo");
    setTimeout(() => tarjeta.remove(), 320);
  }

  function mostrar(op) {
    const tipo = TIPOS[op.tipo] ? op.tipo : "general";
    const def = TIPOS[tipo];
    const urgente = !!op.urgente;
    const duracion = Math.max(3000, Number(op.duracion) || (urgente ? DURACION_URGENTE : DURACION_POR_DEFECTO));
    const clave = String(op.clave || tipo);
    const p = obtenerPila();

    // Una del mismo tipo sustituye a la anterior (sin animación de salida para que no «salte» la pila).
    p.querySelectorAll(".eof-nv").forEach((t) => { if (t.dataset.clave === clave) quitar(t, true); });
    // Máximo visible: se retiran las más antiguas (están al final).
    const vivas = Array.from(p.querySelectorAll(".eof-nv:not(.eof-nv-saliendo)"));
    while (vivas.length >= MAX_VISIBLES) quitar(vivas.pop());

    const t = document.createElement("div");
    t.className = "eof-nv" + (urgente ? " eof-nv-urgente" : "");
    t.dataset.tipo = tipo;
    t.dataset.clave = clave;
    t.setAttribute("role", urgente ? "alert" : "status");
    t.style.setProperty("--nv-dur", duracion + "ms");

    const clicable = typeof op.ir === "function";
    const main = document.createElement(clicable ? "button" : "div");
    if (clicable) main.type = "button";
    main.className = "eof-nv-main";

    const icono = document.createElement("span");
    icono.className = "eof-nv-icono";
    icono.innerHTML = def.ico;

    const textos = document.createElement("span");
    textos.className = "eof-nv-textos";
    const cab = document.createElement("span");
    cab.className = "eof-nv-cab";
    const punto = document.createElement("i");
    punto.className = "eof-nv-punto";
    const eti = document.createElement("span");
    eti.className = "eof-nv-etiqueta";
    eti.textContent = (urgente ? "Urgente · " : "En vivo · ") + def.etiqueta;
    const hr = document.createElement("span");
    hr.className = "eof-nv-hora";
    hr.textContent = hora();
    cab.append(punto, eti, hr);

    const tit = document.createElement("span");
    tit.className = "eof-nv-titulo";
    tit.textContent = op.titulo || def.etiqueta;
    textos.append(cab, tit);
    if (op.texto) {
      const tx = document.createElement("span");
      tx.className = "eof-nv-texto";
      tx.textContent = op.texto;
      textos.append(tx);
    }
    if (op.detalle) {
      const dt = document.createElement("span");
      dt.className = "eof-nv-detalle";
      dt.textContent = op.detalle;
      textos.append(dt);
    }
    main.append(icono, textos);
    if (clicable) {
      const cta = document.createElement("span");
      cta.className = "eof-nv-cta";
      cta.innerHTML = `<span>Ver</span>${ICO_FLECHA}`;
      main.append(cta);
      main.addEventListener("click", () => { quitar(t); try { op.ir(); } catch { /* destino no disponible */ } });
    } else {
      main.addEventListener("click", () => quitar(t));
    }

    const x = document.createElement("button");
    x.type = "button";
    x.className = "eof-nv-x";
    x.setAttribute("aria-label", "Cerrar notificación");
    x.innerHTML = ICO_CERRAR;
    x.addEventListener("click", (e) => { e.stopPropagation(); quitar(t); });

    const barra = document.createElement("span");
    barra.className = "eof-nv-barra";
    barra.setAttribute("aria-hidden", "true");

    t.append(main, x, barra);

    // Cuenta atrás con pausa al pasar el ratón o al enfocar con el teclado.
    let restante = duracion, inicio = 0;
    const arrancar = () => { inicio = Date.now(); clearTimeout(t.__t); t.__t = setTimeout(() => quitar(t), restante); t.classList.remove("eof-nv-pausada"); };
    const pausar = () => { if (!inicio) return; clearTimeout(t.__t); restante = Math.max(1200, restante - (Date.now() - inicio)); inicio = 0; t.classList.add("eof-nv-pausada"); };
    t.addEventListener("mouseenter", pausar);
    t.addEventListener("mouseleave", arrancar);
    t.addEventListener("focusin", pausar);
    t.addEventListener("focusout", arrancar);

    p.insertBefore(t, p.firstChild);
    requestAnimationFrame(() => requestAnimationFrame(() => t.classList.add("eof-nv-visible")));
    arrancar();
    return () => quitar(t);
  }

  function notiVivo(op) {
    op = op || {};
    // Si hay una celebración de racha en pantalla, se espera a que termine (igual que los avisos normales).
    const espera = window.EOF && typeof EOF.esperarRacha === "function" ? EOF.esperarRacha() : null;
    if (espera && typeof espera.then === "function") { espera.then(() => mostrar(op), () => mostrar(op)); return () => {}; }
    return mostrar(op);
  }

  window.EOF.notiVivo = notiVivo;
})();
