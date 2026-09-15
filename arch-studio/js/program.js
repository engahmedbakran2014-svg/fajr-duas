/* ============================================================
   program.js — كتالوج الفراغات وبرنامج التصميم لكل دور
   ============================================================ */
(function (global) {
  'use strict';
  var R = global.Rules;

  /* zone: ترتيب المسار الرئيسي  1=ضيافة  2=مشترك  3=أهل البيت  4=نوم  0=خدمي */
  /* wet:  'guest' = مغاسل + دورة مياه بكرسي فقط (زون الضيافة)
           'full'  = دورة مياه متكاملة (مغسلة + كرسي + مرشة)
           'suite' = دورة مياه متكاملة + غرفة ملابس
     المساحات مستنبطة من المخططات المرجعية                        */
  var CATALOG = {
    /* ---- زون الضيافة ---- */
    guest_m:    { id: 'guest_m',   name: 'مجلس رجال',          zone: 1, area: 30, minW: 4.0, vent: true, wet: 'guest', kind: 'living', color: '#c9a227', minDepth: 3.6, dims: [[5, 4], [6, 4], [7, 5], [6, 5], [5, 5]] },
    guest_w:    { id: 'guest_w',   name: 'مجلس نساء',          zone: 1, area: 28, minW: 4.0, vent: true, wet: 'guest', kind: 'living', color: '#d9b44a', minDepth: 3.6, dims: [[5, 4], [6, 4], [7, 5], [6, 5], [5, 5]] },
    entry_m:    { id: 'entry_m',   name: 'مدخل رجال',           zone: 1, area: 8,  minW: 2.1, vent: false, kind: 'circulation', color: '#b9b0a0', flex: true },
    entry_sh:   { id: 'entry_sh',  name: 'مدخل مشترك',          zone: 1, area: 8,  minW: 2.1, vent: false, kind: 'circulation', color: '#b9b0a0', flex: true },
    reception:  { id: 'reception', name: 'بهو استقبال',         zone: 1, area: 16, minW: 2.8, vent: false, kind: 'circulation', color: '#cdc4b4', flex: true },
    buffet:     { id: 'buffet',    name: 'بوفية',               zone: 1, area: 7,  minW: 2.1, vent: false, kind: 'service', color: '#bfae96' },

    /* ---- الزون المشترك ---- */
    dining:     { id: 'dining',    name: 'صالة طعام',           zone: 2, area: 24, minW: 3.6, vent: true, kind: 'living', color: '#c7845f', minDepth: 3.4, dims: [[5, 4], [6, 4], [6, 5], [5, 5]], byPersons: true },

    /* ---- زون أهل البيت ---- */
    family:     { id: 'family',    name: 'صالة معيشة',          zone: 3, area: 20, minW: 3.6, vent: true, kind: 'living', color: '#7fa86f', minDepth: 3.6, dims: [[5, 4], [5, 5], [6, 4]], open: true },
    kitchen:    { id: 'kitchen',   name: 'مطبخ',                zone: 3, area: 16, minW: 3.0, vent: true, kind: 'service', color: '#6f9ea8', minDepth: 2.8, dims: [[4, 4], [4, 3], [5, 4]] },
    maid:       { id: 'maid',      name: 'غرفة خادمة',          zone: 3, area: 9,  minW: 2.5, vent: true, wet: 'full', kind: 'room', color: '#9c8aa5', minDepth: 2.8, dims: [[3, 3], [3, 4]] },
    store:      { id: 'store',     name: 'مخزن',                zone: 3, area: 6,  minW: 2.1, vent: false, kind: 'service', color: '#a0968a', dims: [[2, 3], [3, 3]] },
    laundry:    { id: 'laundry',   name: 'غسيل',                zone: 3, area: 6,  minW: 2.1, vent: true, kind: 'service', color: '#94a79c', dims: [[2, 3], [3, 3]] },

    /* ---- زون النوم ---- */
    master:     { id: 'master',    name: 'غرفة نوم رئيسية',     zone: 4, area: 20, minW: 3.6, vent: true, wet: 'suite', kind: 'room', color: '#8a7fb5', minDepth: 3.6, dims: [[5, 4], [5, 5], [4, 4], [6, 4]] },
    bed_bath:   { id: 'bed_bath',  name: 'غرفة نوم بحمام',      zone: 4, area: 16, minW: 3.6, vent: true, wet: 'full', kind: 'room', color: '#9a93c4', minDepth: 3.5, dims: [[4, 4], [5, 4], [4, 3.6]] },
    bed:        { id: 'bed',       name: 'غرفة نوم',            zone: 4, area: 16, minW: 3.6, vent: true, kind: 'room', color: '#9a93c4', minDepth: 3.5, dims: [[4, 4], [4, 3.6], [3.6, 4]] },
    wc_common:  { id: 'wc_common', name: 'دورة مياه مشتركة',    zone: 4, area: 4.86, minW: 1.8, vent: false, kind: 'wc', color: '#8fb8c9' },

    /* ---- ملحقات الفيلا ---- */
    garage:     { id: 'garage',    name: 'كراج سيارة',          zone: 1, area: 18, minW: 3.0, minDepth: 5.5, vent: true, kind: 'service', color: '#9aa4ad', dims: [[3, 6], [6, 6]] },
    driver:     { id: 'driver',    name: 'ملحق سائق',           zone: 3, area: 6.5, minW: 2.1, minDepth: 3.0, vent: true, wet: 'driverwc', kind: 'room', color: '#a89a86', dims: [[2.1, 3.1]] },
    yard:       { id: 'yard',      name: 'حوش داخلي',           zone: 3, area: 20, minW: 3.0, vent: false, kind: 'court', color: '#cfe3d6' },
    terrace:    { id: 'terrace',   name: 'سطح جلسات مكشوف',      zone: 3, area: 20, minW: 3.0, vent: false, kind: 'court', color: '#dfe8d2' },
    family_up:  { id: 'family_up', name: 'صالة عائلة (ترفيهي)', zone: 3, area: 24, minW: 3.6, minDepth: 3.6, vent: true, kind: 'living', color: '#8fb07f', dims: [[5, 4], [6, 4]], open: true },

    /* ---- تجاري ---- */
    shop:       { id: 'shop',      name: 'محل تجاري',           zone: 1, area: 50, minW: 4.0, vent: true, kind: 'commercial', color: '#c98f8f', minDepth: 3.5 },

    /* ---- خدمي ---- */
    core:       { id: 'core',      name: 'سلم ومصعد',           zone: 0, area: 0,  minW: 2.6, vent: false, kind: 'core', color: '#7d8894' },
    corridor:   { id: 'corridor',  name: 'ممر',                 zone: 0, area: 0,  minW: R.DEF.corridorMin, vent: false, kind: 'circulation', color: '#ded8cc' },
    court:      { id: 'court',     name: 'فناء داخلي / منور',   zone: 0, area: 0,  minW: 2.0, vent: false, kind: 'court', color: '#cfe3ea' }
  };

  /* الفراغات المنحوتة داخل الفراغ الأم (لا تُدرج بقائمة البرنامج) */
  var WET = {
    driver_wc: { id: 'bath_full', name: 'دورة مياه السائق', kind: 'wc', color: '#8fb8c9', w: 2.10, d: 1.60 },
    wash:      { id: 'wash',      name: 'مغاسل',            kind: 'wash', color: '#8fb8c9', w: R.DEF.guestWash.w, d: R.DEF.guestWash.d },
    wc_guest:  { id: 'wc_guest',  name: 'دورة مياه (كرسي)', kind: 'wc',   color: '#8fb8c9', w: R.DEF.guestWC.w,   d: R.DEF.guestWC.d },
    bath_full: { id: 'bath_full', name: 'دورة مياه',        kind: 'wc',   color: '#8fb8c9', w: R.DEF.bath.l,      d: R.DEF.bath.w },
    dress:     { id: 'dress',     name: 'ملابس',            kind: 'dress', color: '#bcae9a', w: R.DEF.dress.w,    d: R.DEF.dress.d }
  };

  /* المنحوتات المطلوبة لكل نوع مجموعة صحية */
  function wetParts(wet) {
    if (wet === 'guest') return [WET.wash, WET.wc_guest];        // مغاسل + كرسي فقط
    if (wet === 'full')  return [WET.bath_full];                 // متكاملة
    if (wet === 'suite') return [WET.bath_full, WET.dress];      // متكاملة + ملابس
    if (wet === 'driverwc') return [WET.driver_wc];               // 2.10 × 1.60
    return [];
  }

  /* ---------- برامج جاهزة حسب نوع المبنى ---------- */
  var PRESETS = {
    villa_ground: ['entry_sh', 'reception', 'guest_m', 'guest_w', 'dining', 'family', 'kitchen', 'maid', 'store'],
    villa_upper:  ['family_up', 'master', 'bed_bath', 'bed', 'bed', 'laundry'],
    apart_unit:   ['entry_sh', 'guest_m', 'dining', 'family', 'kitchen', 'master', 'bed_bath', 'bed'],
    duplex_lower: ['entry_sh', 'guest_m', 'dining', 'family', 'kitchen', 'store'],
    duplex_upper: ['family', 'master', 'bed_bath', 'bed'],
    commercial:   ['shop']
  };

  function make(id, over) {
    var base = CATALOG[id];
    if (!base) throw new Error('فراغ غير معروف: ' + id);
    var o = Object.assign({}, base, over || {});
    o.target = o.area;
    o.uid = id + '_' + (make._n = (make._n || 0) + 1);
    return o;
  }

  /* بناء قائمة فراغات من معرّفات مع مساحات مخصّصة */
  /* تطبيق أبعاد يدوية على فراغ: العرض × العمق كما أدخلها المصمم
     ولا يتجاوز التوزيع البعد المُدخل                                */
  function applyManual(item, mw, md) {
    if (mw > 0 && md > 0) {
      item.dims = [[mw, md]];
      item.area = +(mw * md).toFixed(2);
      item.manual = { w: mw, d: md };
      item.minDepth = Math.min(md, item.minDepth || md) - 0.35;
      item.maxDepth = md + 0.35;
      item.maxW = mw + 0.30;
    } else if (mw > 0) {
      item.manual = { w: mw };
      item.maxW = mw + 0.30;
      item.minW = Math.max(item.minW || 2.1, Math.min(mw, item.minW || mw));
    } else if (md > 0) {
      item.manual = { d: md };
      item.minDepth = Math.max(2.1, md - 0.35);
      item.maxDepth = md + 0.35;
    }
    return item;
  }

  function buildList(ids, custom) {
    custom = custom || {};
    return ids.map(function (id) {
      var over = {};
      if (custom[id] !== undefined) over.area = custom[id];
      return make(id, over);
    });
  }

  /* تحجيم البرنامج ليطابق المساحة المتاحة (بعد خصم الممرات والكور) */
  function scaleToFit(list, available, opts) {
    opts = opts || {};
    var sum = list.reduce(function (s, r) { return s + r.area; }, 0);
    if (sum <= 0) return list;
    var k = available / sum;
    // لا نُصغّر دورات المياه والكور
    var fixedKinds = { wc: 1, core: 1 };
    var fixedSum = 0, flexSum = 0;
    list.forEach(function (r) { if (fixedKinds[r.kind]) fixedSum += r.area; else flexSum += r.area; });
    var kFlex = flexSum > 0 ? (available - fixedSum) / flexSum : 1;
    kFlex = Math.max(0.35, kFlex);
    list.forEach(function (r) {
      r.target = fixedKinds[r.kind] ? r.area : Math.max(R.DEF.roomMinArea, r.area * kFlex);
    });
    return list;
  }

  /* ترتيب المسار: ضيافة ← مشترك ← أهل البيت ← نوم */
  function sortByPath(list) {
    return list.slice().sort(function (a, b) {
      if ((a.unit || 0) !== (b.unit || 0)) return (a.unit || 0) - (b.unit || 0);   // كل وحدة متجاورة
      if (a.zone !== b.zone) return a.zone - b.zone;                               // مسار: ضيافة ← مشترك ← أهل البيت ← نوم
      return (b.target || b.area) - (a.target || a.area);
    });
  }

  /* سلّم الأعماق المفضّلة للفراغ (بلا كسور قدر الإمكان) */
  var DEPTHS = [4.00, 5.00, 6.00, 3.60, 4.50, 5.50, 6.50];   // الأعداد الصحيحة أولًا
  function snapDepth(d, tol) {
    var best = null;
    DEPTHS.forEach(function (v) {
      var e = Math.abs(v - d);
      if (e <= (tol === undefined ? 0.70 : tol) && (!best || e < best.e)) best = { v: v, e: e };
    });
    return best ? best.v : d;
  }
  /* تقريب العرض: متر كامل إن أمكن، وإلا نصف متر */
  function snapWidth(w) {
    var whole = Math.round(w);
    if (Math.abs(whole - w) <= 0.26 && whole >= 2) return whole;
    return Math.round(w * 2) / 2;
  }

  /* مساحة صالة الطعام حسب عدد الأفراد: طاولة + حركة 0.90 م حولها */
  function diningForPersons(n) {
    n = Math.max(2, n || 6);
    var perSide = Math.ceil(n / 2);
    var tableL = Math.max(1.20, perSide * 0.65);
    var w = tableL + 1.80, d = 1.00 + 1.80;
    return { chairs: n, tableL: +tableL.toFixed(2), tableW: 1.00, area: +Math.max(16, w * d).toFixed(1), w: w, d: d };
  }

  function zoneName(z) {
    return ({ 0: 'خدمي', 1: 'زون الضيافة', 2: 'زون مشترك', 3: 'زون أهل البيت', 4: 'زون النوم' })[z] || '—';
  }

  global.Program = {
    CATALOG: CATALOG, WET: WET, PRESETS: PRESETS, wetParts: wetParts,
    DEPTHS: DEPTHS, snapDepth: snapDepth, snapWidth: snapWidth, diningForPersons: diningForPersons,
    applyManual: applyManual, make: make, buildList: buildList,
    scaleToFit: scaleToFit, sortByPath: sortByPath, zoneName: zoneName
  };
})(typeof window !== 'undefined' ? window : globalThis);
