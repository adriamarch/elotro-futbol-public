// ---------- Formulario de acreditaciones: UNA sola implementación, dos puertas de entrada ----------
// Lo usan /acreditacion (public/acreditacion.html, data-acr-modo="pagina") y la pestaña «Acreditaciones» del panel
// (public/admin/panel.html, data-acr-modo="panel"). Marcado, estilos (css/acreditacion-form.css, todo con el prefijo
// «acr-») y lógica son los mismos; solo cambia cómo se accede:
// - modo "panel":  sin pantalla de login. Se usa la sesión del panel (eof_token) y se entra directamente.
// - modo "pagina": pantalla de acceso a pantalla completa (usuario y contraseña). Si ya hay sesión en el panel,
//                  se ofrece continuar con ella.
// En ambos casos el servidor decide (POST /api/acreditaciones/pin y /api/acreditaciones comprueban rol y nivel).
// - Peticiones: window.eofApiFetch (motor con failover de config.js, devuelve la Response tal cual).
// - Turnstile: js/turnstile.js; el contenedor se monta a mano al abrir el formulario.
(function () {
  "use strict";
  const raiz = document.getElementById("acrRaiz");
  if (!raiz) return;
  const modo = raiz.dataset.acrModo === "pagina" ? "pagina" : "panel";
  const MARCADO_FORMULARIO = `<div class="acr-progreso" aria-hidden="true" style="display:none;"><div class="acr-progreso-barra" id="acrProgresoBarra"></div></div>
<div class="acr-pagina">

  <div id="acrVistaEstado" style="display:block;">
    <div class="acr-tarjeta acr-cabecera acr-estado-acceso">
      <h2 id="acrEstadoTitulo">Comprobando tu acceso…</h2>
      <p class="acr-intro" id="acrEstadoTexto"></p>
      <div class="acr-nv-progreso" id="acrNvProgreso" hidden></div>
      <button type="button" class="acr-enviar" id="acrBtnReintentar" hidden>Comprobar de nuevo</button>
    </div>
  </div>

  <div id="acrVistaFormulario" style="display:none;">
    <div class="acr-tarjeta acr-cabecera">
      <span class="acr-sesion-chip" id="acrSesionChip" hidden></span>
      <h1 id="acrCfgTitulo">Formulario de acreditación | ElOtroFútbol</h1>
      <p class="acr-intro" id="acrCfgIntro">Solicita tu acreditación para cubrir partidos, ruedas de prensa y actos oficiales de Primera Federación y Segunda Federación.</p>
      <p class="acr-aviso" id="acrCfgAviso">Las solicitudes serán revisadas por el equipo de administración. El envío del formulario no garantiza la concesión de la acreditación, ya que la decisión final corresponde al club organizador.</p>
    </div>

    <form id="acrForm" novalidate>
      <div class="acr-trampa" aria-hidden="true">
        <label>No rellenar este campo <input type="text" id="acrWeb" name="web" tabindex="-1" autocomplete="off"></label>
      </div>

      <div class="acr-tarjeta acr-seccion" id="acrSecSolicitante"><h2>Datos del solicitante</h2></div>

      <div class="acr-tarjeta acr-campo" data-campo="nombre">
        <label for="acrNombre"><span class="acr-et-txt">Nombre completo</span><span class="acr-req">*</span></label>
        <input type="text" id="acrNombre" maxlength="200" autocomplete="name" placeholder="Nombre y apellidos">
        <p class="acr-error-campo">Indica tu nombre completo (nombre y apellidos).</p>
      </div>

      <div class="acr-tarjeta acr-campo" data-campo="email">
        <label for="acrEmail"><span class="acr-et-txt">Correo electrónico</span><span class="acr-req">*</span></label>
        <input type="email" id="acrEmail" maxlength="200" autocomplete="email" placeholder="Tu respuesta">
        <p class="acr-error-campo">Introduce un correo electrónico válido.</p>
      </div>

      <div class="acr-tarjeta acr-campo" data-campo="dni">
        <label for="acrDni"><span class="acr-et-txt">DNI / NIE</span><span class="acr-req">*</span></label>
        <input type="text" id="acrDni" maxlength="30" autocomplete="off" placeholder="Tu respuesta">
        <p class="acr-error-campo">Introduce un DNI / NIE válido.</p>
      </div>

      <div class="acr-tarjeta acr-campo" data-campo="equipo">
        <label for="acrEquipo"><span class="acr-et-txt">Equipo que deseas cubrir</span><span class="acr-req">*</span></label>
        <select id="acrEquipo"><option value="">Elige un equipo…</option></select>
        <input type="text" id="acrEquipoOtro" maxlength="150" placeholder="Escribe el equipo" style="display:none;margin-top:12px;">
        <div class="acr-aviso-club" id="acrAvisoClub" role="note" hidden></div>
        <p class="acr-error-campo">Elige o escribe el equipo que deseas cubrir.</p>
      </div>

      <div class="acr-tarjeta acr-campo" data-campo="tipo_evento">
        <div class="acr-etiqueta"><span class="acr-et-txt">Tipo de evento</span><span class="acr-req">*</span></div>
        <div class="acr-opciones" id="acrOpcionesEvento"></div>
        <p class="acr-error-campo">Elige el tipo de evento.</p>
      </div>

      <div class="acr-tarjeta acr-campo" data-campo="tipo_acreditacion">
        <div class="acr-etiqueta"><span class="acr-et-txt">Tipo de acreditación</span><span class="acr-req">*</span></div>
        <div class="acr-opciones" id="acrOpcionesAcreditacion"></div>
        <p class="acr-error-campo">Elige el tipo de acreditación.</p>
      </div>

      <div class="acr-tarjeta acr-seccion" id="acrSecCobertura"><h2>Información de la cobertura</h2></div>

      <div class="acr-tarjeta acr-campo" data-campo="funciones">
        <label for="acrFunciones"><span class="acr-et-txt">Describe brevemente las funciones que realizarás durante la cobertura</span><span class="acr-req">*</span></label>
        <textarea id="acrFunciones" maxlength="2000" placeholder="Tu respuesta"></textarea>
        <p class="acr-error-campo">Describe brevemente tus funciones.</p>
      </div>

      <div class="acr-tarjeta acr-campo" data-campo="jornada_partido">
        <label for="acrJornada"><span class="acr-et-txt">Indica la jornada y partido que quieres cubrir</span><span class="acr-req">*</span></label>
        <div class="acr-aviso-copas" role="note">
          <span class="acr-aviso-copas-icono" aria-hidden="true">🏆</span>
          <div class="acr-aviso-copas-cuerpo">
            <p class="acr-aviso-copas-titulo">Copas: el partido se escribe a mano</p>
            <p class="acr-aviso-copas-texto">Los partidos de <b>Copa de la Federación</b> y de <b>Copa del Rey</b> hay que escribirlos a mano: elige <b>«Otro partido…»</b> y escribe, por ejemplo, <em>Copa del Rey: Equipo A - Equipo B (dd/mm/aaaa)</em>.</p>
            <div class="acr-aviso-copas-chips"><span>Copa de la Federación</span><span>Copa del Rey</span></div>
          </div>
        </div>
        <select id="acrJornadaSel" disabled><option value="">Elige primero un equipo…</option></select>
        <input type="text" id="acrJornada" maxlength="500" placeholder="Tu respuesta" style="display:none;margin-top:12px;">
        <p class="acr-ayuda-jornada" id="acrAyudaJornada" style="display:none;margin:8px 0 0;font-size:.85rem;opacity:.75;"></p>
        <p class="acr-error-campo">Indica la jornada y el partido.</p>
      </div>

      <div class="acr-tarjeta acr-campo" data-campo="fecha_partido" id="acrCampoFechaPartido" style="display:none;">
        <label for="acrFechaPartido"><span class="acr-et-txt">Fecha del partido</span><span class="acr-req">*</span></label>
        <div class="acr-fecha-caja">
          <span class="acr-fecha-icono" aria-hidden="true">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4.5" width="18" height="16.5" rx="3.5"/><path d="M8 2.5v4M16 2.5v4M3 10h18"/><circle cx="8.5" cy="14.5" r=".9" fill="currentColor" stroke="none"/><circle cx="12" cy="14.5" r=".9" fill="currentColor" stroke="none"/><circle cx="15.5" cy="14.5" r=".9" fill="currentColor" stroke="none"/></svg>
          </span>
          <div class="acr-fecha-campo">
            <small>Día del partido</small>
            <input type="date" id="acrFechaPartido" aria-describedby="acrChipFecha">
            <svg class="acr-fecha-flecha" viewBox="0 0 14 9" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 1.5l6 6 6-6"/></svg>
          </div>
        </div>
        <div class="acr-fecha-chip" id="acrChipFecha" role="status" aria-live="polite">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>
          <span class="acr-fc-txt"></span><span class="acr-fc-rel"></span>
        </div>
        <p class="acr-ayuda-fecha">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/></svg>
          <span><b>Obligatoria</b> en los partidos que escribes a mano (Copa del Rey, Copa de la Federación…): con ella clasificamos las solicitudes por urgencia.</span>
        </p>
        <p class="acr-error-campo" id="acrErrFechaPartido">Indica la fecha del partido.</p>
      </div>

      <div class="acr-tarjeta acr-seccion" id="acrSecConfirmacion"><h2>Confirmación</h2></div>

      <div class="acr-tarjeta acr-campo" data-campo="confirmo">
        <div class="acr-cond-firma">
          <button type="button" class="acr-btn-cond" id="acrBtnCond">
            <span class="acr-bc-ico" aria-hidden="true">
              <svg class="acr-bc-pluma" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 4c-6 0-11 4-12 11l-2 5 5-2c7-1 11-6 11-12z"/><path d="M9 15l6-6"/></svg>
              <svg class="acr-bc-check" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>
            </span>
            <span class="acr-bc-txt"><b class="acr-bc-tit">Leer y firmar el contrato de acreditación</b><small class="acr-bc-sub">Lectura rápida · firmas con el dedo o el ratón</small></span>
            <svg class="acr-bc-flecha" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>
          </button>
          <p class="acr-cond-estado" id="acrCondEstado" role="status" aria-live="polite">Pendiente de firma</p>
        </div>
      </div>

      <div class="acr-dup" id="acrDup" role="status" aria-live="polite" hidden></div>
      <div id="acrTurnstile" style="margin:0 0 .8rem"></div>
      <div class="acr-acciones">
        <button type="submit" class="acr-enviar" id="acrBtnEnviar">Enviar solicitud</button>
        <p class="acr-estado" id="acrEstado" role="status" aria-live="polite"></p>
      </div>
    </form>

    <p class="acr-privacidad">Los datos se usan únicamente para gestionar tu solicitud de acreditación. Más información en la <a href="/politica-privacidad">política de privacidad</a>.</p>
  </div>

  <div id="acrVistaGracias" style="display:none;">
    <div class="acr-tarjeta acr-cabecera acr-gracias">
      <svg class="acr-tick" viewBox="0 0 52 52" aria-hidden="true"><circle cx="26" cy="26" r="25"/><path d="M15 27l8 8 15-16"/></svg>
      <h2>¡Solicitud enviada!</h2>
      <p class="acr-intro" id="acrCfgGracias">Hemos recibido tu solicitud de acreditación. El equipo de administración la revisará y se pondrá en contacto contigo por correo.</p>
      <p class="acr-aviso">Recuerda que el envío no garantiza la concesión: la decisión final corresponde al club organizador.</p>
      <p style="margin:16px 0 0;"><button type="button" class="acr-enviar" id="acrBtnOtra">Pedir otra acreditación</button></p>
    </div>
  </div>

</div>
    `;
  const MARCADO_LOGIN = `<div id="acrEscena" class="acr-esc" role="dialog" aria-modal="true" aria-labelledby="acrEscTitulo" hidden>
  <div class="acr-esc-campo" aria-hidden="true"></div>
  <span class="acr-esc-blob b1" aria-hidden="true"></span><span class="acr-esc-blob b2" aria-hidden="true"></span>
  <div class="acr-esc-tarjeta" id="acrCaja" data-estado="login">
    <div class="acr-esc-logo"><img src="/img/logo-blanco.png" alt="ElOtroFútbol" width="82" height="82"></div>
    <span class="acr-esc-etiqueta">
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2.5"/><path class="grillete" d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>
      <span id="acrEscEtiquetaTxt">Colaboradores</span>
    </span>
    <h1 id="acrEscTitulo">Formulario de acreditación</h1>
    <p class="acr-esc-intro">Solo pueden pedir acreditaciones los colaboradores de ElOtroFútbol: Responsables, Sub-Responsables, fotógrafos y redactores desde el Nivel 2.</p>

    <ol class="acr-esc-escalera" id="acrEscalera" aria-label="Niveles de colaborador"></ol>
    <p class="acr-esc-leyenda" id="acrEscLeyenda">Los redactores lo desbloquean desde el Nivel 2 (Aprendiz). Los Responsables, los Sub-Responsables y los fotógrafos tienen acceso siempre.</p>

    <div id="acrPanelLogin">
      <form id="acrFormLogin" class="acr-esc-login" novalidate>
        <div class="acr-esc-cuenta"><label for="acrLoginUsuario">Usuario</label>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c1-4.5 4.5-6 8-6s7 1.5 8 6"/></svg>
          <input type="text" id="acrLoginUsuario" autocomplete="username" autocapitalize="off" spellcheck="false" maxlength="100"></div>
        <div class="acr-esc-cuenta"><label for="acrLoginClave">Contraseña</label>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2.5"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>
          <input type="password" id="acrLoginClave" autocomplete="current-password" maxlength="1024"></div>
        <p class="acr-esc-mensaje" id="acrEstadoLogin" role="status" aria-live="polite"></p>
        <button type="submit" class="acr-enviar acr-esc-btn" id="acrBtnLogin"><span id="acrBtnLoginTexto">Iniciar sesión</span>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg></button>
      </form>
    </div>

    <div class="acr-esc-sesion" id="acrPinSesion" hidden>
      <span id="acrPinSesionTexto"></span><br>
      <button type="button" class="acr-enviar acr-esc-btn" id="acrBtnSesion"><span>Continuar</span></button>
      <button type="button" class="acr-esc-enlace" id="acrBtnOtraCuenta">Usar otra cuenta</button>
    </div>

    <div class="acr-esc-bloqueo" id="acrEscBloqueo" aria-live="polite">
      <h2 id="acrEscBloqueoTitulo">Todavía no puedes pedir acreditaciones</h2>
      <p class="acr-esc-bloqueo-texto" id="acrEscBloqueoTexto"></p>
      <div class="acr-nv-progreso" id="acrEscProgreso" hidden></div>
      <button type="button" class="acr-enviar acr-esc-btn" id="acrBtnIrPanel"><span>Ir a mi panel</span>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg></button>
      <button type="button" class="acr-esc-enlace" id="acrBtnOtraCuenta2">Usar otra cuenta</button>
    </div>

    <p class="acr-esc-pie" id="acrEscPie">¿Aún no tienes cuenta? <a href="/contacto">Solicítala al equipo</a>.</p>
  </div>
</div>
`;
  const MARCADO_MODALES = `<div class="acr-conf-fondo" id="acrConfFondo" hidden>
  <div class="acr-conf-caja" id="acrConfCaja" role="alertdialog" aria-modal="true" aria-labelledby="acrConfTitulo" aria-describedby="acrConfTexto">
    <svg class="acr-conf-icono" viewBox="0 0 100 100" aria-hidden="true">
      <circle class="acr-halo" cx="50" cy="50" r="48"/>
      <circle class="acr-aro" cx="50" cy="50" r="45"/>
      <rect class="acr-carnet" x="29" y="24" width="42" height="54" rx="7"/>
      <rect class="acr-ranura" x="43" y="19" width="14" height="9" rx="4.5"/>
      <circle class="acr-foto" cx="50" cy="45" r="8"/>
      <path class="acr-foto" d="M36 66c1.5-8 7-12 14-12s12.5 4 14 12z"/>
      <path class="acr-linea" d="M38 71h24"/>
      <circle class="acr-sello" cx="69" cy="72" r="12"/>
      <path class="acr-equis" d="M64 67l10 10M74 67L64 77"/>
    </svg>
    <h2 id="acrConfTitulo">Este puesto ya tiene dueño</h2>
    <p class="acr-conf-texto" id="acrConfTexto">Otra persona ya ha solicitado la acreditación de <b id="acrConfFuncion"></b> para este partido. Los clubes suelen conceder una sola por función, así que lo normal es que la tuya no salga adelante.</p>
    <div class="acr-conf-partido">
      <span class="acr-conf-chip" id="acrConfEquipo"></span>
      <span class="acr-conf-chip" id="acrConfJornada"></span>
      <span class="acr-conf-chip acr-f" id="acrConfTipo"></span>
    </div>
    <div class="acr-conf-prob"><span class="acr-conf-pips" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span><span><b>Probabilidad de que la acepten:</b> mínima</span></div>
    <div class="acr-conf-acciones">
      <button type="button" class="acr-conf-volver" id="acrConfVolver">Cambiar mi solicitud</button>
      <button type="button" class="acr-conf-forzar" id="acrConfForzar">Forzar la solicitud de todos modos</button>
    </div>
    <p class="acr-conf-nota">Si la fuerzas, el equipo la recibirá igualmente, marcada como forzada.</p>
  </div>
</div>

<div class="acr-conf-fondo" id="acrHmFondo" hidden>
  <div class="acr-conf-caja acr-hm" id="acrHmCaja" role="alertdialog" aria-modal="true" aria-labelledby="acrHmTitulo" aria-describedby="acrHmTexto">
    <svg class="acr-conf-icono" viewBox="0 0 100 100" aria-hidden="true">
      <circle class="acr-hm-halo" cx="50" cy="50" r="48"/>
      <circle class="acr-aro acr-hm-aro" cx="50" cy="50" r="45"/>
      <rect class="acr-hm-campo" x="20" y="30" width="60" height="42" rx="7"/>
      <path class="acr-hm-trazo" d="M50 30v42"/>
      <circle class="acr-hm-trazo" cx="50" cy="51" r="8"/>
      <path class="acr-hm-trazo" d="M20 42h9v18h-9M80 42h-9v18h9"/>
      <circle class="acr-hm-candado" cx="71" cy="72" r="13"/>
      <rect class="acr-hm-cuerpo" x="64.5" y="71" width="13" height="10" rx="2.5"/>
      <path class="acr-hm-arco" d="M67.5 71v-3.5a3.5 3.5 0 0 1 7 0V71"/>
    </svg>
    <h2 id="acrHmTitulo">LaLiga Hypermotion no la cubrimos a pie de campo</h2>
    <p class="acr-conf-texto" id="acrHmTexto"><b id="acrHmEquipo"></b> juega en <b>LaLiga Hypermotion</b>, que es fútbol profesional. LaLiga impone unos requisitos de acreditación muy altos, y por eso no tramitamos solicitudes para sus partidos de liga. Sí tramitamos las de <b>Copa del Rey</b>, que no tiene esos requisitos.<span id="acrHmMotivo"></span></p>
    <div class="acr-conf-partido">
      <span class="acr-conf-chip acr-p" id="acrHmChipEquipo"></span>
      <span class="acr-conf-chip acr-liga">LaLiga Hypermotion · Solo Copa del Rey</span>
    </div>
    <div class="acr-conf-si"><b>Sí cubrimos:</b> <span class="acr-conf-chip acr-ok">Primera Federación</span> <span class="acr-conf-chip acr-ok">Segunda Federación</span> <span class="acr-conf-chip acr-ok">Copa del Rey</span></div>
    <div class="acr-conf-acciones">
      <button type="button" class="acr-conf-prim" id="acrHmEntendido">Elegir otro equipo</button>
    </div>
    <p class="acr-conf-nota">Puedes seguir las noticias, los resultados y la clasificación de LaLiga Hypermotion en ElOtroFútbol.</p>
  </div>
</div>


    `;
  // Se pinta el marcado una sola vez (en el modo "pagina" lleva delante la pantalla de acceso).
  if (!raiz.firstElementChild) raiz.innerHTML = (modo === "pagina" ? MARCADO_LOGIN : "") + MARCADO_FORMULARIO;
  // Los avisos (conflicto / Hypermotion) son ventanas a pantalla completa: cuelgan del <body> para que ningún
  // contenedor con transform o overflow las recorte.
  let capa = document.getElementById("acrModales");
  if (!capa) { capa = document.createElement("div"); capa.id = "acrModales"; capa.innerHTML = MARCADO_MODALES; }
  if (capa.parentNode !== document.body) document.body.appendChild(capa);
  const panel = raiz.closest(".panel");

  const idDe = (x) => "acr" + x.charAt(0).toUpperCase() + x.slice(1);
  const $ = (id) => document.getElementById(idDe(id));
  const q = (sel) => raiz.querySelector(sel);
  const qa = (sel) => raiz.querySelectorAll(sel);
  const api = (path, options) => window.eofApiFetch(path, options);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  let customClubs = {};      // clubes personalizados dados de alta en el panel (por categoría)
  let TOKEN_ACRED = "";      // sesión del panel, solo en memoria
  let USUARIO_ACRED = null;
  let accesoOk = false, comprobando = false, configCargada = false;
  let firmaPrevia = null;   // firma hecha con «Leer y firmar» (se reutiliza al enviar si el nombre no cambia)

// Valores por defecto; el panel (Solicitudes > Formularios > Acreditaciones) puede cambiarlos
// y se cargan de /api/acreditaciones/config. Si esa petición falla se usan estos.
let EVENTOS = ["Rueda de prensa","Partido de fútbol","Presentación oficial","Acto"];
let ACREDITACIONES = ["Prensa / Pupitre","Fotógrafo / Césped","Cabina de prensa (si el club dispone de ella)"];
let EVENTO_OTRO = true;
// Preguntas del formulario (textos, visibles y obligatorias); el panel las puede cambiar.
const PREG_DEFECTO = {
  nombre: { etiqueta: "Nombre completo", ayuda: "Nombre y apellidos", error: "Indica tu nombre completo (nombre y apellidos).", activa: true, obligatoria: true },
  email: { etiqueta: "Correo electrónico", ayuda: "Tu respuesta", error: "Introduce un correo electrónico válido.", activa: true, obligatoria: true },
  dni: { etiqueta: "DNI / NIE", ayuda: "Tu respuesta", error: "Introduce un DNI / NIE válido.", activa: true, obligatoria: true },
  equipo: { etiqueta: "Equipo que deseas cubrir", ayuda: "Elige un equipo…", error: "Elige o escribe el equipo que deseas cubrir.", activa: true, obligatoria: true },
  tipo_evento: { etiqueta: "Tipo de evento", ayuda: "", error: "Elige el tipo de evento.", activa: true, obligatoria: true },
  tipo_acreditacion: { etiqueta: "Tipo de acreditación", ayuda: "", error: "Elige el tipo de acreditación.", activa: true, obligatoria: true },
  funciones: { etiqueta: "Describe brevemente las funciones que realizarás durante la cobertura", ayuda: "Tu respuesta", error: "Describe brevemente tus funciones.", activa: true, obligatoria: true },
  jornada_partido: { etiqueta: "Indica la jornada y partido que quieres cubrir", ayuda: "Tu respuesta", error: "Indica la jornada y el partido.", activa: true, obligatoria: true },
};
let PREG = JSON.parse(JSON.stringify(PREG_DEFECTO));
let SECC = { solicitante: "Datos del solicitante", cobertura: "Información de la cobertura", confirmacion: "Confirmación" };
const ORDEN_PREG = ["nombre", "email", "dni", "equipo", "tipo_evento", "tipo_acreditacion", "funciones", "jornada_partido"];
const pActiva = (k) => !!(PREG[k] && PREG[k].activa);
const pObligatoria = (k) => pActiva(k) && !!PREG[k].obligatoria;

// Pinta etiquetas, ayudas y errores, oculta las preguntas desactivadas y numera las visibles.
function aplicarPreguntas() {
  let n = 0;
  ORDEN_PREG.forEach((k) => {
    const card = q('[data-campo="' + k + '"]');
    if (!card) return;
    const p = PREG[k] || PREG_DEFECTO[k];
    card.style.display = p.activa ? "" : "none";
    if (!p.activa) return;
    n++;
    const et = card.querySelector(".acr-et-txt"); if (et) et.textContent = n + ". " + p.etiqueta;
    const req = card.querySelector(".acr-req"); if (req) req.style.display = p.obligatoria ? "" : "none";
    const err = card.querySelector(".acr-error-campo"); if (err) err.textContent = p.error;
    const campo = card.querySelector("input[type=text], input[type=email], textarea");
    if (campo && k !== "equipo") campo.placeholder = p.ayuda || "";
    if (k === "equipo" && selEquipo.options[0]) selEquipo.options[0].textContent = p.ayuda || "Elige un equipo…";
  });
  const h = (id, t) => { const e = $(id) && $(id).querySelector("h2"); if (e && t) e.textContent = t; };
  h("secSolicitante", SECC.solicitante); h("secCobertura", SECC.cobertura); h("secConfirmacion", SECC.confirmacion);
  // Si no queda ninguna pregunta de cobertura, se oculta también su cabecera.
  $("secCobertura").style.display = (pActiva("funciones") || pActiva("jornada_partido")) ? "" : "none";
  actualizarProgreso();
}


  // ---------- Acceso: sesión del panel + Nivel 2 ----------
  const NIVELES = [
    { n: 1, nombre: "Principiante" }, { n: 2, nombre: "Aprendiz" },
    { n: 3, nombre: "Maestro" }, { n: 4, nombre: "Experto" },
  ];
  const NIVEL_MINIMO = 2;
  const TIPOS_REQUISITO = { noticia: "Noticias", cronica: "Crónicas", opinion: "Artículos de opinión", entrevista: "Entrevistas", previa: "Previas", analisis: "Análisis" };
  const tokenPanel = () => { try { return localStorage.getItem("eof_token") || ""; } catch { return ""; } };
  const cabecerasAcred = (extra) => Object.assign({}, extra || {}, TOKEN_ACRED ? { Authorization: "Bearer " + TOKEN_ACRED } : {});

  // Una sola vista visible cada vez: estado (comprobando / sin acceso), formulario o «solicitud enviada».
  function vista(cual) {
    if (modo === "pagina") ocultarEscena(cual !== "estado");
    $("vistaEstado").style.display = cual === "estado" && modo !== "pagina" ? "block" : "none";
    $("vistaFormulario").style.display = cual === "form" ? "block" : "none";
    $("vistaGracias").style.display = cual === "gracias" ? "block" : "none";
    $("progresoBarra").parentNode.style.display = cual === "form" ? "block" : "none";
    if (cual !== "estado") return;
  }
  function pintarProgreso(prog, destino) {
    const cont = destino || $("nvProgreso");
    prog = Array.isArray(prog) ? prog : [];
    cont.hidden = !prog.length;
    cont.innerHTML = prog.map((p) => {
      const pct = Math.min(100, Math.round(((p.actual || 0) / Math.max(1, p.necesarios)) * 100));
      return '<div class="acr-nv-fila-prog' + (p.cumple ? " acr-cumple" : "") + '"><div class="acr-nv-cab"><span>' + esc(TIPOS_REQUISITO[p.tipo] || p.tipo) + '</span><span>' + Math.min(p.actual || 0, p.necesarios) + " / " + p.necesarios + (p.cumple ? " ✓" : "") + '</span></div><div class="acr-nv-barra"><i data-pct="' + pct + '"></i></div></div>';
    }).join("");
    requestAnimationFrame(() => requestAnimationFrame(() => cont.querySelectorAll(".acr-nv-barra i").forEach((i) => { i.style.width = i.dataset.pct + "%"; })));
  }
  function mostrarEstado(titulo, texto, opciones) {
    const o = opciones || {};
    accesoOk = false; USUARIO_ACRED = null; TOKEN_ACRED = ""; comprobando = false;
    if (modo === "pagina") { mostrarLogin(texto || titulo); return; }
    $("estadoTitulo").textContent = titulo;
    $("estadoTexto").textContent = texto || "";
    pintarProgreso(o.progreso);
    $("btnReintentar").hidden = !o.reintentar;
    vista("estado");
  }
  function sesionCaducada() {
    if (modo === "pagina") { mostrarLogin("Tu sesión ha caducado. Vuelve a iniciar sesión."); return; }
    mostrarEstado("Tu sesión ha caducado", "Vuelve a iniciar sesión en el panel para poder pedir una acreditación.");
  }
  // Cuenta válida pero sin nivel suficiente: se explica qué le falta, en vez de un simple error.
  function mostrarBloqueo(b, mensaje) {
    if (modo === "pagina") { mostrarBloqueoEscena(b, mensaje); return; }
    const fotografo = b && b.rol === "fotografo";
    const nivel = Number(b && b.nivel) || 1;
    const nombre = (b && b.nombre ? String(b.nombre).split(" ")[0] : "");
    const niv = NIVELES.find((x) => x.n === nivel);
    const prog = Array.isArray(b && b.progreso) ? b.progreso : [];
    let texto = fotografo
      ? "El formulario se abre a partir del nivel F2 de fotografía. Sigue subiendo galerías de partido para llegar."
      : "Estás en el Nivel " + nivel + (niv ? " (" + niv.nombre + ")" : "") + ". Publica contenido para llegar al Nivel " + NIVEL_MINIMO + " (Aprendiz) y se desbloquea al momento.";
    if (mensaje && !prog.length && !fotografo) texto = mensaje;
    mostrarEstado((nombre ? nombre + ", t" : "T") + "odavía no puedes pedir acreditaciones", texto, { progreso: prog, reintentar: true });
  }
  function etiquetaUsuario(u) {
    if (!u) return "";
    if (u.rol === "admin") return "Responsable";
    if (u.rol === "fotografo") return "Fotógrafo F" + (u.nivel || 2);
    const nv = NIVELES.find((x) => x.n === Number(u.nivel));
    return "Nivel " + (u.nivel || NIVEL_MINIMO) + (nv ? " · " + nv.nombre : "");
  }

  // Pregunta al servidor si esta sesión puede usar el formulario. Si no, lanza un Error con .status y .data.
  async function comprobarAcceso() {
    const res = await api("/api/acreditaciones/pin", {
      method: "POST",
      headers: cabecerasAcred({ "Content-Type": "application/json" }),
      body: JSON.stringify({}),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) { const e = new Error(data.error || "No se ha podido comprobar el acceso."); e.status = res.status; e.data = data; throw e; }
    return data;
  }

  function entrarComoColaborador(usuario, animar) {
    accesoOk = true; USUARIO_ACRED = usuario || null;
    // Se rellena lo que ya sabemos de la cuenta (la persona puede cambiarlo).
    if (usuario) {
      if (usuario.nombre && !$("nombre").value) $("nombre").value = usuario.nombre;
      if (usuario.email && !$("email").value) $("email").value = usuario.email;
      const chip = $("sesionChip");
      chip.textContent = "✓ " + (usuario.nombre || "Sesión iniciada") + " · " + etiquetaUsuario(usuario);
      chip.hidden = false;
    }
    if (modo === "pagina" && animar) { $("caja").classList.add("acr-abierto"); mensajeLogin("Acceso concedido", "ok"); setTimeout(mostrarFormulario, 650); }
    else mostrarFormulario();
  }
  function mostrarFormulario() {
    vista("form");
    actualizarProgreso();
    if (window.EOFTurnstile && window.EOFTurnstile.precalentar) window.EOFTurnstile.precalentar($("turnstile"));
    if (modo === "pagina") window.scrollTo(0, 0);
  }

  // Se llama al abrir la pestaña (y al volver a ella mientras no se haya podido entrar): comprueba el acceso
  // y, la primera vez, pide la configuración del formulario y los clubes personalizados.
  async function abrir() {
    if (modo === "pagina") {
      if (!configCargada) { configCargada = true; cargarConfig(); cargarClubesPersonalizados(); }
      if (!accesoOk) mostrarLogin();
      return;
    }
    if (comprobando || accesoOk) return;
    comprobando = true;
    $("estadoTitulo").textContent = "Comprobando tu acceso…";
    $("estadoTexto").textContent = "";
    pintarProgreso(null);
    $("btnReintentar").hidden = true;
    vista("estado");
    const token = tokenPanel();
    if (!token) { sesionCaducada(); return; }
    TOKEN_ACRED = token;
    if (!configCargada) {
      configCargada = true;
      cargarConfig();
      cargarClubesPersonalizados();
    }
    try {
      const r = await comprobarAcceso();
      comprobando = false;
      entrarComoColaborador(r.usuario);
    } catch (err) {
      if (err.data && err.data.motivo === "nivel") { mostrarBloqueo(err.data.bloqueo, err.data.error); return; }
      if (err.status === 401) { sesionCaducada(); return; }
      if (err.status === 403) { mostrarEstado("No puedes pedir acreditaciones", err.message, { reintentar: true }); return; }
      mostrarEstado("No se ha podido comprobar tu acceso", "Revisa tu conexión e inténtalo de nuevo.", { reintentar: true });
    }
  }
  async function cargarClubesPersonalizados() {
    try {
      const res = await api("/api/custom-clubs");
      const { clubes } = await res.json();
      const o = {};
      for (const c of clubes || []) (o[c.categoria] = o[c.categoria] || []).push(c);
      customClubs = o;
      pintarEquipos();
    } catch { /* se queda la lista fija */ }
  }

// Equipo: todos los clubes de CLUBS_BY_CATEGORY (Hypermotion, Primera y Segunda
// Federación; sin Copa del Rey, sin duplicados, en orden alfabético) + los clubes personalizados que haya
// dado de alta el panel + "Otro".
function listaEquipos() {
  const nombres = new Set();
  Object.values(CLUBS_BY_CATEGORY).forEach((lista) => lista.forEach((n) => nombres.add(n)));
  // Clubes personalizados: solo los de esas mismas tres categorías.
  Object.keys(CLUBS_BY_CATEGORY).forEach((cat) => (customClubs[cat] || []).forEach((c) => nombres.add(c.nombre)));
  return [...nombres].sort((a, b) => a.localeCompare(b, "es", { sensitivity: "base" }));
}
const selEquipo = $("equipo");
function pintarEquipos() {
  const actual = selEquipo.value;
  selEquipo.innerHTML = '<option value="">' + ((PREG.equipo && PREG.equipo.ayuda) || "Elige un equipo…") + '</option>';
  listaEquipos().forEach((e) => { const o = document.createElement("option"); o.value = e; o.textContent = e; selEquipo.appendChild(o); });
  const otro = document.createElement("option"); otro.value = "__otro__"; otro.textContent = "Otro…"; selEquipo.appendChild(otro);
  if (actual) selEquipo.value = actual;
}
pintarEquipos();
// Clubes que reciben las acreditaciones en su propio formulario/portal oficial. Al elegir el equipo se enseña un
// aviso con el enlace (no bloquea nada: el formulario de ElOtroFútbol sigue disponible). Para añadir otro club,
// basta una línea más aquí con el nombre exacto del equipo tal y como sale en el desplegable.
const FORMULARIOS_ACREDITACION_CLUB = {
  "SD Ponferradina": "https://sdponferradina.clibomanager.com/club/1d49b29d-c1d5-4cad-b488-6bf6e4d732e9/team/7614970a-6032-4390-b8fc-271a0ae1c75c",
};
function pintarAvisoClub() {
  const caja = $("avisoClub"); if (!caja) return;
  const url = FORMULARIOS_ACREDITACION_CLUB[selEquipo.value];
  caja.textContent = "";
  if (!url) { caja.hidden = true; return; }
  const icono = document.createElement("span"); icono.className = "acr-aviso-club-icono"; icono.setAttribute("aria-hidden", "true"); icono.textContent = "📝";
  const cuerpo = document.createElement("div"); cuerpo.className = "acr-aviso-club-cuerpo";
  const titulo = document.createElement("p"); titulo.className = "acr-aviso-club-titulo"; titulo.textContent = selEquipo.value + " tiene su propio formulario de acreditaciones";
  const texto = document.createElement("p"); texto.className = "acr-aviso-club-texto"; texto.textContent = "El club gestiona las acreditaciones desde su portal oficial. Solicítala allí además de rellenar este formulario.";
  const enlace = document.createElement("a"); enlace.className = "acr-aviso-club-enlace"; enlace.href = url; enlace.target = "_blank"; enlace.rel = "noopener noreferrer";
  enlace.textContent = "Abrir el formulario del club \u2197";
  cuerpo.append(titulo, texto, enlace); caja.append(icono, cuerpo); caja.hidden = false;
}
selEquipo.addEventListener("change", () => {
  const otro = selEquipo.value === "__otro__";
  $("equipoOtro").style.display = otro ? "block" : "none";
  if (otro) $("equipoOtro").focus();
  pintarAvisoClub();
});

// ---------- Partidos del equipo (desplegable de "jornada y partido") ----------
// Al elegir equipo se piden sus próximos partidos a /api/results (la misma API
// pública que usa el calendario). El valor guardado es siempre
// "Jornada N: Local - Visitante (dd/mm/aaaa hh:mm)", fácil de leer y de procesar
// después (p. ej. para el correo al club). "Otro partido…" deja escribirlo a mano.
const selJornada = $("jornadaSel");
const inpJornada = $("jornada");
let jornadaToken = 0;
let valoresCopa = new Set(); // partidos de Copa del Rey elegibles cuando el equipo es de Hypermotion
const DIAS_ES = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];

function partesFecha(f) {
  const m = String(f || "").match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/);
  if (!m) return null;
  return { y: +m[1], mo: +m[2], d: +m[3], hh: m[4], mm: m[5] };
}
function fechaCorta(f) {
  const p = partesFecha(f); if (!p) return "";
  const dia = DIAS_ES[new Date(p.y, p.mo - 1, p.d).getDay()];
  const base = dia + " " + String(p.d).padStart(2, "0") + "/" + String(p.mo).padStart(2, "0");
  return p.hh ? base + " " + p.hh + ":" + p.mm : base;
}
function fechaLarga(f) {
  const p = partesFecha(f); if (!p) return "";
  const base = String(p.d).padStart(2, "0") + "/" + String(p.mo).padStart(2, "0") + "/" + p.y;
  return p.hh ? base + " " + p.hh + ":" + p.mm : base;
}
function claveFecha(r) {
  const p = partesFecha(r.fecha_partido);
  return p ? p.y * 1e8 + p.mo * 1e6 + p.d * 1e4 + (p.hh ? +p.hh * 100 + +p.mm : 0) : Infinity;
}
function modoJornada(modo, aviso) {
  // modo: "esperando" (sin equipo), "lista" (desplegable) o "libre" (texto a mano)
  inpJornada.style.display = modo === "libre" ? "block" : "none";
  mostrarCampoFecha();
  const ay = $("ayudaJornada");
  ay.style.display = aviso ? "block" : "none";
  ay.textContent = aviso || "";
}
// Fecha obligatoria cuando el partido se escribe a mano (copas, etc.): sin ella el panel no puede clasificar por urgencia.
const jornadaManual = () => inpJornada.style.display === "block" && pActiva("jornada_partido");
function hoyLocalISO() {
  const d = new Date();
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}
function mostrarCampoFecha() {
  const card = $("campoFechaPartido");
  if (!card) return;
  const ver = jornadaManual();
  card.style.display = ver ? "" : "none";
  if (!ver) card.classList.remove("acr-invalido");
  $("fechaPartido").min = hoyLocalISO();
}
// AAAA-MM-DD → dd/mm/aaaa
function fechaDMA(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || "");
  return m ? m[3] + "/" + m[2] + "/" + m[1] : "";
}
// Fecha (AAAA-MM-DD) del partido: la que elige la persona si lo escribe a mano; si lo elige de la lista, la del calendario.
let fechasLista = new Map();
function fechaPartidoActual() {
  if (jornadaManual()) return $("fechaPartido").value || "";
  return fechasLista.get(selJornada.value) || "";
}
function valorJornada() {
  if (selJornada.value === "__otro__" || selJornada.disabled) {
    const t = inpJornada.value.trim();
    const f = jornadaManual() ? fechaDMA($("fechaPartido").value) : "";
    return t && f && !t.includes(f) ? t + " (" + f + ")" : t;
  }
  return selJornada.value;
}
async function cargarPartidosEquipo() {
  const equipo = selEquipo.value;
  const token = ++jornadaToken;
  selJornada.innerHTML = "";
  inpJornada.value = "";
  fechasLista = new Map();
  const opt = (v, t) => { const o = document.createElement("option"); o.value = v; o.textContent = t; selJornada.appendChild(o); };
  if (!equipo) {
    selJornada.disabled = true; opt("", "Elige primero un equipo…"); modoJornada("esperando"); actualizarProgreso(); return;
  }
  if (equipo === "__otro__") {
    selJornada.disabled = true; opt("", "Escríbelo abajo"); modoJornada("libre", "Como has elegido otro equipo, escribe la jornada y el partido."); actualizarProgreso(); return;
  }
  // Clubes de LaLiga Hypermotion: solo se tramitan sus partidos de Copa del Rey (en LaLiga no), así que
  // únicamente se piden y se enseñan esos y no hay "Otro partido…" a mano.
  const soloCopa = esHypermotion(equipo);
  valoresCopa = new Set();
  selJornada.disabled = true; opt("", "Cargando partidos…"); modoJornada("esperando");
  let partidos = null;
  try {
    const ayer = new Date(Date.now() - 86400000);
    const desde = ayer.getFullYear() + "-" + String(ayer.getMonth() + 1).padStart(2, "0") + "-" + String(ayer.getDate()).padStart(2, "0");
    const res = await api("/api/results?club=" + encodeURIComponent(equipo) + "&desde_fecha=" + desde + "&limit=0" + (soloCopa ? "&competicion=copa_del_rey" : ""));
    if (!res.ok) throw new Error("http " + res.status);
    const data = await res.json();
    partidos = (data.results || [])
      .filter((r) => ["programado", "en_juego", "retrasado"].includes(r.estado))
      .filter((r) => !soloCopa || r.competicion === "copa_del_rey")
      .sort((a, b) => claveFecha(a) - claveFecha(b));
  } catch { partidos = null; }
  if (token !== jornadaToken) return; // el usuario cambió de equipo mientras cargaba
  selJornada.innerHTML = "";
  if (soloCopa) {
    // Sin conexión o sin ese partido todavía en el calendario: NO se bloquea el equipo. Se deja escribir el
    // partido de Copa del Rey a mano (debe decir "Copa del Rey"); el servidor lo vuelve a comprobar.
    if (!partidos || !partidos.length) {
      selJornada.disabled = true;
      opt("", partidos === null ? "No se han podido cargar los partidos" : "No hay partidos de Copa del Rey en el calendario");
      modoJornada("libre", equipo + " juega en LaLiga Hypermotion: solo tramitamos su Copa del Rey. Escribe el partido de Copa del Rey, por ejemplo «Copa del Rey: " + equipo + " - Rival (dd/mm/aaaa)».");
      actualizarProgreso();
      return;
    }
  } else if (partidos === null) {
    selJornada.disabled = true; opt("", "No se han podido cargar los partidos");
    modoJornada("libre", "No hemos podido cargar los partidos. Escribe la jornada y el partido a mano."); actualizarProgreso(); return;
  }
  if (!partidos.length) {
    selJornada.disabled = true; opt("", "No hay partidos programados");
    modoJornada("libre", "No hay partidos programados para este equipo. Escribe la jornada y el partido a mano."); actualizarProgreso(); return;
  }
  selJornada.disabled = false;
  opt("", soloCopa ? "Elige el partido de Copa del Rey…" : "Elige el partido…");
  partidos.forEach((r) => {
    const j = r.jornada ? "Jornada " + r.jornada : "";
    const f = fechaCorta(r.fecha_partido);
    const par = r.equipo_local + " - " + r.equipo_visitante;
    const etiqueta = [j ? "J" + r.jornada : "", par, f].filter(Boolean).join(" · ");
    const fl = fechaLarga(r.fecha_partido);
    const valor = (j ? j + ": " : "") + par + (fl ? " (" + fl + ")" : "");
    opt(valor, etiqueta);
    const pf = partesFecha(r.fecha_partido);
    if (pf) fechasLista.set(valor, pf.y + "-" + String(pf.mo).padStart(2, "0") + "-" + String(pf.d).padStart(2, "0"));
    if (soloCopa) valoresCopa.add(valor);
  });
  opt("__otro__", soloCopa ? "Otro partido de Copa del Rey…" : "Otro partido…");
  modoJornada("lista", soloCopa ? equipo + " juega en LaLiga Hypermotion: solo tramitamos acreditaciones para sus partidos de Copa del Rey." : "");
  actualizarProgreso();
}
// Selector de fecha: todo el campo abre el calendario y se muestra la fecha en claro (día de la semana, "en N días"…).
const DIAS_LARGOS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const MESES_LARGOS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
function actualizarChipFecha() {
  const chip = $("chipFecha"); if (!chip) return;
  const p = partesFecha($("fechaPartido").value);
  if (!p) { chip.classList.remove("acr-visible", "acr-hoy", "acr-mal"); return; }
  const f = new Date(p.y, p.mo - 1, p.d);
  const h = new Date(); const hoy = new Date(h.getFullYear(), h.getMonth(), h.getDate());
  const dif = Math.round((f - hoy) / 86400000);
  const txt = DIAS_LARGOS[f.getDay()].replace(/^./, (c) => c.toUpperCase()) + ", " + p.d + " de " + MESES_LARGOS[p.mo - 1] + " de " + p.y;
  let rel = "", clase = "";
  if (dif < 0) { rel = "Fecha pasada"; clase = "acr-mal"; }
  else if (dif === 0) { rel = "Hoy"; clase = "acr-hoy"; }
  else if (dif === 1) { rel = "Mañana"; }
  else { rel = "En " + dif + " días"; }
  chip.classList.remove("acr-hoy", "acr-mal");
  if (clase) chip.classList.add(clase);
  chip.querySelector(".acr-fc-txt").textContent = txt;
  chip.querySelector(".acr-fc-rel").textContent = rel;
  chip.classList.add("acr-visible");
}
$("fechaPartido").addEventListener("input", () => { $("campoFechaPartido").classList.remove("acr-invalido"); actualizarChipFecha(); });
$("fechaPartido").addEventListener("change", actualizarChipFecha);
// Firefox y Safari no abren el calendario al pulsar sobre el texto: lo abrimos nosotros.
$("fechaPartido").closest(".acr-fecha-caja").addEventListener("click", (e) => {
  const inp = $("fechaPartido");
  if (e.target === inp && !("webkitAppearance" in inp.style && /Chrome|Edg/.test(navigator.userAgent))) { try { inp.showPicker && inp.showPicker(); } catch (_) {} }
  else if (e.target !== inp) { try { inp.focus(); inp.showPicker && inp.showPicker(); } catch (_) {} }
});
selJornada.addEventListener("change", () => {
  const otro = selJornada.value === "__otro__";
  modoJornada(otro ? "libre" : "lista");
  if (otro) inpJornada.focus();
});
selEquipo.addEventListener("change", cargarPartidosEquipo);

