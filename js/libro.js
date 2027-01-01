/* ============================================================
   LIBRO — visor con paso de página realista
   La hoja se curva como papel: el borde se levanta primero y el
   lomo lo sigue. Se puede pasar con clic, arrastrando la hoja,
   con las flechas del teclado o deslizando el dedo.

   LIBRO DE FOTOS, se configura en photography.html:
     data-folder  carpeta de las fotos (01.webp, 02.webp, ...)
     data-count   número de fotos
     data-ext     extensión de los archivos
     data-stitch  costura de la portada: asanoha, kikko o yotsume
   Orden: portada negra cosida, prólogo, fotos, colofón y contraportada.
   El prólogo sale del <template class="va-cover-template">.

   CUADERNILLO, se configura en bookbinding.html:
     data-portada="foto"  la foto 01 es la portada, sin costura dibujada
     data-orden="inverso" muestra las fotos de la última a la primera:
                          la última es la portada
     data-orden="5 4 3 2 1 6 7" las muestra en ese orden exacto; la
                          primera de la lista es la portada
     data-folder, data-count y data-ext funcionan igual.
   Orden: foto 01 en la portada, las demás fotos y contraportada negra.
   No lleva prólogo: el título sale del <h2> de la entrada.

   LIBRO DE PIEZAS, se configura en origami.html:
     cada <article class="va-pieza"> dentro de <template class="va-piezas">
     crea dos páginas enfrentadas: la foto y su ficha. El índice, la
     numeración y el total salen solos. Los datos vacíos no se muestran,
     salvo DISEÑO, que avisa que falta acreditar al autor.
   ============================================================ */
