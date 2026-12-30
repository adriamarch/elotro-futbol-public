// src-worker.js — Worker de Cloudflare para el sitio (Pages con "main"
// apuntando aquí, ver wrangler.jsonc: "main": "src-worker.js"). Es EL
// ARCHIVO QUE REALMENTE SE DESPLIEGA con "wrangler deploy" desde la raíz
// del proyecto — importante: existe también public/_worker.js (copia idéntica, ambos EXCLUIDOS de los assets públicos vía .assetsignore y bloqueados en esRutaPrivada) con el
// mismo contenido; mantener ambos sincronizados si se vuelve a tocar
// esta lógica (o, mejor, mover uno a ser el único real más adelante).
//
// Pages sirve "public/" como archivos estáticos. Este worker se ejecuta
// ANTES de esa capa de estáticos, con una única función: cuando la ruta
// es /futbol/{categoria}/{slug}, reescribe la petición internamente hacia
// /noticia.html?slug={slug} y sirve ESE archivo (con env.ASSETS.fetch),
// pero sin redirigir el navegador: la barra de direcciones se queda en
// la URL bonita. noticia.html no cambia cómo lee el slug (sigue siendo
// un parámetro de la URL real que le llega), así que no hace falta
// tocarlo aquí.
//
// SIN REDIRECCIONES entre formatos de enlace. Antes este archivo también
// hacía un 301 de /noticia.html?slug=... hacia la URL bonita equivalente,
// para "unificar" el enlace de toda noticia al formato nuevo. Eso causaba
// un bucle infinito: la reescritura interna de arriba genera justo una
// petición a "/noticia.html?slug=...", que volvía a pasar por ESTE MISMO
// worker (Cloudflare Pages lo ejecuta en cada fetch, incluidos los
// internos) y coincidía con la regla del 301, que redirigía de vuelta a
// la URL bonita -> que reentraba en la reescritura de arriba -> bucle
// ("elotrofutbol.eu te ha redirigido demasiadas veces").
//
// La solución no es "arreglar" ese 301: es no tenerlo. Cada noticia ya
// decide su propio formato de enlace, para siempre, en el momento de
// crearse (columna usa_url_bonita en la tabla articles, ver
// worker/schema.sql y worker/src/index.js -> urlNoticia()):
//   - Noticias nuevas: enlace bonito /futbol/{categoria}/{slug}.
//   - Noticias que ya existían: conservan su enlace de siempre,
//     /noticia.html?slug={slug}.
// Este worker simplemente SIRVE los dos formatos, sin convertir nunca
// uno en otro ni redirigir entre ellos.
//
// El resto de rutas (todo lo demás: css, js, imágenes, otras páginas)
// no se tocan: caen directas a env.ASSETS.fetch(request), que es
// exactamente lo que Pages hacía antes de que existiera este archivo.
//
// IMPORTANTE sobre el formato: tiene que ser Module syntax
// (export default { fetch(request, env) {...} }), NUNCA Service Worker
// clásico (addEventListener("fetch", ...)). Es un requisito documentado
// de Cloudflare Pages "Advanced Mode": con Service Worker syntax no
// existe "env" ni el binding ASSETS, así que no hay forma de reenviar a
// los estáticos correctamente.
//
// Importante también: este worker corre en el dominio del SITIO (Pages),
// no en el de la API (Cloudflare Workers de worker/). Son proyectos
// Cloudflare distintos y este archivo no substituye a worker/src/index.js.