// Radios (con "Otro" opcional con texto)
function pintarRadios(contId, name, valores, conOtro) {
  const cont = $(contId);
  valores.forEach((v) => {
    const l = document.createElement("label"); l.className = "acr-opcion";
    const i = document.createElement("input"); i.type = "radio"; i.name = "acr_" + name; i.value = v;
    const s = document.createElement("span"); s.textContent = v;
    l.append(i, s); cont.appendChild(l);
  });
  if (conOtro) {
    const l = document.createElement("label"); l.className = "acr-opcion acr-opcion-otro";
    const i = document.createElement("input"); i.type = "radio"; i.name = "acr_" + name; i.value = "__otro__";
    const s = document.createElement("span"); s.textContent = "Otro:";
    const t = document.createElement("input"); t.type = "text"; t.maxLength = 150; t.id = idDe(name + "Otro"); t.setAttribute("aria-label", "Otro");
    t.addEventListener("focus", () => { i.checked = true; });
    l.append(i, s, t); cont.appendChild(l);
  }
}
function pintarOpciones() {
  $("opcionesEvento").innerHTML = ""; $("opcionesAcreditacion").innerHTML = "";
  pintarRadios("opcionesEvento", "tipo_evento", EVENTOS, EVENTO_OTRO);
  pintarRadios("opcionesAcreditacion", "tipo_acreditacion", ACREDITACIONES, false);
}
pintarOpciones();
aplicarPreguntas();
// Textos y listas editables desde el panel (se piden al abrir el formulario por primera vez).
async function cargarConfig() {
  try {
    const res = await api("/api/acreditaciones/config");
    if (!res.ok) return;
    const c = await res.json();
    if (Array.isArray(c.eventos)) EVENTOS = c.eventos;
    if (Array.isArray(c.acreditaciones) && c.acreditaciones.length) ACREDITACIONES = c.acreditaciones;
    EVENTO_OTRO = c.evento_otro !== false;
    if (c.preguntas) PREG = c.preguntas;
    if (c.secciones) SECC = c.secciones;
    aplicarPreguntas();
    pintarOpciones();
    const poner = (id, v) => { if (v && $(id)) $(id).textContent = v; };
    poner("cfgTitulo", c.titulo); poner("cfgIntro", c.intro); poner("cfgAviso", c.aviso);
    poner("cfgConfirmacion", c.confirmacion); poner("cfgGracias", c.gracias);
  } catch {}
}

