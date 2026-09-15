/* ============================================================
   geom.js — محرك الهندسة الرياضية (مضلعات، إزاحات، قص، مساحات)
   جميع الوحدات بالمتر. النقطة = {x, y}
   ============================================================ */
(function (global) {
  'use strict';

  var EPS = 1e-7;

  /* ---------- أساسيات ---------- */
  function pt(x, y) { return { x: x, y: y }; }
  function add(a, b) { return { x: a.x + b.x, y: a.y + b.y }; }
  function sub(a, b) { return { x: a.x - b.x, y: a.y - b.y }; }
  function mul(a, k) { return { x: a.x * k, y: a.y * k }; }
  function dot(a, b) { return a.x * b.x + a.y * b.y; }
  function cross(a, b) { return a.x * b.y - a.y * b.x; }
  function len(a) { return Math.hypot(a.x, a.y); }
  function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }
  function norm(a) { var l = len(a); return l < EPS ? { x: 0, y: 0 } : { x: a.x / l, y: a.y / l }; }
  function perpLeft(a) { return { x: -a.y, y: a.x }; }
  function rot(p, ang, o) {
    o = o || { x: 0, y: 0 };
    var c = Math.cos(ang), s = Math.sin(ang), dx = p.x - o.x, dy = p.y - o.y;
    return { x: o.x + dx * c - dy * s, y: o.y + dx * s + dy * c };
  }
  function round2(v) { return Math.round(v * 100) / 100; }

  /* ---------- مساحة / اتجاه ---------- */
  function signedArea(poly) {
    var s = 0;
    for (var i = 0; i < poly.length; i++) {
      var a = poly[i], b = poly[(i + 1) % poly.length];
      s += a.x * b.y - b.x * a.y;
    }
    return s / 2;
  }
  function area(poly) { return Math.abs(signedArea(poly)); }
  function isCCW(poly) { return signedArea(poly) > 0; }
  function ensureCCW(poly) { return signedArea(poly) < 0 ? poly.slice().reverse() : poly.slice(); }

  function centroid(poly) {
    var a = signedArea(poly);
    if (Math.abs(a) < EPS) return bboxCenter(poly);
    var cx = 0, cy = 0;
    for (var i = 0; i < poly.length; i++) {
      var p = poly[i], q = poly[(i + 1) % poly.length];
      var f = p.x * q.y - q.x * p.y;
      cx += (p.x + q.x) * f; cy += (p.y + q.y) * f;
    }
    return { x: cx / (6 * a), y: cy / (6 * a) };
  }

  function bbox(poly) {
    var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    poly.forEach(function (p) {
      if (p.x < minX) minX = p.x; if (p.y < minY) minY = p.y;
      if (p.x > maxX) maxX = p.x; if (p.y > maxY) maxY = p.y;
    });
    return { minX: minX, minY: minY, maxX: maxX, maxY: maxY, w: maxX - minX, h: maxY - minY };
  }
  function bboxCenter(poly) { var b = bbox(poly); return { x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2 }; }

  function perimeter(poly) {
    var s = 0;
    for (var i = 0; i < poly.length; i++) s += dist(poly[i], poly[(i + 1) % poly.length]);
    return s;
  }

  /* ---------- أضلاع ---------- */
  function edges(poly) {
    var out = [], p = ensureCCW(poly);
    for (var i = 0; i < p.length; i++) {
      var a = p[i], b = p[(i + 1) % p.length];
      var d = sub(b, a), l = len(d), u = norm(d);
      out.push({
        index: i, a: a, b: b, dir: u, length: l,
        mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
        inward: perpLeft(u),          // للمضلع بعكس عقارب الساعة الداخل على اليسار
        angle: Math.atan2(d.y, d.x)
      });
    }
    return out;
  }

  /* ---------- تنظيف ---------- */
  function clean(poly, tol) {
    tol = tol || 1e-4;
    var out = [];
    for (var i = 0; i < poly.length; i++) {
      var p = poly[i];
      if (!out.length || dist(out[out.length - 1], p) > tol) out.push(p);
    }
    while (out.length > 1 && dist(out[0], out[out.length - 1]) <= tol) out.pop();
    // إزالة النقاط شبه المستقيمة
    var res = [];
    for (var j = 0; j < out.length; j++) {
      var a = out[(j - 1 + out.length) % out.length], b = out[j], c = out[(j + 1) % out.length];
      var v1 = norm(sub(b, a)), v2 = norm(sub(c, b));
      if (Math.abs(cross(v1, v2)) > 1e-6 || dot(v1, v2) < 0) res.push(b);
    }
    return res.length >= 3 ? res : out;
  }

  /* ---------- تقاطع مستقيمين (نقطة + اتجاه) ---------- */
  function lineIntersect(p, dp, q, dq) {
    var den = cross(dp, dq);
    if (Math.abs(den) < 1e-12) return null;      // متوازيان
    var t = cross(sub(q, p), dq) / den;
    return { x: p.x + dp.x * t, y: p.y + dp.y * t };
  }

  /* ---------- إزاحة المضلع للداخل بقيمة مختلفة لكل ضلع ----------
     offsets[i] = ارتداد الضلع رقم i (من poly[i] إلى poly[i+1])          */
  function offsetPerEdge(poly, offsets) {
    var p = ensureCCW(poly), n = p.length, lines = [];
    for (var i = 0; i < n; i++) {
      var a = p[i], b = p[(i + 1) % n];
      var u = norm(sub(b, a)), nin = perpLeft(u);
      var off = offsets[i] || 0;
      lines.push({ p: add(a, mul(nin, off)), d: u });
    }
    var out = [];
    for (var j = 0; j < n; j++) {
      var prev = lines[(j - 1 + n) % n], cur = lines[j];
      var ip = lineIntersect(prev.p, prev.d, cur.p, cur.d);
      if (!ip) ip = cur.p;                       // ضلعان متوازيان
      out.push(ip);
    }
    out = clean(out);
    if (out.length < 3 || signedArea(out) <= 0) return null;   // انقلب المضلع
    return out;
  }

  function offsetUniform(poly, d) {
    return offsetPerEdge(poly, poly.map(function () { return d; }));
  }

  /* ---------- قص بنصف مستوٍ: يبقي ما تحقق فيه dot(x-p, nrm) >= 0 ---------- */
  function clipHalfPlane(poly, p, nrm) {
    if (!poly || poly.length < 3) return null;
    var out = [], n = poly.length;
    function side(v) { return (v.x - p.x) * nrm.x + (v.y - p.y) * nrm.y; }
    for (var i = 0; i < n; i++) {
      var cur = poly[i], nxt = poly[(i + 1) % n];
      var sc = side(cur), sn = side(nxt);
      if (sc >= -EPS) out.push(cur);
      if ((sc > EPS && sn < -EPS) || (sc < -EPS && sn > EPS)) {
        var t = sc / (sc - sn);
        out.push({ x: cur.x + (nxt.x - cur.x) * t, y: cur.y + (nxt.y - cur.y) * t });
      }
    }
    out = clean(out);
    return out.length >= 3 && area(out) > 1e-6 ? out : null;
  }

  /* ---------- مستطيل ---------- */
  function rect(x, y, w, h) {
    return [pt(x, y), pt(x + w, y), pt(x + w, y + h), pt(x, y + h)];
  }
  function rectFrom(b) { return rect(b.minX, b.minY, b.w, b.h); }

  /* ---------- قص مضلع بمستطيل محاذٍ للمحاور (المستطيل محدّب) ---------- */
  function clipToRect(poly, x0, y0, x1, y1) {
    var r = poly;
    r = clipHalfPlane(r, pt(x0, y0), pt(1, 0)); if (!r) return null;
    r = clipHalfPlane(r, pt(x1, y0), pt(-1, 0)); if (!r) return null;
    r = clipHalfPlane(r, pt(x0, y0), pt(0, 1)); if (!r) return null;
    r = clipHalfPlane(r, pt(x0, y1), pt(0, -1)); if (!r) return null;
    return r;
  }

  /* ---------- قص مضلع بمضلع محدّب ---------- */
  function clipToConvex(poly, convex) {
    var c = ensureCCW(convex), res = poly;
    for (var i = 0; i < c.length && res; i++) {
      var a = c[i], b = c[(i + 1) % c.length];
      var nin = perpLeft(norm(sub(b, a)));
      res = clipHalfPlane(res, a, nin);
    }
    return res;
  }

  /* ---------- هل المضلع محدّب ---------- */
  function isConvex(poly) {
    var p = ensureCCW(poly), n = p.length;
    for (var i = 0; i < n; i++) {
      var a = p[i], b = p[(i + 1) % n], c = p[(i + 2) % n];
      if (cross(sub(b, a), sub(c, b)) < -1e-6) return false;
    }
    return true;
  }

  /* ---------- نقطة داخل مضلع ---------- */
  function pointInPoly(p, poly) {
    var inside = false;
    for (var i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      var a = poly[i], b = poly[j];
      if (((a.y > p.y) !== (b.y > p.y)) &&
        (p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x)) inside = !inside;
    }
    return inside;
  }

  /* ---------- مسافة من نقطة لقطعة / لمحيط مضلع ---------- */
  function distToSeg(p, a, b) {
    var ab = sub(b, a), t = len(ab) < EPS ? 0 : dot(sub(p, a), ab) / dot(ab, ab);
    t = Math.max(0, Math.min(1, t));
    return dist(p, add(a, mul(ab, t)));
  }
  function distToBoundary(p, poly) {
    var m = Infinity;
    for (var i = 0; i < poly.length; i++) {
      m = Math.min(m, distToSeg(p, poly[i], poly[(i + 1) % poly.length]));
    }
    return m;
  }

  /* ---------- طول الجزء من ضلع الغرفة الملامس لمحيط معين (للتهوية) ---------- */
  function touchLength(roomPoly, boundaryPoly, tol) {
    tol = tol || 0.08;
    var total = 0;
    for (var i = 0; i < roomPoly.length; i++) {
      var a = roomPoly[i], b = roomPoly[(i + 1) % roomPoly.length];
      var L = dist(a, b);
      if (L < 0.2) continue;
      var steps = Math.max(2, Math.ceil(L / 0.25)), onCount = 0;
      for (var s = 0; s <= steps; s++) {
        var q = { x: a.x + (b.x - a.x) * s / steps, y: a.y + (b.y - a.y) * s / steps };
        if (distToBoundary(q, boundaryPoly) <= tol) onCount++;
      }
      total += L * (onCount / (steps + 1));
    }
    return total;
  }

  /* ---------- الاتجاه الغالب لأطول ضلع ---------- */
  function dominantAngle(poly) {
    var e = edges(poly), best = e[0];
    e.forEach(function (x) { if (x.length > best.length) best = x; });
    var a = best.angle;
    while (a > Math.PI / 4) a -= Math.PI / 2;
    while (a < -Math.PI / 4) a += Math.PI / 2;
    return a;
  }

  /* ---------- تحويل إطار محلي (دوران حول نقطة) ---------- */
  function makeFrame(originPt, angle) {
    return {
      origin: originPt, angle: angle,
      toLocal: function (p) { return rot(p, -angle, originPt); },
      toWorld: function (p) { return rot(p, angle, originPt); },
      polyToLocal: function (pl) { var f = this; return pl.map(function (p) { return f.toLocal(p); }); },
      polyToWorld: function (pl) { var f = this; return pl.map(function (p) { return f.toWorld(p); }); }
    };
  }

  /* ---------- تقويس الأركان بنصف قطر (fillet) ----------
     radii[i] = نصف القطر عند الرأس رقم i (0 = بلا تقويس)
     يعيد المضلع بعد استبدال الركن بقوس، مع تفاصيل كل ركن مقوّس    */
  function filletCorners(poly, radii, segs) {
    var p = ensureCCW(poly), n = p.length, out = [], info = [];
    segs = segs || 12;
    for (var i = 0; i < n; i++) {
      var prev = p[(i - 1 + n) % n], cur = p[i], next = p[(i + 1) % n];
      var R = radii[i] || 0;
      var v1 = norm(sub(prev, cur)), v2 = norm(sub(next, cur));
      var cosA = Math.max(-1, Math.min(1, dot(v1, v2)));
      var ang = Math.acos(cosA);
      if (R <= 0 || ang < 0.15 || ang > Math.PI - 0.15) { out.push(cur); continue; }
      var t = R / Math.tan(ang / 2);
      var maxT = Math.min(dist(cur, prev), dist(cur, next)) * 0.45;
      if (t > maxT) { t = maxT; R = t * Math.tan(ang / 2); }
      var T1 = add(cur, mul(v1, t)), T2 = add(cur, mul(v2, t));
      var bis = norm(add(v1, v2));
      var C = add(cur, mul(bis, R / Math.sin(ang / 2)));
      var a1 = Math.atan2(T1.y - C.y, T1.x - C.x), a2 = Math.atan2(T2.y - C.y, T2.x - C.x);
      var dA = a2 - a1;
      while (dA > Math.PI) dA -= 2 * Math.PI;
      while (dA < -Math.PI) dA += 2 * Math.PI;
      var arc = [];
      for (var k = 0; k <= segs; k++) {
        var a = a1 + dA * k / segs;
        arc.push({ x: C.x + R * Math.cos(a), y: C.y + R * Math.sin(a) });
      }
      arc.forEach(function (q) { out.push(q); });
      info.push({ vertex: i, corner: cur, center: C, radius: +R.toFixed(2), tangent: +t.toFixed(2), u1: v1, u2: v2, arc: arc });
    }
    return { poly: clean(out), corners: info };
  }

  /* هل النقطة داخل المنطقة المقطوعة من الركن؟ */
  function inCornerCut(pt, info) {
    var d1 = dot(sub(pt, info.corner), info.u1), d2 = dot(sub(pt, info.corner), info.u2);
    if (d1 < -0.01 || d2 < -0.01) return false;
    if (d1 > info.tangent + 0.01 || d2 > info.tangent + 0.01) return false;
    return dist(pt, info.center) > info.radius + 0.01;
  }

  /* ---------- أكبر مستطيل محاذٍ للمحاور داخل مضلع (تقريبي بالمسح) ---------- */
  function inscribedRect(poly, step) {
    step = step || 0.25;
    var b = bbox(poly);
    var cols = Math.max(2, Math.floor(b.w / step)), rows = Math.max(2, Math.floor(b.h / step));
    var grid = [];
    for (var r = 0; r <= rows; r++) {
      grid[r] = [];
      for (var c = 0; c <= cols; c++) {
        var p = { x: b.minX + c * step, y: b.minY + r * step };
        grid[r][c] = pointInPoly(p, poly) ? 1 : 0;
      }
    }
    // أكبر مستطيل من أصفار/آحاد — خوارزمية الهيستوغرام
    var heights = new Array(cols + 1).fill(0), best = { a: 0 };
    for (var rr = 0; rr <= rows; rr++) {
      for (var cc = 0; cc <= cols; cc++) heights[cc] = grid[rr][cc] ? heights[cc] + 1 : 0;
      var stack = [];
      for (var i = 0; i <= cols + 1; i++) {
        var h = i <= cols ? heights[i] : 0;
        while (stack.length && heights[stack[stack.length - 1]] >= h) {
          var top = stack.pop();
          var left = stack.length ? stack[stack.length - 1] + 1 : 0;
          var wCells = i - left, hCells = heights[top];
          var aa = wCells * hCells;
          if (aa > best.a) best = { a: aa, r0: rr - hCells + 1, r1: rr, c0: left, c1: i - 1 };
        }
        stack.push(i);
      }
    }
    if (!best.a) return null;
    return {
      x: b.minX + best.c0 * step, y: b.minY + best.r0 * step,
      w: (best.c1 - best.c0) * step, h: (best.r1 - best.r0) * step
    };
  }

  global.Geom = {
    EPS: EPS, pt: pt, add: add, sub: sub, mul: mul, dot: dot, cross: cross, len: len,
    dist: dist, norm: norm, perpLeft: perpLeft, rot: rot, round2: round2,
    signedArea: signedArea, area: area, isCCW: isCCW, ensureCCW: ensureCCW, centroid: centroid,
    bbox: bbox, bboxCenter: bboxCenter, perimeter: perimeter, edges: edges, clean: clean,
    lineIntersect: lineIntersect, offsetPerEdge: offsetPerEdge, offsetUniform: offsetUniform,
    clipHalfPlane: clipHalfPlane, rect: rect, rectFrom: rectFrom, clipToRect: clipToRect,
    clipToConvex: clipToConvex, isConvex: isConvex, pointInPoly: pointInPoly,
    distToSeg: distToSeg, distToBoundary: distToBoundary, touchLength: touchLength,
    dominantAngle: dominantAngle, makeFrame: makeFrame, inscribedRect: inscribedRect,
    filletCorners: filletCorners, inCornerCut: inCornerCut
  };
})(typeof window !== 'undefined' ? window : globalThis);
