/* ============================================================
   COMENTARIOS — opcionales, sin cuenta y con tu aprobación

   Pega entre las comillas la dirección que te da Google Apps Script
   (termina en /exec). La guía explica cómo obtenerla. Mientras esté
   vacía, los comentarios no aparecen en ninguna página.
   ============================================================ */
window.COMENTARIOS_URL = "https://script.google.com/macros/s/AKfycbzD5LGSShYmcJjqyKN-zTu1lmnc-DdlxOmHALB8EdJDR0j-9WN0CzuyRl0T9fpp1VE2/exec";

/* Dónde aparecen:
   - En cada <article class="sc-entry">, automáticamente. Dale un id
     fijo, por ejemplo id="mi-primer-libro": si cambias el id, los
     comentarios anteriores dejan de verse en esa entrada.
     Para una entrada sin comentarios agrega: data-sin-comentarios
   - Donde pongas: <div data-comentarios="una-clave-unica"></div>     */
(function () {
  var API = window.COMENTARIOS_URL.trim();
  if (!API) return;

  function slug(t) {
    return t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
  }
  function make(tag, className, text) {
    var e = document.createElement(tag);
    if (className) e.className = className;
    if (text) e.textContent = text; // siempre texto, nunca HTML de un visitante
    return e;
  }
  function day(iso) {
    var d = new Date(iso);
    if (isNaN(d)) return "";
    return [d.getDate(), d.getMonth() + 1].map(function (n) { return String(n).padStart(2, "0"); }).join(".") + "." + d.getFullYear();
  }

  var pageName = slug(location.pathname.split("/").pop().replace(/\.html$/, "") || "index");
  var threads = {};
  document.querySelectorAll(".sc-entry:not([data-sin-comentarios])").forEach(function (entry) {
    var title = entry.querySelector("h2");
    var id = entry.id || (title && slug(title.textContent));
    if (id) entry.appendChild(build(pageName + "/" + slug(id)));
  });
  document.querySelectorAll("[data-comentarios]").forEach(function (spot) {
    spot.appendChild(build(spot.dataset.comentarios.split("/").map(slug).join("/")));
  });
  var keys = Object.keys(threads);
  if (!keys.length) return;

  fetch(API + "?claves=" + encodeURIComponent(keys.join(",")))
    .then(function (r) { return r.json(); })
    .then(function (data) { keys.forEach(function (k) { threads[k].fill(data[k] || []); }); })
    .catch(function () { keys.forEach(function (k) { threads[k].fail(); }); });

  function build(key) {
    var box = make("section", "coment");
    var toggle = make("button", "coment-abrir", "[ COMENTAR ]");
    toggle.type = "button";
    toggle.setAttribute("aria-expanded", "false");
    var panel = make("div", "coment-panel");
    panel.hidden = true;
    var list = make("ol", "coment-lista");
    var form = make("form", "coment-form");
    form.innerHTML =
      '<label>NOMBRE (OPCIONAL)<input name="nombre" maxlength="60" autocomplete="name" /></label>' +
      '<label>COMENTARIO<textarea name="mensaje" rows="4" maxlength="1500" required></textarea></label>' +
      '<label class="coment-trampa" aria-hidden="true">No llenar<input name="web" tabindex="-1" autocomplete="off" /></label>' +
      '<button type="submit">[ ENVIAR ]</button>' +
      '<p class="coment-nota">No necesitas cuenta. Tu comentario aparecerá cuando Diego lo apruebe.</p>';
    var status = make("p", "coment-estado");
    status.setAttribute("role", "status");
    panel.append(list, form, status);
    box.append(toggle, panel);

    toggle.addEventListener("click", function () {
      panel.hidden = !panel.hidden;
      toggle.setAttribute("aria-expanded", String(!panel.hidden));
    });

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var send = form.querySelector("button"), message = form.mensaje.value.trim();
      if (!message) { status.textContent = "Escribe un comentario antes de enviar."; return; }
      send.disabled = true;
      status.textContent = "Enviando...";
      /* sin cabeceras propias: así el navegador no pide permisos extra a Google */
      fetch(API, { method: "POST", body: JSON.stringify({
        clave: key, nombre: form.nombre.value.trim(), mensaje: message, web: form.web.value,
        pagina: location.origin + location.pathname
      }) })
        .then(function (r) { return r.json(); })
        .then(function (r) {
          if (!r.ok) throw new Error(r.error || "");
          form.reset();
          status.textContent = "Gracias. Tu comentario quedó en espera de aprobación.";
        })
        .catch(function (err) {
          status.textContent = err.message === "espera"
            ? "Hay muchos comentarios en este momento. Intenta de nuevo en unos minutos."
            : "No se pudo enviar. Tu texto sigue aquí; revisa tu conexión e intenta de nuevo.";
        })
        .then(function () { send.disabled = false; });
    });

    threads[key] = {
      fill: function (items) {
        if (items.length) toggle.textContent = "[ COMENTARIOS · " + items.length + " ]";
        items.forEach(function (c) {
          var li = make("li");
          li.append(make("span", "coment-quien", (c.nombre || "Anónimo") + " // " + day(c.fecha)), make("p", "", c.mensaje));
          list.appendChild(li);
        });
      },
      fail: function () { status.textContent = "Los comentarios anteriores no se pudieron cargar."; }
    };
    return box;
  }
})();
