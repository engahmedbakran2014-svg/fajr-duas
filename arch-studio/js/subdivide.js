/* ============================================================
   subdivide.js — تقسيم الأرض إلى قطع مستقلة (فلل منفصلة)
   كل قطعة لها حدودها وأضلاعها وارتداداتها ومواقفها وتصميمها
   ============================================================ */
(function (global) {
  'use strict';
  var G = global.Geom, R = global.Rules;

  /* الضلع الحاكم: أعرض شارع — القطع تُقسَّم عموديًا عليه لتبقى لكل قطعة واجهة */
  function frontEdge(plot, edgeDefs) {
    var eds = G.edges(plot), best = -1, bw = -1;
    edgeDefs.forEach(function (d, i) {
      if (d.type === 'street' && (d.streetWidth || 0) > bw) { bw = d.streetWidth; best = i; }
    });
    if (best < 0) {
      eds.forEach(function (e, i) { if (e.length > bw) { bw = e.length; best = i; } });
    }
    return { index: best, edge: eds[best] };
  }

  /* قص المضلع بمستوٍ عمودي على u عند الإزاحة t (من نقطة الأصل a) */
  function sliceAt(poly, a, u, t, keepLow) {
    var p = G.add(a, G.mul(u, t));
    var n = keepLow ? { x: -u.x, y: -u.y } : { x: u.x, y: u.y };
    return G.clipHalfPlane(poly, p, n);
  }

  /* يبحث عن موضع القطع الذي يعطي المساحة المطلوبة */
  function findCut(poly, a, u, lo, hi, targetArea) {
    for (var k = 0; k < 40; k++) {
      var mid = (lo + hi) / 2;
      var piece = sliceAt(poly, a, u, mid, true);
      var ar = piece ? G.area(piece) : 0;
      if (Math.abs(ar - targetArea) < 0.05) return mid;
      if (ar < targetArea) lo = mid; else hi = mid;
    }
    return (lo + hi) / 2;
  }

  /* تصنيف أضلاع القطعة: يرث نوع الضلع الأب، والحدود الجديدة تصبح حدود جار */
  function classify(lotPoly, parentPlot, parentDefs, opts) {
    var pe = G.edges(parentPlot), le = G.edges(lotPoly), out = [];
    le.forEach(function (e) {
      var found = null;
      pe.forEach(function (pEd, i) {
        if (found) return;
        var d1 = G.distToSeg(e.a, pEd.a, pEd.b), d2 = G.distToSeg(e.b, pEd.a, pEd.b);
        var dm = G.distToSeg(e.mid, pEd.a, pEd.b);
        if (d1 < 0.08 && d2 < 0.08 && dm < 0.08) found = i;
      });
      if (found !== null) {
        var src = parentDefs[found] || {};
        out.push({
          type: src.type || 'neighbor', streetWidth: src.streetWidth || 0,
          name: src.name || (src.type === 'street' ? 'شارع' : 'جار'),
          parkingOn: src.parkingOn !== false, extra: src.extra || 0,
          blind: !!src.blind, length: e.length, inherited: found
        });
      } else {
        /* حد مستحدث بين قطعتين */
        out.push({
          type: 'neighbor', streetWidth: 0,
          name: opts && opts.attached ? 'حد ملاصق' : 'حد قطعة مجاورة',
          parkingOn: false, extra: 0,
          blind: !!(opts && opts.attached), length: e.length, party: true
        });
      }
    });
    return out;
  }

  /* ---------- التقسيم ---------- */
  function split(plot, edgeDefs, opts) {
    opts = opts || {};
    var n = Math.max(1, Math.round(opts.count || 2));
    if (n === 1) return { lots: [{ poly: plot, edgeDefs: edgeDefs, area: G.area(plot), index: 1 }], cuts: [] };

    var fe = frontEdge(plot, edgeDefs);
    var u = fe.edge.dir, a = fe.edge.a;
    /* مدى الإسقاط على اتجاه الواجهة */
    var lo = Infinity, hi = -Infinity;
    plot.forEach(function (q) {
      var t = G.dot(G.sub(q, a), u);
      if (t < lo) lo = t; if (t > hi) hi = t;
    });
    var total = G.area(plot), per = total / n;
    var cuts = [], prev = lo, lots = [];
    for (var i = 1; i < n; i++) {
      var t = findCut(plot, a, u, prev, hi, per * i);
      cuts.push(t);
    }
    var bounds = [lo].concat(cuts, [hi]);
    for (var k = 0; k < n; k++) {
      var piece = plot;
      if (k > 0) piece = sliceAt(piece, a, u, bounds[k], false);
      if (piece && k < n - 1) piece = sliceAt(piece, a, u, bounds[k + 1], true);
      if (!piece || G.area(piece) < 20) continue;
      piece = G.clean(piece);
      lots.push({
        poly: piece, index: lots.length + 1, area: +G.area(piece).toFixed(2),
        edgeDefs: classify(piece, plot, edgeDefs, opts),
        frontage: +frontageOf(piece, plot, edgeDefs).toFixed(2)
      });
    }
    /* خطوط القطع للرسم */
    var cutLines = cuts.map(function (t) {
      var p0 = G.add(a, G.mul(u, t));
      var nrm = G.perpLeft(u);
      var b = G.bbox(plot), span = Math.max(b.w, b.h) * 1.5;
      return [G.add(p0, G.mul(nrm, -span)), G.add(p0, G.mul(nrm, span))];
    });
    return { lots: lots, cuts: cutLines, direction: u, per: +per.toFixed(2) };
  }

  function frontageOf(lotPoly, parentPlot, parentDefs) {
    var pe = G.edges(parentPlot), le = G.edges(lotPoly), f = 0;
    le.forEach(function (e) {
      pe.forEach(function (pEd, i) {
        if ((parentDefs[i] || {}).type !== 'street') return;
        if (G.distToSeg(e.mid, pEd.a, pEd.b) < 0.08) f += e.length;
      });
    });
    return f;
  }

  /* فحص صلاحية القطع */
  function validate(lots, minArea, minFrontage) {
    minArea = minArea || 150; minFrontage = minFrontage || 8;
    return lots.map(function (l) {
      var issues = [];
      if (l.area < minArea) issues.push('مساحة القطعة ' + l.area + ' م² أقل من ' + minArea + ' م²');
      if (l.frontage < minFrontage) issues.push('واجهة القطعة ' + l.frontage + ' م أقل من ' + minFrontage + ' م');
      return { index: l.index, issues: issues, ok: !issues.length };
    });
  }

  global.Subdivide = { split: split, classify: classify, validate: validate, frontEdge: frontEdge };
})(typeof window !== 'undefined' ? window : globalThis);
