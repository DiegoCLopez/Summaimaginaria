/* ============================================================
   ORIGAMI — fondo animado, dibujado en el navegador
   Selector y Mis plegados: una lámina Miura-ori que se pliega con
     su geometría real (todas las caras se mueven a la vez).
   Diseños propios: patrones de pliegue de 22.5° que se trazan
     línea por línea y se subdividen.
   El cursor abre, cierra e inclina la lámina.
   ============================================================ */
(function () {
  var cv = document.getElementById("origami-canvas"), ctx = cv.getContext("2d");
  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var sky = window.crearCielo({ soloCometas: true, reducido: reduced });
  var W, H, small, clock = 0, mode = "", since = 0;
  var mouse = { x: 0.5, y: 0.5 }, eased = { x: 0.5, y: 0.5 }, raw = { x: -999, y: -999 };

  function clamp(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function ease(v) { v = clamp(v); return v * v * (3 - 2 * v); }
  function white(a) { return "rgba(255,255,255," + clamp(a).toFixed(3) + ")"; }

  function measure() {
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = document.documentElement.clientWidth; H = window.innerHeight; small = W <= 760;
    cv.width = W * dpr; cv.height = H * dpr;
    cv.style.width = W + "px"; cv.style.height = H + "px";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    sky.ubicar(W, H, { x: W / 2, y: H / 2, r: H * 0.3 });
    if (reduced) frame(12, 0);
  }

  /* --- Lámina Miura-ori --- */
  var COLS = 18, ROWS = 12, GAMMA = (62 * Math.PI) / 180;
  function miura(t, strength) {
    var a = Math.max(W / 11, H / 7.5) * (small ? 1.15 : 1), b = a * 0.92;
    /* 0 = plana, 90° = cerrada */
    var fold = 0.72 + 0.34 * Math.sin(t * 0.32) + (eased.x - 0.5) * 0.7;
    fold = Math.max(0.12, Math.min(1.32, fold)) * ease(since / 2.2 + 0.1);
    var ct = Math.cos(fold), st = Math.sin(fold), tg = Math.tan(GAMMA);
    var q = Math.sqrt(1 + ct * ct * tg * tg);
    var h = a * st * Math.sin(GAMMA), S = (b * ct * tg) / q, V = b / q;
    var L = a * Math.sqrt(1 - st * st * Math.sin(GAMMA) * Math.sin(GAMMA));
    var spin = -0.32 + 0.06 * Math.sin(t * 0.11), pitch = 0.55 + (eased.y - 0.5) * 0.5;
    var cs = Math.cos(spin), sn = Math.sin(spin), cp = Math.cos(pitch), sp = Math.sin(pitch), cam = a * 14;
    var P = [];
    for (var i = 0; i <= COLS; i++) for (var j = 0; j <= ROWS; j++) {
      var x = (i - COLS / 2) * S, y = (j - ROWS / 2) * L + (i % 2 ? V : 0) - V / 2, z = (j % 2 ? h : 0) - h / 2;
      var rx = x * cs - y * sn, ry = x * sn + y * cs;
      var py = ry * cp - z * sp, pz = ry * sp + z * cp, k = cam / (cam - pz);
      P.push([W / 2 + rx * k, H / 2 + py * k, pz, rx, py]);
    }
    var faces = [];
    for (i = 0; i < COLS; i++) for (j = 0; j < ROWS; j++) {
      var A = P[i * (ROWS + 1) + j], B = P[(i + 1) * (ROWS + 1) + j], C = P[(i + 1) * (ROWS + 1) + j + 1], D = P[i * (ROWS + 1) + j + 1];
      if (Math.max(A[0], B[0], C[0], D[0]) < 0 || Math.min(A[0], B[0], C[0], D[0]) > W) continue;
      if (Math.max(A[1], B[1], C[1], D[1]) < 0 || Math.min(A[1], B[1], C[1], D[1]) > H) continue;
      faces.push([A, B, C, D, A[2] + B[2] + C[2] + D[2]]);
    }
    faces.sort(function (m, n) { return m[4] - n[4]; });
    ctx.lineJoin = "round";
    faces.forEach(function (f) {
      var ux = f[1][3] - f[0][3], uy = f[1][4] - f[0][4], uz = f[1][2] - f[0][2];
      var vx = f[3][3] - f[0][3], vy = f[3][4] - f[0][4], vz = f[3][2] - f[0][2];
      var nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, n = Math.hypot(nx, ny, nz) || 1;
      if (nz < 0) n = -n;
      var light = Math.max(0, (nx * -0.55 + ny * -0.6 + nz * 0.58) / n);
      var mx = (f[0][0] + f[2][0]) / 2, my = (f[0][1] + f[2][1]) / 2;
      var near = Math.max(0, 1 - Math.hypot(mx - raw.x, my - raw.y) / 260);
      var tone = Math.round((4 + 46 * Math.pow(light, 1.5) + near * 26) * strength);
      ctx.fillStyle = "rgb(" + tone + "," + tone + "," + tone + ")";
      ctx.strokeStyle = white((0.17 + near * 0.35) * strength);
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(f[0][0], f[0][1]); ctx.lineTo(f[1][0], f[1][1]); ctx.lineTo(f[2][0], f[2][1]); ctx.lineTo(f[3][0], f[3][1]);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    });
  }

  /* --- Patrones de pliegue de 22.5° (base de pájaro que se subdivide) --- */
  function pattern(level) {
    var out = [], q = 1 - Math.tan(Math.PI / 8);
    var cell = 2 / Math.pow(2, level);
    for (var x = -1 + cell / 2; x < 1; x += cell) for (var y = -1 + cell / 2; y < 1; y += cell) {
      var h = cell / 2;
      var add = function (a, b, c, d, valley) {
        out.push({ a: [x + a * h, y + b * h], b: [x + c * h, y + d * h], valley: valley, d: Math.hypot(x + ((a + c) / 2) * h, y + ((b + d) / 2) * h) });
      };
      [[1, 0], [0, 1], [-1, 0], [0, -1]].forEach(function (e) {
        var u = e[0], v = e[1]; // lado; (−v, u) recorre el borde
        var px = u * q, py = v * q;
        add(u - v, v + u, 0, 0, true);
        add(u - v, v + u, px, py, false);
        add(u + v, v - u, px, py, false);
        add(px, py, u, v, true);
        add(px, py, 0, 0, true);
        add(px, py, -v * q, u * q, false);
        add(u - v, v + u, u + v, v - u, false);
      });
    }
    return out.sort(function (m, n) { return m.d - n.d; });
  }
  var LEVELS = [pattern(0), pattern(1), pattern(2)], CYCLE = 15;
  function creases(t) {
    var n = Math.floor(since / CYCLE) % LEVELS.length, u = reduced ? 9 : since % CYCLE;
    var lines = LEVELS[reduced ? 1 : n], fade = 1 - ease((u - CYCLE + 1.6) / 1.5);
    var cx = small ? W / 2 : W * 0.68, cy = H * 0.53, R = (small ? W * 0.45 : Math.min(H * 0.4, W * 0.25));
    var rot = 0.05 * Math.sin(t * 0.15) + (eased.x - 0.5) * 0.12, c = Math.cos(rot), s = Math.sin(rot);
    function at(p) { return [cx + (p[0] * c - p[1] * s) * R, cy + (p[0] * s + p[1] * c) * R]; }
    var pen = (ease(u / 8) * (1 + 12 / lines.length)) * lines.length;
    lines.forEach(function (l, i) {
      var k = ease((pen - i) / 12 * 1.0);
      if (k <= 0) return;
      var a = at(l.a), b = at(l.b), x = a[0] + (b[0] - a[0]) * k, y = a[1] + (b[1] - a[1]) * k;
      var near = Math.max(0, 1 - Math.hypot((a[0] + b[0]) / 2 - raw.x, (a[1] + b[1]) / 2 - raw.y) / 170);
      ctx.strokeStyle = white(((l.valley ? 0.2 : 0.3) + near * 0.5) * fade);
      ctx.lineWidth = l.valley ? 0.7 : 1;
      ctx.setLineDash(l.valley ? [6, 5] : []); // valle punteado, monte continuo
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(x, y); ctx.stroke();
      if (k < 1) { ctx.fillStyle = white(0.9 * fade); ctx.beginPath(); ctx.arc(x, y, 1.6, 0, 7); ctx.fill(); }
    });
    ctx.setLineDash([]);
  }

  function frame(t, dt) {
    var now = document.body.classList.contains("own-designs-active") ? "own"
      : document.body.classList.contains("my-folds-active") ? "folds" : "selector";
    if (now !== mode) { mode = now; since = reduced ? 9 : 0; }
    since += dt;
    eased.x += (mouse.x - eased.x) * (1 - Math.exp(-2.5 * dt));
    eased.y += (mouse.y - eased.y) * (1 - Math.exp(-2.5 * dt));
    ctx.clearRect(0, 0, W, H);
    if (mode === "own") creases(t);
    else miura(t, (mode === "folds" ? 0.62 : 1) * ease(since / 1.2));
    sky.dibujar(ctx, dt);
  }

  document.addEventListener("pointermove", function (e) {
    if (e.pointerType === "touch") return;
    raw.x = e.clientX; raw.y = e.clientY;
    mouse.x = e.clientX / W; mouse.y = e.clientY / H;
  });
  document.addEventListener("mouseleave", function () { raw.x = raw.y = -999; mouse.x = mouse.y = 0.5; });
  window.addEventListener("resize", measure);
  measure();
  if (reduced) {
    new MutationObserver(function () { frame(12, 0); }).observe(document.body, { attributes: true, attributeFilter: ["class"] });
  } else {
    var last = performance.now();
    requestAnimationFrame(function loop(now) {
      var dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now; clock += dt;
      frame(clock, dt);
      requestAnimationFrame(loop);
    });
  }
})();
