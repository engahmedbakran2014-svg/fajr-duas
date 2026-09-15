/* ============================================================
   zoning.js — دايقرام الزونات: يُحدَّد قبل التصميم بالفراغات
   ------------------------------------------------------------
   • الزونات: ضيافة ← شبه خاص ← خاص، وإلى جانبها الخدمات والحركة الرأسية
   • قوة العلاقة بين الفراغات (قوية / متوسطة / ضعيفة) حسب الوظيفة
   • المداخل (ضيوف / عائلة / خدمة) تُحدَّد على الحد ومسار الحركة الأفقية
   • ترتيب الزونات في الدايقرام هو الذي يقود توزيع الفراغات في التصميم
   ============================================================ */
(function (global) {
  'use strict';
  var G = global.Geom, R = global.Rules, P = global.Program;

  /* ---------------- تعريف الزونات ---------------- */
  var ZONES = {
    entryZ:   { id: 'entryZ',   name: 'المداخل',            order: 0, color: '#b9b0a0', spaces: ['entry_sh', 'entry_m', 'reception'] },
    guest:    { id: 'guest',    name: 'زون الضيافة',        order: 1, color: '#c9a227', spaces: ['guest_m', 'guest_w', 'buffet'] },
    semi:     { id: 'semi',     name: 'الزون شبه الخاص',    order: 2, color: '#7fa86f', spaces: ['dining', 'family', 'kitchen'] },
    service:  { id: 'service',  name: 'زون الخدمات',        order: 3, color: '#94a79c', spaces: ['maid', 'laundry', 'store', 'driver'] },
    privateZ: { id: 'privateZ', name: 'الزون الخاص',        order: 4, color: '#8a7fb5', spaces: ['master', 'bed', 'bed_bath', 'family_up'] },
    vertical: { id: 'vertical', name: 'الحركة الرأسية',     order: 5, color: '#7d8894', spaces: ['core'] },
    outdoor:  { id: 'outdoor',  name: 'خارجي',              order: 6, color: '#a9bf9a', spaces: ['garage', 'yard', 'terrace'] }
  };

  function zoneOf(spaceId) {
    for (var k in ZONES) if (ZONES[k].spaces.indexOf(spaceId) >= 0) return ZONES[k];
    return ZONES.semi;
  }

  /* ---------------- قوة العلاقة بين الفراغات ----------------
     3 = قوية (تلاصق مباشر) · 2 = متوسطة (قرب) · 1 = ضعيفة (فصل مفضّل) */
  var REL = [
    ['kitchen', 'dining', 3], ['kitchen', 'family', 3], ['dining', 'family', 3],
    ['kitchen', 'store', 3], ['kitchen', 'laundry', 2], ['kitchen', 'maid', 2],
    ['laundry', 'maid', 3], ['store', 'laundry', 2],
    ['entry_sh', 'reception', 3], ['entry_m', 'guest_m', 3],
    ['reception', 'guest_m', 3], ['reception', 'guest_w', 3], ['reception', 'dining', 2],
    ['reception', 'core', 3], ['core', 'family', 2],
    ['guest_w', 'dining', 2], ['guest_m', 'guest_w', 2],
    ['master', 'family', 2], ['bed', 'family', 2], ['bed_bath', 'family', 2],
    ['master', 'bed', 1], ['kitchen', 'guest_m', 1], ['maid', 'guest_m', 1],
    ['master', 'guest_m', 1], ['bed', 'kitchen', 1]
  ];
  function relOf(a, b) {
    for (var i = 0; i < REL.length; i++) {
      if ((REL[i][0] === a && REL[i][1] === b) || (REL[i][1] === a && REL[i][0] === b)) return REL[i][2];
    }
    return 0;
  }
  var REL_NAME = { 3: 'قوية', 2: 'متوسطة', 1: 'ضعيفة' };

  /* ---------------- بناء نموذج الدايقرام ---------------- */
  function build(items, opts) {
    opts = opts || {};
    var map = {}, order = opts.order || null;
    items.forEach(function (it) {
      var z = zoneOf(it.id);
      var e = map[z.id] || (map[z.id] = {
        id: z.id, name: z.name, color: z.color, baseOrder: z.order,
        area: 0, spaces: [], count: 0
      });
      e.area += (it.area || 0);
      e.count++;
      if (e.spaces.indexOf(it.id) < 0) e.spaces.push(it.id);
    });
    if (opts.core) {
      map.vertical = map.vertical || { id: 'vertical', name: ZONES.vertical.name, color: ZONES.vertical.color, baseOrder: 5, area: 0, spaces: ['core'], count: 1 };
      map.vertical.area += opts.core.area || 0;
    }
    var zones = Object.keys(map).map(function (k) { return map[k]; });
    zones.forEach(function (z) {
      z.order = order && order.indexOf(z.id) >= 0 ? order.indexOf(z.id) : z.baseOrder;
      z.area = +z.area.toFixed(1);
    });
    zones.sort(function (a, b) { return a.order - b.order; });

    /* الروابط بين الزونات = أقوى علاقة بين فراغاتها */
    var links = [];
    for (var i = 0; i < zones.length; i++) {
      for (var j = i + 1; j < zones.length; j++) {
        var best = 0, pair = null;
        zones[i].spaces.forEach(function (a) {
          zones[j].spaces.forEach(function (b) {
            var r = relOf(a, b);
            if (r > best) { best = r; pair = [a, b]; }
          });
        });
        if (best > 0) links.push({ a: zones[i].id, b: zones[j].id, w: best, via: pair, label: REL_NAME[best] });
      }
    }
    return { zones: zones, links: links, order: zones.map(function (z) { return z.id; }) };
  }

  /* ---------------- ترتيب الفقاعات حول الأرض ---------------- */
  function arrange(model, box, entryAngle) {
    var cx = (box.minX + box.maxX) / 2, cy = (box.minY + box.maxY) / 2;
    var rx = Math.max(4, (box.maxX - box.minX) * 0.33), ry = Math.max(4, (box.maxY - box.minY) * 0.33);
    var n = model.zones.length, a0 = entryAngle === undefined ? -Math.PI / 2 : entryAngle;
    var totalA = model.zones.reduce(function (s, z) { return s + Math.max(6, z.area); }, 0);
    var scale = Math.min(rx, ry) / Math.max(1, Math.sqrt(totalA / Math.PI)) * 0.85;
    model.zones.forEach(function (z, i) {
      if (z.fixed) return;
      var ang = a0 + (i / n) * Math.PI * 2;
      z.angle = ang;
      z.x = cx + rx * Math.cos(ang);
      z.y = cy + ry * Math.sin(ang);
      z.r = Math.max(1.6, Math.sqrt(Math.max(6, z.area) / Math.PI) * scale);
    });
    model.center = { x: cx, y: cy };
    return model;
  }

  /* ترتيب الزونات من زواياها بعد السحب (يبدأ من جهة المدخل) */
  function reorderByAngle(model, entryAngle) {
    var a0 = entryAngle === undefined ? -Math.PI / 2 : entryAngle;
    var arr = model.zones.slice();
    arr.forEach(function (z) {
      var d = (z.angle === undefined ? 0 : z.angle) - a0;
      while (d < 0) d += Math.PI * 2;
      while (d >= Math.PI * 2) d -= Math.PI * 2;
      z._sort = d;
    });
    arr.sort(function (a, b) { return a._sort - b._sort; });
    model.order = arr.map(function (z) { return z.id; });
    arr.forEach(function (z, i) { z.order = i; });
    model.zones = arr;
    return model.order;
  }

  /* ---------------- المداخل ---------------- */
  var ENTRIES = {
    guest:  { id: 'guest',  name: 'مدخل الضيوف',  width: 1.40, color: '#c9a227' },
    family: { id: 'family', name: 'مدخل العائلة', width: 1.20, color: '#7fa86f' },
    service:{ id: 'service',name: 'مدخل الخدمة',  width: 1.00, color: '#94a79c' },
    units:  { id: 'units',  name: 'مدخل الشقق',   width: 1.60, color: '#2f6fb0' }
  };

  /* توليد مداخل افتراضية على أضلاع الشوارع */
  function defaultEntries(plot, edgeDefs, kinds) {
    var eds = G.edges(plot), streets = [];
    edgeDefs.forEach(function (d, i) { if (d.type === 'street') streets.push({ i: i, w: d.streetWidth || 0, e: eds[i] }); });
    if (!streets.length) streets.push({ i: 0, w: 0, e: eds[0] });
    streets.sort(function (a, b) { return b.w - a.w; });
    var out = [], main = streets[0], second = streets[1] || streets[0];
    var list = kinds || ['guest', 'family'];
    list.forEach(function (k, idx) {
      var host = (k === 'guest' || k === 'units') ? main : second;
      var frac = list.length === 1 ? 0.5 : (idx === 0 ? 0.30 : (idx === 1 ? 0.72 : 0.50));
      out.push({
        kind: k, name: ENTRIES[k].name, width: ENTRIES[k].width, color: ENTRIES[k].color,
        edge: host.i, t: frac * host.e.length,
        at: G.add(host.e.a, G.mul(host.e.dir, frac * host.e.length)),
        dir: host.e.inward
      });
    });
    return out;
  }

  function entryAngleOf(entries, center) {
    if (!entries || !entries.length) return -Math.PI / 2;
    var g = entries[0];
    return Math.atan2(g.at.y - center.y, g.at.x - center.x);
  }

  /* ---------------- مسار الحركة الأفقية ---------------- */
  function circulation(model, entries) {
    var pts = [];
    if (entries && entries.length) pts.push({ x: entries[0].at.x, y: entries[0].at.y });
    model.zones.forEach(function (z) { if (z.x !== undefined) pts.push({ x: z.x, y: z.y }); });
    return pts;
  }

  /* ---------------- رسم الدايقرام ---------------- */
  function draw(c, v, model, S) {
    var D = global.Draw;
    var cw = v.canvas.width / v.dpr(), ch = v.canvas.height / v.dpr();
    c.save(); c.setTransform(v.dpr(), 0, 0, v.dpr(), 0, 0);
    c.fillStyle = '#f7f5f0'; c.fillRect(0, 0, cw, ch);

    /* الأرض والشوارع كخلفية باهتة */
    if (S.plot) {
      D.fillPoly(c, v, S.plotCut || S.plot, '#ffffff', 0.9);
      D.strokePoly(c, v, S.plotCut || S.plot, '#b02a2a', 2);
      var eds = G.edges(S.plot);
      (S.edgeDefs || []).forEach(function (d, i) {
        var e = eds[i], out = { x: -e.inward.x, y: -e.inward.y };
        D.text(c, v, G.add(e.mid, G.mul(out, 1.6)),
          d.type === 'street' ? ('شارع ' + d.streetWidth + ' م') : 'جار',
          { size: 11, bold: true, halo: 4, color: '#8a8272' });
      });
    }
    if (S.envelope) D.strokePoly(c, v, S.envelope, '#2f6fb0', 1.4, [8, 5]);

    /* مسار الحركة الأفقية */
    var path = circulation(model, S.entries);
    if (path.length > 1) {
      c.save(); c.beginPath();
      var p0 = v.w2s(path[0]); c.moveTo(p0.x, p0.y);
      for (var i = 1; i < path.length; i++) { var q = v.w2s(path[i]); c.lineTo(q.x, q.y); }
      c.strokeStyle = 'rgba(180,128,46,0.55)'; c.lineWidth = 7; c.lineJoin = 'round'; c.lineCap = 'round';
      c.setLineDash([]); c.stroke();
      c.strokeStyle = '#fff'; c.lineWidth = 2; c.setLineDash([9, 7]); c.stroke();
      c.restore();
    }

    /* الروابط بين الزونات */
    model.links.forEach(function (lk) {
      var A = find(model, lk.a), B = find(model, lk.b);
      if (!A || !B || A.x === undefined || B.x === undefined) return;
      var col = lk.w === 3 ? '#3a7d54' : (lk.w === 2 ? '#b4802e' : '#b9b0a0');
      var wd = lk.w === 3 ? 3.2 : (lk.w === 2 ? 2 : 1);
      var dash = lk.w === 3 ? null : (lk.w === 2 ? [7, 4] : [2, 5]);
      D.strokePoly(c, v, [A, B], col, wd, dash);
      if (lk.w >= 2) {
        var mid = { x: (A.x + B.x) / 2, y: (A.y + B.y) / 2 };
        D.text(c, v, mid, lk.label, { size: 9.5, halo: 3.5, color: col });
      }
    });

    /* الفقاعات */
    model.zones.forEach(function (z, idx) {
      if (z.x === undefined) return;
      var p = v.w2s({ x: z.x, y: z.y }), rp = z.r * v.scale;
      c.save();
      c.beginPath(); c.arc(p.x, p.y, rp, 0, Math.PI * 2);
      c.fillStyle = z.color; c.globalAlpha = 0.30; c.fill();
      c.globalAlpha = 1; c.lineWidth = z.id === model.dragging ? 3.5 : 2;
      c.strokeStyle = z.color; c.stroke();
      c.globalAlpha = 1; c.direction = 'rtl'; c.textAlign = 'center';
      c.fillStyle = '#1d2733'; c.font = '700 ' + Math.max(9, Math.min(14, rp * 0.34)) + 'px "Tajawal",Arial';
      c.fillText(z.name, p.x, p.y - 2);
      c.font = Math.max(8, Math.min(12, rp * 0.28)) + 'px "Tajawal",Arial';
      c.fillStyle = '#4c5762';
      c.fillText(z.area.toFixed(0) + ' م² · ' + z.count + ' فراغ', p.x, p.y + Math.max(11, rp * 0.32));
      /* رقم الترتيب في المسار */
      c.beginPath(); c.arc(p.x - rp * 0.72, p.y - rp * 0.72, 11, 0, Math.PI * 2);
      c.fillStyle = z.color; c.fill();
      c.fillStyle = '#fff'; c.font = '700 12px "Tajawal",Arial';
      c.fillText(String(idx + 1), p.x - rp * 0.72, p.y - rp * 0.72 + 4);
      c.restore();
    });

    /* المداخل */
    (S.entries || []).forEach(function (en) {
      var p = v.w2s(en.at);
      var tip = v.w2s(G.add(en.at, G.mul(en.dir, 2.6)));
      c.save();
      c.strokeStyle = en.color; c.lineWidth = 3.4; c.lineCap = 'round';
      c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(tip.x, tip.y); c.stroke();
      var dx = tip.x - p.x, dy = tip.y - p.y, L = Math.hypot(dx, dy) || 1;
      c.beginPath();
      c.moveTo(tip.x, tip.y);
      c.lineTo(tip.x - dx / L * 11 - dy / L * 7, tip.y - dy / L * 11 + dx / L * 7);
      c.lineTo(tip.x - dx / L * 11 + dy / L * 7, tip.y - dy / L * 11 - dx / L * 7);
      c.closePath(); c.fillStyle = en.color; c.fill();
      c.beginPath(); c.arc(p.x, p.y, 7, 0, Math.PI * 2);
      c.fillStyle = '#fff'; c.fill(); c.strokeStyle = en.color; c.lineWidth = 2.4; c.stroke();
      c.restore();
      D.text(c, v, G.add(en.at, G.mul(en.dir, -1.6)), en.name + ' ' + en.width.toFixed(2) + ' م',
        { size: 10.5, bold: true, halo: 4, color: en.color });
    });

    c.restore();

    /* مفتاح الرموز */
    c.save(); c.setTransform(v.dpr(), 0, 0, v.dpr(), 0, 0);
    var bx = 14, by = ch - 96, bw = 208, bh = 82;
    c.fillStyle = 'rgba(255,255,255,0.93)'; c.strokeStyle = '#d7d0c2'; c.lineWidth = 1;
    c.fillRect(bx, by, bw, bh); c.strokeRect(bx, by, bw, bh);
    c.direction = 'rtl'; c.textAlign = 'right'; c.fillStyle = '#1d2733';
    c.font = '700 11.5px "Tajawal",Arial';
    c.fillText('قوة العلاقة بين الزونات', bx + bw - 10, by + 18);
    [['قوية — تلاصق مباشر', '#3a7d54', 3.2, null],
     ['متوسطة — قرب', '#b4802e', 2, [7, 4]],
     ['ضعيفة — يُفضّل الفصل', '#b9b0a0', 1, [2, 5]]].forEach(function (row, i) {
      var y = by + 36 + i * 16;
      c.save(); c.strokeStyle = row[1]; c.lineWidth = row[2];
      if (row[3]) c.setLineDash(row[3]);
      c.beginPath(); c.moveTo(bx + bw - 10, y - 4); c.lineTo(bx + bw - 44, y - 4); c.stroke(); c.restore();
      c.font = '10.5px "Tajawal",Arial'; c.fillStyle = '#4c5762';
      c.fillText(row[0], bx + bw - 50, y);
    });
    c.restore();
  }

  function find(model, id) {
    for (var i = 0; i < model.zones.length; i++) if (model.zones[i].id === id) return model.zones[i];
    return null;
  }
  function hit(model, pt) {
    for (var i = model.zones.length - 1; i >= 0; i--) {
      var z = model.zones[i];
      if (z.x === undefined) continue;
      if (G.dist(pt, { x: z.x, y: z.y }) <= z.r) return z;
    }
    return null;
  }

  global.Zoning = {
    ZONES: ZONES, REL: REL, ENTRIES: ENTRIES, zoneOf: zoneOf, relOf: relOf,
    build: build, arrange: arrange, reorderByAngle: reorderByAngle,
    defaultEntries: defaultEntries, entryAngleOf: entryAngleOf,
    circulation: circulation, draw: draw, find: find, hit: hit
  };
})(typeof window !== 'undefined' ? window : globalThis);
