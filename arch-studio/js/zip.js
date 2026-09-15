/* ============================================================
   zip.js — كاتب ملفات ZIP بسيط (تخزين بلا ضغط)
   يُستعمل لتغليف ملف DXF عند التنزيل من بيئة لا تسمح بامتداده
   ============================================================ */
(function (global) {
  'use strict';

  var TABLE = (function () {
    var t = new Uint32Array(256), c, n, k;
    for (n = 0; n < 256; n++) {
      c = n;
      for (k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      t[n] = c >>> 0;
    }
    return t;
  })();

  function crc32(u8) {
    var c = 0xFFFFFFFF;
    for (var i = 0; i < u8.length; i++) c = TABLE[(c ^ u8[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }
  function dosTime(d) { return ((d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1)) & 0xFFFF; }
  function dosDate(d) { return (((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()) & 0xFFFF; }

  /* يبني ملف ZIP يحوي ملفًا واحدًا */
  function single(name, bytes) {
    var enc = new TextEncoder();
    var nm = enc.encode(name);
    var data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    var utf8 = nm.some(function (b) { return b > 127; }) ? 0x0800 : 0;
    var now = new Date(), t = dosTime(now), dt = dosDate(now), crc = crc32(data);

    var lfhLen = 30 + nm.length;
    var cdLen = 46 + nm.length;
    var total = lfhLen + data.length + cdLen + 22;
    var out = new Uint8Array(total);
    var dv = new DataView(out.buffer);
    var o = 0;

    /* ترويسة الملف المحلي */
    dv.setUint32(o, 0x04034B50, true); o += 4;
    dv.setUint16(o, 20, true); o += 2;          // النسخة المطلوبة
    dv.setUint16(o, utf8, true); o += 2;        // الأعلام
    dv.setUint16(o, 0, true); o += 2;           // طريقة التخزين = 0 (بلا ضغط)
    dv.setUint16(o, t, true); o += 2;
    dv.setUint16(o, dt, true); o += 2;
    dv.setUint32(o, crc, true); o += 4;
    dv.setUint32(o, data.length, true); o += 4;
    dv.setUint32(o, data.length, true); o += 4;
    dv.setUint16(o, nm.length, true); o += 2;
    dv.setUint16(o, 0, true); o += 2;
    out.set(nm, o); o += nm.length;
    out.set(data, o); o += data.length;

    /* الفهرس المركزي */
    var cdStart = o;
    dv.setUint32(o, 0x02014B50, true); o += 4;
    dv.setUint16(o, 20, true); o += 2;          // النسخة المُنشِئة
    dv.setUint16(o, 20, true); o += 2;
    dv.setUint16(o, utf8, true); o += 2;
    dv.setUint16(o, 0, true); o += 2;
    dv.setUint16(o, t, true); o += 2;
    dv.setUint16(o, dt, true); o += 2;
    dv.setUint32(o, crc, true); o += 4;
    dv.setUint32(o, data.length, true); o += 4;
    dv.setUint32(o, data.length, true); o += 4;
    dv.setUint16(o, nm.length, true); o += 2;
    dv.setUint16(o, 0, true); o += 2;           // extra
    dv.setUint16(o, 0, true); o += 2;           // comment
    dv.setUint16(o, 0, true); o += 2;           // disk
    dv.setUint16(o, 0, true); o += 2;           // internal attrs
    dv.setUint32(o, 0, true); o += 4;           // external attrs
    dv.setUint32(o, 0, true); o += 4;           // إزاحة الترويسة المحلية
    out.set(nm, o); o += nm.length;

    /* نهاية الفهرس */
    dv.setUint32(o, 0x06054B50, true); o += 4;
    dv.setUint16(o, 0, true); o += 2;
    dv.setUint16(o, 0, true); o += 2;
    dv.setUint16(o, 1, true); o += 2;
    dv.setUint16(o, 1, true); o += 2;
    dv.setUint32(o, cdLen, true); o += 4;
    dv.setUint32(o, cdStart, true); o += 4;
    dv.setUint16(o, 0, true); o += 2;

    return out;
  }

  global.Zip = { single: single, crc32: crc32 };
})(typeof window !== 'undefined' ? window : globalThis);