(function () {
  var FLIP_MS = 1150;   // duración de un paso de página completo
  var CURL = 0.75;      // cuánto se curva el papel (0 = rígido)
  var SLICES = 180;     // franjas con que se dibuja la curva
  var CAMERA = 6.5;     // distancia de la cámara, en anchos de página
  var PAPER = "#121212";
  var MONO = '"Courier New", Courier, monospace';

  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var books = [].map.call(document.querySelectorAll(".va-book"), createBook);

  function pad(n) { return String(n).padStart(2, "0"); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function smooth(v) { v = clamp(v, 0, 1); return v * v * (3 - 2 * v); }

  /* ---------- Forma de la hoja ----------
     p va de 0 (hoja a la derecha) a 1 (hoja a la izquierda).
     Devuelve puntos [x, z] desde el lomo hasta el borde, en anchos
     de página, y el ángulo del papel en cada franja. */
  function leafShape(p, curl) {
    var x = 0, z = 0, step = 1 / SLICES, out = [];
    for (var i = 0; i < SLICES; i++) {
      var u = (i + 0.5) / SLICES;
      var phi = Math.PI * smooth(p * (1 + curl) - curl * (1 - u));
      var nx = x + Math.cos(phi) * step, nz = z + Math.sin(phi) * step;
      out.push({ x0: x, z0: z, x1: nx, z1: nz, phi: phi, i: i });
      x = nx; z = nz;
    }
    return out;
  }
  function edgeX(p, curl) {
    var s = leafShape(p, curl);
    return s[SLICES - 1].x1;
  }

  function createBook(book) {
    var folder = book.dataset.folder;
    var list = book.querySelector(".va-piezas");
    var pieces = list ? [].slice.call(list.content.querySelectorAll(".va-pieza")) : null;
    var count = pieces ? pieces.length : parseInt(book.dataset.count, 10);
    var order = (book.dataset.orden || "").match(/\d+/g); // lista de fotos en un orden propio
    if (order && !pieces) count = order.length;
    var ext = book.dataset.ext || "webp";
    var cuaderno = book.dataset.portada === "foto";
    var tplEl = book.querySelector(".va-cover-template");
    var tpl = tplEl ? tplEl.content : document.createDocumentFragment();
    var stitch = book.dataset.stitch || "yotsume";
    /* fotos:  portada, prólogo, fotos, colofón, contraportada
       piezas: portada, presentación, índice, foto y ficha de cada una, contraportada
       cuadernillo: foto 01 como portada, fotos, contraportada */
    var n = pieces ? 2 * count + 4 : cuaderno ? count + 1 + ((count + 1) % 2) : count + 4 + (count % 2);
    function pageOf(num) { return pieces ? 2 * num + 1 : cuaderno ? num - 1 : num + 1; }
    function fileOf(num) { return order ? +order[num - 1] : book.dataset.orden === "inverso" ? count + 1 - num : num; }
    var near = !cuaderno; // un cuadernillo lejano no descarga sus fotos todavía
    var photos = {}, bitmaps = {};

    /* --- Estructura --- */
    var stage = document.createElement("div");
    stage.className = "va-stage";
    stage.tabIndex = 0;
    stage.setAttribute("role", "group");
    var entry = book.closest("article");
    if (cuaderno && entry) { // los textos van juntos en una columna, el cuadernillo en la otra
      var column = document.createElement("div");
      column.className = "sc-texto";
      [].slice.call(entry.children).forEach(function (el) { if (el !== book) column.appendChild(el); });
      entry.insertBefore(column, book);
    }
    var title = textOf(tpl.querySelector(".va-cover-title") || entry && entry.querySelector("h2"));
    stage.setAttribute("aria-label", "Libro " + title + ". Usa las flechas para pasar las páginas.");
    var cv = document.createElement("canvas");
    cv.setAttribute("aria-hidden", "true");
    stage.appendChild(cv);
    var prologue = document.createElement("div");
    prologue.className = "va-sr-only";
    prologue.appendChild(tpl.cloneNode(true));
    if (pieces) prologue.appendChild(list.content.cloneNode(true));
    stage.appendChild(prologue);
    book.appendChild(stage);

    var controls = document.createElement("div");
    controls.className = "va-book-controls";
    controls.innerHTML =
      '<button class="va-reset" type="button">[ ⟲ PORTADA ]</button>' +
      '<button class="va-prev" type="button">[ ← ANTERIOR ]</button>' +
      '<span class="va-book-indicator" aria-live="polite"></span>' +
      '<button class="va-next" type="button">[ SIGUIENTE → ]</button>' +
      '<button class="va-fullscreen" type="button">[ ⛶ AMPLIAR ]</button>';
    book.appendChild(controls);
    var indicator = controls.querySelector(".va-book-indicator");
    var fsBtn = controls.querySelector(".va-fullscreen");

    var ctx = cv.getContext("2d");
    var dpr, W, H, pw, ph, cy, single = false;
    var f = 0;          // hojas ya pasadas
    var turn = null;    // hoja en movimiento
    var queue = 0;      // pasos pendientes
    var beside = false; // cuadernillo al lado del texto (pantalla ancha)
    var shift = 0;      // desplaza el libro para centrarlo cerrado
    var frame = 0, lastT = 0;

    function maxF() { return single ? n - 1 : n / 2; }
    function frontPage(leaf) { return single ? leaf : 2 * leaf; }
    function backPage(leaf) { return single ? -1 : 2 * leaf + 1; }
    function isBoard(leaf) { return !single && (leaf === 0 || leaf === n / 2 - 1); }
    function curlOf(leaf) { return isBoard(leaf) ? 0.18 : CURL; }

    /* --- Tamaño --- */
    function layout() {
      var full = book.classList.contains("va-fs-active");
      var bw = full ? window.innerWidth : Math.min((cuaderno ? book : book.parentNode).clientWidth, window.innerWidth);
      beside = cuaderno && !full && window.innerWidth >= 1000;
      if (bw < 50) return; // galería cerrada: se mide al abrirla
      var wasSingle = single;
      single = window.innerWidth < 700 && window.innerHeight > window.innerWidth;
      if (wasSingle !== single) {
        finish();
        f = single ? Math.min(2 * f, n - 1) : Math.ceil(f / 2);
      }
      var room = full ? window.innerHeight - 90 : Math.max(380, window.innerHeight - 200);
      ph = room / 1.16;
      pw = ph * 0.75;
      var maxPw = single ? bw * 0.88 : (bw * 0.94) / 2;
      if (!full) maxPw = Math.min(maxPw, 520);
      if (pw > maxPw) { pw = maxPw; ph = pw / 0.75; }
      pw = Math.round(pw); ph = Math.round(ph);
      W = bw; H = Math.round(ph * 1.16);
      cy = H / 2;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      stage.style.width = W + "px";
      stage.style.height = H + "px";
      cv.width = W * dpr; cv.height = H * dpr;
      cv.style.width = W + "px"; cv.style.height = H + "px";
      bitmaps = {};
      shift = restShift(f);
      update();
    }
    function restShift(at) {
      if (single) return -0.5;
      if (beside) return at === 0 ? -1 : 0; // cerrado, se acerca al texto
      return at === 0 ? -0.5 : at === n / 2 ? 0.5 : 0;
    }
    function spineX() { return W / 2 + shift * pw; }

    /* --- Páginas: cada una se pinta una vez y se reutiliza --- */
    function photo(i) {
      if (!photos[i]) {
        var im = new Image();
        photos[i] = im;
        im.onload = function () { im.ready = true; delete bitmaps[pageOf(i)]; wake(); };
        im.onerror = function () { im.failed = true; delete bitmaps[pageOf(i)]; wake(); };
        im.src = pieces ? pieces[i - 1].dataset.foto : folder + "/" + pad(fileOf(i)) + "." + ext;
      }
      return photos[i];
    }

    function page(i) {
      if (bitmaps[i]) return bitmaps[i];
      var c = document.createElement("canvas");
      var w = c.width = Math.round(pw * dpr), h = c.height = Math.round(ph * dpr);
      var g = c.getContext("2d");
      var board = i === 0 || i === n - 1;
      g.fillStyle = board ? "#000" : PAPER;
      g.fillRect(0, 0, w, h);
      if (cuaderno) {
        if (i === 0) paintCover(g, w, h);
        else if (i < count) paintPhoto(g, w, h, i, i + 1);
        else if (!board) paintEnd(g, w, h);
      }
      else if (board) paintBoard(g, w, h, i > 0 && !single);
      else if (i === 1) paintPrologue(g, w, h);
      else if (pieces && i === 2) paintIndex(g, w, h);
      else if (pieces && i > 2) {
        if (i % 2) paintPhoto(g, w, h, i, (i - 1) / 2);
        else paintCard(g, w, h, (i - 2) / 2);
      }
      else if (i > 1 && i <= count + 1) paintPhoto(g, w, h, i, i - 1);
      else if (i === count + 2) paintEnd(g, w, h);
      /* pliegue hacia el lomo */
      var right = i < 0 || single || i % 2 === 0;
      var s = g.createLinearGradient(right ? 0 : w, 0, right ? w : 0, 0);
      s.addColorStop(0, "rgba(0,0,0,0.6)");
      s.addColorStop(0.05, "rgba(0,0,0,0.28)");
      s.addColorStop(0.16, "rgba(0,0,0,0)");
      s.addColorStop(0.3, "rgba(255,255,255,0.025)");
      s.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = s;
      if (!board) g.fillRect(0, 0, w, h);
      g.strokeStyle = "rgba(255,255,255,0.16)";
      g.lineWidth = dpr;
      g.strokeRect(dpr / 2, dpr / 2, w - dpr, h - dpr);
      bitmaps[i] = c;
      return c;
    }

    function spaced(g, text, x, y, size, em) {
      /* texto centrado con espaciado entre letras; se reduce si no cabe */
      var limit = g.canvas.width * 0.84, total;
      do {
        g.font = size + "px " + MONO;
        var cw = g.measureText("M").width + size * em;
        total = cw * text.length - size * em;
        if (total > limit) size *= 0.94;
      } while (total > limit);
      g.save();
      g.textAlign = "left";
      for (var k = 0; k < text.length; k++) g.fillText(text[k], x - total / 2 + k * cw, y);
      g.restore();
    }

    function paintEnd(g, w, h) {
      g.textAlign = "center"; g.fillStyle = "#777";
      spaced(g, "[ FIN_DEL_VOLUMEN ]", w / 2, h / 2, w * 0.024, 0.3);
    }

    /* Portada con foto: llena la tapa. Si para eso hubiera que recortar
       más de una cuarta parte, la foto se muestra completa sobre negro. */
    function paintCover(g, w, h) {
      var im = photo(1);
      if (!im.ready) {
        g.fillStyle = "#777";
        spaced(g, im.failed ? "[ SIN_IMAGEN " + pad(fileOf(1)) + " ]" : "[ CARGANDO ]", w / 2, h / 2, w * 0.03, 0.3);
        return;
      }
      var kx = w / im.naturalWidth, ky = h / im.naturalHeight;
      var k = Math.min(kx, ky) / Math.max(kx, ky) >= 0.75 ? Math.max(kx, ky) : Math.min(kx, ky);
      var iw = im.naturalWidth * k, ih = im.naturalHeight * k;
      g.imageSmoothingQuality = "high";
      g.drawImage(im, (w - iw) / 2, (h - ih) / 2, iw, ih);
    }

    function paintPhoto(g, w, h, i, num) {
      var im = photo(num), m = w * 0.055, foot = w * 0.03;
      if (im.ready) {
        var bw = w - 2 * m, bh = h - 2 * m - foot;
        var k = Math.min(bw / im.naturalWidth, bh / im.naturalHeight);
        var iw = im.naturalWidth * k, ih = im.naturalHeight * k;
        g.imageSmoothingQuality = "high";
        g.shadowColor = "rgba(0,0,0,0.7)";
        g.shadowBlur = 14 * dpr;
        g.shadowOffsetY = 4 * dpr;
        g.drawImage(im, (w - iw) / 2, m + (bh - ih) / 2, iw, ih);
        g.shadowColor = "transparent";
      } else {
        g.fillStyle = "#666";
        spaced(g, im.failed ? "[ SIN_IMAGEN " + pad(fileOf(num)) + " ]" : "[ CARGANDO ]", w / 2, h / 2, w * 0.022, 0.3);
      }
      g.fillStyle = "rgba(255,255,255,0.5)";
      g.font = Math.max(9 * dpr, w * 0.018) + "px " + MONO;
      g.textAlign = i % 2 === 0 || single ? "right" : "left";
      g.fillText(pad(num) + " / " + pad(count), i % 2 === 0 || single ? w - m : m, h - w * 0.028);
    }

    function wrap(g, text, width) {
      var out = [], cur = "";
      text.split(/\s+/).forEach(function (word) {
        if (cur && g.measureText(cur + " " + word).width > width) { out.push(cur); cur = word; }
        else cur = cur ? cur + " " + word : word;
      });
      if (cur) out.push(cur);
      return out;
    }
    function textOf(el) { return el ? el.textContent.trim().replace(/\s+/g, " ") : ""; }

    function paintIndex(g, w, h) {
      g.fillStyle = "#888";
      spaced(g, "ÍNDICE", w / 2, h * 0.155, w * 0.03, 0.45);
      g.fillStyle = "rgba(255,255,255,0.35)";
      g.fillRect(w * 0.43, h * 0.19, w * 0.14, dpr);
      var row = Math.min(w * 0.085, (h * 0.68) / count), size = Math.min(w * 0.032, row * 0.6);
      g.font = size + "px " + MONO;
      pieces.forEach(function (p, k) {
        var y = h * 0.28 + k * row, name = textOf(p.querySelector("h3")), num = pad(k + 1);
        while (name.length > 4 && g.measureText(name).width > w * 0.58) name = name.slice(0, -2) + "…";
        g.fillStyle = "#d0d0d0"; g.textAlign = "left";
        g.fillText(name, w * 0.12, y);
        g.textAlign = "right";
        g.fillText(num, w * 0.88, y);
        g.strokeStyle = "rgba(255,255,255,0.3)"; g.lineWidth = dpr; g.setLineDash([dpr, dpr * 4]);
        g.beginPath();
        g.moveTo(w * 0.12 + g.measureText(name).width + size, y - size * 0.25);
        g.lineTo(w * 0.88 - g.measureText(num).width - size, y - size * 0.25);
        g.stroke(); g.setLineDash([]);
      });
    }

    function paintCard(g, w, h, num) {
      var p = pieces[num - 1], x = w * 0.13, width = w * 0.75, y = h * 0.2, size = w * 0.054;
      g.textAlign = "left";
      g.fillStyle = "#888";
      g.font = w * 0.024 + "px " + MONO;
      g.fillText("PIEZA_" + pad(num), x, y);
      g.fillStyle = "#fff";
      g.font = size + "px " + MONO;
      y += size * 1.5;
      wrap(g, textOf(p.querySelector("h3")), width).forEach(function (l) { g.fillText(l, x, y); y += size * 1.25; });
      g.fillStyle = "rgba(255,255,255,0.35)";
      g.fillRect(x, y - size * 0.45, w * 0.14, dpr);
      y += size * 0.9;
      [].forEach.call(p.querySelectorAll("dt"), function (dt) {
        var key = textOf(dt), value = textOf(dt.nextElementSibling);
        if (!value && key !== "DISEÑO") return;
        g.fillStyle = "#888";
        g.font = w * 0.023 + "px " + MONO;
        g.fillText(key, x, y);
        y += w * 0.044;
        g.fillStyle = value ? "#e2e2e2" : "#888";
        g.font = w * 0.034 + "px " + MONO;
        wrap(g, value || "[ SEÑAL_PENDIENTE ]", width).forEach(function (l) { g.fillText(l, x, y); y += w * 0.05; });
        y += w * 0.03;
      });
      var note = textOf(p.querySelector("p")), s = w * 0.032, lines;
      if (!note) return;
      do { g.font = s + "px " + MONO; lines = wrap(g, note, width); s *= 0.95; }
      while (lines.length * s * 1.7 > h * 0.93 - y && s > w * 0.018);
      g.fillStyle = "#bdbdbd";
      y += s;
      lines.forEach(function (l) { g.fillText(l, x, y); y += s * 1.7; });
    }

    /* Tapa negra con costura japonesa a lo largo del lomo.
       Los puntos van en anchos de página desde el lomo (x) y desde
       cada agujero principal (y, en separaciones entre agujeros). */
    function paintBoard(g, w, h, mirrored) {
      var s = w * 0.13, stations = stitch === "yotsume" ? 4 : 5, gap = h / stations, segs = [], holes = [];
      function seg(x1, y1, x2, y2) { segs.push([x1, y1, x2, y2]); }
      seg(s, 0, s, h);                                  // hilo que recorre el lomo
      for (var k = 0; k < stations; k++) {
        var y = gap * (k + 0.5), d = gap / 2;
        seg(0, y, s, y);
        holes.push([s, y]);
        if (stitch === "asanoha") {                     // hoja de cáñamo
          seg(0, y, s, y - d); seg(0, y, s, y + d);
          seg(s, y, 2 * s, y);
          seg(2 * s, y, s, y - d); seg(2 * s, y, s, y + d);
          seg(0, y - d, s, y - d);
          holes.push([2 * s, y], [s, y - d]);
        } else if (stitch === "kikko") {                // caparazón de tortuga
          var e = gap * 0.2;
          seg(0, y - e, s, y - e); seg(0, y + e, s, y + e);
          seg(s, y - e, 1.75 * s, y - e / 2); seg(s, y + e, 1.75 * s, y + e / 2);
          seg(1.75 * s, y - e / 2, 1.75 * s, y + e / 2);
          seg(s, y, 1.75 * s, y - e / 2); seg(s, y, 1.75 * s, y + e / 2);
          holes.push([s, y - e], [s, y + e], [1.75 * s, y - e / 2], [1.75 * s, y + e / 2]);
        }
      }
      g.save();
      if (mirrored) { g.translate(w, 0); g.scale(-1, 1); }
      var t = Math.max(1.4 * dpr, w * 0.0062);
      g.lineCap = "round";
      function trace(color, width, dash, off) {
        g.strokeStyle = color; g.lineWidth = width; g.setLineDash(dash); g.lineDashOffset = off;
        segs.forEach(function (q) { g.beginPath(); g.moveTo(q[0], q[1]); g.lineTo(q[2], q[3]); g.stroke(); });
      }
      trace("rgba(255,255,255,0.07)", t * 2.6, [], 0);   // relieve sobre la tapa
      trace("#8d8a84", t, [], 0);                        // hilo
      g.lineCap = "butt";
      trace("#e9e6df", t * 0.72, [t * 1.5, t * 0.8], 0); // torsión del hilo
      g.setLineDash([]);
      holes.forEach(function (o) {
        g.fillStyle = "#000"; g.beginPath(); g.arc(o[0], o[1], t * 0.95, 0, 7); g.fill();
        g.strokeStyle = "rgba(233,230,223,0.75)"; g.lineWidth = t * 0.35; g.stroke();
      });
      g.restore();
    }

    function paintPrologue(g, w, h) {
      function text(sel) { var e = tpl.querySelector(sel); return e ? e.textContent.trim().replace(/\s+/g, " ") : ""; }
      g.fillStyle = "#888";
      spaced(g, text(".va-meta"), w / 2, h * 0.09, w * 0.022, 0.4);
      g.fillStyle = "#fff";
      spaced(g, text(".va-cover-title"), w / 2, h * 0.155, w * 0.044, 0.45);
      g.fillStyle = "rgba(255,255,255,0.35)";
      g.fillRect(w * 0.43, h * 0.19, w * 0.14, dpr);

      var paragraphs = tpl.querySelector(".va-cover-text").innerHTML.split(/<br\s*\/?>/i).map(function (t) {
        var d = document.createElement("div");
        d.innerHTML = t;
        return d.textContent.trim().replace(/\s+/g, " ");
      }).filter(Boolean);
      var size = w * 0.034, lines, left = w * 0.11, width = w * 0.78, box = h * 0.68;
      do { // la letra baja de tamaño hasta que el prólogo quepa
        g.font = size + "px " + MONO;
        lines = [];
        paragraphs.forEach(function (p) {
          var cur = "";
          p.split(" ").forEach(function (word) {
            if (cur && g.measureText(cur + " " + word).width > width) { lines.push(cur); cur = word; }
            else cur = cur ? cur + " " + word : word;
          });
          lines.push(cur, null);
        });
        lines.pop();
        var lh = size * 1.6, total = lines.reduce(function (s, l) { return s + (l === null ? lh * 0.5 : lh); }, 0);
        if (total > box) size *= 0.96;
      } while (total > box);
      g.fillStyle = "#c4c4c4";
      g.textAlign = "left";
      var y = h * 0.225 + (box - total) / 2 + size;
      lines.forEach(function (l) {
        if (l === null) { y += lh * 0.5; return; }
        g.fillText(l, left, y);
        y += lh;
      });
    }

    /* --- Dibujo --- */
    function flat(i, side) { // página en reposo; side 1 = derecha, -1 = izquierda
      var x = side > 0 ? spineX() : spineX() - pw;
      ctx.drawImage(page(i), x, cy - ph / 2, pw, ph);
    }

    function stack(side, leaves) { // canto de las hojas que quedan debajo
      var k = Math.min(7, Math.ceil(leaves / 2));
      for (var j = k; j > 0; j--) {
        var x = spineX() + side * (pw + j * 1.5);
        ctx.fillStyle = j % 2 ? "#2b2b2b" : "#0c0c0c";
        ctx.fillRect(side > 0 ? x - 1.5 : x, cy - ph / 2 + j * 0.8, 1.5, ph - j * 0.4);
      }
    }

    function drawLeaf(t) {
      var shape = leafShape(t.p, curlOf(t.leaf));
      var sx = spineX(), cam = CAMERA * pw;
      var front = page(frontPage(t.leaf)), back = page(backPage(t.leaf));

      /* sombra que la hoja proyecta sobre el libro */
      var lo = 0, hi = 0, top = 0;
      shape.forEach(function (s) {
        var g = s.x1 + s.z1 * 0.28;
        lo = Math.min(lo, g); hi = Math.max(hi, g); top = Math.max(top, s.z1);
      });
      var a = 0.55 * Math.min(1, top * 2.2);
      lo = Math.max(lo, single ? 0 : -1); hi = Math.min(hi, 1);
      if (hi > lo) {
        var x0 = sx + lo * pw, x1 = sx + hi * pw;
        var g = ctx.createLinearGradient(x0, 0, x1, 0);
        g.addColorStop(0, "rgba(0,0,0," + (lo < 0 ? 0 : a) + ")");
        g.addColorStop(0.3, "rgba(0,0,0," + a + ")");
        g.addColorStop(0.7, "rgba(0,0,0," + a * 0.8 + ")");
        g.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = g;
        ctx.fillRect(x0, cy - ph / 2, x1 - x0, ph);
      }

      /* franjas, de la más baja a la más alta */
      shape.sort(function (a, b) { return a.z0 + a.z1 - b.z0 - b.z1; });
      var LIGHT = 1.92, FLAT = Math.cos(Math.PI / 2 - LIGHT);
      shape.forEach(function (s) {
        var k0 = cam / (cam - s.z0 * pw), k1 = cam / (cam - s.z1 * pw);
        /* la perspectiva se mide desde el centro de la pantalla */
        var X0 = W / 2 + (sx + s.x0 * pw - W / 2) * k0;
        var X1 = W / 2 + (sx + s.x1 * pw - W / 2) * k1;
        var showsFront = X1 >= X0;
        /* los bordes caen en píxeles exactos: sin costuras entre franjas */
        var lx = Math.min(X0, X1), rx = Math.max(X0, X1);
        var x = Math.round(lx * dpr) / dpr, w = Math.round(rx * dpr) / dpr - x;
        var h = (ph * (k0 + k1)) / 2, y = cy - h / 2;
        var img = showsFront ? front : back, iw = img.width / SLICES;
        var u = showsFront ? s.i : SLICES - 1 - s.i;
        if (w <= 0) return;
        var per = iw / Math.max(rx - lx, 0.5 / dpr);   // píxeles de foto por píxel de pantalla
        var from = clamp(u * iw + (x - lx) * per, 0, img.width - 1);
        ctx.drawImage(img, from, 0, Math.min(w * per, img.width - from), img.height, x, y, w, h);
        /* luz según la inclinación del papel */
        var normal = s.phi + (showsFront ? Math.PI / 2 : -Math.PI / 2);
        var light = Math.cos(normal - LIGHT);
        var dark = clamp((FLAT - light) * 0.75, 0, 0.8);
        var gloss = clamp(Math.pow(Math.max(0, Math.cos(normal - 2.3)), 14) - Math.pow(Math.cos(Math.PI / 2 - 2.3), 14), 0, 1) * 0.16;
        if (dark > 0.004) { ctx.fillStyle = "rgba(0,0,0," + dark.toFixed(3) + ")"; ctx.fillRect(x, y, w, h); }
        if (gloss > 0.004) { ctx.fillStyle = "rgba(255,255,255," + gloss.toFixed(3) + ")"; ctx.fillRect(x, y, w, h); }
        if (s.i === SLICES - 1) { // filo del papel
          ctx.fillStyle = "rgba(255,255,255,0.35)";
          ctx.fillRect(X1 - 0.5, y, 1, h);
        }
      });
    }

    function draw() {
      if (!pw || !near) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      var L = maxF();
      var leftLeaves = turn ? turn.leaf : f;          // hojas en reposo a la izquierda
      var rightFrom = turn ? turn.leaf + 1 : f;       // primera hoja en reposo a la derecha
      var total = single ? n : n / 2;
      if (!single && leftLeaves > 0) { stack(-1, leftLeaves); flat(2 * leftLeaves - 1, -1); }
      if (rightFrom < total) { stack(1, total - rightFrom); flat(frontPage(rightFrom), 1); }
      if (turn) drawLeaf(turn);
      /* deja listas las páginas vecinas y libera las lejanas */
      var here = single ? f : 2 * f;
      var first = pieces ? Math.floor(here / 2) - 2 : here - 4, last = pieces ? Math.ceil(here / 2) + 2 : here + (cuaderno ? 4 : 3);
      for (var i = Math.max(1, first); i <= Math.min(count, last); i++) photo(i);
      Object.keys(bitmaps).forEach(function (k) { if (k >= 0 && Math.abs(k - here) > 7) delete bitmaps[k]; });
      return L;
    }

    /* --- Movimiento --- */
    function wake() {
      if (!frame) { lastT = performance.now(); frame = requestAnimationFrame(tick); }
    }
    function tick(now) {
      frame = 0;
      var dt = Math.min(100, now - lastT); lastT = now;
      var moving = false;
      if (turn && !turn.held) {
        turn.t = Math.min(1, turn.t + dt / turn.ms);
        var e = turn.soft ? 1 - Math.pow(1 - turn.t, 3) : 0.5 - Math.cos(Math.PI * turn.t) / 2;
        turn.p = turn.from + (turn.to - turn.from) * e;
        moving = true;
        if (turn.t >= 1) {
          if (turn.peek && turn.to !== turn.home) moving = false; // esquina levantada, en espera
          else settle();
        }
      }
      var goal = turn && !turn.peek
        ? restShift(turn.leaf) + (restShift(turn.leaf + 1) - restShift(turn.leaf)) * smooth(turn.p)
        : restShift(f);
      shift = goal;
      draw();
      if (moving || turn && turn.held) wake();
    }
    function settle() {
      f = turn.to === 1 ? turn.leaf + 1 : turn.leaf;
      turn = null;
      update();
      if (queue) { var d = queue > 0 ? 1 : -1; queue -= d; go(d, Math.abs(queue) ? 170 : 420); }
    }
    function finish() { // termina de golpe lo que esté en curso
      queue = 0;
      if (turn) { f = turn.to === 1 && !turn.peek ? turn.leaf + 1 : f; turn = null; }
    }
    function run(to, ms, soft) {
      turn.from = turn.p; turn.to = to; turn.t = 0; turn.held = false; turn.peek = false;
      turn.ms = Math.max(140, ms * Math.abs(to - turn.p)); turn.soft = soft;
      wake();
    }
    function begin(dir) { // toma la hoja siguiente (1) o la anterior (-1)
      if (dir > 0 && f >= maxF() || dir < 0 && f <= 0) return false;
      turn = { leaf: dir > 0 ? f : f - 1, p: dir > 0 ? 0 : 1, home: dir > 0 ? 0 : 1, dir: dir };
      return true;
    }
    function go(dir, ms) {
      if (reduced) { f = clamp(f + dir, 0, maxF()); shift = restShift(f); update(); return; }
      if (turn && turn.peek) {
        if (turn.dir === dir) { run(dir > 0 ? 1 : 0, ms || FLIP_MS); return; }
        turn = null;
      }
      if (turn) {
        queue = clamp(queue + dir, -4, 4);
        if (!turn.held) turn.ms = Math.min(turn.ms, 450);
        return;
      }
      if (begin(dir)) run(dir > 0 ? 1 : 0, ms || FLIP_MS);
      else queue = 0;
    }
    function toCover() {
      if (reduced || f === 0 && !turn) { finish(); f = 0; shift = restShift(0); update(); return; }
      finish();
      queue = -(f - 1);
      go(-1, 170);
    }
    function peek(dir) { // la hoja se asoma cuando el cursor llega al borde
      if (reduced || turn && !turn.peek) return;
      if (turn && turn.dir === dir && turn.to !== turn.home) return;
      if (!dir) {
        if (turn && turn.to !== turn.home) {
          turn.from = turn.p; turn.to = turn.home; turn.t = 0; turn.ms = 260; turn.soft = true; wake();
        }
        return;
      }
      if (turn && turn.dir !== dir) turn = null;
      if (!turn && !begin(dir)) return;
      turn.peek = true; turn.from = turn.p; turn.to = dir > 0 ? 0.17 : 0.83;
      turn.t = 0; turn.ms = 380; turn.soft = true;
      wake();
    }

    function update() {
      var piece = single ? Math.floor((f - 1) / 2) : f - 1;
      var a = Math.max(1, single ? f - 1 : 2 * f - 2), b = Math.min(count, single ? a : 2 * f - 1);
      if (cuaderno) { a = single ? f + 1 : 2 * f; b = Math.min(count, single ? a : a + 1); }
      var label = pieces
        ? (f === 0 ? "[ PORTADA // " + pad(count) + "_PIEZAS ]" : f === maxF() ? "[ FIN_DEL_VOLUMEN ]"
          : piece < 1 ? "[ ÍNDICE ]" : "[ " + pad(piece) + " / " + pad(count) + " ]")
        : f === 0 ? "[ PORTADA // " + pad(count) + "_FOTOS ]"
        : single && f === 1 && !cuaderno ? "[ PRÓLOGO ]"
        : f === maxF() || a > count ? "[ FIN_DEL_VOLUMEN ]"
        : "[ " + pad(a) + (b > a ? "–" + pad(b) : "") + " / " + pad(count) + " ]";
      indicator.textContent = label;
      controls.querySelector(".va-prev").disabled = f === 0;
      controls.querySelector(".va-reset").disabled = f === 0;
      controls.querySelector(".va-next").disabled = f === maxF();
      wake();
    }

    /* --- Ratón y dedo --- */
    var grab = null;
    function where(e) {
      var r = stage.getBoundingClientRect();
      return { u: (e.clientX - r.left - spineX()) / pw, v: Math.abs(e.clientY - r.top - cy) / (ph / 2) };
    }
    function side(pt) {
      if (pt.v > 1.02) return 0;
      if (single) return pt.u >= 0 && pt.u <= 1 ? (pt.u < 0.3 ? -1 : 1) : 0;
      if (pt.u > 0 && pt.u < 1.03 && f < maxF()) return 1;
      if (pt.u < 0 && pt.u > -1.03 && f > 0) return -1;
      return 0;
    }
    stage.addEventListener("pointerdown", function (e) {
      if (e.button) return;
      var pt = where(e), s = side(pt);
      if (!s || turn && !turn.peek) return;
      grab = { x: e.clientX, dir: s, moved: false, vx: 0, lastX: e.clientX, lastT: e.timeStamp };
      stage.setPointerCapture(e.pointerId);
    });
    stage.addEventListener("pointermove", function (e) {
      var pt = where(e);
      if (!grab) {
        var s = side(pt);
        stage.style.cursor = s ? "pointer" : "default";
        if (e.pointerType === "mouse")
          peek(s && Math.abs(pt.u) > 0.8 && !(single && s < 0) ? s : 0);
        return;
      }
      var dx = e.clientX - grab.x;
      if (!grab.moved) {
        if (Math.abs(dx) < 6 || reduced) return;
        grab.moved = true;
        var dir = dx < 0 ? 1 : -1; // arrastrar a la izquierda avanza
        if (turn) turn = null;
        if (!begin(dir)) { grab = null; return; }
        turn.held = true;
        stage.style.cursor = "grabbing";
      }
      var dt = Math.max(1, e.timeStamp - grab.lastT);
      grab.vx = 0.7 * grab.vx + 0.3 * ((e.clientX - grab.lastX) / dt);
      grab.lastX = e.clientX; grab.lastT = e.timeStamp;
      /* el borde de la hoja sigue al cursor */
      var span = single ? 1 : 2;
      var start = turn.dir > 0 ? 1 : -1;
      var target = clamp(start + ((dx / pw) * (single ? 2 : 1)) / Math.min(1, span), -1, 1);
      var lo = 0, hi = 1, c = curlOf(turn.leaf);
      for (var k = 0; k < 14; k++) { var mid = (lo + hi) / 2; if (edgeX(mid, c) > target) lo = mid; else hi = mid; }
      turn.p = (lo + hi) / 2;
      wake();
    });
    function release(e) {
      if (!grab) return;
      var g = grab;
      grab = null;
      stage.style.cursor = "pointer";
      if (!g.moved) { if (e.type === "pointerup") go(g.dir); return; }
      if (!turn) return;
      var to = Math.abs(g.vx) > 0.35 ? (g.vx < 0 ? 1 : 0) : turn.p > 0.5 ? 1 : 0;
      run(to, 800, true);
    }
    stage.addEventListener("pointerup", release);
    stage.addEventListener("pointercancel", release);
    stage.addEventListener("pointerleave", function () { if (!grab) peek(0); });

    /* --- Teclado, botones y pantalla completa --- */
    function key(name) {
      if (name === "ArrowRight") go(1);
      else if (name === "ArrowLeft") go(-1);
      else if (name === "Home") toCover();
      else if (name === "Escape" && book.classList.contains("va-fs-active")) setFull(false);
      else return false;
      return true;
    }
    controls.querySelector(".va-next").addEventListener("click", function () { go(1); });
    controls.querySelector(".va-prev").addEventListener("click", function () { go(-1); });
    controls.querySelector(".va-reset").addEventListener("click", toCover);

    function setFull(on) {
      book.classList.toggle("va-fs-active", on);
      document.documentElement.classList.toggle("va-fs-lock", on);
      fsBtn.textContent = on ? "[ ✕ SALIR ]" : "[ ⛶ AMPLIAR ]";
      finish();
      if (on && book.requestFullscreen) book.requestFullscreen().catch(function () {});
      if (!on && document.fullscreenElement) document.exitFullscreen();
      layout();
      if (on) stage.focus({ preventScroll: true });
    }
    fsBtn.addEventListener("click", function () { setFull(!book.classList.contains("va-fs-active")); });
    document.addEventListener("fullscreenchange", function () {
      if (!document.fullscreenElement && book.classList.contains("va-fs-active")) setFull(false);
      else layout();
    });

    var lastW = 0, lastH = 0;
    window.addEventListener("resize", function () {
      /* en el celular la barra del navegador cambia el alto: se ignora */
      if (window.innerWidth === lastW && Math.abs(window.innerHeight - lastH) < 120 && !book.classList.contains("va-fs-active")) return;
      lastW = window.innerWidth; lastH = window.innerHeight;
      finish();
      layout();
    });
    lastW = window.innerWidth; lastH = window.innerHeight;
    layout();
    if (window.ResizeObserver) { // al abrir una galería que estaba oculta
      var seen = book.parentNode.clientWidth;
      new ResizeObserver(function () {
        var now = book.parentNode.clientWidth;
        if (now && !seen) layout();
        seen = now;
      }).observe(book.parentNode);
    }
    if (!near) {
      if (!window.IntersectionObserver) { near = true; wake(); }
      else new IntersectionObserver(function (seen, watcher) {
        if (!seen.some(function (s) { return s.isIntersecting; })) return;
        near = true; watcher.disconnect(); wake();
      }, { rootMargin: "500px" }).observe(stage);
    }
    return { key: key, book: book, stage: stage };
  }

  /* Las flechas mueven el libro en pantalla completa o el más centrado */
  document.addEventListener("keydown", function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (/^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return; // está escribiendo un comentario
    function off(b) {
      if (b.book.classList.contains("va-fs-active")) return -1;
      var r = b.stage.getBoundingClientRect();
      return Math.abs(r.top + r.height / 2 - window.innerHeight / 2);
    }
    var target = books.filter(function (b) { return b.stage.getBoundingClientRect().width > 0; }).sort(function (a, b) { return off(a) - off(b); })[0];
    if (target && target.key(e.key)) e.preventDefault();
  });
})();
