// Edición del partido (Resultados > Editar), fuera del Minuto a Minuto:
//  - motivo de la tarjeta;
//  - segunda amarilla: si el jugador ya tenía una, se avisa mientras se escribe y se propone «Doble amarilla»;
//  - revisión FVS / VAR completa (sistema, jugada, resultado) con CAMBIO DE TARJETA: la tarjeta original se
//    corrige sola en el servidor (ver «REVISIÓN DE VÍDEO» en worker/src/index.js) y se puede deshacer;
//  - avisos si las tarjetas del partido no cuadran (dos amarillas sin expulsión, doble sin la primera...).
// admin.js llama a window.EOFRevision en los puntos en los que pinta, carga y guarda un evento.
(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const TARJETAS = ["amarilla", "doble_amarilla", "roja"];
  const NOMBRE = { ninguna: "Sin tarjeta", amarilla: "Amarilla", doble_amarilla: "Segunda amarilla (expulsión)", roja: "Roja directa", tarjeta_anulada: "Anulada" };
  const MOTIVO = { gol: "Gol / no gol", penalti: "Penalti", roja: "Tarjeta roja", amarilla: "Tarjeta amarilla", doble_amarilla: "Segunda amarilla", identidad: "Confusión de identidad", falta: "Falta", fuera_juego: "Fuera de juego", mano: "Mano", otra: "Otra jugada" };
  const DECISION = { revisando: "En revisión", mantiene: "Se mantiene la decisión", cambia: "Se cambia la decisión" };
  const NUEVA = "nueva"; // no había tarjeta: el árbitro la saca tras ver el vídeo
  let EVENTOS = [];
  let editando = null; // revisión que se está editando

  const norm = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const min = (ev) => formatMinutoEvento(ev);
  const orden = (ev) => (Number(ev.minuto) || 0) * 10000 + (Number(ev.minuto_extra) || 0) * 100 + (Number(ev.orden) || 0);
  // Mismo jugador: si los dos llevan nombre manda el nombre; si a uno le falta, el dorsal.
  function mismoJugador(a, b) {
    if (!a || !b || a.equipo !== b.equipo) return false;
    const x = separarDorsalYJugador(a.jugador), y = separarDorsalYJugador(b.jugador);
    if (x.nombre && y.nombre) return norm(x.nombre) === norm(y.nombre);
    return !!x.dorsal && x.dorsal === y.dorsal;
  }
  const competicionFvs = () => {
    const r = typeof EVENTOS_PARTIDO_RESULTADO_OBJ !== "undefined" ? EVENTOS_PARTIDO_RESULTADO_OBJ : null;
    return ((r && r.competicion) || ($("r_competicion") && $("r_competicion").value) || "") === "primera_federacion";
  };
  const nombreEquipo = (lado) => {
    const r = typeof EVENTOS_PARTIDO_RESULTADO_OBJ !== "undefined" ? EVENTOS_PARTIDO_RESULTADO_OBJ : null;
    return (r && (lado === "local" ? r.equipo_local : r.equipo_visitante)) || (lado === "local" ? "Local" : "Visitante");
  };

  // ---------- segunda amarilla ----------
  function amarillaPrevia(cand, idPropio) {
    if (!cand.jugador) return null;
    return EVENTOS.find((e) => e.tipo === "amarilla" && String(e.id) !== String(idPropio || "") && mismoJugador(e, cand)
      && (cand.minuto == null || orden(e) <= orden(cand))) || null;
  }
  const expulsado = (cand, idPropio) => cand.jugador
    ? EVENTOS.find((e) => ["doble_amarilla", "roja"].includes(e.tipo) && String(e.id) !== String(idPropio || "") && mismoJugador(e, cand)) || null : null;
  function candidato() {
    const m = $("ev_minuto").value;
    return {
      equipo: $("ev_equipo").value, minuto: m === "" ? null : Number(m), minuto_extra: Number($("ev_minuto_extra").value) || 0, orden: 99,
      jugador: combinarDorsalYJugador($("ev_dorsal").value, $("ev_jugador").value),
    };
  }
  function pintarAvisoTarjeta() {
    const caja = $("ev_aviso_tarjeta"), tipo = $("ev_tipo").value, id = $("ev_id").value, c = candidato();
    let txt = "";
    if (TARJETAS.includes(tipo) && c.jugador) {
      const previa = amarillaPrevia(c, id), exp = expulsado(c, id);
      if (exp) txt = `${c.jugador} ya figura como expulsado en el ${min(exp)}.`;
      else if (tipo === "amarilla" && previa) txt = `${c.jugador} ya vio una amarilla en el ${min(previa)}. Esta sería la segunda: al guardar podrás registrarla como doble amarilla.`;
      else if (tipo === "doble_amarilla" && !previa) txt = `No consta la primera amarilla de ${c.jugador}. Añádela también para que las tarjetas cuadren.`;
      else if (tipo === "doble_amarilla") txt = `Segunda amarilla y expulsión. La primera fue en el ${min(previa)}.`;
      else if (tipo === "roja" && previa) txt = `Roja directa. Si fue por dos amarillas (la primera, en el ${min(previa)}), elige «Doble amarilla».`;
    }
    caja.textContent = txt;
    caja.hidden = !txt;
  }

  // ---------- revisión y cambio de tarjeta ----------
  // Tarjeta tal y como estaba ANTES de la revisión que se edita (el servidor deshace el cambio y lo rehace).
  function tarjetasElegibles() {
    const lista = EVENTOS.filter((e) => TARJETAS.includes(e.tipo)).map((e) => ({ ...e }));
    if (editando && editando.tarjeta_evento_id && editando.tarjeta_antes !== "ninguna") {
      const actual = EVENTOS.find((e) => String(e.id) === String(editando.tarjeta_evento_id));
      const ya = lista.find((e) => String(e.id) === String(editando.tarjeta_evento_id));
      if (ya) ya.tipo = editando.tarjeta_antes;
      else if (actual) lista.push({ ...actual, tipo: editando.tarjeta_antes });
    } else if (editando && editando.tarjeta_antes === "ninguna") {
      const i = lista.findIndex((e) => String(e.id) === String(editando.tarjeta_evento_id));
      if (i >= 0) lista.splice(i, 1); // la creó esta misma revisión
    }
    return lista.sort((a, b) => orden(a) - orden(b));
  }
  const elegida = () => tarjetasElegibles().find((e) => String(e.id) === $("ev_tarjeta_evento").value) || null;

  function pintarSelectorTarjetas(valor) {
    const sel = $("ev_tarjeta_evento");
    const lista = tarjetasElegibles();
    sel.innerHTML = `<option value="">Ninguna (se cambia un gol, un penalti…)</option>`
      + lista.map((e) => `<option value="${e.id}">${escapeHtml(`${min(e)} · ${NOMBRE[e.tipo]} · ${e.jugador || "sin nombre"} (${nombreEquipo(e.equipo)})`)}</option>`).join("")
      + `<option value="${NUEVA}">No había tarjeta: se saca tras la revisión</option>`;
    if (valor !== undefined) sel.value = valor;
    if (sel.selectedIndex < 0) sel.value = "";
  }
  function pintarOpcionesDespues(valor) {
    const t = elegida(), nueva = $("ev_tarjeta_evento").value === NUEVA, sel = $("ev_tarjeta_despues");
    let ops = [];
    if (nueva) ops = ["roja", "amarilla", "doble_amarilla"];
    else if (t) {
      const otraAmarilla = EVENTOS.some((e) => e.tipo === "amarilla" && String(e.id) !== String(t.id) && mismoJugador(e, t) && orden(e) <= orden(t));
      if (t.tipo === "roja") ops = otraAmarilla ? ["doble_amarilla", "ninguna", "amarilla", "roja"] : ["amarilla", "ninguna", "roja"];
      else if (t.tipo === "amarilla") ops = otraAmarilla ? ["roja", "ninguna", "doble_amarilla", "amarilla"] : ["roja", "ninguna", "amarilla"];
      else ops = ["ninguna", "roja", "amarilla", "doble_amarilla"];
    }
    sel.innerHTML = ops.map((o) => {
      const txt = o === "ninguna"
        ? (t && t.tipo === "doble_amarilla" ? "Se anula la segunda amarilla: sigue en el campo" : "Se anula la tarjeta")
        : t && o === t.tipo ? `${NOMBRE[o]}: igual, pero para otro jugador` : NOMBRE[o];
      return `<option value="${o}">${escapeHtml(txt)}</option>`;
    }).join("");
    if (valor && ops.includes(valor)) sel.value = valor;
  }
  function pintarQuien(rellenar) {
    const t = elegida(), nueva = $("ev_tarjeta_evento").value === NUEVA, hay = !!t || nueva;
    $("ev_tarjeta_despues_wrap").hidden = !hay;
    $("ev_tarjeta_quien").hidden = !hay;
    $("ev_tarjeta_jugador_label").textContent = nueva ? "Jugador que ve la tarjeta" : "Jugador (cámbialo si era otro)";
    if (rellenar) {
      $("ev_tarjeta_jugador").value = t ? t.jugador || "" : nueva ? combinarDorsalYJugador($("ev_dorsal").value, $("ev_jugador").value) || "" : "";
      $("ev_tarjeta_equipo").value = t ? t.equipo : $("ev_equipo").value;
    }
    const lado = $("ev_tarjeta_equipo").value === "visitante" ? 1 : 0;
    const once = typeof EVENTOS_PARTIDO_ALINEACIONES !== "undefined" && EVENTOS_PARTIDO_ALINEACIONES ? EVENTOS_PARTIDO_ALINEACIONES[lado] : null;
    $("ev_tarjeta_jugadores").innerHTML = ((once && once.jugadores) || []).map((j) => `<option value="${escapeHtml(combinarDorsalYJugador(j.dorsal ?? "", j.nombre || "") || "")}">`).join("");
  }
  function pintarResumen() {
    const t = elegida(), nueva = $("ev_tarjeta_evento").value === NUEVA, el = $("ev_tarjeta_resumen");
    if (!t && !nueva) { el.textContent = ""; return; }
    const despues = $("ev_tarjeta_despues").value, quien = $("ev_tarjeta_jugador").value.trim() || "sin nombre";
    const antes = nueva ? "Sin tarjeta" : NOMBRE[t.tipo];
    const fin = despues === "ninguna" ? "Anulada" : NOMBRE[despues];
    const otro = t && t.jugador && norm(t.jugador) !== norm(quien) ? ` (era ${t.jugador})` : "";
    el.textContent = `${antes} → ${fin} · ${quien}${otro} · ${nombreEquipo($("ev_tarjeta_equipo").value)}`;
  }
  function pintarBloqueTarjeta() {
    const visible = $("ev_tipo").value === "var" && $("ev_var_decision").value === "cambia";
    $("ev_tarjeta_bloque").hidden = !visible;
    if (visible) { pintarQuien(false); pintarResumen(); }
  }

  function visibilidad(tipo) {
    const esVar = tipo === "var";
    $("ev_motivo_wrap").style.display = TARJETAS.includes(tipo) || tipo === "tarjeta_anulada" ? "block" : "none";
    $("ev_revision").hidden = !(esVar || tipo === "gol_var");
    ["ev_var_motivo", "ev_var_decision"].forEach((id) => { $(id).closest("div").style.display = esVar ? "" : "none"; });
    if (esVar) $("ev_jugador_label").textContent = "Jugador implicado";
    if (!$("ev_id").value) {
      $("ev_var_sistema").value = competicionFvs() ? "fvs" : "var";
      if (esVar) { pintarSelectorTarjetas(""); pintarOpcionesDespues(); }
    }
    pintarBloqueTarjeta();
    pintarAvisoTarjeta();
  }

  function cargar(ev) {
    editando = ev.tipo === "var" ? ev : null;
    $("ev_motivo").value = ev.motivo_tarjeta || "";
    $("ev_var_sistema").value = ev.var_sistema || (competicionFvs() ? "fvs" : "var");
    $("ev_var_motivo").value = ev.var_motivo && MOTIVO[ev.var_motivo] ? ev.var_motivo : "";
    $("ev_var_decision").value = ev.var_decision || "revisando";
    if (editando) {
      const t = EVENTOS.find((e) => String(e.id) === String(ev.tarjeta_evento_id));
      pintarSelectorTarjetas(ev.tarjeta_antes === "ninguna" ? NUEVA : ev.tarjeta_evento_id ? String(ev.tarjeta_evento_id) : "");
      pintarOpcionesDespues(ev.tarjeta_despues);
      pintarQuien(true);
      if (t) { $("ev_tarjeta_jugador").value = t.jugador || ""; $("ev_tarjeta_equipo").value = t.equipo; }
    }
    visibilidad(ev.tipo);
    $("ev_revision").scrollIntoView && editando && $("formEventoPartido").scrollIntoView({ block: "nearest" });
  }

  // Añade al cuerpo del evento lo de esta pantalla. Devuelve false si no hay que guardar.
  async function completar(body, id) {
    const parar = (msg) => { EOF.toast(msg, "error"); return false; };
    if (body.tipo === "gol_var") body.var_sistema = $("ev_var_sistema").value;
    if (body.tipo === "tarjeta_anulada") body.motivo_tarjeta = $("ev_motivo").value.trim() || null;
    if (TARJETAS.includes(body.tipo)) {
      body.motivo_tarjeta = $("ev_motivo").value.trim() || null;
      const cand = { ...body, orden: 99 }, previa = amarillaPrevia(cand, id), exp = expulsado(cand, id);
      if (exp) {
        if (!(await EOF.confirmar(`${body.jugador} ya figura como expulsado en el ${min(exp)}. ¿Guardar esta tarjeta igualmente?`, { textoConfirmar: "Guardar igualmente" }))) return false;
      } else if (body.tipo === "amarilla" && previa) {
        if (await EOF.confirmar(`${body.jugador} ya tenía amarilla del ${min(previa)}. ¿Es la segunda y queda expulsado?`, { textoConfirmar: "Sí, doble amarilla", textoCancelar: "No, solo amarilla" })) body.tipo = "doble_amarilla";
      }
    }
    if (body.tipo === "var") {
      body.var_sistema = $("ev_var_sistema").value;
      body.var_motivo = $("ev_var_motivo").value || null;
      body.var_decision = $("ev_var_decision").value || "revisando";
      if (!body.var_motivo) return parar("Elige qué jugada se revisa");
      const sel = $("ev_tarjeta_evento").value;
      const sobreTarjeta = ["roja", "amarilla", "doble_amarilla", "identidad"].includes(body.var_motivo);
      if (body.var_decision === "cambia" && sobreTarjeta && !sel) return parar("Elige qué tarjeta cambia tras la revisión");
      if (body.var_decision === "cambia" && sel) {
        const t = elegida();
        body.tarjeta_evento_id = sel === NUEVA ? null : Number(sel);
        body.tarjeta_despues = $("ev_tarjeta_despues").value;
        body.tarjeta_jugador = $("ev_tarjeta_jugador").value.trim() || null;
        body.tarjeta_equipo = $("ev_tarjeta_equipo").value;
        if (sel === NUEVA && !body.tarjeta_jugador) return parar("Escribe qué jugador ve la tarjeta");
        if (t && body.tarjeta_despues === t.tipo && norm(body.tarjeta_jugador) === norm(t.jugador) && body.tarjeta_equipo === t.equipo) return parar("La tarjeta queda igual: elige en qué cambia o escribe el otro jugador");
        if (!body.jugador) body.jugador = body.tarjeta_jugador;
      } else {
        body.tarjeta_despues = null; // si antes cambiaba una tarjeta, se deshace
      }
    }
    return true;
  }

  // ---------- listado ----------
  function etiqueta(ev) {
    if (ev.tipo === "var") return ev.var_sistema === "fvs" ? "Revisión FVS" : "Revisión VAR";
    if (ev.tipo === "gol_var" && ev.var_sistema === "fvs") return "Gol anulado (FVS)";
    if (ev.tipo === "gol" && ev.es_penalti) return "Gol de penalti";
    return ETIQUETAS_EVENTO[ev.tipo] || ev.tipo;
  }
  function detalle(ev) {
    const p = [];
    if (ev.tipo === "var") {
      if (MOTIVO[ev.var_motivo]) p.push(escapeHtml(MOTIVO[ev.var_motivo]));
      if (ev.tarjeta_antes && ev.tarjeta_despues) {
        p.push(`<b>${escapeHtml(NOMBRE[ev.tarjeta_antes])} → ${escapeHtml(ev.tarjeta_despues === "ninguna" ? "Anulada" : NOMBRE[ev.tarjeta_despues])}</b>`);
      } else if (DECISION[ev.var_decision]) p.push(escapeHtml(DECISION[ev.var_decision]));
    }
    if (TARJETAS.includes(ev.tipo) || ev.tipo === "tarjeta_anulada") {
      if (ev.motivo_tarjeta) p.push(`Motivo: ${escapeHtml(ev.motivo_tarjeta)}`);
      if (ev.tipo === "doble_amarilla") { const a = amarillaPrevia(ev, ev.id); if (a) p.push(`Primera amarilla: ${escapeHtml(min(a))}`); }
      const rev = EVENTOS.find((e) => e.tipo === "var" && String(e.tarjeta_evento_id || "") === String(ev.id));
      if (rev) p.push(`Corregida por ${rev.var_sistema === "fvs" ? "FVS" : "VAR"} (${escapeHtml(min(rev))})`);
    }
    return p.length ? `<span class="rev-sub">${p.join(" · ")}</span>` : "";
  }
  function textoEliminar(ev) {
    if (ev && ev.tipo === "var" && ev.tarjeta_antes) {
      return ev.tarjeta_antes === "ninguna"
        ? "Se eliminará la revisión y también la tarjeta que se sacó tras ella. ¿Continuar?"
        : `Se eliminará la revisión y la tarjeta volverá a ser la de antes (${NOMBRE[ev.tarjeta_antes].toLowerCase()}). ¿Continuar?`;
    }
    return "¿Seguro que quieres eliminar este evento?";
  }

  // ---------- coherencia de las tarjetas ----------
  function incoherencias() {
    const out = [], ordenados = EVENTOS.slice().sort((a, b) => orden(a) - orden(b));
    ordenados.forEach((ev, i) => {
      if (!ev.jugador) return;
      const antes = ordenados.slice(0, i).filter((x) => mismoJugador(x, ev));
      if (ev.tipo === "amarilla" && antes.some((x) => x.tipo === "amarilla")) {
        out.push({ ev, a: "doble_amarilla", txt: `${ev.jugador} tiene dos amarillas sueltas (${min(antes.find((x) => x.tipo === "amarilla"))} y ${min(ev)}): la segunda debería ser doble amarilla.`, boton: "Pasar a doble amarilla" });
      } else if (ev.tipo === "doble_amarilla" && !antes.some((x) => x.tipo === "amarilla")) {
        out.push({ ev, a: "amarilla", txt: `La doble amarilla de ${ev.jugador} (${min(ev)}) no tiene primera amarilla: añádela o déjala en una sola.`, boton: "Dejar en una amarilla" });
      }
    });
    return out;
  }
  function pintarAvisos() {
    const caja = $("avisosEventosPartido"), lista = incoherencias();
    caja.hidden = !lista.length;
    caja.innerHTML = lista.length ? `<strong>Revisa las tarjetas</strong><ul>${lista.map((x) => `<li><span>${escapeHtml(x.txt)}</span><button type="button" data-rev-id="${x.ev.id}" data-rev-a="${x.a}">${escapeHtml(x.boton)}</button></li>`).join("")}</ul>` : "";
  }
  $("avisosEventosPartido").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-rev-id]");
    if (!b) return;
    const ev = EVENTOS.find((x) => String(x.id) === b.dataset.revId);
    if (!ev) return;
    b.disabled = true;
    try {
      await apiFetch(`/api/results/${EVENTOS_PARTIDO_RESULTADO_ID}/eventos/${ev.id}`, { method: "PUT", body: JSON.stringify({ tipo: b.dataset.revA, equipo: ev.equipo, jugador: ev.jugador, minuto: ev.minuto, minuto_extra: ev.minuto_extra, orden: ev.orden }) });
      await cargarEventosPartido(EVENTOS_PARTIDO_RESULTADO_ID);
      EOF.toast("Tarjeta corregida", "exito");
    } catch (err) { b.disabled = false; EOF.toast("Error: " + err.message, "error"); }
  });

  // ---------- escuchas ----------
  ["ev_dorsal", "ev_jugador", "ev_minuto", "ev_minuto_extra"].forEach((id) => $(id).addEventListener("input", pintarAvisoTarjeta));
  $("ev_equipo").addEventListener("change", pintarAvisoTarjeta);
  $("ev_var_decision").addEventListener("change", pintarBloqueTarjeta);
  $("ev_var_motivo").addEventListener("change", () => {
    // Revisión de una tarjeta y una sola candidata: se elige sola.
    const m = $("ev_var_motivo").value;
    if (!["roja", "amarilla", "doble_amarilla"].includes(m) || $("ev_tarjeta_evento").value) return;
    const c = tarjetasElegibles().filter((e) => e.tipo === m);
    if (c.length === 1) { $("ev_tarjeta_evento").value = String(c[0].id); pintarOpcionesDespues(); pintarQuien(true); pintarResumen(); }
  });
  $("ev_tarjeta_evento").addEventListener("change", () => { pintarOpcionesDespues(); pintarQuien(true); pintarResumen(); });
  $("ev_tarjeta_despues").addEventListener("change", pintarResumen);
  $("ev_tarjeta_jugador").addEventListener("input", pintarResumen);
  $("ev_tarjeta_equipo").addEventListener("change", () => { pintarQuien(false); pintarResumen(); });
  $("formEventoPartido").addEventListener("reset", () => { editando = null; });

  window.EOFRevision = {
    visibilidad, cargar, completar, etiqueta, detalle, textoEliminar,
    eventosCargados(lista) { EVENTOS = lista || []; pintarAvisos(); if (!$("ev_id").value) visibilidad($("ev_tipo").value); },
  };
})();