// Página de mantenimiento temporal para el SITIO (Cloudflare Pages).
// Es la misma plantilla visual que worker/src/index.js usa para la API
// (paginaMantenimiento) -- se duplica aquí porque son dos proyectos
// Cloudflare distintos (Pages y Workers) que no comparten código en
// tiempo de ejecución. Si se cambia el diseño en un sitio, replicarlo
// en el otro para que ambos digan lo mismo.
function escapeHtmlMantenimiento(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

function paginaMantenimientoSitio(horaHasta) {
  const fraseHora = horaHasta
    ? `Volvemos sobre las <strong>${escapeHtmlMantenimiento(horaHasta)}</strong>.`
    : "Volvemos en breve.";
  return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="robots" content="noindex">
<title>ELOTROFÚTBOLTV — En mantenimiento</title>
<style>
  @keyframes float {
    0%, 100% { transform: translateY(0); }
    50% { transform: translateY(-14px); }
  }
  @keyframes pulse {
    0%, 100% { opacity: 1; }
    50% { opacity: .55; }
  }
  * { box-sizing: border-box; }
  html, body {
    margin: 0; padding: 0; height: 100%;
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
  }
  body {
    min-height: 100vh;
    display: flex; align-items: center; justify-content: center;
    background: radial-gradient(circle at 20% 20%, #0f3d5c 0%, #0a2540 45%, #061627 100%);
    color: #eaf2f8;
    overflow: hidden;
    position: relative;
  }
  body::before, body::after {
    content: "";
    position: absolute;
    border-radius: 50%;
    filter: blur(60px);
    opacity: .35;
  }
  body::before {
    width: 420px; height: 420px;
    background: #e63946;
    top: -120px; left: -120px;
  }
  body::after {
    width: 380px; height: 380px;
    background: #1d7a8c;
    bottom: -140px; right: -100px;
  }
  .card {
    position: relative;
    z-index: 1;
    max-width: 480px;
    margin: 24px;
    padding: 48px 36px;
    text-align: center;
    background: rgba(255,255,255,0.06);
    border: 1px solid rgba(255,255,255,0.12);
    border-radius: 24px;
    backdrop-filter: blur(14px);
    box-shadow: 0 25px 60px rgba(0,0,0,0.45);
  }
  .ball {
    font-size: 56px;
    display: inline-block;
    animation: float 3s ease-in-out infinite;
  }
  h1 {
    margin: 20px 0 8px;
    font-size: 26px;
    letter-spacing: .3px;
    color: #ffffff;
  }
  p {
    margin: 0 0 6px;
    font-size: 15.5px;
    line-height: 1.6;
    color: #c6d6e2;
  }
  .badge {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    margin-top: 22px;
    padding: 8px 16px;
    border-radius: 999px;
    background: rgba(230, 57, 70, 0.15);
    border: 1px solid rgba(230, 57, 70, 0.4);
    color: #ff9aa2;
    font-size: 13px;
    font-weight: 600;
    letter-spacing: .4px;
    text-transform: uppercase;
  }
  .dot {
    width: 8px; height: 8px;
    border-radius: 50%;
    background: #ff5a64;
    animation: pulse 1.4s ease-in-out infinite;
  }
  .brand {
    margin-top: 28px;
    font-size: 13px;
    letter-spacing: 1.5px;
    text-transform: uppercase;
    color: rgba(234,242,248,0.45);
  }
  .brand b { color: rgba(234,242,248,0.75); }
</style>
</head>
<body>
  <div class="card">
    <span class="ball">⚽</span>
    <h1>Estamos haciendo un ajuste rápido</h1>
    <p>ELOTROFÚTBOLTV vuelve enseguida, mejor que nunca.</p>
    <p>${fraseHora}</p>
    <div class="badge"><span class="dot"></span>Mantenimiento en curso</div>
    <div class="brand">EL<b>OTRO</b>FÚTBOLTV</div>
  </div>
</body>
</html>`;
}

// ============================================================
// SEO EN SERVIDOR PARA noticia.html
//
// Antes, todos los metadatos (og:*, twitter:*, JSON-LD, canonical,
// hreflang...) los inyectaba public/js/seo.js DESPUÉS de que el
// navegador ejecutara JS y la API respondiera. Eso significa que
// cualquier bot que no ejecute JavaScript (la mayoría de crawlers de
// redes sociales: Facebook/WhatsApp/Twitter-X, y muchos bots de
// mensajería) ve el HTML genérico de la plantilla, no el de la
// noticia real: mala vista previa al compartir el enlace y peor señal
// para SEO.
//
// Estas funciones reescriben el <head> de noticia.html EN EL WORKER,
// antes de servirlo, usando los mismos datos que ya expone
// /api/articles/{slug}. seo.js se deja intacto y sigue actuando en
// cliente (recalcula lo mismo si el usuario cambia de idioma con el
// selector, o simplemente confirma lo que ya se sirvió) — es un
// refuerzo, no una sustitución de esa lógica de cliente.
// ============================================================

const SEO_DOMINIO_WORKER = "https://elotrofutbol.eu";
// Dominio principal del sitio y los nombres que redirigen a él (ver el bloque de redirección en fetch()).
const HOST_PRINCIPAL = "elotrofutbol.eu";
// Solo www.elotrofutbol.eu se redirige al principal (elotrofutbol.eu); el dominio principal se sirve tal cual.
const HOSTS_A_REDIRIGIR_AL_PRINCIPAL = new Set([
  "www.elotrofutbol.eu",
]);
const SEO_NOMBRE_SITIO = "ELOTROFÚTBOLTV";
// Debe coincidir con SEO_IDIOMAS de public/js/seo.js.
const SEO_IDIOMAS_WORKER = {
  es: { html: "es", ogLocale: "es_ES" },
  eu: { html: "eu", ogLocale: "eu_ES" },
  ca: { html: "ca", ogLocale: "ca_ES" },
  gl: { html: "gl", ogLocale: "gl_ES" },
  en: { html: "en", ogLocale: "en_US" },
};
const SEO_IDIOMA_DEFECTO_WORKER = "es";
const SEO_TWITTER_SITE = "@elotrofutbol";

// ENCUADRE SIN FOCO ELEGIDO (blindaje contra caras cortadas en X/Facebook/WhatsApp).
// g_auto elige "la zona interesante" y en fotos de acción se queda con el balón o las
// piernas y corta la cabeza. Sin foco se aplica, por orden:
//   1) foto vertical/cuadrada conocida (ancho/alto < 1,15): se muestra ENTERA sobre un
//      fondo difuminado de la propia foto (c_pad + b_blurred): no se corta nada;
//   2) resto: recorte que se centra en la CARA mayor (g_face:auto) y, si no hay ninguna
//      cara, vuelve solo a g_auto.
// Con foco elegido por el redactor no cambia nada (g_xy_center). Mismo cálculo en
// worker/src/index.js y worker-secondary/src/index.js (un test exige la MISMA URL).
const SEO_RATIO_FOTO_VERTICAL = 1.15;
const SEO_GRAVEDAD_SIN_FOCO = "g_face:auto";

// Imagen para redes y Google Discover: las fotos de el almacén de fotos se sirven en un
// recorte JPG del tamaño pedido (WhatsApp/Facebook/X piden ~1,91:1 y pesos
// bajos; algunos no soportan webp/avif, por eso f_jpg y no f_auto). Si la URL no
// es de el almacén de fotos se devuelve igual y sin dimensiones conocidas.
// Fotos guardadas en R2 (dominio propio, ver subirAR2 en worker/src/index.js): no hay URL de
// transformación propia como en el almacén de fotos, se recortan con Cloudflare Image Transformations
// (/cdn-cgi/image/<opciones>/<url original>, mismo dominio que el sitio). Mantener el host igual
// que EOF_R2_HOST de js/config.js.
const SEO_HOST_R2 = "https://media.elotrofutbol.eu/";
// Otros dominios públicos del mismo bucket (ver EOF_R2_HOSTS_EXTRA en js/config.js).
const SEO_HOSTS_R2_EXTRA = [];
function seoEsUrlR2(url) {
  return typeof url === "string"
    && (url.indexOf(SEO_HOST_R2) === 0 || SEO_HOSTS_R2_EXTRA.some((h) => url.indexOf(h) === 0))
    && /\.(?:jpe?g|png|webp|heic|heif|tiff?|bmp)(?:[?#]|$)/i.test(url);
}
// "gravity" de Cloudflare: "0.62x0.3" (centro del recorte, fracciones 0-1) o "auto" (saliencia).
function seoGravedadR2(foco, dims, ancho, alto) {
  const pf = seoFocoCentro(foco, dims, ancho, alto) || seoFocoXY(foco);
  return pf ? `${pf.x}x${pf.y}` : "auto";
}
function seoUrlRecorteR2(origenAbs, ancho, alto, gravedad, calidad) {
  return `${SEO_DOMINIO_WORKER}/cdn-cgi/image/width=${ancho},height=${alto},fit=crop,gravity=${gravedad},format=jpeg,quality=${calidad}/${origenAbs}`;
}

// Formatos que X, Facebook, WhatsApp, etc. no pintan en la tarjeta de un enlace.
const SEO_RE_FORMATO_NO_SOCIAL = /^data:|\.(?:avif|heic|heif|tiff?|bmp|svg)(?:[?#]|$)/i;

function seoImagenSocialWorker(url, ancho, alto, foco, dims) {
  if (!url || typeof url !== "string") return { url: url || "", ancho: 0, alto: 0 };
  if (seoEsUrlR2(url)) {
    const dimsConocidasR2 = dims || OG_DIMS_MEM.get(url) || null;
    return { url: seoUrlRecorteR2(url, ancho, alto, seoGravedadR2(foco, dimsConocidasR2, ancho, alto), 85), ancho, alto };
  }
  if (SEO_RE_FORMATO_NO_SOCIAL.test(url)) return { url: seoUrlAbsolutaWorker("img/og-default.png"), ancho: 1200, alto: 630 };
  return { url, ancho: 0, alto: 0 };
}

// ---------- FOCO: parser ÚNICO del worker del sitio ----------
// Espejo EXACTO de EOF_FOCO.normalizar (public/js/foco.js) y de focoComoPar
// (worker/src/index.js): acepta "62% 30%", "62 30", "62.5% 30%", "center top",
// "right", {x, y} y [x, y]. Antes este worker solo entendía "N% N%" estricto y
// cualquier otro formato válido para la web (que sí lo pintaba bien) hacía que
// la tarjeta del enlace se recortase con g_auto, ignorando el foco elegido.
// Devuelve [x, y] (0-100, un decimal) o null si no hay un foco interpretable.
// Un test (worker/tests/foco-enlaces.test.mjs) lo contrasta con los otros dos.
const SEO_FOCO_PALABRAS_X = { left: 0, center: 50, right: 100 };
const SEO_FOCO_PALABRAS_Y = { top: 0, center: 50, bottom: 100 };
function seoFocoNumero(token, palabras) {
  if (token === null || token === undefined) return null;
  const t = String(token).trim().toLowerCase();
  if (!t) return null;
  if (Object.prototype.hasOwnProperty.call(palabras, t)) return palabras[t];
  const m = t.match(/^(-?\d{1,3}(?:\.\d+)?)%?$/);
  if (!m) return null;
  const n = parseFloat(m[1]);
  return Number.isFinite(n) ? Math.min(100, Math.max(0, n)) : null;
}
function seoFocoPar(valor) {
  if (valor === null || valor === undefined || valor === "") return null;
  let x = null;
  let y = null;
  if (typeof valor === "object") {
    if (Array.isArray(valor)) {
      x = seoFocoNumero(valor[0], SEO_FOCO_PALABRAS_X);
      y = seoFocoNumero(valor[1], SEO_FOCO_PALABRAS_Y);
    } else {
      x = seoFocoNumero(valor.x, SEO_FOCO_PALABRAS_X);
      y = seoFocoNumero(valor.y, SEO_FOCO_PALABRAS_Y);
    }
  } else if (typeof valor === "string" || typeof valor === "number") {
    const texto = String(valor).trim();
    if (texto.length > 40) return null;
    const partes = texto.split(/\s+/);
    if (partes.length === 1) {
      const unico = partes[0].toLowerCase();
      if (unico === "top" || unico === "bottom") {
        x = 50;
        y = SEO_FOCO_PALABRAS_Y[unico];
      } else {
        x = seoFocoNumero(unico, SEO_FOCO_PALABRAS_X);
        y = 50;
      }
    } else if (partes.length === 2) {
      const a = partes[0].toLowerCase();
      const b = partes[1].toLowerCase();
      if ((a === "top" || a === "bottom") && (b === "left" || b === "right" || b === "center")) {
        x = seoFocoNumero(b, SEO_FOCO_PALABRAS_X);
        y = seoFocoNumero(a, SEO_FOCO_PALABRAS_Y);
      } else {
        x = seoFocoNumero(a, SEO_FOCO_PALABRAS_X);
        y = seoFocoNumero(b, SEO_FOCO_PALABRAS_Y);
      }
    }
  }
  if (x === null || y === null) return null;
  return [Math.round(x * 10) / 10, Math.round(y * 10) / 10];
}
// Foco en forma canónica para claves de caché: "62% 30%", o "" si no hay foco
// válido o es el centro (que se recorta igual que sin foco).
function seoFocoClave(foco) {
  const par = seoFocoPar(foco);
  return par && !(par[0] === 50 && par[1] === 50) ? `${par[0]}% ${par[1]}%` : "";
}

// "62% 30%" -> { x: "0.62", y: "0.3" } (fracciones 0-1 de el almacén de fotos). null si
// no hay foco válido o es el centro por defecto.
function seoFocoXY(foco) {
  const par = seoFocoPar(foco);
  if (!par) return null;
  const x = par[0], y = par[1];
  if (x === 50 && y === 50) return null;
  // el almacén de fotos solo toma x/y como fracción si llevan decimales ("1" = 1 píxel):
  // 0 y 1 se escriben "0.0" y "1.0".
  const f = (n) => { const v = Math.round(n * 10) / 1000; return Number.isInteger(v) ? v.toFixed(1) : String(v); };
  return { x: f(x), y: f(y) };
}

// El foco de la web se pinta con object-position (X% Y%): el punto al X% de la
// foto queda al X% del marco, NO centrado. el almacén de fotos g_xy_center centra el
// recorte en el punto, que da otro encuadre (el sujeto sale más arriba/abajo
// que en la web). Con las medidas de la foto se calcula el centro de recorte
// que reproduce exactamente el de object-position. Devuelve {x, y} (fracciones
// el almacén de fotos) o null si no hay foco/medidas válidas.
function seoFocoCentro(foco, dims, ancho, alto) {
  const par = seoFocoPar(foco);
  if (!par || !dims || !(dims.w > 0) || !(dims.h > 0) || !(ancho > 0) || !(alto > 0)) return null;
  const fx = par[0] / 100, fy = par[1] / 100;
  if (fx === 0.5 && fy === 0.5) return null;
  const T = ancho / alto, A = dims.w / dims.h;
  let cx = 0.5, cy = 0.5;
  if (A > T) { const cw = dims.h * T; cx = (cw / 2 + (dims.w - cw) * fx) / dims.w; }
  else if (A < T) { const ch = dims.w / T; cy = (ch / 2 + (dims.h - ch) * fy) / dims.h; }
  const f = (n) => { const v = Math.round(Math.min(1, Math.max(0, n)) * 10000) / 10000; return Number.isInteger(v) ? v.toFixed(1) : String(v); };
  return { x: f(cx), y: f(cy) };
}

// Medidas (ancho x alto) de una foto de el almacén de fotos con fl_getinfo. null si no se puede.
// SIN medidas no se puede reproducir el encuadre de la web (object-position) y el
// recorte sale centrado en el punto: por eso se insiste (2 intentos, 3 s cada uno)
// y se recuerdan en memoria y en la caché compartida (las medidas de una foto no cambian).
const OG_DIMS_MEM = new Map();

// SEGURIDAD: JSON-LD dentro de <script>: un "</script>" (o "<!--") en un titulo/
// subtitulo cerraria el bloque y permitiria inyectar HTML/JS en la pagina.
// Escapar "<", ">" y "&" lo impide sin cambiar el significado del JSON.
function jsonLdSeguro(objeto) {
  return JSON.stringify(objeto)
    .replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
}

function escapeHtmlSeo(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

// "club" en articles puede ser un unico nombre en texto plano, o un
// array JSON de 2 clubes (previa/cronica vinculada a un resultado, ver
// resolverClubArticulo en worker/src/index.js): se muestra unido por
// " - " en vez del texto crudo del array.
function clubArticuloLegibleSeo(valorClub) {
  if (!valorClub) return "";
  try {
    const parsed = JSON.parse(valorClub);
    if (Array.isArray(parsed)) return parsed.filter((c) => typeof c === "string" && c.trim()).join(" - ");
  } catch {
    // No es JSON: club unico en texto plano.
  }
  return typeof valorClub === "string" ? valorClub : "";
}

// Lista de clubes de una noticia (1 o 2) como array de nombres. Mismo
// criterio que parsearClubArticulo() de public/js/config.js. Se usa para las
// palabras clave y las menciones (SportsTeam) del JSON-LD.
function listaClubsSeo(valorClub) {
  if (!valorClub) return [];
  try {
    const parsed = JSON.parse(valorClub);
    if (Array.isArray(parsed)) return parsed.filter((c) => typeof c === "string" && c.trim()).map((c) => c.trim());
  } catch {
    // No es JSON: club único en texto plano.
  }
  const txt = typeof valorClub === "string" ? valorClub.trim() : "";
  return txt && !txt.startsWith("[") ? [txt] : [];
}

function seoUrlAbsolutaWorker(pathConQuery) {
  try {
    return new URL(pathConQuery, SEO_DOMINIO_WORKER).toString();
  } catch {
    return SEO_DOMINIO_WORKER;
  }
}

// Recorta un texto a un número máximo de caracteres sin cortar palabras
// a la mitad, igual de criterio que resumText() en el cliente.
function resumirTextoSeo(texto, maxLen) {
  const limpio = String(texto ?? "").replace(/\s+/g, " ").trim();
  if (limpio.length <= maxLen) return limpio;
  const cortado = limpio.slice(0, maxLen);
  const ultimoEspacio = cortado.lastIndexOf(" ");
  return (ultimoEspacio > 0 ? cortado.slice(0, ultimoEspacio) : cortado).trim() + "…";
}

// HTML del cuerpo -> texto plano para la description y el wordCount. Antes solo
// se quitaban las etiquetas: "&nbsp;", "&amp;" o "&quot;" llegaban tal cual a la
// description, escapeHtmlSeo() los volvía a escapar y Google mostraba el texto
// literal "&nbsp;" en el snippet; además cada "&nbsp;" contaba como una palabra.
// Mismo criterio que resumText() de public/js/config.js (cliente): los cierres
// de bloque separan palabras, las etiquetas en línea no, y &amp; se decodifica
// el último para no decodificar dos veces.
function textoPlanoDesdeHtmlSeo(html) {
  return String(html ?? "")
    .replace(/<(script|style)\b[\s\S]*?<\/\1\s*>/gi, " ")
    .replace(/<\/?(?:p|div|br|li|ul|ol|h[1-6]|blockquote|tr|td|th|figure|figcaption|section|article|hr)\b[^>]*>/gi, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/&#x([0-9a-f]+);/gi, (m, h) => seoCodigoACaracter(parseInt(h, 16), m))
    .replace(/&#(\d+);/g, (m, d) => seoCodigoACaracter(parseInt(d, 10), m))
    .replace(/&([a-z][a-z0-9]*);/gi, (m, n) => (n.toLowerCase() === "amp" ? m : (SEO_ENTIDADES[n] ?? m)))
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}

// Entidades que pueden venir en un cuerpo pegado desde Word/webs antiguas.
// Distingue mayúsculas (&Oacute; != &oacute;), por eso se busca con el nombre tal cual.
const SEO_ENTIDADES = {
  nbsp: " ", lt: "<", gt: ">", quot: '"', apos: "'", ensp: " ", emsp: " ", thinsp: " ",
  aacute: "á", eacute: "é", iacute: "í", oacute: "ó", uacute: "ú", uuml: "ü", ntilde: "ñ", ccedil: "ç",
  agrave: "à", egrave: "è", igrave: "ì", ograve: "ò", ugrave: "ù", iuml: "ï", euml: "ë", auml: "ä", ouml: "ö",
  acirc: "â", ecirc: "ê", icirc: "î", ocirc: "ô", ucirc: "û", atilde: "ã", otilde: "õ",
  Aacute: "Á", Eacute: "É", Iacute: "Í", Oacute: "Ó", Uacute: "Ú", Uuml: "Ü", Ntilde: "Ñ", Ccedil: "Ç",
  Agrave: "À", Egrave: "È", Igrave: "Ì", Ograve: "Ò", Ugrave: "Ù", Iuml: "Ï",
  iexcl: "¡", iquest: "¿", laquo: "«", raquo: "»", ldquo: "“", rdquo: "”", lsquo: "‘", rsquo: "’",
  ndash: "–", mdash: "—", hellip: "…", middot: "·", euro: "€", ordm: "º", ordf: "ª", deg: "°", bull: "•",
};
function seoCodigoACaracter(codigo, original) {
  if (!Number.isFinite(codigo) || codigo <= 0 || codigo >= 0x110000) return original;
  const c = String.fromCodePoint(codigo);
  return codigo === 0xa0 ? " " : c;
}

// Quita la cabecera de agencia del arranque de un texto ("MADRID, 4 oct. -",
// "LUGO (Galicia), 24 oct.:") para que la description generada desde el cuerpo
// empiece por la información y no por el lugar y la fecha.
function quitarDatelineSeo(texto) {
  return String(texto ?? "").replace(
    /^\s*[A-ZÁÉÍÓÚÑÜ][A-ZÁÉÍÓÚÑÜ .'\-]{2,28}(?:\s*\([^)]{1,30}\))?,\s*\d{1,2}(?:\s+de)?\s+[a-zA-Záéíóúñ]{3,10}\.?(?:\s*\([^)]{1,20}\))?\s*[-–—.:]\s+/, ""
  );
}

// Crédito (autor de la foto) de la imagen que se anuncia como principal, si lo hay.
function creditoImagenPrincipalSeo(article) {
  const fotos = Array.isArray(article && article.imagenes) ? article.imagenes.filter((x) => x && typeof x === "object" && x.url && x.tipo !== "tweet" && x.tipo !== "video") : [];
  const principal = fotos.find((x) => x.url === article.imagen_url) || fotos[0];
  const c = principal && typeof principal.credito === "string" ? principal.credito.trim() : "";
  return c || "";
}

// Pie de foto de esa misma imagen: Google lo usa como descripción (ImageObject.caption).
function pieImagenPrincipalSeo(article) {
  const fotos = Array.isArray(article && article.imagenes) ? article.imagenes.filter((x) => x && typeof x === "object" && x.url && x.tipo !== "tweet" && x.tipo !== "video") : [];
  const principal = fotos.find((x) => x.url === article.imagen_url) || fotos[0];
  return principal && typeof principal.pie === "string" ? principal.pie.trim() : "";
}

// Idioma realmente servido: ?lang= solo cuenta si la noticia TIENE esa
// traducción. Antes, ?lang=eu sin traducción servía el texto en castellano
// etiquetado como euskera (og:locale, inLanguage, hreflang) y generaba una URL
// duplicada indexable.
function idiomaServidoSeo(article, idiomaQuery) {
  if (!idiomaQuery || !SEO_IDIOMAS_WORKER[idiomaQuery]) return SEO_IDIOMA_DEFECTO_WORKER;
  if (idiomaQuery === SEO_IDIOMA_DEFECTO_WORKER) return idiomaQuery;
  const disponibles = Array.isArray(article && article.idiomas_disponibles) ? article.idiomas_disponibles : [];
  const hayTraduccion = !!(article && article.traducciones && article.traducciones[idiomaQuery]);
  return (disponibles.includes(idiomaQuery) || hayTraduccion) ? idiomaQuery : SEO_IDIOMA_DEFECTO_WORKER;
}

// Misma normalización que categoriaUrlSlug() en js/config.js y en
// worker/src/index.js (minúsculas y "_" -> "-"): la URL que se enlaza, la
// del sitemap y la que declara el <link rel="canonical"> TIENEN que ser
// idénticas. Antes aquí no se normalizaba, así que para primera_federacion
// y segunda_federacion el canonical apuntaba a /futbol/primera_federacion/...
// mientras todo lo demás usaba /futbol/primera-federacion/...: dos URLs
// distintas para el mismo contenido y señales contradictorias a Google.
function categoriaUrlSlugWorker(categoria) {
  const normalizada = (categoria || "").toString().trim().toLowerCase().replace(/_/g, "-");
  return normalizada || "general";
}

function urlNoticiaWorker(categoria, slug) {
  return `/futbol/${encodeURIComponent(categoriaUrlSlugWorker(categoria))}/${encodeURIComponent(slug)}`;
}

// Construye el bloque de etiquetas que sustituye a las genéricas del
// <head> estático de noticia.html: title, description, canonical,
// hreflang, og:*, twitter:* y JSON-LD (NewsArticle + BreadcrumbList).
// idiomaQuery: valor de ?lang= en la URL solicitada, si lo hay.
// Convierte la fecha de la base de datos ("2026-10-04 18:30:00" en UTC, o
// ya ISO) a ISO 8601 con zona horaria explícita. Google exige zona horaria
// en datePublished/dateModified; sin ella puede interpretar mal la hora de
// una noticia de última hora.
function aFechaIsoSeo(valor) {
  if (!valor) return undefined;
  const txt = String(valor);
  const conZona = /[zZ]$|[+-]\d{2}:?\d{2}$/.test(txt);
  const d = new Date(txt.includes("T") || conZona ? txt : `${txt.replace(" ", "T")}Z`);
  return Number.isNaN(d.getTime()) ? undefined : d.toISOString();
}

// ============================================================
// SEO DE PREVIAS Y CRÓNICAS (búsquedas tipo "equipo1-equipo2")
//
// Una previa/crónica está vinculada a un partido (article.resultado). Con
// ese dato se garantiza que el <title>, la description y el JSON-LD lleven
// SIEMPRE los dos equipos juntos ("Local - Visitante"), la jornada, la
// competición y, en crónicas, el marcador: es lo que la gente escribe en
// Google ("valladolid lugo", "valladolid - lugo crónica").
//
// IMPORTANTE: este bloque está duplicado en public/js/seo.js (cliente) y en
// public/src-worker.js + public/_worker.js (servidor). Mantenerlos iguales:
// si cliente y servidor generan <title>/description distintos, Google ve
// señales contradictorias según renderice o no el JavaScript.
// ============================================================
const SEO_CLUB_PREFIJOS = new Set(["cf", "cd", "ud", "sd", "fc", "ad", "ce", "rcd", "rc", "cp", "ue"]);
const SEO_CLUB_SUFIJOS = new Set(["cf", "fc", "cd", "ud", "sd", "sad"]);
const SEO_COMPETICIONES_CON_JORNADA = new Set(["hypermotion", "primera_federacion", "segunda_federacion"]);
const SEO_MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

function seoNormalizar(texto) {
  return String(texto ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

// "Real Valladolid CF" -> "Real Valladolid", "CD Lugo" -> "Lugo": nombre
// corto para el <title>, donde cada carácter cuenta (Google corta hacia 60).
// En description y JSON-LD se usa el nombre completo.
function seoNombreCortoEquipo(nombre) {
  const original = String(nombre ?? "").trim();
  const partes = original.split(/\s+/).filter(Boolean);
  if (partes.length > 1 && SEO_CLUB_PREFIJOS.has(seoNormalizar(partes[0]))) partes.shift();
  if (partes.length > 1 && SEO_CLUB_SUFIJOS.has(seoNormalizar(partes[partes.length - 1]))) partes.pop();
  return partes.join(" ") || original;
}

function seoPartesFecha(valor) {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/.exec(String(valor ?? ""));
  return m ? { y: m[1], mo: m[2], d: m[3], h: m[4] || null, mi: m[5] || null } : null;
}

// fecha_partido es hora local de España sin zona ("2026-10-04T18:30"):
// para el JSON-LD se le añade el desplazamiento real de Europe/Madrid
// (+01:00 / +02:00 según la fecha). Solo fecha -> se deja solo la fecha.
function seoFechaPartidoIso(valor) {
  const f = seoPartesFecha(valor);
  if (!f) return undefined;
  if (!f.h) return `${f.y}-${f.mo}-${f.d}`;
  let offset = "+01:00";
  try {
    const ref = new Date(Date.UTC(+f.y, +f.mo - 1, +f.d, +f.h, +f.mi));
    const parte = new Intl.DateTimeFormat("en-US", { timeZone: "Europe/Madrid", timeZoneName: "longOffset" })
      .formatToParts(ref).find((x) => x.type === "timeZoneName");
    const m = /GMT([+-])(\d{1,2})(?::?(\d{2}))?/.exec(parte ? parte.value : "");
    if (m) offset = `${m[1]}${m[2].padStart(2, "0")}:${m[3] || "00"}`;
  } catch {
    // Sin Intl con zonas horarias: se queda el +01:00 por defecto.
  }
  return `${f.y}-${f.mo}-${f.d}T${f.h}:${f.mi}:00${offset}`;
}

// Tipos de noticia que hablan DE un partido vinculado: [etiqueta, ¿se escribe con el partido ya jugado?].
// Una noticia, opinión o entrevista con partido vinculado conserva su propio titular, pero también dice de
// qué partido y equipos habla (JSON-LD y sección «datos del partido»): seoDatosPartido(..., true).
const SEO_TIPOS_PARTIDO = {
  previa: ["Previa", false], cronica: ["Crónica", true], uno_por_uno: ["Uno por uno", true],
  analisis: ["Análisis", true], rdp_previa: ["Rueda de prensa previa", false], rdp_post: ["Rueda de prensa", true],
};

// Datos normalizados del partido vinculado para construir título, descripción, JSON-LD y la sección visible.
// null si no hay partido con los dos equipos o si el tipo no es de partido (salvo cualquierTipo).
function seoDatosPartido(article, etiquetaCompeticion, cualquierTipo) {
  const tipo = article && article.tipo;
  const r = article && article.resultado;
  const def = SEO_TIPOS_PARTIDO[tipo] || (cualquierTipo ? ["Noticia", true] : null);
  if (!def || !r || !r.equipo_local || !r.equipo_visitante) return null;
  const clave = r.competicion || article.categoria || "";
  const base = etiquetaCompeticion(clave) || "";
  const grupoCrudo = r.grupo ? String(r.grupo).trim() : "";
  const grupo = grupoCrudo ? (/^grupo/i.test(grupoCrudo) ? grupoCrudo : `Grupo ${grupoCrudo}`) : "";
  const finalizado = r.estado === "finalizado" && r.goles_local != null && r.goles_visitante != null;
  // Partido aplazado (estado "anulado": pendiente de reprogramar): la fecha/hora que
  // quede guardada ya no vale, así que no se anuncia horario.
  const aplazado = r.estado === "anulado";
  const f = aplazado ? null : seoPartesFecha(r.fecha_partido);
  const mes = f ? SEO_MESES[parseInt(f.mo, 10) - 1] : "";
  const jornadaNum = parseInt(r.jornada, 10);
  return {
    tipo,
    etiqueta: def[0],
    local: String(r.equipo_local).trim(),
    visitante: String(r.equipo_visitante).trim(),
    localCorto: seoNombreCortoEquipo(r.equipo_local),
    visitanteCorto: seoNombreCortoEquipo(r.equipo_visitante),
    marcador: def[1] && finalizado ? `${r.goles_local}-${r.goles_visitante}` : "",
    competicion: grupo ? `${base} ${grupo}`.trim() : base,
    jornada: SEO_COMPETICIONES_CON_JORNADA.has(clave) && jornadaNum > 0 ? jornadaNum : 0,
    fechaTxt: f && mes ? `${parseInt(f.d, 10)} de ${mes}` : "",
    fechaCompletaTxt: f && mes ? `${parseInt(f.d, 10)} de ${mes} de ${f.y}` : "",
    hora: f && f.h && `${f.h}:${f.mi}` !== "00:00" ? `${f.h}:${f.mi}` : "",
    ubicacion: r.ubicacion ? String(r.ubicacion).trim() : "",
    categoria: article.categoria || r.competicion || "",
    resultado: r,
  };
}

// ¿Nombra este texto al equipo? Vale el nombre corto o su palabra más larga ("Ponferradina", "Pontevedra").
function seoNombraEquipo(texto, nombre) {
  const norm = ` ${seoNormalizar(texto)} `;
  const corto = seoNormalizar(seoNombreCortoEquipo(nombre));
  if (corto && norm.includes(` ${corto} `)) return true;
  const palabra = corto.split(" ").sort((a, b) => b.length - a.length)[0] || "";
  return palabra.length >= 4 && norm.includes(` ${palabra} `);
}

// "Crónica Lugo - Pontevedra (2-1)": lo que se escribe en Google para buscar el partido.
function seoCabeceraPartido(p) {
  return `${p.etiqueta} ${p.localCorto} - ${p.visitanteCorto}${p.marcador ? ` (${p.marcador})` : ""}`;
}

// <title>. Si el titular ya nombra a los dos equipos se respeta, y si cabe se le añade qué es y el marcador
// ("… | Crónica 2-1"), que es la otra mitad de la búsqueda. Si no los nombra, se antepone el cruce. Nunca
// pasa de ~66 caracteres (se descartan primero el titular y luego la marca).
function seoTituloPartido(p, titulo, marca) {
  const t = String(titulo ?? "").trim();
  const MAX = 66;
  const candidatos = [];
  if (t && seoNombraEquipo(t, p.local) && seoNombraEquipo(t, p.visitante)) {
    const norm = seoNormalizar(t);
    const dicho = norm.includes(seoNormalizar(p.etiqueta));
    const conMarcador = !p.marcador || new RegExp(`(^|\\D)${p.marcador}(\\D|$)`).test(t);
    const coletilla = [dicho ? "" : p.etiqueta, conMarcador ? "" : p.marcador].filter(Boolean).join(" ");
    if (coletilla) candidatos.push(`${t} | ${coletilla}`);
    if (coletilla && !dicho) candidatos.push(`${t} | ${p.etiqueta}`);
    if (!coletilla && marca) candidatos.push(`${t} — ${marca}`);
    return candidatos.find((c) => c.length <= MAX) || t;
  }
  const cab = seoCabeceraPartido(p);
  if (t) candidatos.push(`${cab}: ${t}`);
  if (p.jornada && p.competicion) candidatos.push(`${cab} — ${p.competicion}, jornada ${p.jornada}`);
  if (p.competicion) candidatos.push(`${cab} — ${p.competicion}`);
  return candidatos.find((c) => c.length <= MAX) || cab;
}

// Goleadores por equipo: [{ jugador, minutos: ["23'", "90+3'"], propia }]. En propia puerta, "equipo" es el del
// jugador que marca y el gol sube al rival.
function seoGoleadores(r, lado) {
  const orden = [];
  const por = new Map();
  for (const ev of Array.isArray(r.eventos) ? r.eventos : []) {
    const propia = ev.tipo === "gol_pp";
    if ((ev.tipo !== "gol" && !propia) || !ev.jugador || !ev.equipo || (propia ? ev.equipo === lado : ev.equipo !== lado)) continue;
    const clave = `${ev.jugador}|${propia}`;
    if (!por.has(clave)) { por.set(clave, { jugador: String(ev.jugador).trim(), minutos: [], propia }); orden.push(clave); }
    if (ev.minuto != null) por.get(clave).minutos.push(`${ev.minuto}${ev.minuto_extra ? `+${ev.minuto_extra}` : ""}'`);
  }
  return orden.map((c) => por.get(c));
}
function seoTextoGoles(p) {
  const uno = (g) => `${g.jugador}${g.propia ? " en propia puerta" : ""}${g.minutos.length ? ` (${g.minutos.join(", ")})` : ""}`;
  const lista = (l) => l.length > 1 ? `${l.slice(0, -1).map(uno).join(", ")} y ${uno(l[l.length - 1])}` : l.map(uno).join("");
  const a = seoGoleadores(p.resultado, "local"), b = seoGoleadores(p.resultado, "visitante");
  if (!a.length && !b.length) return "";
  const partes = [a.length ? `${lista(a)} para ${p.local}` : "", b.length ? `${lista(b)} para ${p.visitante}` : ""].filter(Boolean);
  return `Goles: ${partes.join("; ")}.`;
}

// Description: empieza SIEMPRE por "Crónica/Previa Local - Visitante ..." (la parte que Google resalta cuando se
// busca el cruce) y sigue con el subtítulo del redactor o, si no hay, con los goles o el arranque del texto.
function seoDescripcionPartido(p, subtitulo, contenidoPlano, resumir) {
  const par = `${p.local} - ${p.visitante}`;
  const jor = p.jornada ? `${p.jornada}ª jornada de ` : "";
  let cab;
  if (p.tipo !== "previa" && p.tipo !== "rdp_previa") {
    cab = `${p.etiqueta} ${par}${p.marcador ? ` (${p.marcador})` : ""}, ${jor}${p.competicion}.`;
  } else {
    const cuando = p.fechaTxt ? `, el ${p.fechaTxt}${p.hora ? ` a las ${p.hora}` : ""}` : "";
    const donde = p.ubicacion ? ` en ${p.ubicacion}` : "";
    cab = `${p.etiqueta} ${par}: ${jor}${p.competicion}${cuando}${donde}.`;
  }
  const sub = resumir(subtitulo, 160);
  const resto = sub.length >= 30 ? sub : ((p.marcador && seoTextoGoles(p)) || resumir(contenidoPlano, 160));
  return resumir(`${cab} ${resto}`.trim(), 160);
}

function seoKeywordsPartido(p) {
  const claves = [
    `${p.local} - ${p.visitante}`,
    `${p.localCorto} - ${p.visitanteCorto}`,
    `${p.localCorto} vs ${p.visitanteCorto}`,
    p.tipo in SEO_TIPOS_PARTIDO ? `${p.etiqueta} ${p.localCorto} ${p.visitanteCorto}` : "",
    p.marcador ? `resultado ${p.localCorto} ${p.visitanteCorto}` : "",
    p.local,
    p.visitante,
    p.competicion,
    p.jornada ? `jornada ${p.jornada}` : "",
  ].filter(Boolean);
  return Array.from(new Set(claves)).join(", ");
}

function seoRutaClub(p, nombre) {
  return p.categoria ? `/categoria?cat=${encodeURIComponent(p.categoria)}&club=${encodeURIComponent(nombre)}` : "";
}

// Propiedades del NewsArticle que dicen de qué partido y equipos habla. "tieneEvento": en la página hay además
// un SportsEvent completo, y about apunta a él por @id para que Google los una.
function seoEntidadesPartido(p, urlCanonica, urlAbs, tieneEvento) {
  const equipo = (nombre, corto) => {
    const ruta = seoRutaClub(p, nombre);
    return { "@type": "SportsTeam", "name": nombre, "alternateName": corto !== nombre ? corto : undefined, "sport": "Fútbol", "url": ruta ? urlAbs(ruta) : undefined };
  };
  return {
    "alternativeHeadline": p.tipo in SEO_TIPOS_PARTIDO ? seoCabeceraPartido(p) : undefined,
    "keywords": seoKeywordsPartido(p),
    "about": { "@type": "SportsEvent", "@id": tieneEvento ? `${urlCanonica}#partido` : undefined, "name": `${p.local} - ${p.visitante}` },
    "mentions": [equipo(p.local, p.localCorto), equipo(p.visitante, p.visitanteCorto)],
    "contentLocation": p.ubicacion ? { "@type": "Place", "name": p.ubicacion } : undefined,
  };
}

function seoEsc(v) {
  return String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

// Enlaza la primera vez que el texto nombra a cada equipo con la página de ese club. No toca enlaces, titulares
// ni pies de foto. El nombre corto solo cuenta tras "el/del/al" ("del Lugo"): suelto puede ser la ciudad.
function seoEnlazarEquipos(html, p) {
  if (!p || !html || !p.categoria) return html;
  let salida = String(html);
  for (const [nombre, corto] of [[p.local, p.localCorto], [p.visitante, p.visitanteCorto]]) {
    const re = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const patron = new RegExp(`(^|[^\\p{L}\\p{N}])(${re(seoEsc(nombre))})(?![\\p{L}\\p{N}])${corto && corto.length > 2 ? `|(\\b(?:[Ee]l|del|al) )(${re(seoEsc(corto))})(?![\\p{L}\\p{N}])` : ""}`, "u");
    let dentro = 0, hecho = false;
    salida = salida.split(/(<[^>]+>)/).map((trozo) => {
      if (hecho) return trozo;
      if (trozo[0] === "<") {
        const m = /^<(\/?)(a|h[1-6]|figure|figcaption|blockquote|button)\b/i.exec(trozo);
        if (m) dentro = Math.max(0, dentro + (m[1] ? -1 : 1));
        return trozo;
      }
      if (dentro) return trozo;
      return trozo.replace(patron, (_, a, b, c, d) => {
        hecho = true;
        return `${a ?? c ?? ""}<a class="enlace-equipo" href="${seoEsc(seoRutaClub(p, nombre))}">${b ?? d}</a>`;
      });
    }).join("");
  }
  return salida;
}

// Frase con lo esencial del partido, para quien llega buscando "cómo quedó" o "cuándo juegan".
function seoFrasePartido(p) {
  const r = p.resultado;
  const donde = p.ubicacion ? ` en ${p.ubicacion}` : "";
  const torneo = p.competicion ? (p.jornada ? `, en la jornada ${p.jornada} de ${p.competicion}` : `, en ${p.competicion}`) : "";
  const cuando = p.fechaCompletaTxt ? ` el ${p.fechaCompletaTxt}` : "";
  if (r.estado === "finalizado" && r.goles_local != null && r.goles_visitante != null) {
    const m = `${r.goles_local}-${r.goles_visitante}`, dif = r.goles_local - r.goles_visitante;
    const tanda = r.penaltis_local != null && r.penaltis_visitante != null ? ` y ${r.penaltis_local > r.penaltis_visitante ? p.local : p.visitante} pasó en los penaltis (${r.penaltis_local}-${r.penaltis_visitante})` : "";
    const que = dif > 0 ? `${p.local} ganó ${m} a ${p.visitante}` : dif < 0 ? `${p.visitante} ganó ${m} a ${p.local}` : `${p.local} y ${p.visitante} empataron ${m}`;
    return `${que}${donde}${cuando}${torneo}${tanda}. ${seoTextoGoles(p)}`.trim();
  }
  if (r.estado === "anulado") return `El partido entre ${p.local} y ${p.visitante}${torneo} está aplazado, a la espera de nueva fecha.`;
  if (r.estado === "en_juego") return `${p.local} y ${p.visitante} se enfrentan ahora mismo${donde}${torneo}.`;
  if (!cuando) return `${p.local} y ${p.visitante} se enfrentan${donde}${torneo}.`;
  return `${p.local} y ${p.visitante} tienen fijado su partido para${cuando}${p.hora ? ` a las ${p.hora}` : ""}${donde}${torneo}.`;
}

// Sección visible «datos y antecedentes» al final de la noticia. MISMO HTML en el navegador (noticia.html) y en
// lo que reciben los buscadores: por eso vive aquí, en el bloque compartido. rutaNoticia(categoria, slug) -> ruta.
function seoSeccionPartidoHtml(article, etiquetaCompeticion, rutaNoticia) {
  const p = seoDatosPartido(article, etiquetaCompeticion, true);
  if (!p) return "";
  const c = article.contexto_partido || {}, r = p.resultado, L = p.local, V = p.visitante;
  const a = (href, texto, clase) => `<a${clase ? ` class="${clase}"` : ""} href="${seoEsc(href)}">${seoEsc(texto)}</a>`;
  const club = (n) => seoRutaClub(p, n) ? a(seoRutaClub(p, n), n) : seoEsc(n);
  const fecha = (v) => { const f = seoPartesFecha(v); return f ? `${parseInt(f.d, 10)} ${SEO_MESES[parseInt(f.mo, 10) - 1].slice(0, 3)} ${f.y}` : ""; };
  const minuto = (x) => `/minuto-a-minuto?id=${encodeURIComponent(x.id)}`;
  const signo = (x, eq) => { const d = x.local === eq ? x.gl - x.gv : x.gv - x.gl; return d > 0 ? "V" : d < 0 ? "D" : "E"; };
  const NOMBRE = { V: "Victoria", E: "Empate", D: "Derrota" };

  const equipo = (n, racha, prox) => {
    const rival = (x) => x.local === n ? x.visitante : x.local;
    const chapas = (racha || []).slice().reverse().map((x) => `<li><a class="pdat-${signo(x, n)}" href="${seoEsc(minuto(x))}" title="${seoEsc(`${x.local} ${x.gl}-${x.gv} ${x.visitante}`)}"><b>${signo(x, n)}</b><span class="pdat-sr">${NOMBRE[signo(x, n)]}: </span><small>${x.gl}-${x.gv}</small></a></li>`).join("");
    const f = prox && seoPartesFecha(prox.fecha);
    const sig = prox ? `<p class="pdat-prox"><span>Próximo partido</span> ${a(minuto(prox), `${prox.local === n ? "en casa ante" : "en el campo de"} ${rival(prox)}`)}${f ? `, el ${parseInt(f.d, 10)} de ${SEO_MESES[parseInt(f.mo, 10) - 1]}` : ""}</p>` : "";
    return chapas || sig ? `<div class="pdat-eq"><h3>${club(n)}</h3>${chapas ? `<p class="pdat-et">Últimos partidos</p><ol class="pdat-racha">${chapas}</ol>` : ""}${sig}</div>` : "";
  };

  let previos = "";
  const hist = c.previos || [];
  if (hist.length) {
    const g = { V: 0, E: 0, D: 0 };
    hist.forEach((x) => { g[signo(x, L)] += 1; });
    const n = (v, s, pl) => `${v} ${v === 1 ? s : pl}`;
    previos = `<div class="pdat-prev"><h3>Enfrentamientos anteriores entre ${seoEsc(L)} y ${seoEsc(V)}</h3>
      <p>${hist.length === 1 ? "Un partido registrado" : `Últimos ${hist.length} partidos registrados`}: ${n(g.V, "victoria", "victorias")} de ${seoEsc(L)}, ${n(g.E, "empate", "empates")} y ${n(g.D, "victoria", "victorias")} de ${seoEsc(V)}.</p>
      <ul>${hist.map((x) => `<li><a href="${seoEsc(minuto(x))}"><span>${seoEsc(x.local)}</span><b>${x.gl}-${x.gv}</b><span>${seoEsc(x.visitante)}</span></a><small>${seoEsc([fecha(x.fecha), etiquetaCompeticion(x.competicion || "")].filter(Boolean).join(" · "))}</small></li>`).join("")}</ul></div>`;
  }

  const enlaces = (Array.isArray(article.relacionados_partido) ? article.relacionados_partido : []).filter((x) => x && x.slug && x.titulo)
    .map((x) => `<li><small>${x.tipo === "cronica" ? "Crónica" : "Previa"}</small>${a(rutaNoticia(x.categoria || p.categoria, x.slug), x.titulo)}</li>`);
  if (r.id) enlaces.push(`<li><small>Partido</small>${a(minuto(r), `Minuto a minuto de ${L} - ${V}`)}</li>`);
  if (r.url_galeria && r.galeria_disponible) enlaces.push(`<li><small>Fotos</small>${a(r.url_galeria, `Galería de ${L} - ${V}`)}</li>`);
  const noticias = (n, l) => l && l.length ? `<div class="pdat-not"><h3>Más noticias de ${seoEsc(n)}</h3><ul>${l.map((x) => `<li>${a(rutaNoticia(x.categoria, x.slug), x.titulo)}</li>`).join("")}</ul></div>` : "";

  const eqs = equipo(L, c.racha_local, c.proximo_local) + equipo(V, c.racha_visitante, c.proximo_visitante);
  const mas = noticias(L, c.noticias_local) + noticias(V, c.noticias_visitante);
  return `<section class="pdat" aria-labelledby="pdatTitulo"><h2 id="pdatTitulo">${seoEsc(L)} - ${seoEsc(V)}: datos y antecedentes</h2>
    <p class="pdat-intro">${seoEsc(seoFrasePartido(p))}</p>
    ${enlaces.length ? `<ul class="pdat-enlaces">${enlaces.join("")}</ul>` : ""}
    ${eqs ? `<div class="pdat-eqs">${eqs}</div>` : ""}${previos}${mas ? `<div class="pdat-mas">${mas}</div>` : ""}</section>`;
}

// JSON-LD SportsEvent del partido. OJO: schema.org NO tiene
// "EventCompleted" (el marcado anterior lo usaba y era inválido): un
// partido ya jugado sigue siendo EventScheduled.
function seoSportsEventJsonLd(p, urlCanonica, urlAbs) {
  const r = p.resultado;
  // «anulado» es un APLAZADO pendiente de nueva fecha (EventPostponed), no una cancelación. Un
  // «retrasado» con nueva hora es EventRescheduled, con la hora original en previousStartDate.
  const nuevaHora = r.estado === "retrasado" && r.fecha_partido_retrasado ? seoFechaPartidoIso(r.fecha_partido_retrasado) : undefined;
  const estadoSchema = {
    retrasado: nuevaHora ? "https://schema.org/EventRescheduled" : "https://schema.org/EventPostponed",
    suspendido: "https://schema.org/EventCancelled",
    anulado: "https://schema.org/EventPostponed",
  };
  const equipo = (nombre, escudo) => ({ "@type": "SportsTeam", "name": nombre, "logo": escudo ? urlAbs(escudo) : undefined });
  const local = equipo(p.local, r.escudo_local_url);
  const visitante = equipo(p.visitante, r.escudo_visitante_url);
  return {
    "@context": "https://schema.org",
    "@type": "SportsEvent",
    "@id": `${urlCanonica}#partido`,
    "name": `${p.local} - ${p.visitante}`,
    "description": `${p.competicion}${p.jornada ? `, jornada ${p.jornada}` : ""}`,
    "sport": "Fútbol",
    "startDate": r.estado === "anulado" ? undefined : (nuevaHora || seoFechaPartidoIso(r.fecha_partido)),
    "previousStartDate": nuevaHora ? seoFechaPartidoIso(r.fecha_partido) : undefined,
    "eventStatus": estadoSchema[r.estado] || "https://schema.org/EventScheduled",
    "eventAttendanceMode": "https://schema.org/OfflineEventAttendanceMode",
    "location": p.ubicacion ? { "@type": "Place", "name": p.ubicacion, "address": p.ubicacion } : undefined,
    "homeTeam": local,
    "awayTeam": visitante,
    "competitor": [local, visitante],
    "superEvent": p.competicion ? { "@type": "SportsEvent", "name": `${p.competicion}${p.jornada ? ` - Jornada ${p.jornada}` : ""}` } : undefined,
    "url": urlCanonica,
  };
}

// Autor para JSON-LD: con enlace a su perfil (/autor?id=) cuando hay id, para
// que Google asocie las noticias a la persona (E-E-A-T).
function personaAutorLd(nombre, id) {
  const persona = { "@type": "Person", "name": nombre };
  if (id) persona.url = seoUrlAbsolutaWorker(`/autor?id=${encodeURIComponent(id)}`);
  return persona;
}

// Variante "?v=" para rastreadores de REDES (no buscadores). Facebook/X/WhatsApp
// identifican la tarjeta por la URL que ven en og:url / canonical. Como esas dos
// apuntaban siempre a la URL limpia, compartir el enlace con "?v=2" para
// refrescar una tarjeta mala cacheada NO servía de nada: el rastreador lo
// trataba como el mismo enlace y reutilizaba la tarjeta vieja. Ahora, si la
// petición lleva ?v= y quien la hace es un rastreador de redes, esas dos URLs
// conservan el ?v=. A Google y demás buscadores se les sigue dando la limpia.
function varianteSocialDeRequest(request, esBot) {
  if (!esBot) return null;
  try {
    if (esUserAgentBuscador(request.headers.get("User-Agent"))) return null;
    const v = new URL(request.url).searchParams.get("v");
    return v && /^[A-Za-z0-9_.-]{1,32}$/.test(v) ? v : null;
  } catch { return null; }
}
function conVarianteSocial(url, v) {
  if (!v) return url;
  return url + (url.includes("?") ? "&" : "?") + "v=" + encodeURIComponent(v);
}

function construirMetaNoticia(article, idiomaQuery, imagenSocial = null, varianteSocial = null) {
  const disponibles = Array.isArray(article.idiomas_disponibles) ? article.idiomas_disponibles : [];
  const idiomaActual = idiomaServidoSeo(article, idiomaQuery);
  const infoIdioma = SEO_IDIOMAS_WORKER[idiomaActual];

  // Textos: si el artículo trae traducciones (article.traducciones[idioma])
  // se usan esas; si no, se cae al castellano, igual que hace noticia.html
  // en cliente al pintar contenido.
  const trad = (article.traducciones && article.traducciones[idiomaActual]) || null;
  const titulo = (trad && trad.titulo) || article.titulo || "";
  const subtitulo = (trad && trad.subtitulo) || article.subtitulo || "";
  const contenidoPlano = textoPlanoDesdeHtmlSeo((trad && trad.contenido) || article.contenido || "");

  // Google recorta el <title> hacia los 60 caracteres: si con la marca se
  // pasa de 65, se deja el titular solo (la marca ya sale como site name).
  const tituloConMarca = titulo ? `${titulo} — ${SEO_NOMBRE_SITIO}` : `Noticia — ${SEO_NOMBRE_SITIO}`;
  const tituloCompleto = (titulo && tituloConMarca.length > 65) ? titulo : tituloConMarca;
  // Descripción: el subtítulo (resumen escrito por el redactor) si tiene
  // cuerpo suficiente; si no, el arranque del texto. Evita que la snippet
  // de Google empiece por una cabecera tipo "MADRID, 4 oct.".
  const subtituloLimpio = resumirTextoSeo(subtitulo, 160);
  let descripcion = (subtituloLimpio.length >= 50 ? subtituloLimpio : "")
    || resumirTextoSeo(quitarDatelineSeo(contenidoPlano), 160) || subtituloLimpio || "";

  // Previa/crónica vinculada a un partido: título y descripción con los dos
  // equipos (búsquedas "equipo1-equipo2"). Solo en castellano: en otros
  // idiomas el titular traducido ya es lo que se quiere posicionar.
  const partido = idiomaActual === SEO_IDIOMA_DEFECTO_WORKER ? seoDatosPartido(article, etiquetaCategoriaWorker) : null;
  let tituloPagina = tituloCompleto;
  if (partido) {
    tituloPagina = seoTituloPartido(partido, titulo, SEO_NOMBRE_SITIO);
    descripcion = seoDescripcionPartido(partido, subtitulo, contenidoPlano, resumirTextoSeo);
  }

  const slug = article.slug || "";
  const urlBase = urlNoticiaWorker(article.categoria, slug);
  const urlCanonica = seoUrlAbsolutaWorker(urlBase);
  const urlActual = seoUrlAbsolutaWorker(idiomaActual === SEO_IDIOMA_DEFECTO_WORKER ? urlBase : `${urlBase}?lang=${idiomaActual}`);

  const portadaSocial = portadaSocialArticulo(article);
  const imagenUrl = portadaSocial.url || "";
  const imagenAbs = imagenUrl ? seoUrlAbsolutaWorker(imagenUrl) : "";
  // Recortes 16:9, 4:3 y 1:1 (lo que recomienda Google para NewsArticle) y el
  // 1200x630 de Open Graph.
  const imgOg = imagenAbs ? seoImagenSocialWorker(imagenAbs, 1200, 630, portadaSocial.foco) : { url: "", ancho: 0, alto: 0 };
  const imagenesLd = imagenAbs
    ? [seoImagenSocialWorker(imagenAbs, 1200, 675, portadaSocial.foco), seoImagenSocialWorker(imagenAbs, 1200, 900, portadaSocial.foco), seoImagenSocialWorker(imagenAbs, 1200, 1200, portadaSocial.foco)].map((x) => x.url)
    : [];

  const idiomasHreflang = Array.from(new Set([SEO_IDIOMA_DEFECTO_WORKER, ...disponibles]));
  const hreflangTags = idiomasHreflang
    .filter((cod) => SEO_IDIOMAS_WORKER[cod])
    .map((cod) => {
      const href = cod === SEO_IDIOMA_DEFECTO_WORKER ? urlCanonica : seoUrlAbsolutaWorker(`${urlBase}?lang=${cod}`);
      return `<link rel="alternate" href="${escapeHtmlSeo(href)}" hreflang="${SEO_IDIOMAS_WORKER[cod].html}">`;
    })
    .join("\n");
  const hreflangXDefault = `<link rel="alternate" href="${escapeHtmlSeo(urlCanonica)}" hreflang="x-default">`;

  const localeAlternates = idiomasHreflang
    .filter((cod) => cod !== idiomaActual && SEO_IDIOMAS_WORKER[cod])
    .map((cod) => `<meta property="og:locale:alternate" content="${SEO_IDIOMAS_WORKER[cod].ogLocale}">`)
    .join("\n");

  // Sin imagen propia, preview por defecto: logo negro sobre fondo blanco.
  // imagenSocial: imagen YA COMPROBADA por resolverImagenSocial (solo se pasa a
  // los rastreadores). Sin ella se anuncia la derivada de el almacén de fotos de siempre.
  const imagenOgAbs = imagenSocial ? imagenSocial.url : (imgOg.url || imagenAbs || seoUrlAbsolutaWorker("img/og-default.png"));
  const ogDims = imagenSocial
    ? (imagenSocial.ancho ? { ancho: imagenSocial.ancho, alto: imagenSocial.alto } : null)
    : (imgOg.ancho
      ? { ancho: imgOg.ancho, alto: imgOg.alto }
      : (imagenAbs ? null : { ancho: 1200, alto: 630 }));
  const twitterCardTipo = "summary_large_image";

  const fechaPublicadaIso = aFechaIsoSeo(article.fecha_publicacion);
  const fechaModificadaIso = aFechaIsoSeo(article.fecha_actualizacion || article.updated_at || article.fecha_publicacion);

  // Palabras clave reales de la noticia (clubes + competición), sin relleno.
  // Para previas/crónicas de partido se mantienen las de seoKeywordsPartido().
  const clubsNoticia = listaClubsSeo(article.club);
  const etiquetaCatSeo = article.categoria ? etiquetaCategoriaWorker(article.categoria) : "";
  const equiposPartido = article.resultado ? [article.resultado.equipo_local, article.resultado.equipo_visitante] : [];
  const palabrasClave = Array.from(new Set([...clubsNoticia, ...equiposPartido, etiquetaCatSeo].filter(Boolean)));

  // Con crédito de foto, las imágenes del JSON-LD pasan a ImageObject con
  // creditText (Google lo muestra en imágenes y Discover).
  const creditoFoto = creditoImagenPrincipalSeo(article);
  const pieFoto = pieImagenPrincipalSeo(article);
  const imagenesJsonLd = (creditoFoto || pieFoto) && imagenesLd.length
    ? imagenesLd.map((u) => ({ "@type": "ImageObject", "url": u, "creditText": creditoFoto || undefined, "caption": pieFoto || undefined }))
    : imagenesLd;

  const jsonLdArticulo = {
    "@context": "https://schema.org",
    "@type": "NewsArticle",
    "headline": titulo || undefined,
    "description": descripcion || undefined,
    "inLanguage": infoIdioma.html,
    "isAccessibleForFree": true,
    "articleSection": article.categoria ? etiquetaCategoriaWorker(article.categoria) : undefined,
    "wordCount": contenidoPlano.trim() ? contenidoPlano.trim().split(/\s+/).length : undefined,
    "mainEntityOfPage": { "@type": "WebPage", "@id": urlCanonica },
    "datePublished": aFechaIsoSeo(article.fecha_publicacion),
    "dateModified": aFechaIsoSeo(article.fecha_actualizacion || article.updated_at || article.fecha_publicacion),
    "image": imagenesJsonLd.length ? imagenesJsonLd : (imagenAbs ? [imagenAbs] : undefined),
    "thumbnailUrl": imgOg.url || imagenAbs || undefined,
    "isPartOf": { "@type": "WebSite", "@id": SEO_DOMINIO_WORKER + "/#sitio" },
    "author": article.autor_nombre
      ? (article.coautor_nombre
          ? [personaAutorLd(article.autor_nombre, article.autor_id), personaAutorLd(article.coautor_nombre, article.coautor_id)]
          : personaAutorLd(article.autor_nombre, article.autor_id))
      // Sin firma personal, el autor es el propio medio: Google recomienda
      // siempre una propiedad "author" en NewsArticle.
      : { "@type": "Organization", "@id": SEO_DOMINIO_WORKER + "/#organizacion", "name": SEO_NOMBRE_SITIO },
    "publisher": {
      "@type": "Organization",
      "@id": SEO_DOMINIO_WORKER + "/#organizacion",
      "name": SEO_NOMBRE_SITIO,
      "logo": { "@type": "ImageObject", "url": seoUrlAbsolutaWorker("img/logo.png") },
    },
  };

  // Google exige fecha y lugar en un SportsEvent: sin alguno de los dos el bloque sale como error en
  // Search Console, así que no se emite (el partido sigue descrito en "about" y "mentions").
  const eventoPartido = partido ? seoSportsEventJsonLd(partido, urlCanonica, seoUrlAbsolutaWorker) : null;
  const jsonLdPartido = eventoPartido && eventoPartido.startDate && eventoPartido.location ? eventoPartido : null;
  // Entidades: cualquier noticia con partido vinculado dice de qué partido y equipos habla, en todos los idiomas.
  const partidoEnt = seoDatosPartido(article, etiquetaCategoriaWorker, true);
  if (partidoEnt) {
    Object.assign(jsonLdArticulo, seoEntidadesPartido(partidoEnt, urlCanonica, seoUrlAbsolutaWorker, !!jsonLdPartido));
  } else if (palabrasClave.length) {
    jsonLdArticulo.keywords = palabrasClave.join(", ");
    if (clubsNoticia.length) jsonLdArticulo.mentions = clubsNoticia.map((nombre) => ({ "@type": "SportsTeam", "name": nombre }));
  }

  const migas = [{ "@type": "ListItem", "position": 1, "name": "Inicio", "item": seoUrlAbsolutaWorker("/") }];
  if (article.categoria) {
    migas.push({
      "@type": "ListItem",
      "position": migas.length + 1,
      "name": etiquetaCategoriaWorker(article.categoria),
      // Misma URL que el sitemap y el canonical de la categoría (sin .html).
      "item": seoUrlAbsolutaWorker(`/categoria?cat=${encodeURIComponent(article.categoria)}`),
    });
  }
  migas.push({ "@type": "ListItem", "position": migas.length + 1, "name": titulo || "Noticia" });
  const jsonLdBreadcrumb = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    "itemListElement": migas,
  };

  return `<title id="pageTitle">${escapeHtmlSeo(tituloPagina)}</title>
<meta name="description" content="${escapeHtmlSeo(descripcion)}">
<link rel="canonical" href="${escapeHtmlSeo(conVarianteSocial(urlActual, varianteSocial))}">
${hreflangTags}
${hreflangXDefault}
<meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1">
<meta property="og:type" content="article">
${fechaPublicadaIso ? `<meta property="article:published_time" content="${fechaPublicadaIso}">` : ""}
${fechaModificadaIso ? `<meta property="article:modified_time" content="${fechaModificadaIso}">` : ""}
${article.categoria ? `<meta property="article:section" content="${escapeHtmlSeo(etiquetaCategoriaWorker(article.categoria))}">` : ""}
${article.autor_nombre ? `<meta name="author" content="${escapeHtmlSeo(article.autor_nombre)}">` : ""}
${palabrasClave.map((k) => `<meta property="article:tag" content="${escapeHtmlSeo(k)}">`).join("\n")}
<link rel="alternate" type="application/rss+xml" title="${escapeHtmlSeo(SEO_NOMBRE_SITIO)}" href="${SEO_DOMINIO_WORKER}/rss.xml">
<meta property="og:site_name" content="${escapeHtmlSeo(SEO_NOMBRE_SITIO)}">
<meta property="og:url" content="${escapeHtmlSeo(conVarianteSocial(urlActual, varianteSocial))}">
<meta property="og:title" content="${escapeHtmlSeo(tituloCompleto)}">
<meta property="og:description" content="${escapeHtmlSeo(descripcion)}">
<meta property="og:locale" content="${infoIdioma.ogLocale}">
${localeAlternates}
<meta property="og:image" content="${escapeHtmlSeo(imagenOgAbs)}">
${ogDims ? `<meta property="og:image:width" content="${ogDims.ancho}">\n<meta property="og:image:height" content="${ogDims.alto}">` : ""}
<meta property="og:image:alt" content="${escapeHtmlSeo(titulo)}">
<meta name="twitter:site" content="${SEO_TWITTER_SITE}">
<meta name="twitter:card" content="${twitterCardTipo}">
<meta name="twitter:title" content="${escapeHtmlSeo(tituloCompleto)}">
<meta name="twitter:description" content="${escapeHtmlSeo(descripcion)}">
<meta name="twitter:image" content="${escapeHtmlSeo(imagenOgAbs)}">
<meta name="twitter:image:alt" content="${escapeHtmlSeo(titulo)}">
<script type="application/ld+json" id="seo-jsonld">${jsonLdSeguro(jsonLdArticulo)}</script>
<script type="application/ld+json" id="seo-jsonld-breadcrumb">${jsonLdSeguro(jsonLdBreadcrumb)}</script>
${jsonLdPartido ? `<script type="application/ld+json" id="seo-jsonld-sportsevent">${jsonLdSeguro(jsonLdPartido)}</script>` : ""}
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Oswald:wght@400;500;600;700&family=Inter:wght@400;500;600;700;800&family=Playfair+Display:ital,wght@0,400;0,500;0,700;0,800;1,500;1,700&family=Lora:ital,wght@0,400;0,500;0,600;0,700;1,400;1,600&display=swap" rel="stylesheet">`;
}

// Buscadores (no las vistas previas de redes): a estos SÍ se les pide no
// indexar la página provisional de una noticia programada. A X/Facebook/
// WhatsApp... no se les manda ningún "robots" para que nada impida la tarjeta.
const BUSCADORES_NO_INDEXAR = [
  "googlebot", "google-inspectiontool", "bingbot", "duckduckbot", "yandex",
  "baiduspider", "seznambot", "applebot",
];
function esUserAgentBuscador(userAgent) {
  if (!userAgent) return false;
  const ua = userAgent.toLowerCase();
  return BUSCADORES_NO_INDEXAR.some((patron) => ua.includes(patron));
}

// <head> de una noticia PROGRAMADA: mismo titular ("titular — ELOTROFÚTBOLTV"),
// descripción (subtítulo) e imagen 1200x630 que tendrá la noticia al
// publicarse, para que la tarjeta que cachean X/Facebook/WhatsApp sea
// idéntica y completa. Sin JSON-LD ni fechas de publicación (todavía no es
// una noticia publicada).
function construirMetaNoticiaProgramada(prog, esBuscador, paraBot = false, imagenSocial = null, varianteSocial = null) {
  const titulo = String(prog.titulo || "");
  const tituloConMarca = titulo ? `${titulo} — ${SEO_NOMBRE_SITIO}` : `Noticia — ${SEO_NOMBRE_SITIO}`;
  const tituloCompleto = (titulo && tituloConMarca.length > 65) ? titulo : tituloConMarca;
  const etiquetasTipo = { noticia: "Noticia", previa: "Previa", cronica: "Crónica", analisis: "Análisis", opinion: "Opinión", entrevista: "Entrevista", uno_por_uno: "1x1 de jugadores", rdp_previa: "Rueda de prensa previa", rdp_post: "Rueda de prensa posterior" };
  const etiquetaTipo = etiquetasTipo[prog.tipo] || "Noticia";
  const descripcion = resumirTextoSeo(prog.subtitulo || "", 160) || `${etiquetaTipo} de ${SEO_NOMBRE_SITIO}`;

  const urlCanonica = seoUrlAbsolutaWorker(urlNoticiaWorker(prog.categoria, prog.slug || ""));
  const imagenAbs = prog.imagen_url ? seoUrlAbsolutaWorker(prog.imagen_url) : "";
  const imgOg = imagenAbs ? seoImagenSocialWorker(imagenAbs, 1200, 630, prog.imagen_foco) : { url: "", ancho: 0, alto: 0 };
  const imagenOgAbs = imagenSocial ? imagenSocial.url : (imgOg.url || imagenAbs || seoUrlAbsolutaWorker("img/og-default.png"));
  const ogDims = imagenSocial
    ? (imagenSocial.ancho ? { ancho: imagenSocial.ancho, alto: imagenSocial.alto } : null)
    : (imgOg.ancho
      ? { ancho: imgOg.ancho, alto: imgOg.alto }
      : (imagenAbs ? null : { ancho: 1200, alto: 630 }));
  const e = escapeHtmlSeo;

  return [
    `<title id="pageTitle">${e(tituloCompleto)}</title>`,
    `<meta name="description" content="${e(descripcion)}">`,
    `<link rel="canonical" href="${e(conVarianteSocial(urlCanonica, varianteSocial))}">`,
    esBuscador ? `<meta name="robots" content="noindex, nofollow">` : "",
    `<meta property="og:type" content="article">`,
    prog.categoria ? `<meta property="article:section" content="${e(etiquetaCategoriaWorker(prog.categoria))}">` : "",
    `<meta property="og:site_name" content="${e(SEO_NOMBRE_SITIO)}">`,
    `<meta property="og:url" content="${e(conVarianteSocial(urlCanonica, varianteSocial))}">`,
    `<meta property="og:title" content="${e(tituloCompleto)}">`,
    `<meta property="og:description" content="${e(descripcion)}">`,
    `<meta property="og:locale" content="${SEO_IDIOMAS_WORKER[SEO_IDIOMA_DEFECTO_WORKER].ogLocale}">`,
    `<meta property="og:image" content="${e(imagenOgAbs)}">`,
    ogDims ? `<meta property="og:image:width" content="${ogDims.ancho}">\n<meta property="og:image:height" content="${ogDims.alto}">` : "",
    `<meta property="og:image:alt" content="${e(titulo)}">`,
    `<meta name="twitter:site" content="${SEO_TWITTER_SITE}">`,
    `<meta name="twitter:card" content="summary_large_image">`,
    `<meta name="twitter:title" content="${e(tituloCompleto)}">`,
    `<meta name="twitter:description" content="${e(descripcion)}">`,
    `<meta name="twitter:image" content="${e(imagenOgAbs)}">`,
    `<meta name="twitter:image:alt" content="${e(titulo)}">`,
    // Lo que noticia.html tenía entre <title> y los CSS (inyectarSeoEnHtml lo
    // sustituye todo): iconos y carga de fuentes sin bloquear el render.
    `<link rel="icon" href="/favicon.ico?v=39af2432" sizes="any">`,
    `<link rel="icon" type="image/x-icon" href="/img/favicon.ico?v=39af2432">`,
    `<link rel="apple-touch-icon" href="/img/apple-touch-icon.png?v=3f854c49">`,
    // Un rastreador no pinta la página: se le ahorran las fuentes.
    paraBot ? "" : `<link rel="preload" as="style" href="${FUENTES_NOTICIA_URL}" onload="this.onload=null;this.rel='stylesheet'"><noscript><link href="${FUENTES_NOTICIA_URL}" rel="stylesheet"></noscript>`,
  ].filter(Boolean).join("\n");
}
const FUENTES_NOTICIA_URL = "https://fonts.googleapis.com/css2?family=Oswald:wght@400;500;600;700&family=Inter:wght@400;500;600;700;800&family=Playfair+Display:ital,wght@0,400;0,500;0,700;0,800;1,500;1,700&family=Lora:ital,wght@0,400;0,500;0,600;0,700;1,400;1,600&display=swap";

// Sustituye, dentro del <head> ya servido por env.ASSETS, el bloque
// estático title+description por el bloque SEO real de la noticia.
// Se hace con un simple string-replace acotado al rango <title>...<link
// rel="stylesheet"...> que ya existe en public/noticia.html, en vez de
// un parser HTML completo (innecesario para un documento que controlamos
// nosotros mismos y cuya estructura conocemos).
function inyectarSeoEnHtml(html, bloqueSeo) {
  const inicio = html.indexOf('<title id="pageTitle">');
  const marcaFin = '<link rel="stylesheet" href="css/style.css';
  const fin = html.indexOf(marcaFin);
  if (inicio === -1 || fin === -1 || fin < inicio) {
    // Estructura inesperada (alguien tocó la cabecera de noticia.html y se
    // perdió la marca <title id="pageTitle"> o el <link ...css/style.css).
    // ANTES se servía el HTML tal cual y la noticia se quedaba SIN og:image
    // ni titular en silencio: justo lo que rompía las tarjetas de las redes
    // sin que nadie se enterase. AHORA se aplica un plan B: se quitan las
    // etiquetas de SEO sueltas y se inserta el bloque completo antes de
    // </head>. Además queda constancia en los logs del worker.
    console.error("[SEO] noticia.html ya no tiene las marcas de inyección (title#pageTitle / css/style.css): se usa la inserción de emergencia antes de </head>");
    const cierre = html.search(/<\/head>/i);
    if (cierre === -1) return html;
    const limpio = html
      .replace(/<title\b[^>]*>[\s\S]*?<\/title>\s*/i, "")
      .replace(/<meta\s+(?:property|name)="(?:og:[^"]*|twitter:[^"]*|description)"[^>]*>\s*/gi, "")
      .replace(/<link\s+rel="canonical"[^>]*>\s*/gi, "");
    const cierreLimpio = limpio.search(/<\/head>/i);
    return limpio.slice(0, cierreLimpio) + bloqueSeo + "\n" + limpio.slice(cierreLimpio);
  }
  return html.slice(0, inicio) + bloqueSeo + "\n" + html.slice(fin);
}

// Dado un slug, intenta traer el artículo desde la API pública (mismo
// endpoint que usa el cliente, api.elotrofutbol.eu) con un timeout
// corto: si la API tarda o falla, se sirve el HTML sin tocar (fallback
// automático a seo.js en cliente, que sigue estando intacto) en vez de
// retrasar o romper la respuesta al lector real.
async function obtenerArticuloParaSeo(slug, timeoutMs = 3000) {
  const principal = await obtenerArticuloDesdeApi("https://api.elotrofutbol.eu", slug, timeoutMs);
  // null = la app respondió con su 404 JSON (no existe): se respeta.
  if (principal === null || (principal && !principal.errorTransitorio)) return principal;
  // Principal caída o con error: la API secundaria (Railway) está
  // desactivada, así que se sirve el HTML sin tocar (fallback a seo.js en
  // cliente), igual que ante cualquier otro fallo transitorio.
  return { errorTransitorio: true };
}

async function obtenerArticuloDesdeApi(base, slug, timeoutMs = 3000) {
  const controlador = new AbortController();
  const timeoutId = setTimeout(() => controlador.abort(), timeoutMs);
  try {
    const resp = await fetch(`${base}/api/articles/${encodeURIComponent(slug)}`, {
      signal: controlador.signal,
      headers: { "Accept": "application/json" },
    });
    // Solo 404/410 significa "no existe". 5xx, 429 y timeouts son fallos
    // transitorios: antes devolvían null y se servía un 404 REAL (y
    // noindex) para una noticia válida si la API tardaba >3 s.
    if (resp.status === 404 || resp.status === 410) {
      // Un 404 de la app es JSON; el de Cloudflare (worker caído) es HTML/texto.
      const esJson404 = /application\/json/i.test(resp.headers.get("Content-Type") || "");
      return (esJson404 || resp.status === 410) ? null : { errorTransitorio: true };
    }
    if (!resp.ok) return { errorTransitorio: true };
    const data = await resp.json().catch(() => null);
    if (!data) return { errorTransitorio: true };
    // Previa/crónica que se muestra fusionada con otra del mismo partido:
    // la API contesta con la noticia fusionada (slug + categoría) en vez de
    // con el artículo. Se devuelve tal cual para que servirNoticiaConSeo
    // redirija a ella; antes esto caía en "null" y el enlace de la que ya
    // no tiene página propia daba 404 (también a los bots de redes).
    if (data && data.redirect && data.categoria) {
      return { redirigirA: { slug: data.redirect, categoria: data.categoria } };
    }
    // Noticia PROGRAMADA que aún no ha llegado a su hora: la API devuelve
    // { programado: { slug, titulo, subtitulo, tipo, categoria, imagen_url,
    // programado_para } } (nunca el cuerpo). Antes esto caía en "null" y se
    // servía un 404 real: X, Facebook, WhatsApp... pedían el enlace al
    // programar el tuit/post, recibían 404 y cacheaban la tarjeta SIN titular
    // ni imagen (y no la refrescan al publicarse la noticia).
    if (data && data.programado && data.programado.titulo) {
      return { programada: data.programado };
    }
    if (!data || !data.article) return null;
    return data.article;
  } catch {
    return { errorTransitorio: true };
  } finally {
    clearTimeout(timeoutId);
  }
}

// ============================================================
// VISTA PREVIA RÁPIDA DE NOTICIAS PROGRAMADAS (X, Facebook, WhatsApp...)
//
// Antes, CADA petición de un rastreador a una noticia programada hacía tres
// cosas lentas: bajar noticia.html entero (~100 KB), preguntar a la API (hasta
// 4 consultas D1 en serie) y, aparte, el rastreador pedía la imagen, que
// el almacén de fotos tenía que recortar en ese momento (g_auto es lento la primera
// vez). Si la API tardaba más de 3 s el rastreador recibía un 503 y la tarjeta
// salía sin foto o sin título.
//
// Ahora, para rastreadores:
//  1) Los datos de la programada se guardan en caché (memoria del isolate +
//     Cache API de Cloudflare). Mientras estén "frescos" (60 s) se responde
//     al instante, sin API ni noticia.html.
//  2) Se responde con un HTML mínimo (solo <head> con og:/twitter: y titular),
//     unos 1-2 KB en vez de ~100 KB.
//  3) Si la API falla o tarda, se sirve la copia guardada aunque esté vieja
//     (stale-if-error) en vez de un 503.
//  4) La primera vez (y si cambia la foto) se precalienta en segundo plano la
//     imagen recortada de el almacén de fotos, para que cuando el rastreador la pida
//     ya esté generada y cacheada.
// Los lectores reales no usan esta caché: ven siempre datos en vivo.
// ============================================================
const PROG_FRESCA_MS = 60 * 1000; // dentro de este margen se responde sin tocar la API
const PROG_CACHE_TTL_S = 24 * 60 * 60; // cuánto se conserva la copia para stale-if-error
const PROG_TIMEOUT_CON_COPIA_MS = 2000; // con copia de respaldo no merece la pena esperar más
const PROG_MEM = new Map(); // slug -> { prog, t } (por isolate; la Cache API cubre el resto)
const PROG_MEM_MAX = 200;

function claveCacheProgramada(slug) {
  return new Request(`https://cache.elotrofutbol.eu/__prog/${encodeURIComponent(slug)}`);
}

// Hora programada (SQLite UTC "YYYY-MM-DD HH:MM:SS") -> ms. NaN si no se entiende.
function msProgramadaWorker(prog) {
  const v = prog && prog.programado_para;
  if (!v) return NaN;
  const iso = String(v).includes("T") ? String(v) : String(v).replace(" ", "T");
  return Date.parse(/[zZ]|[+-]\d\d:?\d\d$/.test(iso) ? iso : iso + "Z");
}

// Una copia es "fresca" si es reciente Y la hora programada aún no ha llegado:
// llegada la hora, el cron publica en <60 s y hay que volver a preguntar a la
// API para pasar a la noticia real.
function progFresca(entrada) {
  if (!entrada) return false;
  if (Date.now() - entrada.t >= PROG_FRESCA_MS) return false;
  const ms = msProgramadaWorker(entrada.prog);
  return Number.isNaN(ms) || Date.now() < ms;
}

async function leerProgramadaCache(slug) {
  const enMemoria = PROG_MEM.get(slug);
  if (enMemoria) return enMemoria;
  try {
    const r = await caches.default.match(claveCacheProgramada(slug));
    if (!r) return null;
    const t = Number(r.headers.get("X-Guardado-Ms")) || 0;
    const prog = await r.json();
    if (!prog || !prog.titulo) return null;
    const entrada = { prog, t };
    PROG_MEM.set(slug, entrada);
    return entrada;
  } catch {
    return null;
  }
}

function guardarProgramadaCache(slug, prog, ctx) {
  const entrada = { prog, t: Date.now() };
  if (PROG_MEM.size >= PROG_MEM_MAX) PROG_MEM.delete(PROG_MEM.keys().next().value);
  PROG_MEM.set(slug, entrada);
  const tarea = (async () => {
    try {
      await caches.default.put(claveCacheProgramada(slug), new Response(JSON.stringify(prog), {
        headers: {
          "Content-Type": "application/json",
          "Cache-Control": `public, max-age=${PROG_CACHE_TTL_S}`,
          "X-Guardado-Ms": String(entrada.t),
        },
      }));
    } catch { /* sin caché compartida: queda la de memoria */ }
  })();
  if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(tarea);
}

// URL de la imagen 1200x630 que se anuncia en og:image (la misma que
// construirMetaNoticiaProgramada). "" si la noticia no tiene foto.
function urlImagenSocialProgramada(prog) {
  const abs = prog && prog.imagen_url ? seoUrlAbsolutaWorker(prog.imagen_url) : "";
  if (!abs) return "";
  return seoImagenSocialWorker(abs, 1200, 630, prog.imagen_foco).url || abs;
}

// ============================================================
// IMAGEN SOCIAL VERIFICADA (og:image / twitter:image)
//
// Causa de las tarjetas "sin foto" (X, Facebook, WhatsApp...): el worker
// anunciaba SIEMPRE la derivada 1200x630 de el almacén de fotos (f_jpg, q_auto:good,
// c_fill, g_auto) sin comprobar que existiera. Si el almacén de fotos la rechazaba o
// tardaba (fotos muy pesadas, cuota de transformaciones, la primera
// generación lenta), el rastreador recibía un error o se rendía por timeout y
// la tarjeta se quedaba cacheada SIN imagen durante días.
//
// Ahora, SOLO para rastreadores, antes de contestar se COMPRUEBA que la imagen
// anunciada responde 200, es image/* y pesa <= 4 MB (X admite 5 MB), probando
// en orden:
//   1) recorte 1200x630 con foco (el de siempre)
//   2) recorte 1200x630 simple (sin g_auto ni q_auto, que es lo que más falla)
//   3) versión reducida (c_limit) manteniendo la proporción original
//   4) la imagen original tal cual
//   5) el logo por defecto (img/og-default.png) como último recurso
// El resultado bueno se recuerda 6 h (memoria + Cache API); si todo falla se
// recuerda solo 60 s para reintentar enseguida. La cabecera X-OG-Imagen de la
// respuesta dice cuál se usó (recorte | recorte-simple | reducida | original |
// original-sin-verificar | default), para diagnosticar con curl -A Twitterbot.
// ============================================================
const OG_IMG_MAX_BYTES = 4 * 1024 * 1024;
const OG_IMG_MIN_BYTES = 200;
const OG_IMG_OK_TTL_MS = 6 * 3600 * 1000;
const OG_IMG_KO_TTL_MS = 60 * 1000;
const OG_IMG_APROX_TTL_MS = 5 * 60 * 1000; // recorte sin medidas (aproximado): se rehace pronto
const OG_IMG_PRESUPUESTO_MS = 5000; // tope total por noticia (X y WhatsApp esperan pocos segundos; antes 7000)
const OG_IMG_MEM = new Map(); // clave -> { res, t, ttl }
const OG_IMG_EN_CURSO = new Map(); // clave -> Promise (varios rastreadores a la vez comparten la comprobación)

function claveImagenSocial(origenAbs, foco) {
  // Foco CANÓNICO: "62 30", "62% 30%" y {x:62,y:30} son el mismo recorte y
  // comparten tarjeta; cambiar el foco en el panel cambia la clave y regenera.
  // v6: invalida lo cacheado con g_auto (cortaba caras) y con recortes aproximados.
  return `${origenAbs}|${seoFocoClave(foco)}|v7`;
}
function claveCacheImagenSocial(clave) {
  return new Request(`https://cache.elotrofutbol.eu/__ogimg/${encodeURIComponent(clave)}`);
}

// Lista ordenada de candidatas (sin repetir). Solo el almacén de fotos admite recortes.
function candidatosImagenSocial(origenAbs, foco, dims) {
  const lista = [];
  const ver = new Set();
  const anadir = (url, ancho, alto, via) => {
    if (!url || ver.has(url)) return;
    ver.add(url);
    lista.push({ url, ancho, alto, via });
  };
  if (seoEsUrlR2(origenAbs)) {
    anadir(seoImagenSocialWorker(origenAbs, 1200, 630, foco, dims).url, 1200, 630, "recorte");
    // Respaldo: mismo recorte pero anclado arriba (en fotos de fútbol conserva las caras) si no hay foco.
    const pfR2 = seoFocoCentro(foco, dims, 1200, 630) || seoFocoXY(foco);
    anadir(seoUrlRecorteR2(origenAbs, 1200, 630, pfR2 ? `${pfR2.x}x${pfR2.y}` : "0.5x0.0", 80), 1200, 630, "recorte-simple");
    anadir(`${SEO_DOMINIO_WORKER}/cdn-cgi/image/width=1600,height=1600,fit=scale-down,format=jpeg,quality=75/${origenAbs}`, 0, 0, "reducida");
  }
  anadir(origenAbs, 0, 0, "original");
  return lista;
}

// Devuelve "ok" | "permanente" (4xx / no es imagen / tamaño absurdo) | "transitorio" (timeout, red, 5xx, 429).
async function comprobarImagenSocial(url, maxMs) {
  const controlador = new AbortController();
  const temporizador = setTimeout(() => controlador.abort(), maxMs);
  try {
    const r = await fetch(url, {
      signal: controlador.signal,
      cf: { cacheEverything: true, cacheTtl: 86400 },
      headers: { "Accept": "image/jpeg,image/*;q=0.8" },
    });
    if (!r.ok) return (r.status >= 500 || r.status === 429 || r.status === 408) ? "transitorio" : "permanente";
    const tipo = (r.headers.get("Content-Type") || "").toLowerCase();
    if (!/^image\/(?:jpe?g|png|gif|webp)\b/.test(tipo)) return "permanente";
    // Se miran los primeros bytes: hay AVIF/HEIC guardados como .jpg y servidos como image/jpeg.
    // Si la respuesta ya dice cuánto pesa no hace falta bajarla entera.
    const declarado = Number(r.headers.get("Content-Length"));
    const lector = r.body.getReader();
    const cabecera = [];
    let bytes = 0;
    for (;;) {
      const { done, value } = await lector.read();
      if (done) break;
      for (let k = 0; k < value.length && cabecera.length < 12; k++) cabecera.push(value[k]);
      bytes += value.length;
      if (cabecera.length >= 12 && (declarado > 0 || bytes > OG_IMG_MAX_BYTES)) break;
    }
    lector.cancel().catch(() => {});
    if (String.fromCharCode(...cabecera.slice(4, 8)) === "ftyp") return "permanente";
    if (declarado > 0) bytes = declarado;
    if (bytes < OG_IMG_MIN_BYTES || bytes > OG_IMG_MAX_BYTES) return "permanente";
    return "ok";
  } catch {
    return "transitorio";
  } finally {
    clearTimeout(temporizador);
  }
}

function imagenSocialPorDefecto(via = "default") {
  return { url: seoUrlAbsolutaWorker("img/og-default.png"), ancho: 1200, alto: 630, via };
}

// Guarda un resultado BUENO en memoria y en la caché compartida (6 h).
function guardarImagenSocialBuena(clave, res, ctx) {
  if (OG_IMG_MEM.size >= 500 && !OG_IMG_MEM.has(clave)) OG_IMG_MEM.delete(OG_IMG_MEM.keys().next().value);
  OG_IMG_MEM.set(clave, { res, t: Date.now(), ttl: OG_IMG_OK_TTL_MS });
  if (ctx && typeof ctx.waitUntil === "function") {
    ctx.waitUntil((async () => {
      try {
        await caches.default.put(claveCacheImagenSocial(clave), new Response(JSON.stringify(res), {
          headers: { "Content-Type": "application/json", "Cache-Control": `public, max-age=${OG_IMG_OK_TTL_MS / 1000}` },
        }));
      } catch { /* solo es una optimización */ }
    })());
  }
}

async function resolverImagenSocialSinCache(origenAbs, foco, ctx, clave) {
  // Las medidas se piden SIEMPRE (se cachean 7 días): con foco dan el encuadre exacto de la web y
  // sin foco deciden entre recorte con cara y foto entera sobre fondo difuminado.
  const dims = OG_DIMS_MEM.get(origenAbs) || null;
  const candidatas = candidatosImagenSocial(origenAbs, foco, dims);
  const limite = Date.now() + OG_IMG_PRESUPUESTO_MS;
  let hubo503 = false;
  let inicio = 0;
  // Con foco elegido pero SIN medidas el recorte sale centrado en el punto (no igual
  // que la web): se anuncia igualmente, pero solo se recuerda 5 min (no 6 h) para
  // que el siguiente rastreador lo rehaga bien en cuanto el almacén de fotos responda.
  const focoSinMedidas = false;
  const buena = (c) => ({
    res: { url: c.url, ancho: c.ancho, alto: c.alto, via: focoSinMedidas ? c.via + "-aprox" : c.via },
    ttl: focoSinMedidas ? OG_IMG_APROX_TTL_MS : OG_IMG_OK_TTL_MS,
  });
  // Las candidatas "reducida" y "original" no traen medidas: se leen de la foto
  // (fl_getinfo) para anunciar og:image:width/height reales. La reducida es un
  // c_limit 1600x1600, así que se calcula su tamaño final sin ampliar.
  const buenaConMedidas = async (c) => {
    const res = buena(c);
    if (c.ancho > 0 && c.alto > 0) return res;
    const medidas = dims;
    if (medidas && medidas.w > 0 && medidas.h > 0) {
      if (c.via === "reducida") {
        const k = Math.min(1, 1600 / medidas.w, 1600 / medidas.h);
        res.res.ancho = Math.round(medidas.w * k);
        res.res.alto = Math.round(medidas.h * k);
      } else if (c.via === "original") {
        res.res.ancho = medidas.w;
        res.res.alto = medidas.h;
      }
    }
    return res;
  };

  // Las dos primeras candidatas de el almacén de fotos (recorte con foco y recorte
  // simple) se piden por orden. El recorte con foco (g_auto) es el lento la
  // primera vez: si no responde en 2,2 s se anuncia el simple (que casi
  // siempre responde al momento) y el otro sigue comprobándose en segundo
  // plano, calentando el almacén de fotos y mejorando la caché para la próxima vez.
  if (candidatas.length >= 3 && candidatas[0].via === "recorte" && candidatas[1].via === "recorte-simple") {
    const c0 = candidatas[0], c1 = candidatas[1];
    const p0 = comprobarImagenSocial(c0.url, 8000);
    const v0 = await Promise.race([p0, new Promise((r) => setTimeout(() => r("lento"), 2200))]);
    if (v0 === "ok") return buena(c0);
    // El recorte simple solo se pide si el bueno falla o tarda: cada uno gasta una transformación
    // del cupo mensual de Cloudflare.
    const v1 = await comprobarImagenSocial(c1.url, Math.max(500, Math.min(3500, limite - Date.now())));
    if (v1 === "ok") {
      if (v0 === "lento" && ctx && typeof ctx.waitUntil === "function") {
        ctx.waitUntil(p0.then((v) => { if (v === "ok" && clave && !focoSinMedidas) guardarImagenSocialBuena(clave, buena(c0).res, ctx); }).catch(() => {}));
      }
      return buena(c1);
    }
    if (v0 === "lento" || v0 === "transitorio" || v1 === "transitorio") hubo503 = true;
    inicio = 2;
  }

  for (let n = inicio; n < candidatas.length; n++) {
    const restante = limite - Date.now();
    if (restante < 500) { hubo503 = true; break; }
    const c = candidatas[n];
    const veredicto = await comprobarImagenSocial(c.url, Math.min(n === 0 ? 3000 : 2200, restante));
    if (veredicto === "ok") return await buenaConMedidas(c);
    if (veredicto === "transitorio") hubo503 = true;
  }
  // Nada verificable. Si fue por timeouts/5xx (el almacén de fotos lento o caído) lo más
  // probable es que la original SÍ cargue: se anuncia sin verificar. Si fue
  // permanente (404, no es imagen, pesa demasiado), se usa el logo.
  if (hubo503 && !SEO_RE_FORMATO_NO_SOCIAL.test(origenAbs)) {
    const original = candidatas[candidatas.length - 1];
    return { res: { url: original.url, ancho: 0, alto: 0, via: "original-sin-verificar" }, ttl: OG_IMG_KO_TTL_MS };
  }
  return { res: imagenSocialPorDefecto("default"), ttl: OG_IMG_KO_TTL_MS };
}

// origen: URL de la foto de la noticia ("" si no tiene). Nunca lanza.
async function resolverImagenSocial(origen, foco, ctx) {
  try {
    const origenAbs = origen ? seoUrlAbsolutaWorker(origen) : "";
    if (!origenAbs) return imagenSocialPorDefecto("default");
    const clave = claveImagenSocial(origenAbs, foco);
    const enMemoria = OG_IMG_MEM.get(clave);
    if (enMemoria && Date.now() - enMemoria.t < enMemoria.ttl) return enMemoria.res;
    try {
      const r = await caches.default.match(claveCacheImagenSocial(clave));
      if (r) {
        const res = await r.json();
        if (res && res.url) {
          OG_IMG_MEM.set(clave, { res, t: Date.now(), ttl: OG_IMG_OK_TTL_MS });
          return res;
        }
      }
    } catch { /* sin caché compartida: se comprueba */ }
    let enCurso = OG_IMG_EN_CURSO.get(clave);
    if (!enCurso) {
      enCurso = resolverImagenSocialSinCache(origenAbs, foco, ctx, clave).finally(() => OG_IMG_EN_CURSO.delete(clave));
      OG_IMG_EN_CURSO.set(clave, enCurso);
    }
    const { res, ttl } = await enCurso;
    if (OG_IMG_MEM.size >= 500) OG_IMG_MEM.delete(OG_IMG_MEM.keys().next().value);
    OG_IMG_MEM.set(clave, { res, t: Date.now(), ttl });
    if (ttl === OG_IMG_OK_TTL_MS && ctx && typeof ctx.waitUntil === "function") {
      ctx.waitUntil((async () => {
        try {
          await caches.default.put(claveCacheImagenSocial(clave), new Response(JSON.stringify(res), {
            headers: { "Content-Type": "application/json", "Cache-Control": `public, max-age=${OG_IMG_OK_TTL_MS / 1000}` },
          }));
        } catch { /* solo es una optimización */ }
      })());
    }
    return res;
  } catch {
    return imagenSocialPorDefecto("default");
  }
}

// Resultado ya decidido en memoria (sin red ni esperas) o null.
function imagenSocialEnMemoria(origen, foco) {
  try {
    if (!origen) return null;
    const e = OG_IMG_MEM.get(claveImagenSocial(seoUrlAbsolutaWorker(origen), foco));
    return e && Date.now() - e.t < e.ttl && e.res && e.res.url ? e.res : null;
  } catch { return null; }
}

// Primera foto real de una noticia (ignora los tuits/posts incrustados, que
// viven en "imagenes" pero no son imagen).
// Portada REAL de una noticia para la tarjeta social: misma regla que la web
// (EOF_FOCO.portadaDeArticulo). Si hay imagen_url, su foco es article.imagen_foco;
// si no (portada de collage / galería), la foto sale de "imagenes" y el foco es
// el de ESA foto -- antes se usaba article.imagen_foco, que describe otra foto
// (o está vacío), y la tarjeta ignoraba la posición elegida.
function leerImagenesArticuloSeo(imagenes) {
  if (Array.isArray(imagenes)) return imagenes;
  if (typeof imagenes === "string" && imagenes.trim()) {
    try { const a = JSON.parse(imagenes); return Array.isArray(a) ? a : []; } catch { return []; }
  }
  return [];
}
function portadaSocialArticulo(article) {
  if (!article) return { url: "", foco: "" };
  if (article.imagen_url) return { url: article.imagen_url, foco: article.imagen_foco || "" };
  const fotos = leerImagenesArticuloSeo(article.imagenes).filter((x) => x && (typeof x === "string" || (typeof x === "object" && x.url && x.tipo !== "tweet" && x.tipo !== "video")));
  const objeto = (x) => (x && typeof x === "object" ? x : null);
  const elegida = fotos.find((x) => objeto(x) && x.grupo) || fotos[0];
  if (!elegida) return { url: "", foco: "" };
  if (typeof elegida === "string") return { url: elegida, foco: "" };
  return { url: elegida.url, foco: elegida.foco || elegida.portada_foco || "" };
}

function primeraFotoArticuloSeo(imagenes) {
  if (!Array.isArray(imagenes)) return "";
  for (const x of imagenes) {
    if (!x) continue;
    if (typeof x === "string") return x;
    if (x.tipo === "tweet" || x.tipo === "video") continue;
    if (x.url) return x.url;
  }
  return "";
}

// Foto de la que sale la imagen social de una noticia publicada ("" si no hay).
function origenImagenArticulo(article) {
  return portadaSocialArticulo(article).url || "";
}

// Comprueba la imagen en segundo plano (y la deja cacheada) para que cuando el
// rastreador llegue ya esté decidida y generada en el almacén de fotos.
function precalentarImagenProgramada(prog, ctx) {
  if (!prog || !prog.imagen_url || !ctx || typeof ctx.waitUntil !== "function") return;
  ctx.waitUntil(resolverImagenSocial(prog.imagen_url, prog.imagen_foco, ctx).catch(() => {}));
}

// Memoriza la programada y precalienta la imagen si es nueva o ha cambiado.
function registrarProgramada(slug, prog, previa, ctx) {
  guardarProgramadaCache(slug, prog, ctx);
  if (!previa || urlImagenSocialProgramada(previa.prog) !== urlImagenSocialProgramada(prog)) {
    precalentarImagenProgramada(prog, ctx);
  }
}

// HTML mínimo para el rastreador: solo lo que lee para pintar la tarjeta.
function respuestaBotProgramada(prog, request, estadoCache, imagenSocial = null) {
  const varianteSocial = varianteSocialDeRequest(request, true);
  const esBuscador = esUserAgentBuscador(request.headers.get("User-Agent"));
  const e = escapeHtmlSeo;
  const html = `<!DOCTYPE html>
<html lang="es"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
${construirMetaNoticiaProgramada(prog, esBuscador, true, imagenSocial, varianteSocial)}
</head><body>
<h1>${e(prog.titulo || "")}</h1>
${prog.subtitulo ? `<p>${e(prog.subtitulo)}</p>` : ""}
</body></html>`;
  return new Response(html, {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "Vary": "User-Agent",
      "X-Preview-Cache": estadoCache,
      "X-OG-Imagen": imagenSocial ? imagenSocial.via : "sin-resolver",
    },
  });
}