function valorRadio(name) {
  const marcado = q(`input[name="acr_${name}"]:checked`);
  if (!marcado) return "";
  if (marcado.value === "__otro__") {
    const t = ($(name + "Otro").value || "").trim();
    return t ? "Otro: " + t : "";
  }
  return marcado.value;
}

function marcar(campo, malo) {
  const el = q(`[data-campo="${campo}"]`);
  if (el) {
    el.classList.remove("acr-invalido");
    if (malo) { void el.offsetWidth; el.classList.add("acr-invalido"); }
  }
  return !malo;
}

// Nombre completo: al menos nombre y apellido (dos palabras).
const NOMBRES_DE_PILA = new Set("jose juan luis miguel manuel jesus maria angel carlos antonio francisco javier alberto ramon pedro pablo ana carmen david daniel alejandro fernando rafael sergio adrian ruben ivan oscar victor raul diego jorge andres enrique ignacio mario joaquin eduardo jaime roberto laura lucia marta paula sara cristina elena isabel patricia rosa teresa pilar beatriz nuria irene silvia eva alba".split(" "));
function nombreCompletoOk(n) {
  const p = String(n || "").trim().split(/\s+/).filter(Boolean);
  if (p.length < 2) return false;
  // "Jose Luis" o "Miguel Ángel" son dos palabras pero solo nombre de pila: faltan apellidos.
  const sin = (t) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  return !(p.length === 2 && p.every((w) => NOMBRES_DE_PILA.has(sin(w))));
}

