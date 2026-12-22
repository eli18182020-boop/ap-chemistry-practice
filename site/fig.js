/* Draws question-bank figures as inline SVG (tables as HTML tables).
   These are exam stimuli, read like a printed exam figure: static on purpose, with no hover readout that
   would hand out the values a question asks the student to read. Colors come from CSS tokens (styles.css).
   On a narrow screen (a phone) every figure is laid out for the width its card really has, one unit = one CSS pixel, instead of
   being shrunk: PH is that width while a figure is drawn, and 0 for the normal drawing, which must not depend on it. The end of
   this file measures the width and redraws a figure when it changes. tests/browser/e2e-figs-phone.mjs measures the result. */
(function (g) {
  'use strict'
  var NS = 'http://www.w3.org/2000/svg', Rich = g.Rich, uid = 0

  function el(name, attrs, parent) {
    var e = document.createElementNS(NS, name)
    if (attrs) for (var k in attrs) if (attrs[k] !== undefined && attrs[k] !== null) e.setAttribute(k, attrs[k])
    if (parent) parent.appendChild(e)
    return e
  }
  function r1(v) { return Math.round(v * 10) / 10 }
  var PH = 0, SMALL = 10, TX = 12.5, TK = 11.5, LH = 15 // phone: width of the figure being drawn, smallest text, label, tick label and line sizes
  var pen = null, family = ''
  function subSize(fs) { return PH ? Math.max(SMALL, fs * 0.72) : fs * 0.72 }
  /** The real width of a label in the page's font (phone drawings only). */
  function measure(src, size, bold) {
    if (pen === null) try { pen = document.createElement('canvas').getContext('2d') || false } catch (e) { pen = false }
    if (!family) family = getComputedStyle(document.documentElement).getPropertyValue('--font-ui').trim() || 'sans-serif'
    var w = 0
    Rich.tokens(src).forEach(function (k) {
      var fs = k.sub || k.sup ? subSize(size) : size
      if (!pen) { w += k.t.length * fs * 0.58; return }
      pen.font = (k.i ? 'italic ' : '') + (k.b || bold ? '600 ' : '400 ') + fs + 'px ' + family
      w += pen.measureText(k.t.replace(/\s+/g, ' ')).width
    })
    return w
  }
  /** Width of a tick label: every digit is as wide as a 0 there (tabular figures). */
  function tickW(label) { return tw(String(label).replace(/\d/g, '0'), TK) }
  function tw(src, size, bold) { return PH ? measure(src, size || 12, bold) : Rich.plain(src).length * (size || 12) * 0.56 }
  /** SVG text from the label markup (sub/sup/i/b become tspans). */
  function stext(parent, src, x, y, o) {
    o = o || {}
    var fs = o.size || 12, a = { x: r1(x), y: r1(y), class: o.cls || 'fg-t', 'text-anchor': o.anchor || 'start', 'font-size': fs }
    if (o.rot) a.transform = 'rotate(' + o.rot + ' ' + r1(x) + ' ' + r1(y) + ')'
    if (o.weight) a['font-weight'] = o.weight
    var t = el('text', a, parent), shift = 0
    Rich.tokens(src).forEach(function (k) {
      var ts = el('tspan', null, t), want = k.sub ? fs * 0.28 : k.sup ? -fs * 0.4 : 0
      ts.textContent = k.t
      if (want !== shift) { ts.setAttribute('dy', r1(want - shift)); shift = want }
      if (k.sub || k.sup) ts.setAttribute('font-size', r1(subSize(fs)))
      if (k.i) ts.setAttribute('font-style', 'italic')
      if (k.b) ts.setAttribute('font-weight', 600)
    })
    return t
  }
  function svgRoot(W, H) { return el('svg', { viewBox: '0 0 ' + r1(W) + ' ' + r1(H), class: 'fg' }) }
  function wrap(spec, child, maxW) {
    var f = document.createElement('figure')
    f.className = 'fig fig-' + spec.type
    if (child.namespaceURI === NS) { f.setAttribute('role', 'img'); f.setAttribute('aria-label', spec.alt || 'Figure'); child.setAttribute('aria-hidden', 'true') }
    if (PH) child.style.maxWidth = r1(maxW) + 'px' // the figure itself keeps the full width, so that its card can be measured; never enlarged on paper
    else if (maxW) f.style.maxWidth = Math.round(maxW) + 'px'
    f.appendChild(child)
    return f
  }
  function niceTicks(lo, hi, n) {
    if (!(hi > lo)) hi = lo + 1
    var raw = (hi - lo) / (n || 5), mag = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / mag
    var step = (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * mag
    var a = Math.floor(lo / step + 1e-9) * step, b = Math.ceil(hi / step - 1e-9) * step, t = []
    for (var v = a; v <= b + step * 1e-6; v += step) t.push(+v.toPrecision(12))
    return t
  }
  function minus(s) { return String(s).replace(/-/g, '−') }
  function decimalsFor(vals) {
    for (var d = 0; d <= 6; d++) { var f = Math.pow(10, d); if (vals.every(function (v) { return Math.abs(v * f - Math.round(v * f)) < 1e-6 * Math.max(1, Math.abs(v * f)) })) return d }
    return 6
  }
  /** Labels for a whole axis: plain decimals, or one shared power of ten when the numbers are very large or small. */
  function tickLabels(ticks) {
    if (!ticks.length) return []
    var mx = Math.max.apply(null, ticks.map(Math.abs))
    if (mx >= 1e5 || (mx > 0 && mx < 0.01)) {
      var e = Math.floor(Math.log10(mx) + 1e-9), p = Math.pow(10, e), sc = ticks.map(function (v) { return v / p }), d = Math.min(3, decimalsFor(sc))
      return sc.map(function (v) { return v === 0 ? '0' : minus(v.toFixed(d)) + ' × 10<sup>' + minus(e) + '</sup>' })
    }
    var dd = decimalsFor(ticks)
    return ticks.map(function (v) { return v === 0 ? '0' : minus(v.toFixed(dd)) })
  }
  function axisOf(a, vals, zeroBase) {
    a = a || {}
    var dmin = Math.min.apply(null, vals), dmax = Math.max.apply(null, vals), lo, hi, ticks, none = false
    if (Array.isArray(a.ticks)) { ticks = a.ticks.slice(); lo = a.min !== undefined ? a.min : ticks[0]; hi = a.max !== undefined ? a.max : ticks[ticks.length - 1] }
    else if (a.ticks === 'none') {
      none = true; ticks = []
      var pad = (dmax - dmin || 1) * 0.08
      lo = a.min !== undefined ? a.min : (dmin >= 0 && dmin < 0.5 * dmax ? 0 : dmin - pad)
      hi = a.max !== undefined ? a.max : dmax + pad
    } else {
      if (a.min !== undefined) dmin = a.min
      else if (zeroBase !== false && dmin > 0 && dmin < 0.5 * dmax) dmin = 0
      if (a.max !== undefined) dmax = a.max
      ticks = niceTicks(dmin, dmax)
      lo = a.min !== undefined ? a.min : ticks[0]; hi = a.max !== undefined ? a.max : ticks[ticks.length - 1]
      ticks = ticks.filter(function (t) { return t >= lo - 1e-9 && t <= hi + 1e-9 })
    }
    if (!(hi > lo)) hi = lo + 1
    return { lo: lo, hi: hi, ticks: ticks, none: none, labels: tickLabels(ticks) }
  }
  function linePath(P) { return P.map(function (p, i) { return (i ? 'L' : 'M') + r1(p[0]) + ' ' + r1(p[1]) }).join('') }
  function smoothPath(P) {
    var n = P.length, i, d
    if (n < 3) return linePath(P)
    var inc = P.every(function (p, k) { return !k || p[0] > P[k - 1][0] })
    d = 'M' + r1(P[0][0]) + ' ' + r1(P[0][1])
    if (inc) {
      var dx = [], m = [], t = []
      for (i = 0; i < n - 1; i++) { dx[i] = P[i + 1][0] - P[i][0]; m[i] = (P[i + 1][1] - P[i][1]) / dx[i] }
      var endT = function (h0, h1, m0, m1) { var q = ((2 * h0 + h1) * m0 - h0 * m1) / (h0 + h1); if (q * m0 <= 0) return 0; return Math.abs(q) > 3 * Math.abs(m0) ? 3 * m0 : q }
      t[0] = endT(dx[0], dx[1], m[0], m[1]); t[n - 1] = endT(dx[n - 2], dx[n - 3], m[n - 2], m[n - 3])
      for (i = 1; i < n - 1; i++) t[i] = m[i - 1] * m[i] <= 0 ? 0 : 3 * (dx[i - 1] + dx[i]) / ((2 * dx[i] + dx[i - 1]) / m[i - 1] + (dx[i] + 2 * dx[i - 1]) / m[i])
      for (i = 0; i < n - 1; i++) d += 'C' + r1(P[i][0] + dx[i] / 3) + ' ' + r1(P[i][1] + t[i] * dx[i] / 3) + ' ' + r1(P[i + 1][0] - dx[i] / 3) + ' ' + r1(P[i + 1][1] - t[i + 1] * dx[i] / 3) + ' ' + r1(P[i + 1][0]) + ' ' + r1(P[i + 1][1])
      return d
    }
    for (i = 0; i < n - 1; i++) {
      var p0 = P[i - 1] || P[i], p1 = P[i], p2 = P[i + 1], p3 = P[i + 2] || p2
      d += 'C' + r1(p1[0] + (p2[0] - p0[0]) / 6) + ' ' + r1(p1[1] + (p2[1] - p0[1]) / 6) + ' ' + r1(p2[0] - (p3[0] - p1[0]) / 6) + ' ' + r1(p2[1] - (p3[1] - p1[1]) / 6) + ' ' + r1(p2[0]) + ' ' + r1(p2[1])
    }
    return d
  }
  /** Grid, axes, tick labels and axis titles for a plot rectangle. */
  function frame(svg, c) {
    if (PH) { frameTicks(c.xT, 0); frameTicks(c.yT, 1) }
    var tk = PH ? TK : 11, grid = el('g', { class: 'fg-grid' }, svg), i, p
    if (c.grid) {
      for (i = 0; i < c.xT.length; i++) el('line', { x1: r1(c.xT[i].p), y1: c.y0, x2: r1(c.xT[i].p), y2: c.y1 }, grid)
      for (i = 0; i < c.yT.length; i++) el('line', { x1: c.x0, y1: r1(c.yT[i].p), x2: c.x1, y2: r1(c.yT[i].p) }, grid)
    }
    ;(c.extraGridY || []).forEach(function (py) { el('line', { x1: c.x0, y1: r1(py), x2: c.x1, y2: r1(py) }, grid) })
    el('path', { d: 'M' + c.x0 + ' ' + c.y0 + 'V' + c.y1 + 'H' + c.x1, class: 'fg-axis' }, svg)
    for (i = 0; i < c.xT.length; i++) {
      p = r1(c.xT[i].p)
      el('line', { x1: p, y1: c.y1, x2: p, y2: c.y1 + 4, class: 'fg-axis' }, svg)
      if (c.xT[i].label !== '') stext(svg, c.xT[i].label, p, PH ? c.y1 + 16 : c.y1 + 17, { anchor: 'middle', size: tk, cls: 'fg-t fg-num' })
    }
    for (i = 0; i < c.yT.length; i++) {
      p = r1(c.yT[i].p)
      el('line', { x1: c.x0 - 4, y1: p, x2: c.x0, y2: p, class: 'fg-axis' }, svg)
      if (c.yT[i].label !== '') stext(svg, c.yT[i].label, c.x0 - 7, p + 4, { anchor: 'end', size: tk, cls: 'fg-t fg-num' })
    }
    if (PH) return frameTitles(svg, c)
    if (c.xTitle) stext(svg, c.xTitle, (c.x0 + c.x1) / 2, c.H - 7, { anchor: 'middle', size: 12, cls: 'fg-t' })
    if (c.yTitle) stext(svg, c.yTitle, 13, (c.y0 + c.y1) / 2, { anchor: 'middle', size: 12, cls: 'fg-t', rot: -90 })
  }
  // ---- phone layout: axes, legends and labels that fit the width of a card ----
  /** A label broken into at most n lines of about equal length: { lines, w, h }. */
  function broken(src, n, size, bold) {
    var whole = tw(src, size, bold), lines = [src]
    if (n > 1) {
      var lo = 0, hi = whole
      for (var k = 0; k < 9; k++) { var m = (lo + hi) / 2, L = wrapLabel(src, m, size, bold); if (L.length <= n) { hi = m; lines = L } else lo = m }
      if (lines.length === 1) lines = [src]
    }
    return { lines: lines, w: Math.max.apply(null, lines.map(function (l) { return tw(l, size, bold) })), h: (lines.length - 1) * LH }
  }
  /** The same with as few lines as fit in maxW. */
  function fitted(src, maxW, size, bold) { for (var n = 1; n < 6; n++) { var b = broken(src, n, size, bold); if (b.w <= maxW) return b } return b }
  /** Height of a plot on a phone: about three fifths of its width, within limits. */
  function plotHeight() { return Math.round(Math.max(150, Math.min(212, PH * 0.6))) }
  function resize(svg, H) { svg.setAttribute('viewBox', '0 0 ' + r1(PH) + ' ' + r1(H)) }
  /** Leaves out tick labels that would touch (every 2nd, every 3rd, …; the ticks and gridlines stay). keep: positions whose labels matter most. */
  function frameTicks(t, vertical) {
    var n = t.length, i, step
    function half(k) { return vertical ? 6.5 : tickW(t[k].label) / 2 + 4 }
    function fits(list) { for (var j = 1; j < list.length; j++) if (Math.abs(t[list[j]].p - t[list[j - 1]].p) < half(list[j]) + half(list[j - 1])) return false; return true }
    var must = [], zero = 0
    for (i = 0; i < n; i++) { if (t[i].must) must.push(i); if (t[i].label === '0') zero = i }
    for (step = 1; step < n; step++) {
      for (var off = 0; off < step; off++) {
        var first = (zero + off) % step, list = []
        for (i = first; i < n; i += step) list.push(i)
        if (fits(list) && must.every(function (m) { return list.indexOf(m) >= 0 })) { t.forEach(function (q, k) { if (list.indexOf(k) < 0) q.label = '' }); return }
      }
    }
  }
  /** Phone: the geometry around a plot ph px high under `top` px of legend: room for tick labels and for axis titles on one or more lines. */
  function phoneBox(top, ph, xTitle, yTitle, xLabels, yLabels) {
    var yt = yTitle ? fitted(yTitle, ph + 2 * Math.min(top, 24) - 6, TX) : null, w = tickW
    var b = { y0: top, y1: top + ph, yt: yt, x0: (yt ? 5 + yt.lines.length * LH : 4) + (yLabels.length ? Math.max.apply(null, yLabels.map(w)) + 8 : 3) }
    b.x0 = Math.ceil(b.x0); b.x1 = PH - (xLabels.length ? Math.max(8, Math.ceil(w(xLabels[xLabels.length - 1]) / 2) + 1) : 8)
    b.xt = xTitle ? fitted(xTitle, PH - 6, TX) : null
    b.xb = b.y1 + (xLabels.length ? 34 : 17)
    b.H = b.xt ? b.xb + b.xt.h + 6 : b.y1 + (xLabels.length ? 22 : 6)
    return b
  }
  function frameTitles(svg, c) {
    var b = c.box, i, mid = (c.y0 + c.y1) / 2
    if (b.xt) { var cx = Math.max(b.xt.w / 2 + 2, Math.min(PH - b.xt.w / 2 - 2, (c.x0 + c.x1) / 2)); for (i = 0; i < b.xt.lines.length; i++) stext(svg, b.xt.lines[i], cx, b.xb + i * LH, { anchor: 'middle', size: TX, cls: 'fg-t' }) }
    if (b.yt) { mid = Math.max(b.yt.w / 2 + 2, Math.min(b.H - b.yt.w / 2 - 2, mid)); for (i = 0; i < b.yt.lines.length; i++) stext(svg, b.yt.lines[i], 12 + i * LH, mid, { anchor: 'middle', size: TX, cls: 'fg-t', rot: -90 }) }
  }
  /** Points about 3 px apart along a path of M, L, H and C commands. */
  function along(d) {
    var out = [], p = null, re = /([MLHC])([^MLHC]*)/g, m
    while ((m = re.exec(d))) {
      var v = m[2].trim().split(/[ ,]+/).map(Number), q = m[1] === 'H' ? [v[0], p[1]] : v.slice(-2)
      if (m[1] === 'M' || !p) { out.push(q); p = q; continue }
      var a = m[1] === 'C' ? [p, [v[0], v[1]], [v[2], v[3]], q] : null, n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 3))
      if (a) n = Math.max(n, 6)
      for (var i = 1; i <= n; i++) {
        var t = i / n, u = 1 - t
        out.push(a ? [0, 1].map(function (z) { return u * u * u * a[0][z] + 3 * u * u * t * a[1][z] + 3 * u * t * t * a[2][z] + t * t * t * a[3][z] }) : [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t])
      }
      p = q
    }
    return out
  }
  /** Room for labels: b = [x0, x1, y0, y1] is where they may go, boxes what they may not touch, pts points of the curves they keep off. */
  function newRoom(x0, x1, y0, y1) { return { b: [x0, x1, y0, y1], boxes: [], pts: [] } }
  function away(b, q) { return Math.hypot(Math.max(b[0] - q[0], 0, q[0] - b[1]), Math.max(b[2] - q[1], 0, q[1] - b[3])) }
  function crowding(room, b, own) {
    var B = room.b, c = 70 * (Math.max(0, B[0] - b[0]) + Math.max(0, b[1] - B[1]) + Math.max(0, B[2] - b[2]) + Math.max(0, b[3] - B[3])), hits = 0
    room.boxes.forEach(function (q) { var ox = Math.min(b[1], q[1]) - Math.max(b[0], q[0]), oy = Math.min(b[3], q[3]) - Math.max(b[2], q[2]); if (ox > -3 && oy > -1.5) c += ox > 0 && oy > 0 ? 400 + ox * oy : 40 })
    room.pts.forEach(function (list) { list.forEach(function (q) { var d = away(b, q); if (d < 2) hits++; else if (d < 5) c += 0.5 }) })
    c += hits ? 60 + 15 * hits : 0
    if (own) { // nearer to what it names than to anything like it
      var d0 = 1e9, d1 = 1e9
      own.mine.forEach(function (q) { d0 = Math.min(d0, away(b, q)) })
      own.others.forEach(function (list) { list.forEach(function (q) { d1 = Math.min(d1, away(b, q)) }) })
      if (d1 < d0 + 4) c += 14 + 2 * (d0 + 4 - d1)
    }
    return c
  }
  /** Draws a label beside one of the points `at` ([x, y, cost]) where it touches nothing, broken into lines when that helps, with a thin
      leader when it has to stand off. o: { size, bold, lines (given line breaks), dir (preferred angle, up = −90), own, near, most } */
  function placeLabel(svg, room, src, at, o) {
    var alts = [], best = null, near = o.near || 7, size = o.size || TX, n
    if (o.lines) alts.push({ lines: o.lines, w: Math.max.apply(null, o.lines.map(function (l) { return tw(l, size, o.bold) })), h: (o.lines.length - 1) * LH, cost: 0 })
    else for (n = 1; n <= (o.most || 4); n++) { var b0 = broken(src, n, size, o.bold); if (n > 1 && b0.lines.length < n) break; if (b0.w <= room.b[1] - room.b[0]) alts.push({ lines: b0.lines, w: b0.w, h: b0.h, cost: b0.w > PH * 0.45 ? (n - 1) * 2 + 6 : (n - 1) * 5 }) }
    if (!alts.length) alts.push(broken(src, 4, size, o.bold)), alts[0].cost = 0
    ;[0, 4, 9, 16, 25, 36, 50, 66, 84].forEach(function (more, ring) {
      var r = near + more
      if (best && best.cost <= ring * 4) return
      at.forEach(function (a) {
        for (var k = 0; k < 16; k++) {
          var ang = (o.dir === undefined ? -90 : o.dir) + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 22.5, c = Math.cos(ang * Math.PI / 180), sn = Math.sin(ang * Math.PI / 180)
          alts.forEach(function (t) {
            var hw = t.w / 2, up = size * 0.74, hh = (t.h + up + 3) / 2, cx = a[0] + c * r + hw * Math.max(-1, Math.min(1, 1.45 * c)), cy = a[1] + sn * r + hh * Math.max(-1, Math.min(1, 1.45 * sn))
            var b = [cx - hw, cx + hw, cy - hh, cy + hh], cost = ring * 4 + (a[2] || 0) + (t.cost || 0) + Math.ceil(k / 2) * (o.turn === undefined ? 0.7 : o.turn)
            if (best && cost >= best.cost) return
            cost += crowding(room, b, o.own)
            if (more > 9 && (!best || cost < best.cost)) for (var f = 0.15; f < 1; f += 0.17) { var q = [a[0] + c * r * f, a[1] + sn * r * f]; room.boxes.forEach(function (z) { if (away(z, q) < 1 && away(z, a) > 4) cost += 30 }) }
            if (!best || cost < best.cost) best = { cost: cost, b: b, t: t, a: a, c: c, s: sn, r: r, more: more, up: up }
          })
        }
      })
    })
    var B = best.b, side = o.lines || best.t.lines.length > 1 && Math.abs(best.c) < 0.75 ? 0 : best.c > 0.4 ? 1 : best.c < -0.4 ? -1 : 0
    if (best.more > 9) el('line', { x1: r1(best.a[0] + best.c * (near - 2)), y1: r1(best.a[1] + best.s * (near - 2)), x2: r1(best.a[0] + best.c * (best.r - 2)), y2: r1(best.a[1] + best.s * (best.r - 2)), class: 'fg-lead' }, svg)
    best.t.lines.forEach(function (l, i) { stext(svg, l, side > 0 ? B[0] : side < 0 ? B[1] : (B[0] + B[1]) / 2, B[2] + best.up + i * LH, { anchor: side > 0 ? 'start' : side < 0 ? 'end' : 'middle', size: size, cls: o.cls || 'fg-tp', weight: o.bold === false || o.weights && !o.weights[i] ? null : 600 }) })
    room.boxes.push(B)
    return best
  }
  function marker(parent, i, x, y, cls) {
    var c = (cls || 'fg-f' + (i % 6 + 1)) + ' fg-mark', s = 4.4
    if (i % 4 === 1) return el('rect', { x: r1(x - s + 0.4), y: r1(y - s + 0.4), width: 2 * s - 0.8, height: 2 * s - 0.8, class: c }, parent)
    if (i % 4 === 2) return el('path', { d: 'M' + r1(x) + ' ' + r1(y - s - 0.8) + 'L' + r1(x + s + 0.6) + ' ' + r1(y + s - 0.4) + 'L' + r1(x - s - 0.6) + ' ' + r1(y + s - 0.4) + 'Z', class: c }, parent)
    if (i % 4 === 3) return el('path', { d: 'M' + r1(x) + ' ' + r1(y - s - 1) + 'L' + r1(x + s + 1) + ' ' + r1(y) + 'L' + r1(x) + ' ' + r1(y + s + 1) + 'L' + r1(x - s - 1) + ' ' + r1(y) + 'Z', class: c }, parent)
    return el('circle', { cx: r1(x), cy: r1(y), r: s, class: c }, parent)
  }
  /** Legend row(s) of line keys. Returns the height used. */
  function legend(svg, items, x0, x1, y) {
    var x = x0, rows = 1
    if (PH) { // the full width of the card; a long name goes on as many lines as it needs
      x = x0 = 2; y = 13
      items.forEach(function (it) {
        var t = fitted(it.name, PH - 34, TX), w = 28 + t.w + 14
        if (x > x0 && x + w - 14 > PH - 2) { x = x0; y += LH + 3 }
        if (!it.noLine) el('line', { x1: r1(x), y1: y - 4, x2: r1(x + 22), y2: y - 4, class: 'fg-line fg-s' + it.slot + (it.dash ? ' fg-dash' : '') }, svg)
        if (it.mark !== undefined) marker(svg, it.mark, x + 11, y - 4, 'fg-f' + it.slot)
        t.lines.forEach(function (l, i) { stext(svg, l, x + 28, y + i * LH, { size: TX, cls: 'fg-tp' }) })
        if (t.h) { y += t.h + LH + 3; x = x0 } else x += w
      })
      return (x === x0 ? y - LH - 3 : y) + 12
    }
    items.forEach(function (it) {
      var w = 30 + tw(it.name, 12) + 18
      if (x + w > x1 && x > x0) { x = x0; y += 18; rows++ }
      if (!it.noLine) el('line', { x1: x, y1: y - 4, x2: x + 22, y2: y - 4, class: 'fg-line fg-s' + it.slot + (it.dash ? ' fg-dash' : '') }, svg)
      if (it.mark !== undefined) marker(svg, it.mark, x + 11, y - 4, 'fg-f' + it.slot)
      stext(svg, it.name, x + 28, y, { size: 12, cls: 'fg-tp' })
      x += w
    })
    return rows * 18
  }

  var R = {}

  R.table = function (s, o) {
    var box = document.createElement('div'), t = document.createElement('table'), i
    box.className = 'fig-scroll'
    if (s.alt) { var cap = document.createElement('caption'); cap.className = 'sr-only'; cap.textContent = s.alt; t.appendChild(cap) }
    var th = t.createTHead().insertRow()
    var turned = o && o.turned, headers = turned ? [s.headers[0]].concat(s.rows.map(function (r) { return r[0] })) : s.headers
    var rows = turned ? s.headers.slice(1).map(function (h, i) { return [h].concat(s.rows.map(function (r) { return r[i + 1] })) }) : s.rows
    headers.forEach(function (h) { var c = document.createElement('th'); c.scope = 'col'; Rich.fill(c, h); th.appendChild(c) })
    var tb = t.createTBody()
    rows.forEach(function (r) {
      var tr = tb.insertRow()
      r.forEach(function (c, i) {
        if (!turned || i) return Rich.fill(tr.insertCell(), c)
        var hd = document.createElement('th'); hd.scope = 'row'; Rich.fill(hd, c); tr.appendChild(hd)
      })
    })
    box.appendChild(t)
    var f = document.createElement('figure')
    f.className = 'fig fig-table'
    f.appendChild(box)
    if (s.caption) { var fc = document.createElement('figcaption'); Rich.fill(fc, s.caption); f.appendChild(fc) }
    return f
  }

  R.xy = function (s, o) {
    var W = PH || (o.compact ? 300 : 520), H = o.compact ? 215 : 330, xs = [], ys = []
    s.series.forEach(function (q) { q.pts.forEach(function (p) { xs.push(p[0]); ys.push(p[1]) }) })
    ;(s.marks || []).forEach(function (m) { xs.push(m.x); ys.push(m.y) })
    var ax = axisOf(s.x, xs, false), ay = axisOf(s.y, ys)
    if (!(s.x && (s.x.min !== undefined || Array.isArray(s.x.ticks))) && !ax.none) { var bx = axisOf(s.x, xs); if (bx.lo === 0) ax = bx }
    var named = s.series.filter(function (q) { return q.name })
    var svg = svgRoot(W, H), bx1 = null
    var ml = ay.none ? 34 : 34 + Math.max.apply(null, ay.labels.map(function (l) { return tw(l, 11) }).concat([8]))
    var mr = 18, mb = ax.none ? 30 : 46, mt = 12
    if (s.series.length > 1 && named.length) mt = (PH ? 0 : mt + 4) + legend(svg, s.series.map(function (q, i) { return { name: q.name || 'Series ' + (i + 1), slot: i + 1, dash: q.dash, mark: /points/.test(q.mode) ? i : undefined, noLine: !/line|curve/.test(q.mode) } }), ml, W - mr, 18)
    var x0 = ml, x1 = W - mr, y0 = mt, y1 = H - mb
    if (PH) { bx1 = phoneBox(mt, plotHeight(), s.xLabel, s.yLabel, ax.labels, ay.labels); x0 = bx1.x0; x1 = bx1.x1; y1 = bx1.y1; H = bx1.H; resize(svg, H) }
    function X(v) { return x0 + (v - ax.lo) / (ax.hi - ax.lo) * (x1 - x0) }
    function Y(v) { return y1 - (v - ay.lo) / (ay.hi - ay.lo) * (y1 - y0) }
    frame(svg, { x0: x0, x1: x1, y0: y0, y1: y1, H: H, grid: s.grid !== false && !ax.none && !ay.none,
      xT: ax.ticks.map(function (t, i) { return { p: X(t), label: ax.labels[i] } }), yT: ay.ticks.map(function (t, i) { return { p: Y(t), label: ay.labels[i] } }),
      xTitle: s.xLabel, yTitle: s.yLabel, box: bx1 })
    var id = 'fgc' + (++uid), cp = el('clipPath', { id: id }, el('defs', null, svg))
    el('rect', { x: x0 - 6, y: y0 - 6, width: x1 - x0 + 12, height: y1 - y0 + 12 }, cp)
    var plot = el('g', { 'clip-path': 'url(#' + id + ')' }, svg)
    s.series.forEach(function (q, i) {
      var P = q.pts.map(function (p) { return [X(p[0]), Y(p[1])] })
      if (/line|curve/.test(q.mode)) el('path', { d: /curve/.test(q.mode) ? smoothPath(P) : linePath(P), class: 'fg-line fg-s' + (i % 6 + 1) + (q.dash ? ' fg-dash' : '') }, plot)
      if (/points/.test(q.mode)) P.forEach(function (p) { marker(plot, i, p[0], p[1]) })
    })
    if (PH) {
      var room = newRoom(x0 + 3, W - 2, y0 - 3, y1 - 3), M = (s.marks || []).map(function (m) { return [X(m.x), Y(m.y)] })
      s.series.forEach(function (q) {
        var P = q.pts.map(function (p) { return [X(p[0]), Y(p[1])] })
        if (/line|curve/.test(q.mode)) room.pts.push(along(/curve/.test(q.mode) ? smoothPath(P) : linePath(P)))
        if (/points/.test(q.mode)) P.forEach(function (p) { room.boxes.push([p[0] - 4, p[0] + 4, p[1] - 4, p[1] + 4]) })
      })
      M.forEach(function (p) { el('circle', { cx: r1(p[0]), cy: r1(p[1]), r: 4.2, class: 'fg-ink fg-mark' }, svg); room.boxes.push([p[0] - 4, p[0] + 4, p[1] - 4, p[1] + 4]) })
      // the marks with the least room around them choose their places first
      M.map(function (p, i) { return { i: i, d: Math.min.apply(null, M.map(function (q, j) { return i === j ? 1e9 : Math.hypot(p[0] - q[0], p[1] - q[1]) })) } }).sort(function (a, b) { return a.d - b.d }).forEach(function (k) {
        placeLabel(svg, room, s.marks[k.i].text, [M[k.i]], { bold: true, dir: -67.5, own: { mine: [M[k.i]], others: [M.filter(function (q, j) { return j !== k.i })] } })
      })
      return wrap(s, svg, W)
    }
    var obstacles = []
    s.series.forEach(function (q) {
      var P = q.pts.map(function (p) { return [X(p[0]), Y(p[1])] })
      P.forEach(function (p, i) { obstacles.push(p); if (i && /line|curve/.test(q.mode)) for (var f = 1; f < 6; f++) obstacles.push([P[i - 1][0] + (p[0] - P[i - 1][0]) * f / 6, P[i - 1][1] + (p[1] - P[i - 1][1]) * f / 6]) })
    })
    ;(s.marks || []).forEach(function (m) {
      var mx = X(m.x), my = Y(m.y), lw = tw(m.text, 12), best = null
      el('circle', { cx: r1(mx), cy: r1(my), r: 4.2, class: 'fg-ink fg-mark' }, svg)
      var cands = [[8, -8, 'start'], [-8, -8, 'end'], [8, 17, 'start'], [-8, 17, 'end'], [0, -11, 'middle'], [0, 22, 'middle']]
      cands.forEach(function (c, ci) {
        var cx = mx + c[0] + (c[2] === 'start' ? lw / 2 : c[2] === 'end' ? -lw / 2 : 0), cy = my + c[1] - 4
        if (cx - lw / 2 < x0 + 2 || cx + lw / 2 > x1 + 14 || cy - 8 < y0 - 10 || cy + 6 > y1 - 1) return
        var dmin = 1e9
        obstacles.forEach(function (q) { dmin = Math.min(dmin, Math.hypot(Math.max(0, Math.abs(q[0] - cx) - lw / 2), q[1] - cy)) })
        var score = Math.min(dmin, 30) - ci * 0.6
        if (!best || score > best.score) best = { score: score, c: c }
      })
      var c = best ? best.c : cands[0]
      stext(svg, m.text, mx + c[0], my + c[1], { size: 12, cls: 'fg-tp', weight: 600, anchor: c[2] })
    })
    return wrap(s, svg, W)
  }

  R.pes = function (s, o) {
    var W = PH || (o.compact ? 320 : 540), H = o.compact ? 205 : 290
    var peaks = s.peaks.map(function (p, i) { return { be: p.be, n: p.n, txt: p.label || String(p.be), lab: s.peakLabels ? s.peakLabels[i] : null } })
    var logs = peaks.map(function (p) { return Math.log10(p.be) })
    var hi = Math.ceil(Math.max.apply(null, logs) + 0.04), lo = Math.floor(Math.min.apply(null, logs) - 0.04)
    if (s.range) { lo = Math.min(lo, Math.floor(Math.log10(s.range[0]) + 1e-9)); hi = Math.max(hi, Math.ceil(Math.log10(s.range[1]) - 1e-9)) }
    if (hi - lo < 1) hi = lo + 1
    var maxN = Math.max.apply(null, peaks.map(function (p) { return p.n }))
    var x0 = 40, x1 = W - 16, y0 = 12, y1 = H - 46, svg = svgRoot(W, H), bx1 = null
    if (PH) { bx1 = phoneBox(8, plotHeight() + 10, 'Binding energy (MJ/mol)', 'Relative number of electrons', ['100'], []); x0 = bx1.x0; x1 = bx1.x1; y0 = 8; y1 = bx1.y1; H = bx1.H; resize(svg, H) }
    function X(be) { return x0 + (hi - Math.log10(be)) / (hi - lo) * (x1 - x0) }
    var top = y0 + (s.peakLabels ? 34 : 22) + (PH ? 16 : 0)
    function Y(n) { return y1 - n / maxN * (y1 - top) }
    var xT = []
    for (var e = hi; e >= lo; e--) xT.push({ p: X(Math.pow(10, e)), label: e >= 0 ? String(Math.pow(10, e)) : (Math.pow(10, e)).toFixed(-e) })
    var gy = []
    if (maxN <= 12) for (var k = 1; k <= maxN; k++) gy.push(Y(k))
    frame(svg, { x0: x0, x1: x1, y0: y0, y1: y1, H: H, grid: false, xT: xT, yT: [], extraGridY: gy, xTitle: 'Binding energy (MJ/mol)', yTitle: 'Relative number of electrons', box: bx1 })
    peaks.forEach(function (p) { p.x = X(p.be); p.y = Y(p.n) })
    var w = o.compact ? 6 : 7.5
    peaks.forEach(function (p) {
      var d = 'M' + r1(p.x - w) + ' ' + y1 + 'C' + r1(p.x - w * 0.3) + ' ' + y1 + ' ' + r1(p.x - w * 0.42) + ' ' + r1(p.y) + ' ' + r1(p.x) + ' ' + r1(p.y) + 'C' + r1(p.x + w * 0.42) + ' ' + r1(p.y) + ' ' + r1(p.x + w * 0.3) + ' ' + y1 + ' ' + r1(p.x + w) + ' ' + y1
      el('path', { d: d + 'Z', class: 'fg-w1' }, svg)
      el('path', { d: d, class: 'fg-line fg-s1' }, svg)
    })
    var sorted = peaks.slice().sort(function (a, b) { return a.x - b.x })
    if (PH) {
      var room = newRoom(x0 + 2, W - 2, y0 - 4, y1 - 2)
      sorted.forEach(function (p) { var L = []; for (var yy = p.y; yy < y1; yy += 3) L.push([p.x, yy]); L.push([p.x - w * 0.4, (p.y + y1) / 2], [p.x + w * 0.4, (p.y + y1) / 2]); p.pts = L; room.pts.push(L) })
      // the tallest first: the label of a short peak can go beside a tall one, not the other way round
      sorted.slice().sort(function (a, b) { return b.n - a.n }).forEach(function (p) {
        var i = sorted.indexOf(p), dl = i ? p.x - sorted[i - 1].x : 1e9, dr = i < sorted.length - 1 ? sorted[i + 1].x - p.x : 1e9
        var L = (p.lab ? [p.lab] : []).concat(s.showBE === false ? [] : [p.txt])
        if (L.length) placeLabel(svg, room, '', [[p.x, p.y]], { lines: L, weights: [!!p.lab, false], size: 12, cls: 'fg-tp fg-num', near: 5, turn: 1.2, dir: dr < 40 && dl >= dr ? -100 : dl < 40 ? -80 : -90, own: { mine: [[p.x, p.y]], others: sorted.filter(function (q) { return q !== p }).map(function (q) { return [[q.x, q.y]] }) } })
      })
      return wrap(s, svg, W)
    }
    sorted.forEach(function (p, i) {
      var val = s.showBE === false ? '' : p.txt, lw = Math.max(tw(val, 11), 10)
      var dl = i ? p.x - sorted[i - 1].x : 1e9, dr = i < sorted.length - 1 ? sorted[i + 1].x - p.x : 1e9, need = lw / 2 + 15
      var anchor = 'middle', x = p.x
      if (dr < need && dl >= dr) { anchor = 'end'; x = p.x + 4 } else if (dl < need) { anchor = 'start'; x = p.x - 4 }
      if (val) stext(svg, val, x, p.y - 6, { anchor: anchor, size: 11, cls: 'fg-tp fg-num' })
      if (p.lab) stext(svg, p.lab, x, p.y - (val ? 20 : 6), { anchor: anchor, size: 12, cls: 'fg-tp', weight: 600 })
    })
    return wrap(s, svg, W)
  }

  R.massspec = function (s, o) {
    var W = PH || (o.compact ? 320 : 540), H = o.compact ? 205 : 290
    var mz = s.peaks.map(function (p) { return p.mz }), mx = Math.max.apply(null, s.peaks.map(function (p) { return p.pct }))
    var lo = s.mzRange ? s.mzRange[0] : Math.floor(Math.min.apply(null, mz)) - 1, hi = s.mzRange ? s.mzRange[1] : Math.ceil(Math.max.apply(null, mz)) + 1
    var xt = hi - lo <= 14 ? (function () { var t = []; for (var v = lo; v <= hi; v++) t.push(v); return t })() : niceTicks(lo, hi, 8)
    lo = Math.min(lo, xt[0]); hi = Math.max(hi, xt[xt.length - 1])
    var top = s.yMax || [20, 40, 60, 80, 100].filter(function (t) { return mx <= t * 0.9 })[0] || 100, lab = top <= 40 ? 10 : 20
    var x0 = 56, x1 = W - 16, y0 = 14, y1 = H - 46, svg = svgRoot(W, H), bx1 = null
    if (PH) { bx1 = phoneBox(16, plotHeight(), 'Mass (amu)', s.yLabel || 'Relative abundance (%)', xt.map(String), [String(top)]); x0 = bx1.x0; x1 = bx1.x1; y0 = 16; y1 = bx1.y1; H = bx1.H; resize(svg, H) }
    function X(v) { return x0 + (v - lo) / (hi - lo) * (x1 - x0) }
    function Y(v) { return y1 - v / top * (y1 - y0) }
    var yT = [], gy = []
    for (var v = 0; v <= top; v += 10) { if (v % lab === 0) yT.push({ p: Y(v), label: String(v) }); else gy.push(Y(v)) }
    frame(svg, { x0: x0, x1: x1, y0: y0, y1: y1, H: H, grid: false, xT: xt.map(function (t) { return { p: X(t), label: String(t), must: PH && mz.indexOf(t) >= 0 } }), yT: yT,
      extraGridY: gy.concat(yT.map(function (t) { return t.p })), xTitle: 'Mass (amu)', yTitle: s.yLabel || 'Relative abundance (%)', box: bx1 })
    var bw = Math.min(24, (x1 - x0) / (hi - lo) * 0.5)
    var room = PH ? newRoom(x0 + 1, W - 2, 1, y1) : null
    if (PH) s.peaks.forEach(function (p) { room.boxes.push([X(p.mz) - bw / 2, X(p.mz) + bw / 2, Y(p.pct), y1]) })
    var pd = s.decimals !== undefined ? s.decimals : Math.min(3, decimalsFor(s.peaks.map(function (p) { return p.pct })))
    s.peaks.forEach(function (p) {
      var x = X(p.mz) - bw / 2, y = Y(p.pct), r = Math.min(4, bw / 2, (y1 - y) / 2)
      el('path', { d: 'M' + r1(x) + ' ' + y1 + 'V' + r1(y + r) + 'Q' + r1(x) + ' ' + r1(y) + ' ' + r1(x + r) + ' ' + r1(y) + 'H' + r1(x + bw - r) + 'Q' + r1(x + bw) + ' ' + r1(y) + ' ' + r1(x + bw) + ' ' + r1(y + r) + 'V' + y1 + 'Z', class: 'fg-f1' }, svg)
      if (PH && s.showPct !== false) placeLabel(svg, room, '', [[X(p.mz), y]], { lines: [p.pct.toFixed(pd) + '%'], bold: false, size: 12, cls: 'fg-tp fg-num', near: 4 })
      else if (s.showPct !== false) stext(svg, p.pct.toFixed(pd) + '%', X(p.mz), y - 5, { anchor: 'middle', size: 11, cls: 'fg-tp fg-num' })
    })
    return wrap(s, svg, W)
  }

  R.profile = function (s, o) {
    var W = PH || (o.compact ? 300 : 520), H = o.compact ? 215 : 320, all = []
    function collect(p) { (p || []).forEach(function (q) { all.push(q.e !== undefined ? q.e : q.ts) }) }
    collect(s.path); collect(s.path2)
    ;(s.arrows || []).forEach(function (a) { all.push(a.from, a.to) })
    var emin = Math.min.apply(null, all), emax = Math.max.apply(null, all), span = emax - emin || 1
    var ticks = s.showValues ? niceTicks(emin, emax, 5) : []
    var lo = Math.min(emin - span * 0.2, ticks.length ? ticks[0] : Infinity), hi = Math.max(emax + span * 0.1, ticks.length ? ticks[ticks.length - 1] : -Infinity)
    var labels = tickLabels(ticks)
    var svg = svgRoot(W, H), ml = s.showValues ? 34 + Math.max.apply(null, labels.map(function (l) { return tw(l, 11) })) : 34, mr = 16, mb = 30, mt = 12
    var leg = []
    if (s.pathLabel || s.path2Label) { leg.push({ name: s.pathLabel || 'Pathway 1', slot: 1 }); if (s.path2) leg.push({ name: s.path2Label || 'Pathway 2', slot: 2, dash: true }) }
    if (leg.length) mt = (PH ? 0 : mt + 4) + legend(svg, leg, ml, W - mr, 18)
    var x0 = ml, x1 = W - mr, y0 = mt, y1 = H - mb, bx1 = null, yName = s.yLabel || (s.showValues ? 'Potential energy (kJ/mol)' : 'Potential energy')
    if (PH) { bx1 = phoneBox(mt, plotHeight() + 14, 'Reaction progress', yName, [], labels); x0 = bx1.x0; x1 = bx1.x1; y1 = bx1.y1; H = bx1.H; resize(svg, H) }
    var pw = x1 - x0 - 12, xs = x0 + 6, room = PH ? newRoom(x0 + 3, W - 2, y0 - 2, y1 - 3) : null, later = []
    function Y(v) { return y1 - (v - lo) / (hi - lo) * (y1 - y0) }
    var yT = ticks.map(function (t, i) { return { p: Y(t), label: labels[i] } })
    frame(svg, { x0: x0, x1: x1, y0: y0, y1: y1, H: H, grid: false, xT: [], yT: yT, extraGridY: yT.map(function (t) { return t.p }).concat((s.arrows || []).reduce(function (a, r) { return a.concat([Y(r.from), Y(r.to)]) }, [])),
      xTitle: 'Reaction progress', yTitle: yName, box: bx1 })
    var L1 = (s.path.length + 1) / 2, endW = pw * 1.25 / (L1 * 1.25 + (L1 - 1) * 2)
    function draw(path, cls, withLabels) {
      var L = (path.length + 1) / 2, inner = pw - 2 * endW, units = (L - 2) * 1.25 + (L - 1) * 2, u = inner / units, x = xs, d = '', i
      var lv = []
      for (i = 0; i < path.length; i++) {
        if (i % 2 === 0) {
          var wdt = (i === 0 || i === path.length - 1) ? endW : 1.25 * u, y = Y(path[i].e)
          d += (i ? 'L' : 'M') + r1(x) + ' ' + r1(y) + 'H' + r1(x + wdt)
          lv.push({ x: x + wdt / 2, y: y, label: path[i].label, w: wdt })
          x += wdt
        } else {
          var ya = Y(path[i - 1].e), yp = Y(path[i].ts), yb = Y(path[i + 1].e), xp = x + u, xb = x + 2 * u
          d += 'C' + r1(x + u * 0.5) + ' ' + r1(ya) + ' ' + r1(xp - u * 0.42) + ' ' + r1(yp) + ' ' + r1(xp) + ' ' + r1(yp) + 'C' + r1(xp + u * 0.42) + ' ' + r1(yp) + ' ' + r1(xb - u * 0.5) + ' ' + r1(yb) + ' ' + r1(xb) + ' ' + r1(yb)
          if (path[i].label && withLabels) { if (PH) later.push({ src: path[i].label, at: [[xp, yp]], dir: -90, y: yp }); else stext(svg, path[i].label, xp, yp - 7, { anchor: 'middle', size: 11, cls: 'fg-tp' }) }
          x = xb
        }
      }
      el('path', { d: d, class: cls }, svg)
      if (PH) {
        room.pts.push(along(d))
        lv.forEach(function (v) { if (v.label) later.push({ src: v.label, at: [[v.x, v.y], [v.x - v.w / 4, v.y, 2], [v.x + v.w / 4, v.y, 2]], dir: 90, y: v.y, level: 1 }) })
      } else if (withLabels) lv.forEach(function (v) { if (v.label) stext(svg, v.label, v.x, v.y + 15 > y1 - 3 ? v.y - 7 : v.y + 15, { anchor: 'middle', size: 11.5, cls: 'fg-tp' }) })
    }
    if (s.path2) draw(s.path2, 'fg-line fg-s2 fg-dash', true)
    draw(s.path, 'fg-line fg-s1', true)
    ;(s.arrows || []).forEach(function (a) {
      var x = xs + a.at * pw, ya = Y(a.from), yb = Y(a.to), up = yb < ya ? -1 : 1, h = 5
      el('path', { d: 'M' + r1(x) + ' ' + r1(ya) + 'V' + r1(yb) + 'M' + r1(x - h * 0.7) + ' ' + r1(yb - up * h) + 'L' + r1(x) + ' ' + r1(yb) + 'L' + r1(x + h * 0.7) + ' ' + r1(yb - up * h) + 'M' + r1(x - h * 0.7) + ' ' + r1(ya + up * h) + 'L' + r1(x) + ' ' + r1(ya) + 'L' + r1(x + h * 0.7) + ' ' + r1(ya + up * h), class: 'fg-inkline' }, svg)
      if (!PH) stext(svg, a.label, x + 7, (ya + yb) / 2 + 4, { size: 12.5, cls: 'fg-tp', weight: 600 })
      else {
        var L = [], lo1 = Math.min(ya, yb), len = Math.abs(yb - ya)
        for (var yy = 0; yy <= len; yy += 3) L.push([x, lo1 + yy])
        room.pts.push(L)
        later.unshift({ src: a.label, at: [0.5, 0.35, 0.65, 0.2, 0.8].map(function (f, i) { return [x, lo1 + len * f, i * 1.5] }), dir: 0, bold: true, line: L })
      }
    })
    later.forEach(function (q) {
      placeLabel(svg, room, q.src, q.at, { dir: q.dir, bold: !!q.bold, size: q.bold ? TX : 12, near: q.bold ? 6 : 5, turn: q.bold ? 0.7 : 2.5, own: { mine: q.line || q.at, others: later.filter(function (z) { return z !== q }).map(function (z) { return z.line || z.at }) } })
    })
    return wrap(s, svg, W)
  }

  R.mb = function (s, o) {
    var W = PH || (o.compact ? 300 : 520), H = o.compact ? 205 : 300
    var pmax = Math.max.apply(null, s.curves.map(function (c) { return c.peak })), pmin = Math.min.apply(null, s.curves.map(function (c) { return c.peak }))
    var xmax = Math.max(pmax * 2.7, s.ea ? s.ea.at * 1.3 : 0), ytop = (1 / Math.E) / pmin * 1.22
    function f(x, p) { return x * x * Math.exp(-x * x / (p * p)) / (p * p * p) }
    var x0 = 36, x1 = W - 16, y0 = 12, y1 = H - 30, svg = svgRoot(W, H), bx1 = null, eaL = PH && s.ea ? fitted(s.ea.label || 'E<sub>a</sub>', W * 0.4, TX, true) : null
    if (PH) { bx1 = phoneBox(5, plotHeight() + (eaL ? 6 + eaL.h : 0), s.xLabel || 'Molecular speed', s.yLabel || 'Number of molecules', [], []); x0 = bx1.x0; x1 = bx1.x1; y0 = 5; y1 = bx1.y1; H = bx1.H; resize(svg, H) }
    function X(v) { return x0 + v / xmax * (x1 - x0) }
    function Y(v) { return y1 - v / ytop * (y1 - y0) }
    frame(svg, { x0: x0, x1: x1, y0: y0, y1: y1, H: H, grid: false, xT: [], yT: [], xTitle: s.xLabel || 'Molecular speed', yTitle: s.yLabel || 'Number of molecules', box: bx1 })
    var obst = []
    s.curves.forEach(function (c, i) {
      var P = [], S = [], N = 140, k
      for (k = 0; k <= N; k++) { var x = xmax * k / N; P.push([X(x), Y(f(x, c.peak))]); if (s.ea && x >= s.ea.at) S.push([X(x), Y(f(x, c.peak))]) }
      if (s.ea && s.ea.shade && S.length > 1) {
        S.unshift([X(s.ea.at), Y(f(s.ea.at, c.peak))])
        el('path', { d: linePath(S) + 'L' + r1(S[S.length - 1][0]) + ' ' + y1 + 'L' + r1(X(s.ea.at)) + ' ' + y1 + 'Z', class: 'fg-w' + (i % 6 + 1) }, svg)
      }
      el('path', { d: linePath(P), class: 'fg-line fg-s' + (i % 6 + 1) }, svg)
      P.forEach(function (q, k) { if (k % 2 === 0) obst.push(q) })
    })
    if (PH) {
      var room = newRoom(x0 + 3, W - 2, y0 - 2, y1 - 3), own = [], xe = s.ea ? X(s.ea.at) : 0
      if (s.ea) {
        var half = eaL.w / 2, cx = Math.max(x0 + 3 + half, Math.min(W - 2 - half, xe)), eb = y0 + 9 + eaL.h
        el('line', { x1: r1(xe), y1: eb + 6, x2: r1(xe), y2: y1, class: 'fg-inkline fg-dash' }, svg)
        eaL.lines.forEach(function (l, i) { stext(svg, l, cx, y0 + 9 + i * LH, { anchor: 'middle', size: TX, cls: 'fg-tp', weight: 600 }) })
        room.boxes.push([cx - half, cx + half, y0 - 2, eb + 4])
        room.pts.push([]); for (var ye = eb + 6; ye <= y1; ye += 4) room.pts[0].push([xe, ye])
      }
      s.curves.forEach(function (c) { var L = []; for (var k = 0; k <= 140; k++) { var x = xmax * k / 140; L.push([X(x), Y(f(x, c.peak))]) } own.push(L); room.pts.push(L) })
      s.curves.forEach(function (c, i) {
        // beside the curve: its top first, then further down either side
        var at = [1, 1.15, 0.85, 1.3, 1.45, 1.6, 1.75, 0.7, 1.9, 2.1].map(function (t, rank) { return [X(c.peak * t), Y(f(c.peak * t, c.peak)), rank * 1.2] })
        placeLabel(svg, room, c.label, at, { bold: true, dir: i && s.curves.length > 1 ? -45 : -90, near: 5, turn: 0.5, own: { mine: own[i], others: own.filter(function (q, j) { return j !== i }) } })
      })
      return wrap(s, svg, W)
    }
    if (s.ea) for (var yy = y0; yy <= y1; yy += 6) obst.push([X(s.ea.at), yy])
    // Each label goes beside its own curve at the spot farthest from every other curve, label and the dashed line.
    var boxes = []
    s.curves.forEach(function (c) {
      var lw = tw(c.label, 12) + 4, best = null
      ;[1, 0.85, 1.15, 0.7, 1.3, 1.5, 1.7, 1.9, 2.1, 0.55].forEach(function (t, rank) {
        ;(t === 1 ? ['middle', 'start', 'end'] : [t < 1 ? 'end' : 'start']).forEach(function (anchor) {
          var cx = X(c.peak * t), cy = Y(f(c.peak * t, c.peak))
          var xl = anchor === 'middle' ? cx - lw / 2 : anchor === 'start' ? cx + 6 : cx - 6 - lw, yb = cy - (t === 1 && anchor === 'middle' ? 7 : 5), b = [xl, xl + lw, yb - 12, yb]
          if (b[0] < x0 + 3 || b[1] > x1 - 2 || b[2] < y0 + (s.ea ? 14 : 0)) return
          var d = 1e9
          obst.forEach(function (q) { d = Math.min(d, Math.hypot(Math.max(b[0] - q[0], 0, q[0] - b[1]), Math.max(b[2] - q[1], 0, q[1] - b[3]))) })
          boxes.forEach(function (o2) { d = Math.min(d, Math.hypot(Math.max(b[0] - o2[1], 0, o2[0] - b[1]), Math.max(b[2] - o2[3], 0, o2[2] - b[3]))) })
          var score = Math.min(d, 9) - rank * 0.25
          if (!best || score > best.score) best = { score: score, x: anchor === 'middle' ? cx : anchor === 'start' ? cx + 6 : cx - 6, y: yb, anchor: anchor, b: b }
        })
      })
      if (!best) best = { x: X(c.peak) + 6, y: Y(f(c.peak, c.peak)) - 8, anchor: 'start', b: [0, 0, 0, 0] }
      boxes.push(best.b)
      stext(svg, c.label, best.x, best.y, { anchor: best.anchor, size: 12, cls: 'fg-tp', weight: 600 })
    })
    if (s.ea) {
      el('line', { x1: r1(X(s.ea.at)), y1: y0 + 14, x2: r1(X(s.ea.at)), y2: y1, class: 'fg-inkline fg-dash' }, svg)
      stext(svg, s.ea.label || 'E<sub>a</sub>', X(s.ea.at), y0 + 9, { anchor: 'middle', size: 12, cls: 'fg-tp', weight: 600 })
    }
    return wrap(s, svg, W)
  }

  R.pewell = function (s, o) {
    var W = PH || (o.compact ? 300 : 520), H = o.compact ? 215 : 320, K = 2.6
    var D = Math.max.apply(null, s.curves.map(function (c) { return c.depth })), rmax = Math.max.apply(null, s.curves.map(function (c) { return c.r0 }))
    function V(r, c) { var q = 1 - Math.exp(-K * (r - c.r0) / c.r0); return c.depth * (q * q - 1) }
    var xt = s.showValues ? niceTicks(0, rmax * 2.5, 5) : [], yt = s.showValues ? niceTicks(-D, 0, 5) : [0]
    var xhi = s.showValues ? xt[xt.length - 1] : rmax * 2.6, ylo = Math.min(-D * 1.2, yt[0]), yhi = D * 0.34
    var ylab = tickLabels(yt)
    var svg = svgRoot(W, H), ml = 36 + Math.max.apply(null, ylab.map(function (l) { return tw(l, 11) })), mr = 16, mb = s.showValues ? 46 : 30, mt = 12
    var x0 = ml, x1 = W - mr, y0 = mt, y1 = H - mb, bx1 = null
    var xName = s.xLabel || (s.showValues ? 'Internuclear distance (pm)' : 'Internuclear distance'), yName = s.yLabel || (s.showValues ? 'Potential energy (kJ/mol)' : 'Potential energy')
    if (PH) { bx1 = phoneBox(8, plotHeight() + 16, xName, yName, xt.map(String), ylab); x0 = bx1.x0; x1 = bx1.x1; y0 = 8; y1 = bx1.y1; H = bx1.H; resize(svg, H) }
    function X(v) { return x0 + v / xhi * (x1 - x0) }
    function Y(v) { return y1 - (v - ylo) / (yhi - ylo) * (y1 - y0) }
    frame(svg, { x0: x0, x1: x1, y0: y0, y1: y1, H: H, grid: !!s.showValues,
      xT: xt.map(function (t) { return { p: X(t), label: String(t) } }), yT: yt.map(function (t, i) { return { p: Y(t), label: ylab[i] } }),
      xTitle: xName, yTitle: yName, box: bx1 })
    el('line', { x1: x0, y1: r1(Y(0)), x2: x1, y2: r1(Y(0)), class: 'fg-axis' }, svg)
    var id = 'fgc' + (++uid), cp = el('clipPath', { id: id }, el('defs', null, svg))
    el('rect', { x: x0, y: y0, width: x1 - x0, height: y1 - y0 }, cp)
    var plot = el('g', { 'clip-path': 'url(#' + id + ')' }, svg), wells = []
    s.curves.forEach(function (c, i) {
      var P = [], N = 220, k, start = c.r0 * 0.45
      for (k = 0; k <= N; k++) { var r = start + (xhi - start) * k / N, v = V(r, c); if (v <= yhi * 1.6) P.push([X(r), Y(v)]) }
      el('path', { d: linePath(P), class: 'fg-line fg-s' + (i % 6 + 1) }, plot)
      if (PH) wells.push(P.filter(function (q) { return q[1] >= y0 }))
    })
    if (PH) {
      var room = newRoom(x0 + 3, W - 2, y0, y1 - 3), axis = []
      for (var xx = x0; xx < x1; xx += 4) axis.push([xx, Y(0)])
      room.pts = wells.concat([axis])
      s.curves.forEach(function (c, i) {
        var at = [1, 1.12, 1.25, 1.4, 0.9].map(function (t, rank) { return [X(c.r0 * t), Y(V(c.r0 * t, c)), rank * 2] })
        placeLabel(svg, room, c.label, at, { bold: true, dir: 90, near: 5, turn: 0.8, own: { mine: wells[i], others: wells.filter(function (q, j) { return j !== i }) } })
      })
      return wrap(s, svg, W)
    }
    s.curves.forEach(function (c, i) {
      var below = Y(-c.depth) + 16 < y1 - 2
      stext(svg, c.label, X(c.r0) + (below ? 0 : 10), below ? Y(-c.depth) + 16 : Y(-c.depth) - 4, { anchor: below ? 'middle' : 'start', size: 12, cls: 'fg-tp', weight: 600 })
    })
    return wrap(s, svg, W)
  }

  // ---- particulate diagrams ----
  function hash(str) { var h = 2166136261; for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) } return h >>> 0 }
  function rng(seed) { var a = seed >>> 0; return function () { a = (a + 0x6D2B79F5) >>> 0; var t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }
  /** Phone: the smallest circle that holds a particle's label at a readable size. */
  function labelW(a) { return a && a.label ? tw(a.label, 10.5, true) / 2 : 0 }
  function labelR(a) { return a && a.label ? Math.hypot(labelW(a) + 0.6, 4.2) : 0 }
  function molGeom(it, atoms, R0) {
    function rad(k) { var r = R0 * ((atoms[k] && atoms[k].size) || 1); return PH ? Math.max(r, labelR(atoms[k])) : r }
    var mol = it.mol, pts = [{ k: mol[0], x: 0, y: 0, r: rad(mol[0]) }], n = mol.length - 1, angs = []
    if (n === 1) angs = [0]
    else if (n === 2) angs = it.shape === 'linear' ? [0, 180] : [-52, 52]
    else if (n === 3) angs = it.shape === 'linear' ? [0, 180, 90] : [90, 210, 330]
    else if (n === 4) angs = [45, 135, 225, 315]
    for (var i = 0; i < n; i++) { var r = rad(mol[i + 1]), d = (pts[0].r + r) * 0.9, a = angs[i] * Math.PI / 180; if (PH) d = Math.min(pts[0].r + r, Math.max(d, pts[0].r + labelW(atoms[mol[i + 1]]) + 0.5)); pts.push({ k: mol[i + 1], x: d * Math.cos(a), y: d * Math.sin(a), r: r }) }
    var cx = 0, cy = 0
    pts.forEach(function (p) { cx += p.x; cy += p.y }); cx /= pts.length; cy /= pts.length
    var br = 0
    pts.forEach(function (p) { p.x -= cx; p.y -= cy; br = Math.max(br, Math.hypot(p.x, p.y) + p.r) })
    return { pts: pts, br: br }
  }
  function drawAtom(parent, atoms, k, x, y, r) {
    var a = atoms[k] || {}, tone = a.tone || (Object.keys(atoms).indexOf(k) % 6 + 1)
    el('circle', { cx: r1(x), cy: r1(y), r: r1(r), class: 'fg-atom fg-f' + tone }, parent)
    if (PH) {
      if (!a.label) return
      var big = Math.max(10.5, Math.min(13, r * 1.1))
      while (big > 10.5 && tw(a.label, big, true) > 1.8 * r) big -= 0.5
      stext(parent, a.label, x, y + big * 0.36, { anchor: 'middle', size: big, cls: 'fg-on fg-on' + tone, weight: 600 })
    } else if (a.label) { var len = Rich.plain(a.label).length, fs = Math.max(7, Math.min(12, r * (len > 2 ? 0.78 : len > 1 ? 0.95 : 1.15))); stext(parent, a.label, x, y + fs * 0.36, { anchor: 'middle', size: r1(fs), cls: 'fg-on fg-on' + tone, weight: 600 }) }
  }
  function drawMol(parent, atoms, geom, x, y, rot) {
    var c = Math.cos(rot), sn = Math.sin(rot), order = geom.pts.slice(1).concat([geom.pts[0]])
    order.forEach(function (p) { drawAtom(parent, atoms, p.k, x + p.x * c - p.y * sn, y + p.x * sn + p.y * c, p.r) })
  }
  /** "speed" 1–3: an arrow on every particle, longer for faster motion, pointing where there is most room. */
  function speedArrows(grp, b, placed, rand, bx, by, BW, BH) {
    var drawn = [] // points along the arrows drawn so far, so that arrows do not cross
    if (b.speed) placed.forEach(function (p, pi) {
      var len = 5 + 8 * b.speed, best = null, start = rand() * Math.PI * 2
      for (var t = 0; t < 24; t++) {
        var a = start + t * Math.PI / 12, x1 = p.x + (p.br + len) * Math.cos(a), y1 = p.y + (p.br + len) * Math.sin(a)
        if (x1 < bx + 4 || x1 > bx + BW - 4 || y1 < by + 4 || y1 > by + BH - 4) continue
        var room = 99
        placed.forEach(function (q, qi) {
          if (qi === pi) return
          for (var f = 0; f <= 1; f += 0.25) room = Math.min(room, Math.hypot(q.x - p.x - (p.br + len * f) * Math.cos(a), q.y - p.y - (p.br + len * f) * Math.sin(a)) - q.br)
        })
        drawn.forEach(function (q) { for (var f = 0; f <= 1; f += 0.25) room = Math.min(room, Math.hypot(q[0] - p.x - (p.br + len * f) * Math.cos(a), q[1] - p.y - (p.br + len * f) * Math.sin(a)) - 2) })
        if (!best || room > best.room) best = { a: a, room: room }
        if (room > 4) break
      }
      if (!best) return
      var c = Math.cos(best.a), sn = Math.sin(best.a), x0 = p.x + (p.br + 1.5) * c, y0 = p.y + (p.br + 1.5) * sn, xe = p.x + (p.br + len) * c, ye = p.y + (p.br + len) * sn
      for (var g1 = 0; g1 <= 1; g1 += 0.2) drawn.push([x0 + (xe - x0) * g1, y0 + (ye - y0) * g1])
      el('path', { d: 'M' + r1(x0) + ' ' + r1(y0) + 'L' + r1(xe) + ' ' + r1(ye) + 'M' + r1(xe - 4 * c + 3 * sn) + ' ' + r1(ye - 4 * sn - 3 * c) + 'L' + r1(xe) + ' ' + r1(ye) + 'L' + r1(xe - 4 * c - 3 * sn) + ' ' + r1(ye - 4 * sn + 3 * c), class: 'fg-inkline' }, grp)
    })
  }
  /** The order in which the particles of a solid or liquid box fill its rows of cols: kinds alternating in a solid, mixed in a liquid. */
  function rowOrder(b, list, rand, geom, cols) {
    var order = list.slice()
    if (b.layout === 'solid' && b.items.length > 1) { order = []; var qs = b.items.map(function (it) { var gm = geom(it), a = []; for (var k = 0; k < it.n; k++) a.push(gm); return a }), any = true; while (any) { any = false; qs.forEach(function (q) { if (q.length) { order.push(q.pop()); any = true } }) } }
    else if (b.layout === 'liquid') for (var z = order.length - 1; z > 0; z--) { var j = Math.floor(rand() * (z + 1)), tmp = order[z]; order[z] = order[j]; order[j] = tmp }
    // a 1:1 solid in rows of an even length: a row starts with the other kind when it would put ions above their own kind (a short top row is centred)
    if (b.layout === 'solid' && b.items.length === 2 && b.items[0].n === b.items[1].n && cols % 2 === 0) order = order.map(function (gm, i) {
      var row = Math.floor(i / cols), left = Math.min(cols, order.length - row * cols)
      return (row + (cols - left) / 2) % 2 ? order[i % 2 ? i - 1 : i + 1] : gm
    })
    return order
  }
  /** Phone: boxes share the width of the card, and go on more rows when they would get too small. Three boxes stand side by side or one
      under the other, never 2 + 1, so that "the middle box" stays true; four go 2 × 2. Every box of a figure has the same height. */
  function phoneParticles(s) {
    var n = s.boxes.length, gap = 12, most = 0, plan = null, kinds = {}, need = 0
    s.boxes.forEach(function (b) { most = Math.max(most, b.items.reduce(function (t, it) { it.mol.forEach(function (k) { kinds[k] = (s.atoms[k] && s.atoms[k].size) || 1 }); return t + it.n * it.mol.length }, 0)) })
    // sizes can be what the picture is about (an ion and its atom): all particles grow together until the tightest label fits
    kinds = Object.keys(kinds).map(function (k) { var q = { size: kinds[k], r: labelR(s.atoms[k]) }; need = Math.max(need, q.r / q.size); return q })
    var base = most > 55 ? 7 : most > 36 ? 8.5 : most > 20 ? 10 : 11.5, R0
    /** True when at this scale the particles that are only as big as their labels still look smaller than the bigger ones. */
    function trueSizes() { function r(q) { return Math.max(q.r, q.size * R0) } return kinds.every(function (a) { return kinds.every(function (b) { return a.size >= b.size * 0.97 || r(a) < r(b) * 0.985 }) }) }
    function geom(it) { return molGeom(it, s.atoms, R0) }
    function contents(b) { var L = []; b.items.forEach(function (it) { var gm = geom(it); for (var k = 0; k < it.n; k++) L.push(gm) }); return L }
    /** Where each particle of a box goes, or null when it is too crowded at this height. */
    function arrange(b, bi, BW, BH) {
      var rand = rng(hash(JSON.stringify(b) + bi)), list = contents(b), pad = 7, head = b.layout === 'solution' ? BH * 0.13 : 0, out = []
      if (b.layout === 'gas' || b.layout === 'solution') {
        list.sort(function (a, c) { return c.br - a.br })
        for (var i = 0; i < list.length; i++) {
          var gm = list[i], space = 6, ok = false, x, y
          if (2 * gm.br > Math.min(BW, BH - head) - 2 * pad) return null
          for (var round = 0; round < 5 && !ok; round++, space *= 0.6) for (var t = 0; t < 260 && !ok; t++) {
            x = pad + gm.br + rand() * (BW - 2 * pad - 2 * gm.br); y = head + pad + gm.br + rand() * (BH - head - 2 * pad - 2 * gm.br)
            ok = out.every(function (p) { return Math.hypot(p.x - x, p.y - y) >= p.gm.br + gm.br + space })
          }
          if (!ok) return null
          out.push({ gm: gm, x: x, y: y, br: gm.br, rot: rand() * Math.PI * 2 })
        }
        return { at: out, rand: rand }
      }
      var brm = Math.max.apply(null, list.map(function (gm) { return gm.br })), cell = 2 * brm + (b.layout === 'liquid' ? 3.5 : 0.6)
      var cols = Math.floor((Math.min(BW, 210) - 2 * pad) / cell), rows = Math.ceil(list.length / cols) // as many to a row as in the normal box: one long row does not look like a solid
      if (cols < 1 || rows * cell > (BH - pad) * (b.layout === 'liquid' ? 0.8 : 0.9)) return null
      rowOrder(b, list, rand, geom, cols).forEach(function (gm, k) {
        var row = Math.floor(k / cols), inRow = row === rows - 1 ? list.length - row * cols : cols, x = (BW - inRow * cell) / 2 + cell / 2 + (k % cols) * cell, y = BH - pad - brm - row * cell
        if (b.layout === 'liquid') { x += (rand() - 0.5) * 3; y += (rand() - 0.5) * 3 }
        out.push({ gm: gm, x: x, y: y, br: gm.br, rot: b.layout === 'liquid' ? rand() * Math.PI * 2 : 0 })
      })
      return { at: out, rand: rand }
    }
    function attempt(per) {
      var rows = [], FW = per === 1 ? (n === 1 ? 230 : 320) : 1e9, i, BH
      for (i = 0; i < n; i += per) rows.push(s.boxes.slice(i, i + per))
      rows.forEach(function (r) { FW = Math.min(FW, (PH - 3 - gap * (r.length - 1)) / r.reduce(function (t, b) { return t + (b.size || 1) }, 0)) })
      var W = 0, titles = s.boxes.map(function (b) { return b.title ? fitted(b.title, FW * (b.size || 1) + (per > 1 ? gap - 5 : PH), TX, true) : null })
      if (per > 1 && s.boxes.some(function (b, k) { var w = FW * (b.size || 1); return w < (per > 2 && !b.size ? 98 : 62) || titles[k] && (titles[k].w > w + gap - 4 || titles[k].lines.length > 3) })) return null
      var low = n === 1 ? 150 : per === 1 ? 104 : Math.max(118, Math.min(150, FW * 0.86)), high = per === 1 ? 460 : per === 2 ? 215 : 165, boxes
      for (BH = low; BH <= high; BH += 9) {
        boxes = s.boxes.map(function (b, k) { return arrange(b, k, FW * (b.size || 1), BH) })
        if (boxes.every(Boolean)) break
      }
      if (BH > high) return null
      return { rows: rows, FW: FW, BH: BH, boxes: boxes, titles: titles }
    }
    for (var per = n; per >= 1 && !plan; per--) if (per !== 3 || n === 3) if (per !== 2 || n !== 3) [1, 1.12, 1.25].forEach(function (give) {
      R0 = Math.max(base, need / give)
      if (!plan && trueSizes()) plan = attempt(per)
    })
    if (!plan) throw new Error('no room for the particles')
    var y = 1, k = 0, W = 0, svg = svgRoot(PH, 10)
    plan.rows.forEach(function (row, ri) {
      var lines = Math.max.apply(null, row.map(function (b, i) { return plan.titles[k + i] ? plan.titles[k + i].lines.length : 0 })), left = 1.5, by = y + (lines ? lines * LH + 4 : 1)
      row.forEach(function (b) {
        var BW = plan.FW * (b.size || 1), BH = plan.BH, bx = left, t = plan.titles[k], got = plan.boxes[k]
        // a title wider than its box starts at the box's left edge when it would leave the figure
        if (t) t.lines.forEach(function (l, i) { stext(svg, l, Math.max(bx + BW / 2, t.w / 2 + 1), by - 6 - (t.lines.length - 1 - i) * LH, { anchor: 'middle', size: TX, cls: 'fg-tp', weight: 600 }) })
        el('rect', { x: r1(bx), y: r1(by), width: r1(BW), height: BH, rx: 6, class: 'fg-box' }, svg)
        if (b.layout === 'solution') el('path', { d: 'M' + r1(bx) + ' ' + r1(by + BH * 0.13) + 'h' + r1(BW) + 'V' + r1(by + BH - 6) + 'q0 6 -6 6h' + r1(12 - BW) + 'q-6 0 -6 -6Z', class: 'fg-liquid' }, svg)
        var grp = el('g', null, svg)
        got.at.forEach(function (q) { q.x += bx; q.y += by; drawMol(grp, s.atoms, q.gm, q.x, q.y, q.rot) })
        if (b.speed && (b.layout === 'gas' || b.layout === 'solution')) speedArrows(grp, b, got.at, got.rand, bx, by, BW, BH)
        W = Math.max(W, bx + BW + 1.5, t ? Math.max(bx + BW / 2, t.w / 2 + 1) + t.w / 2 + 1 : 0)
        left += BW + gap; k++
      })
      y = by + plan.BH + (ri < plan.rows.length - 1 ? 12 : 2)
    })
    svg.setAttribute('viewBox', '0 0 ' + r1(W) + ' ' + r1(y))
    return wrap(s, svg, W)
  }
  R.particles = function (s, o) {
    if (PH) return phoneParticles(s)
    var BW = o.compact ? 168 : 196, BH = o.compact ? 140 : 164, gap = 16, n = s.boxes.length, hasTitle = s.boxes.some(function (b) { return b.title })
    var FW = BW // the width of a full-size box; a box with "size" (0.35–1) is that fraction of it, at the same height (a container that shrank)
    var top = hasTitle ? 22 : 4, W = s.boxes.reduce(function (t, b) { return t + FW * (b.size || 1) }, 0) + (n - 1) * gap + 4, H = BH + top + 4, svg = svgRoot(W, H), pad = 7, left = 2
    s.boxes.forEach(function (b, bi) {
      BW = FW * (b.size || 1)
      var bx = left, by = top, rand = rng(hash(JSON.stringify(b) + bi))
      left += BW + gap
      if (b.title) stext(svg, b.title, bx + BW / 2, 15, { anchor: 'middle', size: 12, cls: 'fg-tp', weight: 600 })
      el('rect', { x: bx, y: by, width: BW, height: BH, rx: 6, class: 'fg-box' }, svg)
      if (b.layout === 'solution') el('path', { d: 'M' + bx + ' ' + (by + BH * 0.13) + 'H' + (bx + BW) + 'V' + (by + BH - 6) + 'Q' + (bx + BW) + ' ' + (by + BH) + ' ' + (bx + BW - 6) + ' ' + (by + BH) + 'H' + (bx + 6) + 'Q' + bx + ' ' + (by + BH) + ' ' + bx + ' ' + (by + BH - 6) + 'Z', class: 'fg-liquid' }, svg)
      var count = b.items.reduce(function (t, it) { return t + it.n * it.mol.length }, 0)
      var R0 = count > 55 ? 7 : count > 36 ? 8.5 : count > 20 ? 10 : 11.5
      var list = []
      b.items.forEach(function (it) { var gm = molGeom(it, s.atoms, R0); for (var k = 0; k < it.n; k++) list.push(gm) })
      var grp = el('g', null, svg), placed = []
      if (b.layout === 'gas' || b.layout === 'solution') {
        var ry0 = by + pad + (b.layout === 'solution' ? BH * 0.13 : 0), rx0 = bx + pad, rw = BW - 2 * pad, rh = by + BH - pad - ry0
        list.slice().sort(function (a, c) { return c.br - a.br }).forEach(function (gm) {
          var gapNow = 5, ok = false, x, y
          for (var round = 0; round < 6 && !ok; round++, gapNow *= 0.55) for (var t = 0; t < 260 && !ok; t++) {
            x = rx0 + gm.br + rand() * Math.max(1, rw - 2 * gm.br); y = ry0 + gm.br + rand() * Math.max(1, rh - 2 * gm.br)
            ok = placed.every(function (p) { return Math.hypot(p.x - x, p.y - y) >= p.br + gm.br + gapNow })
          }
          placed.push({ x: x, y: y, br: gm.br })
          drawMol(grp, s.atoms, gm, x, y, rand() * Math.PI * 2)
        })
        speedArrows(grp, b, placed, rand, bx, by, BW, BH)
      } else {
        var brm = Math.max.apply(null, list.map(function (gm) { return gm.br })), cell = 2 * brm + (b.layout === 'liquid' ? 3.5 : 0.6)
        var cols = Math.max(1, Math.floor((BW - 2 * pad) / cell)), order = rowOrder(b, list, rand, function (it) { return molGeom(it, s.atoms, R0) }, cols)
        var rowsN = Math.ceil(order.length / cols)
        order.forEach(function (gm, idx) {
          var row = Math.floor(idx / cols), col = idx % cols, inRow = row === rowsN - 1 ? order.length - row * cols : cols
          var xoff = bx + (BW - inRow * cell) / 2 + cell / 2, x = xoff + col * cell, y = by + BH - pad - brm - row * cell
          if (b.layout === 'liquid') { x += (rand() - 0.5) * 3; y += (rand() - 0.5) * 3 }
          drawMol(grp, s.atoms, gm, x, y, b.layout === 'liquid' ? rand() * Math.PI * 2 : 0)
        })
      }
    })
    return wrap(s, svg, W)
  }
  R.lattice = function (s, o) {
    var R0 = o.compact && !PH ? 12 : 15, rows = s.rows.map(function (r) { return r.trim().split(/\s+/) }), used = {}
    rows.forEach(function (r) { r.forEach(function (k) { if (k !== '.') used[k] = 1 }) })
    var sizes = Object.keys(used).map(function (k) { return (s.atoms[k] && s.atoms[k].size) || 1 })
    if (PH) { // atoms large enough for their labels, as far as the row fits the card
      Object.keys(s.atoms).forEach(function (k) { if (used[k] || (s.interstitial || []).some(function (q) { return q.a === k })) R0 = Math.max(R0, labelR(s.atoms[k]) / (s.atoms[k].size || (used[k] ? 1 : 0.45))) })
      var big = Math.max.apply(null, sizes), across = (rows[0].length - 1 + (s.offset ? 0.5 : 0)) * (big + Math.min.apply(null, sizes)) + 2 * big
      R0 = Math.min(R0, (PH - 8) / across)
      // atoms placed between or beyond the rows can reach past the grid: they need room too
      var over = [0, 0, 0, 0], u = big + Math.min.apply(null, sizes)
      ;(s.interstitial || []).forEach(function (q) { var z = (s.atoms[q.a] && s.atoms[q.a].size) || 0.45; over = [Math.max(over[0], z - big - q.c * u), Math.max(over[1], (q.c - rows[0].length + 1) * u + z - big - (s.offset ? u / 2 : 0)), Math.max(over[2], z - big - q.r * u), Math.max(over[3], (q.r - rows.length + 1) * u + z - big)] })
      R0 = Math.min(R0, (PH - 8) / (across + over[0] + over[1]))
      over = over.map(function (v) { return Math.ceil(v * R0) })
    }
    var sp = R0 * (Math.max.apply(null, sizes) + Math.min.apply(null, sizes)), rs = s.offset ? sp * 0.866 : sp, m = R0 * Math.max.apply(null, sizes) + 4
    var cols = rows[0].length, W = (cols - 1) * sp + 2 * m + (s.offset ? sp / 2 : 0), H = (rows.length - 1) * rs + 2 * m, svg = svgRoot(W, H)
    function px(r, c) { return [m + c * sp + (s.offset && Math.round(r) % 2 === 1 ? sp / 2 : 0), m + r * rs] }
    rows.forEach(function (r, ri) { r.forEach(function (k, ci) { if (k === '.') return; var p = px(ri, ci); drawAtom(svg, s.atoms, k, p[0], p[1], R0 * ((s.atoms[k] && s.atoms[k].size) || 1)) }) })
    ;(s.interstitial || []).forEach(function (q) { var x = m + q.c * sp, y = m + q.r * rs; drawAtom(svg, s.atoms, q.a, x, y, R0 * ((s.atoms[q.a] && s.atoms[q.a].size) || 0.45)) })
    if (!over) { // wide: an atom placed past the edge gets the room it needs, and any other picture keeps its size
      over = [0, 0, 0, 0]
      ;(s.interstitial || []).forEach(function (q) { var x = m + q.c * sp, y = m + q.r * rs, r = R0 * ((s.atoms[q.a] && s.atoms[q.a].size) || 0.45) + 1.5; over = [Math.max(over[0], r - x), Math.max(over[1], x + r - W), Math.max(over[2], r - y), Math.max(over[3], y + r - H)] })
      over = over.map(function (v) { return Math.ceil(v) })
      if (!over.some(Boolean)) over = null
    }
    if (over) { W += over[0] + over[1]; svg.setAttribute('viewBox', -over[0] + ' ' + -over[2] + ' ' + r1(W) + ' ' + r1(H + over[2] + over[3])) }
    return wrap(s, svg, W)
  }

  // ---- Lewis diagrams ----
  function lonePairAngles(bondAngles, k) {
    if (!k) return []
    if (!bondAngles.length) { var out = []; for (var i = 0; i < k; i++) out.push(90 - i * 360 / Math.max(k, 4) * (k <= 4 ? 1 : 4 / k)); return out }
    var a = bondAngles.slice().sort(function (x, y) { return x - y }), gaps = a.map(function (v, i) { var nx = a[(i + 1) % a.length]; return { start: v, size: ((nx - v) % 360 + 360) % 360 || 360, c: 0 } })
    for (var j = 0; j < k; j++) { gaps.sort(function (x, y) { return y.size / (y.c + 1) - x.size / (x.c + 1) }); gaps[0].c++ }
    var res = []
    gaps.forEach(function (gp) { for (var q = 1; q <= gp.c; q++) res.push(gp.start + gp.size * q / (gp.c + 1)) })
    return res
  }
  /** Phone: the double-headed arrow between a resonance structure and the one before it: to its left, or above it when each has its own row. */
  function resonanceArrow(svg, b, gap) {
    var up = b.up, a, z, m, d = up ? 'V' : 'H'
    if (up) { a = b.y - 27; z = b.y - 3; m = b.ox + b.w / 2 } else { z = b.ox - (b.full - b.w) / 2 - 8; a = z - gap + 16; m = b.y + b.H / 2 }
    function pt(along, side) { return up ? r1(m + side) + ' ' + r1(along) : r1(along) + ' ' + r1(m + side) }
    el('path', { d: 'M' + pt(a, 0) + d + r1(z) + 'M' + pt(a + 6, -4.5) + 'L' + pt(a, 0) + 'L' + pt(a + 6, 4.5) + 'M' + pt(z - 6, -4.5) + 'L' + pt(z, 0) + 'L' + pt(z - 6, 4.5), class: 'fg-inkline' }, svg)
  }
  R.lewis = function (s, o) {
    var U = o.compact ? 38 : 46, pad = 30, gap = s.resonance ? 52 : 34, boxes = [], H = 0, W = 0
    function mark(st) { return !st.bracket ? 0 : PH ? Math.max(14, tw(st.bracket, 12.5, true) + 6) : 14 } // room for the charge outside the bracket
    if (PH) { // one structure must fit the card: shorter bonds first
      gap = s.resonance ? 44 : 14; U = 44
      s.structures.forEach(function (st) { var xs = st.atoms.map(function (a) { return a.x }), span = Math.max.apply(null, xs) - Math.min.apply(null, xs); if (span) U = Math.min(U, (PH - 2 * pad - (st.bracket ? 32 : 0) - mark(st)) / span) })
    }
    s.structures.forEach(function (st) {
      var xs = st.atoms.map(function (a) { return a.x }), ys = st.atoms.map(function (a) { return a.y })
      var b = { st: st, minx: Math.min.apply(null, xs), maxy: Math.max.apply(null, ys), bx: st.bracket ? 16 : 0 }
      b.w = (Math.max.apply(null, xs) - b.minx) * U + 2 * pad + 2 * b.bx + mark(st)
      b.h = (b.maxy - Math.min.apply(null, ys)) * U + 2 * pad
      boxes.push(b); H = Math.max(H, b.h)
    })
    var labelH = s.structures.some(function (st) { return st.label }) ? 22 : 0
    boxes.forEach(function (b, i) { b.ox = W; W += b.w + (i < boxes.length - 1 ? gap : 0) })
    if (PH) { // structures flow onto as many rows as they need, each with its own height
      var line = [], lines = [line], x = 0, y = 0
      W = 0
      boxes.forEach(function (b) {
        b.lab = b.st.label ? fitted(b.st.label, Math.max(b.w, Math.min(PH - 4, b.w + gap)), TX) : null
        if (b.lab && b.lab.lines.length > 2) b.lab = fitted(b.st.label, Math.min(PH - 4, Math.max(b.w, 200)), TX)
        b.full = Math.max(b.w, b.lab ? b.lab.w + 4 : 0)
        if (line.length && x + b.full > PH) { line = []; lines.push(line); x = 0 }
        b.lead = x; line.push(b); x += b.full + gap
      })
      // four structures that do not fit on one row stand two and two
      if (lines.length > 1 && boxes.length === 4 && lines[0].length === 3 && boxes[2].full + gap + boxes[3].full <= PH) { boxes[2].lead = 0; boxes[3].lead = boxes[2].full + gap; lines = [boxes.slice(0, 2), boxes.slice(2)] }
      lines.forEach(function (l, li) {
        var h = Math.max.apply(null, l.map(function (b) { return b.h })), lh = Math.max.apply(null, l.map(function (b) { return b.lab ? b.lab.lines.length * LH + 5 : 0 })), indent = s.resonance && li && lines.some(function (q) { return q.length > 1 }) ? gap : 0
        if (s.resonance && li && !indent) y += 30
        l.forEach(function (b, i) { b.ox = b.lead + indent + (b.full - b.w) / 2; b.y = y; b.H = h; b.up = li > 0 && !indent; W = Math.max(W, b.lead + indent + b.full) })
        y += h + lh + (li < lines.length - 1 ? 6 : 0)
      })
      H = y; labelH = 0
      if (W > PH) W = PH
    }
    var svg = svgRoot(W, H + labelH)
    boxes.forEach(function (b, bi) {
      var st = b.st, oy = PH ? b.y + (b.H - b.h) / 2 : (H - b.h) / 2
      var P = st.atoms.map(function (a) { return [b.ox + b.bx + pad + (a.x - b.minx) * U, oy + pad + (b.maxy - a.y) * U] })
      var bondAng = st.atoms.map(function () { return [] })
      function half(a) { return a.el.length > 1 ? 13 : a.el === 'H' ? 8.5 : 10 }
      st.bonds.forEach(function (bd) {
        var A = P[bd[0]], B = P[bd[1]], dx = B[0] - A[0], dy = B[1] - A[1], L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L, nx = -uy, ny = ux
        var ta = half(st.atoms[bd[0]]), tb = half(st.atoms[bd[1]]), offs = bd[2] === 1 ? [0] : bd[2] === 2 ? [-2.7, 2.7] : [-4.8, 0, 4.8]
        offs.forEach(function (f) { el('line', { x1: r1(A[0] + ux * ta + nx * f), y1: r1(A[1] + uy * ta + ny * f), x2: r1(B[0] - ux * tb + nx * f), y2: r1(B[1] - uy * tb + ny * f), class: 'fg-bond' }, svg) })
        bondAng[bd[0]].push(Math.atan2(-dy, dx) * 180 / Math.PI); bondAng[bd[1]].push(Math.atan2(dy, -dx) * 180 / Math.PI)
      })
      st.atoms.forEach(function (a, i) {
        var x = P[i][0], y = P[i][1]
        stext(svg, a.el, x, y + 5.6, { anchor: 'middle', size: 16, cls: 'fg-tp', weight: 600 })
        var k = (a.lp || 0) + (a.dots || 0), angs = lonePairAngles(bondAng[i], k), d = half(a) + 4.5
        angs.forEach(function (ang, j) {
          var t = ang * Math.PI / 180, cx = x + Math.cos(t) * d, cy = y - Math.sin(t) * d, tx = Math.sin(t), ty = Math.cos(t)
          if (j < (a.lp || 0)) { el('circle', { cx: r1(cx + tx * 3.1), cy: r1(cy + ty * 3.1), r: 1.7, class: 'fg-ink' }, svg); el('circle', { cx: r1(cx - tx * 3.1), cy: r1(cy - ty * 3.1), r: 1.7, class: 'fg-ink' }, svg) }
          else el('circle', { cx: r1(cx), cy: r1(cy), r: 1.7, class: 'fg-ink' }, svg)
        })
        if (a.charge) {
          var norm = function (v) { return ((v % 360) + 360) % 360 }, bdA = bondAng[i].map(norm), lpA = angs.map(norm)
          var occ = bdA.concat(lpA).sort(function (p, q) { return p - q }), cands = [], best = 45, bs = -1e9
          var away = function (c, arr) { return arr.length ? Math.min.apply(null, arr.map(function (v) { return Math.abs(((v - c) % 360 + 540) % 360 - 180) })) : 180 }
          if (!occ.length) cands = [45]
          else occ.forEach(function (a0, q) { var a1 = occ[(q + 1) % occ.length], gs = ((a1 - a0) % 360 + 360) % 360 || 360; cands.push(norm(a0 + gs / 2)) })
          cands.forEach(function (c) {
            var sc = Math.min(away(c, bdA), 90) * 2 + Math.min(away(c, lpA), 60) + (Math.sin(c * Math.PI / 180) > 0.05 ? 6 : 0) + (Math.cos(c * Math.PI / 180) > 0.05 ? 3 : 0)
            if (sc > bs + 1e-6) { bs = sc; best = c }
          })
          var rr = half(a) + (away(best, lpA) < 62 ? 13.5 : 7.5), tc = best * Math.PI / 180
          stext(svg, a.charge, x + Math.cos(tc) * rr, y - Math.sin(tc) * rr + 4, { anchor: 'middle', size: 11.5, cls: 'fg-tp', weight: 600 })
        }
      })
      if (st.bracket) {
        var L0 = b.ox + 4, Rt = b.ox + b.w - 4 - mark(st), T = oy + 5, B0 = oy + b.h - 5
        el('path', { d: 'M' + (L0 + 7) + ' ' + T + 'H' + L0 + 'V' + B0 + 'H' + (L0 + 7) + 'M' + (Rt - 7) + ' ' + T + 'H' + Rt + 'V' + B0 + 'H' + (Rt - 7), class: 'fg-inkline' }, svg)
        stext(svg, st.bracket, Rt + 4, T + 8, { size: 12.5, cls: 'fg-tp', weight: 600 })
      }
      if (PH) {
        if (b.lab) b.lab.lines.forEach(function (l, i) { stext(svg, l, b.ox + b.w / 2, b.y + b.H + 12 + i * LH, { anchor: 'middle', size: TX, cls: 'fg-t' }) })
        if (s.resonance && bi) resonanceArrow(svg, b, gap)
        return
      }
      if (st.label) stext(svg, st.label, b.ox + b.w / 2, H + 15, { anchor: 'middle', size: 12, cls: 'fg-t' })
      if (s.resonance && bi < boxes.length - 1) {
        var ax = b.ox + b.w + 10, bx2 = ax + gap - 20, ay = H / 2
        el('path', { d: 'M' + ax + ' ' + ay + 'H' + bx2 + 'M' + (ax + 6) + ' ' + (ay - 4.5) + 'L' + ax + ' ' + ay + 'L' + (ax + 6) + ' ' + (ay + 4.5) + 'M' + (bx2 - 6) + ' ' + (ay - 4.5) + 'L' + bx2 + ' ' + ay + 'L' + (bx2 - 6) + ' ' + (ay + 4.5), class: 'fg-inkline' }, svg)
      }
    })
    return wrap(s, svg, W)
  }

  R.chromatogram = function (s, o) {
    var sc = Math.min(o.compact ? 20 : 26, (o.compact ? 170 : 230) / s.frontCm), laneW = 56, n = s.lanes.length, ruler = s.ruler !== false
    var px0 = ruler ? 44 : 10, pw = n * laneW + 16, top = 10, frontY = top + 18, originY = frontY + s.frontCm * sc, bottom = originY + 24
    var front = ['solvent front'], names = null, fs = PH ? 11.5 : 10.5
    if (PH) { // narrower lanes, "solvent front" on two lines beside its line, lane names on as many lines as they need
      front = ['solvent', 'front']; laneW = Math.min(64, (PH - px0 - 16 - 54) / n); pw = n * laneW + 16
      names = s.lanes.map(function (l) { return fitted(l.label, laneW - 3, TK) })
    }
    var W = px0 + pw + (PH ? 54 : 92), H = bottom + 26 + (PH ? Math.max.apply(null, names.map(function (q) { return q.h })) : 0), svg = svgRoot(W, H)
    el('rect', { x: px0, y: top, width: pw, height: bottom - top, rx: 3, class: 'fg-plate' }, svg)
    el('line', { x1: px0, y1: r1(frontY), x2: px0 + pw, y2: r1(frontY), class: 'fg-inkline fg-dash' }, svg)
    el('line', { x1: px0, y1: r1(originY), x2: px0 + pw, y2: r1(originY), class: 'fg-axis' }, svg)
    front.forEach(function (t, i) { stext(svg, t, px0 + pw + 8, frontY + 4 + i * 14, { size: 11.5, cls: 'fg-t' }) })
    stext(svg, 'origin', px0 + pw + 8, originY + 4, { size: 11.5, cls: 'fg-t' })
    if (ruler) {
      var rx = px0 - 10, every = s.frontCm > 12 ? 2 : 1
      el('line', { x1: rx, y1: r1(originY), x2: rx, y2: r1(frontY - 2), class: 'fg-axis' }, svg)
      for (var c = 0; c <= s.frontCm + 1e-9; c += 0.5) {
        var y = originY - c * sc, major = Math.abs(c - Math.round(c)) < 1e-9
        el('line', { x1: rx - (major ? 7 : 4), y1: r1(y), x2: rx, y2: r1(y), class: 'fg-axis' }, svg)
        if (major && Math.round(c) % every === 0) stext(svg, String(Math.round(c)), rx - 10, y + 4, { anchor: 'end', size: fs, cls: 'fg-t fg-num' })
      }
      stext(svg, 'cm', rx - 10, frontY - 8, { anchor: 'end', size: fs, cls: 'fg-t' })
    }
    s.lanes.forEach(function (l, i) {
      var cx = px0 + 8 + laneW * (i + 0.5)
      el('line', { x1: r1(cx - 5), y1: r1(originY), x2: r1(cx + 5), y2: r1(originY), class: 'fg-inkline' }, svg)
      l.spotsCm.forEach(function (d) { el('ellipse', { cx: r1(cx), cy: r1(originY - d * sc), rx: 9, ry: 6.2, class: 'fg-spot' }, svg) })
      if (PH) names[i].lines.forEach(function (t, k) { stext(svg, t, cx, bottom + 16 + k * 14, { anchor: 'middle', size: TK, cls: 'fg-tp' }) })
      else stext(svg, l.label, cx, bottom + 16, { anchor: 'middle', size: l.label.length > 8 ? 10 : 11.5, cls: 'fg-tp' })
    })
    return wrap(s, svg, W)
  }

  function orbitalArrow(svg, B, x, y, up) {
    var a = y + 5, b = y + B - 5, tip = up ? a : b, back = up ? a + 5.5 : b - 5.5
    el('path', { d: 'M' + r1(x) + ' ' + (up ? b : a) + 'V' + tip + 'M' + r1(x - 3.3) + ' ' + back + 'L' + r1(x) + ' ' + tip + 'L' + r1(x + 3.3) + ' ' + back, class: 'fg-inkline' }, svg)
  }
  /** Phone: long rows go on a second line at the start of a shell; the label stands above its row when there is no room beside it. */
  function phoneOrbitals(s, arrow) {
    var B = 27, gp = 11, lab = Math.max.apply(null, s.rows.map(function (r) { return r.label ? tw(r.label, TX, true) : 0 })), wide, side, W = 0, y = 4, svg = svgRoot(PH, 10)
    function width(subs) { return subs.reduce(function (t, q) { return t + q.boxes.length * B + gp }, -gp) }
    wide = Math.max.apply(null, s.rows.map(function (r) { return width(r.subshells) }))
    if (wide > PH - 2 && wide * 24 / 27 <= PH - 2) { B = 24; gp = 9; wide = Math.max.apply(null, s.rows.map(function (r) { return width(r.subshells) })) }
    side = lab && lab + 12 + wide <= PH - 2
    s.rows.forEach(function (r, ri) {
      var lines = [[]], x0 = side ? lab + 12 : 1.5
      if (r.label && !side) { var t = fitted(r.label, PH - 4, TX, true); t.lines.forEach(function (l) { stext(svg, l, 1, y + 10, { size: TX, cls: 'fg-tp', weight: 600 }); y += LH }); W = Math.max(W, t.w + 2); y += 4 }
      r.subshells.forEach(function (q, i) {
        var line = lines[lines.length - 1], shell = r.subshells.slice(i).filter(function (z) { return z.name.charAt(0) === q.name.charAt(0) }), starts = !i || r.subshells[i - 1].name.charAt(0) !== q.name.charAt(0)
        if (line.length && (width(line.concat([q])) > PH - x0 - 2 || starts && width(line.concat(shell)) > PH - x0 - 2)) lines.push([q]); else line.push(q)
      })
      if (r.label && side) stext(svg, r.label, lab + 1, y + B / 2 + 4, { anchor: 'end', size: TX, cls: 'fg-tp', weight: 600 })
      lines.forEach(function (line) {
        var x = x0
        line.forEach(function (sub) {
          sub.boxes.forEach(function (bx, i) {
            var left = x + i * B, cx = left + B / 2
            el('rect', { x: r1(left), y: y, width: B, height: B, class: 'fg-obox' }, svg)
            if (bx === 'u' || bx === 'd') arrow(svg, B, cx, y, bx === 'u'); else if (bx) { arrow(svg, B, cx - 5, y, bx.charAt(0) === 'u'); arrow(svg, B, cx + 5, y, bx.charAt(1) === 'u') }
          })
          stext(svg, sub.name, x + sub.boxes.length * B / 2, y + B + 14, { anchor: 'middle', size: TX, cls: 'fg-t' })
          x += sub.boxes.length * B + gp
        })
        W = Math.max(W, x - gp + 1.5); y += B + 24
      })
      if (ri < s.rows.length - 1) y += 6
    })
    svg.setAttribute('viewBox', '0 0 ' + r1(W) + ' ' + r1(y - 2))
    return wrap(s, svg, W)
  }
  R.orbitals = function (s, o) {
    if (PH) return phoneOrbitals(s, orbitalArrow)
    var B = 28, gp = 14, lw = s.rows.some(function (r) { return r.label }) ? Math.max.apply(null, s.rows.map(function (r) { return tw(r.label || '', 12) })) + 14 : 4, rowH = 62
    var widths = s.rows.map(function (r) { return r.subshells.reduce(function (t, sub) { return t + sub.boxes.length * B + gp }, 0) })
    var W = lw + Math.max.apply(null, widths) + 4, H = s.rows.length * rowH, svg = svgRoot(W, H)
    function arrow(x, y, up) { orbitalArrow(svg, B, x, y, up) }
    s.rows.forEach(function (r, ri) {
      var y = ri * rowH + 8, x = lw
      if (r.label) stext(svg, r.label, lw - 10, y + B / 2 + 4, { anchor: 'end', size: 12, cls: 'fg-tp' })
      r.subshells.forEach(function (sub) {
        sub.boxes.forEach(function (bx, bi) {
          var x0 = x + bi * B, cx = x0 + B / 2
          el('rect', { x: r1(x0), y: y, width: B, height: B, class: 'fg-obox' }, svg)
          if (bx === 'u') arrow(cx, y, true); else if (bx === 'd') arrow(cx, y, false)
          else if (bx) { arrow(cx - 5.5, y, bx.charAt(0) === 'u'); arrow(cx + 5.5, y, bx.charAt(1) === 'u') }
        })
        stext(svg, sub.name, x + sub.boxes.length * B / 2, y + B + 16, { anchor: 'middle', size: 12, cls: 'fg-t' })
        x += sub.boxes.length * B + gp
      })
    })
    return wrap(s, svg, W)
  }

  // ---- electrochemical cells ----
  function escText(t) { return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;') }
  /** Splits label markup into lines no wider than maxW (estimated), keeping sub/sup/i/b on each piece. */
  function wrapLabel(src, maxW, size, bold) {
    var words = [[]], lines = [], line = ''
    Rich.tokens(src).forEach(function (k) {
      k.t.split(/(\s+)/).forEach(function (part) {
        if (!part) return
        if (/^\s+$/.test(part)) { if (words[words.length - 1].length) words.push([]); return }
        var m = escText(part)
        if (k.sub) m = '<sub>' + m + '</sub>'
        if (k.sup) m = '<sup>' + m + '</sup>'
        if (k.i) m = '<i>' + m + '</i>'
        if (k.b) m = '<b>' + m + '</b>'
        words[words.length - 1].push(m)
      })
    })
    words.forEach(function (wd) {
      if (!wd.length) return
      var w = wd.join(''), cand = line ? line + ' ' + w : w
      if (line && tw(cand, size, bold) > maxW) { lines.push(line); line = w } else line = cand
    })
    if (line) lines.push(line)
    return lines
  }
  R.cell = function (s, o) {
    var C = !!o.compact, fs = C ? 11.5 : 12.5, lh = fs * 1.25, single = !!s.single
    var L = s.left || {}, Rr = s.right || {}
    var dev = s.device || (s.mode === 'electrolytic' ? 'power' : 'voltmeter'), dir = s.electrons || 'none'
    var bridge = !single && s.bridge !== undefined && s.bridge !== null && s.bridge !== false, ions = bridge && s.ions ? s.ions : null
    if (PH) { C = PH < 340; fs = 12; lh = 15 }
    var BW = single ? (C ? 240 : 320) : (C ? 112 : 150), BH = C ? 104 : 124, G = C ? 66 : 104, armIn = C ? 19 : 24, tube = C ? 14 : 17
    var ew = C ? 10 : 12, devR = 16
    if (PH) { armIn = 19; tube = 14; ew = 10 }
    // device size and the text drawn above it
    var reading = s.reading || '', devHalf = 0, above = ''
    if (dev === 'voltmeter') devHalf = reading ? Math.max(22, tw(reading, fs) / 2 + 9) : 17
    else if (dev === 'bulb') { devHalf = 15; above = reading }
    else if (dev === 'power') { devHalf = 6; above = reading }
    // horizontal layout: margins wide enough for the electrode names written outside the electrodes
    var nameL = L.electrode ? tw(L.electrode, fs + 0.5, true) : 0, nameR = Rr.electrode ? tw(Rr.electrode, fs + 0.5, true) : 0
    var fL = single ? (C ? 0.17 : 0.2) : 0.38, fR = 1 - fL
    if (PH) for (BW = single ? 300 : 140; BW > 70; BW -= 2) { // the widest beakers that fit the card with their electrode names
      G = Math.max(58, Math.min(104, BW * 0.8))
      if (Math.max(10, nameL + ew / 2 + 12 - BW * fL) + Math.max(10, nameR + ew / 2 + 12 - BW * (1 - fR)) + (single ? BW : 2 * BW + G) <= PH) break
    }
    var ML = Math.max(10, nameL + ew / 2 + 8 + 4 - BW * fL), MR = Math.max(10, nameR + ew / 2 + 8 + 4 - BW * (1 - fR))
    var bxL = ML, bxR = single ? ML : ML + BW + G, W = bxR + BW + MR
    var exL = bxL + BW * fL, exR = bxR + BW * fR, xc = (exL + exR) / 2
    var aL = bxL + BW - armIn, aR = bxR + armIn, inner = aR - aL - tube - 6
    // vertical layout
    var hasE = dir === 'left-to-right' || dir === 'right-to-left'
    var yw = 8 + Math.max(hasE ? 24 : 0, above ? devR + 6 + fs : 0, devR + 2)
    var bLines = bridge && typeof s.bridge === 'string' ? wrapLabel(s.bridge, inner, fs) : []
    var ionRows = []
    if (ions) {
      if (ions.anions) ionRows.push({ d: ions.anions, t: ions.anionLabel || 'anions' })
      if (ions.cations) ionRows.push({ d: ions.cations, t: ions.cationLabel || 'cations' })
    }
    var yb = yw + devR + 6 + tube / 2, yr
    if (bridge) yr = yb + tube / 2 + 6 + bLines.length * lh + ionRows.length * (lh + 3) + (bLines.length || ionRows.length ? 6 : 14)
    else yr = yw + devR + 34
    yr = Math.max(yr, yw + devR + 34)
    var yE = yr - 30, yl = yr + BH * 0.18, yB = yr + BH
    var labs = [L.label, Rr.label].some(function (x) { return x }), under = null
    if (PH) { // names under the beakers, on two lines when they are long; deeper beakers for long solution names
      var room = single ? BW * (fR - fL) - 8 : BW + 8, most = Math.max.apply(null, [L.solution, Rr.solution].map(function (t) { return t ? wrapLabel(t, BW - 12, fs).length : 0 }))
      under = [L.label, Rr.label].map(function (t) { return t ? fitted(t, room, fs, true) : null })
      BH += Math.max(0, most - 2) * lh; yB = yr + BH
    }
    var H = yB + (labs ? fs + 12 : 6) + (PH ? Math.max.apply(null, under.map(function (t) { return t ? t.h : 0 })) : 0), svg = svgRoot(W, H)
    function beakerPath(x, top, w) { var r = 9; return 'M' + r1(x - 5) + ' ' + r1(top - 3) + 'Q' + r1(x) + ' ' + r1(top - 2) + ' ' + r1(x) + ' ' + r1(top + 4) + 'V' + r1(yB - r) + 'Q' + r1(x) + ' ' + r1(yB) + ' ' + r1(x + r) + ' ' + r1(yB) + 'H' + r1(x + w - r) + 'Q' + r1(x + w) + ' ' + r1(yB) + ' ' + r1(x + w) + ' ' + r1(yB - r) + 'V' + r1(top + 4) + 'Q' + r1(x + w) + ' ' + r1(top - 2) + ' ' + r1(x + w + 5) + ' ' + r1(top - 3) }
    function liquidPath(x, w) { var r = 9; return 'M' + r1(x) + ' ' + r1(yl) + 'H' + r1(x + w) + 'V' + r1(yB - r) + 'Q' + r1(x + w) + ' ' + r1(yB) + ' ' + r1(x + w - r) + ' ' + r1(yB) + 'H' + r1(x + r) + 'Q' + r1(x) + ' ' + r1(yB) + ' ' + r1(x) + ' ' + r1(yB - r) + 'Z' }
    var beakers = single ? [{ x: bxL, sol: L.solution, cx: bxL + BW / 2 }] : [{ x: bxL, sol: L.solution, cx: bxL + BW / 2 }, { x: bxR, sol: Rr.solution, cx: bxR + BW / 2 }]
    // solution text sits at the bottom of the liquid; the electrodes stop above it
    var eBot = yl + BH * 0.42
    beakers.forEach(function (b) {
      b.lines = b.sol ? wrapLabel(b.sol, BW - (PH ? 12 : 16), fs) : []
      var last = yB - 8
      b.first = last - (b.lines.length - 1) * lh
      if (b.lines.length) eBot = Math.min(eBot, b.first - fs - 5)
    })
    eBot = Math.max(eBot, yl + 14)
    beakers.forEach(function (b) { el('path', { d: liquidPath(b.x, BW), class: 'fg-soln' }, svg) })
    if (bridge) {
      var aBot = Math.min(yl + BH * 0.3, eBot), rr = 12
      var bd = 'M' + r1(aL) + ' ' + r1(aBot) + 'V' + r1(yb + rr) + 'Q' + r1(aL) + ' ' + r1(yb) + ' ' + r1(aL + rr) + ' ' + r1(yb) + 'H' + r1(aR - rr) + 'Q' + r1(aR) + ' ' + r1(yb) + ' ' + r1(aR) + ' ' + r1(yb + rr) + 'V' + r1(aBot)
      el('path', { d: bd, class: 'fg-tube-o', 'stroke-width': tube }, svg)
      el('path', { d: bd, class: 'fg-tube-i', 'stroke-width': tube - 3 }, svg)
      el('path', { d: bd, class: 'fg-tube-f', 'stroke-width': tube - 3 }, svg)
    }
    ;[exL, exR].forEach(function (x) { el('rect', { x: r1(x - ew / 2), y: r1(yE), width: ew, height: r1(eBot - yE), rx: 1.5, class: 'fg-elec' }, svg) })
    beakers.forEach(function (b) { el('path', { d: beakerPath(b.x, yr, BW), class: 'fg-glass' }, svg) })
    // wire and device
    var xa = xc - devHalf, xb = xc + devHalf
    el('path', { d: 'M' + r1(exL) + ' ' + r1(yE) + 'V' + r1(yw) + 'H' + r1(xa) + 'M' + r1(xb) + ' ' + r1(yw) + 'H' + r1(exR) + 'V' + r1(yE), class: 'fg-wire' }, svg)
    if (dev === 'voltmeter') {
      if (reading) {
        el('rect', { x: r1(xa), y: r1(yw - 15), width: r1(2 * devHalf), height: 30, rx: 5, class: 'fg-device' }, svg)
        stext(svg, reading, xc, yw + fs * 0.36, { anchor: 'middle', size: fs, cls: 'fg-tp fg-num', weight: 600 })
      } else {
        el('circle', { cx: r1(xc), cy: r1(yw), r: devHalf, class: 'fg-device' }, svg)
        stext(svg, 'V', xc, yw + 5, { anchor: 'middle', size: 14, cls: 'fg-tp', weight: 600 })
      }
    } else if (dev === 'bulb') {
      var q = devHalf * 0.7071
      el('circle', { cx: r1(xc), cy: r1(yw), r: devHalf, class: 'fg-device' }, svg)
      el('path', { d: 'M' + r1(xc - q) + ' ' + r1(yw - q) + 'L' + r1(xc + q) + ' ' + r1(yw + q) + 'M' + r1(xc - q) + ' ' + r1(yw + q) + 'L' + r1(xc + q) + ' ' + r1(yw - q), class: 'fg-wire' }, svg)
    } else if (dev === 'power') {
      // the long plate (positive terminal) faces the electrode that electrons leave, i.e. the anode
      var longX = dir === 'right-to-left' ? xb : xa, shortX = dir === 'right-to-left' ? xa : xb
      el('line', { x1: r1(longX), y1: r1(yw - 16), x2: r1(longX), y2: r1(yw + 16), class: 'fg-plate-l' }, svg)
      el('line', { x1: r1(shortX), y1: r1(yw - 8), x2: r1(shortX), y2: r1(yw + 8), class: 'fg-plate-s' }, svg)
    }
    if (above) stext(svg, above, xc, yw - devR - 6, { anchor: 'middle', size: fs, cls: 'fg-tp fg-num' })
    // electron-flow arrows above the wire, one on each side of the device
    if (hasE) {
      var sgn = dir === 'left-to-right' ? 1 : -1
      ;[[exL, xa], [xb, exR]].forEach(function (seg) {
        var mid = (seg[0] + seg[1]) / 2, len = Math.min(38, seg[1] - seg[0] - 14) / 2, ya = yw - 8, t = mid + sgn * len
        if (len < 6) return
        el('path', { d: 'M' + r1(mid - sgn * len) + ' ' + ya + 'H' + r1(t) + 'M' + r1(t - sgn * 6) + ' ' + (ya - 3.8) + 'L' + r1(t) + ' ' + ya + 'L' + r1(t - sgn * 6) + ' ' + (ya + 3.8), class: 'fg-inkline' }, svg)
        stext(svg, 'e<sup>−</sup>', mid, ya - 6, { anchor: 'middle', size: fs, cls: 'fg-tp', weight: 600 })
      })
    }
    // salt-bridge label and ion-flow arrows inside the U
    var y = yb + tube / 2 + 4 + fs
    bLines.forEach(function (ln) { stext(svg, ln, xc, y, { anchor: 'middle', size: fs, cls: 'fg-tp' }); y += lh })
    ionRows.forEach(function (row) {
      var al = C ? 22 : 28, tws = tw(row.t, fs), tot = al + 5 + tws, x0 = xc - tot / 2, ya = y - fs * 0.32
      var left = row.d === 'left', tail = left ? x0 + al : x0 + tws + 5, tip = left ? x0 : tail + al, sg = left ? -1 : 1
      el('path', { d: 'M' + r1(tail) + ' ' + r1(ya) + 'H' + r1(tip) + 'M' + r1(tip - sg * 6) + ' ' + r1(ya - 3.8) + 'L' + r1(tip) + ' ' + r1(ya) + 'L' + r1(tip - sg * 6) + ' ' + r1(ya + 3.8), class: 'fg-inkline' }, svg)
      stext(svg, row.t, left ? x0 + al + 5 : x0, y, { size: fs, cls: 'fg-tp' })
      y += lh + 3
    })
    // electrode names (outside each electrode, just above the rim), solutions, labels under the beakers
    if (L.electrode) stext(svg, L.electrode, exL - ew / 2 - 7, yr - 9, { anchor: 'end', size: fs + 0.5, cls: 'fg-tp', weight: 600 })
    if (Rr.electrode) stext(svg, Rr.electrode, exR + ew / 2 + 7, yr - 9, { anchor: 'start', size: fs + 0.5, cls: 'fg-tp', weight: 600 })
    beakers.forEach(function (b) { b.lines.forEach(function (ln, i) { stext(svg, ln, b.cx, b.first + i * lh, { anchor: 'middle', size: fs, cls: 'fg-tp' }) }) })
    var ly = yB + fs + 7
    if (PH) {
      under.forEach(function (t, i) {
        if (!t) return
        var x = single ? (i ? exR : exL) : (i ? bxR : bxL) + BW / 2
        x = Math.max(t.w / 2 + 1, Math.min(W - t.w / 2 - 1, x))
        t.lines.forEach(function (l, k) { stext(svg, l, x, ly + k * lh, { anchor: 'middle', size: fs, cls: 'fg-tp', weight: 600 }) })
      })
      return wrap(s, svg, W)
    }
    if (L.label) stext(svg, L.label, single ? exL : bxL + BW / 2, ly, { anchor: 'middle', size: fs, cls: 'fg-tp', weight: 600 })
    if (Rr.label) stext(svg, Rr.label, single ? exR : bxR + BW / 2, ly, { anchor: 'middle', size: fs, cls: 'fg-tp', weight: 600 })
    return wrap(s, svg, W)
  }

  // ---- drawing for the width of the screen ----
  var NARROW = '(max-width: 480px)', mq = g.matchMedia ? g.matchMedia(NARROW) : null, seen = {}, BASE = 150
  function narrow() { return !!mq && g.matchMedia(NARROW).matches }
  function build(spec, o, w) { PH = w; try { return R[spec.type](spec, o) } finally { PH = 0 } }
  /** The width a figure will probably get, before it is on the page: the last one measured, else the screen less the usual margins. */
  function guess(o) { return seen[o.compact ? 1 : 0] || Math.max(BASE, (g.innerWidth || 390) - (o.compact ? 172 : 36)) }
  /** Draws a figure again inside its own element: w = its width on a phone, 0 = the normal drawing. */
  function redraw(f, w) {
    var m = f._fig, n
    try { n = build(m.s, m.o, w) } catch (e) { if (!w) return; n = build(m.s, m.o, 0) }
    while (f.firstChild) f.removeChild(f.firstChild)
    if (!w && m.ro) { m.ro.disconnect(); m.ro = null }
    if (w && m.gauge) f.appendChild(m.gauge)
    while (n.firstChild) f.appendChild(n.firstChild)
    f.className = n.className
    if (n.style.maxWidth) f.style.maxWidth = n.style.maxWidth; else f.removeAttribute('style')
    m.w = w
  }
  /** A table has to fit its card too: smaller text and padding step by step, then rows and columns swapped when that is narrower. */
  function fitTable(f) {
    var m = f._fig, k
    function wide() { var b = f.querySelector('.fig-scroll'); return b.scrollWidth > b.clientWidth + 0.5 }
    for (var turn = 0; turn < 2; turn++) {
      if (turn && (m.s.rows.length + 1 >= m.s.headers.length || m.s.rows.some(function (r) { return r.length !== m.s.headers.length }))) break
      if (turn || f.querySelector('th[scope="row"]')) { m.o = { compact: m.o.compact, turned: !!turn }; redraw(f, m.w); m.o = { compact: m.o.compact } }
      for (k = 0; k < 4; k++) { f.className = 'fig fig-table' + (k ? ' fig-tight' + k : ''); if (!wide()) return }
    }
  }
  /** Called with a figure's gauge, an empty line as wide as its card, when that width changes: at first, on turning the phone, on opening
      a fold-out. A figure taken off the page reports width 0 and is let go. */
  function measured(list, ro) {
    list.forEach(function (e) {
      var f = e.target.parentNode, w = Math.floor(e.contentRect.width * 2) / 2
      if (!e.target.isConnected || !f) { ro.disconnect(); if (f && f._fig) f._fig.ro = null; return }
      if (!w || !narrow()) return
      var m = f._fig
      seen[m.o.compact ? 1 : 0] = Math.max(BASE, w)
      if (m.s.type === 'table') { m.w = w; fitTable(f) } else if (Math.abs(m.w - Math.max(BASE, w)) >= 0.5) redraw(f, Math.max(BASE, w))
    })
  }
  /** Watches a phone figure's width. The observer belongs to the figure alone, so both go together when the figure is dropped. */
  function watch(f) {
    var m = f._fig
    if (m.ro || !g.ResizeObserver) return
    if (!m.gauge) { m.gauge = document.createElement('span'); m.gauge.className = 'fig-gauge'; f.insertBefore(m.gauge, f.firstChild) }
    m.ro = new g.ResizeObserver(measured)
    m.ro.observe(m.gauge)
  }
  /** Redraws the figures that are on the page now; nothing keeps a list of figures. */
  function redrawAll(all) {
    var n = narrow()
    Array.prototype.forEach.call(document.querySelectorAll('figure.fig'), function (f) {
      var m = f._fig
      if (!m || !all && !m.w === !n) return
      redraw(f, n ? m.w || guess(m.o) : 0)
      if (!n) { m.gauge = null; return }
      watch(f)
      if (all && m.s.type === 'table') fitTable(f)
    })
  }
  if (mq) {
    var turned = function () { redrawAll(false) }, wordy = 'Potential energy (kJ/mol) 0.25', wordyW = 0
    if (mq.addEventListener) mq.addEventListener('change', turned); else if (mq.addListener) mq.addListener(turned)
    // labels are placed by their real width, so a web font that arrives late moves them
    if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', function () {
      if (!narrow()) return
      var w = measure(wordy, 12)
      if (Math.abs(w - wordyW) > 0.5) { if (wordyW) redrawAll(true); wordyW = w }
    })
  }

  function render(spec, opts) {
    var o = opts || {}, w = narrow() ? guess(o) : 0, f
    try {
      if (!spec || !R[spec.type]) throw new Error('unknown figure type')
      try { f = build(spec, o, w) } catch (e) { if (!w) throw e; f = build(spec, o, w = 0) }
      f._fig = { s: spec, o: { compact: !!o.compact }, w: w, ro: null, gauge: null }
      if (w) { if (mq && !wordyW) wordyW = measure(wordy, 12); watch(f) }
      return f
    } catch (e) {
      f = document.createElement('figure')
      f.className = 'fig fig-fallback'
      f.textContent = (spec && spec.alt) || 'Figure unavailable'
      return f
    }
  }
  function renderAll(list, opts) {
    var d = document.createElement('div')
    d.className = 'figs'
    ;(list || []).forEach(function (s) { d.appendChild(render(s, opts)) })
    return d
  }
  g.Fig = { render: render, renderAll: renderAll }
})(typeof window !== 'undefined' ? window : globalThis)