// ============================================================
// CACHÉ DE NOTICIAS PUBLICADAS EN EL SITIO (stale-while-revalidate)
//
// Cada visita a una noticia hacía que el worker esperase a la API (varias
// consultas a D1: artículo, fusión previa/crónica, partido, eventos, media...)
// ANTES de enviar el primer byte de HTML, y después el navegador volvía a pedir
// lo mismo desde el JS de la página. Con la cuota diaria de lecturas de D1
// agotada ya una vez (sep-2026), eso es tiempo y dinero.
//
// Ahora el worker guarda la noticia publicada (memoria del isolate + Cache API
// de Cloudflare):
//  - < 60 s: se usa la copia, sin tocar la API.
//  - 60 s a 5 min: se usa la copia AL INSTANTE y se refresca en segundo plano.
//  - API caída o lenta: se usa la copia aunque sea más vieja (24 h) en vez de
//    mandar a un rastreador un 503.
// Solo se guardan noticias publicadas reales (no redirecciones, programadas ni
// errores). Si la API dice que ya no existe, la copia se borra. El cuerpo que
// ve el lector sigue viniendo en vivo de la API desde el navegador: esta caché
// solo afecta al <head> (SEO/vista previa) y al texto pre-pintado de los
// rastreadores, así que una edición tarda como mucho ~1-5 min en reflejarse ahí.
// ============================================================
const ART_FRESCO_MS = 60 * 1000;
const ART_SWR_MS = 5 * 60 * 1000;
const ART_CACHE_TTL_S = 24 * 60 * 60;
const ART_TIMEOUT_CON_COPIA_MS = 2000;
const ART_MEM = new Map(); // slug -> { article, t }
const ART_MEM_MAX = 60;
const ART_REFRESCANDO = new Set(); // evita que 50 visitas simultáneas lancen 50 refrescos

function claveCacheArticulo(slug) {
  return new Request(`https://cache.elotrofutbol.eu/__art/${encodeURIComponent(slug)}`);
}

async function leerArticuloCache(slug) {
  const enMemoria = ART_MEM.get(slug);
  if (enMemoria) return enMemoria;
  try {
    const r = await caches.default.match(claveCacheArticulo(slug));
    if (!r) return null;
    const t = Number(r.headers.get("X-Guardado-Ms")) || 0;
    const article = await r.json();
    if (!article || !article.titulo) return null;
    const entrada = { article, t };
    ART_MEM.set(slug, entrada);
    return entrada;
  } catch {
    return null;
  }
}

function guardarArticuloCache(slug, article, ctx) {
  const entrada = { article, t: Date.now() };
  if (ART_MEM.size >= ART_MEM_MAX && !ART_MEM.has(slug)) ART_MEM.delete(ART_MEM.keys().next().value);
  ART_MEM.set(slug, entrada);
  const tarea = (async () => {
    try {
      await caches.default.put(claveCacheArticulo(slug), new Response(JSON.stringify(article), {
        headers: {
          "Content-Type": "application/json",
          "Cache-Control": `public, max-age=${ART_CACHE_TTL_S}`,
          "X-Guardado-Ms": String(entrada.t),
        },
      }));
    } catch { /* sin caché compartida: queda la de memoria */ }
  })();
  if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(tarea);
}

function borrarArticuloCache(slug, ctx) {
  ART_MEM.delete(slug);
  const tarea = (async () => { try { await caches.default.delete(claveCacheArticulo(slug)); } catch { /* sin caché compartida */ } })();
  if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(tarea);
}

// Es una noticia publicada "de verdad" (la única clase que se guarda).
function esArticuloPublicadoCacheable(r) {
  return !!(r && typeof r === "object" && !r.errorTransitorio && !r.redirigirA && !r.programada && r.titulo);
}

// Pregunta a la API y actualiza la copia. Devuelve lo mismo que
// obtenerArticuloParaSeo (artículo, null = no existe, {errorTransitorio}...).
async function consultarYGuardarArticulo(slug, ctx, timeoutMs) {
  const r = await obtenerArticuloParaSeo(slug, timeoutMs);
  if (esArticuloPublicadoCacheable(r)) guardarArticuloCache(slug, r, ctx);
  else if (r === null || (r && (r.redirigirA || r.programada))) borrarArticuloCache(slug, ctx); // borrada, despublicada, fusionada o reprogramada
  return r;
}

// Devuelve { articulo, estado } con estado HIT | SWR | MISS | STALE.
async function obtenerArticuloConCache(slug, ctx, timeoutMs = 3000) {
  const copia = await leerArticuloCache(slug);
  const edad = copia ? Date.now() - copia.t : Infinity;
  if (copia && edad < ART_FRESCO_MS) return { articulo: copia.article, estado: "HIT" };
  if (copia && edad < ART_SWR_MS) {
    if (!ART_REFRESCANDO.has(slug) && ctx && typeof ctx.waitUntil === "function") {
      ART_REFRESCANDO.add(slug);
      ctx.waitUntil(consultarYGuardarArticulo(slug, ctx, 3000).catch(() => {}).finally(() => ART_REFRESCANDO.delete(slug)));
    }
    return { articulo: copia.article, estado: "SWR" };
  }
  const r = await consultarYGuardarArticulo(slug, ctx, copia ? ART_TIMEOUT_CON_COPIA_MS : timeoutMs);
  // API caída o lenta pero hay una copia: mejor la noticia (algo vieja) que un error.
  if (r && r.errorTransitorio && copia) return { articulo: copia.article, estado: "STALE" };
  return { articulo: r, estado: "MISS" };
}

// ============================================================
// DETECCIÓN DE BOTS + CONTENIDO PRINCIPAL PRE-PINTADO
//
// El SEO en <head> (título, og:*, JSON-LD) ya se sirve renderizado en
// servidor para cualquiera. Pero el CUERPO visible de la noticia
// (<main id="contenidoArticulo">) seguía dependiendo por completo de
// que el navegador ejecutara JavaScript y llamara a /api/articles: los
// crawlers que no ejecutan JS lo veían vacío ("Cargando...").
//
// Esto afecta sobre todo a:
//  - Bots de vista previa de redes sociales/mensajería (Facebook,
//    Twitter/X, WhatsApp, Telegram, LinkedIn, Discord, Slack): muchos sí
//    leen el <head> pero no ejecutan JS, así que un cuerpo vacío no les
//    afecta para la tarjeta compartida, pero...
//  - Googlebot SÍ ejecuta JS en la mayoría de casos (rendering de dos
//    fases), pero no siempre a tiempo o de forma completa, y otros
//    motores de búsqueda/asistentes (Bingbot en algunos casos, bots de
//    IA que citan contenido) no ejecutan JS en absoluto. Servirles ya el
//    texto principal en el HTML es la única garantía de que lo indexen
//    o lo puedan citar correctamente.
//
// Estrategia: SOLO para peticiones de bots conocidos (por User-Agent),
// se sustituye el placeholder "Cargando..." de #contenidoArticulo por
// un HTML ya pintado con: cabecera (categoría, título, subtítulo,
// fecha, autor), imagen principal y el cuerpo del artículo. Para
// usuarios reales (navegadores normales) el HTML no cambia en nada:
// siguen recibiendo el mismo placeholder de siempre y noticia.html lo
// sustituye por JS exactamente como hacía antes, con todas sus
// funcionalidades (galería, comentarios, encuestas, minuto a minuto...)
// intactas. No tiene sentido -ni es seguro- mandar todo ese HTML
// interactivo a un bot, así que esta versión es deliberadamente una
// versión de solo lectura del contenido, no una copia 1:1 de lo que
// pinta el cliente.
// ============================================================

// Patrones de User-Agent de bots a los que interesa servir HTML
// pre-pintado: crawlers de buscadores y de vista previa de redes
// sociales/mensajería. Se busca por substring en minúsculas, no regex
// exacta, porque las cadenas de user-agent reales llevan mucho más
// texto alrededor (versión, +http://..., etc.).
const BOTS_PARA_PREPINTADO = [
  "googlebot",
  "google-inspectiontool", // Herramienta de inspección de URL de Search Console
  "bingbot",
  "duckduckbot",
  "yandex",
  "facebookexternalhit", // Facebook / Instagram / Messenger
  "twitterbot", // Twitter / X
  "whatsapp",
  "telegrambot",
  "linkedinbot",
  "discordbot",
  "slackbot",
  "slack-imgproxy",
  "applebot",
  "pinterest",
  "redditbot",
  "vkshare",
  "skypeuripreview",
  "google-read-aloud",
  // Buscadores/asistentes de IA y vistas previas de enlaces: reciben el mismo
  // HTML prepintado que Googlebot (titulares, enlaces y metadatos sin JS).
  "oai-searchbot",
  "chatgpt-user",
  "gptbot",
  "perplexitybot",
  "perplexity-user",
  "claudebot",
  "claude-searchbot",
  "claude-user",
  "bingpreview",
  "baiduspider",
  "seznambot",
  "cardyb", // Bluesky
  "mastodon",
  "iframely",
  "embedly",
  "flipboard",
  "feedly",
  // Rastreadores de vista previa que NO estaban (y por tanto no recibían el
  // refuerzo de bot): Meta cambió de facebookexternalhit a meta-externalagent
  // (Threads, Instagram, Messenger), Facebot, y mensajería/redes menores.
  "meta-externalagent",
  "meta-externalfetcher",
  "meta-webindexer",
  "facebot",
  "bluesky",
  "signal",
  "viber",
  "kakaotalk",
  "snapchat",
  "tumblr",
  "bitlybot",
  "quora link preview",
  "mattermost",
  "rocketchat",
  "micromessenger",
  "zalo",
  "xing-contenttabreceiver",
  "outbrain",
  "nuzzel",
];

function esUserAgentBot(userAgent) {
  if (!userAgent) return false;
  const ua = userAgent.toLowerCase();
  return BOTS_PARA_PREPINTADO.some((patron) => ua.includes(patron));
}

// Recorta el HTML del contenido (guardado con etiquetas básicas: <p>,
// <b>, <i>, <a>, saltos de línea...) para que quede razonablemente
// limpio sin necesidad de un parser HTML completo en el Worker. No
// pretende ser idéntico al renderizado enriquecido del cliente
// (fotos intercaladas, tuits incrustados, etc.): es la versión de
// lectura para un bot, y ya es muchísimo mejor que un div vacío.
// ---------- Saneado del HTML de artículos (anti XSS almacenado) ----------
// Lista blanca de etiquetas/atributos. Todo lo demás se elimina (la etiqueta,
// no su texto). Se aplica al GUARDAR un artículo; el frontend y el worker de
// SEO vuelven a sanear al pintar (defensa en profundidad, y cubre contenido
// ya guardado antes de este cambio).
const SAN_ETIQUETAS = new Set([
  "p", "br", "hr", "strong", "b", "em", "i", "u", "s", "strike", "del", "ins", "mark", "small",
  "sub", "sup", "span", "div", "h1", "h2", "h3", "h4", "h5", "h6", "ul", "ol", "li", "blockquote",
  "a", "img", "figure", "figcaption", "pre", "code", "table", "thead", "tbody", "tfoot", "tr", "th", "td",
]);
const SAN_ATRIBUTOS_GLOBALES = new Set(["class", "title", "lang", "dir", "style"]);
const SAN_ATRIBUTOS_POR_ETIQUETA = {
  a: ["href", "target", "rel"],
  img: ["src", "alt", "width", "height", "loading"],
  td: ["colspan", "rowspan"],
  th: ["colspan", "rowspan", "scope"],
  ol: ["start", "type"],
};
const SAN_ETIQUETAS_VACIAS = new Set(["br", "hr", "img"]);

