// Páginas públicas: si se recarga o se cierra sin querer a mitad de un mensaje o un comentario, al volver sigue escrito.
// Uso: <textarea data-a-salvo>. Se guarda solo en esta pestaña (sessionStorage) y se borra al enviarlo, porque el
// formulario se vacía. No se manda a ningún sitio.
(function () {
  "use strict";
  document.querySelectorAll("textarea[data-a-salvo]").forEach(function (el) {
    var clave = "eof_a_salvo:" + location.pathname + location.search + "#" + el.id;
    function guardar() {
      try { if (el.value.trim()) sessionStorage.setItem(clave, el.value); else sessionStorage.removeItem(clave); } catch (e) { /* modo privado */ }
    }
    try { var previo = sessionStorage.getItem(clave); if (previo && !el.value) { el.value = previo; el.dispatchEvent(new Event("input", { bubbles: true })); } } catch (e) { /* nada */ }
    el.addEventListener("input", guardar);
    if (el.form) el.form.addEventListener("reset", function () { setTimeout(guardar, 0); });
    window.addEventListener("pagehide", guardar);
  });
})();
