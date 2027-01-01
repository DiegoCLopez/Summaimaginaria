/* ============================================================
   VISOR — amplía una pieza de Diseños propios o Mis plegados
   La foto y su ficha se ven juntas, ajustadas a la pantalla.
   Flechas para pasar de pieza, Esc o clic afuera para cerrar.
   Toma los datos de cada <article class="pieza"> de origami.html.
   ============================================================ */
(function () {
  var all = [].slice.call(document.querySelectorAll(".pieza"));
  var pieces = []; // las de la galería abierta
  if (!all.length || !window.HTMLDialogElement) return;
  var now = 0;

  var box = document.createElement("dialog");
  box.className = "visor";
  box.innerHTML =
    '<div class="visor-foto"><img alt="" /></div>' +
    '<div class="visor-texto" tabindex="-1"></div>' +
    '<div class="visor-barra">' +
    '<button type="button" class="visor-ant" aria-label="Pieza anterior">[ ← ]</button>' +
    '<span aria-live="polite"></span>' +
    '<button type="button" class="visor-sig" aria-label="Pieza siguiente">[ → ]</button>' +
    '<button type="button" class="visor-cerrar">[ CERRAR ✕ ]</button></div>';
  document.body.appendChild(box);
  var img = box.querySelector("img"), text = box.querySelector(".visor-texto");
  var prev = box.querySelector(".visor-ant"), next = box.querySelector(".visor-sig");

  function pad(n) { return String(n).padStart(2, "0"); }
  function show(i) {
    now = Math.max(0, Math.min(pieces.length - 1, i));
    var source = pieces[now].querySelector("img"), card = pieces[now].querySelector(".pieza-ficha").cloneNode(true);
    img.src = source.src;
    img.alt = source.alt;
    card.dataset.ref = (pieces[now].closest("#folds") ? "PLEGADO" : "DISEÑO_ORIGINAL") + " // REF_" + pad(now + 1);
    text.replaceChildren(card);
    text.scrollTop = 0;
    box.querySelector(".visor-barra span").textContent = pad(now + 1) + " / " + pad(pieces.length);
    prev.disabled = now === 0;
    next.disabled = now === pieces.length - 1;
    box.classList.remove("visor-entra");
    void box.offsetWidth; // reinicia la animación de entrada
    box.classList.add("visor-entra");
  }

  all.forEach(function (p) {
    var photo = p.querySelector("img");
    photo.tabIndex = 0;
    photo.setAttribute("role", "button");
    photo.setAttribute("aria-label", "Ampliar: " + photo.alt);
    function open() {
      pieces = all.filter(function (o) { return o.parentNode === p.parentNode; });
      show(pieces.indexOf(p));
      box.showModal();
      document.documentElement.classList.add("va-fs-lock");
    }
    photo.addEventListener("click", open);
    photo.addEventListener("keydown", function (e) {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(); }
    });
  });

  prev.addEventListener("click", function () { show(now - 1); });
  next.addEventListener("click", function () { show(now + 1); });
  box.querySelector(".visor-cerrar").addEventListener("click", function () { box.close(); });
  box.addEventListener("click", function (e) { if (e.target === box || e.target.className === "visor-foto") box.close(); });
  box.addEventListener("keydown", function (e) {
    if (e.key === "ArrowRight") show(now + 1);
    else if (e.key === "ArrowLeft") show(now - 1);
  });
  box.addEventListener("close", function () {
    document.documentElement.classList.remove("va-fs-lock");
    pieces[now].querySelector("img").focus({ preventScroll: true });
    pieces[now].scrollIntoView({ block: "center" });
  });
})();