function sanDecodificarEntidades(valor) {
  const nombradas = { colon: ":", tab: "\t", newline: "\n", amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
  return String(valor)
    .replace(/&#x([0-9a-f]+);?/gi, (_, h) => { const c = parseInt(h, 16); return c > 0 && c < 0x110000 ? String.fromCodePoint(c) : ""; })
    .replace(/&#(\d+);?/g, (_, d) => { const c = parseInt(d, 10); return c > 0 && c < 0x110000 ? String.fromCodePoint(c) : ""; })
    .replace(/&([a-z]+);/gi, (m, n) => (Object.prototype.hasOwnProperty.call(nombradas, n.toLowerCase()) ? nombradas[n.toLowerCase()] : m));
}
function sanEscaparAtributo(valor) {
  return String(valor).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
function sanUrlSegura(valorDecodificado, { permitirDataImagen = false } = {}) {
  const limpio = String(valorDecodificado).replace(/[\u0000-\u0020\u007f-\u009f\u200b-\u200f\u2028\u2029\ufeff]+/g, "");
  if (!limpio) return "";
  if (/^(https?:|mailto:|tel:)/i.test(limpio)) return limpio;
  if (permitirDataImagen && /^data:image\/(png|jpe?g|gif|webp|avif);base64,[a-z0-9+\/=]+$/i.test(limpio)) return limpio;
  if (/^[a-z][a-z0-9+.\-]*:/i.test(limpio)) return ""; // cualquier otro esquema (javascript:, data:, vbscript:...)
  return limpio; // ruta relativa, "#ancla", "/ruta"...
}
function sanEstiloSeguro(valorDecodificado) {
  const v = String(valorDecodificado);
  if (/expression|javascript:|vbscript:|behavior|@import|url\s*\(|\\|<|>|-moz-binding/i.test(v)) return "";
  return v;
}
function sanTextoSuelto(texto) {
  // Texto entre etiquetas: un "<" suelto (etiqueta mal formada) se escapa; las
  // entidades existentes (&amp;, &nbsp;...) se respetan.
  return texto.replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function sanearHtmlArticulo(html) {
  if (typeof html !== "string" || html === "") return html;
  let entrada = html
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<(script|style|iframe|object|embed|noscript|template|svg|math|form|textarea|select|option|button|link|meta|base|frame|frameset|applet|title)\b[\s\S]*?<\/\1\s*>/gi, "");
  const reEtiqueta = /<(\/?)([a-zA-Z][a-zA-Z0-9-]*)((?:\s+[^\s"'<>\/=`]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+))?)*)\s*(\/?)>/g;
  const reAtributo = /([^\s"'<>\/=`]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  let salida = "";
  let ultimo = 0;
  let m;
  while ((m = reEtiqueta.exec(entrada)) !== null) {
    salida += sanTextoSuelto(entrada.slice(ultimo, m.index));
    ultimo = reEtiqueta.lastIndex;
    const cierre = m[1] === "/";
    const etiqueta = m[2].toLowerCase();
    if (!SAN_ETIQUETAS.has(etiqueta)) continue;
    if (cierre) {
      if (!SAN_ETIQUETAS_VACIAS.has(etiqueta)) salida += `</${etiqueta}>`;
      continue;
    }
    const permitidosEtiqueta = SAN_ATRIBUTOS_POR_ETIQUETA[etiqueta] || [];
    const atributos = [];
    let abreEnNuevaPestana = false;
    let a;
    reAtributo.lastIndex = 0;
    while ((a = reAtributo.exec(m[3] || "")) !== null) {
      const nombre = a[1].toLowerCase();
      if (nombre.startsWith("on")) continue;
      if (!SAN_ATRIBUTOS_GLOBALES.has(nombre) && !permitidosEtiqueta.includes(nombre)) continue;
      const valor = sanDecodificarEntidades(a[2] ?? a[3] ?? a[4] ?? "");
      let valorFinal = valor;
      if (nombre === "href") valorFinal = sanUrlSegura(valor);
      else if (nombre === "src") valorFinal = sanUrlSegura(valor, { permitirDataImagen: true });
      else if (nombre === "style") valorFinal = sanEstiloSeguro(valor);
      else if (nombre === "target") { if (valor.toLowerCase() === "_blank") abreEnNuevaPestana = true; continue; }
      else if (nombre === "rel") continue;
      if ((nombre === "href" || nombre === "src" || nombre === "style") && !valorFinal) continue;
      atributos.push(` ${nombre}="${sanEscaparAtributo(valorFinal)}"`);
    }
    if (etiqueta === "a" && abreEnNuevaPestana) atributos.push(' target="_blank" rel="noopener noreferrer"');
    salida += `<${etiqueta}${atributos.join("")}${SAN_ETIQUETAS_VACIAS.has(etiqueta) ? " /" : ""}>`;
  }
  salida += sanTextoSuelto(entrada.slice(ultimo));
  return salida;
}

// SEGURIDAD: el cuerpo se sirve ya pintado a los bots; se sanea con lista blanca
// para que un titulo/cuerpo malicioso no se inyecte en el HTML del servidor.
function cuerpoBasicoParaBot(contenidoHtml) {
  return sanearHtmlArticulo(String(contenidoHtml ?? ""));
}

// Construye el HTML que sustituye a "<p>Cargando...</p>" dentro de
// #contenidoArticulo, replicando la estructura esencial que pinta
// renderizaArticulo() en noticia.html (cabecera + imagen + cuerpo),
// simplificada para un lector no interactivo (bot).
function construirCuerpoArticuloParaBot(article, idiomaQuery, recientes = [], esBot = true) {
  const disponibles = Array.isArray(article.idiomas_disponibles) ? article.idiomas_disponibles : [];
  const idiomaActual = idiomaServidoSeo(article, idiomaQuery);
  const trad = (article.traducciones && article.traducciones[idiomaActual]) || null;

  const titulo = (trad && trad.titulo) || article.titulo || "";
  const subtitulo = (trad && trad.subtitulo) || article.subtitulo || "";
  const contenidoHtml = (trad && trad.contenido) || article.contenido || "";

  const imagenUrl = article.imagen_url || primeraFotoArticuloSeo(article.imagenes) || "";

  const firma = (nombre, id) => id
    ? `<a class="autor-link" href="/autor?id=${encodeURIComponent(id)}">${escapeHtmlSeo(nombre)}</a>`
    : escapeHtmlSeo(nombre);
  const autorTexto = article.autor_nombre
    ? ` · Por ${firma(article.autor_nombre, article.autor_id)}${article.coautor_nombre ? ` y ${firma(article.coautor_nombre, article.coautor_id)}` : ""}`
    : "";
  const fechaIso = aFechaIsoSeo(article.fecha_publicacion);
  const fechaTexto = fechaIso
    ? `<time datetime="${fechaIso}">${escapeHtmlSeo(fechaLegibleSeo(fechaIso))}, ${new Intl.DateTimeFormat("es-ES", { timeZone: "Europe/Madrid", hour: "2-digit", minute: "2-digit" }).format(new Date(fechaIso))}h</time>`
    : "";

  return `<div class="article-header">
  <span class="cat">${escapeHtmlSeo(etiquetaCategoriaWorker(article.categoria || ""))}${clubArticuloLegibleSeo(article.club) ? " · " + escapeHtmlSeo(clubArticuloLegibleSeo(article.club)) : ""}</span>
  <h1>${escapeHtmlSeo(titulo)}</h1>
  ${subtitulo ? `<p class="subtitulo">${escapeHtmlSeo(subtitulo)}</p>` : ""}
  <p class="meta">${fechaTexto}${autorTexto}</p>
</div>
${imagenUrl ? `<div class="article-img"><img src="${escapeHtmlSeo(!esBot && seoEsUrlR2(imagenUrl) ? `/cdn-cgi/image/onerror=redirect,format=auto,quality=85,fit=scale-down,width=1200/${imagenUrl}` : seoUrlAbsolutaWorker(imagenUrl))}" alt="${escapeHtmlSeo(titulo)}"></div>` : ""}
<div class="article-body">${seoEnlazarEquipos(cuerpoBasicoParaBot(contenidoHtml), seoDatosPartido(article, etiquetaCategoriaWorker, true))}</div>
${seoSeccionPartidoHtml(article, etiquetaCategoriaWorker, urlNoticiaWorker)}
${construirEnlacesInternosParaBot(article, recientes)}`;
}

// Enlaces internos al final de la noticia (solo versión para bots): hacia
// la categoría, la ficha del club y otras noticias recientes (primero las
// de la misma categoría). Sin ellos, una noticia era un callejón sin salida
// para el rastreador: ningún enlace a otras noticias ni a los índices.
function construirEnlacesInternosParaBot(article, recientes) {
  const cat = article.categoria || "";
  const enlaces = [];
  if (cat) {
    enlaces.push(`<a href="${escapeHtmlSeo(seoUrlAbsolutaWorker(`/categoria?cat=${encodeURIComponent(cat)}`))}">Más noticias de ${escapeHtmlSeo(etiquetaCategoriaWorker(cat))}</a>`);
    const club = clubArticuloLegibleSeo(article.club);
    if (club && !club.includes(" - ")) {
      enlaces.push(`<a href="${escapeHtmlSeo(seoUrlAbsolutaWorker(`/categoria?cat=${encodeURIComponent(cat)}&club=${encodeURIComponent(club)}`))}">Todas las noticias del ${escapeHtmlSeo(club)}</a>`);
    }
  }
  enlaces.push(`<a href="${escapeHtmlSeo(seoUrlAbsolutaWorker("/"))}">Portada de ${escapeHtmlSeo(SEO_NOMBRE_SITIO)}</a>`);

  const otras = (Array.isArray(recientes) ? recientes : []).filter((a) => a && a.slug && a.slug !== article.slug && a.titulo);
  const mismas = otras.filter((a) => a.categoria === article.categoria);
  const resto = otras.filter((a) => a.categoria !== article.categoria);
  const elegidas = [...mismas, ...resto].slice(0, 6);
  const listaRecientes = elegidas.length
    ? `<h2>Últimas noticias</h2><ul>${elegidas.map((a) => `<li><a href="${escapeHtmlSeo(seoUrlAbsolutaWorker(urlNoticiaWorker(a.categoria, a.slug)))}">${escapeHtmlSeo(a.titulo)}</a></li>`).join("")}</ul>`
    : "";
  return `<nav class="enlaces-internos-bot" aria-label="Seguir leyendo">${listaRecientes}<p>${enlaces.join(" · ")}</p></nav>`;
}

// Sustituye el placeholder "<p>Cargando...</p>" dentro de
// <main ... id="contenidoArticulo">...</main> por el HTML ya pintado
// del artículo. Igual que inyectarSeoEnHtml, se usa un string-replace
// acotado a marcas conocidas del propio archivo en vez de un parser
// HTML completo: si la plantilla cambiara de forma inesperada, se
// sirve sin tocar en vez de arriesgarse a corromper el documento.
function inyectarCuerpoEnHtml(html, cuerpoHtml) {
  // Regex tolerante a los saltos de línea (\n o \r\n): noticia.html puede
  // desplegarse con CRLF y, con una cadena exacta, el marcador no coincidía
  // y el cuerpo prepintado para bots NO se inyectaba, sin dar ningún error.
  const patron = /<main class="wrap" id="contenidoArticulo">\s*<p>Cargando\.\.\.<\/p>\s*<\/main>/;
  if (!patron.test(html)) return html;
  // Reemplazo con función: un "$&" o "$1" dentro del texto de la noticia no
  // debe interpretarse como patrón especial de String.replace.
  return html.replace(
    patron,
    () => `<main class="wrap" id="contenidoArticulo" data-prepintado="1">\n${cuerpoHtml}\n</main>`
  );
}

// Sirve noticia.html con el SEO ya inyectado en servidor para un slug
// dado. request/env/url son los de la petición actual; noticiaRequest es
// la request (ya reescrita a /noticia si venía de la URL bonita) que se
// le pasa a env.ASSETS.fetch().
// UNA SOLA URL POR NOTICIA: /noticia?slug=x, una categoría equivocada o antigua
// (/futbol/general/x cuando la noticia es de Primera Federación) y la barra final se llevan con 301 a
// /futbol/{categoria}/{slug}. Solo noticias ya publicadas; se conservan los demás parámetros (utm_*, lang, v).
// No puede formar bucle: el destino es exactamente la ruta con la que se compara.
function redireccionCanonicaNoticia(urlOriginal, article) {
  try {
    const actual = new URL(urlOriginal);
    if (actual.searchParams.has("preview") || !article || !article.slug) return null;
    const ruta = urlNoticiaWorker(article.categoria, article.slug);
    if (actual.pathname === ruta || decodeURIComponent(actual.pathname) === decodeURIComponent(ruta)) return null;
    const destino = new URL(ruta, actual);
    for (const [k, v] of actual.searchParams) if (k !== "slug") destino.searchParams.append(k, v);
    return Response.redirect(destino.toString(), 301);
  } catch { return null; }
}

async function servirNoticiaConSeo(noticiaRequest, env, slug, idiomaQuery, esBot, ctx, urlOriginal = null) {
  // Rastreadores: si ya tenemos fresca la programada, respuesta inmediata
  // (sin API ni noticia.html). Ver "VISTA PREVIA RÁPIDA" más arriba.
  let copiaProg = null;
  if (esBot) {
    copiaProg = await leerProgramadaCache(slug);
    if (progFresca(copiaProg)) {
      const imgHit = await resolverImagenSocial(copiaProg.prog.imagen_url, copiaProg.prog.imagen_foco, ctx);
      return respuestaBotProgramada(copiaProg.prog, noticiaRequest, "HIT", imgHit);
    }
  }
  const [respuestaAssets, { articulo: article, estado: estadoArticulo }] = await Promise.all([
    env.ASSETS.fetch(noticiaRequest),
    // Con copia de respaldo no se espera los 3 s completos a la API. Las
    // noticias publicadas salen de la caché (ver "CACHÉ DE NOTICIAS PUBLICADAS").
    obtenerArticuloConCache(slug, ctx, copiaProg ? PROG_TIMEOUT_CON_COPIA_MS : 3000),
  ]);

  // Sin artículo: puede ser que no exista, que la API no haya respondido
  // a tiempo (timeout de 3s en obtenerArticuloParaSeo), o que esté
  // programada para publicarse más tarde. Antes, en TODOS estos casos se
  // servía noticia.html tal cual con status 200 -- incluyendo el caso de
  // slug inexistente, donde el HTML quedaba con el placeholder
  // "Cargando..." sin datos, sin JS del lado servidor que lo rellenara,
  // ni un status 404 real. Eso hacía que Google, otros bots, y cualquier
  // comprobación automática de enlaces rotos vieran un 200 "vacío" en
  // vez de un 404, y que el 404.html personalizado del sitio NUNCA se
  // sirviera para noticias inexistentes.
  //
  // No se puede distinguir aquí "no existe" de "timeout de la API" (la
  // función obtenerArticuloParaSeo colapsa ambos casos a `null` a
  // propósito, ver su comentario), así que en caso de duda se deja pasar
  // sin togar SOLO si la respuesta de assets ya no fue 200 (por ejemplo
  // si noticia.html no existiera). Si assets sí dio 200 pero no hay
  // artículo, se entiende que el slug no es válido y se sirve el 404
  // real del sitio en vez de la plantilla vacía.
  if (respuestaAssets.status !== 200) return respuestaAssets;
  // El enlace es de una noticia que está fusionada con otra: se lleva al
  // lector (y al bot de redes) a la URL de la noticia fusionada. 302 y no
  // 301 porque la fusión es al leer: si una se despublica, deja de aplicar.
  if (article && article.redirigirA && article.redirigirA.slug !== slug) {
    const destino = new URL(urlNoticiaWorker(article.redirigirA.categoria, article.redirigirA.slug), noticiaRequest.url);
    if (idiomaQuery) destino.searchParams.set("lang", idiomaQuery);
    return Response.redirect(destino.toString(), 302);
  }
  if (article && article.errorTransitorio) {
    // La API no respondió bien. A un rastreador se le pide volver más
    // tarde (503 + Retry-After) en vez de darle un 404 definitivo; a un
    // lector se le sirve la plantilla y noticia.html carga la noticia por JS.
    if (esBot) {
      // Había una copia de la programada (aunque vieja): mejor tarjeta
      // completa que un 503 que deja el enlace sin título ni foto.
      if (copiaProg) {
        const imgStale = await resolverImagenSocial(copiaProg.prog.imagen_url, copiaProg.prog.imagen_foco, ctx);
        return respuestaBotProgramada(copiaProg.prog, noticiaRequest, "STALE", imgStale);
      }
      return new Response("Servicio temporalmente no disponible", {
        status: 503,
        headers: { "Retry-After": "120", "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
      });
    }
    return respuestaAssets;
  }
  if (!article) {
    return servir404Real(env, noticiaRequest.url);
  }

  // Noticia programada (aún sin publicar): se sirve noticia.html con las
  // etiquetas Open Graph / Twitter Card REALES (titular, subtítulo e imagen),
  // para que la vista previa del enlace salga completa aunque el tuit/post se
  // programe antes de la hora de publicación. El cuerpo no se expone: el
  // lector ve la cuenta atrás (noticia.html la pinta por JS con la misma API).
  if (article.programada) {
    // Rastreador: la imagen anunciada se COMPRUEBA antes de contestar (ver
    // "IMAGEN SOCIAL VERIFICADA"); a un lector no le hace falta.
    const imgProg = esBot ? await resolverImagenSocial(article.programada.imagen_url, article.programada.imagen_foco, ctx) : null;
    registrarProgramada(slug, article.programada, copiaProg, ctx);
    if (esBot) {
      return respuestaBotProgramada(article.programada, noticiaRequest, copiaProg ? "REFRESH" : "MISS", imgProg);
    }
    const contentTypeProg = respuestaAssets.headers.get("Content-Type") || "";
    if (!contentTypeProg.includes("text/html")) return respuestaAssets;
    const htmlProg = await respuestaAssets.text();
    const esBuscador = esUserAgentBuscador(noticiaRequest.headers.get("User-Agent"));
    const htmlFinalProg = inyectarSeoEnHtml(htmlProg, construirMetaNoticiaProgramada(article.programada, esBuscador));
    const headersProg = new Headers(respuestaAssets.headers);
    headersProg.delete("Content-Length");
    headersProg.delete("ETag");
    headersProg.set("Cache-Control", "no-store");
    headersProg.set("Vary", "User-Agent");
    return new Response(htmlFinalProg, { status: 200, headers: headersProg });
  }

  const redireccion = urlOriginal ? redireccionCanonicaNoticia(urlOriginal, article) : null;
  if (redireccion) return redireccion;

  const contentType = respuestaAssets.headers.get("Content-Type") || "";
  if (!contentType.includes("text/html")) return respuestaAssets;

  const html = await respuestaAssets.text();
  // Rastreadores: la imagen anunciada se COMPRUEBA antes (ver "IMAGEN SOCIAL
  // VERIFICADA"); si la derivada de el almacén de fotos falla se cae a otra que cargue.
  // La comprobación de la imagen y la lista de noticias recientes (solo bots) se
  // hacen EN PARALELO: antes iban una detrás de otra y sumaban sus esperas.
  const [imagenSocialBot, recientesBot] = esBot
    ? await Promise.all([
        resolverImagenSocial(origenImagenArticulo(article), portadaSocialArticulo(article).foco, ctx),
        obtenerUltimasNoticiasParaBot(),
      ])
    : [null, null];
  // Un rastreador que no está en la lista de bots (o una herramienta que lee el
  // HTML como una persona) recibe la imagen ya verificada y con el foco bien
  // aplicado si el worker ya la tiene en memoria; si no, la derivada de siempre.
  const imagenSocial = imagenSocialBot || (esBot ? null : imagenSocialEnMemoria(origenImagenArticulo(article), portadaSocialArticulo(article).foco));
  // PRECALENTADO: cuando entra una persona (p. ej. quien acaba de publicar) se
  // verifica ya la imagen social en segundo plano, así cuando X/WhatsApp pidan
  // el enlace la tarjeta sale al instante desde la caché.
  if (!esBot && ctx && typeof ctx.waitUntil === "function") {
    const origenPre = origenImagenArticulo(article);
    if (origenPre) ctx.waitUntil(resolverImagenSocial(origenPre, portadaSocialArticulo(article).foco, ctx).catch(() => {}));
  }
  const bloqueSeo = construirMetaNoticia(article, idiomaQuery, imagenSocial, varianteSocialDeRequest(noticiaRequest, esBot));
  let htmlFinal = inyectarSeoEnHtml(html, bloqueSeo);
  // <html lang> acorde al idioma servido (la plantilla trae "es" fijo): un
  // ?lang=eu con traducción real se declara como euskera también en la raíz.
  const idiomaHtml = idiomaServidoSeo(article, idiomaQuery);
  if (idiomaHtml !== SEO_IDIOMA_DEFECTO_WORKER) {
    htmlFinal = htmlFinal.replace('<html lang="es">', `<html lang="${SEO_IDIOMAS_WORKER[idiomaHtml].html}">`);
  }

  // El contenido principal se pre-pinta para TODOS (lectores y buscadores):
  // noticia.html lo sustituye al llegar la API con la versión interactiva y, si
  // la API falla, lo conserva (data-prepintado). Las programadas salen antes de
  // aquí, así que su texto no se expone.
  if (!new URL(noticiaRequest.url).searchParams.has("preview")) {
    const cuerpoHtml = construirCuerpoArticuloParaBot(article, idiomaQuery, recientesBot || [], esBot);
    htmlFinal = inyectarCuerpoEnHtml(htmlFinal, cuerpoHtml);
  }

  const headers = new Headers(respuestaAssets.headers);
  // El HTML ahora es específico de esta noticia (título, descripción,
  // imagen...): no debe servirse desde una caché compartida como si
  // fuera genérico.
  headers.set("Cache-Control", "no-store");
  headers.set("Vary", "User-Agent");
  headers.set("X-Article-Cache", estadoArticulo);
  if (imagenSocial) headers.set("X-OG-Imagen", imagenSocial.via);
  return new Response(htmlFinal, { status: respuestaAssets.status, headers });
}

// Sirve la plantilla real 404.html con status 404 real, de forma
// robusta ante los dos fallos observados en producción al pedirla vía
// env.ASSETS.fetch() desde DENTRO de un worker con run_worker_first:
//   1) A veces env.ASSETS.fetch() no lanza excepción, pero devuelve un
//      body VACÍO (0 bytes) con status 404 y una cabecera "Location"
//      colgada (redirección interna de Cloudflare a la ruta canónica
//      "/404" que nunca llega a resolverse en contenido real). Un 404
//      con body vacío es justo lo que hace que el navegador muestre SU
//      PROPIA pantalla de error genérica en vez de nuestra página.
//   2) A veces env.ASSETS.fetch() lanza directamente (promesa
//      rechazada), lo que sin captura reventaría el propio Worker.
// Por eso aquí se lee el body como texto y se comprueba que tenga
// contenido real antes de darlo por bueno; si está vacío o falla, se
// genera un 404 de emergencia en el propio worker (mismo patrón que
// paginaMantenimientoSitio) para no depender en absoluto de que
// ASSETS.fetch se comporte bien con la ruta /404.html.
async function servir404Real(env, baseUrlComoTexto) {
  try {
    const notFoundUrl = new URL("/404.html", baseUrlComoTexto);
    // Petición GET limpia y nueva, sin heredar cabeceras/método de la
    // request original (mismo motivo que en el modo mantenimiento: no
    // arriesgarse a que ASSETS.fetch se confunda con algo de la
    // petición real, p.ej. condicionales If-None-Match que devuelvan
    // un 304 sin body).
    const respuesta404 = await env.ASSETS.fetch(notFoundUrl.toString());
    const texto = await respuesta404.text();
    if (texto && texto.trim().length > 0) {
      const headers = new Headers(respuesta404.headers);
      // Quitamos cualquier "Location" que ASSETS.fetch pudiera haber
      // colado (visto en producción: 404 con Location: /404 colgada) —
      // en una respuesta 404 esa cabecera no pinta nada y algunos
      // clientes/proxies pueden comportarse de forma rara con ella.
      headers.delete("Location");
      headers.set("Content-Type", "text/html; charset=utf-8");
      headers.set("Cache-Control", "no-store");
      return new Response(texto, { status: 404, headers });
    }
  } catch {
    // Sigue abajo al fallback de emergencia.
  }
  // Fallback de emergencia: si ni siquiera se pudo leer un 404.html con
  // contenido real, se genera aquí mismo un HTML mínimo pero con marca
  // del sitio, en vez de dejar que el navegador muestre su propia
  // pantalla de error genérica sobre un body vacío.
  return new Response(
    `<!DOCTYPE html><html lang="es"><head><meta charset="UTF-8">
<title>Página no encontrada — ELOTROFÚTBOLTV</title>
<meta name="robots" content="noindex"></head>
<body style="font-family:sans-serif;text-align:center;padding:60px 20px">
<h1>404 — Fuera de juego</h1>
<p>La página que buscas no existe, se ha movido o el enlace es incorrecto.</p>
<p><a href="/index.html">Ir a portada</a></p>
</body></html>`,
    { status: 404, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } }
  );
}

// ============================================================
// HERO DE LA PORTADA ADELANTADO EN EL BORDE (rendimiento, LCP móvil)
//
// index.html es una cáscara: el titular y la foto del hero solo se conocían
// cuando el navegador pedía /api/articles (conexión nueva a la API, JSON) y
// DESPUÉS pedía la imagen a el almacén de fotos: tres viajes encadenados antes de poder
// pintar lo más grande de la página. Aquí, para lectores reales, el HTML ya
// sale con (1) <link rel="preload" as="image"> de la foto del hero, que el
// navegador empieza a bajar en cuanto lee el <head>, y (2) el propio hero
// pintado, con el mismo marcado que ya crea el script temprano de index.html.
// main.js (pintarHero) lo sustituye por la versión completa al llegar la API,
// igual que antes.
//
// Nunca retrasa la portada más de unos cientos de ms: se sirve la última
// noticia destacada conocida (caché en memoria del isolate, 30 s de frescura,
// 10 min como máximo) y se refresca en segundo plano. Solo la primera petición
// de un isolate frío espera la API, con tope de 700 ms. Si algo falla, la
// portada se sirve exactamente igual que antes.
// ============================================================
const HERO_EDGE_API = "https://api.elotrofutbol.eu/api/articles?destacado=1&limit=5";
const HERO_EDGE_FRESCO_MS = 30000;
const HERO_EDGE_MAX_EDAD_MS = 10 * 60 * 1000;
const HERO_EDGE_MARCA_ESQUELETO = '<div class="hero-principal hero-esqueleto" aria-hidden="true"></div>';
let _heroEdgeArticulo = null;
let _heroEdgeInstante = 0;
let _heroEdgePendiente = null;

function refrescarHeroEdge(timeoutMs) {
  if (_heroEdgePendiente) return _heroEdgePendiente;
  const tarea = (async () => {
    const controlador = new AbortController();
    const timeoutId = setTimeout(() => controlador.abort(), timeoutMs);
    try {
      const resp = await fetch(HERO_EDGE_API, {
        signal: controlador.signal,
        headers: { "Accept": "application/json" },
      });
      if (!resp.ok) return;
      const json = await resp.json();
      const a = json && Array.isArray(json.articles) ? json.articles[0] : null;
      if (a && typeof a.imagen_url === "string" && typeof a.slug === "string" && a.slug) {
        _heroEdgeArticulo = a;
        _heroEdgeInstante = Date.now();
      }
    } catch (_) {
      // accesorio: si falla, la portada sale sin adelantar el hero.
    } finally {
      clearTimeout(timeoutId);
      _heroEdgePendiente = null;
    }
  })();
  _heroEdgePendiente = tarea;
  return tarea;
}

async function obtenerHeroEdge(ctx) {
  const edad = Date.now() - _heroEdgeInstante;
  if (_heroEdgeArticulo && edad < HERO_EDGE_MAX_EDAD_MS) {
    if (edad >= HERO_EDGE_FRESCO_MS && ctx && typeof ctx.waitUntil === "function") {
      ctx.waitUntil(refrescarHeroEdge(3000));
    }
    return _heroEdgeArticulo;
  }
  await refrescarHeroEdge(700);
  return _heroEdgeArticulo && Date.now() - _heroEdgeInstante < HERO_EDGE_MAX_EDAD_MS
    ? _heroEdgeArticulo
    : null;
}


// ============================================================
// PORTADA PREPINTADA PARA BOTS
//
// index.html es una cáscara vacía ("Cargando lo último...") que se rellena
// por JS desde la API. Un rastreador que no ejecuta JS (o que lo ejecuta
// tarde, en la segunda fase de renderizado de Google) llega a la portada
// -la página que más a menudo vuelve a visitar- sin ver NI UN enlace a las
// noticias nuevas. Aquí, SOLO para bots conocidos, se rellena el bloque
// "Noticias recientes" con los enlaces reales a las últimas noticias, el
// mismo contenido que luego pinta el cliente. Los lectores reales reciben
// el HTML exactamente igual que antes.
//
// Si la API no responde (timeout corto) se sirve la portada sin tocar. Hay
// una caché mínima en memoria (60 s) por isolate para que una ráfaga de
// bots no se traduzca en una ráfaga de lecturas de D1.
// ============================================================
let _cachePortadaBot = { t: 0, articulos: [] };

async function obtenerUltimasNoticiasParaBot() {
  const ahora = Date.now();
  if (_cachePortadaBot.articulos.length && ahora - _cachePortadaBot.t < 60000) {
    return _cachePortadaBot.articulos;
  }
  const controlador = new AbortController();
  const timeoutId = setTimeout(() => controlador.abort(), 1500); // accesorio: no debe retrasar la tarjeta
  try {
    const resp = await fetch("https://api.elotrofutbol.eu/api/articles?limit=15", {
      signal: controlador.signal,
      headers: { "Accept": "application/json" },
    });
    // Si la API falla se usa la última lista conocida (aunque sea vieja): antes
    // la portada salía sin ningún enlace a noticias para los rastreadores.
    if (!resp.ok) return _cachePortadaBot.articulos;
    const data = await resp.json().catch(() => null);
    const articulos = (data && Array.isArray(data.articles)) ? data.articles.filter((a) => a && a.slug && a.titulo) : [];
    if (articulos.length) _cachePortadaBot = { t: ahora, articulos };
    return articulos.length ? articulos : _cachePortadaBot.articulos;
  } catch {
    return _cachePortadaBot.articulos;
  } finally {
    clearTimeout(timeoutId);
  }
}

function construirListaPortadaParaBot(articulos) {
  const items = articulos.map((a) => {
    const href = seoUrlAbsolutaWorker(urlNoticiaWorker(a.categoria, a.slug));
    const fechaIso = aFechaIsoSeo(a.fecha_publicacion);
    const resumen = resumirTextoSeo(String(a.subtitulo || a.contenido || "").replace(/<[^>]+>/g, " "), 160);
    return `<li><a href="${escapeHtmlSeo(href)}">${escapeHtmlSeo(a.titulo)}</a>`
      + (fechaIso ? ` <time datetime="${fechaIso}">${escapeHtmlSeo(fechaLegibleSeo(fechaIso))}</time>` : "")
      + (resumen ? `<p>${escapeHtmlSeo(resumen)}</p>` : "")
      + `</li>`;
  }).join("\n");
  return `<nav aria-label="Últimas noticias"><ul class="lista-ultimas-bot">\n${items}\n</ul></nav>`;
}

function inyectarPortadaParaBot(html, articulos) {
  const marca = '<div id="grid-categoria-home"></div>';
  if (!articulos.length || !html.includes(marca)) return html;
  // Los lectores y Googlebot (que ejecuta JS) reciben el <h1> del titular
  // destacado que pinta main.js; un rastreador sin JS no lo tendría, así
  // que aquí se añade un <h1> de marca oculto visualmente solo para bots.
  const h1Bot = '<h1 style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap">ELOTROFÚTBOLTV — Noticias del fútbol no profesional</h1>';
  return html.replace(marca, () => `${h1Bot}<div id="grid-categoria-home">${construirListaPortadaParaBot(articulos)}</div>`);
}

// ---- Partidos de la portada para bots ("Próximos partidos" y "Últimos
// resultados"). Mismo planteamiento que las noticias: solo bots conocidos,
// timeout corto, caché de 60 s y, si la API falla, se sirve la portada sin
// tocar. Es una lista simple (sin el filtro de portada de main.js, que vive
// en el cliente); los lectores siguen viendo la lista completa pintada por JS.
let _cachePartidosPortadaBot = { t: 0, proximos: [], resultados: [] };

async function obtenerPartidosPortadaParaBot() {
  const ahora = Date.now();
  if (ahora - _cachePartidosPortadaBot.t < 60000 &&
      (_cachePartidosPortadaBot.proximos.length || _cachePartidosPortadaBot.resultados.length)) {
    return _cachePartidosPortadaBot;
  }
  const pedir = async (consulta) => {
    const controlador = new AbortController();
    const timeoutId = setTimeout(() => controlador.abort(), 1500);
    try {
      const resp = await fetch(`https://api.elotrofutbol.eu/api/results?${consulta}`, {
        signal: controlador.signal,
        headers: { "Accept": "application/json" },
      });
      if (!resp.ok) return null;
      const data = await resp.json().catch(() => null);
      return data && Array.isArray(data.results)
        ? data.results.filter((r) => r && r.equipo_local && r.equipo_visitante)
        : null;
    } catch {
      return null;
    } finally {
      clearTimeout(timeoutId);
    }
  };
  const [prox, res] = await Promise.all([
    pedir("estado=programado&orden=cercania&limit=40"),
    pedir("estado=finalizado&limit=40"),
  ]);
  // Los programados cuya hora pasó hace más de 3 h son partidos que nunca
  // se actualizaron: se descartan igual que hace main.js.
  const limitePasado = ahora - 3 * 60 * 60 * 1000;
  const proximos = (prox || []).filter((p) => {
    const iso = seoFechaPartidoIso(p.fecha_partido);
    const t = iso ? new Date(iso).getTime() : NaN;
    return Number.isNaN(t) || t >= limitePasado;
  }).slice(0, 40);
  const resultados = (res || []).slice(0, 40);
  if (proximos.length || resultados.length) {
    _cachePartidosPortadaBot = { t: ahora, proximos, resultados };
    return _cachePartidosPortadaBot;
  }
  return _cachePartidosPortadaBot;
}

function construirListaPartidosParaBot(partidos, { conMarcador }) {
  const items = partidos.map((p) => {
    // fecha_partido es hora local de España sin zona ("2026-11-14T16:30"):
    // se formatea con sus propias partes, sin convertir de zona horaria.
    const f = seoPartesFecha(p.fecha_partido);
    let fechaTxt = "";
    if (f && SEO_MESES[parseInt(f.mo, 10) - 1]) {
      fechaTxt = `${parseInt(f.d, 10)} de ${SEO_MESES[parseInt(f.mo, 10) - 1]} de ${f.y}`;
      if (f.h && `${f.h}:${f.mi}` !== "00:00") fechaTxt += ` a las ${f.h}:${f.mi}`;
    }
    const iso = f ? seoFechaPartidoIso(p.fecha_partido) : "";
    const marcador = conMarcador && p.goles_local != null && p.goles_visitante != null
      ? `${p.goles_local}-${p.goles_visitante}` : "vs";
    const comp = p.competicion && p.competicion !== "amistoso" ? etiquetaCategoriaWorker(p.competicion) : (p.competicion ? "Amistoso" : "");
    const jornada = p.competicion !== "amistoso" && p.jornada ? ` · Jornada ${escapeHtmlSeo(p.jornada_mostrar ?? p.jornada)}` : "";
    const cruceHtml = `${escapeHtmlSeo(p.equipo_local)} <strong>${escapeHtmlSeo(marcador)}</strong> ${escapeHtmlSeo(p.equipo_visitante)}`;
    // Enlace al centro de partido: hasta ahora solo se llegaba desde un modal con JS, así que
    // los buscadores no tenían camino de rastreo hacia esas páginas.
    const idCentro = Number.isInteger(Number(p.id)) && Number(p.id) > 0 ? Number(p.id) : 0;
    const cruceEnlazado = idCentro
      ? `<a href="${escapeHtmlSeo(seoUrlAbsolutaWorker(`/minuto-a-minuto?id=${idCentro}`))}">${cruceHtml}</a>` : cruceHtml;
    return `<li>${cruceEnlazado}`
      + (comp ? ` (${escapeHtmlSeo(comp)}${jornada})` : "")
      + (fechaTxt ? ` <time datetime="${escapeHtmlSeo(iso)}">${escapeHtmlSeo(fechaTxt)}</time>` : "")
      + `</li>`;
  }).join("\n");
  return `<ul class="lista-partidos-bot">\n${items}\n</ul>`;
}

// /calendario: el contenido real lo pinta el JS jornada a jornada; un bot sin JS
// recibe antes una lista simple de próximos partidos y últimos resultados.
function inyectarCalendarioParaBot(html, datos) {
  const marca = '<div id="calendarioCont"></div>';
  if (!html.includes(marca) || !(datos.proximos.length || datos.resultados.length)) return html;
  const bloque = (titulo, lista, conMarcador) => lista.length
    ? `<h2>${titulo}</h2>${construirListaPartidosParaBot(lista, { conMarcador })}` : "";
  const contenido = bloque("Próximos partidos", datos.proximos.slice(0, 30), false)
    + bloque("Últimos resultados", datos.resultados.slice(0, 30), true);
  return html.replace(marca, () => `<div id="calendarioCont">${contenido}</div>`);
}

function inyectarPartidosPortadaParaBot(html, datos) {
  datos = { proximos: datos.proximos.slice(0, 10), resultados: datos.resultados.slice(0, 10) };
  const marcaProx = '<div id="proximos-home"></div>';
  const marcaRes = '<div id="resultados-home"></div>';
  if (datos.proximos.length && html.includes(marcaProx)) {
    html = html.replace(marcaProx, () =>
      `<div id="proximos-home">${construirListaPartidosParaBot(datos.proximos, { conMarcador: false })}</div>`);
  }
  if (datos.resultados.length && html.includes(marcaRes)) {
    html = html.replace(marcaRes, () =>
      `<div id="resultados-home">${construirListaPartidosParaBot(datos.resultados, { conMarcador: true })}</div>`);
  }
  return html;
}

// ============================================================
// CATEGORÍAS Y FICHAS DE CLUB PREPINTADAS PARA BOTS
//
// categoria.html (/categoria?cat=hypermotion, /categoria?cat=...&club=...)
// tiene título genérico ("Categoría") y la lista de noticias vacía hasta
// que corre el JS. Estas páginas son los "índices" que Google vuelve a
// visitar a menudo para descubrir noticias nuevas de cada competición y
// de cada club, así que para bots conocidos se sirven ya con título,
// descripción, canonical, encabezado y los enlaces reales a las noticias
// (el mismo contenido que luego pinta el cliente). Lectores reales: HTML
// idéntico al de siempre. Si la API falla o no hay noticias, sin tocar.
// ============================================================
const CATEGORIAS_ETIQUETA_WORKER = {
  hypermotion: "LaLiga Hypermotion",
  primera_federacion: "Primera Federación",
  segunda_federacion: "Segunda Federación",
  tercera_federacion: "Tercera Federación",
  copa_del_rey: "Copa del Rey",
  copa_federacion: "Copa Federación",
  general: "General",
  amistoso: "Amistoso",
  arbitraje: "Arbitraje",
  jurisdiccion: "Jurisdicción deportiva",
};

function etiquetaCategoriaWorker(cat) {
  if (CATEGORIAS_ETIQUETA_WORKER[cat]) return CATEGORIAS_ETIQUETA_WORKER[cat];
  // Categoría sin etiqueta propia: nunca se enseña el identificador técnico
  // con guiones bajos ("otra_categoria" -> "Otra categoria").
  const texto = String(cat || "").replace(/_/g, " ").trim();
  return texto ? texto.charAt(0).toUpperCase() + texto.slice(1) : texto;
}

// "2026-11-07 10:00:00" -> "7 de noviembre de 2026" (hora de Madrid). Si no se
// puede interpretar, se devuelve el texto tal cual.
function fechaLegibleSeo(valor) {
  const iso = aFechaIsoSeo(valor);
  if (!iso) return valor ? String(valor).slice(0, 10) : "";
  try {
    return new Intl.DateTimeFormat("es-ES", { timeZone: "Europe/Madrid", day: "numeric", month: "long", year: "numeric" }).format(new Date(iso));
  } catch { return iso.slice(0, 10); }
}

const _cacheCategoriaBot = new Map();

// Noticias por página en /categoria. Debe coincidir con CATEGORIA_POR_PAGINA de categoria.html.
const CATEGORIA_POR_PAGINA = 40;
const CATEGORIA_MAX_PAGINA = 100;
function paginaDeUrl(url) {
  const n = parseInt(url.searchParams.get("pagina") || "1", 10);
  return Number.isInteger(n) && n > 1 ? Math.min(n, CATEGORIA_MAX_PAGINA) : 1;
}

// Título y descripción de una categoría o club. MISMO texto en categoria.html (seoTextosCategoria): si el
// navegador y el servidor dijeran cosas distintas, Google vería señales contradictorias.
const SEO_CATEGORIAS_COMPETICION = new Set(["hypermotion", "primera_federacion", "segunda_federacion", "tercera_federacion", "copa_del_rey", "copa_federacion"]);
function seoTextosCategoria(cat, club, etiqueta, pagina) {
  const marca = SEO_NOMBRE_SITIO;
  const sufijo = pagina > 1 ? ` · Página ${pagina}` : "";
  const nombre = club || etiqueta;
  const deCompeticion = !!club || SEO_CATEGORIAS_COMPETICION.has(cat);
  const candidatos = [
    ...(deCompeticion ? [`${nombre}: noticias, crónicas y resultados${sufijo} — ${marca}`] : []),
    `${nombre}: últimas noticias${sufijo} — ${marca}`,
  ];
  const titulo = candidatos.find((t) => t.length <= 68) || `${nombre}${sufijo} — ${marca}`;
  const descripcion = (club
    ? `Toda la actualidad del ${club}: noticias, previas, crónicas, resultados, próximos partidos y plantilla.`
    : deCompeticion
      ? `Actualidad de ${etiqueta}: noticias, previas y crónicas de cada jornada, resultados y clasificación en ${marca}.`
      : `Últimas noticias de ${etiqueta} en el fútbol no profesional español, en ${marca}.`) + (pagina > 1 ? ` Página ${pagina}.` : "");
  return { titulo, descripcion };
}

// Devuelve las noticias de esa página, con dos marcas: "haySiguiente" y "fallo" (la API no respondió).
// Distinguir el fallo de «no hay noticias» evita mandar un noindex por una caída puntual.
async function obtenerNoticiasCategoriaParaBot(cat, club, pagina = 1) {
  const conFallo = (previo) => previo ? previo.articulos : Object.assign([], { fallo: true });
  const clave = (club ? `club:${club}` : `cat:${cat}`) + `|${pagina}`;
  const ahora = Date.now();
  const previo = _cacheCategoriaBot.get(clave);
  if (previo && ahora - previo.t < 60000) return previo.articulos;
  const consulta = club
    ? `club=${encodeURIComponent(club)}`
    : `categoria=${encodeURIComponent(cat)}`;
  const controlador = new AbortController();
  const timeoutId = setTimeout(() => controlador.abort(), 3000);
  try {
    const resp = await fetch(`https://api.elotrofutbol.eu/api/articles?${consulta}&limit=${CATEGORIA_POR_PAGINA + 1}${pagina > 1 ? `&offset=${(pagina - 1) * CATEGORIA_POR_PAGINA}` : ""}`, {
      signal: controlador.signal,
      headers: { "Accept": "application/json" },
    });
    if (!resp.ok) return conFallo(previo);
    const data = await resp.json().catch(() => null);
    if (!data || !Array.isArray(data.articles)) return conFallo(previo);
    const todas = data.articles.filter((a) => a && a.slug && a.titulo);
    const articulos = Object.assign(todas.slice(0, CATEGORIA_POR_PAGINA), { haySiguiente: data.articles.length > CATEGORIA_POR_PAGINA });
    if (articulos.length) {
      if (_cacheCategoriaBot.size >= 60) _cacheCategoriaBot.clear();
      _cacheCategoriaBot.set(clave, { t: ahora, articulos });
    }
    return articulos.length ? articulos : (previo ? previo.articulos : []);
  } catch {
    return conFallo(previo);
  } finally {
    clearTimeout(timeoutId);
  }
}

// Igual que slugEtiqueta() de worker/src/etiquetas.js (para /rss/club/<slug>.xml).
function slugRssWorker(texto) {
  return String(texto == null ? "" : texto).normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60).replace(/-+$/, "");
}

function inyectarCategoriaParaBot(html, cat, club, articulos, pagina = 1) {
  if (!articulos.length) return html;
  const etiqueta = etiquetaCategoriaWorker(cat);
  const titulo = club || etiqueta;
  const { titulo: tituloCompleto, descripcion } = seoTextosCategoria(cat, club, etiqueta, pagina);
  // Misma URL que fija categoria.html en el navegador. Cada página es canónica de sí misma.
  const urlPagina = (n) => seoUrlAbsolutaWorker(`/categoria?cat=${encodeURIComponent(cat)}${club ? `&club=${encodeURIComponent(club)}` : ""}${n > 1 ? `&pagina=${n}` : ""}`);
  const canonica = urlPagina(pagina);
  // Enlaces reales a las demás páginas: sin ellos, las noticias antiguas solo se descubrían por el sitemap.
  const paginacion = [
    pagina > 1 ? `<a rel="prev" href="${escapeHtmlSeo(urlPagina(pagina - 1))}">Noticias más recientes</a>` : "",
    articulos.haySiguiente && pagina < CATEGORIA_MAX_PAGINA ? `<a rel="next" href="${escapeHtmlSeo(urlPagina(pagina + 1))}">Noticias anteriores</a>` : "",
  ].filter(Boolean).join(" · ");

  const lista = `<nav aria-label="Noticias de ${escapeHtmlSeo(titulo)}"><ul class="lista-ultimas-bot">\n${articulos.map((a) => {
    const href = seoUrlAbsolutaWorker(urlNoticiaWorker(a.categoria, a.slug));
    const fechaIso = aFechaIsoSeo(a.fecha_publicacion);
    const resumen = resumirTextoSeo(String(a.subtitulo || a.contenido || "").replace(/<[^>]+>/g, " "), 160);
    return `<li><a href="${escapeHtmlSeo(href)}">${escapeHtmlSeo(a.titulo)}</a>`
      + (fechaIso ? ` <time datetime="${fechaIso}">${escapeHtmlSeo(fechaLegibleSeo(fechaIso))}</time>` : "")
      + (resumen ? `<p>${escapeHtmlSeo(resumen)}</p>` : "")
      + `</li>`;
  }).join("\n")}\n</ul></nav>${paginacion ? `<nav aria-label="Paginación"><p>${paginacion}</p></nav>` : ""}`;

  // JSON-LD: CollectionPage + ItemList con las noticias listadas, y miga de
  // pan Inicio > Categoría (> Club). Ayuda a Google a entender la página
  // como índice temático y a mostrar la ruta en los resultados.
  const jsonLdColeccion = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    "name": tituloCompleto,
    "description": descripcion,
    "url": canonica,
    "inLanguage": "es",
    "isPartOf": { "@type": "WebSite", "name": SEO_NOMBRE_SITIO, "url": SEO_DOMINIO_WORKER + "/" },
    "mainEntity": {
      "@type": "ItemList",
      "itemListElement": articulos.slice(0, 40).map((a, i) => ({
        "@type": "ListItem",
        "position": i + 1,
        "url": seoUrlAbsolutaWorker(urlNoticiaWorker(a.categoria, a.slug)),
        "name": a.titulo,
      })),
    },
  };
  const migasCat = [
    { "@type": "ListItem", "position": 1, "name": "Inicio", "item": seoUrlAbsolutaWorker("/") },
    { "@type": "ListItem", "position": 2, "name": etiqueta, "item": seoUrlAbsolutaWorker(`/categoria?cat=${encodeURIComponent(cat)}`) },
  ];
  if (club) migasCat.push({ "@type": "ListItem", "position": 3, "name": club });
  const jsonLdMigasCat = { "@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": migasCat };
  // "<" escapado para que un título con "</script>" no pueda cerrar el bloque.
  const ldSeguro = (o) => JSON.stringify(o).replace(/</g, "\\u003c");

  let salida = html;
  salida = salida.replace(/<title id="pageTitle">[\s\S]*?<\/title>/, () =>
    `<title id="pageTitle">${escapeHtmlSeo(tituloCompleto)}</title>\n<meta name="description" content="${escapeHtmlSeo(descripcion)}">\n<link rel="canonical" href="${escapeHtmlSeo(canonica)}">\n<meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1">\n<meta property="og:type" content="website">\n<meta property="og:site_name" content="${escapeHtmlSeo(SEO_NOMBRE_SITIO)}">\n<meta property="og:locale" content="es_ES">\n<meta property="og:title" content="${escapeHtmlSeo(tituloCompleto)}">\n<meta property="og:description" content="${escapeHtmlSeo(descripcion)}">\n<meta property="og:url" content="${escapeHtmlSeo(canonica)}">\n<meta name="twitter:title" content="${escapeHtmlSeo(tituloCompleto)}">\n<meta name="twitter:description" content="${escapeHtmlSeo(descripcion)}">\n<meta name="twitter:site" content="${SEO_TWITTER_SITE}">\n<script type="application/ld+json" id="seo-jsonld-coleccion">${ldSeguro(jsonLdColeccion)}</script>\n<script type="application/ld+json" id="seo-jsonld-breadcrumb">${ldSeguro(jsonLdMigasCat)}</script>`);
  // RSS propio de la categoría o del club (mismo slug que en la API: guiones, sin acentos).
  const rssBot = club
    ? `/rss/club/${slugRssWorker(club)}.xml`
    : `/rss/categoria/${String(cat).replace(/_/g, "-")}.xml`;
  salida = salida.replace("</head>", () => `<link rel="alternate" type="application/rss+xml" title="${escapeHtmlSeo(titulo)} — ${escapeHtmlSeo(SEO_NOMBRE_SITIO)}" href="${escapeHtmlSeo(seoUrlAbsolutaWorker(rssBot))}">\n</head>`);
  salida = salida.replace(/<h[12] class="section-title" id="tituloCategoria">Categoría<\/h[12]>/, () =>
    `<h1 class="section-title" id="tituloCategoria">${escapeHtmlSeo(titulo)}</h1>`);
  salida = salida.replace('<div class="grid-noticias" id="grid"></div>', () =>
    `<div class="grid-noticias" id="grid">${lista}</div>`);
  return salida;
}

// ============================================================
// AUTOR Y GALERÍA PREPINTADOS PARA BOTS
//
// autor.html y galeria.html pintan su contenido y su <head> por JS, así que
// WhatsApp/Telegram/X/Facebook (que no ejecutan JS) veían una tarjeta genérica
// y los buscadores/IA que no renderizan no veían nada. A los bots conocidos se
// les sirve el <head> y un cuerpo de lectura ya con los datos reales.
// ============================================================
async function obtenerJsonApiParaBot(ruta) {
  const controlador = new AbortController();
  const timeoutId = setTimeout(() => controlador.abort(), 3000);
  try {
    const resp = await fetch(`https://api.elotrofutbol.eu${ruta}`, {
      signal: controlador.signal,
      headers: { "Accept": "application/json" },
    });
    if (resp.status === 404) return { noExiste: true };
    if (!resp.ok) return null;
    return await resp.json().catch(() => null);
  } catch {
    return null;
  } finally {
    clearTimeout(timeoutId);
  }
}

function ldSeguroBot(objeto) {
  return JSON.stringify(objeto).replace(/</g, "\\u003c");
}

// Bloque de metadatos común (title + description + canonical + og + twitter).
function bloqueMetaPaginaBot({ titulo, descripcion, canonica, imagen, ancho, alto, tipoOg = "website", extra = "", robots = "index, follow, max-image-preview:large, max-snippet:-1" }) {
  const e = escapeHtmlSeo;
  return `<title id="pageTitle">${e(titulo)}</title>
<meta name="description" content="${e(descripcion)}">
<link rel="canonical" href="${e(canonica)}">
<meta name="robots" content="${e(robots)}">
<meta property="og:type" content="${tipoOg}">
<meta property="og:site_name" content="${e(SEO_NOMBRE_SITIO)}">
<meta property="og:locale" content="es_ES">
<meta property="og:title" content="${e(titulo)}">
<meta property="og:description" content="${e(descripcion)}">
<meta property="og:url" content="${e(canonica)}">
<meta property="og:image" content="${e(imagen)}">
${ancho ? `<meta property="og:image:width" content="${ancho}">\n<meta property="og:image:height" content="${alto}">` : ""}
<meta property="og:image:alt" content="${e(titulo)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:site" content="${SEO_TWITTER_SITE}">
<meta name="twitter:title" content="${e(titulo)}">
<meta name="twitter:description" content="${e(descripcion)}">
<meta name="twitter:image" content="${e(imagen)}">
${extra}`;
}

// Quita las etiquetas de imagen genéricas de la plantilla para no duplicarlas.
function quitarMetaImagenGenerica(html) {
  return html
    .replace(/<meta property="og:image" content="[^"]*">\r?\n?/g, "")
    .replace(/<meta name="twitter:image" content="[^"]*">\r?\n?/g, "")
    .replace(/<meta name="twitter:card" content="[^"]*">\r?\n?/g, "");
}

function inyectarAutorParaBot(html, id, autor, articulos) {
  const nombre = String(autor.nombre || "").trim();
  if (!nombre) return html;
  const e = escapeHtmlSeo;
  const titulo = `${nombre} — ${SEO_NOMBRE_SITIO}`;
  const equipos = Array.isArray(autor.equipo) ? autor.equipo : (autor.equipo ? [autor.equipo] : []);
  const bio = String(autor.bio || "").trim();
  const descripcion = resumirTextoSeo(bio, 160)
    || `Perfil de ${nombre}${equipos.length ? `, redactor de ${equipos.join(" y ")}` : ", autor"} en ${SEO_NOMBRE_SITIO}.`;
  const canonica = seoUrlAbsolutaWorker(`/autor?id=${encodeURIComponent(id)}`);
  const avatar = autor.avatar_url ? seoUrlAbsolutaWorker(autor.avatar_url) : "";
  const img = avatar ? seoImagenSocialWorker(avatar, 1200, 630, autor.avatar_foco) : { url: "", ancho: 0, alto: 0 };
  const imagen = img.url || avatar || seoUrlAbsolutaWorker("img/og-default.png");
  const ancho = img.ancho || (avatar ? 0 : 1200);
  const alto = img.alto || (avatar ? 0 : 630);

  const sameAs = Object.values(autor.redes || {})
    .filter((u) => typeof u === "string" && /^https?:\/\//i.test(u))
    .slice(0, 8);
  const jsonLdPerfil = {
    "@context": "https://schema.org",
    "@type": "ProfilePage",
    "url": canonica,
    "name": titulo,
    "inLanguage": "es",
    "isPartOf": { "@type": "WebSite", "@id": SEO_DOMINIO_WORKER + "/#sitio" },
    "mainEntity": {
      "@type": "Person",
      "@id": canonica + "#persona",
      "name": nombre,
      "description": bio || undefined,
      "image": avatar || undefined,
      "jobTitle": "Redactor",
      "worksFor": { "@type": "Organization", "@id": SEO_DOMINIO_WORKER + "/#organizacion", "name": SEO_NOMBRE_SITIO },
      "sameAs": sameAs.length ? sameAs : undefined,
    },
  };
  const jsonLdMigas = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    "itemListElement": [
      { "@type": "ListItem", "position": 1, "name": "Inicio", "item": seoUrlAbsolutaWorker("/") },
      { "@type": "ListItem", "position": 2, "name": nombre },
    ],
  };
  const rssAutor = `<link rel="alternate" type="application/rss+xml" title="${e(nombre)} — ${e(SEO_NOMBRE_SITIO)}" href="${e(seoUrlAbsolutaWorker(`/rss/autor/${encodeURIComponent(id)}.xml`))}">\n`;
  const extra = rssAutor + `<script type="application/ld+json" id="seo-jsonld-perfil">${ldSeguroBot(jsonLdPerfil)}</script>\n<script type="application/ld+json" id="seo-jsonld-breadcrumb">${ldSeguroBot(jsonLdMigas)}</script>`;

  const lista = (articulos || []).filter((a) => a && a.slug && a.titulo).slice(0, 30).map((a) =>
    `<li><a href="${e(seoUrlAbsolutaWorker(urlNoticiaWorker(a.categoria, a.slug)))}">${e(a.titulo)}</a></li>`).join("\n");
  const cuerpo = `<article class="perfil-autor-cabecera"><h1>${e(nombre)}</h1>`
    + (equipos.length ? `<p>${e(equipos.join(" · "))}</p>` : "")
    + (bio ? `<p>${e(bio)}</p>` : "")
    + `</article>`
    + (lista ? `<nav aria-label="Noticias de ${e(nombre)}"><h2>Sus últimas noticias</h2><ul class="lista-ultimas-bot">\n${lista}\n</ul></nav>` : "");

  let salida = quitarMetaImagenGenerica(html);
  salida = salida.replace(/<title id="pageTitle">[\s\S]*?<\/title>/, () =>
    bloqueMetaPaginaBot({ titulo, descripcion, canonica, imagen, ancho, alto, tipoOg: "profile", extra }));
  // El perfil se inyecta entre #perfilAutor y #destacadosAutorWrap, sea cual sea el esqueleto de carga
  // (antes se buscaba un "Cargando..." que la plantilla dejó de tener y los bots veían el perfil vacío).
  salida = salida.replace(/(<div id="perfilAutor">)[\s\S]*?(<\/div>\s*<div id="destacadosAutorWrap")/, (_m, ab, ce) => `${ab}\n${cuerpo}\n${ce}`);
  return salida;
}

function inyectarEtiquetaParaBot(html, etiqueta, indexable, articulos) {
  const nombre = String(etiqueta.nombre || "").trim();
  if (!nombre) return html;
  const e = escapeHtmlSeo;
  const total = Number(etiqueta.total) || 0;
  const titulo = `${nombre}: noticias y crónicas — ${SEO_NOMBRE_SITIO}`;
  const descripcion = `Todas las noticias de ${SEO_NOMBRE_SITIO} sobre ${nombre} (${total} ${total === 1 ? "noticia" : "noticias"}).`;
  const canonica = seoUrlAbsolutaWorker(`/etiqueta/${encodeURIComponent(etiqueta.slug)}`);
  const lista = (articulos || []).filter((a) => a && a.slug && a.titulo).slice(0, 30);
  const jsonLdColeccion = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    "url": canonica,
    "name": titulo,
    "inLanguage": "es",
    "isPartOf": { "@type": "WebSite", "@id": SEO_DOMINIO_WORKER + "/#sitio" },
    "mainEntity": {
      "@type": "ItemList",
      "numberOfItems": total,
      "itemListElement": lista.map((a, i) => ({ "@type": "ListItem", "position": i + 1, "url": seoUrlAbsolutaWorker(urlNoticiaWorker(a.categoria, a.slug)), "name": a.titulo })),
    },
  };
  const jsonLdMigas = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    "itemListElement": [
      { "@type": "ListItem", "position": 1, "name": "Inicio", "item": seoUrlAbsolutaWorker("/") },
      { "@type": "ListItem", "position": 2, "name": `#${nombre}` },
    ],
  };
  const extra = `<script type="application/ld+json" id="seo-jsonld-coleccion">${ldSeguroBot(jsonLdColeccion)}</script>\n<script type="application/ld+json" id="seo-jsonld-breadcrumb">${ldSeguroBot(jsonLdMigas)}</script>\n<link rel="alternate" type="application/rss+xml" title="${e(nombre)} — ${e(SEO_NOMBRE_SITIO)}" href="${e(seoUrlAbsolutaWorker(`/rss/etiqueta/${etiqueta.slug}.xml`))}">`;
  const items = lista.map((a) => `<li><a href="${e(seoUrlAbsolutaWorker(urlNoticiaWorker(a.categoria, a.slug)))}">${e(a.titulo)}</a></li>`).join("\n");
  const cuerpo = `<section class="et-cabecera"><h1>#${e(nombre)}</h1><p>${total} ${total === 1 ? "noticia" : "noticias"}</p></section>`
    + (items ? `<nav aria-label="Noticias de ${e(nombre)}"><ul class="lista-ultimas-bot">\n${items}\n</ul></nav>` : "");
  let salida = quitarMetaImagenGenerica(html);
  salida = salida.replace(/<title id="pageTitle">[\s\S]*?<\/title>/, () =>
    bloqueMetaPaginaBot({ titulo, descripcion, canonica, imagen: seoUrlAbsolutaWorker("img/og-default.png"), ancho: 1200, alto: 630, extra }));
  // Con menos de 2 noticias la página no se indexa (casi duplicada de esa noticia).
  if (!indexable) salida = salida.replace(/<meta name="robots" content="[^"]*">/, '<meta name="robots" content="noindex, follow">');
  salida = salida.replace('<div class="estado-info"><div class="spinner"></div><p>Cargando...</p></div>', () => cuerpo);
  return salida;
}

// ---------- Comunicados oficiales: HTML real para bots (listado y detalle) ----------
// El texto es plano: se escapa siempre y los párrafos se separan por línea en blanco.
const COMUNICADO_TIPOS_BOT = { comunicado: "Comunicado", aviso: "Aviso", rectificacion: "Rectificación", novedad: "Novedad" };
// Negrita y cursiva de los comunicados (***x***, **x**, *x*): en la tarjeta del enlace, la descripción y el texto para
// rastreadores se quitan las marcas, para que no salgan asteriscos sueltos en X, WhatsApp, Facebook, etc.
const COMUNICADO_RE_FORMATO = /\*\*\*([^\s*](?:[^*]*?[^\s*])?)\*\*\*|\*\*([^\s*](?:[^*]*?[^\s*])?)\*\*|\*([^\s*](?:[^*]*?[^\s*])?)\*/g;
function comunicadoSinFormato(t) {
  return String(t ?? "").replace(COMUNICADO_RE_FORMATO, (_m, a, b, c) => a || b || c);
}
const COMUNICADO_RAIZ_CARGANDO = /(<div id="cmRoot"[^>]*>)[\s\S]*?(<\/div>\s*<\/main>)/;
// Imagen de la tarjeta del enlace (1200x630) propia de los comunicados, una por tipo.
// Ya no se reutiliza la imagen genérica del sitio: así el enlace de un comunicado se reconoce
// a simple vista en X, WhatsApp, Telegram, Facebook, etc.
const COMUNICADO_IMG_OG = {
  comunicado: "img/og-comunicado-comunicado.png?v=c85869d8",
  aviso: "img/og-comunicado-aviso.png?v=5766c91d",
  rectificacion: "img/og-comunicado-rectificacion.png?v=2acfb75b",
  novedad: "img/og-comunicado-novedad.png?v=78611ac0",
};
// comunicados.html lleva ya metaetiquetas sociales de respaldo (para rastreadores que no estén en
// la lista de bots): al inyectar las reales se quitan todas para no duplicar ninguna.
function quitarMetaSocialComunicados(html) {
  return html.replace(/<meta\s+(?:property|name)="(?:og:[^"]*|twitter:[^"]*|description)"[^>]*>\s*/gi, "");
}

function inyectarComunicadosListadoParaBot(html, items, varianteSocial = null) {
  const e = escapeHtmlSeo;
  const lista = (items || []).filter((c) => c && c.slug && c.titulo);
  const canonica = seoUrlAbsolutaWorker("/comunicados");
  const titulo = `Comunicados oficiales — ${SEO_NOMBRE_SITIO}`;
  const descripcion = `Comunicados, avisos, rectificaciones y novedades oficiales de ${SEO_NOMBRE_SITIO}.`;
  const jsonLd = {
    "@context": "https://schema.org", "@type": "CollectionPage", "url": canonica, "name": titulo, "inLanguage": "es",
    "isPartOf": { "@type": "WebSite", "@id": SEO_DOMINIO_WORKER + "/#sitio" },
    "mainEntity": { "@type": "ItemList", "numberOfItems": lista.length,
      "itemListElement": lista.map((c, i) => ({ "@type": "ListItem", "position": i + 1, "url": seoUrlAbsolutaWorker(`/comunicados/${encodeURIComponent(c.slug)}`), "name": c.titulo })) },
  };
  const migas = { "@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
    { "@type": "ListItem", "position": 1, "name": "Inicio", "item": seoUrlAbsolutaWorker("/") },
    { "@type": "ListItem", "position": 2, "name": "Comunicados" } ] };
  const extra = `<script type="application/ld+json" id="seo-jsonld-coleccion">${ldSeguroBot(jsonLd)}</script>\n<script type="application/ld+json" id="seo-jsonld-breadcrumb">${ldSeguroBot(migas)}</script>`;
  const items_html = lista.map((c) => `<li><a href="${e(seoUrlAbsolutaWorker(`/comunicados/${encodeURIComponent(c.slug)}`))}">${e(c.titulo)}</a>${c.resumen ? ` — ${e(comunicadoSinFormato(c.resumen))}` : ""}</li>`).join("\n");
  const cuerpo = `<header class="cm-hero"><h1>Comunicados oficiales</h1></header>` + (items_html ? `<ul class="lista-ultimas-bot">\n${items_html}\n</ul>` : `<p>Todavía no hay comunicados.</p>`);
  let salida = quitarMetaSocialComunicados(html);
  salida = salida.replace(/<title id="pageTitle">[\s\S]*?<\/title>/, () =>
    bloqueMetaPaginaBot({ titulo, descripcion, canonica: conVarianteSocial(canonica, varianteSocial), imagen: seoUrlAbsolutaWorker(COMUNICADO_IMG_OG.comunicado), ancho: 1200, alto: 630, extra }));
  return salida.replace(COMUNICADO_RAIZ_CARGANDO, (_m, a, b) => `${a}${cuerpo}${b}`);
}

function inyectarComunicadoParaBot(html, c, varianteSocial = null) {
  if (!c || !c.slug || !c.titulo) return html;
  const e = escapeHtmlSeo;
  const canonica = seoUrlAbsolutaWorker(`/comunicados/${encodeURIComponent(c.slug)}`);
  const titulo = `${c.titulo} — Comunicados de ${SEO_NOMBRE_SITIO}`;
  const descripcion = resumirTextoSeo(comunicadoSinFormato(c.resumen || c.contenido || "").replace(/(^|\n)[ \t]*[-•][ \t]+/g, "$1"), 160) || `Comunicado oficial de ${SEO_NOMBRE_SITIO}.`;
  const jsonLd = {
    "@context": "https://schema.org", "@type": "NewsArticle", "headline": String(c.titulo).slice(0, 110), "description": descripcion,
    "datePublished": c.fecha || undefined, "dateModified": (c.actualizado || c.fecha || undefined),
    "inLanguage": "es", "mainEntityOfPage": canonica,
    "author": { "@type": "Organization", "@id": SEO_DOMINIO_WORKER + "/#organizacion", "name": SEO_NOMBRE_SITIO },
    "publisher": { "@type": "Organization", "@id": SEO_DOMINIO_WORKER + "/#organizacion", "name": SEO_NOMBRE_SITIO },
  };
  const migas = { "@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
    { "@type": "ListItem", "position": 1, "name": "Inicio", "item": seoUrlAbsolutaWorker("/") },
    { "@type": "ListItem", "position": 2, "name": "Comunicados", "item": seoUrlAbsolutaWorker("/comunicados") },
    { "@type": "ListItem", "position": 3, "name": c.titulo } ] };
  const extra = `<script type="application/ld+json" id="seo-jsonld-comunicado">${ldSeguroBot(jsonLd)}</script>\n<script type="application/ld+json" id="seo-jsonld-breadcrumb">${ldSeguroBot(migas)}</script>`;
  const parrafos = String(c.contenido || "").split(/\n{2,}/).map((p) => p.trim()).filter(Boolean)
    .map((p) => `<p>${e(comunicadoSinFormato(p)).replace(/\n/g, "<br>")}</p>`).join("\n");
  const cuerpo = `<article class="cm-art"><p>${e(COMUNICADO_TIPOS_BOT[c.tipo] || "Comunicado")}${c.fecha ? ` · ${e(c.fecha)}` : ""}</p>`
    + `<h1>${e(c.titulo)}</h1>` + (c.resumen ? `<p>${e(comunicadoSinFormato(c.resumen))}</p>` : "") + parrafos
    + `<footer><strong>${e(c.firma || "Responsable")}</strong></footer></article>`;
  const imgCom = seoUrlAbsolutaWorker(COMUNICADO_IMG_OG[c.tipo] || COMUNICADO_IMG_OG.comunicado);
  const metaArticulo = (c.fecha ? `\n<meta property="article:published_time" content="${e(c.fecha)}">` : "")
    + (c.actualizado ? `\n<meta property="article:modified_time" content="${e(c.actualizado)}">` : "")
    + `\n<meta property="article:section" content="${e(COMUNICADO_TIPOS_BOT[c.tipo] || "Comunicado")}">`;
  let salida = quitarMetaSocialComunicados(html);
  salida = salida.replace(/<title id="pageTitle">[\s\S]*?<\/title>/, () =>
    bloqueMetaPaginaBot({ titulo, descripcion, canonica: conVarianteSocial(canonica, varianteSocial), imagen: imgCom, ancho: 1200, alto: 630, tipoOg: "article", extra: extra + metaArticulo }));
  return salida.replace(COMUNICADO_RAIZ_CARGANDO, (_m, a, b) => `${a}${cuerpo}${b}`);
}

function primeraFotoGaleriaConFoco(grupos) {
  for (const valor of Object.values(grupos || {})) {
    const lista = Array.isArray(valor) ? valor : (valor && Array.isArray(valor.fotos) ? valor.fotos : []);
    for (const f of lista) {
      const u = typeof f === "string" ? f : (f && (f.url || f.cloudinary_url || f.imagen_url || f.src || f.secure_url));
      if (typeof u === "string" && /^https?:\/\//i.test(u) && !/\.(mp4|webm|mov)(\?|$)/i.test(u)) {
        return { url: u, foco: f && typeof f === "object" ? (f.portada_foco || f.foco || "") : "" };
      }
    }
  }
  return { url: "", foco: "" };
}
// Primer VÍDEO público de la galería (para galerías que solo tienen vídeos: sin
// foto que enseñar, la tarjeta del enlace usa un fotograma del vídeo).
function primerVideoGaleria(grupos) {
  for (const valor of Object.values(grupos || {})) {
    const lista = Array.isArray(valor) ? valor : (valor && Array.isArray(valor.fotos) ? valor.fotos : []);
    for (const f of lista) {
      if (!f || typeof f !== "object") continue;
      const u = f.cloudinary_url || f.url || "";
      if (typeof u === "string" && /^https?:\/\//i.test(u) && (f.tipo === "video" || /\.(mp4|webm|mov)(\?|$)/i.test(u))) return u;
    }
  }
  return "";
}

function primeraFotoGaleria(grupos) {
  return primeraFotoGaleriaConFoco(grupos).url;
}

function inyectarGaleriaParaBot(html, slug, partido, grupos, portadaElegida) {
  const e = escapeHtmlSeo;
  const local = String(partido.equipo_local || "").trim();
  const visitante = String(partido.equipo_visitante || "").trim();
  if (!local || !visitante) return html;
  const tieneMarcador = partido.goles_local != null && partido.goles_visitante != null;
  const marcador = tieneMarcador ? `${partido.goles_local}-${partido.goles_visitante}` : "";
  const titulo = `Galería de contenido: ${local} ${marcador ? marcador + " " : ""}${visitante} — ${SEO_NOMBRE_SITIO}`;
  const fecha = aFechaIsoSeo(partido.fecha_partido);
  const fechaTxt = fecha ? new Date(fecha).toLocaleDateString("es-ES", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Madrid" }) : "";
  const competicion = partido.competicion ? etiquetaCategoriaWorker(partido.competicion) : "";
  const descripcion = resumirTextoSeo(
    `Fotos del partido ${local} - ${visitante}${marcador ? ` (${marcador})` : ""}${competicion ? `, ${competicion}` : ""}${partido.jornada ? `, jornada ${partido.jornada}` : ""}${fechaTxt ? `, ${fechaTxt}` : ""}. Galería organizada por equipo.`,
    160);
  const canonica = seoUrlAbsolutaWorker(`/galeria/${encodeURIComponent(slug)}`);
  // Imagen al compartir: la PORTADA que eligió quien hizo la galería; si no hay
  // (o no es una URL válida), la primera foto, como antes.
  const portadaOk = portadaElegida && typeof portadaElegida.url === "string" && /^https?:\/\//i.test(portadaElegida.url)
    && !/\.(mp4|webm|mov)(\?|$)/i.test(portadaElegida.url);
  const { url: foto, foco: focoFoto } = portadaOk
    ? { url: portadaElegida.url, foco: portadaElegida.foco || "" }
    : primeraFotoGaleriaConFoco(grupos);
  let img = foto ? seoImagenSocialWorker(foto, 1200, 630, focoFoto) : { url: "", ancho: 0, alto: 0 };
  // Galería solo de vídeos (sin ninguna foto pública): fotograma del primer vídeo en vez de la imagen genérica.
  let usaFotogramaVideo = false;
  if (!foto) {
    const poster = { url: "", ancho: 0, alto: 0 };
    if (poster.url) { img = poster; usaFotogramaVideo = true; }
  }
  const imagen = img.url || foto || seoUrlAbsolutaWorker("img/og-default.png");
  const ancho = img.ancho || (foto ? 0 : 1200);
  const alto = img.alto || (foto ? 0 : 630);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "ImageGallery",
    "name": titulo,
    "description": descripcion,
    "url": canonica,
    "inLanguage": "es",
    "image": (foto || usaFotogramaVideo) ? imagen : undefined,
    "isPartOf": { "@type": "WebSite", "@id": SEO_DOMINIO_WORKER + "/#sitio" },
    "about": {
      "@type": "SportsEvent",
      "name": `${local} - ${visitante}`,
      "startDate": fecha || undefined,
      "sport": "Fútbol",
    },
  };
  const jsonLdMigas = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    "itemListElement": [
      { "@type": "ListItem", "position": 1, "name": "Inicio", "item": seoUrlAbsolutaWorker("/") },
      { "@type": "ListItem", "position": 2, "name": "Galerías", "item": seoUrlAbsolutaWorker("/galerias") },
      { "@type": "ListItem", "position": 3, "name": `${local} - ${visitante}` },
    ],
  };
  const extra = `<script type="application/ld+json" id="seo-jsonld-galeria">${ldSeguroBot(jsonLd)}</script>\n<script type="application/ld+json" id="seo-jsonld-breadcrumb">${ldSeguroBot(jsonLdMigas)}</script>`;

  let salida = quitarMetaImagenGenerica(html);
  salida = salida.replace(/<meta name="description" content="[^"]*">\r?\n?/, "");
  salida = salida.replace(/<link rel="canonical"[^>]*>\r?\n?/, "");
  salida = salida.replace(/<title id="pageTitle">[\s\S]*?<\/title>/, () =>
    bloqueMetaPaginaBot({ titulo, descripcion, canonica, imagen, ancho, alto, extra }));
  // El <h1> oculto de galeria.html (id=seoH1) lleva los dos equipos para quien no ejecuta JS.
  salida = salida.replace(/(<h1 id="seoH1"[^>]*>)[\s\S]*?(<\/h1>)/, (m, ab, ce) => ab + escapeHtmlSeo(`Fotos del partido ${local} - ${visitante}`) + ce);
  return salida;
}

// ============================================================
// MINUTO A MINUTO: METADATOS REALES PARA BOTS Y REDES SOCIALES
//
// /minuto-a-minuto?id=N es una página que se pinta por JS: sin esto, al
// compartir el enlace en X, Facebook, Telegram o Bluesky salía siempre la
// tarjeta genérica de la plantilla ("Minuto a minuto — ELOTROFÚTBOLTV", sin
// partido). Aquí, solo para bots conocidos, se pide el partido a la API
// (?ligero=1: una sola fila, con caché corta en la API) y se reescriben
// título, descripción, canonical, og:* y twitter:*.
// ============================================================
// Datos normalizados del partido para el centro de partido (título, descripción,
// JSON-LD y texto para bots). null si faltan los equipos. OJO: mamSeoCentro() de
// public/minuto-a-minuto.html calcula lo mismo en el navegador; si no coinciden,
// el título que ve Googlebot (HTML del worker) y el que deja el JS al ejecutarse
// «bailarían». Cualquier cambio de texto va en los dos sitios.
function seoDatosCentroPartido(partido) {
  const local = String(partido.equipo_local || "").trim();
  const visitante = String(partido.equipo_visitante || "").trim();
  if (!local || !visitante) return null;
  const estado = String(partido.estado || "");
  const conGoles = partido.goles_local != null && partido.goles_visitante != null;
  const marcador = conGoles && (estado === "finalizado" || estado === "en_juego")
    ? `${partido.goles_local}-${partido.goles_visitante}` : "";
  const clave = String(partido.competicion || "");
  const grupoCrudo = partido.grupo ? String(partido.grupo).trim() : "";
  const grupo = grupoCrudo ? (/^grupo/i.test(grupoCrudo) ? grupoCrudo : `Grupo ${grupoCrudo}`) : "";
  const base = clave ? etiquetaCategoriaWorker(clave) : "";
  const jornadaCruda = partido.jornada_mostrar ?? partido.jornada;
  const jornadaTxt = jornadaCruda == null ? "" : String(jornadaCruda).trim();
  // Un partido anulado es un aplazado pendiente de reprogramar: la fecha guardada ya no vale.
  const aplazado = estado === "anulado";
  const f = aplazado ? null : seoPartesFecha(partido.fecha_partido);
  const mes = f ? SEO_MESES[parseInt(f.mo, 10) - 1] : "";
  return {
    local,
    visitante,
    estado,
    aplazado,
    marcador,
    claveCompeticion: clave,
    competicion: grupo ? `${base} ${grupo}`.trim() : base,
    jornada: clave !== "amistoso" && jornadaTxt && jornadaTxt !== "0" ? jornadaTxt : "",
    fechaTxt: f && mes ? `${parseInt(f.d, 10)} de ${mes}` : "",
    fechaCompletaTxt: f && mes ? `${parseInt(f.d, 10)} de ${mes} de ${f.y}` : "",
    fechaIso: f ? `${f.y}-${f.mo}-${f.d}` : "",
    hora: f && f.h && `${f.h}:${f.mi}` !== "00:00" ? `${f.h}:${f.mi}` : "",
    ubicacion: String(partido.ubicacion || partido.estadio || "").trim(),
    resultado: partido,
  };
}

// <title>: «Local 2-1 Visitante (final) — resultado y minuto a minuto — Marca». Se
// prueba de más a menos completo y se queda con el primero que cabe en ~66 caracteres.
function seoTituloCentroPartido(d, marca) {
  const MAX = 66;
  const cruce = d.marcador ? `${d.local} ${d.marcador} ${d.visitante}` : `${d.local} - ${d.visitante}`;
  let cabeza = cruce;
  let sufijos = [];
  if (d.estado === "en_juego") {
    cabeza = `EN DIRECTO: ${cruce}`;
    sufijos = ["minuto a minuto"];
  } else if (d.estado === "finalizado") {
    cabeza = `${cruce} (final)`;
    sufijos = ["resultado y minuto a minuto", "minuto a minuto"];
  } else if (d.aplazado) {
    cabeza = `${cruce} (aplazado)`;
  } else {
    sufijos = [...(d.fechaTxt ? [`${d.fechaTxt}, previa y directo`] : []), "previa y directo"];
  }
  const candidatos = [...sufijos.map((x) => `${cabeza} — ${x} — ${marca}`), `${cabeza} — ${marca}`, cabeza];
  return candidatos.find((c) => c.length <= MAX) || cabeza;
}

// <meta name="description">: empieza por el cruce (lo que Google resalta al buscarlo) y
// dice qué hay en la página según el estado del partido.
function seoDescripcionCentroPartido(d, maxLen = 160) {
  const cruce = d.marcador ? `${d.local} ${d.marcador} ${d.visitante}` : `${d.local} - ${d.visitante}`;
  const donde = [d.competicion, d.jornada ? `jornada ${d.jornada}` : ""].filter(Boolean).join(", ");
  const entreParentesis = donde ? ` (${donde})` : "";
  let t;
  if (d.estado === "en_juego") {
    t = `En directo: ${cruce}${entreParentesis}. Goles, tarjetas y cambios al minuto en ${SEO_NOMBRE_SITIO}.`;
  } else if (d.estado === "finalizado") {
    t = `Resultado final: ${cruce}${entreParentesis}${d.fechaCompletaTxt ? `, ${d.fechaCompletaTxt}` : ""}. Goles, tarjetas, cambios y resumen del partido minuto a minuto.`;
  } else if (d.aplazado) {
    t = `${cruce}${entreParentesis}: partido aplazado, pendiente de nueva fecha.`;
  } else {
    const cuando = d.fechaTxt ? `, el ${d.fechaTxt}${d.hora ? ` a las ${d.hora}` : ""}` : "";
    const lugar = d.ubicacion ? ` en ${d.ubicacion}` : "";
    t = `${cruce}${entreParentesis}${cuando}${lugar}. Sigue el partido en directo, minuto a minuto.`;
  }
  return resumirTextoSeo(t, maxLen);
}

// Contenido visible para quien no ejecuta JS (sustituye al esqueleto de carga de
// #mamContenido; en el navegador lo reemplaza el pintado real): resumen con los datos
// del partido, goles y expulsiones (mismo criterio que mamGoleadoresHTML) y enlaces.
function construirCentroPartidoParaBot(d, eventos) {
  const esc = escapeHtmlSeo;
  const enlace = (href, texto) => `<a href="${esc(seoUrlAbsolutaWorker(href))}">${esc(texto)}</a>`;
  const lista = Array.isArray(eventos) ? eventos.filter((e) => e && typeof e === "object") : [];
  const minuto = (e) => (e.minuto != null && e.minuto !== "" ? `${e.minuto}${e.minuto_extra ? `+${e.minuto_extra}` : ""}' ` : "");
  const equipoDe = (lado) => (lado === "local" ? d.local : lado === "visitante" ? d.visitante : "");
  const sufijoEquipo = (n) => (n ? ` (${esc(n)})` : "");

  const filas = [];
  if (d.marcador) filas.push(`<li>${d.estado === "en_juego" ? "Marcador en directo" : "Resultado final"}: ${esc(`${d.local} ${d.marcador} ${d.visitante}`)}</li>`);
  if (d.competicion) filas.push(`<li>Competición: ${esc(d.competicion)}${d.jornada ? ` · Jornada ${esc(d.jornada)}` : ""}</li>`);
  if (d.aplazado) filas.push("<li>Fecha: por confirmar (partido aplazado)</li>");
  else if (d.fechaCompletaTxt) filas.push(`<li>Fecha: <time datetime="${esc(d.fechaIso)}">${esc(d.fechaCompletaTxt)}</time>${d.hora ? ` · ${esc(d.hora)} h` : ""}</li>`);
  if (d.ubicacion) filas.push(`<li>Estadio: ${esc(d.ubicacion)}</li>`);

  const goles = lista.filter((e) => e.tipo === "gol" || e.tipo === "gol_pp").slice(0, 30).map((e) => {
    const lado = e.tipo === "gol_pp" ? (e.equipo === "local" ? "visitante" : "local") : e.equipo;
    const marca = e.tipo === "gol_pp" ? " (p.p.)" : (e.es_penalti ? " (pen.)" : "");
    return `<li>${esc(minuto(e))}${esc(e.jugador || "Gol")}${marca}${sufijoEquipo(equipoDe(lado))}</li>`;
  });
  const rojas = lista.filter((e) => e.tipo === "roja" || e.tipo === "doble_amarilla").slice(0, 20).map((e) =>
    `<li>${esc(minuto(e))}${esc(e.jugador || "Expulsión")}${sufijoEquipo(equipoDe(e.equipo))}</li>`);

  const enlaces = [enlace("/calendario", "Calendario y resultados"), enlace("/clasificacion", "Clasificación")];
  if (d.claveCompeticion && d.claveCompeticion !== "amistoso") {
    enlaces.push(enlace(`/categoria?cat=${encodeURIComponent(d.claveCompeticion)}`, `Noticias de ${d.competicion || etiquetaCategoriaWorker(d.claveCompeticion)}`));
  }
  return `<article class="mam-seo-bot">
<h2>${esc(`${d.local} - ${d.visitante}`)}</h2>
<p>${esc(seoDescripcionCentroPartido(d, 400))}</p>
<ul>${filas.join("")}</ul>
${goles.length ? `<h3>Goles</h3><ul>${goles.join("")}</ul>` : ""}
${rojas.length ? `<h3>Tarjetas rojas</h3><ul>${rojas.join("")}</ul>` : ""}
<p>${enlaces.join(" · ")}</p>
</article>`;
}

// Minuto a minuto como LiveBlogPosting (el formato de «En directo» de Google). Solo con el partido en
// juego o terminado y con eventos fechados: cada actualización lleva la hora REAL a la que se publicó
// (created_at), nunca una estimada.
const TEXTOS_EVENTO_DIRECTO = {
  gol: "Gol", gol_pp: "Gol en propia puerta", gol_var: "Gol anulado", amarilla: "Tarjeta amarilla",
  doble_amarilla: "Doble amarilla y expulsión", roja: "Tarjeta roja", tarjeta_anulada: "Tarjeta anulada", cambio: "Cambio",
  penalti_fallado: "Penalti fallado", var: "Revisión de vídeo", inicio_partido: "Comienza el partido", descanso: "Descanso",
  fin_descanso: "Comienza la segunda parte", fin_partido: "Final del partido", penalti_marcado: "Penalti marcado en la tanda",
  penalti_fallado_tanda: "Penalti fallado en la tanda", otro: "Incidencia", nota: "Apunte",
};
function construirLiveBlogJsonLd(d, canonica, titulo, descripcion, eventos) {
  if (d.estado !== "en_juego" && d.estado !== "finalizado") return null;
  const lista = (Array.isArray(eventos) ? eventos : []).filter((e) => e && TEXTOS_EVENTO_DIRECTO[e.tipo] && aFechaIsoSeo(e.created_at));
  if (lista.length < 2) return null;
  const fechas = lista.map((e) => aFechaIsoSeo(e.created_at)).sort();
  const enTanda = (e) => e.tipo === "penalti_marcado" || e.tipo === "penalti_fallado_tanda";
  const updates = lista.slice(-100).map((e) => {
    const min = e.minuto == null || enTanda(e) ? "" : `${e.minuto}${e.minuto_extra ? `+${e.minuto_extra}` : ""}' `;
    const equipo = e.equipo === "local" ? d.local : e.equipo === "visitante" ? d.visitante : "";
    const texto = `${min}${TEXTOS_EVENTO_DIRECTO[e.tipo]}${e.jugador ? `: ${e.jugador}` : ""}${equipo ? ` (${equipo})` : ""}`;
    return { "@type": "BlogPosting", "headline": texto, "articleBody": texto, "datePublished": aFechaIsoSeo(e.created_at) };
  });
  const organizacion = { "@type": "Organization", "@id": `${SEO_DOMINIO_WORKER}/#organizacion`, "name": SEO_NOMBRE_SITIO };
  const fin = lista.find((e) => e.tipo === "fin_partido");
  return {
    "@context": "https://schema.org",
    "@type": "LiveBlogPosting",
    "@id": `${canonica}#directo`,
    "url": canonica,
    "mainEntityOfPage": canonica,
    "headline": titulo,
    "description": descripcion,
    "inLanguage": "es",
    "image": [seoUrlAbsolutaWorker("img/og-default.png")],
    "datePublished": fechas[0],
    "dateModified": fechas[fechas.length - 1],
    "coverageStartTime": fechas[0],
    "coverageEndTime": d.estado === "finalizado" ? aFechaIsoSeo(fin ? fin.created_at : "") || fechas[fechas.length - 1] : undefined,
    "author": organizacion,
    "publisher": { ...organizacion, "logo": { "@type": "ImageObject", "url": seoUrlAbsolutaWorker("img/logo.png") } },
    "about": { "@type": "SportsEvent", "name": `${d.local} - ${d.visitante}` },
    "liveBlogUpdate": updates,
  };
}

function inyectarMinutoAMinutoParaBot(html, id, partido, eventos = []) {
  const d = seoDatosCentroPartido(partido);
  if (!d) return html;
  if (!/<title id="pageTitle">/.test(html)) return html;
  const titulo = seoTituloCentroPartido(d, SEO_NOMBRE_SITIO);
  const descripcion = seoDescripcionCentroPartido(d);
  const canonica = seoUrlAbsolutaWorker(`/minuto-a-minuto?id=${encodeURIComponent(id)}`);
  const imagen = seoUrlAbsolutaWorker("img/og-default.png");
  const nombreCruce = `${d.local} - ${d.visitante}`;
  // Un partido que terminó sin que la redacción lo cubriera no tiene nada que indexar
  // (sin goles ni eventos): se sirve noindex, follow. Lo mismo hace el sitemap de partidos.
  const sinCubrir = Number(partido.finalizado_no_cubierto) === 1;

  const eventoSchema = seoSportsEventJsonLd(d, canonica, seoUrlAbsolutaWorker);
  const sportsEvent = {
    ...eventoSchema,
    description: [d.marcador ? `${d.estado === "en_juego" ? "Marcador en directo" : "Resultado final"}: ${d.marcador}` : "", d.competicion, d.jornada ? `jornada ${d.jornada}` : ""].filter(Boolean).join(", ") || eventoSchema.description,
    // Un partido «anulado» es un aplazado pendiente de nueva fecha, no una cancelación.
    eventStatus: d.aplazado ? "https://schema.org/EventPostponed" : eventoSchema.eventStatus,
  };
  const pagina = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    "@id": `${canonica}#pagina`,
    "url": canonica,
    "name": titulo,
    "description": descripcion,
    "inLanguage": "es",
    "isPartOf": { "@id": `${SEO_DOMINIO_WORKER}/#sitio` },
    "publisher": { "@id": `${SEO_DOMINIO_WORKER}/#organizacion` },
    "about": { "@type": "SportsEvent", "name": nombreCruce },
  };
  const migas = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    "itemListElement": [
      { "@type": "ListItem", "position": 1, "name": "Inicio", "item": seoUrlAbsolutaWorker("/") },
      { "@type": "ListItem", "position": 2, "name": "Calendario", "item": seoUrlAbsolutaWorker("/calendario") },
      { "@type": "ListItem", "position": 3, "name": nombreCruce },
    ],
  };
  const directo = sinCubrir ? null : construirLiveBlogJsonLd(d, canonica, titulo, descripcion, eventos);
  // Mismos id que usa seo.js en el navegador: al ejecutarse el JS se sustituyen, no se duplican.
  const ld = (idScript, objeto) => `<script type="application/ld+json" id="${idScript}">${ldSeguroBot(objeto)}</script>`;
  const extra = [ld("seo-jsonld-pagina", pagina), ld("seo-jsonld-sportsevent", sportsEvent), ld("seo-jsonld-breadcrumb", migas), ...(directo ? [ld("seo-jsonld-directo", directo)] : [])].join("\n");

  let salida = quitarMetaImagenGenerica(html);
  // La plantilla repite og:title/og:description/og:url/twitter:title/twitter:description
  // con el texto genérico: se quitan para no duplicarlos con los del bloque nuevo.
  salida = salida
    .replace(/<meta property="og:(title|description|url|type|site_name|locale|image:width|image:height|image:alt)" content="[^"]*">\r?\n?/g, "")
    .replace(/<meta name="twitter:(title|description|site)" content="[^"]*">\r?\n?/g, "");
  salida = salida.replace(/<meta name="description" content="[^"]*">\r?\n?/, "");
  // El bloque nuevo lleva su propio robots (antes quedaban dos etiquetas robots) y el
  // JSON-LD genérico de la plantilla (WebPage sin partido) se sustituye por el del partido.
  salida = salida.replace(/<meta name="robots" content="[^"]*">\r?\n?/, "");
  salida = salida.replace(/<script type="application\/ld\+json" id="seo-jsonld-pagina">[\s\S]*?<\/script>\r?\n?/, "");
  salida = salida.replace(/<link rel="canonical"[^>]*>\r?\n?/, "");
  salida = salida.replace(/<title id="pageTitle">[\s\S]*?<\/title>/, () =>
    bloqueMetaPaginaBot({
      titulo, descripcion, canonica, imagen, ancho: 1200, alto: 630, extra,
      robots: sinCubrir ? "noindex, follow" : "index, follow, max-image-preview:large, max-snippet:-1",
    }));
  // El <h1> oculto de minuto-a-minuto.html (id=seoH1) lleva los dos equipos para quien no ejecuta JS.
  salida = salida.replace(/(<h1 id="seoH1"[^>]*>)[\s\S]*?(<\/h1>)/, (m, ab, ce) => ab + escapeHtmlSeo(`Centro de partido: ${nombreCruce}`) + ce);
  // Resumen con datos reales en lugar del esqueleto «Cargando partido».
  const conEventos = d.estado === "en_juego" || d.estado === "finalizado" ? eventos : [];
  salida = salida.replace(/<!--mam-skel-->[\s\S]*?<!--\/mam-skel-->/, () => construirCentroPartidoParaBot(d, conEventos));
  return salida;
}

// ============================================================
// FICHAS DE JUGADOR Y PLANTILLAS: METADATOS REALES PARA BOTS
//
// /jugador?c=...&e=...&f=... y /plantilla?c=...&club=... se pintan por JS. Aquí, solo para
// bots conocidos, se reescriben título, descripción, canonical, og:* y twitter:*, y se deja
// un resumen con enlaces a las fichas. Única fuente: los ficheros de Flashscore que se
// publican con la web (/data/estadisticas y /data/jugadores).
// ============================================================
const COMPETICIONES_STATS_BOT = {
  hypermotion: "LaLiga Hypermotion",
  primera_federacion: "Primera Federación",
  segunda_federacion: "Segunda Federación",
};

function quitarMetaPaginaParaBot(html) {
  return quitarMetaImagenGenerica(html)
    .replace(/<meta property="og:(title|description|url|type|site_name|locale|image:width|image:height|image:alt)" content="[^"]*">\r?\n?/g, "")
    .replace(/<meta name="twitter:(title|description|site)" content="[^"]*">\r?\n?/g, "")
    .replace(/<meta name="description" content="[^"]*">\r?\n?/, "")
    .replace(/<meta name="robots" content="[^"]*">\r?\n?/, "")
    .replace(/<link rel="canonical"[^>]*>\r?\n?/, "");
}

function pluralStatsBot(n, uno, varios) {
  return `${n} ${n === 1 ? uno : varios}`;
}

async function leerDatosEstaticos(env, origen, ruta) {
  try {
    const r = await env.ASSETS.fetch(new Request(new URL(ruta, origen)));
    if (!r.ok || !/json/i.test(r.headers.get("Content-Type") || "")) return null;
    const d = await r.json();
    return d && /flashscore/i.test(String(d.fuente || "")) ? d : null;
  } catch { return null; }
}
// Solo estas competiciones tienen ficha por jugador (igual que LP_PLURAL_COMPETICION en plantilla-lp.js).
const COMPETICIONES_CON_FICHA = ["hypermotion", "primera_federacion"];
const rutaFichaFs = (c, e, f) => `/jugador?c=${encodeURIComponent(c)}&e=${encodeURIComponent(e)}&f=${encodeURIComponent(f)}`;
const rutaPlantillaFs = (c, club) => `/plantilla?c=${encodeURIComponent(c)}&club=${encodeURIComponent(club)}`;

function inyectarFichaJugadorParaBot(html, competicion, p) {
  if (!/<title id="pageTitle">/.test(html)) return html;
  const e = escapeHtmlSeo;
  const compNombre = COMPETICIONES_STATS_BOT[competicion] || "";
  const titulo = `${p.n} (${p.c}): estadísticas — ${SEO_NOMBRE_SITIO}`;
  const descripcion = resumirTextoSeo(`${p.n}, ${p.c}${compNombre ? " (" + compNombre + ")" : ""}: ${pluralStatsBot(p.pj || 0, "partido", "partidos")}, ${pluralStatsBot(p.gol || 0, "gol", "goles")} y ${pluralStatsBot(p.as || 0, "asistencia", "asistencias")} esta temporada.`, 160);
  const canonica = seoUrlAbsolutaWorker(rutaFichaFs(competicion, p.s, p.id));
  const ld = `<script type="application/ld+json">${ldSeguroBot({
    "@context": "https://schema.org", "@type": "Person", "@id": `${canonica}#jugador`, "name": p.n, "url": canonica,
    "jobTitle": "Futbolista", "description": descripcion, "memberOf": { "@type": "SportsTeam", "name": p.c, "sport": "Fútbol" },
  })}</script>`;
  const salida = quitarMetaPaginaParaBot(html).replace(/<title id="pageTitle">[\s\S]*?<\/title>/, () =>
    bloqueMetaPaginaBot({ titulo, descripcion, canonica, imagen: seoUrlAbsolutaWorker("img/og-default.png"), ancho: 1200, alto: 630, extra: ld }));
  return salida.replace(/(<article id="fichaCont"[^>]*>)(<\/article>)/, (m, a, b) =>
    `${a}<h1>${e(p.n)} — ${e(p.c)}</h1><p>${e(descripcion)}</p><p><a href="${e(seoUrlAbsolutaWorker(rutaPlantillaFs(competicion, p.c)))}">Plantilla de ${e(p.c)}</a></p>${b}`);
}

function inyectarPlantillaParaBot(html, competicion, club, slug, doc) {
  if (!/<title id="pageTitle">/.test(html)) return html;
  const e = escapeHtmlSeo;
  const jugadores = doc.jugadores.filter((p) => p && p.id && (p.alias || p.nombre));
  const compNombre = COMPETICIONES_STATS_BOT[competicion] || "";
  const suma = (k) => jugadores.reduce((t, p) => t + (Number(p[k]) || 0), 0);
  const titulo = `${club} — plantilla y estadísticas — ${SEO_NOMBRE_SITIO}`;
  const descripcion = resumirTextoSeo(`Plantilla de ${club}${compNombre ? " en " + compNombre : ""}: ${pluralStatsBot(jugadores.length, "jugador", "jugadores")}, ${pluralStatsBot(suma("goles"), "gol", "goles")} y ${pluralStatsBot(suma("asistencias"), "asistencia", "asistencias")} esta temporada.`, 160);
  const canonica = seoUrlAbsolutaWorker(rutaPlantillaFs(competicion, club));
  const conFicha = COMPETICIONES_CON_FICHA.includes(competicion);
  const nombre = (p) => p.alias || p.nombre;
  const ld = `<script type="application/ld+json">${ldSeguroBot({
    "@context": "https://schema.org", "@type": "SportsTeam", "@id": `${canonica}#equipo`, "name": club, "sport": "Fútbol", "url": canonica,
    ...(compNombre ? { "memberOf": { "@type": "SportsOrganization", "name": compNombre } } : {}),
    "athlete": jugadores.slice(0, 60).map((p) => ({ "@type": "Person", "name": nombre(p) })),
  })}</script>`;
  const salida = quitarMetaPaginaParaBot(html).replace(/<title id="pageTitle">[\s\S]*?<\/title>/, () =>
    bloqueMetaPaginaBot({ titulo, descripcion, canonica, imagen: seoUrlAbsolutaWorker("img/og-default.png"), ancho: 1200, alto: 630, extra: ld }));
  const resumen = `<div id="plantillaCont"><h1>${e(club)}</h1><p>${e(descripcion)}</p><h2>Jugadores</h2><ul>${jugadores.slice(0, 80).map((p) =>
    `<li>${conFicha ? `<a href="${e(seoUrlAbsolutaWorker(rutaFichaFs(competicion, slug, p.id)))}">${e(nombre(p))}</a>` : e(nombre(p))}</li>`).join("")}</ul></div>`;
  return salida.replace('<div id="plantillaCont"></div>', () => resumen);
}

// /sitemap-jugadores.xml: plantillas y fichas que existen en los datos de Flashscore publicados.
async function sitemapJugadores(env, origen) {
  const urls = [];
  let leidos = 0;
  for (const comp of Object.keys(COMPETICIONES_STATS_BOT)) {
    const d = await leerDatosEstaticos(env, origen, `/data/estadisticas/${comp}.json`);
    if (!d) continue;
    leidos++;
    const fecha = /^\d{4}-\d{2}-\d{2}$/.test(String(d.actualizado || "")) ? `<lastmod>${d.actualizado}</lastmod>` : "";
    const una = (ruta) => urls.push(`  <url><loc>${escapeHtmlSeo(seoUrlAbsolutaWorker(ruta))}</loc>${fecha}</url>`);
    (d.clubes || []).forEach((c) => una(rutaPlantillaFs(comp, c.c)));
    if (COMPETICIONES_CON_FICHA.includes(comp)) (d.jugadores || []).forEach((p) => { if (p.id && p.s && p.pj > 0) una(rutaFichaFs(comp, p.s, p.id)); });
  }
  if (!leidos) return new Response("Servicio temporalmente no disponible", { status: 503, headers: { "Retry-After": "300", "Cache-Control": "no-store" } });
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`, {
    headers: { "Content-Type": "application/xml; charset=UTF-8", "Cache-Control": "public, max-age=3600" },
  });
}

