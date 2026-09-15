/* ============================================================
   rules.js — كود الاشتراطات التخطيطية والمعمارية
   كل القيم بالمتر / المتر المربع
   ============================================================ */
(function (global) {
  'use strict';

  var DEF = {
    /* الارتدادات */
    neighborSetback: 2.00,     // ارتداد الجار
    streetDivisor: 5,          // ارتداد الشارع = العرض ÷ 5
    streetMin: 3.00,
    streetMax: 6.00,           // لا يزيد عن 6 م ولو زاد الشارع عن 30 م
    streetCapWidth: 30.00,

    /* نسبة البناء */
    buildRatio: 0.60,

    /* الرصيف وتقويس الركن */
    sidewalk: { ratio: 0.10, min: 1.00, max: 3.10 },
    cornerRadius: 9.00,

    /* المواقف */
    stallW: 2.80,
    stallL: 5.50,
    aisleGapParallel: 0.60,
    commercialPerStall: 50,    // كل 50 م² تجاري = موقف
    residentialPerStall: 180,  // الوحدة 180 م² فأقل = موقف
    parkSetback: { perp: 6.00, angleMin: 4.00, angleMax: 5.00, parallel: 3.00 },

    /* الارتفاعات */
    groundMin: 4.50, groundMax: 5.75, groundDefault: 4.50,
    typical: 3.30, hvacAdd: 0.60,
    wallThin: 0.20, wallThick: 0.30, wallSwitchH: 3.30,

    /* الفراغات */
    roomMinWidth: 2.10,
    roomMinArea: 6.50,
    corridorMin: 1.20,
    unitMinArea: 60.00,
    lightwellMinW: 2.00, lightwellMinD: 3.00, lightwellMinA: 6.00,
    partition: 0.20,

    /* السلم */
    stair: { flightW: 1.20, tread: 0.30, riserMin: 0.15, riserMax: 0.16, maxStepsFlight: 14, wellW: 0.20, landing: 1.20 },
    stairForms: { 2: 'قلبتان (حرف U)', 3: 'ثلاث قلبات فوق بعضها' },

    /* المصعد — 1.80×1.80 افتراضيًا، وتقبل 1.70×1.70 كما في المخططات المرجعية */
    elev: { w: 1.80, d: 1.80, clear: 1.80 },
    elevOptions: [
      { key: 'p6',  name: 'مصعد ركاب 6 أشخاص', w: 1.70, d: 1.70, cabin: '1.10×1.40' },
      { key: 'p8',  name: 'مصعد ركاب 8 أشخاص', w: 1.80, d: 1.80, cabin: '1.30×1.40' },
      { key: 'bed', name: 'مصعد نقالة/أثاث',    w: 1.80, d: 2.40, cabin: '1.30×2.10' }
    ],

    /* دورة المياه الخاصة (متكاملة) */
    bath: { w: 1.80, l: 2.70, fixture: 0.90, doorOffset: 0.20, order: ['مغسلة', 'كرسي', 'مرشة'] },

    /* المجموعة الصحية لزون الضيافة — مستنبطة من المخططات المرجعية:
       مغاسل خارجية 2.70×1.70 يليها حمام بكرسي فقط 2.10×1.70 */
    guestWash: { w: 2.70, d: 1.70 },
    guestWC:   { w: 2.10, d: 1.70 },
    dress:     { w: 2.50, d: 3.00 },

    /* التقسيم الداخلي والأعمدة */
    partitionIn: 0.20,
    column: { w: 0.30, d: 0.60, square: 0.30 },

    /* البروز والملحق الأرضي والسور */
    projection: 1.25,
    annexRatioMax: 0.10,        // ملحق أرضي ملاصق للسور 1–10% من مساحة الأرض
    annexDepthMin: 2.50, annexDepthMax: 6.00,
    fence: { height: 2.80, thick: 0.25, gate1: 3.20, gate2: 6.00, pedGate: 1.20 },
    commercialModule: 50
  };

  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

  /* ---------- ارتداد الشارع حسب عرضه ---------- */
  function streetSetback(streetWidth, o) {
    o = o || DEF;
    var raw = streetWidth / o.streetDivisor;
    return clamp(raw, o.streetMin, o.streetMax);
  }

  /* ---------- عرض الرصيف = 10% من عرض الشارع (1.00 – 3.10 م) ---------- */
  function sidewalkWidth(streetWidth, o) {
    o = o || DEF;
    if (!streetWidth) return 0;
    return +clamp(streetWidth * o.sidewalk.ratio, o.sidewalk.min, o.sidewalk.max).toFixed(2);
  }

  /* ---------- الارتداد الذي يتطلبه نوع الموقف ---------- */
  function parkingSetback(type, angleDeg, o) {
    o = o || DEF;
    if (type === 'perp') return o.parkSetback.perp;               // عمودي 90° → 6 م
    if (type === 'parallel') return o.parkSetback.parallel;       // موازي → 3 م
    if (type === 'angle') {                                        // 45–60° → 4–5 م
      var a = clamp(angleDeg || 45, 45, 60);
      var t = (a - 45) / 15;                                       // 45°→4 م ، 60°→5 م
      return o.parkSetback.angleMin + t * (o.parkSetback.angleMax - o.parkSetback.angleMin);
    }
    return 0;
  }

  /* ---------- الارتداد النهائي لكل ضلع ----------
     edge = {type:'street'|'neighbor', streetWidth, extra}
     الشرط الأساسي عرض الشارع، ويُزاد لتحقيق المواقف أو برغبة المصمم */
  function edgeSetback(edge, parking, o) {
    o = o || DEF;
    var res = { base: 0, parking: 0, extra: edge.extra || 0, value: 0, governing: '', blind: !!edge.blind };
    if (edge.blind) {
      /* بناء صامت ملاصق للجار: بلا ارتداد وبلا فتحات */
      res.base = 0;
      res.governing = 'بناء صامت ملاصق (بلا ارتداد ولا فتحات)';
      res.value = res.extra;
      return res;
    }
    if (edge.type === 'neighbor') {
      res.base = o.neighborSetback;
      res.governing = 'جار (2.00 م)';
    } else {
      res.base = streetSetback(edge.streetWidth || 0, o);
      res.governing = 'عرض الشارع ' + edge.streetWidth + ' م ÷ ' + o.streetDivisor +
        ' = ' + (edge.streetWidth / o.streetDivisor).toFixed(2) + ' م → ' + res.base.toFixed(2) + ' م';
      if (parking && parking.enabled && edge.parkingOn !== false) {
        res.parking = parkingSetback(parking.type, parking.angle, o);
        if (res.parking > res.base) res.governing += ' | رُفع إلى ' + res.parking.toFixed(2) + ' م لمتطلب المواقف';
      }
    }
    res.value = Math.max(res.base, res.parking) + res.extra;
    return res;
  }

  /* ---------- عدد المواقف المطلوب ---------- */
  function requiredParking(prog, o) {
    o = o || DEF;
    var comm = Math.ceil((prog.commercialArea || 0) / o.commercialPerStall);
    var res = 0;
    (prog.units || []).forEach(function (u) {
      var n = u.count || 1;
      var per = Math.max(1, Math.ceil((u.area || 0) / o.residentialPerStall));
      res += n * per;
    });
    return { commercial: comm, residential: res, total: comm + res };
  }

  /* ---------- الارتفاعات والمناسيب ---------- */
  function heights(cfg, o) {
    o = o || DEF;
    var g = clamp(cfg.groundHeight || o.groundDefault, o.groundMin, o.groundMax);
    var t = (cfg.typicalHeight || o.typical) + (cfg.hvac ? o.hvacAdd : 0);
    var levels = [], z = 0, list = [];
    var n = Math.max(1, cfg.floors || 1);
    for (var i = 0; i < n; i++) {
      var h = i === 0 ? g : t;
      list.push({
        index: i,
        name: i === 0 ? 'الدور الأرضي' : (i === n - 1 && cfg.roofRoom ? 'دور الملحق' : 'الدور المتكرر ' + i),
        height: h, zFrom: z, zTo: z + h,
        wall: h > o.wallSwitchH ? o.wallThick : o.wallThin
      });
      levels.push(z); z += h;
    }
    return {
      groundHeight: g, typicalHeight: t, hvacAdd: cfg.hvac ? o.hvacAdd : 0,
      totalHeight: z, floors: list, siteLevel: cfg.siteLevel || 0
    };
  }

  function wallThickness(h, o) { o = o || DEF; return h > o.wallSwitchH ? o.wallThick : o.wallThin; }

  /* ---------- تصميم السلم ---------- */
  function stairDesign(floorHeight, o) {
    o = o || DEF; var s = o.stair;
    var nMin = Math.ceil(floorHeight / s.riserMax);      // أقل عدد قوائم (قائم 16 سم)
    var nMax = Math.floor(floorHeight / s.riserMin);     // أكبر عدد (قائم 15 سم)
    var n = nMin <= nMax ? nMin : Math.round(floorHeight / ((s.riserMin + s.riserMax) / 2));
    n = Math.max(2, n);
    var riser = floorHeight / n;
    var flights = Math.max(2, Math.ceil(n / s.maxStepsFlight));
    var per = Math.ceil(n / flights);
    if (per > s.maxStepsFlight) { flights++; per = Math.ceil(n / flights); }
    var run = (per - 1) * s.tread;                       // آخر قائم ينتهي بالبسطة
    /* شكل السلم: قلبتان بحرف U، وإن لزمت ثلاث قلبات تُركّب فوق بعضها
       في نفس بئر السلم (لا تتوسّع عرضًا) كما في المخططات المرجعية */
    var coreW = 2 * s.flightW + s.wellW;
    var coreL = run + 2 * s.landing;
    if (flights >= 3) coreL = run + 2.5 * s.landing;
    return {
      floorHeight: +floorHeight.toFixed(3), risers: n, riser: +riser.toFixed(4),
      riserOk: riser >= s.riserMin - 1e-6 && riser <= s.riserMax + 1e-6,
      tread: s.tread, flights: flights, stepsPerFlight: per,
      form: (DEF.stairForms && DEF.stairForms[Math.min(3, flights)]) || 'قلبتان (حرف U)',
      stacked: flights >= 3,
      runLength: +run.toFixed(2), coreW: +coreW.toFixed(2), coreL: +coreL.toFixed(2),
      flightW: s.flightW, landing: s.landing
    };
  }

  /* ---------- درج المدخل (ارتفاع الأرضي عن الطريق) ---------- */
  function entranceSteps(siteLevel, o) {
    o = o || DEF;
    if (!siteLevel || siteLevel <= 0.02) return { steps: 0, riser: 0, run: 0 };
    var n = Math.max(1, Math.ceil(siteLevel / o.stair.riserMax));
    return { steps: n, riser: +(siteLevel / n).toFixed(3), run: +(n * o.stair.tread).toFixed(2) };
  }

  /* ---------- كتلة السلم + المصعد ---------- */
  function coreSize(stair, withElevator, o, elevKey) {
    o = o || DEF;
    var w = stair.coreW, l = stair.coreL, ev = null;
    if (withElevator) {
      ev = null;
      for (var i = 0; i < o.elevOptions.length; i++) if (o.elevOptions[i].key === elevKey) ev = o.elevOptions[i];
      if (!ev) ev = o.elevOptions[1];
      // المصعد بجوار السلم مع ردهة أمامه لا تقل عن 1.80 م
      w = stair.coreW + ev.w + 0.20;
      l = Math.max(stair.coreL, ev.d + o.elev.clear);
    }
    return {
      w: +w.toFixed(2), l: +l.toFixed(2), area: +(w * l).toFixed(2),
      withElevator: !!withElevator, elev: ev,
      note: ev ? (ev.name + ' ' + ev.w + '×' + ev.d + ' م · كابينة ' + ev.cabin) : 'بدون مصعد'
    };
  }

  /* ---------- فحوصات الالتزام ---------- */
  function checkRoom(room, o) {
    o = o || DEF;
    var issues = [];
    if (room.kind === 'circulation' || room.kind === 'service') return issues;
    if (room.minDim !== undefined && room.minDim + 1e-3 < o.roomMinWidth)
      issues.push('العرض ' + room.minDim.toFixed(2) + ' م < الحد الأدنى ' + o.roomMinWidth.toFixed(2) + ' م');
    if (room.area + 1e-3 < o.roomMinArea)
      issues.push('المساحة ' + room.area.toFixed(2) + ' م² < الحد الأدنى ' + o.roomMinArea.toFixed(2) + ' م²');
    if (room.needsVent && !room.ventilated)
      issues.push('لا توجد تهوية طبيعية (واجهة أو منور)');
    return issues;
  }

  /* ---------- اشتراطات الحماية من الحريق (كود البناء السعودي SBC 801) ---------- */
  function fireRequirements(cfg) {
    var floors = cfg.floors || 1, height = cfg.totalHeight || 0;
    var floorArea = cfg.floorArea || 0, units = cfg.unitsTotal || 1;
    var out = [];
    var twoStairs = floors > 4 || floorArea > 500 || units > 8;
    out.push({
      ok: true, req: 'مخارج الطوارئ',
      text: twoStairs
        ? 'يلزم سلّمَا نجاة منفصلان (المبنى ' + floors + ' أدوار ومساحة الدور ' + floorArea.toFixed(0) + ' م²)'
        : 'يكفي سلّم نجاة واحد (حتى 4 أدوار ومساحة دور ≤ 500 م²) مع تحقق مسافة الانتقال',
      need: twoStairs ? 2 : 1
    });
    out.push({ ok: true, req: 'مسافة الانتقال', text: 'لا تزيد عن 30 م بدون رشاشات، و45 م عند توفير شبكة رشاشات آلية' });
    out.push({ ok: true, req: 'بئر السلم', text: 'محاط بجدران مقاومة للحريق ساعتين وأبواب مقاومة ساعة واحدة ذاتية الغلق' });
    var sprink = height > 23 || floors > 6;
    out.push({
      ok: true, req: 'شبكة الرشاشات الآلية',
      text: sprink ? 'إلزامية (الارتفاع ' + height.toFixed(2) + ' م / ' + floors + ' أدوار)' : 'غير إلزامية بهذا الارتفاع، ويُنصح بها',
      need: sprink
    });
    out.push({ ok: true, req: 'التهوية والضغط', text: height > 23 ? 'ضغط إيجابي لبئر السلم وردهة المصعد' : 'تهوية طبيعية أو ميكانيكية لبئر السلم' });
    out.push({ ok: true, req: 'الإنذار والكشف', text: 'نظام إنذار حريق مع كواشف دخان في الممرات وبئر السلم وردهات المصاعد' });
    out.push({ ok: true, req: 'عرض المخارج', text: 'عرض درج النجاة ≥ 1.10 م، وباب المخرج ≥ 0.90 م يفتح باتجاه الخروج' });
    out.push({ ok: true, req: 'إنارة الطوارئ', text: 'إنارة طوارئ ولوحات إرشادية مضيئة على كامل مسار الهروب' });
    if (height > 23) out.push({ ok: true, req: 'مصعد الإطفاء', text: 'مصعد مخصص لرجال الإطفاء بردهة محمية (المباني فوق 23 م)' });
    out.push({ ok: true, req: 'مصدر المياه', text: 'خزان وشبكة إطفاء (بكرات خراطيم) تغطي كل نقطة في الدور' });
    return out;
  }

  global.Rules = {
    fireRequirements: fireRequirements,
    DEF: DEF, clamp: clamp, sidewalkWidth: sidewalkWidth,
    streetSetback: streetSetback, parkingSetback: parkingSetback, edgeSetback: edgeSetback,
    requiredParking: requiredParking, heights: heights, wallThickness: wallThickness,
    stairDesign: stairDesign, entranceSteps: entranceSteps, coreSize: coreSize, checkRoom: checkRoom
  };
})(typeof window !== 'undefined' ? window : globalThis);
