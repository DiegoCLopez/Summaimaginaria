/* ============================================================
   CIELO — planetas, asteroides, galaxias y cometas
   Lo usan todas las páginas. Los objetos interactúan entre sí:
   los planetas curvan el paso de cometas y asteroides, y el
   cursor también atrae. Un clic en el cielo lanza un cometa.

   Para ajustar el cielo cambia estos números:
   ============================================================ */
window.CIELO_AJUSTES = {
  planetas: 3,          // máximo 3
  asteroides: 16,
  galaxias: 2,          // máximo 2
  cometaCada: [6, 13],  // segundos entre cometas: mínimo y máximo
  brillo: 1             // 0.5 = más tenue, 1.5 = más intenso
};

(function () {
  var TAU = Math.PI * 2;
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  window.crearCielo = function (opts) {
    opts = opts || {};
    var A = window.CIELO_AJUSTES, only = opts.soloCometas;
    var W = 0, H = 0, sun = { x: 0, y: 0, r: 200 };
    var mouse = { x: 0, y: 0, on: false, free: false };
    var comets = [], sparks = [], waves = [], rocks = [], galaxies = [], planets = [];
    var nextComet = opts.reducido ? Infinity : 3;
    var small = false, shine = 1, pulse = 0;

    var ORBITS = [ // tamaño, distancia, velocidad, fase, dibujo
      { r: 29, d: 1.0, v: 0.05, a: 3.5, kind: "ovillo", name: "PLANETA_HILO" },
      { r: 19, d: 1.22, v: 0.075, a: 5.4, kind: "anillos", name: "PLANETA_MADERA" },
      { r: 32, d: 1.75, v: 0.02, a: 2.1, kind: "trazos", name: "PLANETA_TRAZO" }
    ];
    if (!only) {
      planets = ORBITS.slice(0, A.planetas).map(function (o) {
        return Object.assign({ x: 0, y: 0, dx: 0, dy: 0, spin: rnd(0, 6), glow: 0, seed: rnd(0, 90) }, o);
      });
      for (var i = 0; i < A.asteroides; i++) rocks.push(rock());
      [[0.2, 0.27, 74, 0.5, 0.42], [0.83, 0.7, 54, -0.7, 0.6]].slice(0, A.galaxias).forEach(function (g) {
        var dots = [];
        for (var k = 0; k < 380; k++) {
          var core = k < 80, u = core ? Math.random() * 0.22 : 0.12 + Math.pow(Math.random(), 0.8) * 0.88;
          var arm = (k % 2) * Math.PI;
          dots.push({ r: u, a: core ? rnd(0, TAU) : arm + u * 4.6 + (Math.random() - 0.5) * (0.35 + (1 - u) * 0.5),
                      b: (core ? 0.75 : 0.65 * (1 - u) + 0.14) * rnd(0.65, 1.2), s: Math.random() < 0.12 ? 1.7 : 1 });
        }
        galaxies.push({ fx: g[0], fy: g[1], r: g[2], tilt: g[3], flat: g[4], dots: dots, rot: rnd(0, 6), glow: 0 });
      });
    }

    function rock() {
      var n = 7 + Math.floor(Math.random() * 3), pts = [];
      for (var k = 0; k < n; k++) pts.push([(k / n) * TAU + rnd(-0.15, 0.15), rnd(0.65, 1.1)]);
      var a = rnd(0, TAU), v = rnd(5, 14);
      return { fx: Math.random(), fy: Math.random(), vx: Math.cos(a) * v, vy: Math.sin(a) * v,
               r: rnd(2.5, 7.5), rot: rnd(0, 6), w: rnd(-0.5, 0.5), pts: pts, x: null, y: 0 };
    }

    function launch(x, y, vx, vy) {
      comets.push({ x: x, y: y, vx: vx, vy: vy, trail: [], life: 0, r: rnd(1.6, 2.6) });
      if (comets.length > 5) comets.shift();
    }
    function randomComet() {
      var left = Math.random() < 0.5, v = rnd(150, 240) * (small ? 0.7 : 1), a = rnd(0.12, 0.6) * (Math.random() < 0.7 ? 1 : -1);
      launch(left ? -30 : W + 30, a > 0 ? rnd(-0.05, 0.4) * H : rnd(0.6, 1.05) * H, (left ? 1 : -1) * Math.cos(a) * v, Math.sin(a) * v);
    }

    /* --- Interacción --- */
    var SOLID = "a, button, input, textarea, form, dialog, .coment, label, nav, img, p, h1, h2, h3, [onclick], .va-stage, .node-full-content, .book-container";
    document.addEventListener("pointermove", function (e) {
      if (e.pointerType === "touch") return;
      mouse.x = e.clientX; mouse.y = e.clientY; mouse.on = true;
      mouse.free = !(e.target.closest && e.target.closest(SOLID));
    });
    document.addEventListener("mouseleave", function () { mouse.on = false; });
    document.addEventListener("click", function (e) {
      if (opts.reducido || !e.target.closest || e.target.closest(SOLID)) return;
      var a = Math.atan2(e.clientY - sun.y, e.clientX - sun.x) + rnd(1.1, 1.9), v = 210;
      launch(e.clientX, e.clientY, Math.cos(a) * v, Math.sin(a) * v);
      waves.push({ x: e.clientX, y: e.clientY, t: 0 });
    });

    /* Atracción de un cuerpo sobre otro */
    function pull(o, x, y, force, reach, dt) {
      var dx = x - o.x, dy = y - o.y, d = Math.hypot(dx, dy) || 1;
      if (d > reach) return;
      var f = (force * dt) / (d + 40);
      o.vx += (dx / d) * f; o.vy += (dy / d) * f;
    }

    /* --- Avance --- */
    function step(dt) {
      pulse += dt;
      planets.forEach(function (p) {
        p.a += p.v * dt * (1 + p.glow * 1.5);
        p.spin += dt * (0.25 + p.glow * 1.4);
        var ox = sun.x + Math.cos(p.a) * p.ax, oy = sun.y + Math.sin(p.a) * p.ay;
        var d = Math.hypot(mouse.x - ox, mouse.y - oy), near = mouse.on && d < 150 ? 1 - d / 150 : 0;
        p.glow += (near - p.glow) * (1 - Math.exp(-5 * dt));
        /* el planeta se inclina un poco hacia el cursor */
        p.dx += ((near ? (mouse.x - ox) * 0.22 * near : 0) - p.dx) * (1 - Math.exp(-3 * dt));
        p.dy += ((near ? (mouse.y - oy) * 0.22 * near : 0) - p.dy) * (1 - Math.exp(-3 * dt));
        p.x = ox + p.dx; p.y = oy + p.dy;
      });
      galaxies.forEach(function (g) {
        var d = Math.hypot(mouse.x - g.x, mouse.y - g.y), near = mouse.on && d < g.r * 2 ? 1 - d / (g.r * 2) : 0;
        g.glow += (near - g.glow) * (1 - Math.exp(-4 * dt));
        g.rot -= dt * (0.05 + g.glow * 0.5);
      });
      rocks.forEach(function (o, i) {
        if (mouse.on) pull(o, mouse.x, mouse.y, 5200, 210, dt);
        planets.forEach(function (p) {
          pull(o, p.x, p.y, p.r * 34, 120, dt);
          bounce(o, p.x, p.y, p.r + o.r);
        });
        for (var j = i + 1; j < rocks.length; j++) collide(o, rocks[j]);
        var v = Math.hypot(o.vx, o.vy) || 1, top = 75, calm = v > 14 ? Math.exp(-0.35 * dt) : 1;
        var k = Math.min(calm, top / v);
        o.vx *= k; o.vy *= k;
        o.x += o.vx * dt; o.y += o.vy * dt;
        o.rot += o.w * dt;
        var m = 20;
        if (o.x < -m) o.x = W + m; else if (o.x > W + m) o.x = -m;
        if (o.y < -m) o.y = H + m; else if (o.y > H + m) o.y = -m;
      });
      nextComet -= dt;
      if (nextComet <= 0) { randomComet(); nextComet = rnd(A.cometaCada[0], A.cometaCada[1]); }
      comets.forEach(function (c) {
        c.life += dt;
        if (mouse.on) pull(c, mouse.x, mouse.y, 17000, 320, dt);
        planets.forEach(function (p) {
          pull(c, p.x, p.y, p.r * 520, 260, dt);
          if (Math.hypot(c.x - p.x, c.y - p.y) < p.r + 2) crash(c, p.r);
        });
        rocks.forEach(function (o) {
          var dx = o.x - c.x, dy = o.y - c.y, d = Math.hypot(dx, dy);
          if (d < 70 && d > 0) { o.vx += (dx / d) * 90 * dt; o.vy += (dy / d) * 90 * dt; o.w += rnd(-1, 1) * dt; }
          if (d < o.r + 3) crash(c, o.r);
        });
        c.x += c.vx * dt; c.y += c.vy * dt;
        c.trail.push([c.x, c.y]);
        if (c.trail.length > 70) c.trail.shift();
        if (Math.random() < dt * 26) spark(c.x, c.y, c.vx * 0.25 + rnd(-10, 10), c.vy * 0.25 + rnd(-10, 10), rnd(0.6, 1.5));
      });
      comets = comets.filter(function (c) {
        return !c.dead && c.life < 25 && c.x > -260 && c.x < W + 260 && c.y > -260 && c.y < H + 260;
      });
      sparks.forEach(function (s) { s.t += dt; s.x += s.vx * dt; s.y += s.vy * dt; });
      sparks = sparks.filter(function (s) { return s.t < s.life; });
      waves.forEach(function (w) {
        w.t += dt;
        var R = w.t * 260;
        rocks.forEach(function (o) {
          var dx = o.x - w.x, dy = o.y - w.y, d = Math.hypot(dx, dy) || 1;
          if (Math.abs(d - R) < 26) { o.vx += (dx / d) * 260 * dt; o.vy += (dy / d) * 260 * dt; }
        });
      });
      waves = waves.filter(function (w) { return w.t < 0.9; });
    }
    function spark(x, y, vx, vy, life) { if (sparks.length < 260) sparks.push({ x: x, y: y, vx: vx, vy: vy, t: 0, life: life }); }
    function crash(c, r) {
      if (c.dead) return;
      c.dead = true;
      for (var k = 0; k < 26; k++) {
        var a = rnd(0, TAU), v = rnd(15, 90);
        spark(c.x, c.y, Math.cos(a) * v, Math.sin(a) * v, rnd(0.5, 1.5));
      }
      waves.push({ x: c.x, y: c.y, t: 0.35 });
    }
    function bounce(o, x, y, min) {
      var dx = o.x - x, dy = o.y - y, d = Math.hypot(dx, dy) || 1;
      if (d >= min) return;
      var nx = dx / d, ny = dy / d, vn = o.vx * nx + o.vy * ny;
      o.x = x + nx * min; o.y = y + ny * min;
      if (vn < 0) { o.vx -= 1.8 * vn * nx; o.vy -= 1.8 * vn * ny; }
    }
    function collide(a, b) {
      var dx = b.x - a.x, dy = b.y - a.y, min = a.r + b.r;
      if (Math.abs(dx) > min || Math.abs(dy) > min) return;
      var d = Math.hypot(dx, dy) || 1;
      if (d >= min) return;
      var nx = dx / d, ny = dy / d, rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny, ma = a.r * a.r, mb = b.r * b.r;
      var fix = (min - d) / 2;
      a.x -= nx * fix; a.y -= ny * fix; b.x += nx * fix; b.y += ny * fix;
      if (rel < 0) {
        var j = (-1.9 * rel) / (1 / ma + 1 / mb);
        a.vx -= (j / ma) * nx; a.vy -= (j / ma) * ny; b.vx += (j / mb) * nx; b.vy += (j / mb) * ny;
        for (var k = 0; k < 4; k++) spark(a.x + nx * a.r, a.y + ny * a.r, rnd(-25, 25), rnd(-25, 25), 0.6);
      }
    }

    /* --- Dibujo --- */
    var ctx;
    function white(a) { return "rgba(255,255,255," + clamp(a * shine, 0, 1).toFixed(3) + ")"; }

    function drawGalaxy(g) {
      var c = Math.cos(g.tilt), s = Math.sin(g.tilt), R = g.r * (1 + g.glow * 0.18) * (small ? 0.65 : 1);
      var halo = ctx.createRadialGradient(g.x, g.y, 0, g.x, g.y, R * 0.5);
      halo.addColorStop(0, white(0.04 + g.glow * 0.06));
      halo.addColorStop(1, white(0));
      ctx.fillStyle = halo;
      ctx.fillRect(g.x - R, g.y - R, R * 2, R * 2);
      g.dots.forEach(function (d) {
        var a = d.a + g.rot, x = Math.cos(a) * d.r * R, y = Math.sin(a) * d.r * R * g.flat;
        ctx.fillStyle = white(d.b * (0.72 + g.glow * 0.5));
        ctx.fillRect(g.x + x * c - y * s, g.y + x * s + y * c, d.s, d.s);
      });
    }

    /* --- Planetas dibujados a línea ---
       Sin sombras ni degradados: solo trazos. El volumen sale de la
       separación entre líneas, y el temblor cambia unas veces por
       segundo, como una animación hecha a mano cuadro por cuadro.
       Con el cursor cerca, el dibujo se suelta. */
    function wob(s, x) { // ruido suave entre -1 y 1
      return (Math.sin(x * 1.7 + s * 3.1) + Math.sin(x * 3.1 + s * 5.7) * 0.6 + Math.sin(x * 6.3 + s * 1.3) * 0.3) / 1.9;
    }
    function stroke(pts, width, a) {
      if (pts.length < 2) return;
      ctx.strokeStyle = white(a);
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (var k = 1; k < pts.length; k++) ctx.lineTo(pts[k][0], pts[k][1]);
      ctx.stroke();
    }
    function mask(r) { // tapa las estrellas que quedan detrás
      ctx.fillStyle = "#000";
      ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
    }

    var DRAW = {
      /* un solo hilo enrollado, con la punta suelta */
      ovillo: function (p, r, hand, loose) {
        mask(r * 0.96);
        var spin = p.spin * 0.6, c = Math.cos(spin), s = Math.sin(spin);
        for (var g = 0; g < 4; g++) { // cuatro vueltas de hilo, cada una en otra dirección
          var n = p.seed + g * 2.3, inc = 0.5 + g * 0.75, turns = g === 3 ? 7 : 6, N = turns * 30, run = [];
          for (var k = 0; k <= N; k++) {
            var t = k / N, a = t * turns * TAU, h = (g % 2 ? -1 : 1) * (0.62 - 1.05 * t), q = Math.sqrt(1 - h * h);
            var R = r * (0.98 + 0.02 * wob(hand + g, a * 0.4) + loose * 0.13 * wob(p.seed + g, a * 0.5));
            var x = Math.cos(a) * q, y0 = Math.sin(a) * q;
            var y = y0 * Math.cos(inc) - h * Math.sin(inc), z = y0 * Math.sin(inc) + h * Math.cos(inc);
            var x2 = x * Math.cos(n) - y * Math.sin(n), y2 = x * Math.sin(n) + y * Math.cos(n);
            var x3 = x2 * c + z * s, z3 = -x2 * s + z * c;
            if (z3 > 0.04) run.push([x3 * R, y2 * R]);
            else { stroke(run, 0.5 + 0.3 * Math.abs(wob(p.seed, k * 0.1 + g)), 0.6 + loose * 0.35); run = []; }
          }
          stroke(run, 0.7, 0.6 + loose * 0.35);
        }
        var tail = [];
        for (k = 0; k <= 26; k++) {
          var u = k / 26;
          tail.push([r * (0.62 + u * (1.15 + loose * 0.7)), r * (0.72 + 0.22 * Math.sin(u * 7 - pulse * 1.2) * u + u * 0.28)]);
        }
        stroke(tail, 0.8, 0.7);
      },

      /* anillos irregulares, como un tronco cortado */
      anillos: function (p, r, hand, loose, lx, ly) {
        mask(r * 0.98);
        for (var i = 1; i <= 7; i++) {
          var k = Math.pow(i / 7, 0.85), pts = [], off = (1 - k) * 0.3 * r, open = 0.12 + 0.3 * Math.abs(wob(p.seed, i));
          var start = p.spin * 0.35 + i * 2.1;
          for (var j = 0; j <= 44; j++) {
            var a = start + ((TAU - open) * j) / 44;
            var form = 1 + (0.09 + loose * 0.1) * wob(p.seed, Math.cos(a - p.spin * 0.35) * 1.5 + Math.sin(a - p.spin * 0.35)) + 0.018 * wob(hand + i, a * 2);
            pts.push([lx * off + Math.cos(a) * r * k * form, ly * off + Math.sin(a) * r * k * form]);
          }
          stroke(pts, i % 3 === 0 ? 1.1 : 0.6, 0.7 + loose * 0.3);
        }
      },

      /* rayado a pluma: solo existe el lado iluminado */
      trazos: function (p, r, hand, loose, lx, ly) {
        mask(r);
        function hatch(angle, count, edge, width) {
          var dx = Math.cos(angle), dy = Math.sin(angle);
          for (var i = 0; i < count; i++) {
            var s = (-0.96 + (1.92 * (i + 0.5)) / count) * r, half = Math.sqrt(r * r - s * s), run = [];
            var limit = edge + 0.24 * wob(p.seed + i * 1.7, p.spin * 0.5 + i);
            for (var k = 0; k <= 22; k++) {
              var u = -half * 1.03 + (half * 2.06 * k) / 22, bend = 0.5 * wob(hand + i, k * 0.3) + loose * r * 0.1 * wob(p.seed + i, k * 0.25 + pulse);
              var x = dx * u - dy * (s + bend), y = dy * u + dx * (s + bend);
              if ((x * lx + y * ly) / r > limit) run.push([x, y]);
            }
            stroke(run, width * (0.7 + 0.5 * Math.abs(wob(p.seed, i * 2.3))), 0.7 + loose * 0.3);
          }
        }
        hatch(-0.75, 19, 0.02, 0.8);
        hatch(0.2, 15, 0.5, 0.6);
        var rim = [], mid = Math.atan2(ly, lx);
        for (var k = 0; k <= 40; k++) {
          var a = mid - 1.95 + (3.9 * k) / 40;
          rim.push([Math.cos(a) * r * (1.01 + 0.014 * wob(hand, a * 2)), Math.sin(a) * r * (1.01 + 0.014 * wob(hand + 2, a * 2))]);
        }
        stroke(rim, 1, 0.8);
        /* luna: un garabato */
        var m = pulse * 0.35 + p.seed, moon = [];
        for (k = 0; k <= 34; k++) {
          var q = r * 0.13 * (0.25 + (0.75 * k) / 34), b = k * 0.62;
          moon.push([Math.cos(m) * r * 1.75 + Math.cos(b) * q, Math.sin(m) * r * 1.2 + Math.sin(b) * q]);
        }
        stroke(moon, 0.6, 0.75);
      }
    };

    function drawPlanet(p) {
      var r = p.r * (small ? 0.62 : 1), d = Math.hypot(sun.x - p.x, sun.y - p.y) || 1;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.lineJoin = ctx.lineCap = "round";
      DRAW[p.kind](p, r, p.seed + Math.floor(pulse * 5) * 7.3, p.glow, (sun.x - p.x) / d, (sun.y - p.y) / d);
      ctx.restore();
    }

    function drawRock(o) {
      ctx.beginPath();
      o.pts.forEach(function (p, i) {
        var a = p[0] + o.rot, x = o.x + Math.cos(a) * p[1] * o.r, y = o.y + Math.sin(a) * p[1] * o.r;
        if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
      });
      ctx.closePath();
      ctx.fillStyle = "#0b0b0b"; ctx.fill();
      ctx.strokeStyle = white(0.42); ctx.lineWidth = 0.8; ctx.stroke();
    }

    function drawComet(c) {
      var n = c.trail.length;
      ctx.lineCap = "round";
      for (var i = 1; i < n; i++) { // estela de polvo: sigue el camino recorrido
        var k = i / n;
        ctx.strokeStyle = white(0.55 * k * k);
        ctx.lineWidth = 0.3 + c.r * 1.5 * k * k;
        ctx.beginPath(); ctx.moveTo(c.trail[i - 1][0], c.trail[i - 1][1]); ctx.lineTo(c.trail[i][0], c.trail[i][1]); ctx.stroke();
      }
      ctx.lineCap = "butt";
      /* cola de gas: siempre apunta lejos del centro */
      var a = Math.atan2(c.y - sun.y, c.x - sun.x), L = 95;
      var g = ctx.createLinearGradient(c.x, c.y, c.x + Math.cos(a) * L, c.y + Math.sin(a) * L);
      g.addColorStop(0, white(0.45)); g.addColorStop(1, white(0));
      ctx.strokeStyle = g; ctx.lineWidth = 0.7;
      [-0.05, 0, 0.05].forEach(function (d) {
        ctx.beginPath(); ctx.moveTo(c.x, c.y); ctx.lineTo(c.x + Math.cos(a + d) * L, c.y + Math.sin(a + d) * L); ctx.stroke();
      });
      var h = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, c.r * 7);
      h.addColorStop(0, white(0.95)); h.addColorStop(0.2, white(0.4)); h.addColorStop(1, white(0));
      ctx.fillStyle = h;
      ctx.beginPath(); ctx.arc(c.x, c.y, c.r * 7, 0, TAU); ctx.fill();
    }

    function tag(x, y, r, name, a) {
      if (a < 0.45 || !mouse.free) return;
      var side = x > W - 170 ? -1 : 1;
      ctx.strokeStyle = white((a - 0.4) * 1.2); ctx.lineWidth = 0.6;
      ctx.beginPath(); ctx.moveTo(x + side * r, y - r); ctx.lineTo(x + side * (r + 14), y - r - 12); ctx.lineTo(x + side * (r + 30), y - r - 12); ctx.stroke();
      ctx.fillStyle = white((a - 0.4) * 1.6);
      ctx.font = '10px "Courier New", Courier, monospace';
      ctx.textAlign = side > 0 ? "left" : "right";
      ctx.fillText(name, x + side * (r + 36), y - r - 9);
      ctx.textAlign = "left";
    }

    return {
      /* centro = el "sol": { x, y, r }, con r el radio que los planetas deben rodear */
      ubicar: function (w, h, centro) {
        W = w; H = h; sun = centro; small = w <= 760;
        planets.forEach(function (p) {
          p.ax = Math.max(sun.r + 30, W * 0.27) * p.d;
          p.ay = Math.max(sun.r * 0.95, H * 0.31) * (0.72 + p.d * 0.28);
          if (small) { p.ax = sun.r * 1.02 * Math.min(p.d, 1.2); p.ay = sun.r * p.d; }
        });
        galaxies.forEach(function (g) { 
          var edge = small || opts.galaxiasAlBorde, first = g === galaxies[0]; // lejos de los textos
          g.x = (edge ? (first ? 0.1 : 0.92) : g.fx) * W;
          g.y = (edge ? (first ? 0.86 : 0.14) : g.fy) * H;
        });
        rocks.forEach(function (o) { if (o.x === null) { o.x = o.fx * W; o.y = o.fy * H; } });
        if (small && rocks.length > 8) rocks.length = 8;
        step(0);
      },
      dibujar: function (context, dt, alfa) {
        ctx = context;
        shine = A.brillo * (alfa === undefined ? 1 : alfa) * (small && !only ? 0.65 : 1);
        if (dt) step(dt);
        galaxies.forEach(drawGalaxy);
        planets.forEach(function (p) { // órbitas
          ctx.strokeStyle = white(0.045 + p.glow * 0.16); ctx.lineWidth = 0.8;
          ctx.beginPath(); ctx.ellipse(sun.x, sun.y, p.ax, p.ay, 0, 0, TAU); ctx.stroke();
        });
        rocks.forEach(drawRock);
        planets.forEach(drawPlanet);
        comets.forEach(drawComet);
        sparks.forEach(function (s) { ctx.fillStyle = white(0.75 * (1 - s.t / s.life)); ctx.fillRect(s.x, s.y, 1.3, 1.3); });
        waves.forEach(function (w) {
          ctx.strokeStyle = white(0.3 * (1 - w.t / 0.9)); ctx.lineWidth = 0.8;
          ctx.beginPath(); ctx.arc(w.x, w.y, w.t * 90, 0, TAU); ctx.stroke();
        });
        planets.forEach(function (p) { tag(p.x, p.y, p.r, p.name, p.glow); });
        galaxies.forEach(function (g) { tag(g.x, g.y, g.r * 0.5, "GALAXIA_ESPIRAL", g.glow); });
      },
      cometa: randomComet
    };
  };
})();