// ============================================================
// SITEMAPS Y RSS EN EL DOMINIO DEL SITIO
//
// robots.txt anuncia /sitemap-noticias.xml, /sitemap-news.xml,
// /sitemap-clubes.xml y /rss.xml en elotrofutbol.eu, pero esos
// documentos los genera la API (api.elotrofutbol.eu). Solo
// /sitemap-noticias.xml tenía ruta propia en el worker de la API; los
// demás devolvían 404 en el dominio del sitio (Google exige que un
// sitemap viva en el mismo host que robots.txt). Aquí se piden a la API
// y se sirven tal cual, sin redirigir, con caché corta en el borde.
// ============================================================
const FEEDS_API = {
  "/sitemap-noticias.xml": { tipo: "application/xml; charset=UTF-8", ttl: 3600 },
  "/sitemap-news.xml": { tipo: "application/xml; charset=UTF-8", ttl: 600 },
  "/sitemap-clubes.xml": { tipo: "application/xml; charset=UTF-8", ttl: 3600 },
  "/sitemap-partidos.xml": { tipo: "application/xml; charset=UTF-8", ttl: 1800 },
  "/rss.xml": { tipo: "application/rss+xml; charset=UTF-8", ttl: 900 },
  // Solo anuncia etiquetas con 2+ noticias: puede estar vacío mientras no haya ninguna.
  "/sitemap-etiquetas.xml": { tipo: "application/xml; charset=UTF-8", ttl: 3600 },
};

