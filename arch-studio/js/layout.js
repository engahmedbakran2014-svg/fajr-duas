/* ============================================================
   layout.js — مولّد مقترحات توزيع الدور داخل الحيّز المسموح
   ------------------------------------------------------------
   الفكرة المعمارية:
     • الفناء/المنور في الوسط، وحوله حلقة من الشرائط.
     • كل شريط = ممر داخلي (≥1.20 م) ثم صف الفراغات على الواجهة
       فتتحقق التهوية الطبيعية لكل فراغ (واجهة أو منور).
     • مسار الحركة يبدأ من المدخل: ضيافة ← مشترك ← أهل البيت ← نوم.
     • كل الحسابات داخل كل شريط بإحداثيات (t, d):
         t = المسافة على امتداد الشريط ، d = العمق من الفناء للخارج
   ============================================================ */
(function (global) {
  'use strict';
  var G = global.Geom, R = global.Rules, P = global.Program;

  var MIN_BAND_EXTRA = R.DEF.roomMinWidth;      // أقل عمق غرفة خلف الممر
  var MAX_BAND_DEPTH = 10.0;

  /* ==================================================================
     1) ضبط الحلقة: عمق الشرائط + الفناء بحيث تساوي البصمة المطلوبة
     ================================================================== */
  function solveDepth(w, h, F) {
    // مساحة الحلقة = 2d(w+h) − 4d²  ⇒  4d² − 2d(w+h) + F = 0
    var S = w + h, disc = S * S - 4 * F;
    if (disc < 0) return null;
    return (S - Math.sqrt(disc)) / 4;
  }

  /* يضبط كتلة المبنى داخل حيّز الارتداد بحيث:
       • بصمة البناء = المساحة المطلوبة (برنامج / نسبة 60% أيهما أقل)
       • عمق الشريط مريح (غرف بعمق ≈ 3.5 – 6.5 م)
       • الفائض يتحوّل إلى فناء داخلي + أفنية خارجية (ارتداد إضافي) */
  function fitEnvelope(B, F, corrW, variant, entrySide, desiredDepth) {
    var minBand = corrW + MIN_BAND_EXTRA;
    var maxSingle = corrW + 6.50;
    var W = B.w, H = B.h;
    var d = R.clamp(desiredDepth || 4.80, minBand, maxSingle);
    var w, h;

    var Sneed = (F + 4 * d * d) / (2 * d);            // العرض + العمق المطلوبان
    var a = W / (W + H);
    w = Sneed * a; h = Sneed * (1 - a);
    if (w > W || h > H || w * h < F + 1e-6) { w = W; h = H; }
    w = R.clamp(w, Math.min(W, 2 * minBand + R.DEF.lightwellMinW), W);
    h = R.clamp(h, Math.min(H, 2 * minBand + R.DEF.lightwellMinD), H);

    var dd = solveDepth(w, h, F);
    if (dd === null) { w = W; h = H; dd = solveDepth(W, H, F); }
    if (dd === null) dd = Math.min(w, h) / 2;          // البصمة تغطي الكتلة كلها
    d = Math.max(dd, minBand);

    /* أبعاد الفناء: حرة مع احترام 2.00 × 3.00 كحد أدنى */
    var cw = w - 2 * d, ch = h - 2 * d, degenerate = false;
    var maxCW = w - 2 * minBand, maxCH = h - 2 * minBand;
    if (maxCW < R.DEF.lightwellMinW || maxCH < R.DEF.lightwellMinD) {
      degenerate = true; cw = 0; ch = 0;
    } else {
      var Ac = Math.max(0, w * h - F);
      if (Ac < R.DEF.lightwellMinA) Ac = R.DEF.lightwellMinA;
      cw = Math.sqrt(Ac * (w / h)); ch = Ac / cw;
      if (cw < R.DEF.lightwellMinW) { cw = R.DEF.lightwellMinW; ch = Ac / cw; }
      if (ch < R.DEF.lightwellMinD) { ch = R.DEF.lightwellMinD; cw = Ac / ch; }
      if (cw > maxCW) { cw = maxCW; ch = Math.min(maxCH, Ac / cw); }
      if (ch > maxCH) { ch = maxCH; cw = Math.min(maxCW, Ac / ch); }
      if (cw < R.DEF.lightwellMinW - 0.01 || ch < R.DEF.lightwellMinD - 0.01) { degenerate = true; cw = 0; ch = 0; }
    }

    /* موضع الكتلة: ملاصقة لخط ارتداد الشارع (جهة المدخل) ووسط المحور الآخر */
    var sx = variant.shift === undefined ? 0 : variant.shift;
    var x0, y0;
    var freeX = W - w, freeY = H - h;
    if (entrySide === 'S') { y0 = B.minY; x0 = B.minX + freeX * (0.5 + 0.5 * sx); }
    else if (entrySide === 'N') { y0 = B.maxY - h; x0 = B.minX + freeX * (0.5 + 0.5 * sx); }
    else if (entrySide === 'W') { x0 = B.minX; y0 = B.minY + freeY * (0.5 + 0.5 * sx); }
    else { x0 = B.maxX - w; y0 = B.minY + freeY * (0.5 + 0.5 * sx); }
    var box = { minX: x0, minY: y0, maxX: x0 + w, maxY: y0 + h, w: w, h: h };

    if (degenerate) {
      /* الحيّز ضيّق: بدل الفناء نضع محور الحركة على الضلع الطويل، فينتج
         ممر بصف واحد (شريط ضحل) أو ممر مزدوج التحميل (شريط عميق) */
      var court0 = box.h >= box.w
        ? { x0: box.minX, x1: box.minX, y0: box.minY, y1: box.maxY, w: 0, h: box.h }
        : { x0: box.minX, x1: box.maxX, y0: box.minY, y1: box.minY, w: box.w, h: 0 };
      court0.area = 0; court0.degenerate = true;
      return { box: box, yards: yardList(B, box), court: court0 };
    }

    var slackX = Math.max(0, (box.w - cw) / 2 - minBand), slackY = Math.max(0, (box.h - ch) / 2 - minBand);
    var fx = 0, fy = 0;
    if (variant.court === 'rear') fy = 0.60; else if (variant.court === 'front') fy = -0.60;
    else if (variant.court === 'left') fx = -0.60; else if (variant.court === 'right') fx = 0.60;
    if (entrySide === 'N') fy = -fy; else if (entrySide === 'W') { var t0 = fx; fx = fy; fy = t0; }
    else if (entrySide === 'E') { var t1 = fx; fx = -fy; fy = t1; }
    var cx = box.minX + (box.w - cw) / 2 + fx * slackX;
    var cy = box.minY + (box.h - ch) / 2 + fy * slackY;
    return {
      box: box, yards: yardList(B, box),
      court: { x0: cx, y0: cy, x1: cx + cw, y1: cy + ch, w: cw, h: ch, area: cw * ch, degenerate: false }
    };
  }

  /* الأفنية الخارجية (الفرق بين حيّز الارتداد وكتلة المبنى) */
  function yardList(B, box) {
    var out = [];
    function add(name, r) { if (r[2] > 0.15 && r[3] > 0.15) out.push({ name: name, rect: r, area: +(r[2] * r[3]).toFixed(2) }); }
    add('فناء أمامي/خلفي', [B.minX, B.minY, B.w, box.minY - B.minY]);
    add('فناء خلفي/أمامي', [B.minX, box.maxY, B.w, B.maxY - box.maxY]);
    add('فناء جانبي', [B.minX, box.minY, box.minX - B.minX, box.h]);
    add('فناء جانبي', [box.maxX, box.minY, B.maxX - box.maxX, box.h]);
    return out;
  }

  /* ==================================================================
     2) شرائط الحلقة
     ================================================================== */
  function buildBands(box, court, corrW) {
    var half = corrW;
    var bands = [];
    var maxRoomD = 6.50;
    function push(side, D, L, fn) {
      if (D <= 1.2 || L <= 1.2) return;
      var corr = Math.min(half, Math.max(0.9, D - MIN_BAND_EXTRA));
      var band = { side: side, depth: +D.toFixed(3), length: +L.toFixed(3), point: fn, corridor: corr, rows: [] };
      var usable = D - corr;
      if (usable <= maxRoomD + 0.01) {
        band.corridorAt = [0, corr];
        band.rows.push({ d0: corr, d1: D, depth: usable, face: 'outer' });
      } else {
        /* شريط عميق: ممر مزدوج التحميل — صف على الفناء وصف على الواجهة */
        var di = R.clamp(usable / 2, MIN_BAND_EXTRA, maxRoomD);
        var dout = Math.min(maxRoomD, usable - di);
        band.corridorAt = [di, di + corr];
        band.rows.push({ d0: di + corr, d1: di + corr + dout, depth: dout, face: 'outer' });
        band.rows.push({ d0: 0, d1: di, depth: di, face: 'inner' });
        band.depthUsed = di + corr + dout;
      }
      band.rows.forEach(function (r) { r.band = band; r.length = band.length; });
      bands.push(band);
    }
    push('S', court.y0 - box.minY, box.w, function (t, d) { return { x: box.minX + t, y: court.y0 - d }; });
    push('E', box.maxX - court.x1, court.y1 - court.y0, function (t, d) { return { x: court.x1 + d, y: court.y0 + t }; });
    push('N', box.maxY - court.y1, box.w, function (t, d) { return { x: box.maxX - t, y: court.y1 + d }; });
    push('W', court.x0 - box.minX, court.y1 - court.y0, function (t, d) { return { x: court.x0 - d, y: court.y1 - t }; });
    return bands;
  }

  function td(band, list) { return list.map(function (p) { return band.point(p[0], p[1]); }); }
  function rectTD(band, t0, t1, d0, d1) { return td(band, [[t0, d0], [t1, d0], [t1, d1], [t0, d1]]); }

  /* ==================================================================
     3) تجهيز البرنامج: فصل الفراغات المنحوتة (دورات المياه/المخازن)
     ================================================================== */
  function prepareProgram(items, coreSpec, variant) {
    var primaries = [], carves = [];
    items.forEach(function (raw) {
      var it = Object.assign({}, raw);
      it.carves = [];
      if (it.kind === 'wc') carves.push(it); else primaries.push(it);
    });

    /* دورة مياه خاصة ضمن الفراغ نفسه */
    primaries.forEach(function (it) {
      if (it.bath) {
        it.carves.push({
          id: 'bath_' + it.id, name: 'دورة مياه', kind: 'wc', doorFrom: 'room',
          area: R.DEF.bath.w * R.DEF.bath.l, along: R.DEF.bath.l, deep: R.DEF.bath.w, host: it
        });
      }
    });

    /* إسناد دورات المياه المستقلة لأفضل مضيف */
    function pickHost(pref) {
      for (var i = 0; i < pref.length; i++) {
        for (var j = 0; j < primaries.length; j++) {
          if (primaries[j].id === pref[i] && primaries[j].carves.length < 2) return primaries[j];
        }
      }
      var best = null;
      primaries.forEach(function (p) {
        if (p.carves.length < 2 && p.kind !== 'core' && (!best || p.target > best.target)) best = p;
      });
      return best;
    }
    carves.forEach(function (c) {
      var pref = c.id === 'wc_guest' ? ['entry_sh', 'entry_m', 'dining', 'guest_w'] : ['family', 'dining', 'bed', 'master'];
      var host = pickHost(pref);
      if (!host) { primaries.push(c); return; }
      host.carves.push({
        id: c.id, name: c.name, kind: 'wc', doorFrom: 'corridor',
        area: R.DEF.bath.w * R.DEF.bath.l, along: R.DEF.bath.l, deep: R.DEF.bath.w, host: host
      });
    });

    /* الكور */
    if (coreSpec) {
      var coreItem = {
        id: 'core', name: coreSpec.withElevator ? 'سلم + مصعد + ردهة' : 'بيت السلم',
        kind: 'core', zone: 0, color: P.CATALOG.core.color, area: coreSpec.area, target: coreSpec.area,
        minW: coreSpec.w, fixedW: coreSpec.w, fixedD: coreSpec.l, vent: false, carves: [], core: true,
        spec: coreSpec
      };
      var at = variant.core === 'entry' ? 0 : Math.min(1, primaries.length);
      primaries.splice(at, 0, coreItem);
    }

    /* المساحة المستهدفة تشمل ما سيُنحت منها */
    primaries.forEach(function (p) {
      p.carveArea = p.carves.reduce(function (s, c) { return s + c.area; }, 0);
    });
    return primaries;
  }

  /* ==================================================================
     4) ملء الحلقة
     ================================================================== */
  function fillRing(rows, items, bands) {
    var slots = [], corridors = [], leftovers = [], queue = items.slice(), minW = R.DEF.roomMinWidth;

    var used = {};

    rows.forEach(function (row) {
      var band = row.band, roomDepth = row.depth;
      if (roomDepth < minW - 0.01) {
        leftovers.push({ band: band, t0: 0, t1: band.length, d0: row.d0, d1: row.d1 });
        return;
      }
      var t = 0, guard = 0, rowSlots = [];
      function widthOf(it) {
        var need = it.target + (it.carveArea || 0);
        var w = it.fixedW ? Math.max(it.fixedW, need / roomDepth) : need / roomDepth;
        w = Math.max(w, it.minW || minW, minW);
        if (it.carves.length) w = Math.max(w, it.carves[0].along + 1.10);
        if (it.carves.length > 1) w = Math.max(w, it.carves[0].along + it.carves[1].along + 1.10);
        return w;
      }
      while (queue.length && guard++ < 300) {
        var remain = band.length - t;
        if (remain < minW - 0.01) break;
        /* نأخذ أول فراغ يتسع؛ وإن لم يتسع الأول نبحث عن أقرب فراغ مناسب حفاظًا على الترتيب */
        var pick = -1, w = 0;
        for (var qi = 0; qi < queue.length; qi++) {
          var cand = queue[qi];
          if (cand.core && roomDepth < 3.0) continue;
          var cw = widthOf(cand);
          if (cw <= remain + 0.01) { pick = qi; w = cw; break; }
          if (qi === 0 && remain >= Math.max(cand.minW || minW, minW) * 1.15 && !cand.fixedW) {
            pick = 0; w = remain; break;                       // يقبل الانضغاط ضمن الحد الأدنى
          }
        }
        if (pick < 0) break;
        var it = queue[pick];
        if (!it.fixedW && band.length - (t + w) < minW && band.length - (t + w) > 0.02) w = band.length - t;
        var s = {
          item: it, band: band, row: row, t0: t, t1: t + w,
          d0: row.d0, d1: row.d1, w: w, d: roomDepth,
          innerFace: row.face === 'inner' ? 'court' : 'corridor'
        };
        slots.push(s); rowSlots.push(s); queue.splice(pick, 1); t += w;
      }
      /* معايرة: توزيع البقية على الفراغات المرنة بحد أقصى 40% تمدّد */
      var left = band.length - t;
      if (rowSlots.length && left > 0.05) {
        var flexW = rowSlots.reduce(function (a2, s2) { return a2 + (s2.item.fixedW ? 0 : s2.w); }, 0);
        var grow = flexW > 0 ? Math.min(left, flexW * 0.40) : 0;
        var kk = flexW > 0 ? (flexW + grow) / flexW : 1, acc = 0;
        rowSlots.forEach(function (s2) {
          if (!s2.item.fixedW) s2.w = s2.w * kk;
          s2.t0 = acc; acc += s2.w; s2.t1 = acc;
        });
        if (band.length - acc > 0.3) leftovers.push({ band: band, t0: acc, t1: band.length, d0: row.d0, d1: row.d1 });
      } else if (left > 0.3) {
        leftovers.push({ band: band, t0: t, t1: band.length, d0: row.d0, d1: row.d1 });
      }
    });
    slots.forEach(function (s2) {
      var k2 = s2.band.side;
      used[k2] = Math.max(used[k2] || 0, s2.t1);
    });
    bands.forEach(function (band) {
      var ext = used[band.side] || 0;
      if (ext < 1.0) return;                                   // شريط بلا فراغات: لا ممر
      var c = band.corridorAt;
      var full = ext > band.length - 1.2 ? band.length : ext;  // امتداد الممر حتى آخر فراغ
      corridors.push({ band: band, poly: rectTD(band, 0, full, c[0], c[1]), depth: c[1] - c[0], length: full });
    });
    return { slots: slots, corridors: corridors, leftovers: leftovers, unplaced: queue };
  }

  /* ==================================================================
     5) النحت داخل الفراغ (دورة مياه / مخزن) — في فضاء (t,d)
     ================================================================== */
  function applyCarves(slot) {
    var it = slot.item, out = { carves: [], remainder: null, minDim: Math.min(slot.w, slot.d) };
    var list = (it.carves || []).slice(0, 2);
    var w = slot.w, dep = slot.d, t0 = slot.t0, t1 = slot.t1;
    /* النحت دائمًا على الجهة الملاصقة للممر */
    var inner = slot.row && slot.row.face === 'inner';
    var d0 = inner ? slot.d1 : slot.d0, d1 = inner ? slot.d0 : slot.d1;
    var sgn = inner ? -1 : 1;
    var A = null, Bc = null;

    /* استراتيجية 1: نحت ركني (2.70 على امتداد الجدار × 1.80 عمقًا)
       استراتيجية 2: نحت طرفي بكامل عمق الفراغ (1.80 عرضًا × عمق الفراغ) */
    var freeW = w;
    list.forEach(function (c, i) {
      var along = c.along, deep = c.deep, mode = 'corner';
      if (freeW - along >= 1.10 && dep - deep >= R.DEF.roomMinWidth) {
        // يتسع النحت الركني كما هو
      } else if (dep >= 1.75 && freeW - Math.max(1.80, c.area / dep) >= R.DEF.roomMinWidth) {
        mode = 'end';
        along = R.clamp(c.area / dep, 1.80, Math.max(1.80, freeW - R.DEF.roomMinWidth));
        deep = dep;                                   // بكامل عمق الفراغ
      } else {
        along = Math.min(c.along, freeW - 1.10);
        deep = Math.min(c.deep, dep - R.DEF.roomMinWidth);
        if (along < 1.55 || deep < 1.55) { c.skipped = true; out.skipped = (out.skipped || []).concat([c]); return; }
        c.reduced = true;
      }
      if (mode === 'end') c.fullDepth = true;
      var rec = { def: c, along: along, deep: deep, mode: mode };
      if (!A) { A = rec; freeW -= along; }
      else if (!Bc && (freeW - along) >= 1.10) { Bc = rec; freeW -= along; }
      else { c.skipped = true; out.skipped = (out.skipped || []).concat([c]); }
    });

    /* هندسة النحت في فضاء (t,d) */
    var wa = A ? A.along : 0, wb = Bc ? Bc.along : 0;
    var da = (A && A.mode === 'corner') ? A.deep : 0;
    var db = (Bc && Bc.mode === 'corner') ? Bc.deep : 0;
    if (A) A.rect = A.mode === 'end'
      ? [t0, t0 + wa, Math.min(slot.d0, slot.d1), Math.max(slot.d0, slot.d1)]
      : [t0, t0 + wa, Math.min(d0, d0 + sgn * A.deep), Math.max(d0, d0 + sgn * A.deep)];
    if (Bc) Bc.rect = Bc.mode === 'end'
      ? [t1 - wb, t1, Math.min(slot.d0, slot.d1), Math.max(slot.d0, slot.d1)]
      : [t1 - wb, t1, Math.min(d0, d0 + sgn * Bc.deep), Math.max(d0, d0 + sgn * Bc.deep)];

    var rt0 = t0 + (A && A.mode === 'end' ? wa : 0);
    var rt1 = t1 - (Bc && Bc.mode === 'end' ? wb : 0);
    var ca = (A && A.mode === 'corner') ? wa : 0;
    var cb = (Bc && Bc.mode === 'corner') ? wb : 0;
    out.carves = [A, Bc].filter(Boolean);

    var pts = [];
    pts.push([rt0 + ca, d0]);
    pts.push([rt1 - cb, d0]);
    if (cb > 0) { pts.push([rt1 - cb, d0 + sgn * db]); pts.push([rt1, d0 + sgn * db]); }
    pts.push([rt1, d1]); pts.push([rt0, d1]);
    if (ca > 0) { pts.push([rt0, d0 + sgn * da]); pts.push([rt0 + ca, d0 + sgn * da]); }
    out.remainderTD = pts;
    out.minDim = Math.min(rt1 - rt0 - ca - cb > 0 ? Math.max(rt1 - rt0 - ca - cb, Math.min(rt1 - rt0, dep - Math.max(da, db))) : rt1 - rt0,
      dep - Math.max(da, db) > 0.01 ? dep - Math.max(da, db) : dep);
    out.minDim = Math.max(0.1, Math.min(rt1 - rt0, dep - Math.max(da, db) || dep));
    if (!out.carves.length) {
      out.remainderTD = [[t0, slot.d0], [t1, slot.d0], [t1, slot.d1], [t0, slot.d1]];
      out.minDim = Math.min(w, dep);
      rt0 = t0; rt1 = t1; ca = 0; cb = 0;
    }

    /* الباب على الممر بين المنحوتين (بعد الجدار بـ 0.20 م) */
    var doorT = rt0 + ca + R.DEF.bath.doorOffset;
    if (doorT + 0.90 > rt1 - cb) doorT = Math.max(rt0 + ca + 0.05, (rt0 + ca + rt1 - cb) / 2 - 0.45);
    out.doorTD = [[doorT, d0], [Math.min(doorT + 0.90, rt1 - cb - 0.05), d0]];
    return out;
  }

  /* أثاث دورة المياه: مغسلة ← كرسي ← مرشة على الضلع الأطول 2.70 بمقياس 0.90 */
  function fixturesTD(rect, doorFrom, doorAtD0, alongDepth) {
    if (alongDepth) return fixturesAlongDepth(rect, doorAtD0);
    var b = R.DEF.bath, t0 = rect[0], t1 = rect[1], d0 = rect[2], d1 = rect[3];
    var doorD = doorAtD0 ? d0 : d1;                       // جهة الباب
    var wallD = doorAtD0 ? d1 : d0;                       // الأثاث على الجدار المقابل
    var inward = doorAtD0 ? -1 : 1;
    var along = t1 - t0, n = Math.min(3, Math.max(1, Math.floor(along / b.fixture + 0.05)));
    var out = [], depth = 0.60;
    for (var i = 0; i < n; i++) {
      var a0 = t0 + i * b.fixture + 0.05, a1 = t0 + (i + 1) * b.fixture - 0.05;
      if (a1 > t1) break;
      out.push({
        name: b.order[i],
        rect: [a0, a1, Math.min(wallD, wallD + inward * depth) + 0.04, Math.max(wallD, wallD + inward * depth) - 0.04]
      });
    }
    out.door = [t0 + b.doorOffset, Math.min(t0 + b.doorOffset + 0.80, t1 - 0.05), doorD];
    return out;
  }

  /* أثاث دورة المياه الطرفية: الأثاث موزّع على الضلع الأطول (اتجاه العمق) */
  function fixturesAlongDepth(rect, doorAtD0) {
    var b = R.DEF.bath, t0 = rect[0], t1 = rect[1], d0 = rect[2], d1 = rect[3];
    var span = d1 - d0, n = Math.min(3, Math.max(1, Math.floor(span / b.fixture + 0.05)));
    var out = [], depth = 0.60, wallT = t1;                 // الأثاث على الجدار البعيد عن الفراغ
    for (var i = 0; i < n; i++) {
      var a0 = d0 + i * b.fixture + 0.05, a1 = d0 + (i + 1) * b.fixture - 0.05;
      if (a1 > d1) break;
      out.push({ name: b.order[i], rect: [wallT - depth + 0.04, wallT - 0.04, a0, a1] });
    }
    var dd = doorAtD0 ? d0 : d1;
    out.door = [t0 + b.doorOffset, Math.min(t0 + b.doorOffset + 0.80, t1 - 0.05), dd];
    return out;
  }

  /* ==================================================================
     6) هندسة السلم داخل الكور
     ================================================================== */
  function stairGeometry(slot, stair, spec) {
    var band = slot.band, s = R.DEF.stair, f = stair.flights;
    var t0 = slot.t0 + 0.10, d0 = slot.d0 + 0.10;
    var lines = [], parts = [];
    var wTotal = f * s.flightW + (f - 1) * s.wellW;
    var run = stair.runLength, needD = run + 2 * s.landing;
    var availT = slot.w - 0.20, availD = slot.d - 0.20;
    var elevRect = null;
    if (spec && spec.withElevator) {
      elevRect = [slot.t1 - R.DEF.elev.w - 0.10, slot.t1 - 0.10, slot.d0 + 0.10, slot.d0 + 0.10 + R.DEF.elev.d];
      availT -= (R.DEF.elev.w + 0.20);
    }
    var sc = Math.min(1, availT / wTotal), scD = Math.min(1, availD / needD);
    for (var i = 0; i < f; i++) {
      var ft0 = t0 + i * (s.flightW + s.wellW) * sc, ft1 = ft0 + s.flightW * sc;
      var fd0 = d0 + s.landing * scD, fd1 = fd0 + run * scD;
      parts.push({ rect: [ft0, ft1, fd0, fd1], dir: i % 2 ? -1 : 1 });
      var n = stair.stepsPerFlight - 1;
      for (var k = 1; k <= n; k++) {
        var dd = fd0 + (fd1 - fd0) * k / (n + 1);
        lines.push([[ft0, dd], [ft1, dd]]);
      }
    }
    return { steps: lines, flights: parts, elev: elevRect, landings: [[t0, t0 + wTotal * sc, d0, d0 + s.landing * scD]] };
  }

  /* ==================================================================
     7) بناء مقترح كامل
     ================================================================== */
  function buildProposal(ctx, variant) {
    var envPolyW = ctx.envelope;
    var angle = ctx.angle !== undefined ? ctx.angle : G.dominantAngle(envPolyW);
    var frame = G.makeFrame(G.centroid(envPolyW), angle);
    var envLocal = frame.polyToLocal(envPolyW);
    var B = G.bbox(envLocal), envArea = G.area(envLocal);
    var corrW = Math.max(R.DEF.corridorMin, ctx.corridorWidth || 1.30);
    var entrySide = ctx.entrySide || 'S';
    var opposite = { S: 'N', N: 'S', E: 'W', W: 'E' }[entrySide];

    /* البصمة المطلوبة: أقل من (النسبة المسموحة، حيّز الارتداد، حاجة البرنامج) */
    var progNeed = ctx.items.reduce(function (t, i) { return t + (i.area || 0); }, 0);
    progNeed = progNeed * (1 + (ctx.circulationFactor === undefined ? 0.32 : ctx.circulationFactor)) + (ctx.core ? ctx.core.area : 0);
    if (ctx.fillRatio) progNeed = Infinity;                 // المصمم يريد استغلال كامل النسبة
    var Freq = Math.min(ctx.allowedArea, envArea, Math.max(progNeed, R.DEF.unitMinArea));

    var ring = fitEnvelope(B, Freq, corrW, variant, entrySide, ctx.roomDepth || 4.80);
    var box = ring.box, court = ring.court;
    var bands = buildBands(box, court, corrW);
    if (!bands.length) return null;

    var startIdx = 0;
    bands.forEach(function (b, i) { if (b.side === entrySide) startIdx = i; });
    var ordered = bands.slice(startIdx).concat(bands.slice(0, startIdx));
    if (variant.dir === 'cw' && ordered.length > 2) ordered = [ordered[0]].concat(ordered.slice(1).reverse());

    /* ترتيب الصفوف: الصف الخارجي (على الواجهة) أولًا داخل كل شريط */
    var rows = [];
    if (variant.rowOrder === 'outerFirst') {
      ordered.forEach(function (b) { b.rows.filter(function (r) { return r.face === 'outer'; }).forEach(function (r) { rows.push(r); }); });
      ordered.forEach(function (b) { b.rows.filter(function (r) { return r.face === 'inner'; }).forEach(function (r) { rows.push(r); }); });
    } else {
      ordered.forEach(function (b) { b.rows.forEach(function (r) { rows.push(r); }); });
    }

    /* البرنامج */
    var items = prepareProgram(ctx.items, ctx.core, variant);
    var capacity = 0;
    rows.forEach(function (r) { if (r.depth >= R.DEF.roomMinWidth) capacity += r.length * r.depth; });
    var coreArea = ctx.core ? ctx.core.w * Math.min(ctx.core.l, rows[0] ? rows[0].depth : ctx.core.l) : 0;
    var flex = items.filter(function (i) { return !i.core; });
    var sumT = flex.reduce(function (s2, i) { return s2 + i.area + (i.carveArea || 0); }, 0);
    var k = sumT > 0 ? Math.max(0.45, (capacity - coreArea) / sumT) : 1;
    flex.forEach(function (i) { i.target = Math.max(R.DEF.roomMinArea, i.area * k); });

    var fill = fillRing(rows, items, ordered);

    /* ---- بناء الكيانات الهندسية ---- */
    var courtTD = court.degenerate ? null : G.rect(court.x0, court.y0, court.w, court.h);
    var massLocal = G.clipToConvex(G.rect(box.minX, box.minY, box.w, box.h), envLocal) || G.rect(box.minX, box.minY, box.w, box.h);
    var rooms = [], wcs = [], stairDraw = null, skippedBaths = [];

    fill.slots.forEach(function (slot) {
      var it = slot.item, band = slot.band;
      var cv = applyCarves(slot);
      if (cv.skipped && cv.skipped.length) skippedBaths.push(it.name);
      var roomLocal = td(band, cv.remainderTD);
      var clipped = G.clipToConvex(roomLocal, massLocal) || roomLocal;
      var a = G.area(clipped);
      var ventFac = G.touchLength(clipped, massLocal, 0.12);
      var ventCrt = courtTD ? G.touchLength(clipped, courtTD, 0.12) : 0;
      var room = {
        id: it.id, name: it.name, kind: it.kind, zone: it.zone, color: it.color,
        target: +(it.target || it.area).toFixed(2), area: +a.toFixed(2),
        w: +slot.w.toFixed(2), d: +slot.d.toFixed(2), minDim: +cv.minDim.toFixed(2),
        band: band.side, needsVent: !!it.vent, ventLen: +(ventFac + ventCrt).toFixed(2),
        ventilated: (ventFac + ventCrt) >= 1.0,
        ventSource: ventFac >= 1.0 ? 'واجهة' : (ventCrt >= 1.0 ? 'منور/فناء' : '—'),
        polyLocal: clipped, poly: frame.polyToWorld(clipped), core: !!it.core,
        door: { a: frame.toWorld(band.point(cv.doorTD[0][0], cv.doorTD[0][1])), b: frame.toWorld(band.point(cv.doorTD[1][0], cv.doorTD[1][1])) }
      };
      room.issues = R.checkRoom(room);
      rooms.push(room);

      cv.carves.forEach(function (c) {
        var rct = c.rect, pl = rectTD(band, rct[0], rct[1], rct[2], rct[3]);
        var clw = G.clipToConvex(pl, massLocal) || pl;
        var doorAtD0 = (slot.row && slot.row.face === 'inner') ? (c.def.doorFrom === 'room') : (c.def.doorFrom === 'corridor');
        var fx = fixturesTD(rct, c.def.doorFrom, doorAtD0, !!c.def.fullDepth);
        wcs.push({
          id: c.def.id, name: c.def.name, of: it.name, kind: 'wc',
          w: +(rct[1] - rct[0]).toFixed(2), d: +(rct[3] - rct[2]).toFixed(2),
          area: +G.area(clw).toFixed(2), reduced: !!c.def.reduced,
          poly: frame.polyToWorld(clw), polyLocal: clw,
          fullDepth: !!c.def.fullDepth,
          fixtures: fx.map(function (f) {
            return { name: f.name, poly: frame.polyToWorld(rectTD(band, f.rect[0], f.rect[1], f.rect[2], f.rect[3])) };
          }),
          door: {
            a: frame.toWorld(band.point(fx.door[0], fx.door[2])),
            b: frame.toWorld(band.point(fx.door[1], fx.door[2])),
            from: c.def.doorFrom
          }
        });
      });

      if (it.core && ctx.stair) {
        var sg = stairGeometry(slot, ctx.stair, ctx.core);
        stairDraw = {
          steps: sg.steps.map(function (l) { return [frame.toWorld(band.point(l[0][0], l[0][1])), frame.toWorld(band.point(l[1][0], l[1][1]))]; }),
          flights: sg.flights.map(function (f) { return frame.polyToWorld(rectTD(band, f.rect[0], f.rect[1], f.rect[2], f.rect[3])); }),
          elev: sg.elev ? frame.polyToWorld(rectTD(band, sg.elev[0], sg.elev[1], sg.elev[2], sg.elev[3])) : null,
          info: ctx.stair
        };
      }
    });

    var corridors = fill.corridors.map(function (c) {
      var cl = G.clipToConvex(c.poly, massLocal) || c.poly;
      return { band: c.band.side, poly: frame.polyToWorld(cl), polyLocal: cl, area: +G.area(cl).toFixed(2), width: +c.depth.toFixed(2) };
    });
    var terraces = fill.leftovers.map(function (l) {
      var pl = rectTD(l.band, l.t0, l.t1, l.d0, l.d1);
      var cl = G.clipToConvex(pl, massLocal) || pl;
      return { poly: frame.polyToWorld(cl), area: +G.area(cl).toFixed(2), band: l.band.side };
    }).filter(function (t) { return t.area > 1.2; });

    /* ---- المؤشرات والتقييم ---- */
    var roomsArea = rooms.reduce(function (s, r) { return s + r.area; }, 0);
    var wcArea = wcs.reduce(function (s, r) { return s + r.area; }, 0);
    var corrArea = corridors.reduce(function (s, r) { return s + r.area; }, 0);
    var built = roomsArea + wcArea + corrArea;
    var yardArea = ring.yards.reduce(function (s2, y) { return s2 + y.area; }, 0);
    var footprint = box.w * box.h - (court.area || 0);

    var score = 0, notes = [];
    var needV = rooms.filter(function (r) { return r.needsVent; });
    var ventPct = needV.length ? needV.filter(function (r) { return r.ventilated; }).length / needV.length : 1;
    score += ventPct * 40;
    var devS = 0, devN = 0;
    rooms.forEach(function (r) { if (!r.core && r.target > 0) { devS += Math.abs(r.area - r.target) / r.target; devN++; } });
    score += Math.max(0, 22 * (1 - Math.min(1, devN ? devS / devN : 1)));
    var viol = rooms.reduce(function (s, r) { return s + r.issues.length; }, 0);
    score -= viol * 5; score -= fill.unplaced.length * 12;
    var cr = built > 0 ? corrArea / built : 1;
    score += Math.max(0, 16 * (1 - Math.min(1, cr / 0.20)));
    var ratioDev = Freq > 0 ? Math.abs(footprint - Freq) / Freq : 1;
    score += Math.max(0, 22 * (1 - Math.min(1, ratioDev / 0.12)));
    wcs.forEach(function (w) { if (w.reduced) score -= 2; });

    if (fill.unplaced.length) notes.push('لم تُوزَّع: ' + fill.unplaced.map(function (u) { return u.name; }).join('، ') + ' — قلّل عدد الفراغات أو كبّر الحيّز');
    if (court.degenerate) notes.push('الحيّز ضيّق على الفناء: اعتُمد محور حركة على الضلع الطويل والتهوية من الواجهات مباشرة');
    else notes.push((court.area >= 20 ? 'فناء داخلي' : 'منور') + ' ' + court.w.toFixed(2) + '×' + court.h.toFixed(2) + ' = ' + court.area.toFixed(1) + ' م²');
    if (yardArea > 2) notes.push('أفنية خارجية (ارتداد إضافي) بمساحة ' + yardArea.toFixed(1) + ' م² حول الكتلة');
    wcs.forEach(function (w) { if (w.reduced) notes.push('دورة مياه ' + w.of + ': ' + w.w + '×' + w.d + ' م (أصغر من 1.80×2.70 القياسية)'); });
    if (skippedBaths.length) { notes.push('تعذّر إدراج دورة مياه داخل: ' + skippedBaths.join('، ') + ' — زد عمق الشريط أو مساحة الفراغ'); score -= skippedBaths.length * 4; }

    return {
      key: variant.key, label: variant.label, variant: variant,
      frame: frame, envLocal: envLocal, envelope: envPolyW, box: box,
      rooms: rooms, wcs: wcs, corridors: corridors, terraces: terraces, stair: stairDraw,
      court: court.degenerate ? null : {
        poly: frame.polyToWorld(courtTD), area: +court.area.toFixed(2),
        w: +court.w.toFixed(2), h: +court.h.toFixed(2),
        type: court.area >= 20 ? 'فناء داخلي' : 'منور'
      },
      yards: ring.yards.map(function (y) {
        return { name: y.name, area: y.area, poly: frame.polyToWorld(G.rect(y.rect[0], y.rect[1], y.rect[2], y.rect[3])) };
      }),
      mass: frame.polyToWorld(massLocal), massLocal: massLocal,
      unplaced: fill.unplaced,
      metrics: {
        envelopeArea: +envArea.toFixed(2), footprint: +footprint.toFixed(2),
        allowedArea: +ctx.allowedArea.toFixed(2), builtArea: +built.toFixed(2),
        roomsArea: +roomsArea.toFixed(2), wcArea: +wcArea.toFixed(2),
        corridorArea: +corrArea.toFixed(2), corridorRatio: +(cr * 100).toFixed(1),
        ventPct: +(ventPct * 100).toFixed(0), violations: viol, courtArea: +(court.area || 0).toFixed(2),
        yardArea: +yardArea.toFixed(2), massW: +box.w.toFixed(2), massH: +box.h.toFixed(2),
        required: +Freq.toFixed(2)
      },
      score: +score.toFixed(1), notes: notes
    };
  }

  var VARIANTS = [
    { key: 'A', label: 'أ — فناء مركزي / دوران يمين', court: 'center', dir: 'ccw', core: 'after-entry', rowOrder: 'byBand', shift: 0 },
    { key: 'B', label: 'ب — فناء خلفي / الكور عند المدخل', court: 'rear', dir: 'ccw', core: 'entry', rowOrder: 'byBand', shift: 0 },
    { key: 'C', label: 'ج — منور جانبي يمين / دوران يسار', court: 'right', dir: 'cw', core: 'after-entry', rowOrder: 'byBand', shift: 0.5 },
    { key: 'D', label: 'د — منور جانبي يسار / الكور عند المدخل', court: 'left', dir: 'cw', core: 'entry', rowOrder: 'byBand', shift: -0.5 },
    { key: 'E', label: 'هـ — فناء أمامي مطل على الشارع', court: 'front', dir: 'ccw', core: 'entry', rowOrder: 'byBand', shift: 0 },
    { key: 'F', label: 'و — فناء مركزي / الواجهات أولًا', court: 'center', dir: 'ccw', core: 'entry', rowOrder: 'outerFirst', shift: 0 },
    { key: 'G', label: 'ز — فناء خلفي / الواجهات أولًا', court: 'rear', dir: 'cw', core: 'after-entry', rowOrder: 'outerFirst', shift: 0 },
    { key: 'H', label: 'ح — كتلة مزاحة يمينًا / فناء مركزي', court: 'center', dir: 'ccw', core: 'entry', rowOrder: 'byBand', shift: 0.9 }
  ];

  function generate(ctx, count) {
    var out = [];
    VARIANTS.forEach(function (v) {
      try { var p = buildProposal(ctx, v); if (p) out.push(p); }
      catch (e) { if (global.console) console.warn('تعذّر توليد المقترح ' + v.key + ': ' + e.message); }
    });
    out.sort(function (a, b) { return b.score - a.score; });
    return out.slice(0, count || 6);
  }

  global.LayoutEngine = { generate: generate, buildProposal: buildProposal, VARIANTS: VARIANTS, fitEnvelope: fitEnvelope, buildBands: buildBands };
})(typeof window !== 'undefined' ? window : globalThis);
