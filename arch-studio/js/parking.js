/* ============================================================
   parking.js — توزيع المواقف داخل شريط الارتداد المطل على الشارع
   الموقف 2.80 م عرض × 5.50 م طول
   ============================================================ */
(function (global) {
  'use strict';
  var G = global.Geom, R = global.Rules;

  /* شريط المواقف: من حد الرصيف (خارج حد الأرض) حتى حد المبنى */
  function stripForEdge(edge, setback, sidewalk, sideTrimA, sideTrimB) {
    var u = edge.dir, n = edge.inward, sw = sidewalk || 0;
    var a = G.add(G.add(edge.a, G.mul(u, sideTrimA || 0)), G.mul(n, -sw));
    var b = G.add(G.add(edge.b, G.mul(u, -(sideTrimB || 0))), G.mul(n, -sw));
    return [a, b, G.add(b, G.mul(n, sw + setback)), G.add(a, G.mul(n, sw + setback))];
  }

  /* شريط الرصيف نفسه (للرسم) */
  function walkForEdge(edge, sidewalk) {
    var n = edge.inward, sw = sidewalk || 0;
    if (sw <= 0) return null;
    return [edge.a, edge.b, G.add(edge.b, G.mul(n, -sw)), G.add(edge.a, G.mul(n, -sw))];
  }

  /* توليد مواقف على ضلع واحد — تبدأ من حد الرصيف وتنتهي عند حد المبنى */
  function stallsOnEdge(edge, setback, opt, sidewalk) {
    var o = R.DEF, type = opt.type, ang = R.clamp(opt.angle || 45, 45, 60);
    var margin = opt.margin === undefined ? 0.50 : opt.margin;   // ابتعاد عن حدود الجار
    var u = edge.dir, n = edge.inward, sw = sidewalk || 0;
    var usable = edge.length - 2 * margin;
    if (usable <= o.stallW) return [];
    var out = [], depthAvail = sw + setback - 0.20;              // الرصيف + الارتداد − فاصل عن المبنى

    /* d = 0 عند حد الرصيف الخارجي، ويزداد للداخل */
    function place(originT, corners) {
      var poly = corners.map(function (c) {
        return G.add(G.add(edge.a, G.mul(u, originT + c[0])), G.mul(n, c[1] - sw));
      });
      out.push({
        poly: poly, index: out.length + 1, type: type,
        angle: type === 'angle' ? ang : (type === 'perp' ? 90 : 0),
        overhang: +sw.toFixed(2)
      });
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

  /* التخطيط الكامل: لكل ضلع شارع، مع استبعاد الزاوية الركنية المقوّسة */
  function layout(plotPoly, setbacks, edgeDefs, opt, corners) {
    var eds = G.edges(plotPoly), all = [], byEdge = [], walks = [];
    corners = corners || [];
    eds.forEach(function (e, i) {
      var def = edgeDefs[i] || {};
      var sw = def.type === 'street' ? R.sidewalkWidth(def.streetWidth) : 0;
      if (sw > 0) walks.push({ edge: i, width: sw, poly: walkForEdge(e, sw) });
      if (def.type !== 'street' || def.parkingOn === false || !opt.enabled) { byEdge.push({ edge: i, count: 0, stalls: [], sidewalk: sw }); return; }
      var sb = setbacks[i];
      var st = stallsOnEdge(e, sb, opt, sw);
      /* حدود السماح: حد الأرض مزاحًا للخارج بعرض الرصيف على أضلاع الشوارع */
      var bound = G.offsetPerEdge(plotPoly, edgeDefs.map(function (d2) {
        return d2.type === 'street' ? -R.sidewalkWidth(d2.streetWidth) : 0;
      })) || plotPoly;
      st = st.filter(function (s) {
        if (!G.pointInPoly(G.centroid(s.poly), bound)) return false;
        /* لا مواقف داخل الزاوية الركنية المقوّسة */
        for (var ci = 0; ci < corners.length; ci++) {
          for (var vi = 0; vi < s.poly.length; vi++) {
            if (G.inCornerCut(s.poly[vi], corners[ci])) return false;
          }
          if (G.dist(G.centroid(s.poly), corners[ci].corner) < corners[ci].radius * 0.55) return false;
        }
        return true;
      });
      st.forEach(function (s) { s.edgeIndex = i; });
      byEdge.push({
        edge: i, count: st.length, stalls: st, setback: sb, sidewalk: sw,
        strip: stripForEdge(e, sb, sw, 0, 0)
      });
      all = all.concat(st);
    });
    all.forEach(function (s, i) { s.index = i + 1; });
    return { stalls: all, count: all.length, byEdge: byEdge, walks: walks, corners: corners };
  }

  /* كم ارتدادًا إضافيًا نحتاج لتحقيق عدد المواقف المطلوب؟
     نزيد الارتداد على أضلاع الشوارع تدريجيًا (بحد أقصى معقول) */
  function optimizeSetback(plotPoly, baseSetbacks, edgeDefs, opt, needed, maxExtra, corners) {
    maxExtra = maxExtra === undefined ? 6 : maxExtra;
    var best = { extra: 0, result: layout(plotPoly, baseSetbacks, edgeDefs, opt, corners) };
    if (best.result.count >= needed) return best;
    for (var ex = 0.5; ex <= maxExtra + 1e-9; ex += 0.5) {
      var sb = baseSetbacks.map(function (v, i) {
        return (edgeDefs[i] && edgeDefs[i].type === 'street' && edgeDefs[i].parkingOn !== false) ? v + ex : v;
      });
      var res = layout(plotPoly, sb, edgeDefs, opt, corners);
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
    layout: layout, stallsOnEdge: stallsOnEdge, stripForEdge: stripForEdge, walkForEdge: walkForEdge,
    optimizeSetback: optimizeSetback, deficitNote: deficitNote
  };
})(typeof window !== 'undefined' ? window : globalThis);
