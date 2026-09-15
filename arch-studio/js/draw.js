/* ============================================================
   draw.js — محرّك الرسم على Canvas (شبكة هندسية بالأمتار)
   ============================================================ */
(function (global) {
  'use strict';
  var G = global.Geom, R = global.Rules;

  var THEME = {
    bg: '#f7f5f0', gridMinor: '#e3ded2', gridMajor: '#cfc7b4', gridAxis: '#b9ae95',
    plot: '#b02a2a', setback: '#2f6fb0', mass: '#1d2733', wall: '#2b3440',
    corridor: '#e9e3d6', court: '#cfe6ef', courtHatch: '#8fb9c9',
    parking: '#eef2f5', parkingLine: '#5b6b7a', text: '#1d2733', dim: '#7a6a52',
    street: '#d8d3c6', yard: '#eef3e6', projection: '#a05ab0', door: '#8a6a3a'
  };

  function View(canvas) {
    this.canvas = canvas; this.scale = 20; this.ox = 0; this.oy = 0;
    this.grid = 1; this.showGrid = true;
  }
  View.prototype.w2s = function (p) { return { x: p.x * this.scale + this.ox, y: this.canvas.height / this.dpr() - (p.y * this.scale + this.oy) }; };
  View.prototype.dpr = function () { return this._dpr || 1; };
  View.prototype.s2w = function (p) { var h = this.canvas.height / this.dpr(); return { x: (p.x - this.ox) / this.scale, y: (h - p.y - this.oy) / this.scale }; };
  View.prototype.fit = function (poly, padPx, worldMargin) {
    if (!poly || !poly.length) return;
    var b = G.bbox(poly), cw = this.canvas.width / this.dpr(), ch = this.canvas.height / this.dpr();
    /* هامش متكيّف: أصغر على الشاشات الضيقة حتى لا يصغر المخطط */
    var m = worldMargin === undefined ? 4.5 : worldMargin;
    var narrow = Math.min(cw, ch) < 520;
    if (narrow) m = Math.max(1.2, Math.min(m, Math.min(b.w, b.h) * 0.10));
    b = { minX: b.minX - m, minY: b.minY - m, maxX: b.maxX + m, maxY: b.maxY + m, w: b.w + 2 * m, h: b.h + 2 * m };
    padPx = padPx === undefined ? 30 : padPx;
    if (narrow) padPx = Math.min(padPx, 16);
    var sx = (cw - 2 * padPx) / Math.max(0.5, b.w), sy = (ch - 2 * padPx) / Math.max(0.5, b.h);
    this.scale = Math.max(1.2, Math.min(sx, sy));
    this.ox = cw / 2 - (b.minX + b.w / 2) * this.scale;
    this.oy = ch / 2 - (b.minY + b.h / 2) * this.scale;
  };

  /* ---------- أدوات رسم ---------- */
  function path(c, v, poly, close) {
    if (!poly || poly.length < 2) return;
    var p0 = v.w2s(poly[0]);
    c.beginPath(); c.moveTo(p0.x, p0.y);
    for (var i = 1; i < poly.length; i++) { var p = v.w2s(poly[i]); c.lineTo(p.x, p.y); }
    if (close !== false) c.closePath();
  }
  function fillPoly(c, v, poly, color, alpha) {
    if (!poly) return;
    c.save(); if (alpha !== undefined) c.globalAlpha = alpha;
    path(c, v, poly); c.fillStyle = color; c.fill(); c.restore();
  }
  function strokePoly(c, v, poly, color, wpx, dash) {
    if (!poly) return;
    c.save(); path(c, v, poly);
    c.strokeStyle = color; c.lineWidth = wpx; if (dash) c.setLineDash(dash);
    c.stroke(); c.restore();
  }
  function line(c, v, a, b, color, wpx, dash) {
    var p = v.w2s(a), q = v.w2s(b);
    c.save(); c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(q.x, q.y);
    c.strokeStyle = color; c.lineWidth = wpx; if (dash) c.setLineDash(dash); c.stroke(); c.restore();
  }
  function text(c, v, pos, str, opt) {
    opt = opt || {};
    var p = v.w2s(pos);
    c.save();
    c.font = (opt.bold ? '700 ' : '') + (opt.size || 12) + 'px "Tajawal","Segoe UI",Tahoma,Arial';
    c.textAlign = opt.align || 'center'; c.textBaseline = opt.baseline || 'middle';
    c.direction = 'rtl';
    if (opt.angle) { c.translate(p.x, p.y); c.rotate(opt.angle); p = { x: 0, y: 0 }; }
    if (opt.halo) {
      c.lineWidth = opt.halo; c.strokeStyle = opt.haloColor || 'rgba(255,255,255,0.88)';
      c.lineJoin = 'round'; c.strokeText(str, p.x, p.y);
    }
    c.fillStyle = opt.color || THEME.text; c.fillText(str, p.x, p.y);
    c.restore();
  }
  function hatch(c, v, poly, color, stepPx, ang) {
    if (!poly) return;
    var b = G.bbox(poly), p0 = v.w2s({ x: b.minX, y: b.maxY }), p1 = v.w2s({ x: b.maxX, y: b.minY });
    c.save(); path(c, v, poly); c.clip();
    c.strokeStyle = color; c.lineWidth = 1; c.globalAlpha = 0.55;
    var step = stepPx || 8, dx = Math.tan(ang === undefined ? Math.PI / 4 : ang) * (p1.y - p0.y);
    for (var x = p0.x - Math.abs(dx) - 200; x < p1.x + Math.abs(dx) + 200; x += step) {
      c.beginPath(); c.moveTo(x, p0.y); c.lineTo(x + dx, p1.y); c.stroke();
    }
    c.restore();
  }

  /* ---------- كتابة تتّسع داخل الفراغ ---------- */
  function fitLabel(c, v, poly, name, sub, color) {
    var b = G.bbox(poly), wpx = b.w * v.scale, hpx = b.h * v.scale;
    if (wpx < 22 || hpx < 14) return;
    var cen = G.centroid(poly);
    var rotate = hpx > wpx * 1.45 && wpx < 82;
    var avail = (rotate ? hpx : wpx) - 8, across = rotate ? wpx : hpx;
    var size = Math.max(7.5, Math.min(12.5, avail / Math.max(4, name.length) * 1.85, across / 2.4));
    c.save();
    c.font = '700 ' + size + 'px "Tajawal","Segoe UI",Tahoma,Arial';
    var tw = c.measureText(name).width;
    var label = name;
    if (tw > avail) {
      var keep = Math.max(3, Math.floor(name.length * avail / tw) - 1);
      label = name.slice(0, keep) + '…';
    }
    c.restore();
    var ang = rotate ? -Math.PI / 2 : 0;
    text(c, v, cen, label, { size: size, bold: true, halo: 3.5, angle: ang, color: color });
    if (sub && across > size * 2.9 + 6) {
      var off = (size + 2) / v.scale;
      var p2 = rotate ? { x: cen.x + off, y: cen.y } : { x: cen.x, y: cen.y - off };
      text(c, v, p2, sub, { size: Math.max(7, size * 0.78), halo: 3, angle: ang, color: '#4c5762' });
    }
  }

  /* ---------- الشبكة ---------- */
  function drawGrid(c, v) {
    if (!v.showGrid) return;
    var cw = v.canvas.width / v.dpr(), ch = v.canvas.height / v.dpr();
    var tl = v.s2w({ x: 0, y: 0 }), br = v.s2w({ x: cw, y: ch });
    var g = v.grid, x0 = Math.floor(br.x / g) * g, x1 = Math.ceil(tl.x / g) * g;
    var y0 = Math.floor(br.y / g) * g, y1 = Math.ceil(tl.y / g) * g;
    if ((x1 - x0) / g > 900 || (y1 - y0) / g > 900) return;
    c.save(); c.lineWidth = 1;
    for (var x = Math.min(x0, x1); x <= Math.max(x0, x1) + 1e-6; x += g) {
      var major = Math.abs(x % (g * 5)) < 1e-6;
      c.strokeStyle = Math.abs(x) < 1e-6 ? THEME.gridAxis : (major ? THEME.gridMajor : THEME.gridMinor);
      var a = v.w2s({ x: x, y: y0 }), b = v.w2s({ x: x, y: y1 });
      c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke();
    }
    for (var y = Math.min(y0, y1); y <= Math.max(y0, y1) + 1e-6; y += g) {
      var major2 = Math.abs(y % (g * 5)) < 1e-6;
      c.strokeStyle = Math.abs(y) < 1e-6 ? THEME.gridAxis : (major2 ? THEME.gridMajor : THEME.gridMinor);
      var a2 = v.w2s({ x: x0, y: y }), b2 = v.w2s({ x: x1, y: y });
      c.beginPath(); c.moveTo(a2.x, a2.y); c.lineTo(b2.x, b2.y); c.stroke();
    }
    c.restore();
  }

  /* ---------- خط أبعاد ---------- */
  function dimension(c, v, a, b, offset, label, color) {
    var u = G.norm(G.sub(b, a)), n = G.perpLeft(u);
    var A = G.add(a, G.mul(n, offset)), B = G.add(b, G.mul(n, offset));
    color = color || THEME.dim;
    line(c, v, A, B, color, 1);
    line(c, v, a, A, color, 0.7, [3, 3]);
    line(c, v, b, B, color, 0.7, [3, 3]);
    [[A, u], [B, { x: -u.x, y: -u.y }]].forEach(function (t) {
      var tip = v.w2s(t[0]), back = v.w2s(G.add(t[0], G.mul(t[1], 0.45)));
      var px = back.x - tip.x, py = back.y - tip.y, L = Math.hypot(px, py) || 1;
      var nx = -py / L * 4, ny = px / L * 4;
      c.save(); c.beginPath(); c.moveTo(tip.x, tip.y);
      c.lineTo(tip.x + px + nx, tip.y + py + ny); c.lineTo(tip.x + px - nx, tip.y + py - ny);
      c.closePath(); c.fillStyle = color; c.fill(); c.restore();
    });
    var mid = { x: (A.x + B.x) / 2, y: (A.y + B.y) / 2 };
    var ang = Math.atan2(-u.y, u.x);
    if (ang > Math.PI / 2 || ang < -Math.PI / 2) ang += Math.PI;
    text(c, v, mid, label === undefined ? G.dist(a, b).toFixed(2) + ' م' : label,
      { size: 11, bold: true, color: color, halo: 4, angle: ang });
  }

  /* ---------- سيارة ثنائية الأبعاد من الأعلى ---------- */
  function car(c, v, poly) {
    var cen = G.centroid(poly), b = G.bbox(poly);
    var p = v.w2s(cen), s = v.scale;
    var e = G.edges(poly)[0];
    var along = Math.max(b.w, b.h), across = Math.min(b.w, b.h);
    var L = Math.min(4.75, along * 0.88) * s, W = Math.min(1.85, across * 0.68) * s;
    if (L < 12 || W < 6) return;
    c.save(); c.translate(p.x, p.y);
    c.rotate(-Math.atan2(e.dir.y, e.dir.x) + (b.h > b.w ? Math.PI / 2 : 0));
    c.lineJoin = 'round'; c.lineCap = 'round';
    /* الهيكل */
    c.beginPath();
    var r = W * 0.30;
    if (c.roundRect) c.roundRect(-L / 2, -W / 2, L, W, [r * 1.5, r * 1.5, r, r]);
    else c.rect(-L / 2, -W / 2, L, W);
    c.fillStyle = 'rgba(143,161,178,0.28)'; c.fill();
    c.strokeStyle = '#5b6b7a'; c.lineWidth = 1.1; c.stroke();
    /* المقصورة والزجاج */
    c.beginPath();
    if (c.roundRect) c.roundRect(-L * 0.16, -W * 0.40, L * 0.44, W * 0.80, r * 0.7);
    else c.rect(-L * 0.16, -W * 0.40, L * 0.44, W * 0.80);
    c.strokeStyle = '#7d8c9b'; c.lineWidth = 0.9; c.stroke();
    c.beginPath();
    c.moveTo(L * 0.30, -W * 0.34); c.lineTo(L * 0.40, -W * 0.22);
    c.lineTo(L * 0.40, W * 0.22); c.lineTo(L * 0.30, W * 0.34);
    c.stroke();
    /* العجلات */
    c.fillStyle = '#6b7783';
    [[-L * 0.28, -W * 0.52], [-L * 0.28, W * 0.40], [L * 0.26, -W * 0.52], [L * 0.26, W * 0.40]].forEach(function (q) {
      c.fillRect(q[0], q[1], L * 0.14, W * 0.12);
    });
    c.restore();
  }

  /* ---------- الفرش ---------- */
  var FURN = {
    bed:      { fill: '#ffffff', line: '#5d6670', detail: 'bed' },
    pillow:   { fill: '#e8eaed', line: '#8d949c' },
    side:     { fill: '#ffffff', line: '#7b838c' },
    wardrobe: { fill: '#f2efe9', line: '#6f7push', detail: 'cross' },
    sofa:     { fill: '#ffffff', line: '#5d6670', detail: 'sofa' },
    table:    { fill: '#ffffff', line: '#5d6670' },
    chair:    { fill: '#ffffff', line: '#8d949c' },
    tv:       { fill: '#dfe3e7', line: '#5d6670' },
    counter:  { fill: '#eef1f3', line: '#5d6670', detail: 'edge' },
    sink:     { fill: '#ffffff', line: '#3f7f96', detail: 'oval' },
    stove:    { fill: '#ffffff', line: '#5d6670', detail: 'burners' },
    fridge:   { fill: '#f2efe9', line: '#5d6670', detail: 'cross' },
    machine:  { fill: '#ffffff', line: '#5d6670', detail: 'oval' },
    shelf:    { fill: '#f2efe9', line: '#8d949c', detail: 'cross' },
    basin:    { fill: '#ffffff', line: '#3f7f96', detail: 'oval' },
    wc:       { fill: '#ffffff', line: '#3f7f96', detail: 'wc' },
    shower:   { fill: '#eaf2f6', line: '#3f7f96', detail: 'shower' }
  };
  FURN.wardrobe.line = '#6f787f';

  function drawFurniture(c, v, list) {
    if (!list) return;
    list.forEach(function (f) {
      var sp = FURN[f.kind] || { fill: '#ffffff', line: '#7b838c' };
      var b = G.bbox(f.poly);
      if (b.w * v.scale < 3 || b.h * v.scale < 3) return;
      fillPoly(c, v, f.poly, sp.fill, 0.95);
      strokePoly(c, v, f.poly, sp.line, 0.9);
      var cen = { x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2 };
      var p = v.w2s(cen), w = b.w * v.scale, h = b.h * v.scale;
      c.save(); c.strokeStyle = sp.line; c.lineWidth = 0.9; c.fillStyle = sp.line;
      if (sp.detail === 'cross') {
        var q0 = v.w2s({ x: b.minX, y: b.minY }), q1 = v.w2s({ x: b.maxX, y: b.maxY });
        c.beginPath(); c.moveTo(q0.x, q0.y); c.lineTo(q1.x, q1.y); c.stroke();
      } else if (sp.detail === 'oval' && w > 6 && h > 6) {
        c.beginPath(); c.ellipse(p.x, p.y, w * 0.34, h * 0.34, 0, 0, Math.PI * 2); c.stroke();
      } else if (sp.detail === 'wc' && w > 5 && h > 5) {
        c.beginPath(); c.ellipse(p.x, p.y + h * 0.08, w * 0.30, h * 0.30, 0, 0, Math.PI * 2); c.stroke();
        c.beginPath(); c.moveTo(p.x - w * 0.34, p.y - h * 0.40); c.lineTo(p.x + w * 0.34, p.y - h * 0.40); c.stroke();
      } else if (sp.detail === 'shower' && w > 6 && h > 6) {
        var s0 = v.w2s({ x: b.minX, y: b.minY }), s1 = v.w2s({ x: b.maxX, y: b.maxY });
        c.beginPath(); c.moveTo(s0.x, s0.y); c.lineTo(s1.x, s1.y);
        c.moveTo(s0.x, s1.y); c.lineTo(s1.x, s0.y); c.stroke();
      } else if (sp.detail === 'sofa' && w > 8 && h > 8) {
        var in2 = G.offsetUniform(f.poly, Math.min(b.w, b.h) * 0.22);
        if (in2) strokePoly(c, v, in2, sp.line, 0.7);
      } else if (sp.detail === 'bed' && h > 10 && w > 10) {
        var inb = G.offsetUniform(f.poly, Math.min(b.w, b.h) * 0.10);
        if (inb) strokePoly(c, v, inb, sp.line, 0.6);
      } else if (sp.detail === 'burners' && w > 8 && h > 8) {
        for (var i = 0; i < 2; i++) for (var j = 0; j < 2; j++) {
          c.beginPath();
          c.arc(p.x + (i ? 1 : -1) * w * 0.20, p.y + (j ? 1 : -1) * h * 0.20, Math.min(w, h) * 0.13, 0, Math.PI * 2);
          c.stroke();
        }
      }
      c.restore();
    });
  }

  /* ---------- الأعمدة ---------- */
  function drawColumns(c, v, list) {
    if (!list) return;
    list.forEach(function (col) {
      fillPoly(c, v, col.poly, '#c0392b', 0.95);
      strokePoly(c, v, col.poly, '#7d1f14', 0.8);
    });
  }

  /* ---------- النوافذ ---------- */
  function drawWindows(c, v, list) {
    if (!list) return;
    list.forEach(function (w) {
      var u = G.norm(G.sub(w.b, w.a)), n = G.perpLeft(u), t = 0.09;
      line(c, v, G.add(w.a, G.mul(n, -t)), G.add(w.b, G.mul(n, -t)), '#ffffff', 3.4);
      line(c, v, G.add(w.a, G.mul(n, -t)), G.add(w.b, G.mul(n, -t)), '#2f6fb0', 1.1);
      line(c, v, G.add(w.a, G.mul(n, t)), G.add(w.b, G.mul(n, t)), '#2f6fb0', 1.1);
    });
  }

  /* ---------- الدرج ---------- */
  function drawStair(c, v, st) {
    if (!st) return;
    st.flights.forEach(function (f) { strokePoly(c, v, f, '#4a5560', 1.2); });
    st.steps.forEach(function (l) { line(c, v, l[0], l[1], '#4a5560', 1); });
    if (st.elev) {
      fillPoly(c, v, st.elev, '#dfe6ec');
      strokePoly(c, v, st.elev, '#4a5560', 1.4);
      var b = G.bbox(st.elev);
      line(c, v, { x: b.minX, y: b.minY }, { x: b.maxX, y: b.maxY }, '#4a5560', 1);
      line(c, v, { x: b.minX, y: b.maxY }, { x: b.maxX, y: b.minY }, '#4a5560', 1);
      text(c, v, G.centroid(st.elev), 'مصعد', { size: 9, halo: 3, bold: true });
    }
  }

  /* ---------- باب ---------- */
  function door(c, v, d, inward) {
    if (!d || !d.a || !d.b) return;
    var w = G.dist(d.a, d.b);
    if (w < 0.3) return;
    line(c, v, d.a, d.b, '#fff', 3.2);
    line(c, v, d.a, d.b, THEME.door, 1.2);
    var u = G.norm(G.sub(d.b, d.a)), n = G.perpLeft(u);
    var tip = G.add(d.a, G.mul(n, w * (inward === -1 ? -1 : 1)));
    line(c, v, d.a, tip, THEME.door, 0.8, [2, 2]);
  }

  /* ============================================================
     الرسم الرئيسي
     ============================================================ */
  function render(c, v, S, opts) {
    opts = opts || {};
    var L = S.layers || {};
    var cw = v.canvas.width / v.dpr(), ch = v.canvas.height / v.dpr();
    c.save(); c.setTransform(v.dpr(), 0, 0, v.dpr(), 0, 0);
    c.fillStyle = THEME.bg; c.fillRect(0, 0, cw, ch);
    drawGrid(c, v);

    /* القطع المجاورة (عند تقسيم الأرض) تُرسم أولًا بخفوت */
    if (S.lots && S.lots.length > 1) {
      if (S.parentPlot) strokePoly(c, v, S.parentPlot, '#7d1f14', 3, [14, 6]);
      (S.cuts || []).forEach(function (ln) {
        var a = G.clipHalfPlane([ln[0], ln[1], ln[1], ln[0]], ln[0], { x: 1, y: 0 });
        line(c, v, ln[0], ln[1], '#b02a2a', 1.4, [7, 5]);
      });
      S.lots.forEach(function (lt, i) {
        if (i === S.activeLot) return;
        fillPoly(c, v, lt.plotCut || lt.plot, '#ffffff', 0.7);
        strokePoly(c, v, lt.plotCut || lt.plot, '#b02a2a', 1.8);
        if (lt.envelope) strokePoly(c, v, lt.envelope, '#2f6fb0', 1, [7, 4]);
        var pp = lt.proposals && lt.proposals[lt.chosen || 0];
        if (pp) {
          (pp.corridors || []).forEach(function (cr) { fillPoly(c, v, cr.poly, '#ece7dc', 0.8); });
          if (pp.court) fillPoly(c, v, pp.court.poly, '#cfe6ef', 0.8);
          (pp.rooms || []).forEach(function (r) {
            fillPoly(c, v, r.poly, r.color || '#ddd', 0.34);
            strokePoly(c, v, r.poly, '#8f979f', 0.8);
          });
          (pp.wcs || []).forEach(function (w) { fillPoly(c, v, w.poly, w.color || '#8fb8c9', 0.3); });
          if (pp.mass) strokePoly(c, v, pp.mass, '#2b3440', 1.6);
        }
        (lt.parkingResult ? lt.parkingResult.stalls : []).forEach(function (st) {
          fillPoly(c, v, st.poly, '#eef2f5', 0.8); strokePoly(c, v, st.poly, '#8d97a1', 0.8);
        });
        var cen = G.centroid(lt.plot);
        text(c, v, cen, 'قطعة ' + lt.lotIndex, { size: 13, bold: true, halo: 5, color: '#8a8272' });
        text(c, v, { x: cen.x, y: cen.y - 1.3 }, lt.lotArea.toFixed(1) + ' م²',
          { size: 10.5, halo: 4, color: '#8a8272' });
      });
    }

    /* الشوارع والجيران */
    if (S.plot && L.context !== false) {
      var eds = G.edges(S.plot);
      eds.forEach(function (e, i) {
        var def = (S.edgeDefs || [])[i] || {};
        var out = { x: -e.inward.x, y: -e.inward.y };
        if (def.type === 'street') {
          var d = Math.min(def.streetWidth || 10, 14);
          var band = [e.a, e.b, G.add(e.b, G.mul(out, d)), G.add(e.a, G.mul(out, d))];
          fillPoly(c, v, band, THEME.street, 0.75);
          hatch(c, v, band, '#b9b2a2', 10, Math.PI / 4);
          strokePoly(c, v, band, '#a89f8c', 1, [6, 4]);
          text(c, v, G.add(e.mid, G.mul(out, Math.min(d, 6) / 2)),
            (def.name || 'شارع') + ' عرض ' + (def.streetWidth || 0).toFixed(1) + ' م',
            { size: 13, bold: true, halo: 5, color: '#5d5343', angle: labelAngle(e) });
        } else {
          var t = G.add(e.mid, G.mul(out, 1.1));
          text(c, v, t, def.name || 'جار', { size: 12, bold: true, halo: 4, color: '#6b6355', angle: labelAngle(e) });
          for (var k = 0; k <= Math.floor(e.length); k += 1.5) {
            var p1 = G.add(e.a, G.mul(e.dir, k)), p2 = G.add(p1, G.mul(out, 0.55));
            line(c, v, p1, p2, '#a89f8c', 1);
          }
        }
      });
    }

    /* الرصيف */
    if (S.parking && S.parking.walks && L.context !== false) {
      S.parking.walks.forEach(function (w) {
        if (!w.poly) return;
        fillPoly(c, v, w.poly, '#e6e2d6', 0.95);
        strokePoly(c, v, w.poly, '#9a917f', 1.1);
        var b2 = G.bbox(w.poly);
        if (Math.min(b2.w, b2.h) * v.scale > 14) {
          fitLabel(c, v, w.poly, 'رصيف ' + w.width.toFixed(2) + ' م', null, '#6b6355');
        }
      });
    }

    /* الأرض (مع تقويس الركن عند التقاء شارعين) */
    if (S.plot) {
      var outline = S.plotCut || S.plot;
      fillPoly(c, v, outline, '#ffffff', 0.85);
      strokePoly(c, v, outline, THEME.plot, 2.4);
      if (S.corners && S.corners.length) {
        S.corners.forEach(function (cn) {
          line(c, v, cn.center, cn.arc[0], '#b02a2a', 0.9, [4, 3]);
          line(c, v, cn.center, cn.arc[cn.arc.length - 1], '#b02a2a', 0.9, [4, 3]);
          var mid = cn.arc[Math.floor(cn.arc.length / 2)];
          var lp = { x: (cn.center.x + mid.x) / 2, y: (cn.center.y + mid.y) / 2 };
          text(c, v, lp, 'نق ' + cn.radius.toFixed(2), { size: 10, bold: true, halo: 4, color: '#b02a2a' });
        });
      }
    }

    /* السور وباب الكراج */
    if (S.fence && S.plot && L.context !== false) {
      var fEds = G.edges(S.plotCut || S.plot);
      var gateEdge = -1, gw = S.fence.gate;
      (S.edgeDefs || []).forEach(function (d, i) { if (d.type === 'street' && gateEdge < 0) gateEdge = i; });
      fEds.forEach(function (e, i) {
        var inn = G.mul(e.inward, R.DEF.fence.thick);
        if (i !== gateEdge || e.length < gw + 3) {
          var band2 = [e.a, e.b, G.add(e.b, inn), G.add(e.a, inn)];
          fillPoly(c, v, band2, '#8d7f6a', 0.85);
          strokePoly(c, v, band2, '#6b6152', 0.9);
          return;
        }
        /* فتحة باب الكراج + باب مشاة */
        var t1 = e.length * 0.5 - gw / 2, t2 = t1 + gw;
        var pg0 = Math.max(0.6, t1 - 2.2), pg1 = pg0 + R.DEF.fence.pedGate;
        [[0, pg0], [pg1, t1], [t2, e.length]].forEach(function (seg) {
          if (seg[1] - seg[0] < 0.05) return;
          var a2 = G.add(e.a, G.mul(e.dir, seg[0])), b2 = G.add(e.a, G.mul(e.dir, seg[1]));
          var band3 = [a2, b2, G.add(b2, inn), G.add(a2, inn)];
          fillPoly(c, v, band3, '#8d7f6a', 0.85);
          strokePoly(c, v, band3, '#6b6152', 0.9);
        });
        var ga = G.add(e.a, G.mul(e.dir, t1)), gb = G.add(e.a, G.mul(e.dir, t2));
        line(c, v, ga, gb, '#b4802e', 3.2, [10, 5]);
        text(c, v, G.add(G.mul(G.add(ga, gb), 0.5), G.mul(e.inward, 1.1)),
          'باب كراج ' + gw.toFixed(2) + ' م', { size: 10, bold: true, halo: 4, color: '#8d6220' });
        var pa = G.add(e.a, G.mul(e.dir, pg0)), pb = G.add(e.a, G.mul(e.dir, pg1));
        line(c, v, pa, pb, '#3a7d54', 2.6, [6, 4]);
      });
    }

    /* الملحق الأرضي الملاصق */
    if (S.annex && L.floor !== false) {
      fillPoly(c, v, S.annex.poly, '#d9c9a8', 0.75);
      strokePoly(c, v, S.annex.poly, '#8d7f6a', 1.8);
      fitLabel(c, v, S.annex.poly, 'ملحق أرضي ' + S.annex.ratio + '%',
        S.annex.w + '×' + S.annex.d + ' = ' + S.annex.area + ' م²', '#6b6152');
    }

    var pr = S.proposal;

    /* الأفنية الخارجية */
    if (pr && pr.yards && L.yards !== false) {
      pr.yards.forEach(function (y) { fillPoly(c, v, y.poly, THEME.yard, 0.8); });
    }

    /* حدّ الارتداد */
    if (S.envelope && L.setback !== false) {
      strokePoly(c, v, S.envelope, THEME.setback, 1.8, [9, 5]);
    }
    if (S.projection && L.projection !== false) {
      strokePoly(c, v, S.projection, THEME.projection, 1.4, [10, 3, 2, 3]);
    }

    /* المواقف */
    if (S.parking && L.parking !== false) {
      S.parking.byEdge.forEach(function (be) {
        if (be.strip && be.count) fillPoly(c, v, be.strip, '#f4f7fa', 0.55);
      });
      S.parking.stalls.forEach(function (st) {
        fillPoly(c, v, st.poly, THEME.parking, 0.95);
        strokePoly(c, v, st.poly, THEME.parkingLine, 1.1);
        car(c, v, st.poly);
        var bb = G.bbox(st.poly);
        if (v.scale > 6) {
          var cen = G.centroid(st.poly);
          text(c, v, { x: cen.x, y: cen.y }, String(st.index), { size: 10, bold: true, color: '#41505e', halo: 3 });
          if (v.scale > 11) {
            text(c, v, { x: cen.x, y: cen.y - Math.min(bb.w, bb.h) * 0.34 },
              R.DEF.stallW.toFixed(2) + '×' + R.DEF.stallL.toFixed(2),
              { size: 8.5, color: '#5b6b7a', halo: 3 });
          }
        }
      });
      /* البعد المتبقي بين آخر صف مواقف وحد المبنى */
      if (S.parking.byEdge && v.scale > 6) {
        S.parking.byEdge.forEach(function (be) {
          if (!be.count || !be.strip) return;
          var ed = G.edges(S.plot)[be.edge];
          var far = 0;
          be.stalls.forEach(function (st) {
            st.poly.forEach(function (q) {
              far = Math.max(far, G.dot(G.sub(q, ed.a), ed.inward));
            });
          });
          var gap = be.setback - far;
          if (gap > 0.15) {
            var m0 = G.add(ed.mid, G.mul(ed.inward, far));
            var m1 = G.add(ed.mid, G.mul(ed.inward, be.setback));
            dimension(c, v, m0, m1, 0, gap.toFixed(2) + ' م', '#2f6fb0');
          }
        });
      }
    }

    /* الدور */
    if (pr && L.floor !== false) {
      if (pr.court) {
        fillPoly(c, v, pr.court.poly, THEME.court, 0.95);
        hatch(c, v, pr.court.poly, THEME.courtHatch, 9, -Math.PI / 4);
        strokePoly(c, v, pr.court.poly, '#5f8ea0', 1.2);
      }
      pr.terraces.forEach(function (t) { fillPoly(c, v, t.poly, '#eef1e8', 0.9); strokePoly(c, v, t.poly, '#b8bfa8', 1, [4, 3]); });
      pr.corridors.forEach(function (cr) { fillPoly(c, v, cr.poly, THEME.corridor, 0.95); });
      pr.rooms.forEach(function (r) {
        fillPoly(c, v, r.poly, r.color || '#ddd', r.core ? 0.55 : 0.42);
        if (r.open && r.openEdge) {
          /* فراغ مفتوح على الممر: نرسم كل الأضلاع عدا الضلع المشترك */
          var om = { x: (r.openEdge.a.x + r.openEdge.b.x) / 2, y: (r.openEdge.a.y + r.openEdge.b.y) / 2 };
          for (var i = 0; i < r.poly.length; i++) {
            var a = r.poly[i], b = r.poly[(i + 1) % r.poly.length];
            var m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
            if (G.dist(m, om) < 0.35) continue;
            line(c, v, a, b, '#6c7680', 1.1);
          }
        } else {
          strokePoly(c, v, r.poly, '#6c7680', 1.1);
        }
      });
      pr.wcs.forEach(function (wc) {
        fillPoly(c, v, wc.poly, wc.color || '#8fb8c9', wc.kind === 'dress' ? 0.30 : 0.38);
        strokePoly(c, v, wc.poly, '#6c7680', 1);
      });
      if (L.furniture !== false) {
        pr.wcs.forEach(function (wc) { drawFurniture(c, v, wc.fixtures); });
        drawFurniture(c, v, pr.furniture);
      }
      pr.wcs.forEach(function (wc) { if (L.doors !== false) door(c, v, wc.door); });
      pr.corridors.forEach(function (cr) { strokePoly(c, v, cr.poly, '#b9b0a0', 1, [5, 4]); });
      drawStair(c, v, pr.stair);
      if (L.doors !== false) pr.rooms.forEach(function (r) { if (!r.core) door(c, v, r.door); });
      if (L.windows !== false) drawWindows(c, v, pr.windows);
      /* المداخل */
      if (S.entries && L.context !== false) {
        S.entries.forEach(function (en) {
          var u = { x: -en.dir.y, y: en.dir.x };
          var a = G.add(en.at, G.mul(u, -en.width / 2)), b = G.add(en.at, G.mul(u, en.width / 2));
          line(c, v, a, b, en.color, 4.2);
          var tip = G.add(en.at, G.mul(en.dir, 1.8));
          line(c, v, en.at, tip, en.color, 2.2);
          var tp = v.w2s(tip), sp = v.w2s(en.at);
          var dx = tp.x - sp.x, dy = tp.y - sp.y, L2 = Math.hypot(dx, dy) || 1;
          c.save(); c.beginPath(); c.moveTo(tp.x, tp.y);
          c.lineTo(tp.x - dx / L2 * 9 - dy / L2 * 5.5, tp.y - dy / L2 * 9 + dx / L2 * 5.5);
          c.lineTo(tp.x - dx / L2 * 9 + dy / L2 * 5.5, tp.y - dy / L2 * 9 - dx / L2 * 5.5);
          c.closePath(); c.fillStyle = en.color; c.fill(); c.restore();
          text(c, v, G.add(en.at, G.mul(en.dir, -1.3)), en.name, { size: 10, bold: true, halo: 4, color: en.color });
        });
      }

      /* الجدران الخارجية */
      if (pr.mass && L.walls !== false) {
        var th = S.wallThickness || 0.20;
        var inner = G.offsetUniform(pr.mass, th);
        c.save();
        path(c, v, pr.mass);
        if (inner) { var ip = inner.slice().reverse(); var q0 = v.w2s(ip[0]); c.moveTo(q0.x, q0.y); for (var i2 = 1; i2 < ip.length; i2++) { var q = v.w2s(ip[i2]); c.lineTo(q.x, q.y); } c.closePath(); }
        c.fillStyle = THEME.wall; c.fill('evenodd'); c.restore();
        strokePoly(c, v, pr.mass, '#0f1620', 1.6);
      }
      if (L.columns !== false) drawColumns(c, v, pr.columns);
      /* تمييز الجدار الصامت */
      if (S.blindLines && S.blindLines.length && pr.mass) {
        G.edges(pr.mass).forEach(function (me) {
          S.blindLines.forEach(function (bl) {
            var dd = Math.abs((me.mid.x - bl.p.x) * bl.n.x + (me.mid.y - bl.p.y) * bl.n.y);
            if (dd < 0.45) {
              line(c, v, me.a, me.b, '#b02a2a', 3.4);
              text(c, v, G.add(me.mid, G.mul(me.inward, 0.9)), 'جدار صامت',
                { size: 9.5, bold: true, halo: 4, color: '#b02a2a', angle: labelAngle(me) });
            }
          });
        });
      }

      /* بطاقة الوحدة ومساحتها */
      if (L.labels !== false && pr.units && pr.units.length > 1) {
        pr.units.forEach(function (u, ui) {
          if (!u.at) return;
          var p = v.w2s(u.at);
          c.save();
          c.font = '700 12px "Tajawal",Arial'; c.textAlign = 'center'; c.direction = 'rtl';
          var txt = u.label + ' — ' + u.area.toFixed(1) + ' م²';
          var tw = c.measureText(txt).width + 16;
          c.fillStyle = 'rgba(255,255,255,0.92)'; c.strokeStyle = '#b4802e'; c.lineWidth = 1.4;
          if (c.roundRect) { c.beginPath(); c.roundRect(p.x - tw / 2, p.y - 12, tw, 22, 6); c.fill(); c.stroke(); }
          else { c.fillRect(p.x - tw / 2, p.y - 12, tw, 22); c.strokeRect(p.x - tw / 2, p.y - 12, tw, 22); }
          c.fillStyle = '#8d6220'; c.fillText(txt, p.x, p.y + 3);
          c.restore();
        });
      }

      /* المسميات */
      if (L.labels !== false) {
        pr.rooms.forEach(function (r) {
          fitLabel(c, v, r.poly, r.name, r.area.toFixed(1) + ' م²  ' + r.w + '×' + r.d);
          if (r.issues && r.issues.length) {
            var cen = G.centroid(r.poly);
            text(c, v, { x: cen.x, y: cen.y + 1.0 }, '⚠', { size: 13, color: '#b02a2a', halo: 3 });
          }
        });
        pr.wcs.forEach(function (wc) { fitLabel(c, v, wc.poly, 'د.مياه', null, '#2f5a6b'); });
        if (pr.court) fitLabel(c, v, pr.court.poly, pr.court.type,
          pr.court.w + '×' + pr.court.h + ' = ' + pr.court.area + ' م²', '#2f5a6b');
        pr.corridors.forEach(function (cr) {
          var cb = G.bbox(cr.poly);
          if (cr.area > 5 && Math.min(cb.w, cb.h) * v.scale > 15)
            fitLabel(c, v, cr.poly, 'ممر ' + cr.width + ' م', null, '#7a7264');
        });
      }
    }

    /* الأبعاد والارتدادات */
    if (S.plot && L.dims !== false) {
      var eds2 = G.edges(S.plot), off = 2.2;
      eds2.forEach(function (e, i) {
        dimension(c, v, e.a, e.b, -off, e.length.toFixed(2) + ' م', THEME.plot);
        var sb = (S.setbacks || [])[i];
        if (sb !== undefined && S.envelope) {
          var a = G.add(e.mid, G.mul(e.inward, 0)), b = G.add(e.mid, G.mul(e.inward, sb));
          line(c, v, a, b, THEME.setback, 1.3);
          text(c, v, G.add(e.mid, G.mul(e.inward, sb / 2)), 'ارتداد ' + sb.toFixed(2),
            { size: 10, bold: true, halo: 4, color: THEME.setback, angle: labelAngle(e) });
        }
      });
      if (pr && pr.mass) {
        var mb = G.edges(pr.mass);
        mb.forEach(function (e) {
          if (e.length > 3) dimension(c, v, e.a, e.b, -0.9, e.length.toFixed(2), '#3a6b4a');
        });
      }
    }
    c.restore();

    if (S.lots && S.lots.length > 1 && S.plot) {
      var lc = G.centroid(S.plot);
      var act = S.lots[S.activeLot];
      text(c, v, { x: lc.x, y: G.bbox(S.plot).maxY + 1.4 },
        'قطعة ' + (act ? act.lotIndex : 1) + ' — ' + (act ? act.lotArea.toFixed(1) : '') + ' م² (النشطة)',
        { size: 12, bold: true, halo: 5, color: '#b4802e' });
    }

    /* عناصر ثابتة على الشاشة */
    drawOverlay(c, v, S, cw, ch);
  }

  function labelAngle(e) {
    var a = Math.atan2(-e.dir.y, e.dir.x);
    if (a > Math.PI / 2 || a < -Math.PI / 2) a += Math.PI;
    return a;
  }

  function drawOverlay(c, v, S, cw, ch) {
    S = S || {};
    c.save(); c.setTransform(v.dpr(), 0, 0, v.dpr(), 0, 0);
    /* سهم الشمال */
    var nx = 46, ny = 50;
    c.save(); c.translate(nx, ny);
    c.beginPath(); c.moveTo(0, -24); c.lineTo(8, 12); c.lineTo(0, 5); c.lineTo(-8, 12); c.closePath();
    c.fillStyle = '#2b3440'; c.fill();
    c.font = '700 12px Tajawal,Arial'; c.textAlign = 'center'; c.fillText('N', 0, 28);
    c.restore();

    /* بطاقة الوحدة (وحدة واحدة) */
    if (S.proposal && S.proposal.units && S.proposal.units.length === 1 && (S.layers || {}).labels !== false) {
      var u1 = S.proposal.units[0];
      c.save();
      c.font = '700 12.5px "Tajawal",Arial'; c.direction = 'rtl'; c.textAlign = 'right';
      var txt1 = u1.label + ' — ' + u1.area.toFixed(1) + ' م²';
      var tw1 = c.measureText(txt1).width + 20, bx1 = 22, by1 = ch - 74;
      c.fillStyle = 'rgba(255,255,255,0.94)'; c.strokeStyle = '#b4802e'; c.lineWidth = 1.4;
      if (c.roundRect) { c.beginPath(); c.roundRect(bx1, by1, tw1, 26, 7); c.fill(); c.stroke(); }
      else { c.fillRect(bx1, by1, tw1, 26); c.strokeRect(bx1, by1, tw1, 26); }
      c.fillStyle = '#8d6220'; c.fillText(txt1, bx1 + tw1 - 10, by1 + 18);
      c.restore();
    }

    /* مقياس الرسم */
    var target = 100, meters = target / v.scale;
    var nice = [0.5, 1, 2, 5, 10, 20, 25, 50, 100].reduce(function (a, b) {
      return Math.abs(b - meters) < Math.abs(a - meters) ? b : a;
    });
    var px = nice * v.scale, bx = 24, by = ch - 34;
    c.fillStyle = 'rgba(255,255,255,0.85)'; c.fillRect(bx - 8, by - 20, px + 70, 34);
    c.strokeStyle = '#2b3440'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(bx, by); c.lineTo(bx + px, by); c.stroke();
    c.beginPath(); c.moveTo(bx, by - 5); c.lineTo(bx, by + 5); c.moveTo(bx + px, by - 5); c.lineTo(bx + px, by + 5); c.stroke();
    c.fillStyle = '#2b3440'; c.font = '600 12px Tajawal,Arial'; c.textAlign = 'left';
    c.fillText(nice + ' م', bx + px + 8, by + 4);
    c.font = '11px Tajawal,Arial';
    c.fillText('شبكة ' + v.grid + ' م', bx, by - 8);
    c.restore();
  }

  /* ---------- تصدير صورة ---------- */
  function exportPNG(S, wpx, hpx, titleLines) {
    var cv = document.createElement('canvas');
    cv.width = wpx; cv.height = hpx;
    var c = cv.getContext('2d');
    var v = new View(cv); v._dpr = 1;
    v.grid = S.gridSize || 1; v.showGrid = true;
    var all = (S.plot || []).slice();
    v.fit(all, 110);
    render(c, v, S, { export: true });
    /* كتلة العنوان */
    c.save();
    var bh = 88, bw = 330, x = 18, y = hpx - bh - 18;
    c.fillStyle = 'rgba(255,255,255,0.95)'; c.strokeStyle = '#2b3440'; c.lineWidth = 2;
    c.fillRect(x, y, bw, bh); c.strokeRect(x, y, bw, bh);
    c.direction = 'rtl'; c.textAlign = 'right'; c.fillStyle = '#1d2733';
    c.font = '700 15px Tajawal,Arial';
    c.fillText(titleLines[0] || 'مخطط الفكرة المبدئية', x + bw - 12, y + 24);
    c.font = '12px Tajawal,Arial';
    (titleLines.slice(1) || []).forEach(function (t, i) { c.fillText(t, x + bw - 12, y + 44 + i * 17); });
    c.restore();
    return cv;
  }

  global.Draw = { View: View, render: render, THEME: THEME, exportPNG: exportPNG, fillPoly: fillPoly, strokePoly: strokePoly, text: text, dimension: dimension };
})(typeof window !== 'undefined' ? window : globalThis);
