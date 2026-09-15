/* ============================================================
   sheet.js — إخراج لوحة تنفيذية (إطار + كتلة عنوان + محاور
   وأرقام + سلاسل أبعاد + جداول أبواب ونوافذ وفراغات)
   ============================================================ */
(function (global) {
  'use strict';
  var G = global.Geom, R = global.Rules, D = global.Draw;

  var SIZES = {
    A3: { w: 420, h: 297 }, A2: { w: 594, h: 420 }, A1: { w: 841, h: 594 }
  };
  var SCALES = [50, 75, 100, 125, 150, 200, 250, 300, 400, 500];

  /* اختيار مقياس قياسي يسع المحتوى */
  function pickScale(contentW, contentH, frameW, frameH) {
    for (var i = 0; i < SCALES.length; i++) {
      var s = SCALES[i];
      if (contentW * 1000 / s <= frameW && contentH * 1000 / s <= frameH) return s;
    }
    return SCALES[SCALES.length - 1];
  }

  /* ---------------- رسم اللوحة ---------------- */
  function render(S, opt) {
    opt = opt || {};
    var size = SIZES[opt.size || 'A3'];
    var dpi = opt.dpi || 200;                       // نقطة/بوصة
    var px = dpi / 25.4;                            // بكسل لكل مم
    var W = Math.round(size.w * px), H = Math.round(size.h * px);
    var cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    var c = cv.getContext('2d');
    c.fillStyle = '#ffffff'; c.fillRect(0, 0, W, H);
    c.direction = 'rtl';

    /* إطار اللوحة */
    var mL = 10 * px, mR = 10 * px, mT = 10 * px, mB = 10 * px;
    c.strokeStyle = '#111'; c.lineWidth = Math.max(1.6, 0.7 * px);
    c.strokeRect(mL, mT, W - mL - mR, H - mT - mB);
    c.lineWidth = Math.max(1, 0.35 * px);
    c.strokeRect(mL + 2 * px, mT + 2 * px, W - mL - mR - 4 * px, H - mT - mB - 4 * px);

    /* أعمدة الجداول وكتلة العنوان على اليسار */
    var tbW = 78 * px;                              // عرض عمود الجداول
    var tbX = mL + 4 * px;
    var drawX = tbX + tbW + 6 * px;
    var drawY = mT + 4 * px;
    var drawW = W - mR - 4 * px - drawX;
    var drawH = H - mB - 4 * px - drawY - 34 * px;  // مكان كتلة العنوان أسفل الرسم

    /* المحتوى: الأرض + الشوارع */
    var content = (S.parentPlot || S.plot).slice();
    if (S.parking && S.parking.stalls) S.parking.stalls.forEach(function (st) { content = content.concat(st.poly); });
    var cb = G.bbox(content);
    var padM = 3;                                    // هامش بالمتر
    var cw = cb.w + padM * 2, chh = cb.h + padM * 2;
    var scale = opt.scale || pickScale(cw, chh, drawW / px, drawH / px);
    var pxPerM = 1000 / scale * px;                  // بكسل لكل متر

    /* منظور الرسم */
    var v = new D.View(cv); v._dpr = 1;
    v.showGrid = false; v.grid = S.gridSize || 1;
    v.scale = pxPerM;
    v.ox = drawX + drawW / 2 - (cb.minX + cb.w / 2) * pxPerM;
    v.oy = (H - (drawY + drawH / 2)) - (cb.minY + cb.h / 2) * pxPerM;

    /* قص منطقة الرسم */
    c.save();
    c.beginPath(); c.rect(drawX, drawY, drawW, drawH); c.clip();
    D.render(c, v, Object.assign({}, S, { layers: Object.assign({}, S.layers, { dims: true }) }), { sheet: true });
    drawAxes(c, v, S, drawX, drawY, drawW, drawH);
    c.restore();
    c.strokeStyle = '#999'; c.lineWidth = 1; c.strokeRect(drawX, drawY, drawW, drawH);

    /* الجداول */
    var y = drawY;
    y = schedTable(c, tbX, y, tbW, px, 'جدول الفراغات',
      ['الفراغ', 'م²', 'الأبعاد'],
      (S.proposal ? S.proposal.rooms.filter(function (r) { return !r.core; }) : []).map(function (r) {
        return [r.name, r.area.toFixed(1), r.w + '×' + r.d];
      }).concat((S.proposal ? S.proposal.wcs : []).map(function (w) {
        return [w.name, w.area.toFixed(1), w.w + '×' + w.d];
      })), [0.52, 0.18, 0.30]);
    y += 4 * px;
    y = schedTable(c, tbX, y, tbW, px, 'جدول الأبواب',
      ['الرمز', 'العرض', 'الارتفاع', 'العدد'],
      (S.proposal && S.proposal.doorSchedule || []).map(function (d) {
        return [d.code, d.w.toFixed(2), d.h.toFixed(2), String(d.count)];
      }), [0.25, 0.25, 0.25, 0.25]);
    y += 4 * px;
    y = schedTable(c, tbX, y, tbW, px, 'جدول النوافذ',
      ['الرمز', 'العرض', 'الارتفاع', 'الجلسة'],
      (S.proposal && S.proposal.windowSchedule || []).map(function (w) {
        return [w.code, w.w.toFixed(2), w.h.toFixed(2), w.sill.toFixed(2)];
      }), [0.25, 0.25, 0.25, 0.25]);
    y += 4 * px;
    notesBlock(c, tbX, y, tbW, px, S);

    /* كتلة العنوان */
    titleBlock(c, drawX, H - mB - 4 * px - 30 * px, drawW, 30 * px, px, S, scale, opt);
    return cv;
  }

  /* ---------------- المحاور الإنشائية وبالوناتها ---------------- */
  function drawAxes(c, v, S, dx, dy, dw, dh) {
    var pr = S.proposal;
    if (!pr || !pr.axes || !pr.axes.world) return;
    var r = 3.6 * (v.scale / 40) + 7;
    c.save();
    c.setLineDash([9, 4, 2, 4]); c.strokeStyle = '#9a8f7a'; c.lineWidth = 0.8;
    ['x', 'y'].forEach(function (k) {
      pr.axes.world[k].forEach(function (ax) {
        var a = v.w2s(ax.a), b = v.w2s(ax.b);
        var ext = 34;
        var ux = b.x - a.x, uy = b.y - a.y, L = Math.hypot(ux, uy) || 1;
        ux /= L; uy /= L;
        var A = { x: a.x - ux * ext, y: a.y - uy * ext };
        var B = { x: b.x + ux * ext, y: b.y + uy * ext };
        c.beginPath(); c.moveTo(A.x, A.y); c.lineTo(B.x, B.y); c.stroke();
        [A, B].forEach(function (pnt) {
          c.save(); c.setLineDash([]);
          c.beginPath(); c.arc(pnt.x, pnt.y, r, 0, Math.PI * 2);
          c.fillStyle = '#fff'; c.fill(); c.strokeStyle = '#4a4336'; c.lineWidth = 1.2; c.stroke();
          c.fillStyle = '#2b2419'; c.font = '700 ' + Math.round(r * 1.15) + 'px "Tajawal",Arial';
          c.textAlign = 'center'; c.textBaseline = 'middle';
          c.fillText(ax.label, pnt.x, pnt.y + 0.5);
          c.restore();
        });
      });
    });
    c.restore();
  }

  /* ---------------- جدول ---------------- */
  function schedTable(c, x, y, w, px, title, head, rows, widths) {
    var rh = 4.6 * px, th = 5.4 * px;
    c.save();
    c.fillStyle = '#2b3440'; c.fillRect(x, y, w, th);
    c.fillStyle = '#fff'; c.font = '700 ' + (3.1 * px) + 'px "Tajawal",Arial';
    c.textAlign = 'right'; c.textBaseline = 'middle';
    c.fillText(title, x + w - 2 * px, y + th / 2);
    y += th;
    c.font = '700 ' + (2.5 * px) + 'px "Tajawal",Arial';
    c.fillStyle = '#efece5'; c.fillRect(x, y, w, rh);
    c.strokeStyle = '#8f8a7e'; c.lineWidth = 0.6;
    var cx = x + w;
    head.forEach(function (hd, i) {
      var cwv = w * widths[i];
      c.fillStyle = '#2b3440';
      c.fillText(hd, cx - 1.4 * px, y + rh / 2);
      cx -= cwv;
      c.beginPath(); c.moveTo(cx, y); c.lineTo(cx, y + rh); c.stroke();
    });
    c.strokeRect(x, y, w, rh);
    y += rh;
    c.font = (2.5 * px) + 'px "Tajawal",Arial';
    var max = Math.min(rows.length, 22);
    for (var i = 0; i < max; i++) {
      var rx = x + w;
      c.fillStyle = i % 2 ? '#fbfaf7' : '#fff'; c.fillRect(x, y, w, rh);
      rows[i].forEach(function (cell, j) {
        var cwv = w * widths[j];
        c.fillStyle = '#1d2733';
        var txt = String(cell);
        while (c.measureText(txt).width > cwv - 3 * px && txt.length > 3) txt = txt.slice(0, -2) + '…';
        c.fillText(txt, rx - 1.4 * px, y + rh / 2);
        rx -= cwv;
        c.beginPath(); c.moveTo(rx, y); c.lineTo(rx, y + rh); c.stroke();
      });
      c.strokeRect(x, y, w, rh);
      y += rh;
    }
    if (rows.length > max) {
      c.fillStyle = '#6d7681'; c.fillText('… +' + (rows.length - max), x + w - 2 * px, y + rh / 2);
      y += rh;
    }
    c.restore();
    return y;
  }

  /* ---------------- ملاحظات ---------------- */
  function notesBlock(c, x, y, w, px, S) {
    var lines = [
      'كل الأبعاد بالمتر ما لم يُذكر غير ذلك.',
      'الجدران الخارجية ' + ((S.wallThickness || 0.2) * 100).toFixed(0) + ' سم والداخلية 20 سم.',
      'المساحات المذكورة صافية بعد خصم الجدران.',
      'ارتداد الشارع = العرض ÷ 5 (3–6 م) وارتداد الجار 2.00 م.',
      'الموقف 2.80 × 5.50 م ويبدأ من حد الرصيف.',
      'يُراجع التصميم ويُعتمد من مهندس مرخّص قبل التنفيذ.'
    ];
    c.save();
    var th = 5.4 * px, rh = 4.0 * px;
    c.fillStyle = '#2b3440'; c.fillRect(x, y, w, th);
    c.fillStyle = '#fff'; c.font = '700 ' + (3.1 * px) + 'px "Tajawal",Arial';
    c.textAlign = 'right'; c.textBaseline = 'middle';
    c.fillText('ملاحظات عامة', x + w - 2 * px, y + th / 2);
    y += th;
    c.font = (2.4 * px) + 'px "Tajawal",Arial'; c.fillStyle = '#1d2733';
    c.strokeStyle = '#8f8a7e'; c.lineWidth = 0.6;
    lines.forEach(function (t, i) {
      c.fillStyle = '#fff'; c.fillRect(x, y, w, rh);
      c.strokeRect(x, y, w, rh);
      c.fillStyle = '#1d2733';
      c.fillText((i + 1) + '. ' + t, x + w - 2 * px, y + rh / 2);
      y += rh;
    });
    c.restore();
    return y;
  }

  /* ---------------- كتلة العنوان ---------------- */
  function titleBlock(c, x, y, w, h, px, S, scale, opt) {
    c.save();
    c.strokeStyle = '#111'; c.lineWidth = Math.max(1.2, 0.5 * px);
    c.strokeRect(x, y, w, h);
    var colW = [0.30, 0.42, 0.28].map(function (f) { return w * f; });
    var cx = x + w;
    c.lineWidth = 0.8;
    colW.forEach(function (cwv, i) { cx -= cwv; if (i < 2) { c.beginPath(); c.moveTo(cx, y); c.lineTo(cx, y + h); c.stroke(); } });

    c.textAlign = 'right'; c.textBaseline = 'middle'; c.direction = 'rtl';
    /* عمود المشروع */
    var x1 = x + w - 3 * px;
    c.fillStyle = '#1d2733'; c.font = '700 ' + (4.2 * px) + 'px "Tajawal",Arial';
    c.fillText(opt.project || 'مشروع سكني', x1, y + h * 0.30);
    c.font = (2.9 * px) + 'px "Tajawal",Arial'; c.fillStyle = '#4c5762';
    c.fillText('المالك: ' + (opt.owner || '—'), x1, y + h * 0.58);
    c.fillText('الموقع: ' + (opt.site || '—'), x1, y + h * 0.82);

    /* عمود اللوحة */
    var x2 = x + w - colW[0] - 3 * px;
    c.fillStyle = '#1d2733'; c.font = '700 ' + (3.6 * px) + 'px "Tajawal",Arial';
    c.fillText(opt.title || 'مخطط الفكرة المبدئية', x2, y + h * 0.28);
    c.font = (2.7 * px) + 'px "Tajawal",Arial'; c.fillStyle = '#4c5762';
    var meta = opt.meta || [];
    meta.slice(0, 2).forEach(function (t, i) { c.fillText(t, x2, y + h * (0.55 + i * 0.24)); });

    /* عمود البيانات */
    var x3 = x + colW[2] - 3 * px + 0;
    var bx = x + colW[2];
    c.font = '700 ' + (3.0 * px) + 'px "Tajawal",Arial'; c.fillStyle = '#1d2733';
    c.fillText('مقياس 1:' + scale, bx - 3 * px, y + h * 0.28);
    c.font = (2.6 * px) + 'px "Tajawal",Arial'; c.fillStyle = '#4c5762';
    c.fillText('التاريخ: ' + (opt.date || new Date().toISOString().slice(0, 10)), bx - 3 * px, y + h * 0.56);
    c.fillText('لوحة رقم: ' + (opt.sheetNo || 'A-101'), bx - 3 * px, y + h * 0.82);

    /* سهم الشمال ومقياس خطي */
    var nx = x + 12 * px, ny = y + h * 0.5;
    c.save(); c.translate(nx, ny);
    c.beginPath(); c.moveTo(0, -8 * px); c.lineTo(2.6 * px, 4 * px); c.lineTo(0, 1.6 * px); c.lineTo(-2.6 * px, 4 * px);
    c.closePath(); c.fillStyle = '#1d2733'; c.fill();
    c.font = '700 ' + (2.6 * px) + 'px Arial'; c.textAlign = 'center';
    c.fillText('N', 0, 8.5 * px);
    c.restore();
    c.restore();
  }

  global.Sheet = { render: render, SIZES: SIZES, pickScale: pickScale };
})(typeof window !== 'undefined' ? window : globalThis);