function recoger() {
  let equipo = selEquipo.value;
  if (equipo === "__otro__") equipo = ($("equipoOtro").value || "").trim();
  return {
    nombre: $("nombre").value.trim(),
    email: $("email").value.trim(),
    dni: $("dni").value.trim(),
    equipo,
    tipo_evento: valorRadio("tipo_evento"),
    tipo_acreditacion: valorRadio("tipo_acreditacion"),
    funciones: $("funciones").value.trim(),
    jornada_partido: valorJornada(),
    fecha_partido: fechaPartidoActual(),
    confirmo: true, // firmar el contrato es la confirmación (el servidor sigue exigiéndolo)
    web: $("web").value,
  };
}

// Progreso y marca de "campo completo" mientras se rellena.
function estadoCampos(d) {
  const dni = d.dni.replace(/[\s.-]/g, "");
  return {
    nombre: nombreCompletoOk(d.nombre),
    email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email),
    dni: dni.length >= 5 && /^[A-Za-z0-9]+$/.test(dni),
    equipo: !!d.equipo,
    tipo_evento: !!d.tipo_evento,
    tipo_acreditacion: !!d.tipo_acreditacion,
    funciones: !!d.funciones,
    jornada_partido: !!d.jornada_partido,
    confirmo: !!firmaPrevia,
  };
}
function actualizarProgreso() {
  const est = estadoCampos(recoger());
  let hechos = 0, total = 0;
  Object.keys(est).forEach((campo) => {
    const el = q(`[data-campo="${campo}"]`);
    const visible = campo === "confirmo" || pActiva(campo);
    const cuenta = campo === "confirmo" || pObligatoria(campo);
    if (el) {
      el.classList.toggle("acr-completo", visible && est[campo]);
      if (est[campo]) el.classList.remove("acr-invalido");
    }
    if (cuenta) { total++; if (est[campo]) hechos++; }
  });
  $("progresoBarra").style.width = Math.round((hechos / Math.max(1, total)) * 100) + "%";
}
["input", "change"].forEach((ev) => $("form").addEventListener(ev, actualizarProgreso));

