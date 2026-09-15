/* ============================================================
   app.js — واجهة التطبيق والتحكم
   ============================================================ */
(function () {
  'use strict';
  var G = Geom, R = Rules, P = Program, LE = LayoutEngine, D = Draw;
  var $ = function (id) { return document.getElementById(id); };

  /* ---------------- الحالة ---------------- */
  var S = {
    plotMode: 'rect', pw: 25, ph: 30, coords: [],
    gridSize: 1, ratio: 0.60, projectionDepth: 1.25, fillRatio: false,
    edgeDefs: [], setbacks: [], plot: null, plotCut: null, corners: [], sidewalks: [],
    cornerRadius: 9, envelope: null, projection: null,
    parking: { enabled: true, type: 'perp', angle: 45, optimize: true },
    parkingResult: null, parkingRequired: null,
    bldType: 'villa', floors: 2, unitsPerFloor: 1, hGround: 4.5, hTypical: 3.3,
    hvac: false, siteLevel: 0.45, elevator: true, elevKey: 'p8', corePoint: null, pickMode: false,
    commArea: 0, unitArea: 180, persons: 6,
    heights: null, stairs: [], core: null,
    programs: {}, activeFloor: 0,
    corrW: 1.30, roomDepth: 4.8, wallMode: 'auto', riser: 0.16,
    courtMode: 'auto', courtArea: 0, courtPoint: null, pickCourt: false,
    optGarage: false, garageCars: 2, optDriver: false, optYard: false, optTerrace: false,
    villaPattern: 'repeat', unitPattern: 'mirror', entryPattern: 'right-majlis',
    fence: true, gateCars: 2, annexRatio: 0, annexEdge: 0,
    subdivEnabled: false, subdivCount: 2, subdivAttached: false,
    lotMinArea: 200, lotMinFrontage: 10, lots: null, activeLot: 0, cuts: null,
    zoneModel: null, zoneOrder: null, entries: [], mode: 'plan',
    proposals: [], chosen: 0,
    layers: { context: true, setback: true, projection: true, parking: true, floor: true, walls: true, labels: true, dims: true, doors: true, furniture: true, windows: true, columns: true, yards: true },
    messages: []
  };

  var cv = $('cv'), ctx2d = cv.getContext('2d'), view = new D.View(cv);

  /* ============================================================
     قراءة المدخلات
     ============================================================ */
  function num(id, def) { var v = parseFloat($(id).value); return isNaN(v) ? def : v; }

  function readInputs() {
    S.plotMode = $('plotMode').value;
    S.pw = num('pw', 25); S.ph = num('ph', 30);
    S.gridSize = parseFloat($('gridSize').value);
    S.ratio = num('ratio', 60) / 100;
    S.projectionDepth = num('projection', 1.25);
    S.fillRatio = $('fillRatio').checked;
    S.parking.enabled = $('parkOn').checked;
    S.parking.type = $('parkType').value;
    S.parking.angle = num('parkAngle', 45);
    R.DEF.stallW = num('stallW', 2.8); R.DEF.stallL = num('stallL', 5.5);
    S.parking.optimize = $('parkOpt').checked;
    S.bldType = $('bldType').value;
    S.floors = Math.max(1, Math.round(num('floors', 2)));
    S.unitsPerFloor = Math.max(1, Math.round(num('unitsPerFloor', 1)));
    S.hGround = R.clamp(num('hGround', 4.5), R.DEF.groundMin, R.DEF.groundMax);
    S.hTypical = num('hTypical', 3.3);
    S.hvac = $('hvac').checked;
    S.siteLevel = num('siteLevel', 0.45);
    S.elevKey = $('elev').value;
    S.elevator = S.elevKey !== '0';
    S.commArea = num('commArea', 0);
    S.unitArea = num('unitArea', 180);
    S.persons = Math.max(2, Math.round(num('persons', 6)));
    S.corrW = Math.max(R.DEF.corridorMin, num('corrW', 1.3));
    S.roomDepth = num('roomDepth', 4.8);
    S.wallMode = $('wallMode').value;
    S.riser = R.clamp(num('riser', 0.16), 0.15, 0.16);
    S.courtMode = $('courtMode').value;
    S.courtArea = num('courtArea', 0);
    S.optGarage = $('optGarage').checked;
    S.garageCars = parseInt($('garageCars').value, 10) || 2;
    S.optDriver = $('optDriver').checked;
    S.optYard = $('optYard').checked;
    S.optTerrace = $('optTerrace').checked;
    S.villaPattern = $('villaPattern').value;
    S.unitPattern = $('unitPattern').value;
    S.entryPattern = $('entryPattern').value;
    S.fence = $('optFence').checked;
    S.gateCars = parseInt($('gateCars').value, 10) || 2;
    S.annexRatio = R.clamp(num('annexRatio', 0), 0, 10) / 100;
    S.annexEdge = parseInt($('annexEdge').value, 10) || 0;
    S.subdivEnabled = $('subdivOn').checked;
    S.subdivCount = Math.max(2, Math.round(num('subdivCount', 2)));
    S.subdivAttached = $('subdivAttached').checked;
    S.lotMinArea = num('lotMinArea', 200);
    S.lotMinFrontage = num('lotMinFront', 10);
    $('hGround').value = S.hGround.toFixed(2);
  }

  /* ============================================================
     بناء مضلع الأرض
     ============================================================ */
  function buildPlot() {
    if (S.plotMode === 'coords' && S.coords.length >= 3) {
      S.plot = G.clean(G.ensureCCW(S.coords.map(function (c) { return { x: c.x, y: c.y }; })));
    } else {
      S.plot = G.rect(0, 0, S.pw, S.ph);
    }
    syncEdgeDefs();
  }

  function syncEdgeDefs() {
    var eds = G.edges(S.plot);
    var old = S.edgeDefs;
    S.edgeDefs = eds.map(function (e, i) {
      var o = old[i] || {};
      var isFirst = i === 0;
      return {
        type: o.type || (isFirst ? 'street' : 'neighbor'),
        streetWidth: o.streetWidth === undefined ? (isFirst ? 20 : 0) : o.streetWidth,
        name: o.name || (o.type === 'street' || isFirst ? 'شارع' : 'جار'),
        parkingOn: o.parkingOn === undefined ? true : o.parkingOn,
        extra: o.extra || 0, blind: !!o.blind,
        length: e.length
      };
    });
  }

  /* ============================================================
     الحساب الكامل
     ============================================================ */
  function compute() {
    S.messages = [];
    readInputs(); buildPlot();
    if (S.subdivEnabled && S.bldType !== 'apart' && S.bldType !== 'mixed') { computeLots(); return; }
    S.lots = null; S.parentPlot = null; S.cuts = null;
    computeCore();
    generateProposals();
  }

  /* ---------- تقسيم الأرض إلى قطع مستقلة ---------- */
  var LOT_KEYS = ['plot', 'edgeDefs', 'setbacks', 'setbackDetail', 'plotCut', 'corners', 'sidewalks',
    'blindLines', 'annex', 'envelope', 'projection', 'plotArea', 'allowedArea', 'envArea',
    'parkingResult', 'parkingRequired', 'entries', 'zoneModel', 'proposals', 'chosen', 'fenceOn', 'messages'];

  function snapLot() { var o = {}; LOT_KEYS.forEach(function (k) { o[k] = S[k]; }); return o; }
  function applyLot(o) { LOT_KEYS.forEach(function (k) { S[k] = o[k]; }); }

  function computeLots() {
    var parentPlot = S.plot, parentDefs = S.edgeDefs;
    var sp = Subdivide.split(parentPlot, parentDefs, { count: S.subdivCount, attached: S.subdivAttached });
    S.parentPlot = parentPlot; S.parentDefs = parentDefs; S.cuts = sp.cuts;
    S.lotChecks = Subdivide.validate(sp.lots, S.lotMinArea || 150, S.lotMinFrontage || 8);
    var out = [];
    sp.lots.forEach(function (l, i) {
      S.plot = l.poly; S.edgeDefs = l.edgeDefs; S.messages = [];
      S.entries = null; S.entriesStale = true; S.zoneModel = null;
      /* الفلل المتعاكسة: تُعكس القطع الزوجية */
      S._lotMirror = (S.villaPattern === 'mirror' && i % 2 === 1);
      computeCore();
      generateProposals();
      var snap = snapLot();
      snap.lotIndex = i + 1; snap.lotArea = l.area; snap.frontage = l.frontage;
      snap.checks = S.lotChecks[i];
      out.push(snap);
    });
    S.lots = out;
    S.activeLot = Math.min(S.activeLot || 0, out.length - 1);
    S.parentArea = G.area(parentPlot);
    if (out.length) applyLot(out[S.activeLot]);
  }

  function computeCore() {
    /* 1) الارتدادات */
    S.setbackDetail = S.edgeDefs.map(function (d) { return R.edgeSetback(d, S.parking); });
    S.setbacks = S.setbackDetail.map(function (x) { return x.value; });

    /* 2) المواقف المطلوبة */
    var unitsCount = S.bldType === 'villa' ? 1 : (S.bldType === 'duplex' ? 2 : S.unitsPerFloor * Math.max(1, S.floors - (S.bldType === 'mixed' ? 1 : 0)));
    S.parkingRequired = R.requiredParking({
      commercialArea: S.commArea,
      units: [{ count: unitsCount, area: S.unitArea }]
    });

    /* 2-ب) تقويس الأركان عند التقاء شارعين (نصف قطر 9 م) + الأرصفة */
    var eds0 = G.edges(S.plot), nE = eds0.length;
    S.sidewalks = S.edgeDefs.map(function (d) { return d.type === 'street' ? R.sidewalkWidth(d.streetWidth) : 0; });
    var radii = S.plot.map(function (_, i) {
      var prev = S.edgeDefs[(i - 1 + nE) % nE], cur = S.edgeDefs[i];
      return (prev && cur && prev.type === 'street' && cur.type === 'street') ? (S.cornerRadius || R.DEF.cornerRadius) : 0;
    });
    var fil = G.filletCorners(S.plot, radii, 14);
    S.plotCut = fil.poly;
    S.corners = fil.corners;

    /* 3) تخطيط المواقف (مع تحسين الارتداد عند الحاجة) */
    if (S.parking.enabled) {
      if (S.parking.optimize) {
        var opt = Parking.optimizeSetback(S.plot, S.setbacks, S.edgeDefs, S.parking, S.parkingRequired.total, 6, S.corners);
        S.parkingResult = opt.result;
        if (opt.setbacks && opt.extra > 0) {
          S.setbacks = opt.setbacks;
          S.messages.push({ t: 'warn', m: 'زيد ارتداد الشارع بمقدار ' + opt.extra.toFixed(2) + ' م لتحقيق ' + opt.result.count + ' موقف' });
        }
      } else {
        S.parkingResult = Parking.layout(S.plot, S.setbacks, S.edgeDefs, S.parking, S.corners);
      }
      var note = Parking.deficitNote(S.parkingRequired.total, S.parkingResult.count);
      if (note) S.messages.push({ t: 'bad', m: note });
    } else {
      S.parkingResult = Parking.layout(S.plot, S.setbacks, S.edgeDefs, { enabled: false }, S.corners);
    }

    /* 4) حيّز البناء */
    S.envelope = G.offsetPerEdge(S.plot, S.setbacks);
    if (S.envelope && S.corners.length) {
      /* حدّ البناء يتبع تقويس الركن أيضًا */
      var cutEnv = G.clipToConvex(S.envelope, S.plotCut);
      if (cutEnv && G.area(cutEnv) > 20) S.envelope = cutEnv;
    }
    if (!S.envelope) {
      S.messages.push({ t: 'bad', m: 'الارتدادات أكبر من أبعاد الأرض — لا يوجد حيّز بناء' });
      S.proposals = []; return;
    }
    /* حيّز الأدوار العلوية مع البروز 1.25 م من جهة الشارع */
    var upSb = S.setbacks.map(function (v, i) {
      return S.edgeDefs[i].type === 'street' ? Math.max(0.5, v - S.projectionDepth) : v;
    });
    S.projection = G.offsetPerEdge(S.plot, upSb);

    S.plotArea = G.area(S.plot);
    S.allowedArea = S.plotArea * S.ratio;
    S.envArea = G.area(S.envelope);

    /* 5) الارتفاعات والسلم */
    S.heights = R.heights({
      floors: S.floors, groundHeight: S.hGround, typicalHeight: S.hTypical,
      hvac: S.hvac, siteLevel: S.siteLevel
    });
    S.stairs = S.heights.floors.map(function (f) { return R.stairDesign(f.height); });
    S.entranceSteps = R.entranceSteps(S.siteLevel);

    /* 5-ب) خطوط الجدران الصامتة والملحق الأرضي والسور */
    var eds1 = G.edges(S.plot);
    S.blindLines = [];
    S.edgeDefs.forEach(function (d, i) {
      if (d.blind) S.blindLines.push({ p: eds1[i].mid, n: eds1[i].inward, edge: i });
    });
    S.annex = null;
    if (S.annexRatio > 0) {
      var ei = Math.min(S.annexEdge, eds1.length - 1), e2 = eds1[ei];
      var aArea = S.plotArea * S.annexRatio;
      var dep = R.clamp(aArea / e2.length, R.DEF.annexDepthMin, R.DEF.annexDepthMax);
      var len = R.clamp(aArea / dep, 2.5, e2.length - 1.0);
      var t0 = (e2.length - len) / 2;
      var a1 = G.add(e2.a, G.mul(e2.dir, t0)), b1 = G.add(e2.a, G.mul(e2.dir, t0 + len));
      S.annex = {
        poly: [a1, b1, G.add(b1, G.mul(e2.inward, dep)), G.add(a1, G.mul(e2.inward, dep))],
        area: +(len * dep).toFixed(2), w: +len.toFixed(2), d: +dep.toFixed(2),
        edge: ei, ratio: +(S.annexRatio * 100).toFixed(1)
      };
    }
    S.fenceOn = S.fence && S.bldType !== 'apart' && S.bldType !== 'mixed';

    /* 6) المداخل ودايقرام الزونات */
    var kinds = (S.bldType === 'apart' || S.bldType === 'mixed')
      ? ['units', 'guest', 'service'] : ['guest', 'family'];
    if (!S.entries || !S.entries.length || S.entriesStale) {
      S.entries = Zoning.defaultEntries(S.plot, S.edgeDefs, kinds);
      S.entriesStale = false;
    }
    buildZoneModel();

  }

  function activeFloorInfo() {
    var i = Math.min(S.activeFloor, S.heights.floors.length - 1);
    return S.heights.floors[i];
  }

  function wallThicknessFor(f) {
    if (S.wallMode === 'auto') return R.wallThickness(f.height);
    return parseFloat(S.wallMode);
  }

  function entrySideFor(env) {
    /* أعرض شارع يحدد جهة المدخل */
    var eds = G.edges(S.plot), best = -1, bw = -1;
    S.edgeDefs.forEach(function (d, i) {
      if (d.type === 'street' && (d.streetWidth || 0) > bw) { bw = d.streetWidth; best = i; }
    });
    if (best < 0) best = 0;
    var ang = G.dominantAngle(env);
    var n = G.rot(eds[best].inward, -ang);          // العمودي الداخلي في الإطار المحلي
    if (Math.abs(n.y) >= Math.abs(n.x)) return n.y > 0 ? 'S' : 'N';
    return n.x > 0 ? 'W' : 'E';
  }

  function programFor(floorIdx) {
    if (!S.programs[floorIdx]) S.programs[floorIdx] = defaultProgram(floorIdx);
    return S.programs[floorIdx];
  }

  function defaultProgram(i) {
    var t = S.bldType;
    if (t === 'mixed' && i === 0) {
      var n = Math.max(1, Math.round((S.commArea || 100) / R.DEF.commercialModule));
      var out = [];
      for (var k = 0; k < n; k++) out.push({ id: 'shop', area: R.DEF.commercialModule });
      return out;
    }
    var ids;
    if (t === 'villa') ids = i === 0 ? P.PRESETS.villa_ground : P.PRESETS.villa_upper;
    else if (t === 'duplex') ids = i === 0 ? P.PRESETS.duplex_lower : P.PRESETS.duplex_upper;
    else ids = P.PRESETS.apart_unit;
    return ids.map(function (id) { return { id: id, area: P.CATALOG[id].area }; });
  }

  function villaExtras(floorIdx) {
    var ex = [];
    if (S.bldType !== 'villa' && S.bldType !== 'duplex') return ex;
    if (floorIdx === 0) {
      if (S.optGarage) ex.push({ id: 'garage', area: S.garageCars > 1 ? 36 : 18 });
      if (S.optDriver) ex.push({ id: 'driver', area: 6.5 });
      if (S.optYard) ex.push({ id: 'yard', area: Math.max(20, S.courtArea || 20) });
    } else if (S.optTerrace && floorIdx === Math.max(1, S.floors - 1)) {
      ex.push({ id: 'terrace', area: 20 });
    }
    return ex;
  }

  /* يُحدّد أي فراغ يستضيف المجموعة الصحية للضيافة وترتيب المسار */
  function applyEntryPattern(items) {
    var pat = S.entryPattern || 'right-majlis';
    var guests = items.filter(function (i) { return i.wet === 'guest'; });
    if (!guests.length) return;
    if (pat === 'majlis-dining') {
      /* دورة المياه بين المجلس وصالة الطعام لتخدم الفراغين */
      var din = items.filter(function (i) { return i.id === 'dining'; });
      if (din.length) {
        guests.forEach(function (g, i) {
          if (i === 0) { g.wet = null; din[0].wet = 'guest'; din[0].wetShared = true; }
        });
      }
    } else if (pat === 'entry-hub') {
      /* المدخل موزّع: دورة المياه على المدخل نفسه */
      var ent = items.filter(function (i) { return i.kind === 'circulation'; });
      if (ent.length) {
        guests.forEach(function (g, i) { if (i === 0) { g.wet = null; ent[0].wet = 'guest'; ent[0].wetShared = true; } });
      }
    }
    /* المدخل دائمًا قبل المجلس في المسار (المجلس على اليمين عند الدخول) */
    items.forEach(function (i) {
      if (i.kind === 'circulation') i.zone = 1;
      if (i.id === 'guest_m') i.zone = 1.1;
      if (i.id === 'guest_w') i.zone = 1.2;
    });
  }

  function itemsFor(floorIdx) {
    var list = programFor(floorIdx).concat(villaExtras(floorIdx)), units = 1;
    if (S.bldType === 'apart' || S.bldType === 'mixed') units = S.unitsPerFloor;
    if (S.bldType === 'duplex') units = 2;
    if (S.bldType === 'mixed' && floorIdx === 0) units = 1;
    var items = [];
    for (var u = 0; u < units; u++) {
      var rows = list;
      /* فيلتان متلاصقتان متعاكستان: يُعكس مسار الوحدة الثانية */
      var mirrorOn = (S.bldType === 'duplex' && S.villaPattern === 'mirror') ||
                     ((S.bldType === 'apart' || S.bldType === 'mixed') && S.unitPattern === 'mirror');
      if (S._lotMirror) mirrorOn = !mirrorOn;
      if (mirrorOn && u % 2 === 1) rows = list.slice().reverse();
      rows.forEach(function (row) {
        var base = P.CATALOG[row.id];
        if (!base) return;
        var it = Object.assign({}, base);
        it.area = row.area || base.area;
        if (base.byPersons) it.area = Math.max(it.area, P.diningForPersons(S.persons).area);
        if (row.w > 0 || row.d > 0) P.applyManual(it, row.w || 0, row.d || 0);
        it.unit = units > 1 ? (u + 1) : 0;
        if (units > 1) it.name = base.name + ' (و' + (u + 1) + ')';
        it.mirror = (mirrorOn && u % 2 === 1) || (S._lotMirror && units === 1);
        items.push(it);
      });
    }
    /* نمط المدخل: المدخل موزّع — يمين مجلس ويسار دورة مياه،
       أو المجلس وصالة الطعام وبينهما دورة مياه تخدم الفراغين      */
    applyEntryPattern(items);
    var sorted = P.sortByPath(items);
    var anyMirror = sorted.some(function (x) { return x.mirror; });
    if (anyMirror) {
      /* كل وحدة زوجية يبقى ترتيبها معكوسًا بعد الفرز (الوحدة المجاورة معاكسة) */
      var groups = {};
      sorted.forEach(function (x) { (groups[x.unit || 0] = groups[x.unit || 0] || []).push(x); });
      sorted = [];
      Object.keys(groups).sort(function (a, b) { return a - b; }).forEach(function (k) {
        var g = groups[k];
        if (g[0] && g[0].mirror) g = g.reverse();
        sorted = sorted.concat(g);
      });
    }
    return sorted;
  }

  function buildZoneModel() {
    var items = itemsFor(S.activeFloor);
    var stair = S.stairs[S.activeFloor] || S.stairs[0];
    var core = R.coreSize(stair, S.elevator && S.floors > 1, null, S.elevKey);
    var m = Zoning.build(items, { order: S.zoneOrder, core: S.floors > 1 ? core : null });
    var box = G.bbox(S.envelope || S.plot);
    var ang = Zoning.entryAngleOf(S.entries, { x: (box.minX + box.maxX) / 2, y: (box.minY + box.maxY) / 2 });
    Zoning.arrange(m, box, ang);
    if (S.zoneModel && S.zonePositions) {
      m.zones.forEach(function (z) {
        var old = S.zonePositions[z.id];
        if (old) { z.x = old.x; z.y = old.y; z.angle = old.angle; }
      });
    }
    S.zoneModel = m;
    return m;
  }

  function generateProposals() {
    var f = activeFloorInfo();
    var env = S.activeFloor === 0 ? S.envelope : (S.projection || S.envelope);
    var stair = S.stairs[S.activeFloor] || R.stairDesign(f.height);
    S.core = R.coreSize(stair, S.elevator && (S.floors > 1), null, S.elevKey);
    var items = itemsFor(S.activeFloor);
    if (!items.length) { S.proposals = []; return; }
    /* عند تقسيم الأرض لأكثر من فيلا: لكل وحدة سلم مستقل */
    var sharedCore = S.floors > 1 ? S.core : null;
    if (S.bldType === 'duplex' && S.floors > 1) {
      var perUnit = [];
      [1, 2].forEach(function (u) {
        perUnit.push({
          id: 'core', name: 'سلم الفيلا ' + u, kind: 'core', zone: 0,
          color: P.CATALOG.core.color, area: S.core.area, target: S.core.area, minW: S.core.w,
          fixedW: S.core.w, fixedD: S.core.l, vent: false, core: true, unit: u, spec: S.core
        });
      });
      /* يُدرج سلم كل وحدة بعد مدخلها */
      var out2 = [], done = {};
      items.forEach(function (it) {
        out2.push(it);
        var u = it.unit || 1;
        if (!done[u] && it.kind === 'circulation') { out2.push(perUnit[u - 1] || perUnit[0]); done[u] = 1; }
      });
      [1, 2].forEach(function (u) { if (!done[u] && perUnit[u - 1]) out2.push(perUnit[u - 1]); });
      items = out2;
      sharedCore = null;
    }
    S.proposals = LE.generate({
      envelope: env, allowedArea: S.allowedArea, items: items,
      core: sharedCore, stair: stair,
      entrySide: entrySideFor(env), corridorWidth: S.corrW,
      roomDepth: S.roomDepth, fillRatio: S.fillRatio, corePoint: S.corePoint, persons: S.persons,
      wallExt: wallThicknessFor(f), courtMode: S.courtMode, courtArea: S.courtArea,
      blindLines: S.blindLines,
      courtPoint: S.courtPoint, zoneOrder: S.zoneOrder, entries: S.entries
    }, 8);
    S.chosen = 0;
  }

  /* ============================================================
     الرسم
     ============================================================ */
  function sizeCanvas() {
    var dpr = window.devicePixelRatio || 1;
    var w = cv.parentElement.clientWidth, h = cv.parentElement.clientHeight;
    cv.width = w * dpr; cv.height = h * dpr; view._dpr = dpr;
  }

  function scene() {
    var f = activeFloorInfo();
    return {
      plot: S.plot, envelope: S.envelope,
      projection: S.activeFloor > 0 ? S.projection : (S.floors > 1 ? S.projection : null),
      edgeDefs: S.edgeDefs, setbacks: S.setbacks, plotCut: S.plotCut, corners: S.corners,
      sidewalks: S.sidewalks, entries: S.entries, blindLines: S.blindLines,
      annex: S.activeFloor === 0 ? S.annex : null,
      fence: S.fenceOn ? { gate: S.gateCars > 1 ? R.DEF.fence.gate2 : R.DEF.fence.gate1, cars: S.gateCars } : null,
      bldType: S.bldType,
      lots: S.lots, cuts: S.cuts, parentPlot: S.parentPlot, activeLot: S.activeLot,
      parking: S.activeFloor === 0 ? S.parkingResult : null,
      proposal: S.proposals[S.chosen] || null,
      wallThickness: wallThicknessFor(f),
      gridSize: S.gridSize, layers: S.layers
    };
  }

  function draw() {
    sizeCanvas();
    view.grid = S.gridSize;
    if (S.mode === 'zones') { drawZones(); return; }
    D.render(ctx2d, view, scene());
  }

  var cvz = $('cvz'), ctxz = cvz.getContext('2d'), viewz = new D.View(cvz);
  function drawZones() {
    var dpr = window.devicePixelRatio || 1;
    var w = cvz.parentElement.clientWidth, h = cvz.parentElement.clientHeight;
    cvz.width = w * dpr; cvz.height = h * dpr; viewz._dpr = dpr;
    viewz.scale = view.scale; viewz.ox = view.ox; viewz.oy = view.oy;
    if (!S.zoneModel) buildZoneModel();
    Zoning.draw(ctxz, viewz, S.zoneModel, {
      plot: S.plot, plotCut: S.plotCut, edgeDefs: S.edgeDefs,
      envelope: S.envelope, entries: S.entries
    });
  }

  function setMode(m) {
    S.mode = m;
    document.body.dataset.mode = m;
    if (m === 'zones') { viewz.grid = S.gridSize; drawZones(); } else draw();
  }

  /* ============================================================
     مصغّرات المقترحات
     ============================================================ */
  function renderProps() {
    var box = $('props'); box.innerHTML = '';
    if (!S.proposals.length) {
      box.innerHTML = '<div class="hint" style="padding:6px 10px">اضغط «توليد المقترحات» لعرض بدائل توزيع الدور.</div>';
      return;
    }
    S.proposals.forEach(function (p, i) {
      var d = document.createElement('div');
      d.className = 'prop' + (i === S.chosen ? ' on' : '');
      var c = document.createElement('canvas'); c.width = 300; c.height = 192;
      d.appendChild(c);
      var t = document.createElement('div'); t.className = 'tt'; t.textContent = p.label; d.appendChild(t);
      var sc = document.createElement('div'); sc.className = 'sc';
      sc.textContent = 'تقييم ' + p.score + ' · تهوية ' + p.metrics.ventPct + '% · بصمة ' + p.metrics.footprint + ' م²';
      d.appendChild(sc);
      d.onclick = function () {
        S.chosen = i; renderProps(); draw(); renderReport();
        if (isPhone()) setView('plan');
      };
      box.appendChild(d);

      var cc = c.getContext('2d'), v2 = new D.View(c); v2._dpr = 1;
      v2.showGrid = false;
      v2.fit(S.plot, 4, 2.0);
      D.render(cc, v2, {
        plot: S.plot, envelope: S.envelope, edgeDefs: S.edgeDefs, setbacks: S.setbacks,
        parking: S.activeFloor === 0 ? S.parkingResult : null, proposal: p,
        wallThickness: wallThicknessFor(activeFloorInfo()), gridSize: S.gridSize,
        layers: { context: false, setback: true, parking: true, floor: true, walls: true, labels: false, dims: false, doors: false, furniture: false, yards: true }
      });
    });
  }

  /* ============================================================
     التقرير
     ============================================================ */
  function renderReport() {
    var el = $('report');
    var p = S.proposals[S.chosen];
    var f = activeFloorInfo();
    var h = [];

    /* رسائل */
    S.messages.forEach(function (m) {
      h.push('<div class="' + (m.t === 'bad' ? 'errbox' : 'warnbox') + '">' + m.m + '</div>');
    });

    if (S.lots && S.lots.length > 1) {
      h.push('<h3>تقسيم الأرض إلى قطع مستقلة</h3><table class="t"><tr><th>القطعة</th><th>المساحة</th><th>الواجهة</th><th>حيّز البناء</th><th>البصمة</th><th>المواقف</th><th>المطابقة</th></tr>');
      S.lots.forEach(function (lt, i) {
        var pp = lt.proposals && lt.proposals[lt.chosen || 0];
        h.push('<tr' + (i === S.activeLot ? ' style="background:#fdf6ea"' : '') + '><td>قطعة ' + lt.lotIndex + '</td><td>' + lt.lotArea.toFixed(2) +
          ' م²</td><td>' + lt.frontage.toFixed(2) + ' م</td><td>' + (lt.envArea || 0).toFixed(2) +
          ' م²</td><td>' + (pp ? pp.metrics.footprint.toFixed(2) : '—') + ' م²</td><td>' +
          (lt.parkingResult ? lt.parkingResult.count : 0) + '</td><td style="color:' +
          (lt.checks && lt.checks.ok ? '#3a7d54' : '#b02a2a') + '">' +
          (lt.checks && lt.checks.ok ? 'مطابقة' : (lt.checks ? lt.checks.issues.join('، ') : '—')) + '</td></tr>');
      });
      h.push('</table>');
      h.push('<div class="hint">كل قطعة لها أضلاعها وارتداداتها ومواقفها وتصميمها المستقل. الحد بين القطعتين ' +
        (S.subdivAttached ? '<b>ملاصق بلا ارتداد (جدار صامت)</b>' : '<b>حد جار بارتداد 2.00 م</b>') + '.</div>');
    }
    h.push('<h3>بيانات ' + (S.lots && S.lots.length > 1 ? 'القطعة النشطة' : 'الأرض') + ' والارتدادات</h3><div class="kv">');
    kv(h, 'مساحة الأرض', S.plotArea.toFixed(2) + ' م²');
    kv(h, 'نسبة البناء المسموحة', (S.ratio * 100).toFixed(0) + '% = ' + S.allowedArea.toFixed(2) + ' م²');
    kv(h, 'مساحة حيّز الارتداد', S.envArea.toFixed(2) + ' م²');
    if (p) {
      kv(h, 'بصمة المبنى المقترحة', p.metrics.footprint + ' م²');
      kv(h, 'نسبة البناء المحققة', (p.metrics.footprint / S.plotArea * 100).toFixed(1) + '%');
      kv(h, 'أبعاد الكتلة', p.metrics.massW + ' × ' + p.metrics.massH + ' م');
      kv(h, 'الفناء/المنور', p.court ? (p.court.type + ' ' + p.court.w + '×' + p.court.h + ' = ' + p.court.area + ' م²') : 'بدون فناء — محور حركة على الضلع الطويل');
      kv(h, 'الأفنية الخارجية', p.metrics.yardArea + ' م²');
    }
    h.push('</div>');

    h.push('<h3>الارتداد والرصيف لكل ضلع</h3><table class="t"><tr><th>الضلع</th><th>النوع</th><th>الطول</th><th>الرصيف</th><th>الارتداد</th><th>عمق شريط المواقف</th><th>الحاكم</th></tr>');
    (S.setbackDetail || []).forEach(function (d, i) {
      var e = S.edgeDefs[i], sw = (S.sidewalks || [])[i] || 0;
      h.push('<tr><td>' + (i + 1) + '</td><td>' + (e.type === 'street' ? 'شارع ' + e.streetWidth + ' م' : 'جار') +
        '</td><td>' + e.length.toFixed(2) + '</td><td>' + (sw ? sw.toFixed(2) + ' م' : '—') +
        '</td><td><b>' + S.setbacks[i].toFixed(2) + '</b></td><td>' + (sw ? (sw + S.setbacks[i]).toFixed(2) + ' م' : '—') +
        '</td><td style="text-align:right">' + d.governing + '</td></tr>');
    });
    h.push('</table>');
    h.push('<div class="hint">عرض الرصيف = 10% من عرض الشارع (لا يقل عن 1.00 م ولا يزيد عن 3.10 م). ' +
      'المواقف تبدأ من حد الرصيف وتمتد حتى حد المبنى، فتبرز قليلًا خارج حد الأرض بمقدار عرض الرصيف.</div>');
    if (S.corners && S.corners.length) {
      h.push('<div class="okbox">تقويس الركن عند التقاء شارعين: ' + S.corners.length + ' ركن بنصف قطر ' +
        S.corners[0].radius.toFixed(2) + ' م — لا تُحتسب مواقف داخل الزاوية الركنية.</div>');
    }

    h.push('<h3>المواقف</h3><div class="kv">');
    kv(h, 'المطلوب (تجاري)', S.parkingRequired.commercial + ' موقف (' + S.commArea + ' م² ÷ 50)');
    kv(h, 'المطلوب (سكني)', S.parkingRequired.residential + ' موقف');
    kv(h, 'إجمالي المطلوب', '<b>' + S.parkingRequired.total + '</b> موقف');
    kv(h, 'المحقق بالتصميم', '<b>' + (S.parkingResult ? S.parkingResult.count : 0) + '</b> موقف');
    kv(h, 'نوع الموقف', ({ perp: 'عمودي 90°', angle: 'زاوية ' + S.parking.angle + '°', parallel: 'موازي' })[S.parking.type]);
    kv(h, 'مقاس الموقف', R.DEF.stallW + ' × ' + R.DEF.stallL + ' م');
    kv(h, 'بداية الموقف', 'من حد الرصيف');
    kv(h, 'الفناء / المنور', ({ auto: 'تلقائي', manual: 'يدوي — موقع محدد', none: 'بدون' })[S.courtMode] +
      (S.courtArea ? ' · ' + S.courtArea + ' م²' : ''));
    if (S.bldType === 'villa' || S.bldType === 'duplex') {
      kv(h, 'ملحقات الفيلا', [S.optGarage ? ('كراج ' + S.garageCars + ' سيارة') : '', S.optDriver ? 'ملحق سائق' : '',
        S.optYard ? 'حوش داخلي' : '', S.optTerrace ? 'سطح جلسات' : ''].filter(Boolean).join(' · ') || 'لا شيء');
      if (S.bldType === 'duplex') kv(h, 'نمط الفلتين', S.villaPattern === 'mirror' ? 'متلاصقة متعاكسة' : 'مكررة');
    }
    kv(h, 'تقويس الركن', (S.corners && S.corners.length) ? (S.corners.length + ' ركن × ' + S.corners[0].radius.toFixed(2) + ' م') : 'لا يوجد التقاء شارعين');
    h.push('</div>');

    h.push('<h3>الارتفاعات والمناسيب</h3><table class="t"><tr><th>الدور</th><th>الارتفاع</th><th>من منسوب</th><th>إلى منسوب</th><th>الجدار الخارجي</th><th>درجات السلم</th><th>القائم</th><th>القلبات</th></tr>');
    S.heights.floors.forEach(function (fl, i) {
      var st = S.stairs[i];
      h.push('<tr><td>' + fl.name + '</td><td>' + fl.height.toFixed(2) + '</td><td>' + fl.zFrom.toFixed(2) + '</td><td>' + fl.zTo.toFixed(2) +
        '</td><td>' + (S.wallMode === 'auto' ? fl.wall.toFixed(2) : S.wallMode) + '</td><td>' + st.risers + '</td><td>' + st.riser.toFixed(3) +
        (st.riserOk ? '' : ' ⚠') + '</td><td>' + st.flights + ' × ' + st.stepsPerFlight + '</td></tr>');
    });
    h.push('</table>');
    h.push('<div class="kv">');
    kv(h, 'ارتفاع المبنى الكلي', S.heights.totalHeight.toFixed(2) + ' م');
    kv(h, 'درج المدخل', S.entranceSteps.steps + ' درجة (منسوب ' + S.siteLevel.toFixed(2) + ' م)');
    kv(h, 'عرض القلبة / النايم', R.DEF.stair.flightW.toFixed(2) + ' م / ' + R.DEF.stair.tread.toFixed(2) + ' م');
    if (S.core) {
      kv(h, 'كتلة السلم والمصعد', S.core.w + ' × ' + S.core.l + ' م = ' + S.core.area + ' م²');
      kv(h, 'شكل السلم', (S.stairs[S.activeFloor] || S.stairs[0]).form);
      kv(h, 'المصعد', S.core.note);
      kv(h, 'موقع السلم', S.corePoint ? 'محدّد يدويًا على المخطط' : 'تلقائي حسب المقترح');
    }
    h.push('</div>');

    if (p) {
      h.push('<h3>جدول فراغات ' + f.name + ' — ' + p.label + '</h3>');
      h.push('<table class="t"><tr><th>الفراغ</th><th>المساحة م²</th><th>الأبعاد</th><th>أقل بُعد</th><th>التهوية</th><th>الملاحظات</th></tr>');
      var tot = 0;
      p.rooms.forEach(function (r) {
        tot += r.area;
        h.push('<tr><td style="text-align:right">' + r.name + '</td><td>' + r.area.toFixed(2) + '</td><td>' + r.w + '×' + r.d +
          '</td><td>' + r.minDim.toFixed(2) + '</td><td>' + (r.needsVent ? r.ventSource : '—') +
          '</td><td style="text-align:right;color:' + (r.issues.length ? '#b02a2a' : '#3a7d54') + '">' + (r.issues.length ? r.issues.join(' · ') : 'مطابق') + '</td></tr>');
      });
      p.wcs.forEach(function (w) {
        tot += w.area;
        var desc = w.id === 'wash' ? ('مغاسل خارجية — ' + w.fixtures.length + ' مغسلة')
          : w.id === 'wc_guest' ? 'كرسي فقط (فراغ ضيافة)'
          : w.id === 'dress' ? 'غرفة ملابس'
          : (w.reduced ? 'أصغر من 1.80×2.70' : 'متكاملة: مغسلة/كرسي/مرشة بمقياس 0.90 م');
        h.push('<tr><td style="text-align:right">' + w.name + ' — ' + w.of + '</td><td>' + w.area.toFixed(2) + '</td><td>' + w.w + '×' + w.d +
          '</td><td>' + Math.min(w.w, w.d).toFixed(2) + '</td><td>—</td><td style="text-align:right">' + desc + '</td></tr>');
      });
      p.corridors.forEach(function (c) { tot += c.area; });
      h.push('<tr><th style="text-align:right">الممرات</th><th>' + p.metrics.corridorArea + '</th><th colspan="4">' + p.metrics.corridorRatio + '% من المسطح</th></tr>');
      h.push('<tr><th style="text-align:right">الإجمالي المبني</th><th>' + p.metrics.builtArea + '</th><th colspan="4"></th></tr>');
      h.push('</table>');

      if (p.units && p.units.length) {
        h.push('<h3>الوحدات ومساحاتها</h3><table class="t"><tr><th>الوحدة</th><th>عدد الفراغات</th><th>المساحة الصافية</th><th>مع نصيبها من الحركة</th><th>مطابقة الحد الأدنى 60 م²</th></tr>');
        p.units.forEach(function (u) {
          h.push('<tr><td>' + u.label + '</td><td>' + u.rooms + '</td><td>' + u.net.toFixed(2) + ' م²</td><td><b>' + u.area.toFixed(2) + ' م²</b></td><td style="color:' +
            (u.area >= R.DEF.unitMinArea ? '#3a7d54' : '#b02a2a') + '">' + (u.area >= R.DEF.unitMinArea ? 'مطابق' : 'غير مطابق') + '</td></tr>');
        });
        h.push('</table>');
      }
      var dnr = P.diningForPersons(S.persons);
      h.push('<h3>معايير الأبعاد والفرش</h3><div class="kv">');
      kv(h, 'عدد الأفراد', S.persons + ' فرد');
      kv(h, 'كراسي صالة الطعام', dnr.chairs + ' كرسي · طاولة ' + dnr.tableL + ' × ' + dnr.tableW + ' م');
      kv(h, 'غرف النوم', '4.00 × 4.00 م (أقل عرض 3.60 م)');
      kv(h, 'المجالس', '4×5 حتى 4×6 أو 5×7 م');
      kv(h, 'صالة المعيشة', '4 × 5 م — مفتوحة على الممر بلا جدار');
      h.push('</div>');
      h.push('<h3>المجموعات الصحية</h3><div class="hint">زون الضيافة: مغاسل خارجية + دورة مياه بكرسي فقط (بلا فرش مكتمل). الفراغات الخاصة: دورة مياه متكاملة (مغسلة + كرسي + مرشة) بمقياس 0.90 م على الضلع الأطول.</div>');
      /* الزونات وعلاقاتها */
      if (S.zoneModel) {
        h.push('<h3>دايقرام الزونات ومسار التصميم</h3><table class="t"><tr><th>#</th><th>الزون</th><th>الفراغات</th><th>المساحة</th></tr>');
        S.zoneModel.zones.forEach(function (z, i) {
          h.push('<tr><td>' + (i + 1) + '</td><td style="text-align:right;border-right:4px solid ' + z.color + '">' + z.name +
            '</td><td>' + z.count + '</td><td>' + z.area.toFixed(1) + ' م²</td></tr>');
        });
        h.push('</table>');
        var strong = S.zoneModel.links.filter(function (l) { return l.w === 3; });
        var medium = S.zoneModel.links.filter(function (l) { return l.w === 2; });
        h.push('<div class="hint"><b>علاقات قوية (تلاصق مباشر):</b> ' +
          (strong.map(function (l) { return P.CATALOG[l.via[0]] && P.CATALOG[l.via[1]] ? (P.CATALOG[l.via[0]].name + ' ↔ ' + P.CATALOG[l.via[1]].name) : ''; }).filter(Boolean).join(' · ') || '—') +
          '<br><b>علاقات متوسطة:</b> ' +
          (medium.map(function (l) { return P.CATALOG[l.via[0]] && P.CATALOG[l.via[1]] ? (P.CATALOG[l.via[0]].name + ' ↔ ' + P.CATALOG[l.via[1]].name) : ''; }).filter(Boolean).join(' · ') || '—') + '</div>');
      }
      if (S.entries && S.entries.length) {
        h.push('<h3>المداخل</h3><table class="t"><tr><th>المدخل</th><th>العرض</th><th>الضلع</th><th>الموقع على الضلع</th></tr>');
        S.entries.forEach(function (en) {
          h.push('<tr><td style="text-align:right">' + en.name + '</td><td>' + en.width.toFixed(2) + ' م</td><td>' +
            (en.edge + 1) + '</td><td>' + en.t.toFixed(2) + ' م</td></tr>');
        });
        h.push('</table>');
      }
      h.push('<h3>مطابقة الاشتراطات</h3><ul class="chk">');
      chk(h, S.setbacks.every(function (v, i) {
        return S.edgeDefs[i].type === 'neighbor' ? v >= R.DEF.neighborSetback - 1e-6 : v >= R.DEF.streetMin - 1e-6;
      }), 'الارتدادات محققة (جار 2 م · شارع العرض÷5 بحد 3–6 م)');
      chk(h, p.metrics.footprint <= S.allowedArea + 0.5, 'نسبة البناء ضمن ' + (S.ratio * 100).toFixed(0) + '% (' + (p.metrics.footprint / S.plotArea * 100).toFixed(1) + '%)');
      chk(h, S.parkingResult.count >= S.parkingRequired.total, 'عدد المواقف: ' + S.parkingResult.count + ' من ' + S.parkingRequired.total + ' مطلوب');
      chk(h, p.metrics.ventPct >= 100, 'التهوية الطبيعية لكل الفراغات (' + p.metrics.ventPct + '%)');
      chk(h, p.rooms.every(function (r) { return r.kind === 'circulation' || r.kind === 'core' || r.minDim >= R.DEF.roomMinWidth - 0.01; }), 'أقل عرض للفراغ السكني 2.10 م');
      chk(h, p.rooms.every(function (r) { return r.kind === 'circulation' || r.kind === 'core' || r.area >= R.DEF.roomMinArea - 0.01; }), 'أقل مساحة للفراغ 6.50 م²');
      chk(h, p.corridors.every(function (c) { return c.width >= R.DEF.corridorMin - 0.01; }) || !p.corridors.length, 'أقل عرض للممر 1.20 م');
      chk(h, !p.court || (p.court.w >= 2 && p.court.h >= 3 && p.court.area >= 6), 'المنور لا يقل عن 2×3 م (6 م²)');
      chk(h, S.stairs.every(function (s) { return s.riserOk && s.stepsPerFlight <= 14; }), 'السلم: القائم 0.15–0.16 م ولا يزيد عن 14 درجة في القلبة');
      chk(h, !S.elevator || S.core.w >= R.DEF.elev.w, 'المصعد 1.80×1.80 م مع خلوص 1.80 م');
      chk(h, p.metrics.builtArea >= R.DEF.unitMinArea, 'أقل مساحة للوحدة السكنية 60 م²');
      chk(h, !p.metrics.deadEnds, 'لا توجد ممرات بنهاية مسدودة');
      var privRooms = p.rooms.filter(function (r) { return r.kind === 'room'; });
      var privOk = privRooms.every(function (r) {
        return P.CATALOG[r.id] && !P.CATALOG[r.id].wet ? true : p.wcs.some(function (w) { return w.of === r.name && w.id === 'bath_full'; });
      });
      chk(h, privOk, 'الفراغات الخاصة (غرف النوم/الخادمة) بدورات مياه متكاملة');
      var guestOk = p.rooms.filter(function (r) { return P.CATALOG[r.id] && P.CATALOG[r.id].wet === 'guest'; })
        .every(function (r) { return p.wcs.some(function (w) { return w.of === r.name && w.id === 'wc_guest'; }); });
      chk(h, guestOk, 'فراغات الضيافة بمغاسل خارجية ودورة مياه بكرسي فقط');
      chk(h, !p.unplaced.length, p.unplaced.length ? 'فراغات لم تُوزّع: ' + p.unplaced.map(function (u) { return u.name; }).join('، ') : 'كل فراغات البرنامج موزّعة');
      h.push('</ul>');

      /* اشتراطات الحماية من الحريق */
      if (S.bldType === 'apart' || S.bldType === 'mixed' || S.floors >= 4) {
        var fr = R.fireRequirements({
          floors: S.floors, totalHeight: S.heights.totalHeight,
          floorArea: p.metrics.footprint,
          unitsTotal: (S.bldType === 'apart' || S.bldType === 'mixed') ? S.unitsPerFloor * S.floors : 1
        });
        h.push('<h3>اشتراطات الحماية من الحريق — كود البناء السعودي</h3>');
        h.push('<div class="warnbox">هذه اشتراطات يلزم توفرها في التصميم قبل الاعتماد.</div>');
        h.push('<table class="t"><tr><th>البند</th><th>الاشتراط</th></tr>');
        fr.forEach(function (x) {
          h.push('<tr><td style="text-align:right;white-space:nowrap">' + x.req + '</td><td style="text-align:right">' + x.text + '</td></tr>');
        });
        h.push('</table>');
        var stairsHave = 1;
        var needTwo = fr[0].need === 2;
        if (needTwo && stairsHave < 2) {
          h.push('<div class="errbox">التصميم الحالي يوفّر بئر سلم واحدًا — يلزم إضافة سلم نجاة ثانٍ.</div>');
        }
      }
      if (p.notes.length) {
        h.push('<h3>ملاحظات المقترح</h3><ul class="chk">');
        p.notes.forEach(function (n) { h.push('<li class="warn">' + n + '</li>'); });
        h.push('</ul>');
      }
    }
    el.innerHTML = h.join('');
  }
  function kv(h, k, v) { h.push('<div><span>' + k + '</span><b>' + v + '</b></div>'); }
  function chk(h, ok, txt) { h.push('<li class="' + (ok ? '' : 'bad') + '">' + txt + '</li>'); }

  /* ============================================================
     لوحات المدخلات الديناميكية
     ============================================================ */
  function renderAnnexEdges() {
    var sel = $('annexEdge'); if (!sel) return;
    var cur = sel.value; sel.innerHTML = '';
    S.edgeDefs.forEach(function (d, i) {
      var o = document.createElement('option'); o.value = i;
      o.textContent = 'ضلع ' + (i + 1) + ' — ' + (d.type === 'street' ? 'شارع ' + d.streetWidth : 'جار');
      sel.appendChild(o);
    });
    if (cur && sel.querySelector('option[value="' + cur + '"]')) sel.value = cur;
  }

  function renderEdgeTable() {
    var tb = $('edgeTable').querySelector('tbody'); tb.innerHTML = '';
    S.edgeDefs.forEach(function (d, i) {
      var tr = document.createElement('tr');
      tr.innerHTML =
        '<td>' + (i + 1) + '</td>' +
        '<td>' + d.length.toFixed(2) + '</td>' +
        '<td><select data-k="type" data-i="' + i + '"><option value="street"' + (d.type === 'street' ? ' selected' : '') + '>شارع</option>' +
        '<option value="neighbor"' + (d.type === 'neighbor' ? ' selected' : '') + '>جار</option></select></td>' +
        '<td><input type="number" step="0.5" min="0" data-k="streetWidth" data-i="' + i + '" value="' + d.streetWidth + '"' + (d.type !== 'street' ? ' disabled' : '') + '></td>' +
        '<td><input type="text" data-k="name" data-i="' + i + '" value="' + d.name + '"></td>' +
        '<td><input type="checkbox" data-k="parkingOn" data-i="' + i + '"' + (d.parkingOn ? ' checked' : '') + (d.type !== 'street' ? ' disabled' : '') + '></td>' +
        '<td><input type="checkbox" data-k="blind" data-i="' + i + '"' + (d.blind ? ' checked' : '') + '></td>' +
        '<td><input type="number" step="0.5" min="0" data-k="extra" data-i="' + i + '" value="' + d.extra + '"></td>';
      tb.appendChild(tr);
    });
    tb.querySelectorAll('[data-k]').forEach(function (el) {
      el.addEventListener('change', function () {
        var i = +el.dataset.i, k = el.dataset.k;
        S.edgeDefs[i][k] = el.type === 'checkbox' ? el.checked : (el.type === 'number' ? parseFloat(el.value) || 0 : el.value);
        if (k === 'type') S.edgeDefs[i].name = el.value === 'street' ? 'شارع' : 'جار';
        refresh(true);
      });
    });
  }

  function renderCoordTable() {
    var tb = $('coordTable').querySelector('tbody'); tb.innerHTML = '';
    S.coords.forEach(function (c, i) {
      var tr = document.createElement('tr');
      tr.innerHTML = '<td>' + (i + 1) + '</td>' +
        '<td><input type="number" step="0.01" data-a="x" data-i="' + i + '" value="' + c.x + '"></td>' +
        '<td><input type="number" step="0.01" data-a="y" data-i="' + i + '" value="' + c.y + '"></td>' +
        '<td><button class="btn sm" data-del="' + i + '" style="background:#b02a2a">حذف</button></td>';
      tb.appendChild(tr);
    });
    tb.querySelectorAll('[data-a]').forEach(function (el) {
      el.addEventListener('change', function () {
        S.coords[+el.dataset.i][el.dataset.a] = parseFloat(el.value) || 0;
        refresh(true);
      });
    });
    tb.querySelectorAll('[data-del]').forEach(function (b) {
      b.onclick = function () { S.coords.splice(+b.dataset.del, 1); renderCoordTable(); refresh(true); };
    });
  }

  function renderProgTable() {
    var tb = $('progTable').querySelector('tbody'); tb.innerHTML = '';
    var list = programFor(S.activeFloor);
    list.forEach(function (row, i) {
      var c = P.CATALOG[row.id]; if (!c) return;
      var tr = document.createElement('tr');
      tr.innerHTML = '<td style="text-align:right">' + c.name + '</td>' +
        '<td><input type="number" step="0.5" min="' + R.DEF.roomMinArea + '" data-pi="' + i + '" value="' + row.area + '"></td>' +
        '<td><input type="number" step="0.1" min="0" placeholder="—" data-pw="' + i + '" value="' + (row.w || '') + '"></td>' +
        '<td><input type="number" step="0.1" min="0" placeholder="—" data-pdp="' + i + '" value="' + (row.d || '') + '"></td>' +
        '<td>' + (c.wet ? (c.wet === 'guest' ? 'مغاسل+كرسي' : (c.wet === 'suite' ? 'متكاملة+ملابس' : 'متكاملة')) : '—') + '</td>' +
        '<td>' + (c.vent ? '✔' : '—') + '</td>' +
        '<td><button class="btn sm" data-pd="' + i + '" style="background:#b02a2a;padding:2px 7px">×</button></td>';
      tb.appendChild(tr);
    });
    tb.querySelectorAll('[data-pi]').forEach(function (el) {
      el.addEventListener('change', function () {
        list[+el.dataset.pi].area = parseFloat(el.value) || P.CATALOG[list[+el.dataset.pi].id].area;
        refresh(true);
      });
    });
    tb.querySelectorAll('[data-pw]').forEach(function (el) {
      el.addEventListener('change', function () {
        var i2 = +el.dataset.pw, v = parseFloat(el.value) || 0;
        list[i2].w = v;
        if (v > 0 && list[i2].d > 0) list[i2].area = +(v * list[i2].d).toFixed(2);
        renderProgTable(); refresh(true);
      });
    });
    tb.querySelectorAll('[data-pdp]').forEach(function (el) {
      el.addEventListener('change', function () {
        var i2 = +el.dataset.pdp, v = parseFloat(el.value) || 0;
        list[i2].d = v;
        if (v > 0 && list[i2].w > 0) list[i2].area = +(v * list[i2].w).toFixed(2);
        renderProgTable(); refresh(true);
      });
    });
    tb.querySelectorAll('[data-pd]').forEach(function (b) {
      b.onclick = function () { list.splice(+b.dataset.pd, 1); renderProgTable(); refresh(true); };
    });
    var tot = list.reduce(function (s, r) { return s + (r.area || 0); }, 0);
    var tr2 = document.createElement('tr');
    tr2.innerHTML = '<th style="text-align:right">الإجمالي</th><th>' + tot.toFixed(1) + '</th><th colspan="5">' + list.length + ' فراغ — اترك العرض/العمق فارغًا للتوزيع التلقائي</th>';
    tb.appendChild(tr2);
  }

  function renderFloorUI() {
    var sel = $('floorSel'); sel.innerHTML = '';
    var tabs = $('floorTabs'); tabs.innerHTML = '';
    S.heights.floors.forEach(function (f, i) {
      var o = document.createElement('option'); o.value = i; o.textContent = f.name;
      if (i === S.activeFloor) o.selected = true;
      sel.appendChild(o);
      var b = document.createElement('button');
      b.textContent = i === 0 ? 'أرضي' : ('د' + i);
      if (i === S.activeFloor) b.className = 'on';
      b.onclick = function () { S.activeFloor = i; refresh(true); };
      tabs.appendChild(b);
    });
  }

  function renderLayers() {
    var names = {
      context: 'الشوارع/الجار', setback: 'الارتدادات', projection: 'البروز', parking: 'المواقف',
      floor: 'الدور', walls: 'الجدران', labels: 'المسميات', dims: 'الأبعاد', doors: 'الأبواب',
      furniture: 'الأثاث', windows: 'النوافذ', columns: 'الأعمدة', yards: 'الأفنية'
    };
    var box = $('layers'); box.innerHTML = '';
    Object.keys(names).forEach(function (k) {
      var l = document.createElement('label');
      l.innerHTML = '<input type="checkbox"' + (S.layers[k] ? ' checked' : '') + '> ' + names[k];
      l.querySelector('input').onchange = function (e) { S.layers[k] = e.target.checked; draw(); };
      box.appendChild(l);
    });
  }

  function renderLotBar() {
    var bar = $('lotBar'); if (!bar) return;
    if (!S.lots || S.lots.length < 2) { bar.style.display = 'none'; bar.innerHTML = ''; return; }
    bar.style.display = 'flex'; bar.innerHTML = '';
    S.lots.forEach(function (lt, i) {
      var b = document.createElement('button');
      b.className = 'btn sm' + (i === S.activeLot ? '' : ' ghost');
      if (i !== S.activeLot) { b.style.background = '#eef1f4'; b.style.color = '#16202b'; }
      b.textContent = 'قطعة ' + lt.lotIndex + ' · ' + lt.lotArea.toFixed(0) + ' م²';
      b.onclick = function () { S.activeLot = i; applyLot(S.lots[i]); renderLotBar(); renderProps(); renderReport(); renderInfoBoxes(); draw(); };
      bar.appendChild(b);
    });
    var bad = (S.lotChecks || []).filter(function (c) { return !c.ok; });
    if (bad.length) {
      var w = document.createElement('div');
      w.className = 'errbox'; w.style.flex = '1 1 100%';
      w.textContent = 'قطع غير مطابقة: ' + bad.map(function (c) { return 'قطعة ' + c.index + ' (' + c.issues.join('، ') + ')'; }).join(' · ');
      bar.appendChild(w);
    }
  }

  function renderInfoBoxes() {
    $('plotInfo').innerHTML = (S.lots && S.lots.length > 1
        ? ('الأرض الكلية <b>' + S.parentArea.toFixed(2) + ' م²</b> ← ' + S.lots.length + ' قطع · القطعة النشطة <b>' + S.plotArea.toFixed(2) + ' م²</b>')
        : ('مساحة الأرض <b>' + S.plotArea.toFixed(2) + ' م²</b>')) +
      ' · المسموح بالبناء <b>' + S.allowedArea.toFixed(2) + ' م²</b> · حيّز الارتداد <b>' + S.envArea.toFixed(2) + ' م²</b>';
    $('setbackInfo').innerHTML = S.setbacks.map(function (v, i) {
      return '<span class="pill">ضلع ' + (i + 1) + ': ' + v.toFixed(2) + ' م</span>';
    }).join('');
    var ok = S.parkingResult.count >= S.parkingRequired.total;
    $('parkInfo').innerHTML = '<span class="pill ' + (ok ? 'ok' : 'bad') + '">المطلوب ' + S.parkingRequired.total +
      ' · المحقق ' + S.parkingResult.count + '</span>';
    var f = activeFloorInfo();
    var dn = P.diningForPersons(S.persons);
    var dh = $('diningHint');
    if (dh) dh.textContent = 'صالة الطعام: ' + dn.chairs + ' كرسي · طاولة ' + dn.tableL + '×' + dn.tableW + ' م';
    $('heightInfo').innerHTML =
      '<span class="pill">ارتفاع المبنى ' + S.heights.totalHeight.toFixed(2) + ' م</span>' +
      '<span class="pill">المتكرر ' + S.heights.typicalHeight.toFixed(2) + ' م</span>' +
      '<span class="pill">جدار ' + (wallThicknessFor(f) * 100).toFixed(0) + ' سم</span>' +
      '<span class="pill">درج المدخل ' + S.entranceSteps.steps + ' درجة</span>' +
      '<span class="pill">' + (S.stairs[S.activeFloor] || S.stairs[0]).form + '</span>' +
      (S.core ? '<span class="pill">' + S.core.note + '</span>' : '') +
      (S.corePoint ? '<span class="pill ok">موقع السلم محدّد يدويًا</span>' : '');
  }

  /* ============================================================
     التحديث العام
     ============================================================ */
  function refresh(regen) {
    sizeCanvas();
    compute();
    renderEdgeTable(); renderAnnexEdges(); renderLotBar(); renderFloorUI(); renderProgTable(); renderInfoBoxes();
    renderProps(); renderReport();
    if (regen) view.fit(S.parentPlot || S.plot, 28, 5.0);
    if (S.mode === 'zones') drawZones(); else draw();
  }

  /* ============================================================
     التصدير
     ============================================================ */
  function metaLines() {
    var p = S.proposals[S.chosen];
    return [
      'مخطط الفكرة المبدئية — ' + activeFloorInfo().name,
      'مساحة الأرض ' + S.plotArea.toFixed(2) + ' م² · نسبة البناء ' + (S.ratio * 100).toFixed(0) + '% (' + S.allowedArea.toFixed(1) + ' م²)',
      p ? ('بصمة المبنى ' + p.metrics.footprint + ' م² · المحقق ' + (p.metrics.footprint / S.plotArea * 100).toFixed(1) + '%') : '',
      'المواقف: ' + S.parkingResult.count + ' من ' + S.parkingRequired.total + ' مطلوب',
      'ارتفاع المبنى ' + S.heights.totalHeight.toFixed(2) + ' م · ' + S.floors + ' أدوار'
    ].filter(Boolean);
  }

  function exportPNG() {
    var cvs = D.exportPNG(scene(), 2400, 1700, metaLines());
    cvs.toBlob(function (b) { save(b, 'concept-' + (S.activeFloor === 0 ? 'ground' : 'floor' + S.activeFloor) + '.png'); });
  }

  /* إخراج لوحة تنفيذية بإطار وكتلة عنوان وجداول */
  function exportSheet() {
    var f = activeFloorInfo();
    var cvs = Sheet.render(scene(), {
      size: $('sheetSize') ? $('sheetSize').value : 'A3',
      dpi: 200,
      project: $('prjName') ? ($('prjName').value || 'مشروع سكني') : 'مشروع سكني',
      owner: $('prjOwner') ? ($('prjOwner').value || '—') : '—',
      site: $('prjSite') ? ($('prjSite').value || '—') : '—',
      title: 'مخطط ' + f.name + (S.lots && S.lots.length > 1 ? ' — قطعة ' + S.lots[S.activeLot].lotIndex : ''),
      sheetNo: 'A-1' + String(S.activeFloor + 1).padStart(2, '0'),
      meta: metaLines().slice(1, 3)
    });
    cvs.toBlob(function (b) { save(b, 'sheet-' + (S.activeFloor === 0 ? 'ground' : 'floor' + S.activeFloor) + '.png'); });
  }
  function exportDXF() {
    var s = scene(); s.exportGrid = false;
    var txt = DXF.build(s, metaLines());
    var nm = 'concept-floor' + S.activeFloor + '.dxf';
    save(new Blob(['﻿' + txt], { type: 'application/dxf' }), nm, nm);
  }

  /* التنزيل: يستخدم قناة الحفظ الآمنة إن وُجدت، وإلا الرابط المباشر.
     يُغلَّف DXF داخل ZIP عند الحفظ عبر القناة الآمنة لأن امتداده غير مسموح بها. */
  var dlCap, dlTried = false;
  function getDownloads() {
    if (dlTried) return Promise.resolve(dlCap);
    dlTried = true;
    try {
      if (window.claude && typeof window.claude.use === 'function') {
        return window.claude.use('downloads').then(
          function (d) { dlCap = d; return d; },
          function () { dlCap = null; return null; });
      }
    } catch (e) { /* بيئة تشغيل عادية */ }
    dlCap = null;
    return Promise.resolve(null);
  }
  function anchorSave(blob, name) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 800);
  }
  function save(blob, name, zipInner) {
    getDownloads().then(function (dl) {
      if (!dl) { anchorSave(blob, name); return; }
      var prep = (zipInner && window.Zip)
        ? blob.arrayBuffer().then(function (buf) {
            return {
              data: new Blob([window.Zip.single(zipInner, new Uint8Array(buf))]),
              name: name.replace(/\.[^.]+$/, '') + '.zip'
            };
          })
        : Promise.resolve({ data: blob, name: name });
      prep.then(function (f) { return dl.save({ filename: f.name, data: f.data }); })
        .catch(function (err) {
          if (err && err.code === 'declined') return;
          anchorSave(blob, name);
        });
    });
  }

  /* ============================================================
     التجاوب: شريط التبويب وقياس الترويسة ولمس المخطط
     ============================================================ */
  function isPhone() { return window.matchMedia('(max-width:860px)').matches; }

  function setView(v) {
    document.body.dataset.view = v;
    var tabs = document.querySelectorAll('#mobileTabs button');
    for (var i = 0; i < tabs.length; i++) tabs[i].classList.toggle('on', tabs[i].dataset.view === v);
    if (v === 'zones') { setMode('zones'); requestAnimationFrame(function () { drawZones(); }); return; }
    if (S.mode === 'zones' && v === 'plan') setMode('plan');
    if (v === 'plan') requestAnimationFrame(function () { draw(); });
    if (v === 'report') renderReport();
  }

  function measureHeader() {
    var hd = document.querySelector('header');
    if (hd) document.documentElement.style.setProperty('--hdrH', hd.offsetHeight + 'px');
  }

  function bindTabs() {
    var tabs = document.querySelectorAll('#mobileTabs button');
    for (var i = 0; i < tabs.length; i++) {
      tabs[i].addEventListener('click', function () { setView(this.dataset.view); });
    }
    setView('plan');
  }

  /* لمس: إصبع واحد للتحريك، إصبعان للتكبير */
  function bindTouch() {
    var st = null;
    function pt(t) { var r = cv.getBoundingClientRect(); return { x: t.clientX - r.left, y: t.clientY - r.top }; }
    function mid(a, b) { return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; }
    function gap(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }

    cv.addEventListener('touchstart', function (e) {
      if (S.pickMode) return;
      if (e.touches.length === 1) {
        var p0 = pt(e.touches[0]);
        st = { mode: 'pan', p: p0, ox: view.ox, oy: view.oy, moved: 0 };
      } else if (e.touches.length === 2) {
        var a = pt(e.touches[0]), b = pt(e.touches[1]);
        st = { mode: 'zoom', g: gap(a, b), c: mid(a, b), scale: view.scale, ox: view.ox, oy: view.oy, moved: 99 };
      }
    }, { passive: true });

    cv.addEventListener('touchmove', function (e) {
      if (!st || S.pickMode) return;
      if (st.mode === 'pan' && e.touches.length === 1) {
        var p1 = pt(e.touches[0]);
        var dx = p1.x - st.p.x, dy = p1.y - st.p.y;
        st.moved = Math.max(st.moved, Math.hypot(dx, dy));
        if (st.moved < 6) return;
        e.preventDefault();
        view.ox = st.ox + dx; view.oy = st.oy - dy;
        draw();
      } else if (st.mode === 'zoom' && e.touches.length === 2) {
        e.preventDefault();
        var a = pt(e.touches[0]), b = pt(e.touches[1]);
        var g2 = gap(a, b);
        if (st.g < 8) return;
        var before = view.s2w(st.c);
        view.scale = R.clamp(st.scale * (g2 / st.g), 0.8, 400);
        var after = view.s2w(st.c);
        view.ox = st.ox + (after.x - before.x) * view.scale;
        view.oy = st.oy + (after.y - before.y) * view.scale;
        draw();
      }
    }, { passive: false });

    cv.addEventListener('touchend', function () { st = null; }, { passive: true });
    cv.addEventListener('touchcancel', function () { st = null; }, { passive: true });
  }

  /* ============================================================
     الأحداث
     ============================================================ */
  function bind() {
    ['plotMode', 'pw', 'ph', 'gridSize', 'ratio', 'projection', 'fillRatio', 'parkOn', 'parkType', 'parkAngle',
      'stallW', 'stallL', 'parkOpt', 'bldType', 'floors', 'unitsPerFloor', 'hGround', 'hTypical', 'hvac',
      'siteLevel', 'elev', 'commArea', 'unitArea', 'persons', 'corrW', 'roomDepth', 'wallMode', 'riser',
      'courtMode', 'courtArea', 'optGarage', 'garageCars', 'optDriver', 'optYard', 'optTerrace', 'villaPattern',
      'entryPattern', 'unitPattern', 'optFence', 'gateCars', 'annexRatio', 'annexEdge',
      'subdivOn', 'subdivCount', 'subdivAttached', 'lotMinArea', 'lotMinFront'
    ].forEach(function (id) {
      var el = $(id);
      el.addEventListener('change', function () {
        if (id === 'plotMode') {
          $('rectInputs').style.display = el.value === 'rect' ? '' : 'none';
          $('coordInputs').style.display = el.value === 'coords' ? '' : 'none';
          if (el.value === 'coords' && !S.coords.length) fillCoordsFromRect();
        }
        if (id === 'bldType' || id === 'floors' || id === 'unitsPerFloor') { S.programs = {}; S.activeFloor = 0; }
        refresh(id === 'pw' || id === 'ph' || id === 'plotMode');
      });
    });
    $('floorSel').addEventListener('change', function () { S.activeFloor = +this.value; refresh(false); });
    $('applyPreset').onclick = function () { S.programs[S.activeFloor] = defaultProgram(S.activeFloor); refresh(false); };
    $('btnAddSpace').onclick = function () {
      var id = $('addSpace').value;
      programFor(S.activeFloor).push({ id: id, area: P.CATALOG[id].area });
      refresh(false);
    };
    $('addPt').onclick = function () {
      var last = S.coords[S.coords.length - 1] || { x: 0, y: 0 };
      S.coords.push({ x: +(last.x + 5).toFixed(2), y: +last.y.toFixed(2) });
      renderCoordTable(); refresh(true);
    };
    $('loadRect').onclick = function () { fillCoordsFromRect(); renderCoordTable(); refresh(true); };
    $('btnGen').onclick = function () {
      refresh(false);
      if (isPhone()) setView('props'); else $('report').classList.add('on');
    };
    $('btnReport').onclick = function () {
      if (isPhone()) { setView(document.body.dataset.view === 'report' ? 'plan' : 'report'); return; }
      $('report').classList.toggle('on');
    };
    $('btnPng').onclick = exportPNG;
    if ($('btnSheet')) $('btnSheet').onclick = exportSheet;
    $('btnDxf').onclick = exportDXF;
    /* ---- دايقرام الزونات ---- */
    $('zApply').onclick = function () {
      if (!S.zoneModel) return;
      S.zoneOrder = Zoning.reorderByAngle(S.zoneModel, Zoning.entryAngleOf(S.entries, S.zoneModel.center));
      refresh(false);
      setMode('plan');
      if (isPhone()) setView('plan');
    };
    $('zReset').onclick = function () {
      S.zoneOrder = null; S.zonePositions = null; S.zoneModel = null;
      buildZoneModel(); drawZones();
    };
    var zdrag = null;
    cvz.addEventListener('pointerdown', function (e) {
      var r = cvz.getBoundingClientRect();
      var wp = viewz.s2w({ x: e.clientX - r.left, y: e.clientY - r.top });
      var z = Zoning.hit(S.zoneModel, wp);
      if (z) { zdrag = { z: z }; S.zoneModel.dragging = z.id; cvz.setPointerCapture(e.pointerId); }
      else {
        /* النقر على الحد ينقل أقرب مدخل */
        var best = null;
        (S.entries || []).forEach(function (en) {
          var d = G.dist(wp, en.at); if (!best || d < best.d) best = { d: d, en: en };
        });
        if (best && best.d < 6) { zdrag = { en: best.en }; cvz.setPointerCapture(e.pointerId); }
      }
    });
    cvz.addEventListener('pointermove', function (e) {
      if (!zdrag) return;
      var r = cvz.getBoundingClientRect();
      var wp = viewz.s2w({ x: e.clientX - r.left, y: e.clientY - r.top });
      if (zdrag.z) {
        zdrag.z.x = wp.x; zdrag.z.y = wp.y;
        zdrag.z.angle = Math.atan2(wp.y - S.zoneModel.center.y, wp.x - S.zoneModel.center.x);
        zdrag.z.fixed = true;
      } else if (zdrag.en) {
        var eds = G.edges(S.plot), best = null;
        eds.forEach(function (ed, i) {
          var t = R.clamp(G.dot(G.sub(wp, ed.a), ed.dir), 0.8, ed.length - 0.8);
          var q = G.add(ed.a, G.mul(ed.dir, t)), d = G.dist(q, wp);
          if (!best || d < best.d) best = { d: d, i: i, t: t, at: q, dir: ed.inward };
        });
        if (best) { zdrag.en.edge = best.i; zdrag.en.t = best.t; zdrag.en.at = best.at; zdrag.en.dir = best.dir; }
      }
      drawZones();
    });
    cvz.addEventListener('pointerup', function () {
      if (zdrag && zdrag.z) {
        S.zonePositions = S.zonePositions || {};
        S.zoneModel.zones.forEach(function (z) { S.zonePositions[z.id] = { x: z.x, y: z.y, angle: z.angle }; });
      }
      zdrag = null;
      if (S.zoneModel) S.zoneModel.dragging = null;
      drawZones();
    });

    $('pickCourt').onclick = function () {
      S.pickCourt = true; S.pickMode = false; cv.style.cursor = 'crosshair';
      $('courtMode').value = 'manual'; S.courtMode = 'manual';
      this.textContent = 'انقر على المخطط لتحديد موقع الفناء…';
      setMode('plan');
      if (isPhone()) setView('plan');
    };

    $('pickCore').onclick = function () {
      S.pickMode = true; cv.style.cursor = 'crosshair';
      this.textContent = 'انقر على المخطط لتحديد الموقع…';
      if (isPhone()) setView('plan');
    };
    $('clearCore').onclick = function () {
      S.corePoint = null; S.pickMode = false; cv.style.cursor = '';
      $('pickCore').textContent = 'تحديد موقع السلم بنقطة على المخطط';
      refresh(false);
    };
    $('btnZones').onclick = function () {
      setMode(S.mode === 'zones' ? 'plan' : 'zones');
      this.classList.toggle('on', S.mode === 'zones');
      if (isPhone()) setView(S.mode === 'zones' ? 'zones' : 'plan');
    };
    $('zFit').onclick = function () { view.fit(S.parentPlot || S.plot, 28, 5.0); if (S.mode === 'zones') drawZones(); else draw(); };
    $('zIn').onclick = function () { zoomAt(cv.clientWidth / 2, cv.clientHeight / 2, 1.25); };
    $('zOut').onclick = function () { zoomAt(cv.clientWidth / 2, cv.clientHeight / 2, 0.8); };

    /* تحريك وتكبير */
    var drag = null;
    cv.addEventListener('click', function (e) {
      if (S.pickCourt) {
        S.courtPoint = view.s2w({ x: e.offsetX, y: e.offsetY });
        S.pickCourt = false; cv.style.cursor = '';
        $('pickCourt').textContent = 'تحديد موقع الفناء على المخطط';
        refresh(false); return;
      }
      if (!S.pickMode) return;
      S.corePoint = view.s2w({ x: e.offsetX, y: e.offsetY });
      S.pickMode = false; cv.style.cursor = '';
      $('pickCore').textContent = 'تحديد موقع السلم بنقطة على المخطط';
      refresh(false);
    });
    cv.addEventListener('mousedown', function (e) {
      if (S.pickMode) return; drag = { x: e.offsetX, y: e.offsetY, ox: view.ox, oy: view.oy }; cv.classList.add('drag'); });
    window.addEventListener('mouseup', function () { drag = null; cv.classList.remove('drag'); });
    cv.addEventListener('mousemove', function (e) {
      if (!drag) return;
      view.ox = drag.ox + (e.offsetX - drag.x);
      view.oy = drag.oy - (e.offsetY - drag.y);
      draw();
    });
    cv.addEventListener('wheel', function (e) {
      e.preventDefault();
      zoomAt(e.offsetX, e.offsetY, e.deltaY < 0 ? 1.12 : 1 / 1.12);
    }, { passive: false });
    window.addEventListener('resize', function () { measureHeader(); draw(); });
    window.addEventListener('orientationchange', function () {
      setTimeout(function () { measureHeader(); view.fit(S.plot, 28, 5.0); draw(); }, 250);
    });
  }

  function zoomAt(px, py, k) {
    var before = view.s2w({ x: px, y: py });
    view.scale = R.clamp(view.scale * k, 0.8, 400);
    var after = view.s2w({ x: px, y: py });
    view.ox += (after.x - before.x) * view.scale;
    view.oy += (after.y - before.y) * view.scale;
    draw();
  }

  function fillCoordsFromRect() {
    S.coords = G.rect(0, 0, num('pw', 25), num('ph', 30)).map(function (p) { return { x: p.x, y: p.y }; });
  }

  /* ============================================================
     الإقلاع
     ============================================================ */
  function boot() {
    var sel = $('addSpace');
    Object.keys(P.CATALOG).forEach(function (k) {
      var c = P.CATALOG[k];
      if (c.kind === 'core' || c.kind === 'court' || k === 'corridor') return;
      var o = document.createElement('option'); o.value = k;
      o.textContent = c.name + ' (' + c.area + ' م²)';
      sel.appendChild(o);
    });
    renderLayers(); renderCoordTable(); bind(); bindTabs(); bindTouch();
    measureHeader();
    if (isPhone()) {
      /* على الجوال: نُبقي القسم الأول مفتوحًا فقط لتقليل التمرير */
      var secs = document.querySelectorAll('#side details.sec');
      for (var i = 1; i < secs.length; i++) secs[i].open = false;
    }
    refresh(true);
    setTimeout(function () { measureHeader(); view.fit(S.plot, 28, 5.0); draw(); }, 120);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
