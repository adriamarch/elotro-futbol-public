// PDF del contrato de acreditación firmado (una copia para quien lo firma y otra para el equipo).
// Sin dependencias: escribe el PDF a mano (Helvetica estándar, A4) y le incrusta la firma dibujada.
// Se usa en POST /api/acreditaciones (ver index.js). Si algo falla aquí NUNCA debe romper la solicitud:
// quien lo llama captura el error y manda el correo sin adjunto.
import { CONTRATO_ACRED_CLAUSULAS } from "./contrato-acreditacion-texto.js";

// Anchos de glifo de Helvetica y Helvetica-Bold (milésimas de em) por byte de la codificación Windows-1252.
const ANCHO_H = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584, 761, 556, 0, 222, 556, 333, 1000, 556, 556, 333, 1000, 667, 333, 1000, 0, 611, 0, 0, 222, 222, 333, 333, 350, 556, 1000, 333, 1000, 500, 333, 944, 0, 500, 667, 278, 333, 556, 556, 556, 556, 260, 556, 333, 737, 370, 556, 584, 333, 737, 333, 400, 584, 333, 333, 333, 556, 537, 278, 333, 333, 365, 556, 834, 834, 834, 611, 667, 667, 667, 667, 667, 667, 1000, 722, 667, 667, 667, 667, 278, 278, 278, 278, 722, 722, 778, 778, 778, 778, 778, 584, 778, 722, 722, 722, 722, 667, 667, 611, 556, 556, 556, 556, 556, 556, 889, 500, 556, 556, 556, 556, 278, 278, 278, 278, 556, 556, 556, 556, 556, 556, 556, 584, 611, 556, 556, 556, 556, 500, 556, 500];
const ANCHO_HB = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611, 975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556, 333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584, 761, 556, 0, 278, 556, 500, 1000, 556, 556, 333, 1000, 667, 333, 1000, 0, 611, 0, 0, 278, 278, 500, 500, 350, 556, 1000, 333, 1000, 556, 333, 944, 0, 500, 667, 278, 333, 556, 556, 556, 556, 280, 556, 333, 737, 370, 556, 584, 333, 737, 333, 400, 584, 333, 333, 333, 611, 556, 278, 333, 333, 365, 556, 834, 834, 834, 611, 722, 722, 722, 722, 722, 722, 1000, 722, 667, 667, 667, 667, 278, 278, 278, 278, 722, 722, 778, 778, 778, 778, 778, 584, 778, 722, 722, 722, 722, 667, 667, 611, 556, 556, 556, 556, 556, 556, 889, 556, 556, 556, 556, 556, 278, 278, 278, 278, 611, 611, 611, 611, 611, 611, 611, 584, 611, 611, 611, 611, 611, 556, 611, 556];

// Windows-1252: los caracteres 0x80-0x9F no coinciden con Unicode.
const CP1252_ESPECIALES = {
  "€": 0x80, "‚": 0x82, "ƒ": 0x83, "„": 0x84, "…": 0x85, "†": 0x86, "‡": 0x87, "ˆ": 0x88, "‰": 0x89, "Š": 0x8a, "‹": 0x8b,
  "Œ": 0x8c, "Ž": 0x8e, "‘": 0x91, "’": 0x92, "“": 0x93, "”": 0x94, "•": 0x95, "–": 0x96, "—": 0x97, "˜": 0x98, "™": 0x99,
  "š": 0x9a, "›": 0x9b, "œ": 0x9c, "ž": 0x9e, "Ÿ": 0x9f,
};
function aBytes(texto) {
  const out = [];
  for (const ch of String(texto == null ? "" : texto).normalize("NFC")) {
    const c = ch.codePointAt(0);
    if (c === 0xa0 || c === 0x202f || c === 0x2009) out.push(32);
    else if (c >= 32 && c < 127) out.push(c);
    else if (c >= 0xa1 && c <= 0xff) out.push(c);
    else if (CP1252_ESPECIALES[ch] !== undefined) out.push(CP1252_ESPECIALES[ch]);
    else if (c === 0x2192) out.push(62); // →
    else if (c === 0x2764 || c > 0xff) out.push(63); // «?» para lo que Helvetica no tiene
    else if (c === 9) out.push(32);
  }
  return out;
}
const anchoBytes = (bytes, tabla, pt) => bytes.reduce((s, b) => s + (tabla[b] || 0), 0) * pt / 1000;

