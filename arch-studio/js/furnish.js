/* ============================================================
   furnish.js — فرش الفراغات الداخلية
   ------------------------------------------------------------
   يعمل في فضاء الشريط (t, d):
     t = الامتداد على طول الشريط ، d = العمق
     d0 = جهة الباب/الممر ، d1 = جهة الواجهة
   مستنبط من المخططات المرجعية:
     • فراغات الضيافة: مغاسل + دورة مياه بكرسي فقط (بلا فرش مكتمل)
     • الفراغات الخاصة: دورة مياه متكاملة (مغسلة + كرسي + مرشة)
     • غرفة النوم الرئيسية: دورة مياه متكاملة + غرفة ملابس
   ============================================================ */
(function (global) {
  'use strict';
  var R = global.Rules;

  /* عنصر أثاث: مستطيل في فضاء (t,d) مع نوع للرسم */
  function F(kind, t0, d0, w, dep, extra) {
    var o = { kind: kind, t0: t0, d0: d0, t1: t0 + w, d1: d0 + dep };
    if (extra) for (var k in extra) o[k] = extra[k];
    return o;
  }

  /* ---------- أسِرّة ---------- */
  function bed(t0, d0, w, len, o) {
    var out = [F('bed', t0, d0, w, len, o)];
    out.push(F('pillow', t0 + 0.08, d0 + len - 0.42, w - 0.16, 0.34));
    return out;
  }

  /* ---------- كنب ---------- */
  function sofa(t0, d0, w, dep, horiz) {
    return F('sofa', t0, d0, w, dep, { horiz: !!horiz });
  }

  /* ============================================================
     غرفة نوم — السرير بظهره لجدار جانبي، والدولاب على جدار الباب
     ============================================================ */
  function bedroom(r, master) {
    var out = [], w = r.t1 - r.t0, dep = r.d1 - r.d0;
    if (w < 2.4 || dep < 2.4) return out;
    var bw = master ? 1.90 : 1.50, bl = 2.05;             // عرض × طول السرير
    if (bw + 1.20 > w) bw = Math.max(0.95, w - 1.20);
    if (bl + 0.90 > dep) bl = Math.max(1.85, dep - 0.90);

    /* السرير بظهره للجدار البعيد عن الباب (جهة d1) ووسط الفراغ */
    var bt = r.t0 + (w - bw) / 2, bd = r.d1 - bl;
    out = out.concat(bed(bt, bd, bw, bl));
    /* كومودينو على الجانبين */
    if (bt - r.t0 > 0.55) out.push(F('side', bt - 0.52, r.d1 - 0.52, 0.48, 0.48));
    if (r.t1 - (bt + bw) > 0.55) out.push(F('side', bt + bw + 0.04, r.d1 - 0.52, 0.48, 0.48));
    /* دولاب ملابس على جدار جانبي بجوار الباب */
    var cw = Math.min(2.20, w - 0.4);
    if (dep - bl > 0.75) out.push(F('wardrobe', r.t1 - cw, r.d0 + 0.02, cw, 0.60));
    return out;
  }

  /* ============================================================
     مجلس / صالون — كنب على الجدران عدا جدار الباب + طاولة وسط
     ============================================================ */
  function majlis(r) {
    var out = [], w = r.t1 - r.t0, dep = r.d1 - r.d0, s = 0.85;
    if (w < 2.6 || dep < 2.6) return out;
    out.push(sofa(r.t0 + 0.30, r.d1 - s, w - 0.60, s, true));            // الواجهة
    if (dep > 3.2) {
      out.push(sofa(r.t0 + 0.02, r.d0 + 0.45, s, dep - s - 0.60, false));
      out.push(sofa(r.t1 - s - 0.02, r.d0 + 0.45, s, dep - s - 0.60, false));
    }
    var tw = Math.min(1.60, w - 2 * s - 0.6), tdp = Math.min(0.80, dep - s - 1.2);
    if (tw > 0.6 && tdp > 0.4) {
      out.push(F('table', r.t0 + (w - tw) / 2, r.d1 - s - 0.55 - tdp, tw, tdp));
    }
    return out;
  }

  /* ============================================================
     صالة معيشة — كنب زاوية + طاولة + وحدة تلفزيون
     ============================================================ */
  function living(r) {
    var out = [], w = r.t1 - r.t0, dep = r.d1 - r.d0, s = 0.88;
    if (w < 2.8 || dep < 2.8) return out;
    out.push(sofa(r.t0 + 0.25, r.d1 - s, Math.min(w - 0.5, 3.4), s, true));
    if (dep > 3.4) out.push(sofa(r.t0 + 0.02, r.d1 - s - Math.min(2.2, dep - s - 1.4), s, Math.min(2.2, dep - s - 1.4), false));
    out.push(F('tv', r.t0 + (w - Math.min(1.80, w * 0.5)) / 2, r.d0 + 0.02, Math.min(1.80, w * 0.5), 0.45));
    var tw = Math.min(1.20, w * 0.4);
    out.push(F('table', r.t0 + (w - tw) / 2, r.d1 - s - 0.95, tw, 0.65));
    return out;
  }

  /* ============================================================
     صالة طعام — طاولة وسط بكراسٍ حولها
     ============================================================ */
  /* صالة الطعام: عدد الكراسي = عدد الأفراد، والطاولة تُقاس عليهم */
  function dining(r) {
    var out = [], w = r.t1 - r.t0, dep = r.d1 - r.d0;
    if (w < 2.4 || dep < 2.4) return out;
    var persons = Math.max(2, r.persons || 6);
    var seatPitch = 0.65, endSeats = persons >= 8 ? 2 : (persons >= 6 ? 0 : 0);
    var sideSeats = persons - endSeats, perSide = Math.ceil(sideSeats / 2);
    var tw = Math.max(1.20, perSide * seatPitch), tdp = 1.00;
    var along = w >= dep;                                  // اتجاه الطاولة مع الضلع الأطول
    var TW = along ? tw : tdp, TD = along ? tdp : tw;
    if (TW > w - 1.60) { TW = Math.max(1.0, w - 1.60); }
    if (TD > dep - 1.60) { TD = Math.max(0.9, dep - 1.60); }
    var t0 = r.t0 + (w - TW) / 2, d0 = r.d0 + (dep - TD) / 2;
    out.push(F('table', t0, d0, TW, TD, { seats: persons }));
    var cw = 0.46, placed = 0;
    var nLong = Math.max(1, Math.floor((along ? TW : TD) / seatPitch));
    for (var i = 0; i < nLong && placed < sideSeats; i++) {
      if (along) {
        var ct = t0 + (TW / nLong) * (i + 0.5) - cw / 2;
        out.push(F('chair', ct, d0 - 0.50, cw, 0.44)); placed++;
        if (placed < sideSeats) { out.push(F('chair', ct, d0 + TD + 0.06, cw, 0.44)); placed++; }
      } else {
        var cd = d0 + (TD / nLong) * (i + 0.5) - cw / 2;
        out.push(F('chair', t0 - 0.50, cd, 0.44, cw)); placed++;
        if (placed < sideSeats) { out.push(F('chair', t0 + TW + 0.06, cd, 0.44, cw)); placed++; }
      }
    }
    for (var e = 0; e < endSeats && placed < persons; e++) {
      if (along) out.push(F('chair', e ? t0 + TW + 0.06 : t0 - 0.50, d0 + TD / 2 - cw / 2, 0.44, cw));
      else out.push(F('chair', t0 + TW / 2 - cw / 2, e ? d0 + TD + 0.06 : d0 - 0.50, cw, 0.44));
      placed++;
    }
    return out;
  }

  /* ============================================================
     مطبخ — كاونتر بشكل L مع حوض وموقد وثلاجة
     ============================================================ */
  function kitchen(r) {
    var out = [], w = r.t1 - r.t0, dep = r.d1 - r.d0, c = 0.62;
    if (w < 2.2 || dep < 2.2) return out;
    out.push(F('counter', r.t0 + 0.02, r.d1 - c, w - 0.04, c));
    if (dep > 3.0) out.push(F('counter', r.t0 + 0.02, r.d0 + 0.60, c, dep - c - 0.62));
    out.push(F('sink', r.t0 + Math.min(1.10, w * 0.3), r.d1 - c + 0.08, 0.62, c - 0.16));
    if (w > 3.0) out.push(F('stove', r.t1 - 1.05, r.d1 - c + 0.08, 0.62, c - 0.16));
    if (dep > 3.2) out.push(F('fridge', r.t1 - 0.72, r.d0 + 0.02, 0.70, 0.66));
    return out;
  }

  /* ============================================================
     مغاسل (زون الضيافة) — مغاسل على الجدار الأطول، بلا فرش آخر
     ============================================================ */
  function washbasins(r) {
    var out = [], w = r.t1 - r.t0, dep = r.d1 - r.d0;
    var along = w >= dep;                                   // الجدار الأطول
    var span = along ? w : dep;
    var n = Math.max(1, Math.min(3, Math.floor(span / 0.80)));
    for (var i = 0; i < n; i++) {
      var off = (span - n * 0.62) / (n + 1);
      var p = off * (i + 1) + 0.62 * i;
      if (along) out.push(F('basin', r.t0 + p, r.d1 - 0.52, 0.62, 0.50));
      else out.push(F('basin', r.t1 - 0.52, r.d0 + p, 0.50, 0.62));
    }
    return out;
  }

  /* ============================================================
     دورة مياه الضيافة — كرسي فقط (بلا مغسلة ولا مرشة)
     ============================================================ */
  function guestWC(r) {
    var w = r.t1 - r.t0, dep = r.d1 - r.d0;
    if (w < 0.9 || dep < 1.1) return [];
    return [F('wc', r.t0 + (w - 0.42) / 2, r.d1 - 0.70, 0.42, 0.66)];
  }

  /* ============================================================
     دورة مياه متكاملة — مغسلة ← كرسي ← مرشة بمقياس 0.90 م
     على الضلع الأطول، والباب على بعد 0.20 م من الجدار
     ============================================================ */
  function fullBath(r) {
    var out = [], w = r.t1 - r.t0, dep = r.d1 - r.d0;
    var along = w >= dep, span = along ? w : dep, back = along ? dep : w;
    if (span < 1.6 || back < 1.2) return out;
    var mod = R.DEF.bath.fixture, n = Math.min(3, Math.max(1, Math.floor(span / mod + 0.06)));
    var kinds = ['basin', 'wc', 'shower'], deps = [0.50, 0.66, Math.min(0.90, back - 0.45)];
    for (var i = 0; i < n; i++) {
      var p = (span - n * mod) / 2 + i * mod + 0.06, len = mod - 0.12;
      if (along) out.push(F(kinds[i], r.t0 + p, r.d1 - deps[i], len, deps[i]));
      else out.push(F(kinds[i], r.t1 - deps[i], r.d0 + p, deps[i], len));
    }
    return out;
  }

  /* ============================================================
     غرفة ملابس — خزائن على الجدارين الطويلين
     ============================================================ */
  function dressing(r) {
    var out = [], w = r.t1 - r.t0, dep = r.d1 - r.d0, c = 0.60;
    if (w < 1.6 || dep < 1.6) return out;
    if (w >= dep) {
      out.push(F('wardrobe', r.t0 + 0.02, r.d1 - c, w - 0.04, c));
      if (dep > 2.2) out.push(F('wardrobe', r.t0 + 0.02, r.d0 + 0.02, w - 0.04, c));
    } else {
      out.push(F('wardrobe', r.t1 - c, r.d0 + 0.02, c, dep - 0.04));
      if (w > 2.2) out.push(F('wardrobe', r.t0 + 0.02, r.d0 + 0.02, c, dep - 0.04));
    }
    return out;
  }

  /* ============================================================
     غرفة خادمة / مخزن / غسيل
     ============================================================ */
  function maid(r) {
    var out = [], w = r.t1 - r.t0, dep = r.d1 - r.d0;
    if (w < 1.8 || dep < 2.3) return out;
    out = out.concat(bed(r.t0 + 0.06, r.d1 - 1.95, Math.min(1.05, w - 0.5), 1.95));
    if (w > 2.4) out.push(F('wardrobe', r.t1 - 0.62, r.d0 + 0.02, 0.60, Math.min(1.20, dep - 0.4)));
    return out;
  }
  function store(r) {
    var out = [], w = r.t1 - r.t0, dep = r.d1 - r.d0, c = 0.45;
    if (w < 1.2 || dep < 1.2) return out;
    out.push(F('shelf', r.t0 + 0.02, r.d1 - c, w - 0.04, c));
    if (dep > 2.0) out.push(F('shelf', r.t0 + 0.02, r.d0 + 0.02, c, dep - c - 0.06));
    return out;
  }
  function laundry(r) {
    var out = store(r);
    if (r.t1 - r.t0 > 1.5) out.push(F('machine', r.t0 + 0.08, r.d1 - 0.70, 0.62, 0.66));
    return out;
  }
  function shop(r) {
    var out = [], w = r.t1 - r.t0, dep = r.d1 - r.d0;
    if (w < 2.5 || dep < 2.5) return out;
    out.push(F('counter', r.t0 + 0.06, r.d0 + 0.40, Math.min(2.4, w - 0.4), 0.60));
    out.push(F('shelf', r.t1 - 0.50, r.d0 + 1.2, 0.48, Math.max(0.8, dep - 1.8)));
    return out;
  }

  /* ============================================================
     الموزّع الرئيسي
     ============================================================ */
  var MAP = {
    guest_m: majlis, guest_w: majlis, majlis_m: majlis, majlis_w: majlis,
    reception: null, entry_m: null, entry_sh: null,
    dining: dining, family: living, living: living,
    kitchen: kitchen, buffet: store,
    maid: maid, store: store, laundry: laundry,
    master: function (r) { return bedroom(r, true); },
    bed: function (r) { return bedroom(r, false); },
    bed_bath: function (r) { return bedroom(r, false); },
    dress: dressing, shop: shop,
    wash: washbasins, wc_guest: guestWC, wc_common: fullBath, bath_full: fullBath
  };

  function furnish(id, rect) {
    var fn = MAP[id];
    if (id === 'dining' && rect && rect.persons === undefined) rect.persons = 6;
    if (!fn) return [];
    try { return fn(rect) || []; } catch (e) { return []; }
  }

  global.Furnish = {
    furnish: furnish, fullBath: fullBath, guestWC: guestWC,
    washbasins: washbasins, MAP: MAP
  };
})(typeof window !== 'undefined' ? window : globalThis);