// Índice con todos los sitemaps: basta con dar de alta esta URL en Search Console y Bing.
const SITEMAPS_DEL_SITIO = [
  "/sitemap.xml", "/sitemap-news.xml", "/sitemap-noticias.xml", "/sitemap-clubes.xml",
  "/sitemap-jugadores.xml", "/sitemap-partidos.xml", "/sitemap-etiquetas.xml",
];
function sitemapIndice() {
  const cuerpo = SITEMAPS_DEL_SITIO.map((r) => `  <sitemap><loc>${SEO_DOMINIO_WORKER}${r}</loc></sitemap>`).join("\n");
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${cuerpo}\n</sitemapindex>\n`, {
    headers: { "Content-Type": "application/xml; charset=UTF-8", "Cache-Control": "public, max-age=86400" },
  });
}

// RSS filtrados: /rss/categoria|club|autor|etiqueta/<x>.xml (los genera la API). Un filtro
// que no existe o no tiene noticias responde 404 en la API y aquí también (no un 503).
const RSS_FILTRADO_RE = /^\/rss\/(categoria|club|autor|etiqueta)\/([a-z0-9_-]{1,80})\.xml$/;
const CFG_RSS_FILTRADO = { tipo: "application/rss+xml; charset=UTF-8", ttl: 900, dinamico: true };
const FEED_NO_EXISTE = Symbol("feed-no-existe");
const FEED_MEM_MAX = 300; // los feeds filtrados son muchos: la memoria del isolate va acotada

// Los sitemaps y el RSS se guardan (memoria del isolate + Cache API) para:
//  - responder al instante mientras la copia es reciente (la API construye
//    estos XML con consultas pesadas a D1);
//  - refrescar en segundo plano una copia algo vieja (stale-while-revalidate);
//  - seguir sirviendo la última copia buena (hasta 7 días) si la API falla o
//    tarda, en vez de un 503. Antes, una caída de la API de unos minutos hacía
//    que Google/Bing recibieran un 503 en los sitemaps y reduce el rastreo.
// Solo se guarda un cuerpo que parezca XML real.
const FEED_SWR_MS = 60 * 60 * 1000; // hasta 1 h se sirve la copia al instante y se refresca detrás
const FEED_STALE_MAX_S = 7 * 24 * 60 * 60;
const FEED_MEM = new Map(); // path -> { cuerpo, t }
const FEED_REFRESCANDO = new Set();

function claveCacheFeed(path) {
  return new Request(`https://cache.elotrofutbol.eu/__feed${path}`);
}

async function leerFeedCache(path) {
  const enMemoria = FEED_MEM.get(path);
  if (enMemoria) return enMemoria;
  try {
    const r = await caches.default.match(claveCacheFeed(path));
    if (!r) return null;
    const entrada = { cuerpo: await r.text(), t: Number(r.headers.get("X-Guardado-Ms")) || 0 };
    if (!entrada.cuerpo) return null;
    FEED_MEM.set(path, entrada);
    return entrada;
  } catch {
    return null;
  }
}

function guardarFeedCache(path, cuerpo, ctx) {
  const entrada = { cuerpo, t: Date.now() };
  FEED_MEM.delete(path);
  FEED_MEM.set(path, entrada);
  while (FEED_MEM.size > FEED_MEM_MAX) FEED_MEM.delete(FEED_MEM.keys().next().value); // el más antiguo
  const tarea = (async () => {
    try {
      await caches.default.put(claveCacheFeed(path), new Response(cuerpo, {
        headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": `public, max-age=${FEED_STALE_MAX_S}`, "X-Guardado-Ms": String(entrada.t) },
      }));
    } catch { /* sin caché compartida: queda la de memoria */ }
  })();
  if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(tarea);
}

// Pide el XML a la API. Devuelve el texto o null si falla / no parece XML.
async function pedirFeedAApi(path, cfg, timeoutMs) {
  const controlador = new AbortController();
  const timeoutId = setTimeout(() => controlador.abort(), timeoutMs);
  try {
    const resp = await fetch(`https://api.elotrofutbol.eu${path}`, {
      signal: controlador.signal,
      headers: { "Accept": "application/xml, text/xml, */*" },
    });
    if (resp.status === 404 && cfg && cfg.dinamico) return FEED_NO_EXISTE;
    if (!resp.ok) return null;
    const cuerpo = await resp.text();
    if (!(cuerpo && cuerpo.trimStart().startsWith("<"))) return null;
    // Un XML truncado o sin cierre no es un feed válido.
    if (!/<\/(urlset|sitemapindex|rss)>\s*$/.test(cuerpo)) return null;
    // Sitemaps de URLs y RSS nunca deben quedar vacíos: si llegan sin ninguna entrada
    // es casi seguro un fallo de la API/D1 (cuota agotada...). Se trata como error
    // para NO pisar la última copia buena (que se sigue sirviendo como STALE) ni dar
    // a Google un sitemap vacío con 200. El de Google News sí puede estar vacío de
    // verdad (ninguna noticia en 48 h), así que se acepta.
    if (path !== "/sitemap-news.xml" && path !== "/sitemap-etiquetas.xml" && !/<(url|item|sitemap)[\s>]/.test(cuerpo)) return null;
    return cuerpo;
  } catch {
    return null;
  } finally {
    clearTimeout(timeoutId);
  }
}

function respuestaFeed(cfg, cuerpo, estado) {
  return new Response(cuerpo, {
    status: 200,
    headers: {
      "Content-Type": cfg.tipo,
      "Cache-Control": `public, max-age=${cfg.ttl}`,
      "X-Content-Type-Options": "nosniff",
      "X-Feed-Cache": estado,
    },
  });
}