function validar(d) {
  const dniLimpio = d.dni.replace(/[\s.-]/g, "");
  const dniMal = pActiva("dni") && (dniLimpio ? (dniLimpio.length < 5 || !/^[A-Za-z0-9]+$/.test(dniLimpio)) : pObligatoria("dni"));
  const resultados = [
    marcar("nombre", !nombreCompletoOk(d.nombre)),
    marcar("email", !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email)),
    marcar("dni", dniMal),
    marcar("equipo", !d.equipo),
    marcar("tipo_evento", pObligatoria("tipo_evento") && !d.tipo_evento),
    marcar("tipo_acreditacion", !d.tipo_acreditacion),
    marcar("funciones", pObligatoria("funciones") && !d.funciones),
    marcar("jornada_partido", pObligatoria("jornada_partido") && !d.jornada_partido),
    marcar("fecha_partido", jornadaManual() && (!d.fecha_partido || d.fecha_partido < hoyLocalISO())),
  ];
  const errF = $("errFechaPartido");
  if (errF) errF.textContent = d.fecha_partido && d.fecha_partido < hoyLocalISO() ? "La fecha del partido no puede ser anterior a hoy." : "Indica la fecha del partido (es obligatoria).";
  return resultados.every(Boolean);
}

// Ventana de aviso genérica. opciones = [{ btn, valor }]: la primera es la opción segura (Escape y clic fuera
// la eligen). Devuelve el valor de la opción pulsada. Foco dentro del aviso, Tab en bucle y devuelve el foco al cerrar.
function abrirAviso(fondo, caja, opciones) {
  return new Promise((resolve) => {
    const previo = document.activeElement;
    const botones = opciones.map((o) => o.btn);
    let cerrado = false;
    const cerrar = (valor, devolverFoco) => {
      if (cerrado) return; cerrado = true;
      document.removeEventListener("keydown", teclas, true);
      fondo.removeEventListener("mousedown", fuera);
      botones.forEach((b) => { b.onclick = null; });
      fondo.hidden = true;
      document.body.classList.remove("acr-conf-abierto");
      if (devolverFoco && previo && previo.focus) { try { previo.focus(); } catch (e) {} }
      resolve(valor);
    };
    const teclas = (ev) => {
      if (ev.key === "Escape") { ev.preventDefault(); ev.stopPropagation(); cerrar(opciones[0].valor, true); return; }
      if (ev.key !== "Tab") return;
      ev.preventDefault();
      const i = botones.indexOf(document.activeElement);
      botones[(i + (ev.shiftKey ? botones.length - 1 : 1)) % botones.length].focus();
    };
    const fuera = (ev) => { if (ev.target === fondo) cerrar(opciones[0].valor, true); };
    opciones.forEach((o, i) => { o.btn.onclick = () => cerrar(o.valor, i === 0); });
    document.addEventListener("keydown", teclas, true);
    fondo.addEventListener("mousedown", fuera);
    document.body.classList.add("acr-conf-abierto");
    fondo.hidden = false;
    caja.scrollTop = 0;
    botones[0].focus();
  });
}