// ---- Sistema de diseño del PDF (equivalente al «CSS» de este documento) ----
// Todos los colores en RGB 0-1 para los operadores rg/RG del PDF.
const A4 = { w: 595.28, h: 841.89 };
const MARGEN = { izq: 58, der: 58, sup: 58, inf: 66 };
const C = {
  azul: "0.078 0.129 0.227",       // #14213a  marca
  azulProfundo: "0.047 0.082 0.153",
  azulSuave: "0.125 0.196 0.322",  // formas decorativas de la cabecera
  dorado: "0.89 0.72 0.29",        // #e3b84a  acento
  doradoOscuro: "0.62 0.45 0.05",  // dorado legible sobre blanco
  doradoFondo: "0.992 0.969 0.894",
  texto: "0.10 0.12 0.16",
  gris: "0.35 0.38 0.44",
  grisClaro: "0.58 0.61 0.67",
  borde: "0.86 0.88 0.91",
  fondo: "0.965 0.971 0.98",
  blanco: "1 1 1",
  claro: "0.80 0.85 0.93",
  verde: "0.09 0.48 0.30",
  verdeFondo: "0.925 0.972 0.945",
  verdeBorde: "0.69 0.85 0.76",
};
const TIPO = { cuerpo: 9.8, interlineado: 13.8, pequeno: 8.5 };
const CUERPO_X = 28; // sangría del texto de cada cláusula, alineada con su título