async function servirFeedDesdeApi(path, ctx, cfgDinamica) {
  const cfg = cfgDinamica || FEEDS_API[path];
  const copia = await leerFeedCache(path);
  const edad = copia ? Date.now() - copia.t : Infinity;
  const frescoMs = Math.min(cfg.ttl, 600) * 1000;
  if (copia && edad < frescoMs) return respuestaFeed(cfg, copia.cuerpo, "HIT");
  if (copia && edad < FEED_SWR_MS) {
    if (!FEED_REFRESCANDO.has(path) && ctx && typeof ctx.waitUntil === "function") {
      FEED_REFRESCANDO.add(path);
      ctx.waitUntil(
        pedirFeedAApi(path, cfg, 8000)
          .then((c) => { if (c === FEED_NO_EXISTE) FEED_MEM.delete(path); else if (c) guardarFeedCache(path, c, ctx); })
          .catch(() => {})
          .finally(() => FEED_REFRESCANDO.delete(path))
      );
    }
    return respuestaFeed(cfg, copia.cuerpo, "SWR");
  }
  const cuerpo = await pedirFeedAApi(path, cfg, copia ? 4000 : 8000);
  if (cuerpo === FEED_NO_EXISTE) {
    FEED_MEM.delete(path);
    return new Response("Feed no encontrado", {
      status: 404,
      headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=300" },
    });
  }
  if (cuerpo) {
    guardarFeedCache(path, cuerpo, ctx);
    return respuestaFeed(cfg, cuerpo, "MISS");
  }
  // API caída o lenta: la última copia buena (aunque sea vieja) antes que un 503.
  if (copia) return respuestaFeed(cfg, copia.cuerpo, "STALE");
  // Sin copia: 503 + Retry-After (los buscadores reintentan; un sitemap vacío
  // con 200 podría hacerles creer que se han borrado todas las URLs).
  return new Response("Servicio temporalmente no disponible", {
    status: 503,
    headers: { "Retry-After": "300", "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
  });
}

// ---------- /formulario?f=<slug>: previsualización al compartir el enlace ----------
// formulario.html es una sola página para TODOS los formularios y no llevaba ninguna etiqueta Open
// Graph/Twitter, así que WhatsApp, Telegram, X, Facebook... mostraban el enlace pelado, sin foto.
// Esos rastreadores no ejecutan JavaScript: las etiquetas tienen que venir ya en el HTML. Aquí se
// inyectan (título, descripción y foto) según el ?f= de la URL. El formulario de incorporación tiene
// su propia foto y textos fijos (así sale bien aunque la API tarde o el formulario esté pausado); el
// resto de formularios usan su título/descripción reales de la API pública (con PIN no hay
// descripción: la API ya la oculta) y la foto por defecto. Si algo falla, se sirve la página tal cual.
const FORMULARIO_PREVIEW_FIJO = {
  "formulario-de-incorporacion-elotrofutbol": {
    titulo: "Formulario de incorporación | ElOtroFútbol",
    descripcion: "Cuéntanos tu perfil y tu experiencia para unirte como redactor o fotógrafo a ElOtroFútbol.",
    imagen: "/img/og-incorporacion.jpg?v=d6010e9e",
    imagenAlt: "ElOtroFútbol: formulario de incorporación",
    imagenTipo: "image/jpeg", ancho: 1200, alto: 630,
  },
};

async function obtenerFormularioPublicoParaPreview(slug) {
  for (const base of ["https://api.elotrofutbol.eu"]) {
    const controlador = new AbortController();
    const timeoutId = setTimeout(() => controlador.abort(), 2500);
    try {
      const resp = await fetch(`${base}/api/formularios-publicos/${encodeURIComponent(slug)}`, {
        signal: controlador.signal,
        headers: { "Accept": "application/json" },
      });
      if (resp.status === 404) return null; // no existe o está pausado
      if (!resp.ok) continue;               // principal con problemas: se sirve la página tal cual
      const datos = await resp.json().catch(() => null);
      if (datos && typeof datos.titulo === "string") return datos;
    } catch (e) {
      /* timeout o red: siguiente */
    } finally {
      clearTimeout(timeoutId);
    }
  }
  return null;
}

function bloqueMetaFormulario({ titulo, descripcion, imagen, imagenAlt, imagenTipo, ancho, alto, urlCanonica }) {
  const e = escapeHtmlSeo;
  return [
    `<title>${e(titulo)}</title>`,
    `<meta name="description" content="${e(descripcion)}">`,
    `<meta property="og:type" content="website">`,
    `<meta property="og:site_name" content="ElOtroFútbol">`,
    `<meta property="og:locale" content="es_ES">`,
    `<meta property="og:title" content="${e(titulo)}">`,
    `<meta property="og:description" content="${e(descripcion)}">`,
    `<meta property="og:url" content="${e(urlCanonica)}">`,
    `<meta property="og:image" content="${e(imagen)}">`,
    imagenTipo ? `<meta property="og:image:type" content="${e(imagenTipo)}">` : "",
    ancho ? `<meta property="og:image:width" content="${ancho}">` : "",
    alto ? `<meta property="og:image:height" content="${alto}">` : "",
    `<meta property="og:image:alt" content="${e(imagenAlt)}">`,
    `<meta name="twitter:card" content="summary_large_image">`,
    `<meta name="twitter:title" content="${e(titulo)}">`,
    `<meta name="twitter:description" content="${e(descripcion)}">`,
    `<meta name="twitter:image" content="${e(imagen)}">`,
    `<meta name="twitter:image:alt" content="${e(imagenAlt)}">`,
  ].filter(Boolean).join("\n");
}

async function servirFormularioConPreview(request, env, url) {
  const respuesta = await env.ASSETS.fetch(request);
  const slug = (url.searchParams.get("f") || "").trim().toLowerCase();
  if (!/^[a-z0-9-]{1,60}$/.test(slug)) return respuesta;
  if (respuesta.status !== 200 || !(respuesta.headers.get("Content-Type") || "").includes("text/html")) return respuesta;
  try {
    const origen = "https://elotrofutbol.eu";
    const fijo = FORMULARIO_PREVIEW_FIJO[slug];
    let datos = fijo || null;
    if (!datos) {
      const api = await obtenerFormularioPublicoParaPreview(slug);
      if (!api) return respuesta;
      datos = {
        titulo: api.titulo,
        descripcion: api.descripcion || "Formulario de ElOtroFútbol.",
        imagen: "/img/og-default.png",
        imagenAlt: api.titulo,
      };
    }
    const bloque = bloqueMetaFormulario({
      ...datos,
      imagen: datos.imagen.startsWith("http") ? datos.imagen : origen + datos.imagen,
      urlCanonica: `${origen}/formulario?f=${encodeURIComponent(slug)}`,
    });
    let html = await respuesta.text();
    // Se sustituyen el <title> y la meta description genéricos y se añade el resto justo antes de </head>.
    html = html
      .replace(/<title>[\s\S]*?<\/title>\s*/i, "")
      .replace(/<meta\s+name="description"[^>]*>\s*/i, "");
    const finHead = html.search(/<\/head>/i);
    if (finHead === -1) return respuesta;
    html = html.slice(0, finHead) + bloque + "\n" + html.slice(finHead);
    const cabeceras = new Headers(respuesta.headers);
    cabeceras.delete("Content-Length");
    cabeceras.delete("ETag");
    return new Response(html, { status: 200, headers: cabeceras });
  } catch (e) {
    return respuesta; // ante cualquier fallo, la página de siempre
  }
}

// ============================================================
// NOTICIAS RÁPIDAS: vista previa al compartir una tarjeta concreta.
// El enlace antiguo era /noticias-rapidas#nr-123: el "#" no llega nunca al
// servidor, así que X/WhatsApp/Facebook veían siempre la ficha genérica de la
// página (titular y foto por defecto). Ahora el enlace es
// /noticias-rapidas?nr=123#nr-123 y aquí se pone el titular, el subtitular y la
// foto (con su foco) de esa noticia rápida en las etiquetas og:/twitter:.
// ============================================================
async function obtenerNoticiaRapidaParaPreview(id) {
  const controlador = new AbortController();
  const timeoutId = setTimeout(() => controlador.abort(), 2500);
  try {
    const resp = await fetch(`https://api.elotrofutbol.eu/api/noticias-rapidas/${id}`, {
      signal: controlador.signal,
      headers: { "Accept": "application/json" },
    });
    if (!resp.ok) return null; // 404 (borrada) o API con problemas: se sirve la página tal cual
    const datos = await resp.json().catch(() => null);
    return datos && typeof datos.titulo === "string" ? datos : null;
  } catch (e) {
    return null;
  } finally {
    clearTimeout(timeoutId);
  }
}

async function servirNoticiaRapidaConPreview(request, env, url, ctx) {
  const respuesta = await env.ASSETS.fetch(request);
  const id = (url.searchParams.get("nr") || "").trim();
  if (!/^\d{1,9}$/.test(id)) return respuesta;
  if (respuesta.status !== 200 || !(respuesta.headers.get("Content-Type") || "").includes("text/html")) return respuesta;
  try {
    const nr = await obtenerNoticiaRapidaParaPreview(id);
    if (!nr) return respuesta;
    const origen = "https://elotrofutbol.eu";
    const titulo = resumirTextoSeo(nr.titulo, 110) || "Noticia rápida";
    const descripcion = resumirTextoSeo(nr.subtitulo, 200) || "Noticia rápida del fútbol no profesional en ELOTROFÚTBOLTV.";
    const img = nr.imagen_url
      ? await resolverImagenSocial(nr.imagen_url, nr.imagen_foco, ctx)
      : imagenSocialPorDefecto("default");
    const bloque = bloqueMetaFormulario({
      titulo: `${titulo} — Noticias rápidas | ELOTROFÚTBOLTV`,
      descripcion,
      imagen: img.url,
      imagenAlt: titulo,
      ancho: img.ancho || 1200,
      alto: img.alto || 630,
      urlCanonica: `${origen}/noticias-rapidas?nr=${id}`,
    });
    let html = await respuesta.text();
    // Fuera las etiquetas genéricas de la página (título, descripción, og:/twitter:, canonical y JSON-LD).
    html = html
      .replace(/<title>[\s\S]*?<\/title>\s*/i, "")
      .replace(/<meta\s+name="description"[^>]*>\s*/i, "")
      .replace(/<meta\s+(?:property|name)="(?:og|twitter):[^"]*"[^>]*>\s*/gi, "")
      .replace(/<link\s+rel="canonical"[^>]*>\s*/i, "")
      .replace(/<script type="application\/ld\+json" id="seo-jsonld-pagina">[\s\S]*?<\/script>\s*/i, "");
    const finHead = html.search(/<\/head>/i);
    if (finHead === -1) return respuesta;
    const extra = [
      bloque,
      `<link rel="canonical" href="${escapeHtmlSeo(`${origen}/noticias-rapidas?nr=${id}`)}">`,
      `<meta name="twitter:site" content="@elotrofutbol">`,
      `<meta name="robots" content="noindex,follow">`,
    ].join("\n");
    html = html.slice(0, finHead) + extra + "\n" + html.slice(finHead);
    const cabeceras = new Headers(respuesta.headers);
    cabeceras.delete("Content-Length");
    cabeceras.delete("ETag");
    return new Response(html, { status: 200, headers: cabeceras });
  } catch (e) {
    return respuesta; // ante cualquier fallo, la página de siempre
  }
}

// ---------- Imagen para redes de cada rumor: /og/rumor/<id>.png ----------
// El Worker no tiene lienzo ni letras: img/og/rumor.bin trae el fondo (1200x630, un byte de paleta por punto) y las
// letras ya dibujadas en varios tamaños. Aquí se colocan el jugador, los clubes y el estado, y se empaqueta como PNG.
let OG_RUMOR = null; // el archivo ya abierto, por isolate
async function abrirOgRumor(env) {
  if (OG_RUMOR) return OG_RUMOR;
  const r = await env.ASSETS.fetch("https://elotrofutbol.eu/img/og/rumor.bin");
  if (r.status !== 200) throw new Error("falta rumor.bin");
  const b = new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());
  const v = new DataView(b.buffer);
  if (String.fromCharCode(b[0], b[1], b[2], b[3]) !== "EOG1") throw new Error("rumor.bin no válido");
  let p = 4;
  const colores = v.getUint16(p, true); p += 2;
  const paleta = b.slice(p, p + colores * 3); p += colores * 3;
  const fondo = b.subarray(p, p + 1200 * 630); p += 1200 * 630;
  const letras = {};
  for (let n = b[p++]; n > 0; n--) {
    const largo = b[p], cuantas = v.getUint16(p + 1, true), alto = v.getUint16(p + 3, true); p += 7;
    const nombre = String.fromCharCode(...b.subarray(p, p + largo)); p += largo;
    const g = {};
    for (let i = 0; i < cuantas; i++) {
      const w = v.getUint16(p + 8, true), h = v.getUint16(p + 10, true);
      g[String.fromCharCode(v.getUint16(p, true))] = { a: v.getUint16(p + 2, true), x: v.getInt16(p + 4, true), y: v.getInt16(p + 6, true), w, h, d: b.subarray(p + 12, p + 12 + w * h) };
      p += 12 + w * h;
    }
    letras[nombre] = { g, alto };
  }
  return (OG_RUMOR = { paleta, fondo, letras });
}
const OG_CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
async function pintarOgRumor(env, r) {
  const { paleta, fondo, letras } = await abrirOgRumor(env);
  const W = 1200, H = 630, px = fondo.slice();
  // Letras que no están en el archivo (š, ł...): se prueba sin tilde y, si tampoco, se dejan fuera.
  const limpio = (f, s) => [...String(s || "").replace(/\s+/g, " ").trim()].map((c) => (letras[f].g[c] ? c : (c.normalize("NFD")[0] in letras[f].g ? c.normalize("NFD")[0] : ""))).join("");
  const ancho = (f, s) => { let n = 0; for (const c of s) n += letras[f].g[c].a; return n; };
  const escribir = (f, s, x, y, rampa) => { // rampa: primer color de 32 tonos, del fondo al color de la letra
    for (const c of s) {
      const g = letras[f].g[c];
      for (let j = 0; j < g.h; j++) {
        const fila = (y + g.y + j) * W + x + g.x;
        for (let i = 0; i < g.w; i++) { const t = g.d[j * g.w + i]; if (t && fila + i >= 0 && fila + i < px.length) px[fila + i] = rampa + t; }
      }
      x += g.a;
    }
  };
  const recortar = (f, s, max) => { if (ancho(f, s) <= max) return s; while (s && ancho(f, s + "…") > max) s = s.slice(0, -1).trimEnd(); return s + "…"; };
  // Estado, siempre a la vista: que nadie tome un rumor por una noticia.
  const [rotulo, rampa] = { por_confirmar: ["RUMOR POR CONFIRMAR", 96], confirmado: ["OFICIAL", 128] }[r.estado] || ["RUMOR", 160];
  const ra = ancho("e", rotulo) + 44;
  for (let y = 58; y < 114; y++) px.fill(rampa, y * W + 64, y * W + 64 + ra);
  escribir("e", rotulo, 86, 98, rampa);
  // Jugador: lo más grande que quepa, en una línea o en dos.
  const MAX = 740;
  let elegido = null;
  for (const [f, alto, tope] of [["n1", 128, 1], ["n2", 100, 2], ["n3", 76, 2]]) {
    const l = [""];
    for (const p of limpio(f, r.jugador).split(" ")) { const t = (l[l.length - 1] + " " + p).trim(); if (l[l.length - 1] && ancho(f, t) > MAX) l.push(p); else l[l.length - 1] = t; }
    elegido = { f, alto, l: l.slice(0, 2).map((t) => recortar(f, t, MAX)) };
    if (l.length <= tope && l.every((t) => ancho(f, t) <= MAX)) break;
  }
  const centro = 262, y0 = centro - ((elegido.l.length - 1) * elegido.alto) / 2 + elegido.alto * 0.33;
  elegido.l.forEach((t, i) => escribir(elegido.f, t, 64, Math.round(y0 + i * elegido.alto), 0));
  // Clubes
  const oficial = r.estado === "confirmado";
  [[/agente libre/i.test(r.origen) ? "Llega como" : oficial ? "Deja" : "Está en", r.origen, 64], [oficial ? "Nuevo equipo" : "Se iría a", r.destino, 446]].forEach(([et, club, x]) => {
    escribir("p", et, x, 436, 32);
    let f = "c", t = limpio(f, club);
    if (ancho(f, t) <= 356) { escribir(f, t, x, 488, 0); return; }
    f = "c2"; // nombre largo: letra menor y, si hace falta, dos líneas
    const l = [""];
    for (const p of limpio(f, club).split(" ")) { const n = (l[l.length - 1] + " " + p).trim(); if (l[l.length - 1] && ancho(f, n) > 356) l.push(p); else l[l.length - 1] = n; }
    if (l.length > 2) l.splice(1, l.length, l.slice(1).join(" "));
    l.forEach((s, i) => escribir(f, recortar(f, s, 356), x, (l.length > 1 ? 480 : 488) + i * 40, 0));
  });
  // PNG con paleta
  const crudo = new Uint8Array((W + 1) * H);
  for (let y = 0; y < H; y++) crudo.set(px.subarray(y * W, (y + 1) * W), y * (W + 1) + 1);
  const datos = new Uint8Array(await new Response(new Response(crudo).body.pipeThrough(new CompressionStream("deflate"))).arrayBuffer());
  const cab = new Uint8Array(13), cv = new DataView(cab.buffer);
  cv.setUint32(0, W); cv.setUint32(4, H); cab[8] = 8; cab[9] = 3;
  const trozos = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])];
  for (const [tipo, d] of [["IHDR", cab], ["PLTE", paleta], ["IDAT", datos], ["IEND", new Uint8Array(0)]]) {
    const t = new Uint8Array(12 + d.length), tv = new DataView(t.buffer);
    tv.setUint32(0, d.length); for (let i = 0; i < 4; i++) t[4 + i] = tipo.charCodeAt(i); t.set(d, 8);
    let c = 0xffffffff; for (let i = 4; i < 8 + d.length; i++) c = OG_CRC[(c ^ t[i]) & 255] ^ (c >>> 8);
    tv.setUint32(8 + d.length, (c ^ 0xffffffff) >>> 0); trozos.push(t);
  }
  return new Blob(trozos, { type: "image/png" });
}
async function pedirRumor(id) {
  const resp = await fetch(`https://api.elotrofutbol.eu/api/rumores/${id}`, { signal: AbortSignal.timeout(2500), headers: { "Accept": "application/json" } });
  const r = resp.ok ? (await resp.json()).rumor : null;
  return r && typeof r.jugador === "string" ? r : null;
}
// Cambia si cambia algo de lo que se ve: así WhatsApp, X... no enseñan una imagen vieja.
function versionOgRumor(r) {
  let h = 5381; for (const c of [r.jugador, r.origen, r.destino, r.estado].join("|")) h = ((h * 33) ^ c.codePointAt(0)) >>> 0;
  return h.toString(36);
}
async function servirOgRumor(request, env, ctx, id) {
  const reserva = () => Response.redirect("https://elotrofutbol.eu/img/og/rumores.png", 302);
  try {
    const clave = new Request(`https://cache.elotrofutbol.eu/__ogrumor/${id}/${encodeURIComponent(new URL(request.url).searchParams.get("v") || "")}`);
    let guardada = null; try { guardada = await caches.default.match(clave); } catch { /* sin caché */ }
    if (guardada) return guardada;
    const r = await pedirRumor(id);
    if (!r) return reserva();
    const resp = new Response(await pintarOgRumor(env, r), { headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=86400" } });
    // Solo se guarda si la versión pedida es la de los datos de ahora.
    if (new URL(request.url).searchParams.get("v") === versionOgRumor(r)) { try { ctx.waitUntil(caches.default.put(clave, resp.clone())); } catch { /* sin caché */ } }
    return resp;
  } catch (e) {
    console.error("Imagen del rumor:", e && e.message);
    return reserva();
  }
}

// /rumores?r=<id>: el enlace a un rumor sale en redes con el jugador, los clubes y su estado.
async function servirRumorConPreview(request, env, url) {
  const respuesta = await env.ASSETS.fetch(request);
  const id = (url.searchParams.get("r") || "").trim();
  if (!/^\d{1,9}$/.test(id) || respuesta.status !== 200 || !(respuesta.headers.get("Content-Type") || "").includes("text/html")) return respuesta;
  try {
    const r = await pedirRumor(id);
    if (!r) return respuesta;
    const estado = { verificando: "Rumor", por_confirmar: "Rumor por confirmar", confirmado: "Oficial" }[r.estado] || "Rumor";
    const titulo = resumirTextoSeo(`${estado}: ${r.jugador}, ${r.origen} → ${r.destino}`, 110);
    const bloque = bloqueMetaFormulario({
      titulo: `${titulo} | ELOTROFÚTBOLTV`, imagen: `https://elotrofutbol.eu/og/rumor/${id}.png?v=${versionOgRumor(r)}`, imagenTipo: "image/png", imagenAlt: titulo, ancho: 1200, alto: 630,
      descripcion: resumirTextoSeo(`${r.tipo === "cesion" ? "Cesión" : "Fichaje"}. Fuente: ${r.fuente}. ${r.estado === "confirmado" ? "Confirmado por la redacción." : "¿Te lo crees? Entra y vota."}`, 200),
      urlCanonica: `https://elotrofutbol.eu/rumores?r=${id}`,
    });
    let html = (await respuesta.text())
      .replace(/<title[^>]*>[\s\S]*?<\/title>\s*/i, "")
      .replace(/<meta\s+name="description"[^>]*>\s*/i, "")
      .replace(/<meta\s+(?:property|name)="(?:og|twitter):[^"]*"[^>]*>\s*/gi, "")
      .replace(/<link\s+rel="canonical"[^>]*>\s*/i, "");
    const finHead = html.search(/<\/head>/i);
    if (finHead === -1) return env.ASSETS.fetch(request);
    // Cada rumor suelto no se indexa: la página que interesa en buscadores es /rumores.
    html = html.slice(0, finHead) + bloque + `\n<link rel="canonical" href="https://elotrofutbol.eu/rumores">\n<meta name="twitter:site" content="@elotrofutbol">\n<meta name="robots" content="noindex,follow">\n` + html.slice(finHead);
    const cabeceras = new Headers(respuesta.headers);
    cabeceras.delete("Content-Length"); cabeceras.delete("ETag");
    return new Response(html, { status: 200, headers: cabeceras });
  } catch (e) {
    return env.ASSETS.fetch(request); // ante cualquier fallo, la página de siempre
  }
}

// Rutas que NUNCA deben servirse como estáticos (ver uso en manejadorPrincipal).
const RUTAS_PRIVADAS = [
  /^\/(_worker|src-worker)\.js$/,
  /^\/wrangler\.(jsonc?|toml)$/,
  /^\/\.(assetsignore|gitignore|env[^/]*)$/,
  /^\/\.(git|wrangler)(\/|$)/,
  /^\/node_modules(\/|$)/,
  /^\/credenciales\.txt$/,
  /^\/_(headers|redirects)$/,
  /\.(map|sql|md)$/,
  // Defensa en profundidad: scripts de mantenimiento, workflows, copias de
  // trabajo y metadatos de sistema que viven junto al sitio en esta carpeta
  // pero nunca deben servirse (ya los excluye .assetsignore al desplegar).
  /^\/(herramientas|\.github|__pycache__)(\/|$)/,
  /\.(py|pyc|ps1|sh|ya?ml|bak|orig|swp|log)$/,
  /(^|\/)desktop\.ini$/,
  /^\/_t(\.html)?$/, // página de pruebas
  /^\/(package(-lock)?\.json|yarn\.lock|pnpm-lock\.yaml)$/,
];

function esRutaPrivada(rutaBruta) {
  let ruta = String(rutaBruta || "");
  try { ruta = decodeURIComponent(ruta); } catch { return true; } // %-secuencia rota: no se sirve
  ruta = ruta.replace(/\\/g, "/").replace(/\/{2,}/g, "/").toLowerCase();
  // Segmentos "." y ".." se normalizan igual que haría el navegador/CDN.
  const trozos = [];
  for (const t of ruta.split("/")) {
    if (t === "." || t === "") continue;
    if (t === "..") { trozos.pop(); continue; }
    trozos.push(t);
  }
  const normal = "/" + trozos.join("/");
  return RUTAS_PRIVADAS.some((re) => re.test(normal));
}

// ============================================================
// CONTENT-SECURITY-POLICY: UN SOLO CONSTRUCTOR
//
// Antes había cuatro cadenas de ~2 KB copiadas a mano (portada, widgets,
// panel de admin, páginas de cuenta) que se desincronizaban entre sí. Ahora
// todas salen de aquí, y cada página recibe SOLO lo que necesita:
//   - anuncios: true  -> orígenes de las redes de anuncios (Google, Ezoic,
//                        Media.net, Taboola), CDN de terceros, Twitter y
//                        el almacén de fotos para vídeo.
//   - anuncios: false -> solo Turnstile + los accesos con Google/Microsoft
//                        + la API. Es la política para páginas que NO cargan
//                        js/ads.js (formularios, acreditación, minuto a
//                        minuto, legales) y para las de contraseñas/tokens.
//   - permitirEval: 'unsafe-eval' SOLO donde los scripts de anuncios lo piden;
//                   por defecto va unido a "anuncios", y el panel de admin lo
//                   desactiva aunque tenga los orígenes de anuncios.
// 'unsafe-inline' se mantiene mientras existan <script> y onclick= inline.
// ============================================================
const CSP_SCRIPT_ANUNCIOS = [
  "https://challenges.cloudflare.com", "https://cdnjs.cloudflare.com", "https://cdn.jsdelivr.net",
  "https://accounts.google.com", "https://alcdn.msauth.net", "https://platform.twitter.com", "https://www.instagram.com",
  "https://*.googlesyndication.com", "https://*.doubleclick.net", "https://www.googletagservices.com",
  "https://*.googleadservices.com", "https://*.adtrafficquality.google", "https://fundingchoicesmessages.google.com",
  "https://contextual.media.net", "https://*.media.net", "https://www.ezojs.com", "https://*.ezoic.net",
  "https://*.ezodn.com", "https://*.gatekeeperconsent.com", "https://cdn.taboola.com", "https://*.taboola.com",
];
const CSP_SCRIPT_BASE = ["https://challenges.cloudflare.com", "https://accounts.google.com", "https://alcdn.msauth.net"];
const CSP_CONNECT_BASE = [
  "blob:", "https://media.elotrofutbol.eu", "https://media.elotrofutbol.eu",
  "https://api.elotrofutbol.eu", "https://api.elotrofutbol.eu", "https://elotro-futbol-api-production.up.railway.app",
  "https://elotrofutbol.eu", "https://www.elotrofutbol.eu",
  "https://accounts.google.com", "https://login.microsoftonline.com",
  "https://fonts.googleapis.com", "https://fonts.gstatic.com",
];
const CSP_CONNECT_ANUNCIOS = [
  "https://*.googlesyndication.com", "https://*.doubleclick.net", "https://*.adtrafficquality.google",
  "https://fundingchoicesmessages.google.com", "https://*.media.net", "https://*.ezoic.net", "https://*.ezoic.com",
  "https://*.ezodn.com", "https://*.gatekeeperconsent.com", "https://*.taboola.com", "https://*.taboolasyndication.com",
];
const CSP_FRAME_BASE = ["https://challenges.cloudflare.com", "https://accounts.google.com"];
const CSP_FRAME_ANUNCIOS = [
  "https://platform.twitter.com", "https://syndication.twitter.com", "https://www.instagram.com", "https://*.googlesyndication.com",
  "https://*.doubleclick.net", "https://www.google.com", "https://*.adtrafficquality.google", "https://*.media.net",
  "https://*.ezoic.net", "https://*.ezodn.com", "https://*.taboola.com",
];

function construirCSP({ anuncios = true, permitirEval = anuncios, wikipedia = false, frameAncestors = "'none'", frameSrcExtra = [] } = {}) {
  const script = ["'self'", "'unsafe-inline'"];
  if (permitirEval) script.push("'unsafe-eval'");
  script.push(...CSP_SCRIPT_BASE.slice(0, 1), ...(anuncios ? CSP_SCRIPT_ANUNCIOS.slice(1) : CSP_SCRIPT_BASE.slice(1)));
  const connect = ["'self'", ...CSP_CONNECT_BASE];
  if (wikipedia) connect.push("https://es.wikipedia.org");
  if (anuncios) connect.push(...CSP_CONNECT_ANUNCIOS);
  const frame = [...CSP_FRAME_BASE, ...frameSrcExtra, ...(anuncios ? CSP_FRAME_ANUNCIOS : [])];
  return [
    "default-src 'self'",
    `script-src ${script.join(" ")}`,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://accounts.google.com",
    "font-src 'self' https://fonts.gstatic.com",
    "img-src 'self' data: blob: https:",
    "media-src 'self' blob: https://media.elotrofutbol.eu https://media.elotrofutbol.eu",
    `connect-src ${connect.join(" ")}`,
    `frame-src ${frame.join(" ")}`,
    "object-src 'none'",
    "base-uri 'self'",
    `frame-ancestors ${frameAncestors}`,
    "form-action 'self'",
    "upgrade-insecure-requests",
  ].join("; ");
}

// Páginas que NO cargan js/ads.js ni ninguna red de anuncios: política sin
// 'unsafe-eval' ni orígenes de publicidad/CDN de terceros. (Las de cuenta —
// acceso, cuenta, recuperar/verificar— ya tienen la suya más abajo.)
const RUTAS_SIN_ANUNCIOS = /^\/(acreditacion|formulario|minuto-a-minuto|politica-cookies|politica-privacidad|aviso-legal|newsletter_preview|panel-analiticas)(\.html)?\/?$/;

function aplicarCSPSinAnuncios(respuesta, url, metodo) {
  try {
    if (metodo !== "GET" || !RUTAS_SIN_ANUNCIOS.test(url.pathname)) return respuesta;
    if (!(respuesta.headers.get("Content-Type") || "").includes("text/html")) return respuesta;
    const nueva = new Response(respuesta.body, respuesta);
    nueva.headers.delete("Content-Security-Policy");
    // /acreditacion se incrusta en un <iframe> del panel (mismo dominio): solo ahí se relaja
    // frame-ancestors a 'self'; ningún sitio de terceros puede incrustarla.
    const enMarco = RUTAS_MARCO_PANEL.test(url.pathname);
    nueva.headers.set("Content-Security-Policy", construirCSP({ anuncios: false, frameAncestors: enMarco ? "'self'" : "'none'" }));
    nueva.headers.set("X-Frame-Options", enMarco ? "SAMEORIGIN" : "DENY");
    return nueva;
  } catch {
    return respuesta;
  }
}

// Páginas públicas que el panel (/admin/panel) muestra dentro de un <iframe> del MISMO dominio:
// el formulario de acreditaciones y el calendario de reuniones. Para ellas frame-ancestors pasa de
// 'none' a 'self' y X-Frame-Options de DENY a SAMEORIGIN; el resto de la CSP queda como estaba.
const RUTAS_MARCO_PANEL = /^\/(acreditacion|reuniones)(\.html)?\/?$/;

function permitirMarcoMismoOrigen(respuesta, url, metodo) {
  try {
    if (metodo !== "GET" || !/^\/reuniones(\.html)?\/?$/.test(url.pathname) || respuesta.status !== 200) return respuesta;
    if (!(respuesta.headers.get("Content-Type") || "").includes("text/html")) return respuesta;
    const nueva = new Response(respuesta.body, respuesta);
    const csp = nueva.headers.get("Content-Security-Policy");
    if (csp) nueva.headers.set("Content-Security-Policy", csp.replace(/frame-ancestors\s+'none'/, "frame-ancestors 'self'"));
    nueva.headers.set("X-Frame-Options", "SAMEORIGIN");
    return nueva;
  } catch {
    return respuesta;
  }
}

const manejadorPrincipal = {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname;

    // ============================================================
    // RUTAS PRIVADAS: el código del Worker y la configuración de despliegue
    // viven dentro de la carpeta de assets (wrangler.jsonc usa directory ".").
    // .assetsignore ya los excluye del despliegue; esto es la SEGUNDA barrera
    // por si alguien lo toca o se despliega sin él: se responde 404 ANTES de
    // llegar a env.ASSETS.fetch(), sea cual sea la mayúscula/minúscula o el
    // truco de codificación (%2e, doble barra, etc.).
    // ============================================================
    if (esRutaPrivada(path)) {
      return new Response("Not found", {
        status: 404,
        headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" },
      });
    }

    // www -> dominio sin www (301): una sola versión indexable. Lo ideal es además una
    // Redirect Rule en Cloudflare; esto solo actúa si el tráfico de www llega al worker.
    // DOMINIO PRINCIPAL = elotrofutbol.eu. www.elotrofutbol.eu se redirige al principal (elotrofutbol.eu).
    // conservando ruta
    // y parámetros: 301 para GET/HEAD (así Google traspasa el posicionamiento) y 308 para el resto
    // (no cambia POST a GET). /cdn-cgi/ no se toca: es de Cloudflare, no del sitio.
    if (HOSTS_A_REDIRIGIR_AL_PRINCIPAL.has(url.hostname) && !path.startsWith("/cdn-cgi/")) {
      url.protocol = "https:";
      url.hostname = HOST_PRINCIPAL;
      url.port = "";
      const esLectura = request.method === "GET" || request.method === "HEAD";
      return Response.redirect(url.toString(), esLectura ? 301 : 308);
    }

    // ============================================================
    // MODO MANTENIMIENTO TEMPORAL (sitio / Pages)
    //
    // Se activa/desactiva con la variable de entorno MAINTENANCE_MODE
    // de ESTE proyecto de Cloudflare Pages (Settings > Environment
    // variables aquí, no en el Worker de la API). Al ponerla en "true"
    // se sirve esta pantalla en vez del sitio para TODAS las rutas,
    // salvo el bypass con el header X-Maintenance-Bypass (para poder
    // seguir probando) y los propios assets/rutas admin si se decide
    // no bloquear el panel.
    // ============================================================
    if (
      env.MAINTENANCE_MODE === "true" &&
      request.headers.get("X-Maintenance-Bypass") !== env.MAINTENANCE_BYPASS_SECRET &&
      // Dejamos pasar los propios recursos estáticos (css, js, imágenes,
      // favicon...) sin bloquearlos: si no, la propia pantalla de
      // mantenimiento no podría cargar su logo ni sus estilos, porque
      // esas peticiones también entrarían por esta rama y recibirían el
      // HTML de mantenimiento en vez del archivo real que piden.
      !/\.(css|js|mjs|png|jpe?g|gif|svg|webp|ico|woff2?|ttf|eot|json|xml|txt|map)$/i.test(path)
    ) {
      // Servimos el archivo real public/mantenimiento.html (en vez de
      // generar HTML aquí) para que solo haya UNA plantilla de
      // mantenimiento que editar en el sitio, y ademas se pueda ir
      // editando visualmente sin tocar este worker. Pedimos el asset con
      // env.ASSETS.fetch en vez de redirigir, asi la URL que ve la
      // persona en el navegador no cambia (sigue siendo la que pidio).
      const mantenimientoUrl = new URL("/mantenimiento.html", url);
      // Petición GET limpia y nueva (sin heredar método/cabeceras/body de
      // la request original) para evitar que env.ASSETS.fetch se
      // confunda con algo de la petición real (p.ej. si era POST, o
      // llevaba un body ya consumido).
      const respuesta = await env.ASSETS.fetch(mantenimientoUrl.toString());
      let html = await respuesta.text();
      // Inyectamos el instante REAL de inicio del mantenimiento (fijado
      // por set-mantenimiento.sh en MAINTENANCE_DESDE al activar) para
      // que la barra de progreso de mantenimiento.html calcule el %
      // real transcurrido, igual para todo el mundo, en vez de asumir
      // un ciclo fijo -- ver comentarios en mantenimiento.html. Si la
      // variable no está fijada (activación manual desde el dashboard
      // sin pasar por el script), el placeholder se sustituye por
      // cadena vacía y el propio HTML cae a su fallback.
      html = html.replace(
        "__MAINTENANCE_DESDE_ISO__",
        escapeHtmlMantenimiento(env.MAINTENANCE_DESDE || "")
      );
      return new Response(html, {
        status: 503,
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Retry-After": "3600",
          "Cache-Control": "no-store",
        },
      });
    }

    // --- Sitemaps y RSS: se piden a la API y se sirven en este dominio ---
    if (request.method === "GET" && FEEDS_API[path]) {
      return servirFeedDesdeApi(path, ctx);
    }
    if (request.method === "GET" && RSS_FILTRADO_RE.test(path)) {
      return servirFeedDesdeApi(path, ctx, CFG_RSS_FILTRADO);
    }

    if (request.method === "GET" && path === "/sitemap-index.xml") return sitemapIndice();

    // Las eliminatorias viven en la clasificación: 301 real en vez de la redirección por JavaScript.
    if (request.method === "GET" && /^\/eliminatorias(\.html)?\/?$/.test(path)) {
      const compElim = (url.searchParams.get("c") || "").trim();
      return Response.redirect(`${url.origin}/clasificacion${/^[a-z0-9_-]{1,40}$/i.test(compElim) ? `?cat=${encodeURIComponent(compElim)}` : ""}`, 301);
    }

    // --- URL bonita: /futbol/{categoria}/{slug} -> sirve noticia ---
    // IMPORTANTE: se reescribe hacia "/noticia" (SIN extensión .html).
    // Con html_handling "auto-trailing-slash", la URL canónica de un
    // archivo público/noticia.html es "/noticia" (sin extensión): pedir
    // "/noticia.html" explícitamente hace que Cloudflare Pages devuelva
    // su propio 307 automático hacia "/noticia" en vez de servir el
    // archivo directamente (ver tabla en la documentación de
    // "html_handling"). Ese 307 automático de Cloudflare, sumado a nuestra
    // reescritura interna, es lo que producía el bucle infinito
    // ("elotrofutbol.eu te ha redirigido demasiadas veces"), incluso
    // ya sin ningún 301 propio en este archivo. Pidiendo directamente la
    // ruta canónica "/noticia" evitamos que Cloudflare tenga que redirigir
    // nada, ni siquiera internamente.
    const matchBonita = path.match(/^\/futbol\/([^/]+)\/([^/]+)\/?$/);
    if (matchBonita && request.method === "GET") {
      // Consolida en una sola URL las variantes con "_" o mayúsculas
      // (/futbol/segunda_federacion/x -> /futbol/segunda-federacion/x):
      // con el canonical antiguo Google pudo indexar la versión con "_".
      // 301 permanente; la forma normalizada es estable, así que no puede
      // formar bucle con esta misma regla.
      let categoriaSegmento = matchBonita[1];
      try { categoriaSegmento = decodeURIComponent(categoriaSegmento); } catch { /* se deja tal cual */ }
      const categoriaNormalizada = categoriaUrlSlugWorker(categoriaSegmento);
      if (categoriaNormalizada !== categoriaSegmento) {
        const destino = new URL(url);
        destino.pathname = `/futbol/${encodeURIComponent(categoriaNormalizada)}/${matchBonita[2]}`;
        return Response.redirect(destino.toString(), 301);
      }
      let slug = matchBonita[2];
      try { slug = decodeURIComponent(slug); } catch { return servir404Real(env, url.toString()); }
      const noticiaUrl = new URL("/noticia", url);
      noticiaUrl.searchParams.set("slug", slug);
      // Conserva otros parámetros que ya podía llevar la noticia bonita
      // (por ejemplo "lang" o "preview"), aparte de "slug".
      for (const [k, v] of url.searchParams) {
        if (k !== "slug") noticiaUrl.searchParams.set(k, v);
      }
      const noticiaRequest = new Request(noticiaUrl.toString(), request);
      const esBot = esUserAgentBot(request.headers.get("User-Agent"));
      return servirNoticiaConSeo(noticiaRequest, env, slug, noticiaUrl.searchParams.get("lang"), esBot, ctx, request.url);
    }

    // --- URL bonita: /galeria/{slug} -> sirve galeria.html ---
    // Mismo patrón que /futbol/{categoria}/{slug} de arriba: se reescribe
    // internamente hacia "/galeria" (sin extensión, mismo motivo de la
    // ruta canónica de Pages explicado arriba) con el slug como query
    // param, sin redirigir el navegador. galeria.html lee el slug de la
    // URL real que le llega (searchParams o, si faltara, del propio
    // pathname) así que no hace falta tocarlo aquí. A diferencia de la
    // noticia, esta ruta no lleva SEO renderizado en servidor (Fase 2 no
    // lo pedía): el título/descripción se fijan por JS con fijarSeoBasico
    // una vez cargados los datos del partido, igual que en resultados.html.
    const matchGaleria = path.match(/^\/galeria\/([^/]+)\/?$/);
    if (matchGaleria && request.method === "GET") {
      let slug = matchGaleria[1];
      try { slug = decodeURIComponent(slug); } catch { /* se deja tal cual */ }
      const galeriaUrl = new URL("/galeria", url);
      galeriaUrl.searchParams.set("slug", slug);
      const galeriaRequest = new Request(galeriaUrl.toString(), request);
      const respuestaGaleria = await env.ASSETS.fetch(galeriaRequest);
      // Bots conocidos: <head> y metadatos reales de la galería (y 404 real si
      // no existe, en vez de un 200 vacío).
      if (esUserAgentBot(request.headers.get("User-Agent")) && slug.length <= 160
          && respuestaGaleria.status === 200 && (respuestaGaleria.headers.get("Content-Type") || "").includes("text/html")) {
        const datosGaleria = await obtenerJsonApiParaBot(`/api/results/galeria/${encodeURIComponent(slug)}`);
        if (datosGaleria && datosGaleria.noExiste) return servir404Real(env, url.toString());
        if (datosGaleria && datosGaleria.partido) {
          const htmlGaleria = inyectarGaleriaParaBot(await respuestaGaleria.text(), slug, datosGaleria.partido, datosGaleria.grupos, datosGaleria.portada);
          const headersGaleria = new Headers(respuestaGaleria.headers);
          headersGaleria.delete("Content-Length");
          headersGaleria.set("Vary", "User-Agent");
          return new Response(htmlGaleria, { status: 200, headers: headersGaleria });
        }
      }
      return respuestaGaleria;
    }

    // --- URL bonita: /etiqueta/{slug} -> sirve etiqueta.html ---
    // Igual que /galeria/{slug}: se reescribe internamente hacia "/etiqueta" con el slug
    // como query param (etiqueta.html también lee el slug del pathname). Los bots reciben
    // <head> y listado reales, y un 404 real si la etiqueta no existe.
    const matchEtiqueta = path.match(/^\/etiqueta\/([^/]+)\/?$/);
    if (matchEtiqueta && request.method === "GET") {
      let slugEt = matchEtiqueta[1];
      try { slugEt = decodeURIComponent(slugEt); } catch { /* se deja tal cual */ }
      const etiquetaUrl = new URL("/etiqueta", url);
      etiquetaUrl.searchParams.set("e", slugEt);
      const respuestaEtiqueta = await env.ASSETS.fetch(new Request(etiquetaUrl.toString(), request));
      if (esUserAgentBot(request.headers.get("User-Agent")) && /^[A-Za-z0-9%_-]{1,80}$/.test(slugEt)
          && respuestaEtiqueta.status === 200 && (respuestaEtiqueta.headers.get("Content-Type") || "").includes("text/html")) {
        const datosEt = await obtenerJsonApiParaBot(`/api/etiquetas/${encodeURIComponent(slugEt)}`);
        if (datosEt && datosEt.noExiste) return servir404Real(env, url.toString());
        if (datosEt && datosEt.etiqueta) {
          // El slug canónico puede diferir del pedido (mayúsculas, acentos): se anuncia el canónico.
          const listaEt = await obtenerJsonApiParaBot(`/api/articles?etiqueta=${encodeURIComponent(datosEt.etiqueta.slug)}&limit=30`);
          const htmlEt = inyectarEtiquetaParaBot(await respuestaEtiqueta.text(), datosEt.etiqueta, datosEt.indexable !== false, listaEt && listaEt.articles);
          const headersEt = new Headers(respuestaEtiqueta.headers);
          headersEt.delete("Content-Length");
          headersEt.set("Vary", "User-Agent");
          return new Response(htmlEt, { status: 200, headers: headersEt });
        }
      }
      return respuestaEtiqueta;
    }

    // --- /comunicados y /comunicados/{slug}: comunicados oficiales -> sirve comunicados.html ---
    // El detalle se reescribe internamente hacia "/comunicados" con el slug en ?c= (la página también
    // lee el slug del pathname). Los bots reciben <head> y texto reales, y un 404 real si no existe o
    // es un borrador. OJO: "/comunicados/admin" y "/comunicados/fijado" no son páginas (son de la API).
    const matchComunicado = path.match(/^\/comunicados(?:\/([^/]+))?\/?$/);
    if (matchComunicado && request.method === "GET") {
      let slugCom = matchComunicado[1] || "";
      try { slugCom = decodeURIComponent(slugCom); } catch { /* se deja tal cual */ }
      const comUrl = new URL("/comunicados", url);
      comUrl.search = "";
      if (slugCom) comUrl.searchParams.set("c", slugCom);
      const respuestaCom = await env.ASSETS.fetch(new Request(comUrl.toString(), request));
      const esHtmlCom = respuestaCom.status === 200 && (respuestaCom.headers.get("Content-Type") || "").includes("text/html");
      if (esUserAgentBot(request.headers.get("User-Agent")) && esHtmlCom) {
        const varianteCom = varianteSocialDeRequest(request, true);
        // Un reintento: si la API tarda o falla una vez, el rastreador se llevaría la tarjeta genérica.
        const apiCom = async (ruta) => (await obtenerJsonApiParaBot(ruta)) || (await obtenerJsonApiParaBot(ruta));
        if (!slugCom) {
          const listaCom = await apiCom("/api/comunicados");
          if (listaCom && Array.isArray(listaCom.items)) {
            const headersLc = new Headers(respuestaCom.headers);
            headersLc.delete("Content-Length");
            headersLc.set("Vary", "User-Agent");
            return new Response(inyectarComunicadosListadoParaBot(await respuestaCom.text(), listaCom.items, varianteCom), { status: 200, headers: headersLc });
          }
        } else if (/^[\w-]{1,80}$/.test(slugCom)) {
          const datosCom = await apiCom(`/api/comunicados/${encodeURIComponent(slugCom)}`);
          if (datosCom && datosCom.noExiste) return servir404Real(env, url.toString());
          if (datosCom && datosCom.item) {
            const headersCom = new Headers(respuestaCom.headers);
            headersCom.delete("Content-Length");
            headersCom.set("Vary", "User-Agent");
            return new Response(inyectarComunicadoParaBot(await respuestaCom.text(), datosCom.item, varianteCom), { status: 200, headers: headersCom });
          }
        } else {
          return servir404Real(env, url.toString());
        }
      }
      return respuestaCom;
    }

    // --- /autor?id=...: perfil del autor con metadatos y noticias para bots.
    if (path === "/autor" && request.method === "GET" && esUserAgentBot(request.headers.get("User-Agent"))) {
      const idAutor = (url.searchParams.get("id") || "").trim();
      if (/^[A-Za-z0-9_-]{1,64}$/.test(idAutor)) {
        const respuestaAutor = await env.ASSETS.fetch(request);
        if (respuestaAutor.status === 200 && (respuestaAutor.headers.get("Content-Type") || "").includes("text/html")) {
          const datosAutor = await obtenerJsonApiParaBot(`/api/autores/${encodeURIComponent(idAutor)}`);
          if (datosAutor && datosAutor.noExiste) return servir404Real(env, url.toString());
          if (datosAutor && datosAutor.autor) {
            const htmlAutor = inyectarAutorParaBot(await respuestaAutor.text(), idAutor, datosAutor.autor, datosAutor.articulos);
            const headersAutor = new Headers(respuestaAutor.headers);
            headersAutor.delete("Content-Length");
            headersAutor.set("Vary", "User-Agent");
            return new Response(htmlAutor, { status: 200, headers: headersAutor });
          }
        }
        return respuestaAutor;
      }
    }

    // --- /minuto-a-minuto?id=N: para bots y redes sociales, metadatos reales del
    // partido (ver "MINUTO A MINUTO: METADATOS REALES PARA BOTS"). El resto
    // de peticiones pasan igual que antes.
    if ((path === "/minuto-a-minuto" || path === "/minuto-a-minuto.html") && request.method === "GET"
        && esUserAgentBot(request.headers.get("User-Agent"))) {
      const idMam = (url.searchParams.get("id") || "").trim();
      if (/^\d{1,9}$/.test(idMam)) {
        const respuestaMam = await env.ASSETS.fetch(request);
        if (respuestaMam.status === 200 && (respuestaMam.headers.get("Content-Type") || "").includes("text/html")) {
          // Partido y eventos a la vez (dos consultas sencillas en la API): los goles y las
          // expulsiones salen en el HTML que lee el bot. Si los eventos fallan, se sirve sin ellos.
          const [datosMam, datosEventosMam] = await Promise.all([
            obtenerJsonApiParaBot(`/api/results/${idMam}?ligero=1`),
            obtenerJsonApiParaBot(`/api/results/${idMam}/eventos`),
          ]);
          if (datosMam && datosMam.noExiste) return servir404Real(env, url.toString());
          if (datosMam && datosMam.resultado) {
            const eventosMam = datosEventosMam && Array.isArray(datosEventosMam.eventos) ? datosEventosMam.eventos : [];
            const htmlMam = inyectarMinutoAMinutoParaBot(await respuestaMam.text(), idMam, datosMam.resultado, eventosMam);
            const headersMam = new Headers(respuestaMam.headers);
            headersMam.delete("Content-Length");
            headersMam.set("Vary", "User-Agent");
            return new Response(htmlMam, { status: 200, headers: headersMam });
          }
        }
        return respuestaMam;
      }
      // Sin id válido la página solo dice «enlace no válido»: nada que indexar. Se deja
      // pasar tal cual pero con X-Robots-Tag, para que no entre en el índice como página vacía.
      const respuestaMamSinId = await env.ASSETS.fetch(request);
      if (respuestaMamSinId.status === 200) {
        const headersSinId = new Headers(respuestaMamSinId.headers);
        headersSinId.set("X-Robots-Tag", "noindex, follow");
        headersSinId.set("Vary", "User-Agent");
        return new Response(respuestaMamSinId.body, { status: 200, headers: headersSinId });
      }
      return respuestaMamSinId;
    }
    // --- Jugadores y plantillas: todo sale de los ficheros de Flashscore (ver «FICHAS DE JUGADOR
    // Y PLANTILLAS»). Los enlaces antiguos a fichas de la redacción (?j=...) van a las estadísticas.
    if (path === "/sitemap-jugadores.xml" && request.method === "GET") return sitemapJugadores(env, url.origin);
    if ((path === "/jugador" || path === "/jugador.html") && request.method === "GET") {
      const compJug = (url.searchParams.get("c") || "").trim();
      const idJug = (url.searchParams.get("f") || "").trim();
      if (!idJug && url.searchParams.get("j")) {
        return Response.redirect(`${url.origin}/estadisticas${COMPETICIONES_STATS_BOT[compJug] ? "?c=" + compJug : ""}`, 301);
      }
      if (COMPETICIONES_STATS_BOT[compJug] && idJug && esUserAgentBot(request.headers.get("User-Agent"))) {
        const [pagina, datos] = await Promise.all([env.ASSETS.fetch(request), leerDatosEstaticos(env, url.origin, `/data/estadisticas/${compJug}.json`)]);
        if (pagina.status !== 200 || !datos) return pagina;
        const jug = (datos.jugadores || []).find((x) => x.id === idJug);
        if (!jug) return servir404Real(env, url.toString());
        const cab = new Headers(pagina.headers);
        cab.delete("Content-Length");
        cab.set("Vary", "User-Agent");
        return new Response(inyectarFichaJugadorParaBot(await pagina.text(), compJug, jug), { status: 200, headers: cab });
      }
    }
    if ((path === "/plantilla" || path === "/plantilla.html") && request.method === "GET"
        && esUserAgentBot(request.headers.get("User-Agent"))) {
      const compPl = (url.searchParams.get("c") || "").trim();
      const clubPl = (url.searchParams.get("club") || "").trim().slice(0, 120);
      const liga = COMPETICIONES_STATS_BOT[compPl] && clubPl ? await leerDatosEstaticos(env, url.origin, `/data/estadisticas/${compPl}.json`) : null;
      const info = liga && (liga.clubes || []).find((c) => c.c === clubPl);
      const doc = info ? await leerDatosEstaticos(env, url.origin, `/data/jugadores/${info.s}.json`) : null;
      const pagina = await env.ASSETS.fetch(request);
      if (pagina.status !== 200 || !doc || !Array.isArray(doc.jugadores)) return pagina;
      const cab = new Headers(pagina.headers);
      cab.delete("Content-Length");
      cab.set("Vary", "User-Agent");
      return new Response(inyectarPlantillaParaBot(await pagina.text(), compPl, clubPl, info.s, doc), { status: 200, headers: cab });
    }

    // --- Formato antiguo /noticia.html?slug=... o /noticia?slug=...,
    // se lleva con 301 a la URL bonita si la noticia está publicada (ver
    // redireccionCanonicaNoticia); si no, se sirve con el SEO en servidor.
    if ((path === "/noticia" || path === "/noticia.html") && request.method === "GET") {
      // La previsualización del editor no tiene slug porque el artículo
      // todavía no está publicado. Debe servirse la plantilla noticia.html
      // para que ella lea el contenido temporal de sessionStorage/localStorage.
      // Antes este caso caía en el 404 real de abajo.
      if (url.searchParams.get("preview") === "1") {
        // El visor del panel (/admin/previsualizar.html, con marcos de iPhone, iPad y
        // portátil) incrusta esta página en un <iframe> del MISMO dominio. Solo para
        // esta variante (?preview=1, que no es indexable ni lleva datos reales) se
        // relaja frame-ancestors de 'none' a 'self': ningún sitio de terceros puede
        // incrustarla, y el resto de la CSP queda exactamente como la entrega _headers.
        const respuestaPrev = await env.ASSETS.fetch(request);
        const cabPrev = new Headers(respuestaPrev.headers);
        const cspPrev = cabPrev.get("Content-Security-Policy");
        if (cspPrev) {
          cabPrev.set("Content-Security-Policy", cspPrev.replace(/frame-ancestors\s+'none'/, "frame-ancestors 'self'"));
        }
        cabPrev.set("X-Frame-Options", "SAMEORIGIN");
        return new Response(respuestaPrev.body, { status: respuestaPrev.status, statusText: respuestaPrev.statusText, headers: cabPrev });
      }
      const slug = url.searchParams.get("slug");
      if (slug) {
        const esBot = esUserAgentBot(request.headers.get("User-Agent"));
        return servirNoticiaConSeo(request, env, slug, url.searchParams.get("lang"), esBot, ctx, request.url);
      }
      // /noticia sin ?slug= no es una página: 404 real en vez de un 200 vacío (soft 404).
      return servir404Real(env, url.toString());
    }

    // --- /formulario?f=<slug>: igual que antes, pero con etiquetas Open Graph/Twitter para que el
    // enlace salga con foto y texto al compartirlo (ver "previsualización al compartir el enlace").
    if (path === "/formulario" && request.method === "GET" && url.searchParams.get("f")) {
      return servirFormularioConPreview(request, env, url);
    }

    // --- /noticias-rapidas?nr=<id>: la misma página, pero con titular, subtitular y foto de esa
    // noticia rápida en las etiquetas Open Graph/Twitter para que el enlace salga bien en redes.
    if ((path === "/noticias-rapidas" || path === "/noticias-rapidas.html") && request.method === "GET" && url.searchParams.get("nr")) {
      return servirNoticiaRapidaConPreview(request, env, url, ctx);
    }

    const ogRumor = /^\/og\/rumor\/(\d{1,9})\.png$/.exec(path);
    if (ogRumor && (request.method === "GET" || request.method === "HEAD")) return servirOgRumor(request, env, ctx, ogRumor[1]);
    if ((path === "/rumores" || path === "/rumores.html") && request.method === "GET" && url.searchParams.get("r")) {
      return servirRumorConPreview(request, env, url);
    }

    // --- /calendario: para bots conocidos se prepintan próximos partidos y
    // últimos resultados (ver inyectarCalendarioParaBot). Lectores: igual que antes.
    if ((path === "/calendario" || path === "/calendario.html") && request.method === "GET" && esUserAgentBot(request.headers.get("User-Agent"))) {
      const respuestaCal = await env.ASSETS.fetch(request);
      if (respuestaCal.status === 200 && (respuestaCal.headers.get("Content-Type") || "").includes("text/html")) {
        const datosCal = await obtenerPartidosPortadaParaBot();
        if (datosCal.proximos.length || datosCal.resultados.length) {
          const htmlCal = inyectarCalendarioParaBot(await respuestaCal.text(), datosCal);
          const headersCal = new Headers(respuestaCal.headers);
          headersCal.delete("Content-Length");
          headersCal.set("Vary", "User-Agent");
          return new Response(htmlCal, { status: 200, headers: headersCal });
        }
      }
      return respuestaCal;
    }

    // --- /categoria?cat=...[&club=...]: para bots conocidos se sirve con
    // título, canonical y enlaces a las noticias ya pintados (ver
    // "CATEGORÍAS Y FICHAS DE CLUB PREPINTADAS PARA BOTS"). El resto de
    // peticiones (lectores, o sin parámetro "cat") pasan igual que antes.
    if (path === "/categoria" && request.method === "GET" && esUserAgentBot(request.headers.get("User-Agent"))) {
      const cat = (url.searchParams.get("cat") || "").trim();
      const clubParam = (url.searchParams.get("club") || "").trim();
      if (/^[a-z0-9_-]{1,40}$/i.test(cat) && clubParam.length <= 80) {
        const respuestaCat = await env.ASSETS.fetch(request);
        if (respuestaCat.status === 200 && (respuestaCat.headers.get("Content-Type") || "").includes("text/html")) {
          const paginaCat = paginaDeUrl(url);
          const articulosCat = await obtenerNoticiasCategoriaParaBot(cat.toLowerCase(), clubParam, paginaCat);
          if (articulosCat.length) {
            const htmlCat = inyectarCategoriaParaBot(await respuestaCat.text(), cat.toLowerCase(), clubParam, articulosCat, paginaCat);
            const headersCat = new Headers(respuestaCat.headers);
            headersCat.delete("Content-Length");
            headersCat.set("Vary", "User-Agent");
            return new Response(htmlCat, { status: 200, headers: headersCat });
          }
          // La API respondió bien y no hay nada publicado: una categoría inventada o una página que no
          // existe es un 404 real; una sección o un club conocidos pero aún vacíos, noindex por ahora.
          if (!articulosCat.fallo) {
            if ((!clubParam && !CATEGORIAS_ETIQUETA_WORKER[cat.toLowerCase()]) || paginaCat > 1) return servir404Real(env, url.toString());
            const headersVacia = new Headers(respuestaCat.headers);
            headersVacia.set("X-Robots-Tag", "noindex, follow");
            headersVacia.set("Vary", "User-Agent");
            return new Response(respuestaCat.body, { status: 200, headers: headersVacia });
          }
        }
        return respuestaCat;
      }
    }

    // --- "/" (portada): igual tratamiento que /widgets.html
    // y /admin/panel.html de aquí abajo, y por el mismo motivo -- Cloudflare
    // Pages ignora _headers en cualquier ruta que pase por este Worker, así
    // que la CSP global de _headers (frame-ancestors 'none') es la que
    // siempre llegaba al navegador para la portada, JAMÁS la excepción.
    // widgets.html embebe la portada en vivo dentro de un <iframe> como
    // vista previa de los widgets (ver más abajo, frame-src ya incluye
    // "elotrofutbol.eu"), pero frame-src solo gobierna lo que la página
    // que EMBEBE tiene permitido cargar en su iframe -- quien decide si esa
    // página puede SER embebida es su propia cabecera frame-ancestors. Con
    // "none" en la portada, el navegador bloqueaba el framing igualmente
    // (ERR_BLOCKED_BY_RESPONSE / "violates ... frame-ancestors 'none'"), sin
    // importar lo permisivo que fuera widgets.html. Aquí se relaja SOLO
    // para la portada, a 'self' (se deja embeber por el propio dominio,
    // nunca por terceros), igual que ya se hace con /admin/panel.html.
    if ((path === "/" || path === "/index.html") && request.method === "GET") {
      const esBotPortada = esUserAgentBot(request.headers.get("User-Agent"));
      // Lectores reales: se pide a ASSETS sin cabeceras condicionales (si no, un
      // 304 haría reutilizar una copia en caché sin el hero adelantado) y a la
      // vez se obtiene el hero destacado. Cualquier fallo -> portada de siempre.
      let reqPortada = request;
      if (!esBotPortada && (request.headers.has("If-None-Match") || request.headers.has("If-Modified-Since"))) {
        const hCond = new Headers(request.headers);
        hCond.delete("If-None-Match");
        hCond.delete("If-Modified-Since");
        reqPortada = new Request(request, { headers: hCond });
      }
      const [respuesta, heroEdge] = await Promise.all([
        env.ASSETS.fetch(reqPortada),
        esBotPortada ? Promise.resolve(null) : obtenerHeroEdge(ctx).catch(() => null),
      ]);
      const nuevas = new Headers(respuesta.headers);
      nuevas.delete("Content-Security-Policy");
      nuevas.delete("X-Frame-Options");
      nuevas.set(
        "Content-Security-Policy",
        construirCSP({ wikipedia: true, frameAncestors: "'self'" })
      );
      nuevas.set("X-Frame-Options", "SAMEORIGIN");
      // Solo para bots conocidos: se pintan en el HTML los enlaces a las
      // últimas noticias (ver "PORTADA PREPINTADA PARA BOTS").
      let cuerpoPortada = respuesta.body;
      if (esUserAgentBot(request.headers.get("User-Agent")) && (respuesta.headers.get("Content-Type") || "").includes("text/html")) {
        const [articulos, partidosBot] = await Promise.all([
          obtenerUltimasNoticiasParaBot(),
          obtenerPartidosPortadaParaBot(),
        ]);
        if (articulos.length || partidosBot.proximos.length || partidosBot.resultados.length) {
          let htmlPortada = await respuesta.text();
          if (articulos.length) htmlPortada = inyectarPortadaParaBot(htmlPortada, articulos);
          htmlPortada = inyectarPartidosPortadaParaBot(htmlPortada, partidosBot);
          cuerpoPortada = htmlPortada;
          nuevas.delete("Content-Length");
        }
      }
      // Lectores reales: hero adelantado (ver "HERO DE LA PORTADA ADELANTADO EN EL BORDE").
      if (heroEdge && respuesta.status === 200 && (respuesta.headers.get("Content-Type") || "").includes("text/html")) {
        try {
          const htmlOriginal = await respuesta.text();
          const htmlHero = inyectarHeroEdge(htmlOriginal, heroEdge);
          if (htmlHero !== htmlOriginal) {
            cuerpoPortada = htmlHero;
            nuevas.delete("Content-Length");
            nuevas.delete("ETag");
            nuevas.delete("Last-Modified");
          } else {
            cuerpoPortada = htmlOriginal;
          }
        } catch (_) {
          // el body ya se consumió: se vuelve a pedir la portada intacta.
          const respuestaIntacta = await env.ASSETS.fetch(reqPortada);
          cuerpoPortada = respuestaIntacta.body;
        }
      }
      nuevas.set("Vary", "User-Agent");
      return new Response(cuerpoPortada, { status: respuesta.status, headers: nuevas });
    }

    // --- /widgets.html: cabeceras de seguridad puestas A MANO aquí.
    // Cloudflare Pages IGNORA por completo el archivo _headers en
    // cualquier ruta que pase por este _worker.js (documentado: "Custom
    // headers defined in the _headers file are not applied to responses
    // generated by Pages Functions" — y un _worker.js en modo "advanced"
    // cuenta como tal), así que la excepción de CSP que se había escrito
    // en public/_headers para permitir que esta página se auto-embeba en
    // un <iframe> (su vista previa en vivo de los widgets) nunca llegaba
    // a aplicarse: el navegador seguía recibiendo la CSP por defecto sin
    // "elotrofutbol.eu" en frame-src y bloqueaba el iframe. La única
    // forma fiable de fijar cabeceras aquí es construir la Response a
    // mano, como se hace ya arriba con /mantenimiento.html.
    //
    // OJO: Cloudflare Pages redirige automáticamente /widgets.html →
    // /widgets (307, "clean URLs") ANTES de que este Worker vea la
    // petición otra vez ya sin extensión -- comprobar solo
    // "/widgets.html" nunca coincidía con la petición real que llegaba
    // al navegador tras seguir la redirección, así que esta rama nunca
    // se ejecutaba y la respuesta acababa saliendo directamente de
    // env.ASSETS.fetch() con el _headers "global" (el que NO tiene
    // api.elotrofutbol.eu en frame-src). Por eso hay que cubrir las
    // dos variantes de la ruta.
    //
    // OJO 2: widgets.html ya no auto-embebe el sitio: la vista previa
    // carga /widgets/* desde el worker de la API (ORIGEN_WIDGETS =
    // "https://api.elotrofutbol.eu" en widgets.html), que SÍ sirve
    // HTML embebible. Por eso frame-src tiene que incluir
    // "api.elotrofutbol.eu"; sin él el navegador bloquea las cuatro
    // vistas previas con ERR_BLOCKED_BY_CSP. "elotrofutbol.eu" se
    // mantiene por compatibilidad con la vista previa anterior.
    if ((path === "/widgets.html" || path === "/widgets") && request.method === "GET") {
      const respuesta = await env.ASSETS.fetch(request);
      const nuevas = new Headers(respuesta.headers);
      // delete() explícito antes de set(): por si env.ASSETS.fetch()
      // devolviera más de un valor para esta cabecera (algo que new
      // Headers().set() normalmente evita, pero que hemos visto
      // ocurrir en curl -D contra el dominio real: dos líneas
      // "content-security-policy" distintas en la misma respuesta).
      // Borrar y volver a poner garantiza que solo quede la nuestra.
      nuevas.delete("Content-Security-Policy");
      nuevas.set(
        "Content-Security-Policy",
        construirCSP({ frameSrcExtra: ["https://elotrofutbol.eu", "https://www.elotrofutbol.eu", "https://elotrofutbol.eu", "https://api.elotrofutbol.eu", "https://api.elotrofutbol.eu"] })
      );
      return new Response(respuesta.body, { status: respuesta.status, headers: nuevas });
    }

    // --- /podcast: reproductores incrustados (YouTube, Spotify, iVoox) y audio .mp3 https.
    // Se fija aquí porque las rutas que pasan por este Worker no garantizan el _headers.
    if ((path === "/podcast.html" || path === "/podcast") && request.method === "GET") {
      const respuesta = await env.ASSETS.fetch(request);
      if (respuesta.status !== 200) return respuesta;
      const nuevas = new Headers(respuesta.headers);
      nuevas.delete("Content-Security-Policy");
      nuevas.set(
        "Content-Security-Policy",
        construirCSP({ frameSrcExtra: ["https://www.youtube-nocookie.com", "https://open.spotify.com", "https://www.ivoox.com"] })
          .replace(/media-src ([^;]*)/, "media-src $1 https:")
      );
      return new Response(respuesta.body, { status: respuesta.status, headers: nuevas });
    }

    // --- /admin/previsualizar.html: visor de previsualización con marcos de dispositivo.
    // Incrusta /noticia?preview=1 en un <iframe> propio, y la CSP global lleva un
    // frame-src sin 'self' (solo terceros), así que aquí se añade 'self' a frame-src.
    // Igual que el resto de rutas de este Worker, se fija a mano porque Pages ignora
    // _headers en las rutas que pasan por aquí.
    if ((path === "/admin/previsualizar.html" || path === "/admin/previsualizar") && request.method === "GET") {
      const respuestaVisor = await env.ASSETS.fetch(request);
      const cabVisor = new Headers(respuestaVisor.headers);
      const cspVisor = cabVisor.get("Content-Security-Policy");
      if (cspVisor) {
        cabVisor.set("Content-Security-Policy", cspVisor.replace(/frame-src\s+/, "frame-src 'self' "));
      }
      return new Response(respuestaVisor.body, { status: respuestaVisor.status, statusText: respuestaVisor.statusText, headers: cabVisor });
    }

    // --- /admin/panel.html: su CSP/X-Frame-Options se fijan aquí a mano
    // porque Cloudflare Pages ignora _headers en rutas que pasan por este
    // Worker (ver /widgets.html más arriba).
    if ((path === "/admin/panel.html" || path === "/admin/panel") && request.method === "GET") {
      const respuesta = await env.ASSETS.fetch(request);
      const nuevas = new Headers(respuesta.headers);
      nuevas.delete("Content-Security-Policy");
      nuevas.delete("X-Frame-Options");
      nuevas.set(
        "Content-Security-Policy",
        construirCSP({ permitirEval: false, frameAncestors: "'self'", frameSrcExtra: ["'self'"] })
      );
      nuevas.set("X-Frame-Options", "SAMEORIGIN");
      return new Response(respuesta.body, { status: respuesta.status, headers: nuevas });
    }

    // --- Páginas con contraseñas o con tokens en la URL (acceso, cuenta,
    // recuperar-cuenta, verificar-cuenta): CSP propia y MÁS ESTRICTA que la
    // global. Aquí no se cargan redes de anuncios, Twitter, unpkg ni CDN de
    // terceros: un script de terceros en una página donde se escribe una
    // contraseña podría leerla. 'unsafe-inline' sigue siendo necesario (JS y
    // onclick inline de estas páginas) pero se quita 'unsafe-eval'.
    // Solo se permiten los orígenes de los accesos con Google / Microsoft,
    // Turnstile, las fuentes y la API. Igual que arriba, se fija a mano porque
    // Pages ignora _headers en las rutas que pasan por este Worker.
    if (/^\/(acceso|cuenta|recuperar-cuenta|verificar-cuenta)(\.html)?$/.test(path) && request.method === "GET") {
      const respuesta = await env.ASSETS.fetch(request);
      const nuevas = new Headers(respuesta.headers);
      nuevas.delete("Content-Security-Policy");
      nuevas.delete("X-Frame-Options");
      nuevas.set(
        "Content-Security-Policy",
        construirCSP({ anuncios: false })
      );
      nuevas.set("X-Frame-Options", "DENY");
      // Los enlaces de recuperar/confirmar llevan el token en la URL: ni
      // referrer hacia terceros ni copia en caché.
      if (/^\/(recuperar-cuenta|verificar-cuenta)/.test(path)) {
        nuevas.set("Referrer-Policy", "no-referrer");
        nuevas.set("Cache-Control", "no-store");
      }
      return new Response(respuesta.body, { status: respuesta.status, headers: nuevas });
    }

    // --- Todo lo demás: comportamiento normal de Pages (archivos
    // estáticos). Si alguien llega con la extensión ".html" explícita en
    // la URL, Cloudflare Pages hará su propio 307 (de una sola vez, no en
    // bucle) hacia la versión sin extensión, que es normal y esperado
    // bajo "auto-trailing-slash": no es cosa nuestra ni hay que evitarlo
    // aquí. ---
    // IMPORTANTE: env.ASSETS.fetch() puede LANZAR (rechazar la promesa)
    // o devolver un 404 con body VACÍO (0 bytes) en vez de servir
    // realmente 404.html -- ambos comportamientos han sido observados
    // en producción con run_worker_first + not_found_handling:
    // "404-page" llamado desde dentro del propio Worker. Un 404 con
    // body vacío es indistinguible para el navegador de "no hay
    // contenido", y ahí es donde Chrome/el navegador mete su PROPIA
    // pantalla de error genérica en vez de la nuestra -- eso era
    // exactamente lo que se estaba viendo. Por eso ya no se confía en
    // que este fetch, si da 404, traiga ya el body bueno: se comprueba
    // explícitamente y, si no, se fuerza servir404Real() (que sí lee el
    // body y tiene su propio fallback de emergencia).
    let respuestaFinal;
    try {
      respuestaFinal = await env.ASSETS.fetch(request);
    } catch {
      respuestaFinal = new Response(null, { status: 404 });
    }

    if (respuestaFinal.status === 404) {
      return servir404Real(env, url.toString());
    }

    // Caché de estáticos públicos (Cloudflare ignora _headers en rutas que
    // pasan por este worker, así que se fija aquí). Solo GET 200:
    //  - /css y /js CON "?v=N": la URL cambia en cada versión -> 7 días.
    //    IMPORTANTE: si se edita un JS/CSS hay que subir su ?v=, como ya
    //    se hace; sin cambio de ?v= el navegador no lo vuelve a pedir.
    //  - /img: 1 día + stale-while-revalidate 7 días.
    //  - /admin, sw.js, manifest, HTML y el resto: sin tocar.
    if (request.method === "GET" && respuestaFinal.status === 200 && !path.startsWith("/admin/")) {
      let cacheControl = null;
      if (/^\/(css|js)\//.test(path) && url.searchParams.has("v")) {
        cacheControl = "public, max-age=604800, immutable";
      } else if (/^\/img\//.test(path)) {
        cacheControl = "public, max-age=86400, stale-while-revalidate=604800";
      }
      if (cacheControl) {
        const conCache = new Headers(respuestaFinal.headers);
        conCache.set("Cache-Control", cacheControl);
        return new Response(respuestaFinal.body, { status: respuestaFinal.status, headers: conCache });
      }
    }

    return respuestaFinal;
  },
};

