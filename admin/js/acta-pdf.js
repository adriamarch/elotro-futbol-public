// PDF del acta de una reunión (A4), hecho en el navegador y sin librerías: Helvetica estándar y Windows-1252,
// como el PDF del contrato de acreditación. window.EOFActaPdf.crear(datos) devuelve un Blob.
(function () {
  "use strict";
  // Anchos de Helvetica y Helvetica-Bold (milésimas de em) de los bytes 32-255.
  const AN = { F1: [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584,761,556,0,222,556,333,1000,556,556,333,1000,667,333,1000,0,611,0,0,222,222,333,333,350,556,1000,333,1000,500,333,944,0,500,667,278,333,556,556,556,556,260,556,333,737,370,556,584,333,737,333,400,584,333,333,333,556,537,278,333,333,365,556,834,834,834,611,667,667,667,667,667,667,1000,722,667,667,667,667,278,278,278,278,722,722,778,778,778,778,778,584,778,722,722,722,722,667,667,611,556,556,556,556,556,556,889,500,556,556,556,556,278,278,278,278,556,556,556,556,556,556,556,584,611,556,556,556,556,500,556,500], F2: [278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584,761,556,0,278,556,500,1000,556,556,333,1000,667,333,1000,0,611,0,0,278,278,500,500,350,556,1000,333,1000,556,333,944,0,500,667,278,333,556,556,556,556,280,556,333,737,370,556,584,333,737,333,400,584,333,333,333,611,556,278,333,333,365,556,834,834,834,611,722,722,722,722,722,722,1000,722,667,667,667,667,278,278,278,278,722,722,778,778,778,778,778,584,778,722,722,722,722,667,667,611,556,556,556,556,556,556,889,556,556,556,556,556,278,278,278,278,611,611,611,611,611,611,611,584,611,611,611,611,611,556,611,556] };
  AN.F3 = AN.F1;
  const ESP = { "€": 128, "‚": 130, "„": 132, "…": 133, "†": 134, "Š": 138, "Œ": 140, "Ž": 142, "‘": 145, "’": 146, "“": 147, "”": 148, "•": 149, "–": 150, "—": 151, "™": 153, "š": 154, "œ": 156, "ž": 158, "Ÿ": 159, "→": 62 };
  const bytes = (t) => { const o = []; for (const ch of String(t ?? "").normalize("NFC")) { const c = ch.codePointAt(0); if ((c >= 32 && c < 127) || (c > 160 && c < 256)) o.push(c); else if (c === 160 || c === 9) o.push(32); else if (ESP[ch]) o.push(ESP[ch]); else if (c > 31) o.push(63); } return o; };
  const ancho = (t, f, pt) => bytes(t).reduce((s, x) => s + (AN[f][x - 32] || 0), 0) * pt / 1000;
  const lit = (t) => "(" + bytes(t).map((x) => x === 40 || x === 41 || x === 92 ? "\\" + String.fromCharCode(x) : String.fromCharCode(x)).join("") + ")";
  const n = (x) => Number(x).toFixed(2);
  const W = 595.28, HOJA = 841.89, MI = 56, MD = 56, MS = 64, MF = 62;
  const COL = { tinta: "0.10 0.12 0.16", azul: "0.047 0.106 0.18", gris: "0.38 0.41 0.47", raya: "0.82 0.85 0.89", rojo: "0.82 0.075 0.18", fondo: "0.957 0.965 0.976" };

  function crear(d) {
    const pags = []; let ops = [], y = 0;
    const nueva = () => { ops = []; pags.push(ops); y = HOJA - MS; };
    const cabe = (alto) => { if (y - alto < MF) nueva(); };
    const texto = (x, yy, t, f = "F1", pt = 10, c = COL.tinta) => ops.push(`BT /${f} ${pt} Tf ${c} rg ${n(x)} ${n(yy)} Td ${lit(t)} Tj ET`);
    const raya = (yy, c = COL.raya, g = 0.7, x1 = MI, x2 = W - MD) => ops.push(`${c} RG ${g} w ${n(x1)} ${n(yy)} m ${n(x2)} ${n(yy)} l S`);
    const partir = (t, f, pt, max) => {
      const out = [];
      for (const parr of String(t ?? "").split("\n")) {
        let l = "";
        for (let p of parr.split(" ")) {
          while (ancho(p, f, pt) > max) { let k = p.length - 1; while (k > 1 && ancho(p.slice(0, k), f, pt) > max) k--; if (l) { out.push(l); l = ""; } out.push(p.slice(0, k)); p = p.slice(k); }
          const c = l ? l + " " + p : p;
          if (ancho(c, f, pt) <= max) l = c; else { out.push(l); l = p; }
        }
        out.push(l);
      }
      return out;
    };
    const parrafo = (t, { f = "F1", pt = 10, c = COL.tinta, x = 0, alto = pt * 1.42, tras = 6 } = {}) => {
      for (const l of partir(t, f, pt, W - MI - MD - x)) { cabe(alto); y -= alto; if (l) texto(MI + x, y, l, f, pt, c); }
      y -= tras;
    };
    const titulo = (t) => { cabe(58); y -= 25; texto(MI, y, t, "F2", 12.5, COL.azul); y -= 7; raya(y); y -= 5; };
    const dato = (k, v) => {
      if (!v) return;
      const ls = partir(v, "F1", 10, W - MI - MD - 118);
      ls.forEach((l, i) => { cabe(15); y -= 15; if (!i) texto(MI, y, k, "F2", 9, COL.gris); texto(MI + 118, y, l); });
    };
    const c = d.contenido, r = d.reunion, borrador = !d.numero;
    nueva();
    // Cabecera
    ops.push(`${COL.azul} rg 0 ${n(HOJA - 96)} ${W} 96 re f`, `${COL.rojo} rg 0 ${n(HOJA - 99)} ${W} 3 re f`);
    texto(MI, HOJA - 40, "ELOTROFÚTBOLTV", "F2", 9, "0.75 0.86 0.95");
    texto(MI, HOJA - 68, borrador ? "Acta (borrador sin validez)" : `Acta n.º ${d.numero}`, "F2", 21, "1 1 1");
    const clase = { periodica: "Reunión periódica", extraordinaria: "Reunión extraordinaria", ordinaria: "Reunión ordinaria" }[r.tipo] || "Reunión";
    texto(W - MD - ancho(clase, "F2", 10), HOJA - 40, clase, "F2", 10, "1 1 1");
    y = HOJA - 118;
    parrafo(r.titulo, { f: "F2", pt: 15, c: COL.azul, tras: 4 });
    dato("Fecha", d.fechaTexto);
    dato("Horario", `De ${c.hora_inicio || "—"} a ${c.hora_fin || "—"} (hora de Madrid)`);
    dato("Lugar", c.lugar);
    dato("Preside", c.preside);
    dato("Levanta acta", c.secretaria);
    dato("Motivo", r.motivo);
    // Asistencia
    titulo("Asistencia");
    const grupos = [["Presentes", ["presente", "tarde"]], ["Excusan su asistencia", ["excusado"]], ["Ausentes", ["ausente"]]];
    for (const [et, ests] of grupos) {
      const l = (c.asistentes || []).filter((a) => ests.includes(a.estado));
      if (l.length) dato(`${et} (${l.length})`.replace("Excusan su asistencia", "Excusados"), l.map((a) => a.nombre + (a.estado === "tarde" ? " (llegó más tarde)" : "") + (a.nota ? ` (${a.nota})` : "")).join(", "));
    }
    titulo("Orden del día y acuerdos");
    (c.puntos || []).forEach((p, i) => {
      cabe(48); y -= 4;
      parrafo(`${i + 1}. ${p.titulo}`, { f: "F2", pt: 10.8, tras: 2 });
      if (p.deliberacion) parrafo(p.deliberacion, { x: 14, tras: 4 });
      if (p.acuerdo) {
        parrafo("Acuerdo", { f: "F2", pt: 9, c: COL.rojo, x: 14, tras: 0 });
        parrafo(p.acuerdo, { x: 14, tras: 3 });
      }
      if (p.votos) parrafo(`Votación: ${p.votos.favor} a favor, ${p.votos.contra} en contra, ${p.votos.abstencion} abstenciones.`, { x: 14, pt: 9.2, c: COL.gris, tras: 5 });
    });
    if ((c.tareas || []).length) {
      titulo("Tareas acordadas");
      c.tareas.forEach((t) => parrafo(`•  ${t.texto}${t.responsable ? ` — ${t.responsable}` : ""}${t.plazo ? ` (antes del ${t.plazo.split("-").reverse().join("/")})` : ""}`, { tras: 2 }));
    }
    if (c.ruegos) { titulo("Ruegos y preguntas"); parrafo(c.ruegos); }
    if (c.observaciones) { titulo("Observaciones"); parrafo(c.observaciones); }
    y -= 6;
    parrafo(`Sin más asuntos que tratar, se levanta la sesión a las ${c.hora_fin || "—"}, de todo lo cual se deja constancia en este acta.`, { tras: 10 });
    // Firmas
    cabe(78); y -= 50;
    const m = (W - MI - MD) / 2;
    [[c.secretaria, "Levanta acta"], [c.preside, "Visto bueno de quien preside"]].forEach(([q, et], i) => {
      const x = MI + i * (m + 8); raya(y + 14, COL.gris, 0.6, x, x + m - 20); texto(x, y, q || "", "F2", 10); texto(x, y - 13, et, "F1", 8.5, COL.gris);
    });
    y -= 22;
    if (!borrador) {
      if ((d.conformidades || []).length) {
        titulo("Conformidad de los asistentes");
        d.conformidades.forEach((f) => parrafo(`${f.nombre}: ${f.conforme ? "conforme" : "con reserva"} (${f.fechaTexto})${f.reserva ? `. ${f.reserva}` : ""}`, { pt: 9.4, tras: 1.5 }));
      }
      if ((d.diligencias || []).length) {
        titulo("Diligencias de rectificación");
        d.diligencias.forEach((x) => { parrafo(`${x.fechaTexto} · ${x.autor_nombre}`, { f: "F2", pt: 9.4, tras: 0 }); parrafo(x.texto, { pt: 9.8, tras: 5 }); });
      }
      cabe(52); y -= 14;
      ops.push(`${COL.fondo} rg ${MI} ${n(y - 34)} ${n(W - MI - MD)} 40 re f`);
      texto(MI + 10, y - 9, `Cerrada el ${d.cerradaTexto} por ${d.cerrada_por}. Huella SHA-256 del contenido:`, "F1", 8.2, COL.gris);
      texto(MI + 10, y - 23, d.hash, "F1", 8.2, COL.tinta);
    }
    pags.forEach((o, i) => {
      const pie = `${borrador ? "Borrador de acta" : `Acta ${d.numero}`} · ${r.titulo}`, num = `Página ${i + 1} de ${pags.length}`;
      let p = pie; while (ancho(p, "F1", 8) > 380) p = p.slice(0, -2);
      o.push(`${COL.raya} RG 0.7 w ${MI} 44 m ${n(W - MD)} 44 l S`, `BT /F1 8 Tf ${COL.gris} rg ${MI} 31 Td ${lit(p === pie ? p : p + "…")} Tj ET`, `BT /F1 8 Tf ${COL.gris} rg ${n(W - MD - ancho(num, "F1", 8))} 31 Td ${lit(num)} Tj ET`);
    });
    // Escritura del archivo
    const objs = [], add = (s) => { objs.push(s); return objs.length; };
    add(""); add("");
    const fuentes = ["Helvetica", "Helvetica-Bold", "Helvetica-Oblique"].map((x) => add(`<< /Type /Font /Subtype /Type1 /BaseFont /${x} /Encoding /WinAnsiEncoding >>`));
    const hijos = pags.map((o) => {
      const s = o.join("\n"), cont = add(`<< /Length ${s.length} >>\nstream\n${s}\nendstream`);
      return add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${HOJA}] /Resources << /Font << ${fuentes.map((id, i) => `/F${i + 1} ${id} 0 R`).join(" ")} >> >> /Contents ${cont} 0 R >>`);
    });
    objs[0] = "<< /Type /Catalog /Pages 2 0 R /Lang (es-ES) /ViewerPreferences << /DisplayDocTitle true >> >>";
    objs[1] = `<< /Type /Pages /Count ${hijos.length} /Kids [${hijos.map((h) => h + " 0 R").join(" ")}] >>`;
    const info = add(`<< /Title ${lit(borrador ? `Borrador de acta - ${r.titulo}` : `Acta ${d.numero} - ${r.titulo}`)} /Author (ELOTROF\\332TBOLTV) /Producer (ElOtroFutbol) >>`);
    let doc = "%PDF-1.4\n%\xE2\xE3\xCF\xD3\n"; const pos = [];
    objs.forEach((o, i) => { pos.push(doc.length); doc += `${i + 1} 0 obj\n${o}\nendobj\n`; });
    const xref = doc.length;
    doc += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${pos.map((p) => String(p).padStart(10, "0") + " 00000 n \n").join("")}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R /Info ${info} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
    const bin = new Uint8Array(doc.length); for (let i = 0; i < doc.length; i++) bin[i] = doc.charCodeAt(i) & 255;
    return new Blob([bin], { type: "application/pdf" });
  }
  window.EOFActaPdf = { crear };
})();
