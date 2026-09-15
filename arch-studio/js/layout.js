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
    /* تقريب عمق الشريط ليعطي عمق فراغ بلا كسور (4.00 / 5.00 / 3.60 …) */
    var wl = (variant._wallLoss || 0.30);
    var rdSnap = P.snapDepth(d - corrW - wl, 0.60);
    if (rdSnap >= MIN_BAND_EXTRA && rdSnap + corrW + wl <= Math.min(w, h) / 2 - 0.5) d = rdSnap + corrW + wl;

    /* أبعاد الفناء: حرة مع احترام 2.00 × 3.00 كحد أدنى */
    var cw = w - 2 * d, ch = h - 2 * d, degenerate = false;
    if (variant._courtMode === 'none') degenerate = true;
    var maxCW = w - 2 * minBand, maxCH = h - 2 * minBand;
    if (maxCW < R.DEF.lightwellMinW || maxCH < R.DEF.lightwellMinD) {
      degenerate = true; cw = 0; ch = 0;
    } else {
      var Ac = Math.max(0, w * h - F);
      if (variant._courtArea > 0) Ac = variant._courtArea;      // مساحة يحددها المصمم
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
      /* بدون فناء أو الحيّز ضيّق: محور الحركة على الضلع الطويل، فينتج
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
    if (variant._courtPt) {                                     // موقع يحدده المصمم بنقرة
      cx = R.clamp(variant._courtPt.x - cw / 2, box.minX + minBand, box.maxX - minBand - cw);
      cy = R.clamp(variant._courtPt.y - ch / 2, box.minY + minBand, box.maxY - minBand - ch);
    }

    /* تقريب عمق كل شريط على حدة ليخرج بأبعاد بلا كسور (4.00 / 5.00 / 3.60 …) */
    var GOOD = 3.60;                                     // أقل عمق فراغ مقبول
    function snapGap(g, forceGood) {
      var rd = g - corrW - wl;                           // العمق الصافي للفراغ
      if (rd < MIN_BAND_EXTRA - 0.01) return g;          // شريط ضحل جدًا: يُترك كما هو
      var sn = P.snapDepth(rd, 0.70);
      if (forceGood && sn < GOOD) sn = GOOD;             // ارفعه إلى 3.60 صافي إن أمكن
      return Math.max(corrW + MIN_BAND_EXTRA, sn + corrW + wl);
    }
    function tryGaps(force) {
      var g2 = [snapGap(cy - box.minY, force), snapGap(box.maxY - (cy + ch), force),
                snapGap(cx - box.minX, force), snapGap(box.maxX - (cx + cw), force)];
      var nw = box.w - g2[2] - g2[3], nh = box.h - g2[0] - g2[1];
      return (nw >= R.DEF.lightwellMinW && nh >= R.DEF.lightwellMinD) ? { g: g2, w: nw, h: nh } : null;
    }
    var got = tryGaps(true) || tryGaps(false);
    if (got) {
      cx = box.minX + got.g[2]; cy = box.minY + got.g[0]; cw = got.w; ch = got.h;
    }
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
        var dout = P.snapDepth(R.clamp(usable / 2, MIN_BAND_EXTRA, maxRoomD), 0.70);
        dout = R.clamp(dout, MIN_BAND_EXTRA, Math.min(maxRoomD, usable - MIN_BAND_EXTRA));
        var di = usable - dout;
        band.corridorAt = [di, di + corr];
        band.rows.push({ d0: di + corr, d1: D, depth: D - di - corr, face: 'outer' });
        band.rows.push({ d0: 0, d1: di, depth: di, face: 'inner' });
        band.depthUsed = D;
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

  /* المساحة الصافية: خصم نصف الجدار الداخلي (0.10) من كل ضلع،
     وسمك الجدار الخارجي كاملًا من الأضلاع الواقعة على واجهة المبنى */
  function netRectTD(band, t0, t1, d0, d1, massLocal, extWall) {
    var half = R.DEF.partitionIn / 2, ins = [];
    var sides = [
      { key: 't0', mid: [t0, (d0 + d1) / 2] }, { key: 't1', mid: [t1, (d0 + d1) / 2] },
      { key: 'd0', mid: [(t0 + t1) / 2, d0] }, { key: 'd1', mid: [(t0 + t1) / 2, d1] }
    ];
    var o = {};
    sides.forEach(function (sd) {
      var wp = band.point(sd.mid[0], sd.mid[1]);
      var onFace = massLocal ? G.distToBoundary(wp, massLocal) < 0.06 : false;
      o[sd.key] = onFace ? extWall : half;
    });
    var sgnT = t1 > t0 ? 1 : -1, sgnD = d1 > d0 ? 1 : -1;
    var nt0 = t0 + sgnT * o.t0, nt1 = t1 - sgnT * o.t1;
    var nd0 = d0 + sgnD * o.d0, nd1 = d1 - sgnD * o.d1;
    if ((nt1 - nt0) * sgnT <= 0.05 || (nd1 - nd0) * sgnD <= 0.05) return null;
    return {
      rect: [nt0, nt1, nd0, nd1],
      w: Math.abs(nt1 - nt0), d: Math.abs(nd1 - nd0),
      area: Math.abs((nt1 - nt0) * (nd1 - nd0)),
      poly: rectTD(band, nt0, nt1, nd0, nd1)
    };
  }
  function rectTD(band, t0, t1, d0, d1) { return td(band, [[t0, d0], [t1, d0], [t1, d1], [t0, d1]]); }

  /* ==================================================================
     3) تجهيز البرنامج: فصل الفراغات المنحوتة (دورات المياه/المخازن)
     ================================================================== */
  function prepareProgram(items, coreSpec, variant) {
    var primaries = items.map(function (raw) {
      var it = Object.assign({}, raw);
      it.blocks = [];
      var parts = P.wetParts(it.wet);
      if (parts.length) {
        if (it.wet === 'guest') {
          /* مغاسل + دورة مياه بكرسي فقط، متلاصقتان في ركن واحد (كما بالمخططات) */
          it.blocks.push({ at: 't0', parts: parts.map(function (x) { return Object.assign({}, x); }), group: 'guest' });
        } else if (it.wet === 'suite') {
          /* دورة مياه متكاملة في ركن وغرفة الملابس في الركن المقابل */
          it.blocks.push({ at: 't0', parts: [Object.assign({}, parts[0])] });
          it.blocks.push({ at: 't1', parts: [Object.assign({}, parts[1])] });
        } else {
          it.blocks.push({ at: 't0', parts: [Object.assign({}, parts[0])] });
        }
      }
      it.blockArea = it.blocks.reduce(function (s2, bl) {
        return s2 + bl.parts.reduce(function (s3, pt2) { return s3 + pt2.w * pt2.d; }, 0);
      }, 0);
      return it;
    });

    /* الكور */
    if (coreSpec) {
      var coreItem = {
        id: 'core', name: coreSpec.withElevator ? 'سلم + مصعد' : 'بيت السلم',
        kind: 'core', zone: 0, color: P.CATALOG.core.color, area: coreSpec.area, target: coreSpec.area,
        minW: coreSpec.w, fixedW: coreSpec.w, fixedD: coreSpec.l, vent: false, blocks: [], blockArea: 0,
        core: true, spec: coreSpec
      };
      var at = variant.core === 'entry' ? 0 : Math.min(1, primaries.length);
      primaries.splice(at, 0, coreItem);
    }
    primaries.forEach(function (x) { x.carveArea = x.blockArea || 0; x.carves = x.carves || []; });
    return primaries;
  }

  /* ==================================================================
     4) ملء الحلقة
     ================================================================== */
  function fillRing(rows, items, bands, coreAt, wallLoss) {
    wallLoss = wallLoss || 0.30;
    var slots = [], corridors = [], leftovers = [], queue = items.slice(), minW = R.DEF.roomMinWidth;
    /* موقع الكور المحدد يدويًا: يُحجز في طرف الشريط المطلوب */
    var coreItem = null;
    if (coreAt) {
      for (var ci = 0; ci < queue.length; ci++) {
        if (queue[ci].core) { coreItem = queue.splice(ci, 1)[0]; break; }
      }
    }

    var used = {};

    rows.forEach(function (row) {
      var band = row.band, roomDepth = row.depth;
      if (roomDepth < minW - 0.01) {
        leftovers.push({ band: band, t0: 0, t1: band.length, d0: row.d0, d1: row.d1 });
        return;
      }
      var t = 0, guard = 0, rowSlots = [], limit = band.length;
      /* حجز موقع الكور المحدد يدويًا */
      var placeCore = null;
      if (coreItem && coreAt && band.side === coreAt.side && row.face === 'outer' && roomDepth >= 3.0) {
        var cw2 = Math.max(coreItem.fixedW, coreItem.target / roomDepth);
        cw2 = Math.min(cw2, band.length * 0.6);
        if (coreAt.atStart) {
          placeCore = { t0: 0, t1: cw2 }; t = cw2;
        } else {
          placeCore = { t0: band.length - cw2, t1: band.length }; limit = band.length - cw2;
        }
        var cs = { item: coreItem, band: band, row: row, t0: placeCore.t0, t1: placeCore.t1,
                   d0: row.d0, d1: row.d1, w: cw2, d: roomDepth, innerFace: 'corridor' };
        slots.push(cs); rowSlots.push(cs); coreItem = null;
      }
      var netDepth = Math.max(1.2, roomDepth - wallLoss);      // العمق الصافي بعد الجدران
      function widthOf(it) {
        var need = (it.target || it.area || R.DEF.roomMinArea) + (it.carveArea || 0);
        if (it.fixedW) return Math.max(it.fixedW, need / roomDepth, it.minW || minW, minW);
        var w = (it.target || it.area || R.DEF.roomMinArea) / netDepth;   // العرض الصافي المطلوب
        /* الأبعاد المفضّلة: نختار الزوج الأقرب لعمق الشريط الفعلي */
        if (it.dims && it.dims.length) {
          var best = null;
          it.dims.forEach(function (pair) {
            [[pair[0], pair[1]], [pair[1], pair[0]]].forEach(function (o) {
              if (Math.abs(o[1] - netDepth) > 0.85) return;       // العمق الصافي غير مناسب
              var sc = Math.abs(o[1] - netDepth) * 1.6 + Math.abs(o[0] - w) * 0.5;
              if (!best || sc < best.sc) best = { sc: sc, w: o[0] };
            });
          });
          if (best) w = best.w;
        }
        /* عرض الشريط الرطب يُضاف لعرض الفراغ (الفراغ يبقى مستطيلًا كاملًا) */
        var strip = 0;
        (it.blocks || []).forEach(function (bl) {
          bl.parts.forEach(function (pp) { strip = Math.max(strip, pp.w); });
        });
        /* العرض الصافي يُقرَّب، ثم يُضاف نصفا الجدار الداخلي وعرض الشريط الرطب */
        w = Math.max(P.snapWidth(w), it.minW || minW, minW);
        if (it.maxW) w = Math.min(w, it.maxW);                    // لا يتجاوز البعد المُدخل
        return w + R.DEF.partitionIn + strip;
      }
      while (queue.length && guard++ < 300) {
        var remain = limit - t;
        if (remain < minW - 0.01) break;
        /* نأخذ أول فراغ يتسع؛ وإن لم يتسع الأول نبحث عن أقرب فراغ مناسب حفاظًا على الترتيب */
        var pick = -1, w = 0;
        for (var qi = 0; qi < queue.length; qi++) {
          var cand = queue[qi];
          if (cand.core && roomDepth < 3.0) continue;
          if ((cand.minDepth || 0) > roomDepth + 0.06) continue;   // عمق الشريط لا يناسب هذا الفراغ
          if (cand.maxDepth && roomDepth > cand.maxDepth + 0.06) continue;   // أعمق من البعد المُدخل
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
      var left = limit - t;
      if (rowSlots.length && left > 0.05) {
        /* التوزيع بزيادات 0.50 م حفاظًا على الأبعاد بلا كسور،
           والبقية الصغيرة تذهب لفراغ الحركة المرن (بهو/مدخل) */
        /* لا نُوسّع الفراغات ما دام هناك برنامج لم يُوزّع بعد */
        var growable = queue.length ? [] : rowSlots.filter(function (s2) { return !s2.item.fixedW && !s2.item.core; });
        var flexRooms = growable.filter(function (s2) { return s2.item.flex; });
        var rem = left, guard2 = 0;
        while (rem >= 0.5 - 1e-6 && growable.length && guard2++ < 80) {
          var pick2 = null;
          growable.forEach(function (s2) {
            var ratio = (s2.w - R.DEF.partitionIn) * netDepth / Math.max(1, s2.item.target);
            if (!pick2 || ratio < pick2.r) pick2 = { s: s2, r: ratio };
          });
          if (!pick2 || pick2.r > 1.55) break;
          var mx = pick2.s.item.maxW;
          if (mx && pick2.s.w - R.DEF.partitionIn >= mx - 0.02) { growable.splice(growable.indexOf(pick2.s), 1); continue; }
          pick2.s.w += 0.5; rem -= 0.5;
        }
        if (rem > 0.02 && rem < 0.62 && !queue.length) {
          var host2 = flexRooms[flexRooms.length - 1] || growable[growable.length - 1];
          if (host2) { host2.w += rem; rem = 0; }
        }
        var acc = placeCore && placeCore.t0 === 0 ? placeCore.t1 : 0;
        rowSlots.forEach(function (s2) {
          if (s2.item.core && placeCore) return;
          s2.t0 = acc; acc += s2.w; s2.t1 = acc;
        });
        if (limit - acc > 0.3) leftovers.push({ band: band, t0: acc, t1: limit, d0: row.d0, d1: row.d1 });
      } else if (left > 0.3) {
        leftovers.push({ band: band, t0: t, t1: limit, d0: row.d0, d1: row.d1 });
      }
    });
    if (coreItem) queue.unshift(coreItem);

    /* تمريرة ثانية متساهلة: توزيع ما تبقّى داخل الفراغات الحرة */
    if (queue.length && leftovers.length) {
      var rest = [];
      leftovers.forEach(function (lo) {
        var depth = Math.abs(lo.d1 - lo.d0), avail = lo.t1 - lo.t0, t2 = lo.t0;
        if (depth < minW - 0.01) { rest.push(lo); return; }
        var used = false, guard3 = 0;
        while (queue.length && guard3++ < 40) {
          var it2 = queue[0];
          var w2 = Math.max(it2.minW || minW, minW, (it2.target + (it2.carveArea || 0)) / depth);
          if (it2.fixedW) w2 = Math.max(w2, it2.fixedW);
          if (w2 > lo.t1 - t2 + 0.01) {
            if (lo.t1 - t2 >= Math.max(it2.minW || minW, minW)) w2 = lo.t1 - t2; else break;
          }
          slots.push({ item: it2, band: lo.band, row: { d0: lo.d0, d1: lo.d1, depth: depth, face: 'outer', band: lo.band, length: lo.band.length },
                       t0: t2, t1: t2 + w2, d0: lo.d0, d1: lo.d1, w: w2, d: depth, relaxed: true });
          queue.shift(); t2 += w2; used = true;
        }
        if (lo.t1 - t2 > 0.3) rest.push({ band: lo.band, t0: t2, t1: lo.t1, d0: lo.d0, d1: lo.d1 });
        if (!used && lo.t1 - t2 <= 0.3) rest.push(lo);
      });
      leftovers = rest;
    }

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
  /* تقسيم الحيّز إلى مستطيلات صافية:
       [شريط رطب بكامل العمق] + [الفراغ مستطيلًا كاملًا]
     الشريط الرطب يُقسَّم في العمق إلى خلايا (مغاسل/دورة مياه/ملابس/خزائن)
     فتخرج كل الفراغات مستقيمة الأضلاع بلا تكسّرات.                      */
  function applyCarves(slot) {
    var it = slot.item;
    var out = { parts: [], minDim: Math.min(slot.w, slot.d), skipped: [] };
    var w = slot.w, dep = slot.d, t0 = slot.t0, t1 = slot.t1;
    var inner = slot.row && slot.row.face === 'inner';
    var d0 = inner ? slot.d1 : slot.d0;                 // جهة الباب/الممر
    var d1 = inner ? slot.d0 : slot.d1;                 // جهة الواجهة
    var sgn = inner ? -1 : 1;
    var MIN = R.DEF.roomMinWidth;

    var blocks = it.blocks || [];
    var stripW = 0, cells = [];

    if (blocks.length) {
      /* عرض الشريط الرطب = أكبر عرض مطلوب، ولا يترك الفراغ أقل من حده الأدنى */
      var want = 0;
      blocks.forEach(function (bl) {
        bl.parts.forEach(function (pp) { want = Math.max(want, pp.w); });
      });
      stripW = Math.min(want, w - Math.max(MIN, it.minDepth || MIN));
      if (stripW < 1.45) { stripW = 0; blocks.forEach(function (bl) { out.skipped.push({ names: bl.parts.map(function (x) { return x.name; }).join(' + ') }); }); }
    }

    if (stripW > 0) {
      /* خلايا الشريط في اتجاه العمق ابتداءً من الممر */
      var seq = [];
      blocks.forEach(function (bl) { bl.parts.forEach(function (pp) { seq.push(pp); }); });
      var used = 0;
      seq.forEach(function (pp, i) {
        var need = pp.d;
        var left = dep - used;
        if (left < 1.40) { out.skipped.push({ names: pp.name }); return; }
        /* آخر خلية تأخذ الباقي إن كان معقولًا */
        var isLast = i === seq.length - 1;
        var dcell = isLast ? left : Math.min(need, left - 1.40);
        if (dcell < 1.40) dcell = Math.min(left, Math.max(1.40, need));
        if (isLast && dcell > need * 1.9 && dcell - need >= 1.40) dcell = need;   // لا نضخّم الخلية
        cells.push({ def: pp, d0: used, d1: used + dcell, w: stripW });
        used += dcell;
      });
      /* بقية العمق تصبح خزائن/مخزن صغير */
      if (dep - used >= 1.40) {
        cells.push({
          def: { id: 'closet', name: 'خزائن', kind: 'store', color: '#bcae9a' },
          d0: used, d1: dep, w: stripW, filler: true
        });
        used = dep;
      } else if (cells.length && dep - used > 0.02) {
        cells[cells.length - 1].d1 = dep;                 // نمدّ الأخيرة لملء العمق
      }
      cells.forEach(function (cc) {
        cc.rect = [t0, t0 + stripW,
          Math.min(d0 + sgn * cc.d0, d0 + sgn * cc.d1),
          Math.max(d0 + sgn * cc.d0, d0 + sgn * cc.d1)];
        cc.depth = cc.d1 - cc.d0;
        cc.reduced = cc.def.w && (stripW < cc.def.w - 0.05);
      });
      out.parts = cells;
    }

    /* الفراغ نفسه: مستطيل كامل بلا تكسّرات */
    var rt0 = t0 + stripW, rt1 = t1;
    out.remainderTD = [[rt0, slot.d0], [rt1, slot.d0], [rt1, slot.d1], [rt0, slot.d1]];
    out.minDim = Math.min(rt1 - rt0, dep);
    out.roomRectTD = { t0: rt0, t1: rt1, d0: slot.d0, d1: slot.d1, dir: sgn };
    out.furnRect = { t0: rt0 + 0.06, t1: rt1 - 0.06, d0: 0.06, d1: dep - 0.06 };

    /* الباب على الممر بعد الجدار بـ 0.20 م */
    var doorT = rt0 + R.DEF.bath.doorOffset;
    if (doorT + 0.90 > rt1) doorT = Math.max(rt0 + 0.05, (rt0 + rt1) / 2 - 0.45);
    out.doorTD = [[doorT, d0], [Math.min(doorT + 0.90, rt1 - 0.05), d0]];
    out.doorSideD = d0;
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
      var ew = (spec.elev && spec.elev.w) || R.DEF.elev.w, ed = (spec.elev && spec.elev.d) || R.DEF.elev.d;
      elevRect = [slot.t1 - ew - 0.10, slot.t1 - 0.10, slot.d0 + 0.10, slot.d0 + 0.10 + ed];
      availT -= (ew + 0.20);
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
    /* استغلال كامل النسبة: نسمح بتمدد البرنامج حتى 1.6 ضعف حاجته فقط،
       فلا تتضخم الفراغات بلا مبرر، ويذهب الفائض للفناء والأفنية الخارجية */
    if (ctx.fillRatio) progNeed = progNeed * 1.45;
    var Freq = Math.min(ctx.allowedArea, envArea, Math.max(progNeed * (ctx._boost || 1), R.DEF.unitMinArea));

    var v2 = Object.assign({}, variant, { _wallLoss: 0.10 + (ctx.wallExt || 0.20) });
    v2._courtMode = ctx.courtMode || 'auto';
    v2._courtArea = ctx.courtArea || 0;
    if (ctx.courtMode === 'manual' && ctx.courtPoint) v2._courtPt = frame.toLocal(ctx.courtPoint);
    var ring = fitEnvelope(B, Freq, corrW, v2, entrySide, (ctx.roomDepth || 4.80) + 0.10 + (ctx.wallExt || 0.20));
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
    var srcItems = ctx.items;
    if (ctx.zoneOrder && ctx.zoneOrder.length && global.Zoning) {
      var rank = {};
      ctx.zoneOrder.forEach(function (z, i) { rank[z] = i; });
      srcItems = ctx.items.slice().sort(function (a, b) {
        if ((a.unit || 0) !== (b.unit || 0)) return (a.unit || 0) - (b.unit || 0);
        var ra = rank[global.Zoning.zoneOf(a.id).id], rb = rank[global.Zoning.zoneOf(b.id).id];
        ra = ra === undefined ? 9 : ra; rb = rb === undefined ? 9 : rb;
        if (ra !== rb) return ra - rb;
        return (b.area || 0) - (a.area || 0);
      });
    }
    var items = prepareProgram(srcItems, ctx.core, variant);
    var capacity = 0;
    rows.forEach(function (r) { if (r.depth >= R.DEF.roomMinWidth) capacity += r.length * r.depth; });
    var coreArea = ctx.core ? ctx.core.w * Math.min(ctx.core.l, rows[0] ? rows[0].depth : ctx.core.l) : 0;
    var flex = items.filter(function (i) { return !i.core; });
    var sumT = flex.reduce(function (s2, i) { return s2 + i.area + (i.carveArea || 0); }, 0);
    var k = sumT > 0 ? R.clamp((capacity - coreArea) / sumT, 0.45, 1.45) : 1;
    flex.forEach(function (i) { i.target = Math.max(R.DEF.roomMinArea, i.area * k); });

    /* موقع الكور المحدد بنقطة على المخطط */
    var coreAt = null;
    if (ctx.corePoint) {
      var lp = frame.toLocal(ctx.corePoint), best = null;
      ordered.forEach(function (bd) {
        for (var tt = 0; tt <= bd.length; tt += Math.max(0.5, bd.length / 24)) {
          var q = bd.point(tt, bd.depth / 2);
          var dd2 = G.dist(q, lp);
          if (!best || dd2 < best.d) best = { d: dd2, side: bd.side, t: tt, len: bd.length };
        }
      });
      if (best) coreAt = { side: best.side, t: best.t, atStart: best.t < best.len / 2 };
    }

    var fill = fillRing(rows, items, ordered, coreAt, 0.10 + (ctx.wallExt || 0.20));

    /* ---- بناء الكيانات الهندسية ---- */
    var courtTD = court.degenerate ? null : G.rect(court.x0, court.y0, court.w, court.h);
    var massLocal = G.clipToConvex(G.rect(box.minX, box.minY, box.w, box.h), envLocal) || G.rect(box.minX, box.minY, box.w, box.h);
    var rooms = [], wcs = [], stairDraw = null, skippedBaths = [];

    var windows = [], columns = [], furniture = [], doorSchedule = [], windowSchedule = [];

    function mapTD(band, t0, t1, dA, dB) { return rectTD(band, t0, t1, dA, dB); }

    fill.slots.forEach(function (slot) {
      var it = slot.item, band = slot.band;
      var cv = applyCarves(slot);
      if (cv.skipped && cv.skipped.length) {
        cv.skipped.forEach(function (sk) { skippedBaths.push({ room: it.name, what: sk.names }); });
      }
      var inner = slot.row && slot.row.face === 'inner';
      var doorD = inner ? slot.d1 : slot.d0, sgn = inner ? -1 : 1;

      var rr = cv.roomRectTD;
      var net = netRectTD(band, rr.t0, rr.t1, rr.d0, rr.d1, massLocal, ctx.wallExt || 0.20);
      var grossLocal = td(band, cv.remainderTD);                 // قبل خصم الجدران (لفحص التهوية)
      var roomLocal = net ? net.poly : grossLocal;
      var clipped = G.clipToConvex(roomLocal, massLocal) || roomLocal;
      var a2 = G.area(clipped);
      var gClip = G.clipToConvex(grossLocal, massLocal) || grossLocal;
      var ventFac = G.touchLength(gClip, massLocal, 0.12);
      var ventCrt = courtTD ? G.touchLength(gClip, courtTD, 0.12) : 0;
      var room = {
        id: it.id, name: it.name, kind: it.kind, zone: it.zone, color: it.color,
        target: +(it.target || it.area).toFixed(2), area: +a2.toFixed(2),
        w: +((net ? net.w : Math.abs(rr.t1 - rr.t0))).toFixed(2),
        d: +((net ? net.d : slot.d)).toFixed(2),
        grossW: +Math.abs(rr.t1 - rr.t0).toFixed(2), grossD: +slot.d.toFixed(2),
        minDim: +Math.min(net ? net.w : cv.minDim, net ? net.d : slot.d).toFixed(2),
        band: band.side, needsVent: !!it.vent, ventLen: +(ventFac + ventCrt).toFixed(2),
        ventilated: blindHere ? (ventCrt >= 1.0) : ((ventFac + ventCrt) >= 1.0),
        ventSource: blindHere ? (ventCrt >= 1.0 ? 'منور/فناء' : 'جدار صامت') : (ventFac >= 1.0 ? 'واجهة' : (ventCrt >= 1.0 ? 'منور/فناء' : '—')),
        blindFace: blindHere,
        polyLocal: clipped, poly: frame.polyToWorld(clipped), core: !!it.core, unit: it.unit || 0,
        open: !!it.open,
        door: it.open ? null : { a: frame.toWorld(band.point(cv.doorTD[0][0], cv.doorTD[0][1])), b: frame.toWorld(band.point(cv.doorTD[1][0], cv.doorTD[1][1])) }
      };
      if (it.open) {
        /* فراغ مفتوح على الممر: الضلع المشترك بلا جدار */
        room.openEdge = {
          a: frame.toWorld(band.point(cv.roomRectTD.t0, doorD)),
          b: frame.toWorld(band.point(cv.roomRectTD.t1, doorD))
        };
      }
      room.issues = R.checkRoom(room);
      rooms.push(room);

      /* ---- فرش الفراغ ---- */
      if (!it.core && global.Furnish) {
        var fr = cv.furnRect;
        global.Furnish.furnish(it.id, { t0: fr.t0, t1: fr.t1, d0: fr.d0, d1: fr.d1, persons: ctx.persons || 6 }).forEach(function (f) {
          furniture.push({
            kind: f.kind, of: room.name, unit: room.unit,
            poly: frame.polyToWorld(mapTD(band, f.t0, f.t1, doorD + sgn * f.d0, doorD + sgn * f.d1))
          });
        });
      }

      /* ---- نافذة على الواجهة (لا تُفتح على جدار صامت) ---- */
      var blindHere = false;
      if (ctx.blindLines && ctx.blindLines.length) {
        var wmid = frame.toWorld(band.point((slot.t0 + slot.t1) / 2, doorD + sgn * slot.d));
        ctx.blindLines.forEach(function (bl) {
          var d3 = Math.abs((wmid.x - bl.p.x) * bl.n.x + (wmid.y - bl.p.y) * bl.n.y);
          if (d3 < 0.45) blindHere = true;
        });
      }
      if (it.vent && slot.w > 1.4 && !blindHere) {
        var ww = R.clamp(slot.w * 0.55, 0.90, 2.40);
        var wt = (slot.t0 + slot.t1) / 2 - ww / 2;
        var wd = doorD + sgn * slot.d;
        windows.push({
          of: room.name,
          a: frame.toWorld(band.point(wt, wd)), b: frame.toWorld(band.point(wt + ww, wd)),
          width: +ww.toFixed(2), onCourt: !!inner
        });
      }

      /* ---- الفراغات الرطبة والملابس ---- */
      cv.parts.forEach(function (pp, pi) {
        var def = pp.def, rct = pp.rect, depth = pp.depth;
        var nw = netRectTD(band, rct[0], rct[1], rct[2], rct[3], massLocal, ctx.wallExt || 0.20);
        var pl = nw ? nw.poly : mapTD(band, rct[0], rct[1], rct[2], rct[3]);
        var clw = G.clipToConvex(pl, massLocal) || pl;
        var nrect = { t0: rct[0], t1: rct[1], d0: 0, d1: depth };
        var fx = global.Furnish ? global.Furnish.furnish(def.id, nrect) : [];
        var wet = {
          id: def.id, name: def.name, of: it.name, kind: def.kind, unit: it.unit || 0,
          w: +((nw ? nw.w : rct[1] - rct[0])).toFixed(2), d: +((nw ? nw.d : depth)).toFixed(2),
          area: +G.area(clw).toFixed(2), reduced: !!pp.reduced, filler: !!pp.filler,
          poly: frame.polyToWorld(clw), polyLocal: clw, color: def.color,
          fixtures: fx.map(function (f) {
            return {
              name: f.kind,
              poly: frame.polyToWorld(mapTD(band, f.t0, f.t1,
                doorD + sgn * (pp.d0 + f.d0), doorD + sgn * (pp.d0 + f.d1)))
            };
          })
        };
        /* الأبواب: المغاسل من الممر · دورة مياه الضيافة من المغاسل ·
           الحمام المتكامل والملابس والخزائن من داخل الفراغ (الضلع المشترك) */
        var dOff = R.DEF.bath.doorOffset, dw = 0.80;
        if (def.id === 'wash' || (pi === 0 && def.id === 'wc_guest')) {
          var dA = doorD + sgn * pp.d0;
          wet.door = {
            a: frame.toWorld(band.point(rct[0] + dOff, dA)),
            b: frame.toWorld(band.point(Math.min(rct[0] + dOff + dw, rct[1] - 0.05), dA)), from: 'الممر'
          };
        } else if (def.id === 'wc_guest') {
          var dB = doorD + sgn * pp.d0;
          wet.door = {
            a: frame.toWorld(band.point(rct[0] + dOff, dB)),
            b: frame.toWorld(band.point(Math.min(rct[0] + dOff + dw, rct[1] - 0.05), dB)), from: 'المغاسل'
          };
        } else {
          var tEdge = rct[1], dm0 = pp.d0 + Math.max(0.15, (depth - dw) / 2);
          wet.door = {
            a: frame.toWorld(band.point(tEdge, doorD + sgn * dm0)),
            b: frame.toWorld(band.point(tEdge, doorD + sgn * Math.min(dm0 + dw, pp.d1 - 0.05))), from: 'الفراغ'
          };
        }
        wcs.push(wet);
      });

      if (it.core && ctx.stair) {
        var sg = stairGeometry(slot, ctx.stair, ctx.core);
        stairDraw = {
          steps: sg.steps.map(function (l) { return [frame.toWorld(band.point(l[0][0], l[0][1])), frame.toWorld(band.point(l[1][0], l[1][1]))]; }),
          flights: sg.flights.map(function (f) { return frame.polyToWorld(rectTD(band, f.rect[0], f.rect[1], f.rect[2], f.rect[3])); }),
          elev: sg.elev ? frame.polyToWorld(rectTD(band, sg.elev[0], sg.elev[1], sg.elev[2], sg.elev[3])) : null,
          info: ctx.stair, spec: ctx.core
        };
      }
    });

    /* ---- محاور إنشائية للشبكة (حروف وأرقام) ---- */
    var axes = { x: [], y: [] };
    (function () {
      var tolX = {}, tolY = {};
      function addAx(arr, v, map) {
        var k = v.toFixed(1);
        if (map[k]) return; map[k] = 1; arr.push(+v.toFixed(2));
      }
      var bb = G.bbox(massLocal);
      addAx(axes.x, bb.minX, tolX); addAx(axes.x, bb.maxX, tolX);
      addAx(axes.y, bb.minY, tolY); addAx(axes.y, bb.maxY, tolY);
      fill.slots.forEach(function (sl) {
        [sl.t0, sl.t1].forEach(function (t) {
          var q = sl.band.point(t, sl.row.d1);
          if (Math.abs(sl.band.point(t, sl.row.d0).x - q.x) < 0.02) addAx(axes.x, q.x, tolX);
          else addAx(axes.y, q.y, tolY);
        });
      });
      if (courtTD) {
        addAx(axes.x, court.x0, tolX); addAx(axes.x, court.x1, tolX);
        addAx(axes.y, court.y0, tolY); addAx(axes.y, court.y1, tolY);
      }
      axes.x.sort(function (a, b) { return a - b; });
      axes.y.sort(function (a, b) { return a - b; });
      /* دمج المحاور المتقاربة */
      function merge(arr) { var o = []; arr.forEach(function (v) { if (!o.length || v - o[o.length - 1] > 0.9) o.push(v); }); return o; }
      axes.x = merge(axes.x); axes.y = merge(axes.y);
      axes.world = {
        x: axes.x.map(function (v, i) {
          return { label: String.fromCharCode(65 + i), a: frame.toWorld({ x: v, y: bb.minY }), b: frame.toWorld({ x: v, y: bb.maxY }) };
        }),
        y: axes.y.map(function (v, i) {
          return { label: String(i + 1), a: frame.toWorld({ x: bb.minX, y: v }), b: frame.toWorld({ x: bb.maxX, y: v }) };
        })
      };
    })();

    /* ---- الأعمدة على المحاور الإنشائية (تقاطع الجدران) ---- */
    (function () {
      var c = R.DEF.column.square / 2;
      var byBand = {};
      fill.slots.forEach(function (sl) {
        var k = sl.band.side + '|' + sl.row.face;
        (byBand[k] = byBand[k] || { band: sl.band, row: sl.row, ts: [] }).ts.push(sl.t0, sl.t1);
      });
      Object.keys(byBand).forEach(function (k) {
        var g = byBand[k], band = g.band, row = g.row;
        var seen = {};
        g.ts.forEach(function (t) {
          var key = t.toFixed(2);
          if (seen[key]) return; seen[key] = 1;
          [row.d0, row.d1].forEach(function (dv) {
            var pl = rectTD(band, t - c, t + c, dv - c, dv + c);
            var cl = G.clipToConvex(pl, massLocal);
            if (cl && G.area(cl) > 0.02) columns.push({ poly: frame.polyToWorld(cl) });
          });
        });
      });
    })();
    var corridors = fill.corridors.map(function (c) {
      var cl = G.clipToConvex(c.poly, massLocal) || c.poly;
      return { band: c.band.side, poly: frame.polyToWorld(cl), polyLocal: cl, area: +G.area(cl).toFixed(2), width: +c.depth.toFixed(2) };
    });
    var terraces = fill.leftovers.map(function (l) {
      var pl = rectTD(l.band, l.t0, l.t1, l.d0, l.d1);
      var cl = G.clipToConvex(pl, massLocal) || pl;
      return { poly: frame.polyToWorld(cl), area: +G.area(cl).toFixed(2), band: l.band.side };
    }).filter(function (t) { return t.area > 1.2; });

    /* ---- ترقيم الأبواب والنوافذ وجداولها ---- */
    (function () {
      var dTypes = {}, wTypes = {}, dn = 0, wn = 0;
      function dKey(w2, h2) { return w2.toFixed(2) + 'x' + h2.toFixed(2); }
      rooms.forEach(function (r2) {
        if (!r2.door) return;
        var dw = +G.dist(r2.door.a, r2.door.b).toFixed(2);
        var dh = r2.kind === 'core' ? 2.10 : 2.10;
        var k = dKey(dw, dh);
        if (!dTypes[k]) { dTypes[k] = { code: 'D' + (++dn), w: dw, h: dh, count: 0, use: [] }; }
        dTypes[k].count++; if (dTypes[k].use.indexOf(r2.name) < 0) dTypes[k].use.push(r2.name);
        r2.door.tag = dTypes[k].code;
      });
      wcs.forEach(function (w2) {
        if (!w2.door) return;
        var dw2 = +G.dist(w2.door.a, w2.door.b).toFixed(2), k2 = dKey(dw2, 2.10);
        if (!dTypes[k2]) dTypes[k2] = { code: 'D' + (++dn), w: dw2, h: 2.10, count: 0, use: [] };
        dTypes[k2].count++; if (dTypes[k2].use.indexOf(w2.name) < 0) dTypes[k2].use.push(w2.name);
        w2.door.tag = dTypes[k2].code;
      });
      windows.forEach(function (wd) {
        var ww = +wd.width.toFixed(2), wh = 1.50, k3 = dKey(ww, wh);
        if (!wTypes[k3]) wTypes[k3] = { code: 'W' + (++wn), w: ww, h: wh, sill: 0.90, count: 0, use: [] };
        wTypes[k3].count++; if (wTypes[k3].use.indexOf(wd.of) < 0) wTypes[k3].use.push(wd.of);
        wd.tag = wTypes[k3].code;
      });
      doorSchedule = Object.keys(dTypes).map(function (k) { return dTypes[k]; })
        .sort(function (a, b) { return a.code.localeCompare(b.code, undefined, { numeric: true }); });
      windowSchedule = Object.keys(wTypes).map(function (k) { return wTypes[k]; })
        .sort(function (a, b) { return a.code.localeCompare(b.code, undefined, { numeric: true }); });
    })();

    /* ---- تحديد الوحدات ومساحاتها ---- */
    var units = (function () {
      var map = {};
      function add(o, a3) {
        var u = o.unit || 0;
        (map[u] = map[u] || { unit: u, area: 0, rooms: 0, pts: [] });
        map[u].area += a3; map[u].rooms++;
        if (o.poly) map[u].pts = map[u].pts.concat(o.poly);
      }
      rooms.forEach(function (r2) { if (!r2.core) add(r2, r2.area); });
      wcs.forEach(function (w2) { add(w2, w2.area); });
      var keys = Object.keys(map);
      var shareCorr = corridors.reduce(function (s2, c2) { return s2 + c2.area; }, 0) / Math.max(1, keys.length);
      return keys.map(function (k) {
        var u = map[k];
        var c2 = u.pts.length ? G.centroid(G.clean(u.pts)) : null;
        return {
          unit: +k, rooms: u.rooms,
          area: +(u.area + shareCorr).toFixed(2),
          net: +u.area.toFixed(2),
          label: (+k === 0 ? 'الوحدة' : 'الوحدة ' + k),
          at: c2 || G.centroid(massLocal) && frame.toWorld(G.centroid(massLocal))
        };
      }).sort(function (x, y) { return x.unit - y.unit; });
    })();

    /* ---- فحص الممرات: لا نهاية مسدودة إلا لدورة مياه أو موزّع نوم ---- */
    var deadEnds = (function () {
      var out2 = [];
      corridors.forEach(function (c2) {
        var served = rooms.filter(function (r2) { return r2.band === c2.band; }).length +
          wcs.filter(function (w2) { return true; }).length * 0;
        if (c2.area > 4 && served === 0) out2.push(c2.band);
      });
      return out2;
    })();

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
    rooms.forEach(function (r) { if (!r.core && r.target > 0 && isFinite(r.target)) { devS += Math.abs(r.area - r.target) / r.target; devN++; } });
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
    if (deadEnds.length) { notes.push('ممر بلا فراغات مخدومة في الشريط ' + deadEnds.join('، ') + ' — نهاية مسدودة'); score -= deadEnds.length * 6; }
    if (skippedBaths.length) {
      skippedBaths.forEach(function (sk) {
        var comp = /ملابس/.test(sk.what) ? ' — عُوّض بخزائن ملابس داخل الفراغ' : ' — وسّع الفراغ أو زد عمق الشريط';
        notes.push('لم تتسع (' + sk.what + ') داخل ' + sk.room + comp);
      });
      score -= skippedBaths.filter(function (sk) { return !/ملابس/.test(sk.what); }).length * 5;
      score -= skippedBaths.filter(function (sk) { return /ملابس/.test(sk.what); }).length * 1.5;
    }

    if (!isFinite(score)) score = 0;
    score = Math.max(0, score);
    return {
      key: variant.key, label: variant.label, variant: variant,
      frame: frame, envLocal: envLocal, envelope: envPolyW, box: box,
      rooms: rooms, wcs: wcs, corridors: corridors, terraces: terraces, stair: stairDraw,
      furniture: furniture, windows: windows, columns: columns, units: units,
      doorSchedule: doorSchedule, windowSchedule: windowSchedule, axes: axes,
      court: court.degenerate ? null : {
        poly: frame.polyToWorld(courtTD), area: +court.area.toFixed(2),
        w: +court.w.toFixed(2), h: +court.h.toFixed(2),
        type: court.area >= 20 ? 'فناء داخلي' : 'منور'
      },
      yards: ring.yards.map(function (y) {
        return { name: y.name, area: y.area, poly: frame.polyToWorld(G.rect(y.rect[0], y.rect[1], y.rect[2], y.rect[3])) };
      }),
      mass: frame.polyToWorld(massLocal), massLocal: massLocal,
      unplaced: fill.unplaced, coreAt: coreAt, entries: ctx.entries || [],
      metrics: {
        envelopeArea: +envArea.toFixed(2), footprint: +footprint.toFixed(2),
        allowedArea: +ctx.allowedArea.toFixed(2), builtArea: +built.toFixed(2),
        roomsArea: +roomsArea.toFixed(2), wcArea: +wcArea.toFixed(2),
        corridorArea: +corrArea.toFixed(2), corridorRatio: +(cr * 100).toFixed(1),
        ventPct: +(ventPct * 100).toFixed(0), violations: viol, courtArea: +(court.area || 0).toFixed(2),
        units: units.length, deadEnds: deadEnds.length,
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
    /* إن لم يتسع البرنامج نُكبّر الكتلة تدريجيًا حتى سقف النسبة المسموحة */
    var BOOSTS = [1, 1.18, 1.40, 1.70];
    VARIANTS.forEach(function (v) {
      var best = null;
      for (var bi = 0; bi < BOOSTS.length; bi++) {
        try {
          var c2 = Object.assign({}, ctx, { _boost: BOOSTS[bi] });
          var p = buildProposal(c2, v);
          if (!p) break;
          if (!best || p.unplaced.length < best.unplaced.length ||
              (p.unplaced.length === best.unplaced.length && p.score > best.score)) best = p;
          if (!p.unplaced.length) break;
          /* توقف إذا بلغنا سقف الحيّز أو النسبة */
          if (p.metrics.footprint >= Math.min(ctx.allowedArea, p.metrics.envelopeArea) - 1) break;
        } catch (e) {
          if (global.console) console.warn('تعذّر توليد المقترح ' + v.key + ': ' + e.message);
          break;
        }
      }
      if (best) out.push(best);
    });
    out.sort(function (a, b) { return b.score - a.score; });
    return out.slice(0, count || 6);
  }

  global.LayoutEngine = { generate: generate, buildProposal: buildProposal, VARIANTS: VARIANTS, fitEnvelope: fitEnvelope, buildBands: buildBands };
})(typeof window !== 'undefined' ? window : globalThis);