// Aviso "otra persona ya pidió esta acreditación". Devuelve "volver" (cambiar la solicitud) o "forzar".
function avisarConflicto(d) {
  // Los valores los escribió la persona: siempre con textContent, nunca como HTML.
  $("confFuncion").textContent = d.tipo_acreditacion;
  $("confEquipo").textContent = d.equipo;
  $("confJornada").textContent = d.jornada_partido;
  $("confJornada").hidden = !d.jornada_partido;
  $("confTipo").textContent = d.tipo_acreditacion;
  return abrirAviso($("confFondo"), $("confCaja"), [
    { btn: $("confVolver"), valor: "volver" },
    { btn: $("confForzar"), valor: "forzar" },
  ]);
}

// ---------- LaLiga Hypermotion: solo Copa del Rey ----------
// En liga es fútbol profesional y LaLiga exige requisitos muy altos; en Copa del Rey no. Con un club de Hypermotion
// solo se ofrecen sus partidos de Copa del Rey (si no hay ninguno, se avisa). El servidor lo comprueba otra vez
// y devuelve 422 si el partido no es de Copa del Rey, aunque se salten este aviso.
const HYPERMOTION_ALIAS = ["Celta B", "Celta de Vigo B", "Celta Vigo B", "RC Celta B", "Sporting", "Sporting de Gijón", "Sporting Gijón", "Real Sporting de Gijón",
  "Albacete", "Almería", "Tenerife", "Mallorca", "Burgos", "Las Palmas", "Castellón", "Girona", "Cádiz", "Granada", "Sabadell",
  "Córdoba", "Eibar", "Valladolid", "Eldense", "Ceuta", "Leganés", "Andorra", "Oviedo", "Real Sociedad B"];
function claveEquipo(t) {
  const SIGLAS = ["cd", "ud", "sd", "cf", "rc", "rcd", "ce", "ad", "fc"];
  return String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, " ").trim().split(" ").filter((p) => p && !SIGLAS.includes(p)).join(" ");
}
function esHypermotion(equipo) {
  const k = claveEquipo(equipo);
  if (!k || k === "otro") return false;
  const nombres = [...(CLUBS_BY_CATEGORY.hypermotion || []), ...((customClubs.hypermotion || []).map((c) => c.nombre)), ...HYPERMOTION_ALIAS];
  return nombres.some((n) => claveEquipo(n) === k);
}
function avisarHypermotion(equipo, motivo) {
  $("hmEquipo").textContent = equipo;
  $("hmChipEquipo").textContent = equipo;
  $("hmMotivo").textContent = motivo === "error"
    ? " No hemos podido comprobar ahora si tiene algún partido de Copa del Rey programado. Inténtalo de nuevo en unos minutos."
    : motivo === "sin_copa" ? " Ahora mismo no hay ningún partido de Copa del Rey programado para este equipo."
    : " El partido que has indicado no es de Copa del Rey.";
  return abrirAviso($("hmFondo"), $("hmCaja"), [{ btn: $("hmEntendido"), valor: "entendido" }]);
}
// Enseña el aviso y deja el equipo en blanco para que se elija otro (no se puede seguir con uno de Hypermotion).
let hmAbierto = false;
async function bloquearHypermotion(equipo, motivo) {
  if (hmAbierto) return;
  hmAbierto = true;
  try { await avisarHypermotion(equipo, motivo); } finally { hmAbierto = false; }
  $("equipoOtro").value = ""; $("equipoOtro").style.display = "none";
  selEquipo.value = "";
  selEquipo.dispatchEvent(new Event("change", { bubbles: true }));
  actualizarProgreso();
  selEquipo.focus();
}
// Elegir un club de Hypermotion ya no se bloquea al momento: sigue el formulario y solo se ofrecen sus partidos
// de Copa del Rey (cargarPartidosEquipo). Si el equipo se escribe en "Otro…", decide el servidor al enviar.