// ============================================================
// X-Robots-Tag EN RUTAS NO INDEXABLES
//
// Las páginas privadas/utilitarias ya llevan <meta robots noindex>, pero esa
// etiqueta solo la ve un bot que descargue y lea el HTML. La cabecera
// X-Robots-Tag vale para cualquier respuesta (también si cambia la plantilla,
// o se pide una variante con ?preview=) y es la señal más fiable.
// ============================================================
const RUTAS_NOINDEX = [
  /^\/admin(\/|$)/,
  /^\/panel(\/|\.html$|$)/,
  /^\/panel-analiticas(\.html)?$/,
  /^\/acceso(\.html)?$/,
  /^\/cuenta(\.html)?$/,
  /^\/guardadas(\.html)?$/,
  /^\/recuperar-cuenta(\.html)?$/,
  /^\/verificar-cuenta(\.html)?$/,
  /^\/contenido(\.html)?$/,
  /^\/buscar(\.html)?$/,
  /^\/estado(\.html)?$/,
  /^\/mantenimiento(\.html)?$/,
  /^\/newsletter_preview(\.html)?$/,
  /^\/formulario(\.html)?$/,
  /^\/acreditacion(\.html)?$/,
  /^\/(reuniones|reunions)(\.html)?$/,
];

// Plantillas que sin su parámetro no muestran nada («enlace no válido»): se rastrean pero no se indexan,
// para que no salgan como «Soft 404» en Search Console.
const PLANTILLAS_CON_PARAMETRO = {
  "/categoria": "cat", "/autor": "id", "/etiqueta": "e", "/jugador": "f", "/plantilla": "club", "/galeria": "slug",
};
function esPlantillaSinDatos(url) {
  const parametro = PLANTILLAS_CON_PARAMETRO[url.pathname.replace(/\.html$/, "").replace(/\/$/, "")];
  return !!parametro && !(url.searchParams.get(parametro) || "").trim();
}

function esRutaNoIndexable(url) {
  if (url.searchParams.has("preview")) return true;
  return RUTAS_NOINDEX.some((patron) => patron.test(url.pathname));
}

// BLOQUEO DE ESTADÍSTICAS: los datos de estas categorías no son correctos, así que no se sirven
// (ni las estadísticas de la liga ni las plantillas de sus clubes). Para reactivarlas: dejar la
// lista vacía y volver a poner la categoría en estadisticas.html y js/estadisticas.js.
const COMPETICIONES_BLOQUEADAS = ["segunda_federacion"];

function sinEstadisticasBloqueadas(env, origen) {
  const assets = env.ASSETS;
  const noHay = () => new Response("No disponible", { status: 404, headers: { "Cache-Control": "no-store" } });
  return {
    ...env,
    ASSETS: {
      async fetch(peticion) {
        const ruta = new URL(peticion.url || peticion, origen).pathname.toLowerCase();
        for (const comp of COMPETICIONES_BLOQUEADAS) {
          if (ruta === `/data/estadisticas/${comp}.json`) return noHay();
          if (!ruta.startsWith("/data/jugadores/")) continue;
          const r = await assets.fetch(new Request(new URL(`/data/estadisticas/${comp}.json`, origen)));
          const datos = r.ok ? await r.json().catch(() => null) : null;
          if (((datos && datos.clubes) || []).some((c) => ruta === `/data/jugadores/${c.s}.json`)) return noHay();
        }
        return assets.fetch(peticion);
      },
    },
  };
}

// Mientras se publica una versión nueva, un servidor puede dar ya la página nueva y todavía el CSS o JS viejo. Como se
// piden con ?v=<huella>, el navegador guardaba ese archivo viejo un día entero con el nombre del nuevo y la página se
// veía descolocada. Aquí se comprueba que el contenido es el de su huella (la de versionar-assets.mjs): si no lo es,
// se sirve igual, pero el navegador no puede quedárselo sin volver a preguntar.
async function noGuardarSiNoEsSuVersion(request, respuesta) {
  try {
    if (request.method !== "GET" || respuesta.status !== 200) return respuesta;
    const url = new URL(request.url);
    const v = url.searchParams.get("v");
    if (!/^[0-9a-f]{8}$/.test(v || "") || !/^\/(admin\/)?(css|js)\/.+\.(css|js)$/.test(url.pathname) || url.pathname === "/admin/js/admin.js") return respuesta;
    const cuerpo = await respuesta.clone().arrayBuffer();
    const huella = async (datos) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", datos)).slice(0, 4)].map((b) => b.toString(16).padStart(2, "0")).join("");
    let bien = (await huella(cuerpo)) === v;
    if (!bien) { // en Windows, Git puede haber cambiado los finales de línea
      const bytes = new Uint8Array(cuerpo);
      if (bytes.includes(13)) bien = (await huella(bytes.filter((b, i) => !(b === 13 && bytes[i + 1] === 10)))) === v;
    }
    const salida = new Response(cuerpo, respuesta);
    if (!bien) salida.headers.set("Cache-Control", "no-cache, must-revalidate");
    return salida;
  } catch {
    return respuesta;
  }
}

export default {
  async fetch(request, env, ctx) {
    env = sinEstadisticasBloqueadas(env, new URL(request.url).origin);
    let respuesta = await manejadorPrincipal.fetch(request, env, ctx);
    respuesta = aplicarCSPSinAnuncios(respuesta, new URL(request.url), request.method);
    respuesta = permitirMarcoMismoOrigen(respuesta, new URL(request.url), request.method);
    respuesta = await noGuardarSiNoEsSuVersion(request, respuesta);
    try {
      if (respuesta.status === 101 || respuesta.headers.has("X-Robots-Tag")) return respuesta;
      const urlPedida = new URL(request.url);
      const noIndexable = esRutaNoIndexable(urlPedida);
      if (!noIndexable && !(respuesta.status === 200 && esPlantillaSinDatos(urlPedida))) return respuesta;
      // Response.redirect() y otras respuestas tienen cabeceras inmutables.
      const conCabecera = new Response(respuesta.body, respuesta);
      conCabecera.headers.set("X-Robots-Tag", noIndexable ? "noindex, nofollow" : "noindex, follow");
      return conCabecera;
    } catch {
      return respuesta;
    }
  },
};