async function comprimir(bytes) {
  if (typeof CompressionStream === "undefined") return null;
  const flujo = new Blob([bytes]).stream().pipeThrough(new CompressionStream("deflate"));
  return new Uint8Array(await new Response(flujo).arrayBuffer());
}
async function descomprimir(bytes) {
  const flujo = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate"));
  return new Uint8Array(await new Response(flujo).arrayBuffer());
}
function base64ABytes(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
export function bytesABase64(bytes) {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

// PNG (8 bits, sin entrelazar) -> píxeles RGB sobre fondo blanco (la firma es un PNG con transparencia).
// Devuelve null si no se puede leer: el PDF dice entonces que la firma consta en el registro de la solicitud.
async function pngARgb(dataUrl) {
  try {
    const m = /^data:image\/png;base64,([A-Za-z0-9+/]+={0,2})$/.exec(String(dataUrl || ""));
    if (!m) return null;
    const png = base64ABytes(m[1]);
    const firma = [137, 80, 78, 71, 13, 10, 26, 10];
    if (png.length < 40 || firma.some((v, i) => png[i] !== v)) return null;
    const dv = new DataView(png.buffer, png.byteOffset, png.byteLength);
    let pos = 8, ancho = 0, alto = 0, prof = 0, tipo = -1, entrel = 0;
    const idat = [];
    let paleta = null, trns = null;
    while (pos + 8 <= png.length) {
      const len = dv.getUint32(pos);
      const nombre = String.fromCharCode(png[pos + 4], png[pos + 5], png[pos + 6], png[pos + 7]);
      const datos = png.subarray(pos + 8, pos + 8 + len);
      if (nombre === "IHDR") { ancho = dv.getUint32(pos + 8); alto = dv.getUint32(pos + 12); prof = png[pos + 16]; tipo = png[pos + 17]; entrel = png[pos + 20]; }
      else if (nombre === "PLTE") paleta = datos;
      else if (nombre === "tRNS") trns = datos;
      else if (nombre === "IDAT") idat.push(datos);
      else if (nombre === "IEND") break;
      pos += 12 + len;
    }
    const canales = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[tipo];
    if (!ancho || !alto || ancho > 2000 || alto > 2000 || prof !== 8 || entrel !== 0 || !canales || !idat.length) return null;
    const total = idat.reduce((s, d) => s + d.length, 0);
    const junto = new Uint8Array(total);
    let o = 0;
    for (const d of idat) { junto.set(d, o); o += d.length; }
    const crudo = await descomprimir(junto);
    const fila = ancho * canales;
    if (crudo.length < (fila + 1) * alto) return null;
    const px = new Uint8Array(fila * alto);
    for (let y = 0; y < alto; y++) {
      const f = crudo[y * (fila + 1)];
      const ent = y * (fila + 1) + 1, sal = y * fila, ant = sal - fila;
      for (let x = 0; x < fila; x++) {
        const a = x >= canales ? px[sal + x - canales] : 0;
        const b = y > 0 ? px[ant + x] : 0;
        const c = x >= canales && y > 0 ? px[ant + x - canales] : 0;
        let v = crudo[ent + x];
        if (f === 1) v += a;
        else if (f === 2) v += b;
        else if (f === 3) v += (a + b) >> 1;
        else if (f === 4) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
        else if (f !== 0) return null;
        px[sal + x] = v & 255;
      }
    }
    const rgb = new Uint8Array(ancho * alto * 3);
    const mezcla = (col, alfa) => Math.round((col * alfa + 255 * (255 - alfa)) / 255);
    for (let i = 0; i < ancho * alto; i++) {
      let r, g, b, alfa = 255;
      const p = i * canales;
      if (tipo === 6) { r = px[p]; g = px[p + 1]; b = px[p + 2]; alfa = px[p + 3]; }
      else if (tipo === 2) { r = px[p]; g = px[p + 1]; b = px[p + 2]; }
      else if (tipo === 4) { r = g = b = px[p]; alfa = px[p + 1]; }
      else if (tipo === 0) { r = g = b = px[p]; }
      else { const k = px[p]; if (!paleta || paleta.length < k * 3 + 3) return null; r = paleta[k * 3]; g = paleta[k * 3 + 1]; b = paleta[k * 3 + 2]; if (trns && k < trns.length) alfa = trns[k]; }
      rgb[i * 3] = mezcla(r, alfa); rgb[i * 3 + 1] = mezcla(g, alfa); rgb[i * 3 + 2] = mezcla(b, alfa);
    }
    return { ancho, alto, rgb };
  } catch (e) {
    return null;
  }
}

const num = (n) => (Math.round(n * 100) / 100).toString();
function fechaHoraMadrid(iso) {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return { fecha: "", hora: "" };
  const fecha = new Intl.DateTimeFormat("es-ES", { timeZone: "Europe/Madrid", day: "numeric", month: "long", year: "numeric" }).format(d);
  const hora = new Intl.DateTimeFormat("es-ES", { timeZone: "Europe/Madrid", hour: "2-digit", minute: "2-digit" }).format(d);
  return { fecha, hora };
}

// Maquetador mínimo: acumula operaciones de dibujo por página y salta de página cuando hace falta.
class Pagina {
  constructor() { this.ops = []; }
}
class Lienzo {
  constructor() { this.paginas = []; this.nueva(); }
  nueva() { this.pag = new Pagina(); this.paginas.push(this.pag); this.y = A4.h - MARGEN.sup; }
  get anchoUtil() { return A4.w - MARGEN.izq - MARGEN.der; }
  hueco(alto) { if (this.y - alto < MARGEN.inf) this.nueva(); }
  texto(x, y, txt, { fuente = "F1", pt = 10, color = C.texto, tw = 0 } = {}) {
    const bytes = aBytes(txt);
    this.pag.ops.push(`BT /${fuente} ${num(pt)} Tf ${color} rg ${num(x)} ${num(y)} Td ${tw > 0 ? num(tw) + " Tw " : ""}${literal(bytes)} Tj${tw > 0 ? " 0 Tw" : ""} ET`);
  }
  linea(x1, y1, x2, y2, { color = C.borde, grosor = 0.6 } = {}) {
    this.pag.ops.push(`${color} RG ${num(grosor)} w ${num(x1)} ${num(y1)} m ${num(x2)} ${num(y2)} l S`);
  }
  rect(x, y, w, h, { relleno, borde, grosor = 0.6 } = {}) {
    const partes = [];
    if (relleno) partes.push(`${relleno} rg`);
    if (borde) partes.push(`${borde} RG ${num(grosor)} w`);
    partes.push(`${num(x)} ${num(y)} ${num(w)} ${num(h)} re ${relleno && borde ? "B" : relleno ? "f" : "S"}`);
    this.pag.ops.push(partes.join(" "));
  }
  rrect(x, y, w, h, r, { relleno, borde, grosor = 0.6 } = {}) {
    r = Math.min(r, w / 2, h / 2);
    const k = r * 0.5523, n = num;
    const trazo = `${n(x + r)} ${n(y)} m ${n(x + w - r)} ${n(y)} l ${n(x + w - r + k)} ${n(y)} ${n(x + w)} ${n(y + r - k)} ${n(x + w)} ${n(y + r)} c ` +
      `${n(x + w)} ${n(y + h - r)} l ${n(x + w)} ${n(y + h - r + k)} ${n(x + w - r + k)} ${n(y + h)} ${n(x + w - r)} ${n(y + h)} c ` +
      `${n(x + r)} ${n(y + h)} l ${n(x + r - k)} ${n(y + h)} ${n(x)} ${n(y + h - r + k)} ${n(x)} ${n(y + h - r)} c ` +
      `${n(x)} ${n(y + r)} l ${n(x)} ${n(y + r - k)} ${n(x + r - k)} ${n(y)} ${n(x + r)} ${n(y)} c h`;
    const partes = [];
    if (relleno) partes.push(`${relleno} rg`);
    if (borde) partes.push(`${borde} RG ${n(grosor)} w`);
    partes.push(`${trazo} ${relleno && borde ? "B" : relleno ? "f" : "S"}`);
    this.pag.ops.push(partes.join(" "));
  }
  circulo(cx, cy, r, { relleno } = {}) {
    const k = r * 0.5523, n = num;
    this.pag.ops.push(`${relleno} rg ${n(cx + r)} ${n(cy)} m ${n(cx + r)} ${n(cy + k)} ${n(cx + k)} ${n(cy + r)} ${n(cx)} ${n(cy + r)} c ` +
      `${n(cx - k)} ${n(cy + r)} ${n(cx - r)} ${n(cy + k)} ${n(cx - r)} ${n(cy)} c ${n(cx - r)} ${n(cy - k)} ${n(cx - k)} ${n(cy - r)} ${n(cx)} ${n(cy - r)} c ` +
      `${n(cx + k)} ${n(cy - r)} ${n(cx + r)} ${n(cy - k)} ${n(cx + r)} ${n(cy)} c f`);
  }
  poligono(puntos, relleno) {
    const [p0, ...resto] = puntos;
    this.pag.ops.push(`${relleno} rg ${num(p0[0])} ${num(p0[1])} m ${resto.map((p) => `${num(p[0])} ${num(p[1])} l`).join(" ")} h f`);
  }
  // Marca de verificación (✓) dibujada con trazos, porque Helvetica no trae ese glifo.
  check(x, y, s, color = C.blanco, grosor = 1.5) {
    this.pag.ops.push(`q 1 J 1 j ${color} RG ${num(grosor)} w ${num(x)} ${num(y + s * 0.5)} m ${num(x + s * 0.38)} ${num(y + s * 0.1)} l ${num(x + s)} ${num(y + s * 0.92)} l S Q`);
  }
  imagen(nombre, x, y, w, h) { this.pag.ops.push(`q ${num(w)} 0 0 ${num(h)} ${num(x)} ${num(y)} cm /${nombre} Do Q`); }
}
function literal(bytes) {
  let s = "(";
  for (const b of bytes) {
    if (b === 40 || b === 41 || b === 92) s += "\\" + String.fromCharCode(b);
    else if (b < 32 || b > 126) s += "\\" + b.toString(8).padStart(3, "0");
    else s += String.fromCharCode(b);
  }
  return s + ")";
}
function envolver(txt, tabla, pt, maxAncho) {
  const palabras = String(txt || "").split(/\s+/).filter(Boolean);
  const lineas = [];
  let actual = "";
  for (const p of palabras) {
    const prueba = actual ? actual + " " + p : p;
    if (anchoBytes(aBytes(prueba), tabla, pt) <= maxAncho || !actual) actual = prueba;
    else { lineas.push(actual); actual = p; }
  }
  if (actual) lineas.push(actual);
  return lineas;
}
const anchoTxt = (txt, tabla, pt) => anchoBytes(aBytes(txt), tabla, pt);

// Entrada:
//   acreditacion: fila de la solicitud ({ id, nombre, email, dni, equipo, tipo_evento, tipo_acreditacion, funciones, jornada_partido, fecha_partido })
//   contrato:     fila de acreditaciones_contratos ({ version, nombre, firma, firmado_at })
// Salida: Uint8Array con el PDF.
export async function construirPdfContratoAcreditacion({ acreditacion, contrato }) {
  const a = acreditacion || {};
  const c = contrato || {};
  const L = new Lienzo();
  const ancho = L.anchoUtil;
  const derecha = MARGEN.izq + ancho;
  const firmado = fechaHoraMadrid(c.firmado_at);
  const anio = (String(c.firmado_at || "").slice(0, 4)) || String(new Date().getUTCFullYear());
  const ref = `EOF/ACR/${anio}${a.id ? "-" + String(a.id).padStart(5, "0") : ""}`;
  const version = c.version || "2.0";
  const nombre = a.nombre || c.nombre || "";

  // ---- Cabecera: banda azul a sangre con formas, título y ficha de referencia ----
  const altoBanda = 128;
  const yBanda = A4.h - altoBanda;
  L.rect(0, yBanda, A4.w, altoBanda, { relleno: C.azul });
  L.poligono([[A4.w - 235, A4.h], [A4.w, A4.h], [A4.w, yBanda], [A4.w - 305, yBanda]], C.azulSuave);
  L.poligono([[A4.w - 120, A4.h], [A4.w, A4.h], [A4.w, yBanda + 40]], C.azulProfundo);
  L.rect(0, yBanda - 4, A4.w, 4, { relleno: C.dorado });
  L.rect(MARGEN.izq, A4.h - 41, 16, 2, { relleno: C.dorado });
  L.texto(MARGEN.izq + 24, A4.h - 44, "ELOTROFÚTBOL  ·  COLABORADORES", { fuente: "F2", pt: 8, color: C.dorado });
  L.texto(MARGEN.izq, A4.h - 80, "Contrato de acreditación", { fuente: "F2", pt: 25, color: C.blanco });
  L.texto(MARGEN.izq, A4.h - 101, "Condiciones para solicitar y usar acreditaciones de prensa", { fuente: "F3", pt: 10, color: C.claro });

  // Ficha de referencia (derecha de la banda)
  const fichas = [["REFERENCIA", ref], ["VERSIÓN", version]];
  if (firmado.fecha) fichas.push(["FECHA DE FIRMA", firmado.fecha]);
  const altoFicha = 16 + fichas.length * 25;
  const anchoFicha = 140, xFicha = derecha - anchoFicha, yFicha = A4.h - 30 - altoFicha;
  L.rrect(xFicha, yFicha, anchoFicha, altoFicha, 5, { relleno: C.azulProfundo, borde: C.dorado, grosor: 0.7 });
  fichas.forEach(([k, v], i) => {
    const yy = yFicha + altoFicha - 22 - i * 25;
    L.texto(xFicha + 12, yy + 9, k, { fuente: "F2", pt: 6.3, color: C.dorado });
    L.texto(xFicha + 12, yy - 2.5, v, { fuente: "F2", pt: 8.8, color: C.blanco });
  });

  // ---- Sello de estado bajo la banda ----
  L.y = yBanda - 30;
  if (firmado.fecha) {
    const etq = "FIRMADO ELECTRÓNICAMENTE";
    const wEtq = anchoTxt(etq, ANCHO_HB, 7.4);
    L.rrect(MARGEN.izq, L.y - 5, wEtq + 34, 18, 9, { relleno: C.verdeFondo, borde: C.verdeBorde, grosor: 0.7 });
    L.circulo(MARGEN.izq + 12, L.y + 4, 5.2, { relleno: C.verde });
    L.check(MARGEN.izq + 9.2, L.y + 1.6, 5.6, C.blanco, 1.1);
    L.texto(MARGEN.izq + 22, L.y + 1.6, etq, { fuente: "F2", pt: 7.4, color: C.verde });
    L.texto(MARGEN.izq + wEtq + 46, L.y + 1.6, `${firmado.fecha}  ·  ${firmado.hora} h (hora de Madrid)`, { pt: 8.5, color: C.gris });
  }
  L.y -= 28;

  // ---- Ficha de datos de la solicitud: rejilla de dos columnas ----
  const filas = [
    ["Colaborador", nombre], ["Correo", a.email], ["DNI/NIE", a.dni], ["Equipo", a.equipo],
    ["Evento", a.tipo_evento], ["Acreditación", a.tipo_acreditacion], ["Funciones", a.funciones],
    ["Jornada y partido", a.jornada_partido],
    ["Fecha del partido", a.fecha_partido ? String(a.fecha_partido).split("-").reverse().join("/") : ""],
  ].filter(([, v]) => v);
  const padX = 18, colGap = 18;
  const anchoCol = (ancho - padX * 2 - colGap) / 2;
  const anchoCompleto = ancho - padX * 2;
  const celdas = filas.map(([k, v]) => {
    const enMedia = envolver(v, ANCHO_H, 9.8, anchoCol);
    const ancha = enMedia.length > 1;
    return { k, ancha, ls: ancha ? envolver(v, ANCHO_H, 9.8, anchoCompleto) : enMedia };
  });
  // Distribuye en filas: dos celdas cortas juntas; una larga ocupa toda la fila.
  const rejilla = [];
  let pendiente = null;
  for (const ce of celdas) {
    if (ce.ancha) { if (pendiente) { rejilla.push([pendiente]); pendiente = null; } rejilla.push([ce]); }
    else if (pendiente) { rejilla.push([pendiente, ce]); pendiente = null; }
    else pendiente = ce;
  }
  if (pendiente) rejilla.push([pendiente]);
  const altoFila = (fila) => 11 + Math.max(...fila.map((ce) => ce.ls.length)) * 12.6 + 9;
  const altoCaja = 40 + rejilla.reduce((s, f) => s + altoFila(f), 0) - 2;
  L.hueco(altoCaja + 14);
  const yCaja = L.y - altoCaja;
  L.rrect(MARGEN.izq, yCaja, ancho, altoCaja, 6, { relleno: C.fondo, borde: C.borde, grosor: 0.7 });
  L.rect(MARGEN.izq, yCaja + 10, 3.2, altoCaja - 20, { relleno: C.dorado });
  L.texto(MARGEN.izq + padX, L.y - 22, "DATOS DE LA SOLICITUD", { fuente: "F2", pt: 7.6, color: C.doradoOscuro });
  L.linea(MARGEN.izq + padX, L.y - 29, derecha - padX, L.y - 29, { color: C.borde });
  let yf = L.y - 29;
  for (const fila of rejilla) {
    yf -= 17;
    fila.forEach((ce, i) => {
      const x = MARGEN.izq + padX + i * (anchoCol + colGap);
      L.texto(x, yf, ce.k.toUpperCase(), { fuente: "F2", pt: 6.6, color: C.grisClaro });
      ce.ls.forEach((ln, j) => L.texto(x, yf - 12.4 - j * 12.6, ln, { pt: 9.8, fuente: "F1", color: C.azul }));
    });
    yf -= altoFila(fila) - 17;
  }
  L.y = yCaja - 30;

  // ---- Bloques de texto ----
  const seccion = (txt) => {
    L.hueco(70);
    L.rect(MARGEN.izq, L.y - 4, 3.5, 18, { relleno: C.dorado });
    L.texto(MARGEN.izq + 12, L.y, txt, { fuente: "F2", pt: 14, color: C.azul });
    L.linea(MARGEN.izq, L.y - 11, derecha, L.y - 11, { color: C.borde });
    L.y -= 30;
  };
  // Párrafo justificado con control de viudas y huérfanas (nunca queda una sola línea suelta).
  const parrafo = (txt, { fuente = "F1", pt = TIPO.cuerpo, x0 = 0, color = C.texto, marca = null, num: n, separacion = 5.5, justificar = true } = {}) => {
    const tabla = fuente === "F2" ? ANCHO_HB : ANCHO_H;
    const anchoSangria = n ? Math.max(24, anchoTxt(n, ANCHO_HB, pt) + 7) : marca ? 12 : 0;
    const anchoLinea = ancho - x0 - anchoSangria;
    const ls = envolver(txt, tabla, pt, anchoLinea);
    const alto = TIPO.interlineado;
    ls.forEach((ln, i) => {
      const juntas = (i === 0 && ls.length > 1) || (i === ls.length - 2 && ls.length > 2) ? 2 : 1;
      L.hueco(alto * juntas + 2);
      if (i === 0) {
        if (n) L.texto(MARGEN.izq + x0, L.y, n, { fuente: "F2", pt, color: C.doradoOscuro });
        else if (marca === "punto") L.circulo(MARGEN.izq + x0 + 2.6, L.y + pt * 0.3, 1.8, { relleno: C.doradoOscuro });
        else if (marca === "cuadro") L.rect(MARGEN.izq + x0, L.y + pt * 0.05, 4.4, 4.4, { relleno: C.dorado });
      }
      let tw = 0;
      const huecos = (ln.match(/ /g) || []).length;
      if (justificar && i < ls.length - 1 && huecos > 0) {
        const extra = (anchoLinea - anchoTxt(ln, tabla, pt)) / huecos;
        if (extra > 0 && extra < pt * 0.42) tw = extra;
      }
      L.texto(MARGEN.izq + x0 + anchoSangria, L.y, ln, { fuente, pt, color, tw });
      L.y -= alto;
    });
    L.y -= separacion;
  };
  const clausula = (i, cl) => {
    L.hueco(80);
    L.y -= 8;
    const yb = L.y;
    L.rrect(MARGEN.izq, yb - 6, 21, 21, 5, { relleno: C.azul });
    const num = String(i + 1);
    L.texto(MARGEN.izq + 10.5 - anchoTxt(num, ANCHO_HB, 10.5) / 2, yb + 1, num, { fuente: "F2", pt: 10.5, color: C.dorado });
    L.texto(MARGEN.izq + CUERPO_X + 2, yb + 0.5, cl.titulo, { fuente: "F2", pt: 11.6, color: C.azul });
    const etiqueta = `CLÁUSULA ${cl.orden.toUpperCase()}`;
    L.texto(derecha - anchoTxt(etiqueta, ANCHO_HB, 6.8), yb + 1, etiqueta, { fuente: "F2", pt: 6.8, color: C.doradoOscuro });
    L.linea(MARGEN.izq + CUERPO_X + 2, yb - 11, derecha, yb - 11, { color: C.borde });
    L.y = yb - 28;
  };

  seccion("Reunidos");
  parrafo("De una parte, ElOtroFútbol (ELOTROFÚTBOLTV), en adelante, «el medio».");
  parrafo(`De otra parte, ${nombre || "el colaborador"}, colaborador (fotógrafo o redactor) que solicita la acreditación con su cuenta de ElOtroFútbol, identificado con los datos (nombre, correo y DNI/NIE) que facilita en el formulario, en adelante, «el colaborador».`);
  parrafo("Ambas partes se reconocen capacidad para obligarse y acuerdan celebrar este contrato, que se rige por las siguientes cláusulas.", { separacion: 12 });

  CONTRATO_ACRED_CLAUSULAS.forEach((cl, i) => {
    clausula(i, cl);
    for (let bi = 0; bi < cl.bloques.length; bi++) {
      const b = cl.bloques[bi];
      if (b.t === "sub") parrafo(b.x, { num: b.n, x0: CUERPO_X });
      else if (b.t === "h") {
        let n = 0;
        while (cl.bloques[bi + 1 + n] && cl.bloques[bi + 1 + n].t === "li") n++;
        L.hueco(34 + n * 16);
        parrafo(b.x, { fuente: "F2", color: C.azul, x0: CUERPO_X, marca: "cuadro", separacion: 2.5, justificar: false });
      } else if (b.t === "li") { const ultimo = !(cl.bloques[bi + 1] && cl.bloques[bi + 1].t === "li"); parrafo(b.x, { x0: CUERPO_X + 12, marca: "punto", separacion: ultimo ? 7 : 2.5, justificar: false }); }
      else parrafo(b.x, { x0: CUERPO_X });
    }
    L.y -= 8;
  });

  // Separador de cierre
  L.hueco(40);
  const fin = "FIN DE LAS CLÁUSULAS";
  const wFin = anchoTxt(fin, ANCHO_HB, 7);
  const xc = MARGEN.izq + ancho / 2;
  L.linea(MARGEN.izq, L.y + 2.5, xc - wFin / 2 - 14, L.y + 2.5, { color: C.borde });
  L.linea(xc + wFin / 2 + 14, L.y + 2.5, derecha, L.y + 2.5, { color: C.borde });
  L.texto(xc - wFin / 2, L.y, fin, { fuente: "F2", pt: 7, color: C.grisClaro });
  L.y -= 34;

  // ---- Firmas (siempre juntas en la misma página) ----
  const imagenFirma = await pngARgb(c.firma);
  L.hueco(330);
  seccion("Firmas");
  const intro = `Y en prueba de conformidad, ambas partes firman este contrato${firmado.fecha ? ", en la fecha indicada: " + firmado.fecha : ""}. La firma del colaborador queda registrada junto a la solicitud, con la fecha de firma.`;
  parrafo(intro, { separacion: 14 });

  const hueco = 16, colAncho = (ancho - hueco) / 2, altoCajaFirma = 132;
  const yTop = L.y;
  const cajaFirma = (x, etiqueta) => {
    L.rrect(x, yTop - altoCajaFirma, colAncho, altoCajaFirma, 6, { relleno: C.blanco, borde: C.borde, grosor: 0.9 });
    L.rrect(x, yTop - 26, colAncho, 26, 6, { relleno: C.fondo });
    L.rect(x, yTop - 26, colAncho, 8, { relleno: C.fondo });
    L.linea(x, yTop - 26, x + colAncho, yTop - 26, { color: C.borde });
    L.rect(x + 14, yTop - 16.5, 3, 8, { relleno: C.dorado });
    L.texto(x + 23, yTop - 15.5, etiqueta, { fuente: "F2", pt: 7.4, color: C.doradoOscuro });
    L.linea(x + 14, yTop - 98, x + colAncho - 14, yTop - 98, { color: "0.25 0.28 0.34", grosor: 0.7 });
  };
  const x1 = MARGEN.izq, x2 = MARGEN.izq + colAncho + hueco;
  cajaFirma(x1, "POR EL MEDIO");
  cajaFirma(x2, "EL COLABORADOR");
  L.texto(x1 + 16, yTop - 78, "ElOtroFútbol", { fuente: "F3", pt: 23, color: C.azul });
  if (imagenFirma) {
    const maxW = colAncho - 32, maxH = 62;
    const esc = Math.min(maxW / imagenFirma.ancho, maxH / imagenFirma.alto);
    const w = imagenFirma.ancho * esc, h = imagenFirma.alto * esc;
    L.imagen("Im1", x2 + 16, yTop - 96 + (maxH - h) / 2, w, h);
  } else L.texto(x2 + 16, yTop - 68, "(Firma manuscrita registrada en la solicitud)", { fuente: "F3", pt: 8.8, color: C.gris });
  L.texto(x1 + 14, yTop - 111, "Fdo.: ElOtroFútbol", { fuente: "F2", pt: 9.4, color: C.azul });
  L.texto(x1 + 14, yTop - 123, "En representación del medio", { pt: 8, color: C.gris });
  L.texto(x2 + 14, yTop - 111, `Fdo.: ${nombre}`, { fuente: "F2", pt: 9.4, color: C.azul });
  if (firmado.fecha) L.texto(x2 + 14, yTop - 123, `Firmado el ${firmado.fecha} a las ${firmado.hora} h`, { pt: 8, color: C.gris });
  L.y = yTop - altoCajaFirma - 16;

  // Sello de verificación
  const textoSello = `Firmado de forma electrónica al enviar la solicitud${a.id ? " n.º " + a.id : ""}. Este documento es una copia del contrato aceptado, con la versión ${version} de las condiciones.`;
  const lsSello = envolver(textoSello, ANCHO_H, 8.4, ancho - 62);
  const altoSello = 32 + lsSello.length * 11.4;
  L.hueco(altoSello + 4);
  const ys = L.y - altoSello;
  L.rrect(MARGEN.izq, ys, ancho, altoSello, 6, { relleno: C.verdeFondo, borde: C.verdeBorde, grosor: 0.8 });
  L.circulo(MARGEN.izq + 24, ys + altoSello / 2, 10, { relleno: C.verde });
  L.check(MARGEN.izq + 18.8, ys + altoSello / 2 - 5, 11, C.blanco, 1.8);
  L.texto(MARGEN.izq + 44, ys + altoSello - 17, "Firma electrónica registrada", { fuente: "F2", pt: 9.4, color: C.verde });
  lsSello.forEach((ln, i) => L.texto(MARGEN.izq + 44, ys + altoSello - 30 - i * 11.4, ln, { pt: 8.4, color: C.gris }));
  L.y = ys - 8;

  // ---- Cabecera de continuación y pies de página ----
  const total = L.paginas.length;
  L.paginas.forEach((p, i) => {
    if (i > 0) {
      p.ops.push(`${C.azul} rg 0 ${num(A4.h - 22)} ${num(A4.w)} 22 re f`);
      p.ops.push(`${C.dorado} rg 0 ${num(A4.h - 25)} ${num(A4.w)} 3 re f`);
      p.ops.push(`BT /F2 6.8 Tf ${C.dorado} rg ${num(MARGEN.izq)} ${num(A4.h - 14)} Td ${literal(aBytes("ELOTROFÚTBOL  ·  CONTRATO DE ACREDITACIÓN"))} Tj ET`);
      const refTxt = `Ref. ${ref}`;
      p.ops.push(`BT /F1 6.8 Tf ${C.claro} rg ${num(derecha - anchoTxt(refTxt, ANCHO_H, 6.8))} ${num(A4.h - 14)} Td ${literal(aBytes(refTxt))} Tj ET`);
    }
    const pie = `ElOtroFútbol · Contrato de acreditación · Ref. ${ref}`;
    const nPag = `Página ${i + 1} de ${total}`;
    p.ops.push(`${C.borde} RG 0.6 w ${num(MARGEN.izq)} 46 m ${num(derecha)} 46 l S`);
    p.ops.push(`${C.dorado} rg ${num(MARGEN.izq)} 31.4 4 4 re f`);
    p.ops.push(`BT /F1 7.6 Tf ${C.gris} rg ${num(MARGEN.izq + 10)} 30.5 Td ${literal(aBytes(pie))} Tj ET`);
    p.ops.push(`BT /F2 7.6 Tf ${C.azul} rg ${num(derecha - anchoTxt(nPag, ANCHO_HB, 7.6))} 30.5 Td ${literal(aBytes(nPag))} Tj ET`);
  });

  return await escribirPdf(L.paginas, imagenFirma, { titulo: `Contrato de acreditación ${ref}`, autor: "ElOtroFútbol", fecha: c.firmado_at });
}

async function escribirPdf(paginas, imagen, meta) {
  const enc = new TextEncoder();
  const partes = [];
  const offsets = [];
  let largo = 0;
  const poner = (b) => { const u = typeof b === "string" ? enc.encode(b) : b; partes.push(u); largo += u.length; };
  const objeto = (n, cuerpo) => { offsets[n] = largo; poner(`${n} 0 obj\n`); poner(cuerpo); poner("\nendobj\n"); };
  const flujo = async (n, dic, datos) => {
    const comp = await comprimir(datos);
    const bytes = comp || datos;
    offsets[n] = largo;
    poner(`${n} 0 obj\n<< ${dic} /Length ${bytes.length}${comp ? " /Filter /FlateDecode" : ""} >>\nstream\n`);
    poner(bytes);
    poner("\nendstream\nendobj\n");
  };

  // Numeración: 1 Catálogo, 2 Páginas, 3-5 fuentes, 6 info, 7 imagen (si hay), luego (página, contenido) por cada página.
  const hayImg = !!imagen;
  const primera = hayImg ? 8 : 7;
  poner("%PDF-1.4\n"); poner(new Uint8Array([37, 226, 227, 207, 211, 10]));
  objeto(1, "<< /Type /Catalog /Pages 2 0 R /Lang (es-ES) >>");
  objeto(2, `<< /Type /Pages /Count ${paginas.length} /Kids [${paginas.map((_, i) => `${primera + i * 2} 0 R`).join(" ")}] >>`);
  objeto(3, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
  objeto(4, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
  objeto(5, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Oblique /Encoding /WinAnsiEncoding >>");
  const f = new Date(meta.fecha);
  const d = isNaN(f.getTime()) ? new Date() : f;
  const pdfFecha = `D:${d.toISOString().replace(/[-:T]/g, "").slice(0, 14)}Z`;
  objeto(6, `<< /Title ${literal(aBytes(meta.titulo))} /Author ${literal(aBytes(meta.autor))} /Subject ${literal(aBytes("Contrato de acreditación de prensa firmado"))} /Producer ${literal(aBytes("ElOtroFútbol"))} /CreationDate (${pdfFecha}) >>`);
  if (hayImg) await flujo(7, `/Type /XObject /Subtype /Image /Width ${imagen.ancho} /Height ${imagen.alto} /ColorSpace /DeviceRGB /BitsPerComponent 8`, imagen.rgb);
  for (let i = 0; i < paginas.length; i++) {
    const n = primera + i * 2;
    objeto(n, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${A4.w} ${A4.h}] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R >>${hayImg ? " /XObject << /Im1 7 0 R >>" : ""} >> /Contents ${n + 1} 0 R >>`);
    await flujo(n + 1, "", enc.encode(paginas[i].ops.join("\n")));
  }
  const total = primera + paginas.length * 2;
  const inicioXref = largo;
  poner(`xref\n0 ${total}\n0000000000 65535 f \n`);
  for (let n = 1; n < total; n++) poner(`${String(offsets[n]).padStart(10, "0")} 00000 n \n`);
  poner(`trailer\n<< /Size ${total} /Root 1 0 R /Info 6 0 R >>\nstartxref\n${inicioXref}\n%%EOF\n`);
  const salida = new Uint8Array(largo);
  let o = 0;
  for (const p of partes) { salida.set(p, o); o += p.length; }
  return salida;
}