// forzar = true cuando la persona ya vio el aviso de conflicto y decidió enviarla igualmente.
async function enviarSolicitud(datos, forzar) {
  const estado = $("estado");
  const boton = $("btnEnviar");
  const reponerBoton = () => { boton.disabled = false; boton.classList.remove("acr-cargando"); boton.textContent = "Enviar solicitud"; };
  boton.disabled = true; boton.classList.add("acr-cargando"); boton.textContent = forzar ? "Enviando forzada..." : "Enviando...";
  try {
    const contTs = $("turnstile");
    const turnstileToken = window.EOFTurnstile ? await window.EOFTurnstile.esperarToken(contTs) : "";
    const res = await api("/api/acreditaciones", {
      method: "POST",
      headers: cabecerasAcred({ "Content-Type": "application/json" }),
      body: JSON.stringify(forzar ? { ...datos, turnstileToken, forzar: true } : { ...datos, turnstileToken }),
    });
    if (window.EOFTurnstile) window.EOFTurnstile.reiniciar(contTs);
    const data = await res.json().catch(() => ({}));
    if (res.status === 401) { sesionCaducada(); return; }
    if (res.status === 403 && (data.motivo === "nivel" || data.motivo === "rol")) {
      // Le han bajado el nivel (o cambiado el rol) mientras rellenaba el formulario.
      if (data.motivo === "nivel") mostrarBloqueo(data.bloqueo, data.error); else mostrarEstado("No puedes pedir acreditaciones", data.error || "Tu cuenta ya no tiene acceso al formulario.");
      return;
    }
    if (res.status === 422 && data.categoria_no_cubierta === "hypermotion") {
      // El servidor también rechaza Hypermotion (por si se saltaron el aviso): mismo aviso, y a elegir otro equipo.
      reponerBoton();
      await bloquearHypermotion(data.equipo || datos.equipo, "liga");
      return;
    }
    if (res.status === 409 && data.conflicto && !forzar) {
      // Otra persona ya pidió exactamente lo mismo: no se ha guardado nada. Se avisa y se deja elegir.
      reponerBoton();
      const eleccion = await avisarConflicto(datos);
      if (eleccion === "forzar") await enviarSolicitud(datos, true);
      return;
    }
    if (res.status === 400 && data.motivo) {
      // Fallo del captcha (Turnstile): se explica qué ha pasado y se deja el código para poder diagnosticarlo.
      const m = String(data.motivo);
      let texto = data.error || "No se ha podido verificar el captcha.";
      if (m === "sin-token-del-navegador") texto = "El verificador anti-bots no ha llegado a cargarse en tu navegador. Recarga la página (Ctrl+F5); si sigue igual, desactiva el bloqueador de anuncios/contenido para esta web o prueba desde otro navegador.";
      else if (/timeout-or-duplicate|invalid-input-response/.test(m)) texto = "La verificación anti-bots ha caducado. Vuelve a pulsar «Enviar solicitud».";
      throw new Error(texto + " (código: " + m + ")");
    }
    if (!res.ok) throw new Error(data.error || "No se ha podido enviar la solicitud.");
    if (data.duplicada) {
      // El servidor ya tenía esta misma solicitud de esta persona: no se ha duplicado. Se dice, en vez de dar las gracias como si fuera nueva.
      const dd = dupDatos();
      dupUltima = { clave: JSON.stringify(dd), duplicada: true, conflicto: false };
      dupPintar(dupUltima, dd);
      estado.textContent = "Esta acreditación ya estaba solicitada a tu nombre: no la hemos duplicado.";
      estado.classList.add("acr-error");
      return;
    }
    dupUltima = null; dupPintar(null);
    firmaPrevia = null; pintarCond();
    vista("gracias");
  } catch (err) {
    estado.textContent = err.message || "No se ha podido enviar la solicitud. Inténtalo de nuevo en unos minutos.";
    estado.classList.add("acr-error");
  } finally {
    reponerBoton();
  }
}

// Contrato de acreditación (js/acreditacion-contrato.js + css/acreditacion-contrato.css): se carga la primera vez que hace falta,
// así sirve igual en /acreditacion que en la pestaña del panel sin tocar sus HTML. Devuelve la firma o null si la persona lo cierra.
let promesaContrato = null;
function cargarContrato() {
  if (window.EOFContrato) return Promise.resolve(true);
  if (promesaContrato) return promesaContrato;
  promesaContrato = new Promise((resolve) => {
    const base = "/";
    if (!document.querySelector('link[data-acn]')) {
      const l = document.createElement("link"); l.rel = "stylesheet"; l.href = base + "css/acreditacion-contrato.css?v=15b7d22d"; l.setAttribute("data-acn", "1");
      document.head.appendChild(l);
    }
    const sc = document.createElement("script"); sc.src = base + "js/acreditacion-contrato.js?v=610e9f9d";
    sc.onload = () => resolve(!!window.EOFContrato);
    sc.onerror = () => { promesaContrato = null; resolve(false); };
    document.head.appendChild(sc);
  });
  return promesaContrato;
}
// Firma hecha con el botón «Leer y firmar las condiciones» (antes de enviar). Se reutiliza al enviar si el nombre no ha cambiado.
const normNombre = (t) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim().toLowerCase();
function pintarCond() {
  const b = $("btnCond"), e = $("condEstado");
  if (!b || !e) return;
  const ok = !!firmaPrevia;
  b.classList.toggle("acr-firmado", ok);
  b.disabled = ok; // ya firmado: no se puede volver a firmar (si cambia el nombre, la firma se anula y se reabre)
  b.querySelector(".acr-bc-tit").textContent = ok ? "Contrato firmado" : "Leer y firmar el contrato de acreditación";
  b.querySelector(".acr-bc-sub").textContent = ok ? "Ya lo has firmado: no hace falta volver a firmarlo" : "Lectura rápida · firmas con el dedo o el ratón";
  e.classList.toggle("acr-ok", ok);
  e.textContent = ok ? "✓ Contrato firmado por " + firmaPrevia.nombre : "Pendiente de firma";
  actualizarProgreso();
}
async function pedirFirma(nombre) {
  if (!(await cargarContrato())) return undefined;
  return window.EOFContrato.firmar({ nombre });
}

$("btnCond").addEventListener("click", async () => {
  if (firmaPrevia) return;
  const estado = $("estado"); estado.textContent = ""; estado.className = "acr-estado";
  const nombre = recoger().nombre;
  const f = await pedirFirma(nombre);
  if (f === undefined) { estado.textContent = "No se ha podido cargar el contrato de acreditación. Recarga la página (Ctrl+F5) e inténtalo de nuevo."; estado.classList.add("acr-error"); return; }
  if (f) firmaPrevia = f;
  pintarCond();
});
$("form").addEventListener("input", () => {
  if (firmaPrevia && normNombre(recoger().nombre) !== normNombre(firmaPrevia.nombre)) { firmaPrevia = null; pintarCond(); }
});

// ---------- Comprobador anti-duplicados ----------
// Mientras se rellena, y otra vez antes de pedir la firma, pregunta al servidor si ESTA MISMA persona ya tiene una
// solicitud viva para este partido y función (duplicada: no se vuelve a guardar) o si OTRA persona ya pidió esa
// función (conflicto: se avisa al enviar). Es una ayuda: si falla no estorba y el servidor lo comprueba al guardar.
let dupTimer = null, dupSeq = 0, dupUltima = null; // dupUltima = { clave, duplicada, conflicto }
function dupDatos() {
  const d = recoger();
  return { nombre: d.nombre, email: d.email, dni: d.dni, equipo: d.equipo, tipo_evento: d.tipo_evento, tipo_acreditacion: d.tipo_acreditacion, jornada_partido: d.jornada_partido, fecha_partido: d.fecha_partido };
}
function dupListo(d) {
  const persona = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email) || d.dni.replace(/[\s.-]/g, "").length >= 5 || nombreCompletoOk(d.nombre);
  return !!(d.equipo && d.tipo_acreditacion && (d.jornada_partido || d.fecha_partido) && persona);
}
function dupPintar(r, d) {
  const caja = $("dup");
  if (!caja) return;
  caja.textContent = "";
  if (!r || (!r.duplicada && !r.conflicto)) { caja.hidden = true; caja.className = "acr-dup"; return; }
  caja.className = "acr-dup " + (r.duplicada ? "acr-dup-repetida" : "acr-dup-ocupada");
  const ico = document.createElement("span");
  ico.className = "acr-dup-ico"; ico.setAttribute("aria-hidden", "true"); ico.textContent = r.duplicada ? "✓" : "!";
  const tx = document.createElement("div");
  tx.className = "acr-dup-txt";
  const t = document.createElement("b");
  t.textContent = r.duplicada ? "Ya tienes esta acreditación solicitada" : "Otra persona ya la ha pedido";
  const p = document.createElement("p");
  // Los valores los escribió la persona: siempre con textContent, nunca como HTML.
  p.textContent = r.duplicada
    ? "Tu solicitud de " + d.tipo_acreditacion + " para " + d.equipo + " en este partido ya está registrada, así que no hace falta enviarla otra vez."
    : "Otra persona ya ha solicitado la acreditación de " + d.tipo_acreditacion + " para este partido. Puedes cambiarla o enviarla igualmente, pero lo normal es que el club no la conceda.";
  tx.append(t, p);
  caja.append(ico, tx);
  caja.hidden = false;
}
async function dupComprobar() {
  const d = dupDatos();
  if (!dupListo(d)) { dupSeq++; dupUltima = null; dupPintar(null); return null; }
  const clave = JSON.stringify(d);
  if (dupUltima && dupUltima.clave === clave) return dupUltima;
  const mi = ++dupSeq;
  try {
    const res = await api("/api/acreditaciones/comprobar", {
      method: "POST",
      headers: cabecerasAcred({ "Content-Type": "application/json" }),
      body: JSON.stringify(d),
    });
    const data = await res.json().catch(() => ({}));
    if (mi !== dupSeq) return null; // ha llegado una consulta más reciente
    if (!res.ok || data.sin_comprobar) { dupPintar(null); return null; }
    dupUltima = { clave, duplicada: !!data.duplicada, conflicto: !!data.conflicto };
    dupPintar(dupUltima, d);
    return dupUltima;
  } catch (e) { return null; }
}
function dupProgramar() { clearTimeout(dupTimer); dupTimer = setTimeout(dupComprobar, 700); }
$("form").addEventListener("input", dupProgramar);
$("form").addEventListener("change", dupProgramar);

