/* ElOtroFutbol · aviso para lectores con bloqueador de anuncios (v2)
   Se carga justo después de js/ads.js. Config opcional ANTES de cargarlo:
     window.EOF_ANTIADBLOCK = { modo: "muro" | "aviso", diasSilencio: 1 };
   - "aviso": tarjeta discreta (hoja inferior en móvil). No bloquea la lectura;
     «Continuar sin desactivar» (o Esc) la silencia `diasSilencio` días.
   - "muro" (por defecto): modal que cubre la página hasta desactivar el bloqueador; se repinta si se borra.
   No actúa en /admin, ?preview=1, rastreadores, webdriver ni páginas legales/acceso. */
(function () {
  "use strict";
  var CFG = Object.assign({ modo: "muro", diasSilencio: 1 }, window.EOF_ANTIADBLOCK || {});
  var MURO = CFG.modo === "muro";
  var ID = "eof-aab", K_SIL = "eof_aab_hasta", K_OK = "eof_aab_ok";
  var LIBRES = /^\/(politica-cookies|politica-privacidad|aviso-legal|contacto|acceso|mantenimiento|offline)(\.html)?\/?$/;
  var BOTS = /bot|crawl|spider|slurp|mediapartners|adsbot|lighthouse|pagespeed|facebookexternalhit|twitterbot|whatsapp|telegram|preview/i;

  try {
    if (location.pathname.indexOf("/admin") === 0 || LIBRES.test(location.pathname) ||
        new URLSearchParams(location.search).get("preview") === "1" ||
        BOTS.test(navigator.userAgent || "") || navigator.webdriver) return;
  } catch (e) { return; }

  /* ---- almacenamiento (todo en try/catch) ---- */
  function leer(s, k) { try { return window[s].getItem(k); } catch (e) { return null; } }
  function escribir(s, k, v) { try { window[s].setItem(k, v); } catch (e) {} }
  function quitar(s, k) { try { window[s].removeItem(k); } catch (e) {} }
  function silenciado() { return !MURO && (Number(leer("localStorage", K_SIL)) || 0) > Date.now(); }
  function silenciar() { escribir("localStorage", K_SIL, String(Date.now() + CFG.diasSilencio * 864e5)); }
  // «Sin bloqueador» se recuerda 10 min en la sesión: evita repetir la prueba en cada página.
  function limpioReciente() { return (Number(leer("sessionStorage", K_OK)) || 0) > Date.now(); }

  /* ---- detección ---- */
  var porRecurso = false, mostrado = false, foco = null, t = null;

  window.addEventListener("error", function (ev) {
    var el = ev && ev.target;
    if (el && el.tagName === "SCRIPT" && /googlesyndication|doubleclick|adsbygoogle|googletagservices/i.test(el.src || "")) {
      porRecurso = true; programar(250);
    }
  }, true);

  function cebo() {
    return new Promise(function (ok) {
      var d = document.createElement("div");
      d.className = "adsbox ad-banner ad-placement pub_300x250 pub_728x90 text-ad textAd text_ads text-ads";
      d.setAttribute("aria-hidden", "true");
      d.style.cssText = "position:absolute!important;left:-9999px!important;top:-9999px!important;width:10px!important;height:10px!important;pointer-events:none!important";
      d.innerHTML = "&nbsp;";
      document.body.appendChild(d);
      setTimeout(function () {
        var b = false;
        try {
          var cs = getComputedStyle(d);
          b = !d.isConnected || !d.offsetHeight || !d.offsetWidth || cs.display === "none" || cs.visibility === "hidden" || cs.opacity === "0";
        } catch (e) {}
        d.remove(); ok(b);
      }, 140);
    });
  }

  /* ---- interfaz ---- */
  var CSS =
"#ID{position:fixed;z-index:10050;font-family:var(--font-text,Inter,Arial,sans-serif);color:var(--texto,#1a1c22);-webkit-font-smoothing:antialiased}" +
"#ID *{box-sizing:border-box}" +
"#ID.m{inset:0;display:flex;align-items:center;justify-content:center;padding:20px}" +
"#ID.a{right:20px;bottom:20px;width:min(392px,calc(100vw - 40px))}" +
"#ID .f{position:absolute;inset:0;background:rgba(6,13,24,.8);-webkit-backdrop-filter:blur(7px);backdrop-filter:blur(7px);animation:aabF .3s ease}" +
"#ID .c{position:relative;width:100%;max-width:430px;max-height:100%;overflow:auto;border-radius:24px;background:var(--tarjeta,#fff);box-shadow:0 30px 80px rgba(4,10,20,.5),0 0 0 1px rgba(127,127,127,.2);animation:aabP .45s cubic-bezier(.2,.9,.25,1.1);outline:none;text-align:center}" +
"#ID.a .c{max-width:none;text-align:left;border-radius:20px;box-shadow:0 18px 50px rgba(4,10,20,.35),0 0 0 1px rgba(127,127,127,.22);animation:aabS .5s cubic-bezier(.2,.9,.25,1.05)}" +
"#ID .h{position:relative;overflow:hidden;padding:30px 26px 46px;color:#fff;background:radial-gradient(120% 90% at 50% -20%,rgba(91,184,232,.35),transparent 60%),linear-gradient(160deg,var(--marino2,#152b46),var(--marino,#0c1b2e))}" +
"#ID .h svg.p{position:absolute;inset:0;width:100%;height:100%;opacity:.14;pointer-events:none}" +
"#ID .h:after{content:'';position:absolute;left:0;right:0;bottom:-1px;height:30px;background:var(--tarjeta,#fff);clip-path:polygon(0 72%,100% 28%,100% 100%,0 100%)}" +
"#ID .h:before{content:'';position:absolute;left:0;right:0;bottom:0;height:32px;background:var(--rojo,#d1132e);clip-path:polygon(0 46%,100% 0,100% 100%,0 100%)}" +
"#ID .s{position:relative;width:72px;height:72px;margin:0 auto 14px;border-radius:50%;display:grid;place-items:center;background:#fff;color:var(--rojo,#d1132e);box-shadow:0 10px 28px rgba(0,0,0,.35)}" +
"#ID .s:before,#ID .s:after{content:'';position:absolute;inset:0;border-radius:50%;border:2px solid rgba(255,255,255,.55);animation:aabR 2.6s ease-out infinite}" +
"#ID .s:after{animation-delay:1.3s}" +
"#ID h2{position:relative;z-index:1;margin:0;font:700 1.45rem/1.15 var(--font-tit,Oswald,sans-serif);letter-spacing:.5px;text-transform:uppercase;color:#fff}" +
"#ID .b{position:relative;z-index:1;padding:2px 26px 22px}" +
"#ID p{margin:0 0 14px;font-size:.92rem;line-height:1.55}" +
"#ID .g{font-size:.78rem;color:var(--texto-suave,#5a6270);margin:12px 0 0;text-align:center}" +
"#ID ol{list-style:none;margin:0 0 16px;padding:0;text-align:left;counter-reset:n;position:relative}" +
"#ID li{counter-increment:n;position:relative;display:flex;gap:12px;align-items:center;padding:7px 0;font-size:.87rem;line-height:1.35}" +
"#ID li:before{content:counter(n);flex:none;width:26px;height:26px;border-radius:50%;display:grid;place-items:center;font:700 .76rem var(--font-tit,Oswald,sans-serif);color:#fff;background:linear-gradient(135deg,var(--rojo,#d1132e),var(--rojo-oscuro,#9c0e23));box-shadow:0 3px 8px rgba(209,19,46,.4);z-index:1}" +
"#ID li+li:after{content:'';position:absolute;left:12px;top:-12px;height:20px;width:2px;background:var(--borde,#e7e9ee)}" +
"#ID .k{display:block;width:100%;border:0;border-radius:13px;padding:14px 18px;cursor:pointer;color:#fff;font:600 .94rem var(--font-tit,Oswald,sans-serif);letter-spacing:.6px;text-transform:uppercase;background:linear-gradient(135deg,var(--rojo,#d1132e),var(--rojo-oscuro,#9c0e23));box-shadow:0 8px 20px rgba(209,19,46,.35);position:relative;overflow:hidden;transition:transform .15s,box-shadow .15s}" +
"#ID .k:after{content:'';position:absolute;top:0;left:-70%;width:45%;height:100%;background:linear-gradient(100deg,transparent,rgba(255,255,255,.3),transparent);transform:skew(-20deg);transition:left .6s}" +
"#ID .k:hover{transform:translateY(-1px);box-shadow:0 12px 26px rgba(209,19,46,.45)}#ID .k:hover:after{left:125%}" +
"#ID .k:disabled{opacity:.7;cursor:default;transform:none}" +
"#ID .o{display:block;margin:6px auto 0;padding:9px 12px;border:0;background:none;color:var(--texto-suave,#5a6270);font:inherit;font-size:.83rem;text-decoration:underline;text-underline-offset:3px;cursor:pointer}#ID .o:hover{color:var(--texto,#1a1c22)}" +
"#ID .e{margin:0 0 12px;font-size:.84rem;color:var(--rojo-tinta,var(--rojo,#d1132e))}" +
"#ID .k:focus-visible,#ID .o:focus-visible{outline:3px solid var(--celeste,#5bb8e8);outline-offset:2px}" +
/* tarjeta compacta */
"#ID.a .h{display:flex;align-items:center;gap:14px;padding:16px 18px 18px}#ID.a .h:before,#ID.a .h:after{display:none}" +
"#ID.a .s{width:46px;height:46px;margin:0;flex:none}#ID.a .s svg{width:24px;height:24px}" +
"#ID.a h2{font-size:1.02rem}#ID.a .b{padding:14px 18px 16px}#ID.a p{font-size:.86rem;margin-bottom:10px}" +
"#ID.a ol{display:none}#ID.a .k{padding:12px 16px;font-size:.86rem}#ID.a .g{display:none}" +
"html.aab-l,html.aab-l body{overflow:hidden!important}" +
/* ---- muro: pantalla completa tipo estadio ---- */
"#ID.m .wf{position:absolute;inset:0;overflow:hidden;background:radial-gradient(60% 55% at 12% 0%,rgba(91,184,232,.38),transparent 62%),radial-gradient(55% 50% at 92% 100%,rgba(209,19,46,.38),transparent 62%),linear-gradient(160deg,#060f1c,#0c1b2e 55%,#10264a);animation:aabF .4s ease}" +
"#ID.m .wf svg{position:absolute;inset:0;width:100%;height:100%;opacity:.07}" +
"#ID.m .wf:before,#ID.m .wf:after{content:'';position:absolute;top:-12%;width:30%;height:95%;background:linear-gradient(180deg,rgba(255,255,255,.2),transparent 85%);clip-path:polygon(42% 0,58% 0,100% 100%,0 100%);transform-origin:50% 0;animation:aabW 9s ease-in-out infinite alternate;filter:blur(2px)}" +
"#ID.m .wf:before{left:6%}#ID.m .wf:after{right:6%;animation-delay:-4.5s;animation-direction:alternate-reverse}" +
"#ID .w{position:relative;width:100%;max-width:580px;max-height:100%;overflow:auto;text-align:center;padding:38px 36px 28px;border-radius:30px;border:1.5px solid transparent;background:linear-gradient(var(--tarjeta,#fff),var(--tarjeta,#fff)) padding-box,linear-gradient(135deg,#5bb8e8,#d1132e) border-box;box-shadow:0 40px 90px rgba(2,8,18,.6),0 0 60px rgba(91,184,232,.18);animation:aabP .55s cubic-bezier(.2,.9,.25,1.08);outline:none}" +
"#ID .wch{display:inline-flex;align-items:center;gap:7px;padding:5px 13px;border-radius:999px;background:rgba(209,19,46,.1);color:var(--rojo-tinta,var(--rojo,#d1132e));font:600 .68rem var(--font-tit,Oswald,sans-serif);letter-spacing:1.4px;text-transform:uppercase}" +
"#ID .wch:before{content:'';width:7px;height:7px;border-radius:50%;background:currentColor;animation:aabB 1.4s ease-in-out infinite}" +
"#ID .ws{position:relative;width:88px;height:88px;margin:22px auto 18px;border-radius:50%;display:grid;place-items:center;color:#fff;background:linear-gradient(145deg,#e8203a,#9c0e23);box-shadow:0 14px 34px rgba(209,19,46,.5),inset 0 2px 0 rgba(255,255,255,.3)}" +
"#ID .ws svg{width:42px;height:42px}" +
"#ID .ws:before,#ID .ws:after{content:'';position:absolute;inset:0;border-radius:50%;border:2px solid rgba(209,19,46,.5);animation:aabR 2.8s ease-out infinite}#ID .ws:after{animation-delay:1.4s}" +
"#ID .wt{margin:0 0 10px;font:700 clamp(1.55rem,4.4vw,2.05rem)/1.12 var(--font-tit,Oswald,sans-serif);letter-spacing:.4px;text-transform:uppercase;color:var(--marino-texto,#0c1b2e);text-wrap:balance}" +
"#ID .wt em{font-style:normal;background:linear-gradient(90deg,var(--rojo,#d1132e),#ff5a6e);-webkit-background-clip:text;background-clip:text;color:transparent}" +
"#ID .wp{max-width:46ch;margin:0 auto 22px;font-size:.95rem;line-height:1.6;color:var(--texto-suave,#5a6270)}" +
"#ID .wst{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin:0 0 20px}" +
"#ID .wi{position:relative;padding:18px 12px 14px;border-radius:18px;border:1px solid var(--borde,#e7e9ee);background:var(--fondo-alt,#f7f8fa);font-size:.8rem;line-height:1.35;color:var(--texto,#1a1c22);transition:transform .2s,border-color .2s}" +
"#ID .wi:hover{transform:translateY(-3px);border-color:var(--celeste,#5bb8e8)}" +
"#ID .wi b{display:block;margin-top:4px;font-weight:600}" +
"#ID .wn{position:absolute;top:-10px;left:50%;transform:translateX(-50%);width:22px;height:22px;border-radius:50%;display:grid;place-items:center;font:700 .7rem var(--font-tit,Oswald,sans-serif);color:#fff;background:linear-gradient(135deg,#5bb8e8,#2b86b8);box-shadow:0 3px 8px rgba(43,134,184,.45)}" +
"#ID .wc{width:48px;height:48px;margin:2px auto 8px;border-radius:14px;display:grid;place-items:center;background:var(--tarjeta,#fff);border:1px solid var(--borde,#e7e9ee);color:var(--marino-texto,#0c1b2e);box-shadow:0 4px 12px rgba(12,27,46,.08)}" +
"#ID .wc svg{width:24px;height:24px}" +
"#ID .wtg{position:relative;width:34px;height:20px;border-radius:20px;background:#d1132e;animation:aabT 3.2s ease-in-out infinite}" +
"#ID .wtg i{position:absolute;top:3px;left:17px;width:14px;height:14px;border-radius:50%;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.3);animation:aabK 3.2s ease-in-out infinite}" +
"#ID .wr svg{animation:aabG 4s linear infinite}" +
"#ID .wk{display:block;width:100%;border:0;border-radius:16px;padding:17px 20px;cursor:pointer;color:#fff;font:600 1.02rem var(--font-tit,Oswald,sans-serif);letter-spacing:.8px;text-transform:uppercase;background:linear-gradient(135deg,#e8203a,#9c0e23);box-shadow:0 12px 28px rgba(209,19,46,.45);position:relative;overflow:hidden;transition:transform .15s,box-shadow .15s}" +
"#ID .wk:after{content:'';position:absolute;top:0;left:-70%;width:45%;height:100%;background:linear-gradient(100deg,transparent,rgba(255,255,255,.32),transparent);transform:skew(-20deg);animation:aabH 3.4s ease-in-out infinite}" +
"#ID .wk:hover{transform:translateY(-2px);box-shadow:0 16px 34px rgba(209,19,46,.55)}#ID .wk:disabled{opacity:.7;cursor:default;transform:none}" +
"#ID .wk:focus-visible{outline:3px solid var(--celeste,#5bb8e8);outline-offset:3px}" +
"#ID .wf2{margin:14px 0 0;display:flex;align-items:center;justify-content:center;gap:7px;font-size:.78rem;color:var(--texto-suave,#5a6270)}#ID .wf2 svg{width:15px;height:15px;flex:none;color:#1b8a4a}" +
"@keyframes aabW{from{transform:rotate(-7deg)}to{transform:rotate(7deg)}}@keyframes aabB{50%{opacity:.25}}" +
"@keyframes aabT{0%,30%{background:#d1132e}45%,85%{background:#9aa4b8}100%{background:#d1132e}}" +
"@keyframes aabK{0%,30%{transform:translateX(0)}45%,85%{transform:translateX(-14px)}100%{transform:translateX(0)}}" +
"@keyframes aabG{to{transform:rotate(360deg)}}@keyframes aabH{0%,55%{left:-70%}100%{left:130%}}" +
"@media(max-width:560px){#ID .w{padding:30px 20px 22px;border-radius:26px}#ID .ws{width:72px;height:72px;margin:16px auto 14px}#ID .ws svg{width:34px;height:34px}" +
"#ID .wst{grid-template-columns:1fr;gap:10px}#ID .wi{display:flex;align-items:center;gap:12px;text-align:left;padding:12px 14px}#ID .wi .wc{margin:0;flex:none;width:42px;height:42px}#ID .wn{top:-8px;left:22px;transform:none}#ID .wi b{margin:0}}" +
"@media(prefers-reduced-motion:reduce){#ID .wf:before,#ID .wf:after,#ID .wk:after,#ID .wch:before,#ID .wtg,#ID .wtg i,#ID .wr svg{animation:none!important}}" +
"@keyframes aabF{from{opacity:0}}@keyframes aabP{from{opacity:0;transform:translateY(18px) scale(.95)}}" +
"@keyframes aabS{from{opacity:0;transform:translateY(24px)}}@keyframes aabR{0%{transform:scale(1);opacity:.8}100%{transform:scale(1.7);opacity:0}}" +
"@media(max-width:560px){#ID.a{left:0;right:0;bottom:0;width:auto}#ID.a .c{border-radius:22px 22px 0 0;padding-bottom:env(safe-area-inset-bottom,0)}#ID.m{padding:14px}#ID h2{font-size:1.28rem}#ID.a h2{font-size:1rem}#ID .b{padding:2px 20px 20px}#ID.a .b{padding:12px 18px 16px}}" +
"@media(prefers-reduced-motion:reduce){#ID *,#ID .s:before,#ID .s:after{animation:none!important;transition:none!important}}";

  var ESCUDO = '<svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l7 3v5c0 4.5-3 8.2-7 10-4-1.8-7-5.5-7-10V6l7-3z"/><path d="M9 12l2 2 4-4"/></svg>';
  var CAMPO = '<svg class="p" viewBox="0 0 400 200" preserveAspectRatio="xMidYMid slice" fill="none" stroke="#fff" stroke-width="2" aria-hidden="true"><rect x="12" y="12" width="376" height="176" rx="6"/><path d="M200 12v176"/><circle cx="200" cy="100" r="34"/><rect x="12" y="58" width="52" height="84"/><rect x="336" y="58" width="52" height="84"/></svg>';

  var PUZZLE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 4a2 2 0 114 0v1h3a1 1 0 011 1v3h-1a2 2 0 100 4h1v3a1 1 0 01-1 1h-3v-1a2 2 0 10-4 0v1H7a1 1 0 01-1-1v-3H5a2 2 0 110-4h1V6a1 1 0 011-1h3V4z"/></svg>';
  var REFRESH = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 11-3-6.7"/><path d="M21 4v5h-5"/></svg>';
  var CHECK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12l4 4 10-10"/></svg>';

  function muroHTML() {
    var host = location.hostname.replace(/^www\./, "");
    return '<div class="wf">' + CAMPO.replace(' class="p"', '') + '</div>' +
      '<div class="w" role="dialog" aria-modal="true" aria-labelledby="aab-t" aria-describedby="aab-d" tabindex="-1">' +
        '<span class="wch">ElOtroFutbol · sin muros de pago</span>' +
        '<div class="ws">' + ESCUDO + '</div>' +
        '<h2 class="wt" id="aab-t">Un último paso <em>para entrar</em></h2>' +
        '<p class="wp" id="aab-d">Detectamos tu bloqueador de anuncios. ElOtroFutbol cuenta el fútbol que casi nadie cuenta, lo hacen colaboradores voluntarios y los anuncios son lo único que lo sostiene.</p>' +
        '<div class="wst">' +
          '<div class="wi"><span class="wn">1</span><div class="wc">' + PUZZLE + '</div><b>Abre tu bloqueador</b></div>' +
          '<div class="wi"><span class="wn">2</span><div class="wc"><span class="wtg"><i></i></span></div><b>Desactívalo en ' + host + '</b></div>' +
          '<div class="wi wr"><span class="wn">3</span><div class="wc">' + REFRESH + '</div><b>Recarga la página</b></div>' +
        '</div>' +
        '<p class="e" id="aab-e" hidden>Aún lo detectamos activo. Desactívalo para este sitio e inténtalo de nuevo.</p>' +
        '<button type="button" class="wk" id="aab-ok">Ya lo he desactivado</button>' +
        '<p class="wf2">' + CHECK + 'Gratis, sin registro y solo con anuncios discretos. Nunca ventanas emergentes.</p>' +
      '</div>';
  }

  function ensamblar() {
    if (MURO) return muroHTML();
    var host = location.hostname.replace(/^www\./, "");
    return (MURO ? '<div class="f"></div>' : '') +
      '<div class="c" role="dialog"' + (MURO ? ' aria-modal="true"' : '') + ' aria-labelledby="aab-t" aria-describedby="aab-d" tabindex="-1">' +
        '<div class="h">' + CAMPO + '<div class="s">' + ESCUDO + '</div>' +
          '<h2 id="aab-t">' + (MURO ? 'Detectamos tu bloqueador' : 'Ayúdanos a seguir informando') + '</h2></div>' +
        '<div class="b">' +
          '<p id="aab-d">ElOtroFutbol cubre el fútbol que casi nadie cuenta y lo hacen colaboradores voluntarios. Tu bloqueador de anuncios nos quita lo poco que nos sostiene, sin muros de pago.</p>' +
          '<ol><li>Abre tu bloqueador (icono de la extensión).</li><li>Desactívalo para <b>' + host + '</b>.</li><li>Recarga la página.</li></ol>' +
          '<p class="e" id="aab-e" hidden>Aún lo detectamos activo. Desactívalo para este sitio e inténtalo de nuevo.</p>' +
          '<button type="button" class="k" id="aab-ok">Ya lo he desactivado</button>' +
          (MURO ? '' : '<button type="button" class="o" id="aab-no">Continuar sin desactivar</button>') +
          '<p class="g">Solo anuncios discretos. Nunca ventanas emergentes.</p>' +
        '</div></div>';
  }

  function mostrar() {
    if (mostrado || document.getElementById(ID)) return;
    mostrado = true;
    var s = document.createElement("style");
    s.id = ID + "-css"; s.textContent = CSS.replace(/#ID/g, "#" + ID);
    document.head.appendChild(s);
    foco = document.activeElement;
    var r = document.createElement("div");
    r.id = ID; r.className = MURO ? "m" : "a"; r.innerHTML = ensamblar();
    document.body.appendChild(r);
    if (MURO) document.documentElement.classList.add("aab-l");

    var ok = r.querySelector("#aab-ok"), no = r.querySelector("#aab-no"), er = r.querySelector("#aab-e");
    setTimeout(function () { try { (MURO ? ok : r.querySelector(".c")).focus({ preventScroll: true }); } catch (e) {} }, 60);

    ok.onclick = function () {
      ok.disabled = true; ok.textContent = "Comprobando…";
      porRecurso = false; quitar("sessionStorage", K_OK);
      cebo().then(function (b) {
        if (!b) return location.reload();
        ok.disabled = false; ok.textContent = "Ya lo he desactivado"; er.hidden = false;
      });
    };
    if (no) no.onclick = function () { silenciar(); cerrar(); };
    r.onkeydown = function (ev) {
      if (ev.key === "Escape" && !MURO) { silenciar(); cerrar(); }
      else if (ev.key === "Tab" && MURO) {
        var f = r.querySelectorAll("button"), a = f[0], z = f[f.length - 1];
        if (ev.shiftKey && document.activeElement === a) { ev.preventDefault(); z.focus(); }
        else if (!ev.shiftKey && document.activeElement === z) { ev.preventDefault(); a.focus(); }
      }
    };
    if (MURO) vigilar();
  }

  function cerrar() {
    var r = document.getElementById(ID); if (r) r.remove();
    document.documentElement.classList.remove("aab-l"); mostrado = false;
    try { foco && foco.focus && foco.focus({ preventScroll: true }); } catch (e) {}
  }

  var vig = false;
  function vigilar() {
    if (vig || !window.MutationObserver) return; vig = true;
    new MutationObserver(function () {
      var r = document.getElementById(ID), oculto = !r;
      if (r) { try { var cs = getComputedStyle(r); oculto = cs.display === "none" || cs.visibility === "hidden" || cs.opacity === "0" || !r.offsetHeight; } catch (e) {} }
      if (oculto) { if (r) r.remove(); mostrado = false; mostrar(); }
      else if (!document.documentElement.classList.contains("aab-l")) document.documentElement.classList.add("aab-l");
      if (!document.getElementById(ID + "-css")) { mostrado = false; var x = document.getElementById(ID); if (x) x.remove(); mostrar(); }
    }).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ["class", "style", "hidden"] });
  }

  /* ---- arranque (en reposo, sin competir con la carga) ---- */
  var intentos = 0;
  function cookiesVisibles() { var b = document.getElementById("eof-cookies-banner"); return !!(b && !b.hidden && b.offsetHeight); }
  function comprobar() {
    if (mostrado || silenciado()) return;
    if (cookiesVisibles() && ++intentos < 40) return programar(900);
    if (!porRecurso && limpioReciente()) return;
    cebo().then(function (b) {
      if (b || porRecurso) { quitar("sessionStorage", K_OK); mostrar(); }
      else escribir("sessionStorage", K_OK, String(Date.now() + 6e5));
    });
  }
  function programar(ms) {
    clearTimeout(t);
    t = setTimeout(function () {
      if (window.requestIdleCallback) requestIdleCallback(comprobar, { timeout: 2000 }); else comprobar();
    }, ms);
  }
  function iniciar() { programar(1200); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", iniciar); else iniciar();
  document.addEventListener("eof:cookies-aceptadas", function () { quitar("sessionStorage", K_OK); programar(3500); });
})();
