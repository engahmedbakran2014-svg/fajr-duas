/* ============================================================
   dxf.js — تصدير الرسم إلى ملف AutoCAD DXF (R12 / AC1009)
   الوحدات: متر
   ============================================================ */
(function (global) {
  'use strict';
  var G = global.Geom;

  var LAYERS = [
    ['00-GRID', 8], ['01-PLOT', 1], ['02-STREET', 30], ['03-SETBACK', 5],
    ['04-PARKING', 4], ['05-WALL', 7], ['06-ROOM', 3], ['07-WC', 141],
    ['08-CORRIDOR', 9], ['09-COURT', 131], ['10-STAIR', 6], ['11-DOOR', 2],
    ['12-TEXT', 7], ['13-DIM', 30], ['14-YARD', 61], ['15-PROJECTION', 211],
    ['16-SIDEWALK', 8], ['17-CORNER', 1], ['18-FURNITURE', 253], ['19-COLUMN', 1], ['20-WINDOW', 5]
  ];

  function Writer() { this.s = []; }
  Writer.prototype.p = function (code, val) { this.s.push(String(code)); this.s.push(String(val)); return this; };
  Writer.prototype.out = function () { return this.s.join('\r\n') + '\r\n'; };

  function header(w) {
    w.p(0, 'SECTION').p(2, 'HEADER')
      .p(9, '$ACADVER').p(1, 'AC1009')
      .p(9, '$INSUNITS').p(70, 6)          // 6 = متر
      .p(9, '$EXTMIN').p(10, -50).p(20, -50).p(30, 0)
      .p(9, '$EXTMAX').p(10, 500).p(20, 500).p(30, 0)
      .p(0, 'ENDSEC');
  }
  function tables(w) {
    w.p(0, 'SECTION').p(2, 'TABLES');
    w.p(0, 'TABLE').p(2, 'LTYPE').p(70, 2);
    w.p(0, 'LTYPE').p(2, 'CONTINUOUS').p(70, 0).p(3, 'Solid line').p(72, 65).p(73, 0).p(40, 0);
    w.p(0, 'LTYPE').p(2, 'DASHED').p(70, 0).p(3, '__ __ __').p(72, 65).p(73, 2).p(40, 0.75).p(49, 0.5).p(49, -0.25);
    w.p(0, 'ENDTAB');
    w.p(0, 'TABLE').p(2, 'LAYER').p(70, LAYERS.length);
    LAYERS.forEach(function (L) {
      w.p(0, 'LAYER').p(2, L[0]).p(70, 0).p(62, L[1]).p(6, L[2] || 'CONTINUOUS');
    });
    w.p(0, 'ENDTAB');
    w.p(0, 'TABLE').p(2, 'STYLE').p(70, 1);
    w.p(0, 'STYLE').p(2, 'STANDARD').p(70, 0).p(40, 0).p(41, 1).p(50, 0).p(71, 0).p(42, 2.5).p(3, 'txt').p(4, '');
    w.p(0, 'ENDTAB');
    w.p(0, 'ENDSEC');
  }

  function polyline(w, layer, pts, closed) {
    if (!pts || pts.length < 2) return;
    w.p(0, 'POLYLINE').p(8, layer).p(66, 1).p(70, closed ? 1 : 0)
      .p(10, 0).p(20, 0).p(30, 0);
    pts.forEach(function (p) {
      w.p(0, 'VERTEX').p(8, layer).p(10, r(p.x)).p(20, r(p.y)).p(30, 0);
    });
    w.p(0, 'SEQEND').p(8, layer);
  }
  function lineE(w, layer, a, b) {
    w.p(0, 'LINE').p(8, layer).p(10, r(a.x)).p(20, r(a.y)).p(30, 0).p(11, r(b.x)).p(21, r(b.y)).p(31, 0);
  }
  function textE(w, layer, pos, str, h, ang) {
    w.p(0, 'TEXT').p(8, layer).p(10, r(pos.x)).p(20, r(pos.y)).p(30, 0)
      .p(40, h || 0.35).p(1, String(str).replace(/\r?\n/g, ' '))
      .p(50, ((ang || 0) * 180 / Math.PI).toFixed(3))
      .p(72, 1).p(11, r(pos.x)).p(21, r(pos.y)).p(31, 0);
  }
  function circleE(w, layer, cen, rad) {
    w.p(0, 'CIRCLE').p(8, layer).p(10, r(cen.x)).p(20, r(cen.y)).p(30, 0).p(40, r(rad));
  }
  function r(v) { return (Math.round(v * 1e5) / 1e5).toFixed(5); }

  /* ------------------------------------------------------------------ */
  function build(S, meta) {
    var w = new Writer();
    header(w); tables(w);
    w.p(0, 'SECTION').p(2, 'ENTITIES');

    /* الشبكة */
    if (S.exportGrid && S.plot) {
      var b = G.bbox(S.plot), g = S.gridSize || 1;
      for (var x = Math.floor(b.minX / g) * g - g; x <= b.maxX + g; x += g)
        lineE(w, '00-GRID', { x: x, y: b.minY - g }, { x: x, y: b.maxY + g });
      for (var y = Math.floor(b.minY / g) * g - g; y <= b.maxY + g; y += g)
        lineE(w, '00-GRID', { x: b.minX - g, y: y }, { x: b.maxX + g, y: y });
    }

    /* الرصيف وتقويس الركن */
    if (S.parking && S.parking.walks) {
      S.parking.walks.forEach(function (wk) {
        if (!wk.poly) return;
        polyline(w, '16-SIDEWALK', wk.poly, true);
        textE(w, '16-SIDEWALK', G.centroid(wk.poly), 'رصيف ' + wk.width.toFixed(2), 0.35);
      });
    }
    if (S.corners) {
      S.corners.forEach(function (cn) {
        polyline(w, '17-CORNER', cn.arc, false);
        textE(w, '17-CORNER', cn.center, 'R=' + cn.radius.toFixed(2), 0.40);
      });
    }

    /* الأرض + الشوارع + الجيران */
    if (S.plot) {
      polyline(w, '01-PLOT', S.plotCut || S.plot, true);
      var eds = G.edges(S.plot);
      eds.forEach(function (e, i) {
        var def = (S.edgeDefs || [])[i] || {};
        var out = { x: -e.inward.x, y: -e.inward.y };
        textE(w, '13-DIM', G.add(e.mid, G.mul(e.inward, 0.6)), e.length.toFixed(2), 0.45, e.angle);
        if (def.type === 'street') {
          var d = def.streetWidth || 10;
          polyline(w, '02-STREET', [e.a, e.b, G.add(e.b, G.mul(out, d)), G.add(e.a, G.mul(out, d))], true);
          textE(w, '12-TEXT', G.add(e.mid, G.mul(out, Math.min(d, 6) / 2)),
            (def.name || 'شارع') + ' ' + d + ' م', 0.6, e.angle);
        } else {
          textE(w, '12-TEXT', G.add(e.mid, G.mul(out, 0.9)), def.name || 'جار', 0.55, e.angle);
        }
        var sb = (S.setbacks || [])[i];
        if (sb !== undefined) {
          textE(w, '03-SETBACK', G.add(e.mid, G.mul(e.inward, sb / 2)), 'ارتداد ' + sb.toFixed(2), 0.40, e.angle);
        }
      });
    }
    if (S.envelope) polyline(w, '03-SETBACK', S.envelope, true);
    if (S.projection) polyline(w, '15-PROJECTION', S.projection, true);

    /* المواقف */
    if (S.parking) {
      S.parking.stalls.forEach(function (s) {
        polyline(w, '04-PARKING', s.poly, true);
        textE(w, '04-PARKING', G.centroid(s.poly), String(s.index), 0.35);
      });
    }

    var pr = S.proposal;
    if (pr) {
      (pr.yards || []).forEach(function (y) { polyline(w, '14-YARD', y.poly, true); });
      if (pr.mass) {
        polyline(w, '05-WALL', pr.mass, true);
        var inner = G.offsetUniform(pr.mass, S.wallThickness || 0.20);
        if (inner) polyline(w, '05-WALL', inner, true);
      }
      if (pr.court) {
        polyline(w, '09-COURT', pr.court.poly, true);
        textE(w, '12-TEXT', G.centroid(pr.court.poly), pr.court.type + ' ' + pr.court.w + 'x' + pr.court.h, 0.45);
      }
      (pr.corridors || []).forEach(function (cr) {
        polyline(w, '08-CORRIDOR', cr.poly, true);
        textE(w, '12-TEXT', G.centroid(cr.poly), 'ممر ' + cr.width, 0.35);
      });
      (pr.terraces || []).forEach(function (t) { polyline(w, '14-YARD', t.poly, true); });
      (pr.columns || []).forEach(function (cl) { polyline(w, '19-COLUMN', cl.poly, true); });
      (pr.windows || []).forEach(function (wn) { lineE(w, '20-WINDOW', wn.a, wn.b); });
      (pr.furniture || []).forEach(function (f) { polyline(w, '18-FURNITURE', f.poly, true); });
      (pr.rooms || []).forEach(function (rm) {
        polyline(w, '06-ROOM', rm.poly, true);
        var cen = G.centroid(rm.poly);
        textE(w, '12-TEXT', cen, rm.name, 0.45);
        textE(w, '12-TEXT', { x: cen.x, y: cen.y - 0.70 }, rm.area.toFixed(1) + ' m2  ' + rm.w + 'x' + rm.d, 0.32);
        if (rm.door) lineE(w, '11-DOOR', rm.door.a, rm.door.b);
      });
      (pr.wcs || []).forEach(function (wc) {
        polyline(w, '07-WC', wc.poly, true);
        (wc.fixtures || []).forEach(function (f) { polyline(w, '07-WC', f.poly, true); });
        if (wc.door) lineE(w, '11-DOOR', wc.door.a, wc.door.b);
        textE(w, '12-TEXT', G.centroid(wc.poly), 'WC', 0.30);
      });
      if (pr.stair) {
        (pr.stair.flights || []).forEach(function (f) { polyline(w, '10-STAIR', f, true); });
        (pr.stair.steps || []).forEach(function (l) { lineE(w, '10-STAIR', l[0], l[1]); });
        if (pr.stair.elev) {
          polyline(w, '10-STAIR', pr.stair.elev, true);
          var eb = G.bbox(pr.stair.elev);
          lineE(w, '10-STAIR', { x: eb.minX, y: eb.minY }, { x: eb.maxX, y: eb.maxY });
          lineE(w, '10-STAIR', { x: eb.minX, y: eb.maxY }, { x: eb.maxX, y: eb.minY });
        }
      }
    }

    /* كتلة البيانات */
    if (meta && meta.length && S.plot) {
      var bb = G.bbox(S.plot), x0 = bb.minX, y0 = bb.minY - 8;
      meta.forEach(function (t, i) { textE(w, '12-TEXT', { x: x0, y: y0 - i * 0.9 }, t, 0.5); });
    }

    w.p(0, 'ENDSEC').p(0, 'EOF');
    return w.out();
  }

  global.DXF = { build: build, LAYERS: LAYERS };
})(typeof window !== 'undefined' ? window : globalThis);
