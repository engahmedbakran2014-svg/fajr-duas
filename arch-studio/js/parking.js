/* ============================================================
   parking.js — توزيع المواقف داخل شريط الارتداد المطل على الشارع
   الموقف 2.80 م عرض × 5.50 م طول
   ============================================================ */
(function (global) {
  'use strict';
  var G = global.Geom, R = global.Rules;

  /* شريط الارتداد لضلع الشارع: رباعي بين حد الأرض وحد المبنى */
  function stripForEdge(edge, setback, sideTrimA, sideTrimB) {
    var u = edge.dir, n = edge.inward;
    var a = G.add(edge.a, G.mul(u, sideTrimA || 0));
    var b = G.add(edge.b, G.mul(u, -(sideTrimB || 0)));
    return [a, b, G.add(b, G.mul(n, setback)), G.add(a, G.mul(n, setback))];
  }

  /* توليد مواقف على ضلع واحد */
  function stallsOnEdge(edge, setback, opt) {
    var o = R.DEF, type = opt.type, ang = R.clamp(opt.angle || 45, 45, 60);
    var margin = opt.margin === undefined ? 0.50 : opt.margin;   // ابتعاد عن حدود الجار
    var u = edge.dir, n = edge.inward;
    var usable = edge.length - 2 * margin;
    if (usable <= o.stallW) return [];
    var out = [], depthAvail = setback - 0.20;                   // 20 سم فاصل عن المبنى

    function place(originT, corners) {
      var poly = corners.map(function (c) {
        return G.add(G.add(edge.a, G.mul(u, originT + c[0])), G.mul(n, c[1]));
      });
      out.push({ poly: poly, index: out.length + 1, type: type, angle: type === 'angle' ? ang : (type === 'perp' ? 90 : 0) });
    }

    if (type === 'perp') {
      var d = Math.min(o.stallL, depthAvail);
      if (d < 4.8) return [];                                     // عمق غير كافٍ
      var cnt = Math.floor(usable / o.stallW);
      for (var i = 0; i < cnt; i++) {
        var t = margin + i * o.stallW;
        place(t, [[0, 0.15], [o.stallW, 0.15], [o.stallW, 0.15 + d], [0, 0.15 + d]]);
      }
    } else if (type === 'parallel') {
      var dep = Math.min(o.stallW, depthAvail);
      if (dep < 2.4) return [];
      var mod = o.stallL + o.aisleGapParallel;
      var cntP = Math.floor((usable + o.aisleGapParallel) / mod);
      for (var j = 0; j < cntP; j++) {
        var tp = margin + j * mod;
        place(tp, [[0, 0.15], [o.stallL, 0.15], [o.stallL, 0.15 + dep], [0, 0.15 + dep]]);
      }
    } else if (type === 'angle') {
      var th = ang * Math.PI / 180, sin = Math.sin(th), cos = Math.cos(th);
      var mod2 = o.stallW / sin;                                  // الوحدة على امتداد الرصيف
      var lenAvail = Math.min(o.stallL, (depthAvail - o.stallW * cos) / sin + o.stallW * cos / sin * 0);
      var effL = Math.min(o.stallL, (depthAvail) / sin);          // يُقص الطول إن لزم
      if (effL < 4.2) return [];
      var cntA = Math.floor((usable - o.stallW * cos / sin) / mod2);
      for (var k = 0; k < cntA; k++) {
        var ta = margin + k * mod2;
        // متوازي أضلاع مائل بزاوية ang على محور الرصيف
        var dx = effL * cos, dy = effL * sin;
        place(ta, [[0, 0.15], [o.stallW / sin, 0.15], [o.stallW / sin + dx, 0.15 + dy], [dx, 0.15 + dy]]);
      }
      out.forEach(function (s) { s.trimmed = effL < o.stallL; s.stallLength = +effL.toFixed(2); });
    }
    return out;
  }

  /* التخطيط الكامل: لكل ضلع شارع */
  function layout(plotPoly, setbacks, edgeDefs, opt) {
    var eds = G.edges(plotPoly), all = [], byEdge = [];
    eds.forEach(function (e, i) {
      var def = edgeDefs[i] || {};
      if (def.type !== 'street' || def.parkingOn === false || !opt.enabled) { byEdge.push({ edge: i, count: 0, stalls: [] }); return; }
      var sb = setbacks[i];
      var st = stallsOnEdge(e, sb, opt);
      // قص المواقف داخل حدود الأرض
      st = st.filter(function (s) {
        var c = G.centroid(s.poly);
        return G.pointInPoly(c, plotPoly);
      });
      st.forEach(function (s) { s.edgeIndex = i; });
      byEdge.push({ edge: i, count: st.length, stalls: st, setback: sb, strip: stripForEdge(e, sb, 0, 0) });
      all = all.concat(st);
    });
    all.forEach(function (s, i) { s.index = i + 1; });
    return { stalls: all, count: all.length, byEdge: byEdge };
  }

  /* كم ارتدادًا إضافيًا نحتاج لتحقيق عدد المواقف المطلوب؟
     نزيد الارتداد على أضلاع الشوارع تدريجيًا (بحد أقصى معقول) */
  function optimizeSetback(plotPoly, baseSetbacks, edgeDefs, opt, needed, maxExtra) {
    maxExtra = maxExtra === undefined ? 6 : maxExtra;
    var best = { extra: 0, result: layout(plotPoly, baseSetbacks, edgeDefs, opt) };
    if (best.result.count >= needed) return best;
    for (var ex = 0.5; ex <= maxExtra + 1e-9; ex += 0.5) {
      var sb = baseSetbacks.map(function (v, i) {
        return (edgeDefs[i] && edgeDefs[i].type === 'street' && edgeDefs[i].parkingOn !== false) ? v + ex : v;
      });
      var res = layout(plotPoly, sb, edgeDefs, opt);
      // إن انعدم المبنى نتوقف
      var env = G.offsetPerEdge(plotPoly, sb);
      if (!env || G.area(env) < 30) break;
      if (res.count > best.result.count) best = { extra: ex, result: res, setbacks: sb };
      if (res.count >= needed) { best = { extra: ex, result: res, setbacks: sb }; break; }
    }
    return best;
  }

  /* صفّ مواقف إضافي داخل حدود المبنى (بدروم/مظلات) عند العجز */
  function deficitNote(required, provided) {
    if (provided >= required) return null;
    return 'عجز ' + (required - provided) + ' موقف — يُعالج بزيادة الارتداد أو بدروم مواقف أو تقليل عدد الوحدات';
  }

  global.Parking = {
    layout: layout, stallsOnEdge: stallsOnEdge, stripForEdge: stripForEdge,
    optimizeSetback: optimizeSetback, deficitNote: deficitNote
  };
})(typeof window !== 'undefined' ? window : globalThis);
