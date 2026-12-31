/* ============================================================
   SUMMA IMAGINARIA — sistema celeste del índice
   1. Apertura: los anillos del astrolabio se trazan solos
   2. Cada sección tiene su figura: las estrellas convergen y
      luego se dibujan las líneas (se editan en figuras.js)
   3. La alidada del astrolabio apunta a la sección elegida
   4. Eclipse con corona al navegar
   Respeta prefers-reduced-motion.
   ============================================================ */
(function () {
  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var TAU = Math.PI * 2;
  var ECLIPSE_S = 0.95;

  function clamp(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function ease(v) { v = clamp(v); return v < 0.5 ? 4 * v * v * v : 1 - Math.pow(-2 * v + 2, 3) / 2; }
  /* Suavizado igual en pantallas de 60, 120 o 144 Hz */
  function approach(from, to, rate, dt) { return from + (to - from) * (1 - Math.exp(-rate * dt)); }
  function white(a) { return "rgba(255,255,255," + clamp(a).toFixed(3) + ")"; }

  var cv = document.getElementById("cosmos-canvas");
  var ctx = cv.getContext("2d");
  var mandala = document.querySelector(".central-mandala");
  var latSpan = document.getElementById("lat-val");
  var longSpan = document.getElementById("long-val");
  var W, H, cx, cy, scale, small;
  var active = null, eclipseAt = null, clock = 0;
  var mouse = { x: 0, y: 0, on: false };
  var par = { x: 0, y: 0 };
  var alidade = { angle: -Math.PI / 2, alpha: 0 };

  var anchors = [].map.call(document.querySelectorAll(".nav-axis"), function (el) {
    var key = Object.keys(FIGURES).filter(function (k) { return el.classList.contains(k); })[0];
    var fig = FIGURES[key];
    return {
      el: el, fig: fig, draw: 0, alpha: 0, x: 0, y: 0,
      scatter: fig.p.map(function () {
        var a = Math.random() * TAU, r = 1.2 + Math.random() * 1.8;
        return [Math.cos(a) * r, Math.sin(a) * r];
      })
    };
  });

  var sky = window.crearCielo({ reducido: reduced });

  function locate() {
    var m = mandala.getBoundingClientRect();
    cx = W / 2;
    cy = small ? m.top + m.height / 2 : H / 2;
    anchors.forEach(function (a) {
      var r = a.el.getBoundingClientRect();
      var ax = r.left + r.width / 2, ay = r.top + r.height / 2;
      var d = Math.hypot(cx - ax, cy - ay) || 1;
      a.angle = Math.atan2(ay - cy, ax - cx);
      /* la figura se forma junto al texto, hacia el centro */
      var off = Math.min(100, Math.max(58, d - 284)); // sin pisar los anillos
      a.x = ax + ((cx - ax) / d) * off;
      a.y = ay + ((cy - ay) / d) * off;
    });
    sky.ubicar(W, H, { x: cx, y: cy, r: 240 * scale });
  }
  function measure() {
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = document.documentElement.clientWidth;
    H = window.innerHeight;
    small = W <= 760;
    scale = small ? 0.8 : 1;
    cv.width = W * dpr;
    cv.height = H * dpr;
    cv.style.width = W + "px";
    cv.style.height = H + "px";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    locate();
    if (reduced) drawFrame(10, 0);
  }

  var stars = [];
  for (var i = 0; i < 140; i++) {
    stars.push({
      x: Math.random(), y: Math.random(),
      z: 0.3 + Math.random() * 0.7,
      vx: (Math.random() - 0.5) * 0.0048, // por segundo
      vy: (Math.random() - 0.5) * 0.0048,
      tw: Math.random() * TAU, px: 0, py: 0
    });
  }

  function drawStars(t, dt) {
    par.x = approach(par.x, mouse.on ? ((mouse.x - cx) / W) * -18 : 0, 4, dt);
    par.y = approach(par.y, mouse.on ? ((mouse.y - cy) / H) * -18 : 0, 4, dt);
    stars.forEach(function (s) {
      s.x = (s.x + s.vx * dt + 1) % 1;
      s.y = (s.y + s.vy * dt + 1) % 1;
      s.px = s.x * W + par.x * s.z;
      s.py = s.y * H + par.y * s.z;
      ctx.fillStyle = white(reduced ? 0.45 * s.z : 0.15 + 0.5 * s.z * (0.6 + 0.4 * Math.sin(t * 1.5 + s.tw)));
      var size = s.z > 0.75 ? 1.6 : 1;
      ctx.fillRect(s.px, s.py, size, size);
    });
    if (reduced || !mouse.on || active) return;
    ctx.lineWidth = 0.5;
    stars.forEach(function (s, i) {
      var d = Math.hypot(s.px - mouse.x, s.py - mouse.y);
      if (d >= 110) return;
      var k = 1 - d / 110;
      line(s.px, s.py, mouse.x, mouse.y, 0.3 * k);
      for (var j = i + 1; j < stars.length; j++) {
        if (Math.hypot(s.px - stars[j].px, s.py - stars[j].py) < 70)
          line(s.px, s.py, stars[j].px, stars[j].py, 0.15 * k);
      }
    });
  }

  function line(x1, y1, x2, y2, a) {
    ctx.strokeStyle = white(a);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }

  function drawRings(t) {
    ctx.lineWidth = 1;
    [
      { r: 185, speed: 0.1, ticks: 48, delay: 0.2, dir: 1 },
      { r: 225, speed: -0.06, ticks: 72, delay: 0.5, dir: -1 }
    ].forEach(function (ring) {
      var r = ring.r * scale;
      var k = reduced ? 1 : ease((t - ring.delay) / 1.8);
      if (k <= 0) return;
      var start = -Math.PI / 2;
      ctx.strokeStyle = white(0.1);
      ctx.beginPath();
      ctx.arc(cx, cy, r, start, start + ring.dir * TAU * k, ring.dir < 0);
      ctx.stroke();
      var rot = reduced ? 0 : t * ring.speed;
      for (var i = 0; i < ring.ticks * k; i++) {
        var an = start + rot + (ring.dir * i * TAU) / ring.ticks;
        var l = i % 6 === 0 ? 7 : 3;
        line(cx + Math.cos(an) * r, cy + Math.sin(an) * r,
             cx + Math.cos(an) * (r - l), cy + Math.sin(an) * (r - l), 0.2);
      }
    });
  }

  /* Alidada: la regla del astrolabio, apunta a lo que se mira */
  function drawAlidade(dt) {
    var want = active ? 0.7 : 0;
    alidade.alpha = reduced ? want : approach(alidade.alpha, want, 6, dt);
    if (active) {
      var diff = Math.atan2(Math.sin(active.angle - alidade.angle), Math.cos(active.angle - alidade.angle));
      alidade.angle += reduced ? diff : diff * (1 - Math.exp(-7 * dt));
    }
    if (alidade.alpha < 0.01) return;
    var c = Math.cos(alidade.angle), s = Math.sin(alidade.angle);
    var a = 158 * scale, b = 236 * scale;
    ctx.lineWidth = 1;
    line(cx + c * a, cy + s * a, cx + c * b, cy + s * b, alidade.alpha);
    line(cx - c * a, cy - s * a, cx - c * b, cy - s * b, alidade.alpha * 0.4);
    ctx.fillStyle = white(alidade.alpha);
    ctx.beginPath();
    ctx.arc(cx + c * b, cy + s * b, 2, 0, TAU);
    ctx.fill();
  }

  function drawFigure(a, dt) {
    var on = a === active;
    if (reduced) { a.draw = a.alpha = on ? 1 : 0; }
    else {
      a.alpha = approach(a.alpha, on ? 1 : 0, on ? 8 : 5, dt);
      if (on) a.draw = Math.min(1, a.draw + dt / 1.1);
      if (!on && a.alpha < 0.01) { a.draw = 0; return; }
    }
    if (small || a.alpha < 0.01) return;
    var gather = 1 - ease(a.draw / 0.55);
    var pts = a.fig.p.map(function (p, i) {
      return [a.x + (p[0] + a.scatter[i][0] * gather) * 38,
              a.y + (p[1] + a.scatter[i][1] * gather) * 38];
    });
    var pen = clamp((a.draw - 0.4) / 0.6) * a.fig.e.length;
    ctx.lineWidth = 0.7;
    a.fig.e.forEach(function (e, i) {
      var k = clamp(pen - i);
      if (!k) return;
      var p = pts[e[0]], q = pts[e[1]];
      line(p[0], p[1], p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k, 0.55 * a.alpha);
    });
    ctx.fillStyle = white(0.9 * a.alpha);
    pts.forEach(function (p) {
      ctx.beginPath();
      ctx.arc(p[0], p[1], 1.6, 0, TAU);
      ctx.fill();
    });
    /* eclíptica: del astrolabio hacia la figura */
    var c = Math.cos(a.angle), s = Math.sin(a.angle);
    var from = 242, to = Math.max(from, Math.hypot(a.x - cx, a.y - cy) - 55);
    var reach = from + (to - from) * ease(a.draw / 0.6);
    ctx.setLineDash([2, 6]);
    line(cx + c * from, cy + s * from, cx + c * reach, cy + s * reach, 0.3 * a.alpha);
    ctx.setLineDash([]);
  }

  /* Eclipse: el disco cubre el astrolabio, la corona brilla y se expande */
  function drawEclipse(k) {
    var full = Math.hypot(W, H);
    var disc = 150 * scale * ease(k / 0.5) + full * Math.pow(clamp((k - 0.45) / 0.55), 3);
    var glow = Math.sin(Math.PI * clamp(k * 1.1));
    var halo = disc + 40 + 130 * glow;
    var g = ctx.createRadialGradient(cx, cy, disc, cx, cy, halo);
    g.addColorStop(0, white(0.65 * glow));
    g.addColorStop(0.15, white(0.2 * glow));
    g.addColorStop(1, white(0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, halo, 0, TAU);
    ctx.fill();
    ctx.fillStyle = "#000";
    ctx.beginPath();
    ctx.arc(cx, cy, disc, 0, TAU);
    ctx.fill();
  }

  function drawFrame(t, dt) {
    ctx.clearRect(0, 0, W, H);
    drawStars(t, dt);
    sky.dibujar(ctx, dt, reduced ? 1 : ease((t - 0.8) / 2.5));
    drawRings(t);
    drawAlidade(dt);
    anchors.forEach(function (a) { drawFigure(a, dt); });
    if (eclipseAt !== null) drawEclipse((t - eclipseAt) / ECLIPSE_S);
  }

  function setActive(a) {
    active = a;
    if (reduced) drawFrame(10, 0);
  }

  anchors.forEach(function (a) {
    a.el.addEventListener("mouseenter", function () { setActive(a); });
    a.el.addEventListener("mouseleave", function () { if (active === a) setActive(null); });
    a.el.addEventListener("focus", function () { setActive(a); });
    a.el.addEventListener("blur", function () { if (active === a) setActive(null); });
    a.el.addEventListener("click", function (e) {
      if (reduced || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      if (eclipseAt !== null) return;
      eclipseAt = clock;
      document.body.classList.add("va-eclipsing");
      setTimeout(function () { window.location.href = a.el.href; }, ECLIPSE_S * 1000);
    });
  });

  /* Al volver con el botón "atrás" el eclipse se deshace */
  window.addEventListener("pageshow", function (e) {
    if (!e.persisted) return;
    eclipseAt = null;
    active = null;
    document.body.classList.remove("va-eclipsing");
  });

  document.addEventListener("mousemove", function (e) {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
    mouse.on = true;
    latSpan.textContent = (4.711 + (e.clientY / H - 0.5) * 0.005).toFixed(4);
    longSpan.textContent = (74.0721 + (e.clientX / W - 0.5) * 0.005).toFixed(4);
  });
  document.addEventListener("mouseleave", function () { mouse.on = false; });
  window.addEventListener("resize", measure);
  window.addEventListener("scroll", function () { locate(); if (reduced) drawFrame(10, 0); }, { passive: true });

  measure();
  if (!reduced) {
    var last = performance.now();
    requestAnimationFrame(function loop(now) {
      var dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      clock += dt;
      drawFrame(clock, dt);
      requestAnimationFrame(loop);
    });
  }
})();