$("form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const estado = $("estado"); estado.textContent = ""; estado.className = "acr-estado";
  const datos = recoger();
  // Club de Hypermotion elegido de la lista: solo vale con uno de sus partidos de Copa del Rey.
  // (también vale un partido escrito a mano si dice "Copa del Rey": puede no estar aún en el calendario)
  if (selEquipo.value !== "__otro__" && esHypermotion(datos.equipo) && !valoresCopa.has(datos.jornada_partido) && !/copa\s+del\s+rey/i.test(datos.jornada_partido || "")) {
    if (datos.jornada_partido) { await bloquearHypermotion(datos.equipo, "liga"); return; }
  }
  if (!validar(datos)) {
    const primero = q(".acr-campo.acr-invalido");
    if (primero) primero.scrollIntoView({ behavior: "smooth", block: "center" });
    estado.textContent = "Revisa los campos marcados en rojo.";
    estado.classList.add("acr-error");
    return;
  }
  // Comprobador anti-duplicados: si esta misma persona ya la tiene pedida, no se firma ni se envía nada.
  const dup = await dupComprobar();
  if (dup && dup.duplicada) {
    estado.textContent = "Esta acreditación ya está solicitada a tu nombre: no hace falta enviarla otra vez.";
    estado.classList.add("acr-error");
    const caja = $("dup"); if (caja) caja.scrollIntoView({ behavior: "smooth", block: "center" });
    return;
  }
  // Sin firmar el contrato no se envía nada (el servidor lo vuelve a comprobar).
  const boton = $("btnEnviar");
  boton.disabled = true;
  let firma;
  try {
    firma = firmaPrevia && normNombre(firmaPrevia.nombre) === normNombre(datos.nombre) ? firmaPrevia : await pedirFirma(datos.nombre);
  } finally { boton.disabled = false; }
  if (firma) { firmaPrevia = firma; pintarCond(); }
  if (firma === undefined) {
    estado.textContent = "No se ha podido cargar el contrato de acreditación. Recarga la página (Ctrl+F5) e inténtalo de nuevo.";
    estado.classList.add("acr-error");
    return;
  }
  if (!firma) {
    estado.textContent = "Para enviar la solicitud tienes que leer y firmar las condiciones de acreditación.";
    estado.classList.add("acr-error");
    return;
  }
  datos.contrato = firma;
  await enviarSolicitud(datos, false);
});


  // ---------- Pantalla de acceso (solo modo "pagina") ----------
  const escena = modo === "pagina" ? $("escena") : null;
  function ocultarEscena(salir) {
    if (!escena) return;
    if (salir) {
      escena.classList.add("acr-saliendo");
      setTimeout(() => { if (escena.classList.contains("acr-saliendo")) { escena.hidden = true; document.documentElement.classList.remove("acr-bloqueado"); } }, 520);
    }
  }
  const SVG_CANDADO = '<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2.5"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';
  const SVG_ABIERTO = '<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 13l4 4L19 7"/></svg>';
  // Escalera de niveles: 1 bloqueado, 2+ abierto (el 2 resaltado). "actual" marca el nivel de la cuenta.
  function pintarEscalera(actual) {
    $("escalera").innerHTML = NIVELES.map((x) => {
      const abierto = x.n >= NIVEL_MINIMO;
      return '<li class="acr-esc-paso' + (abierto ? " acr-abierto" : "") + (x.n === NIVEL_MINIMO ? " acr-clave" : "") + (x.n === actual ? " acr-actual" : "") + '"' + (x.n === actual ? ' aria-current="step"' : "") + ">" +
        '<span class="acr-esc-punto">' + x.n + '</span><span class="acr-esc-candado" aria-hidden="true">' + (abierto ? SVG_ABIERTO : SVG_CANDADO) + "</span>" +
        '<span class="acr-esc-nombre">' + x.nombre + "</span></li>";
    }).join("");
  }
  function estadoTarjeta(estado) { const c = $("caja"); c.dataset.estado = estado; c.classList.remove("acr-abierto"); }
  function mensajeLogin(texto, tipo) { const m = $("estadoLogin"); if (!m) return; m.textContent = texto || ""; m.className = "acr-esc-mensaje" + (tipo ? " acr-" + tipo : ""); }
  function verEscena() {
    comprobando = false; accesoOk = false; TOKEN_ACRED = ""; USUARIO_ACRED = null;
    $("vistaFormulario").style.display = "none";
    $("vistaGracias").style.display = "none";
    $("vistaEstado").style.display = "none";
    $("progresoBarra").parentNode.style.display = "none";
    document.documentElement.classList.add("acr-bloqueado");
    escena.hidden = false; void escena.offsetWidth; escena.classList.remove("acr-saliendo");
  }
  // Pantalla de acceso. Si hay sesión abierta en el panel, ofrece continuar con ella.
  function mostrarLogin(mensaje) {
    verEscena();
    pintarEscalera(0);
    $("escLeyenda").hidden = false;
    estadoTarjeta("login");
    $("escEtiquetaTxt").textContent = "Colaboradores";
    prepararLogin(mensaje);
  }
  // Cuenta válida pero sin nivel suficiente: se explica dónde está y qué le falta.
  function mostrarBloqueoEscena(b, mensaje) {
    verEscena();
    const fotografo = b && b.rol === "fotografo";
    const nivel = Number(b && b.nivel) || 1;
    estadoTarjeta("bloqueo");
    $("escEtiquetaTxt").textContent = fotografo ? "Fotografía · F2+" : "Nivel " + nivel + " · acceso cerrado";
    pintarEscalera(fotografo ? 0 : nivel);
    $("escLeyenda").hidden = fotografo;
    const nombre = (b && b.nombre ? String(b.nombre).split(" ")[0] : "");
    $("escBloqueoTitulo").textContent = (nombre ? nombre + ", t" : "T") + "odavía no puedes pedir acreditaciones";
    const niv = NIVELES.find((x) => x.n === nivel);
    const prog = Array.isArray(b && b.progreso) ? b.progreso : [];
    $("escBloqueoTexto").textContent = fotografo
      ? "El formulario se abre a partir del nivel F2 de fotografía. Sigue subiendo galerías de partido para llegar."
      : (mensaje && !prog.length ? mensaje : "Estás en el Nivel " + nivel + (niv ? " (" + niv.nombre + ")" : "") + ". Publica contenido para llegar al Nivel " + NIVEL_MINIMO + " (Aprendiz) y se desbloquea al momento.");
    pintarProgreso(prog, $("escProgreso"));
  }
  async function prepararLogin(mensaje) {
    mensajeLogin(mensaje || "", mensaje ? "error" : "");
    $("loginClave").value = "";
    $("pinSesion").hidden = true;
    const token = tokenPanel();
    if (!token || mensaje) { $("loginUsuario").focus(); return; }
    try {
      TOKEN_ACRED = token;
      const r = await comprobarAcceso();
      const nombre = (r.usuario && r.usuario.nombre) || "tu cuenta";
      $("pinSesionTexto").textContent = "Has iniciado sesión como " + nombre + " (" + etiquetaUsuario(r.usuario) + ").";
      const d = $("btnSesion").dataset;
      d.nombre = (r.usuario && r.usuario.nombre) || ""; d.email = (r.usuario && r.usuario.email) || "";
      d.rol = (r.usuario && r.usuario.rol) || ""; d.nivel = (r.usuario && r.usuario.nivel) || "";
      estadoTarjeta("sesion"); $("pinSesion").hidden = false;
    } catch (err) {
      if (err.data && err.data.motivo === "nivel") { mostrarBloqueoEscena(err.data.bloqueo, err.data.error); return; }
      TOKEN_ACRED = ""; $("loginUsuario").focus();
    }
  }
  if (modo === "pagina") {
    $("btnIrPanel").addEventListener("click", () => { location.href = "/admin/panel.html"; });
    $("btnOtraCuenta2").addEventListener("click", () => { mostrarLogin(); });
    $("btnSesion").addEventListener("click", () => {
      const d = $("btnSesion").dataset;
      entrarComoColaborador({ nombre: d.nombre || "", email: d.email || "", rol: d.rol || "", nivel: Number(d.nivel) || 0 }, true);
    });
    $("btnOtraCuenta").addEventListener("click", () => { TOKEN_ACRED = ""; $("pinSesion").hidden = true; estadoTarjeta("login"); $("loginUsuario").focus(); });
    $("formLogin").addEventListener("submit", async (e) => {
      e.preventDefault();
      if (comprobando) return;
      const btn = $("btnLogin");
      const username = $("loginUsuario").value.trim(), password = $("loginClave").value;
      if (!username || !password) { mensajeLogin("Escribe tu usuario y tu contraseña.", "error"); return; }
      comprobando = true; btn.disabled = true; btn.classList.add("acr-cargando"); $("btnLoginTexto").textContent = "Comprobando...";
      mensajeLogin("");
      try {
        // Si este navegador ya es un dispositivo de confianza (se marcó al iniciar sesión en /acceso),
        // el servidor no pide el 2FA y los Responsables también pueden entrar aquí.
        let dispositivo; try { dispositivo = localStorage.getItem("eof_td_" + encodeURIComponent(username)) || undefined; } catch {}
        const res = await api("/api/login", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ username, password, dispositivo }),
        });
        const data = await res.json().catch(() => ({}));
        if (data.requiere_2fa || data.requiere_configurar_2fa) throw new Error("Las cuentas de Responsable necesitan verificación en dos pasos. Inicia sesión primero en el panel (/acceso) y vuelve a esta página.");
        if (!res.ok || !data.token) throw new Error(data.error || "Usuario o contraseña incorrectos.");
        TOKEN_ACRED = data.token;
        const acceso = await comprobarAcceso();
        $("loginClave").value = "";
        entrarComoColaborador(acceso.usuario || (data.user ? { nombre: data.user.nombre, email: data.user.email || "" } : null), true);
      } catch (err) {
        TOKEN_ACRED = "";
        if (err.data && err.data.motivo === "nivel") { $("loginClave").value = ""; mostrarBloqueoEscena(err.data.bloqueo, err.data.error); return; }
        mensajeLogin(err.message || "No se ha podido iniciar sesión.", "error");
        $("loginClave").value = ""; $("loginClave").focus();
      } finally {
        comprobando = false; btn.disabled = false; btn.classList.remove("acr-cargando"); $("btnLoginTexto").textContent = "Iniciar sesión";
      }
    });
    // Al volver con «atrás» desde el historial (caché del navegador) también se pide de nuevo el acceso.
    window.addEventListener("pageshow", (e) => { if (e.persisted) mostrarLogin(); });
  }

  // ---------- Montaje ----------
  $("btnReintentar").addEventListener("click", () => { accesoOk = false; abrir(); });
  $("btnOtra").addEventListener("click", () => {
    $("form").reset();
    $("equipoOtro").style.display = "none";
    selEquipo.dispatchEvent(new Event("change", { bubbles: true }));
    $("estado").textContent = ""; $("estado").className = "acr-estado";
    qa(".acr-campo.acr-invalido").forEach((el) => el.classList.remove("acr-invalido"));
    entrarComoColaborador(USUARIO_ACRED);
    raiz.scrollIntoView({ behavior: "smooth", block: "start" });
  });
  if (modo === "pagina") { abrir(); return; }
  const tab = document.querySelector('.tabs button[data-tab="formAcreditaciones"]');
  if (tab) tab.addEventListener("click", () => { abrir(); });
  // También si la pestaña se activa sin pulsar su botón (p. ej. al volver a donde estabas al recargar el panel).
  if (panel && window.MutationObserver) {
    new MutationObserver(() => { if (panel.classList.contains("activo")) abrir(); }).observe(panel, { attributes: true, attributeFilter: ["class"] });
  }
  if (panel && panel.classList.contains("activo")) abrir();
})();
