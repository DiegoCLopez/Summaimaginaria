/* ============================================================
   PÁGINA DE SECCIÓN — la figura de la sección, en grande
   Las estrellas convergen, se trazan las líneas y la figura queda
   respirando. Al bajar por las entradas se va atenuando.
   Sin data-figure solo se dibuja el cielo (Sobre mí y Fotografía).
   ============================================================ */
(function () {
  var cv = document.getElementById("seccion-canvas");
  var fig = cv.dataset.figure ? window.FIGURES[cv.dataset.figure] : null;
  var faint = parseFloat(cv.dataset.brillo || 1);
  var ctx = cv.getContext("2d");
  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var W, H, cx, cy, size;
  var books = document.querySelector(".sc-entry .va-book"); // los cuadernillos ocupan el lugar de la figura
  var sky = window.crearCielo({ reducido: reduced, galaxiasAlBorde: true });

  function clamp(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function ease(v) { v = clamp(v); return v < 0.5 ? 4 * v * v * v : 1 - Math.pow(-2 * v + 2, 3) / 2; }
  function white(a) { return "rgba(255,255,255," + clamp(a).toFixed(3) + ")"; }

  var stars = [], scatter = (fig ? fig.p : []).map(function () {
    var a = Math.random() * Math.PI * 2, r = 1 + Math.random() * 2;
    return [Math.cos(a) * r, Math.sin(a) * r, Math.random() * 6];
  });
  for (var i = 0; i < 110; i++) {
    stars.push({ x: Math.random(), y: Math.random(), z: 0.3 + Math.random() * 0.7,
                 v: (Math.random() - 0.5) * 0.004, tw: Math.random() * 6 });
  }

  function measure() {
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = document.documentElement.clientWidth;
    H = window.innerHeight;
    cv.width = W * dpr; cv.height = H * dpr;
    cv.style.width = W + "px"; cv.style.height = H + "px";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var small = W <= 760;
    cx = small ? W / 2 : W * 0.72;
    cy = small ? H * 0.32 : H / 2;
    size = small ? Math.min(W * 0.3, H * 0.17) : Math.min(W * 0.14, H * 0.27);
    if (!fig) { cx = W / 2; cy = H / 2; }
    sky.ubicar(W, H, { x: cx, y: cy, r: fig ? size * 1.5 : Math.min(W, H) * 0.42 });
    if (reduced) draw(10, 0);
  }

  function draw(t, dt) {
    if (document.documentElement.classList.contains("va-fs-lock")) return; // libro en pantalla completa
    ctx.clearRect(0, 0, W, H);
    stars.forEach(function (s) {
      var x = (((s.x + s.v * t) % 1) + 1) % 1;
      ctx.fillStyle = white(0.1 + 0.4 * s.z * (0.6 + 0.4 * Math.sin(t * 1.5 + s.tw)));
      ctx.fillRect(x * W, s.y * H, s.z > 0.75 ? 1.6 : 1, s.z > 0.75 ? 1.6 : 1);
    });
    var dim = fig ? 1 - 0.8 * clamp(window.scrollY / (H * 0.6)) : 1;
    sky.dibujar(ctx, dt, faint * (0.35 + 0.65 * dim) * ease(t / 2.5));
    if (!fig) return;
    /* círculo de referencia, como en el índice */
    ctx.lineWidth = 1;
    ctx.strokeStyle = white(0.13 * dim);
    ctx.beginPath();
    ctx.arc(cx, cy, size * 1.5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ease(t / 2.2));
    ctx.stroke();
    if (books && W >= 1000) return;

    var gather = 1 - ease(t / 1.6);
    var pts = fig.p.map(function (p, i) {
      var s = scatter[i], drift = reduced ? 0 : 0.012;
      return [cx + (p[0] + s[0] * gather + Math.sin(t * 0.7 + s[2]) * drift) * size,
              cy + (p[1] + s[1] * gather + Math.cos(t * 0.6 + s[2]) * drift) * size];
    });
    var pen = clamp((t - 1.2) / 1.6) * fig.e.length;
    ctx.lineWidth = 0.8;
    ctx.strokeStyle = white(0.55 * dim);
    fig.e.forEach(function (e, i) {
      var k = clamp(pen - i);
      if (!k) return;
      var a = pts[e[0]], b = pts[e[1]];
      ctx.beginPath();
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k);
      ctx.stroke();
    });
    ctx.fillStyle = white(0.95 * dim);
    pts.forEach(function (p) {
      ctx.beginPath();
      ctx.arc(p[0], p[1], 2.2, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  measure();
  window.addEventListener("resize", measure);
  if (reduced) {
    window.addEventListener("scroll", function () { draw(10, 0); }, { passive: true });
  } else {
    var last = performance.now(), clock = 0;
    requestAnimationFrame(function loop(now) {
      var dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now; clock += dt;
      draw(clock, dt);
      requestAnimationFrame(loop);
    });
  }
})();
