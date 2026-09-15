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
    guest_m:    { id: 'guest_m',   name: 'مجلس رجال',          zone: 1, area: 35, minW: 4.0, vent: true, wet: 'guest', kind: 'living', color: '#c9a227' },
    guest_w:    { id: 'guest_w',   name: 'مجلس نساء',          zone: 1, area: 33, minW: 4.0, vent: true, wet: 'guest', kind: 'living', color: '#d9b44a' },
    entry_m:    { id: 'entry_m',   name: 'مدخل رجال',           zone: 1, area: 8,  minW: 2.1, vent: false, kind: 'circulation', color: '#b9b0a0' },
    entry_sh:   { id: 'entry_sh',  name: 'مدخل مشترك',          zone: 1, area: 9,  minW: 2.1, vent: false, kind: 'circulation', color: '#b9b0a0' },
    reception:  { id: 'reception', name: 'بهو استقبال',         zone: 1, area: 18, minW: 2.8, vent: false, kind: 'circulation', color: '#cdc4b4' },
    buffet:     { id: 'buffet',    name: 'بوفية',               zone: 1, area: 7,  minW: 2.1, vent: false, kind: 'service', color: '#bfae96' },

    /* ---- الزون المشترك ---- */
    dining:     { id: 'dining',    name: 'صالة طعام',           zone: 2, area: 26, minW: 3.4, vent: true, kind: 'living', color: '#c7845f' },

    /* ---- زون أهل البيت ---- */
    family:     { id: 'family',    name: 'صالة معيشة',          zone: 3, area: 32, minW: 3.6, vent: true, kind: 'living', color: '#7fa86f' },
    kitchen:    { id: 'kitchen',   name: 'مطبخ',                zone: 3, area: 20, minW: 2.7, vent: true, kind: 'service', color: '#6f9ea8' },
    maid:       { id: 'maid',      name: 'غرفة خادمة',          zone: 3, area: 9,  minW: 2.3, vent: true, wet: 'full', kind: 'room', color: '#9c8aa5' },
    store:      { id: 'store',     name: 'مخزن',                zone: 3, area: 7,  minW: 2.1, vent: false, kind: 'service', color: '#a0968a' },
    laundry:    { id: 'laundry',   name: 'غسيل',                zone: 3, area: 7,  minW: 2.1, vent: true, kind: 'service', color: '#94a79c' },

    /* ---- زون النوم ---- */
    master:     { id: 'master',    name: 'غرفة نوم رئيسية',     zone: 4, area: 24, minW: 3.6, vent: true, wet: 'suite', kind: 'room', color: '#8a7fb5' },
    bed_bath:   { id: 'bed_bath',  name: 'غرفة نوم بحمام',      zone: 4, area: 20, minW: 3.4, vent: true, wet: 'full', kind: 'room', color: '#9a93c4' },
    bed:        { id: 'bed',       name: 'غرفة نوم',            zone: 4, area: 18, minW: 3.2, vent: true, kind: 'room', color: '#9a93c4' },
    wc_common:  { id: 'wc_common', name: 'دورة مياه مشتركة',    zone: 4, area: 4.86, minW: 1.8, vent: false, kind: 'wc', color: '#8fb8c9' },

    /* ---- تجاري ---- */
    shop:       { id: 'shop',      name: 'محل تجاري',           zone: 1, area: 50, minW: 4.0, vent: true, kind: 'commercial', color: '#c98f8f' },

    /* ---- خدمي ---- */
    core:       { id: 'core',      name: 'سلم ومصعد',           zone: 0, area: 0,  minW: 2.6, vent: false, kind: 'core', color: '#7d8894' },
    corridor:   { id: 'corridor',  name: 'ممر',                 zone: 0, area: 0,  minW: R.DEF.corridorMin, vent: false, kind: 'circulation', color: '#ded8cc' },
    court:      { id: 'court',     name: 'فناء داخلي / منور',   zone: 0, area: 0,  minW: 2.0, vent: false, kind: 'court', color: '#cfe3ea' }
  };

  /* الفراغات المنحوتة داخل الفراغ الأم (لا تُدرج بقائمة البرنامج) */
  var WET = {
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
    return [];
  }

  /* ---------- برامج جاهزة حسب نوع المبنى ---------- */
  var PRESETS = {
    villa_ground: ['entry_sh', 'reception', 'guest_m', 'guest_w', 'dining', 'family', 'kitchen', 'maid', 'store'],
    villa_upper:  ['family', 'master', 'bed_bath', 'bed', 'bed', 'laundry'],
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

  function zoneName(z) {
    return ({ 0: 'خدمي', 1: 'زون الضيافة', 2: 'زون مشترك', 3: 'زون أهل البيت', 4: 'زون النوم' })[z] || '—';
  }

  global.Program = {
    CATALOG: CATALOG, WET: WET, PRESETS: PRESETS, wetParts: wetParts, make: make, buildList: buildList,
    scaleToFit: scaleToFit, sortByPath: sortByPath, zoneName: zoneName
  };
})(typeof window !== 'undefined' ? window : globalThis);
