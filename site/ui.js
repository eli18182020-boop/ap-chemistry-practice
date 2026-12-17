/* Small DOM helpers shared by the app: element builder, icons, dialogs, toasts, the reference panel and a calculator. */
(function (g) {
  'use strict'
  var Rich = g.Rich

  /** h('div', {class: 'x', onclick: fn, rich: '<b>markup</b>'}, child, 'text', [more]) */
  function h(tag, props) {
    var e = document.createElement(tag), k, i
    if (props) for (k in props) {
      var v = props[k]
      if (v === null || v === undefined || v === false) continue
      if (k === 'class') e.className = v
      else if (k === 'text') e.textContent = v
      else if (k === 'rich') Rich.fill(e, v)
      else if (k === 'style') for (var s in v) e.style.setProperty(s, v[s])
      else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), v)
      else if (k === 'value') e.value = v
      else e.setAttribute(k, v === true ? '' : v)
    }
    for (i = 2; i < arguments.length; i++) add(e, arguments[i])
    return e
  }
  function add(e, c) {
    if (c === null || c === undefined || c === false) return
    if (Array.isArray(c)) c.forEach(function (x) { add(e, x) })
    else e.appendChild(c.nodeType ? c : document.createTextNode(String(c)))
  }
  function clear(e) { while (e.firstChild) e.removeChild(e.firstChild); return e }

  var ICONS = {
    flag: '<path d="M5 21V4m0 0h11l-2 4 2 4H5"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    book: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5zM4 20.5A2.5 2.5 0 0 0 6.5 21H20"/>',
    calc: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8M8.5 12h.01M12 12h.01M15.5 12h.01M8.5 16h.01M12 16h.01M15.5 16h.01"/>',
    pause: '<path d="M8 5v14M16 5v14"/>',
    play: '<path d="M7 4.5v15l12-7.5z"/>',
    left: '<path d="M14.5 5l-7 7 7 7"/>',
    right: '<path d="M9.5 5l7 7-7 7"/>',
    check: '<path d="M4.5 12.5l5 5 10-11"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    grid: '<path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z"/>',
    spark: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z"/>',
    download: '<path d="M12 4v11m0 0l-4.5-4.5M12 15l4.5-4.5M5 19.5h14"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
    refresh: '<path d="M20 11a8 8 0 1 0-2.3 6.3M20 5v6h-6"/>',
    target: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8"/>',
    chart: '<path d="M4 20V5M4 20h16M8 16v-5M12.5 16V8M17 16v-8"/>',
    list: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
    home: '<path d="M4 11l8-7 8 7v9h-5.5v-6h-5v6H4z"/>',
    more: '<path d="M5 12h.01M12 12h.01M19 12h.01"/>',
    eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13"/>',
    strike: '<path d="M4 12h16"/><path d="M16.5 7.5C16 6 14.3 5 12 5 9.5 5 7.6 6.3 7.6 8.2c0 1 .5 1.8 1.4 2.4M7.4 16.2C8 17.9 9.8 19 12.2 19c2.6 0 4.4-1.3 4.4-3.3 0-.6-.2-1.2-.5-1.7"/>',
    bulb: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.6.5 1.1 1.3 1.1 2.2h5c0-.9.5-1.7 1.1-2.2A6 6 0 0 0 12 3z"/>',
    chat: '<path d="M4 5h16v11H9.5L5 19.5V16H4z"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4"/>'
  }
  function icon(name, size) {
    var s = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('width', size || 18); s.setAttribute('height', size || 18)
    s.setAttribute('class', 'ic'); s.setAttribute('aria-hidden', 'true')
    s.innerHTML = ICONS[name] || '' // static markup defined above, never user or bank text
    return s
  }
  function btn(label, opts) {
    opts = opts || {}
    var b = h('button', { type: 'button', class: 'btn' + (opts.kind ? ' btn-' + opts.kind : '') + (opts.cls ? ' ' + opts.cls : ''), onclick: opts.onclick, title: opts.title, 'aria-label': opts.aria, disabled: opts.disabled })
    if (opts.icon) b.appendChild(icon(opts.icon))
    if (label) b.appendChild(h('span', { text: label }))
    if (opts.iconEnd) b.appendChild(icon(opts.iconEnd))
    return b
  }

  function fmtTime(secs) {
    secs = Math.max(0, Math.round(secs))
    var hh = Math.floor(secs / 3600), mm = Math.floor(secs % 3600 / 60), ss = secs % 60
    return (hh ? hh + ':' + (mm < 10 ? '0' : '') : '') + mm + ':' + (ss < 10 ? '0' : '') + ss
  }
  function fmtMins(mins) { var hh = Math.floor(mins / 60), mm = Math.round(mins % 60); return hh ? hh + ' h' + (mm ? ' ' + mm + ' min' : '') : mm + ' min' }
  function pct(x) { return x === null || x === undefined ? '–' : Math.round(x * 100) + '%' }
  function fmtDate(ms) { try { return new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) + ', ' + new Date(ms).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) } catch (e) { return '' } }

  // ---- toasts and dialogs (the page cannot use alert/confirm) ----
  function toast(msg, kind) {
    var root = document.getElementById('toasts'), t = h('div', { class: 'toast' + (kind ? ' toast-' + kind : ''), role: 'status', text: msg })
    root.appendChild(t)
    setTimeout(function () { t.classList.add('out'); setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t) }, 300) }, 3600)
  }
  var openLayers = []
  /** Opens a modal or side panel. opts: { title, body (node), actions: [{label, kind, value}], side: true, wide: true }. Resolves the chosen value (undefined when dismissed). */
  function dialog(opts) {
    return new Promise(function (resolve) {
      var prev = document.activeElement, done = false
      function close(v) {
        if (done) return
        done = true
        openLayers.splice(openLayers.indexOf(close), 1)
        document.removeEventListener('keydown', onKey, true)
        if (back.parentNode) back.parentNode.removeChild(back)
        if (prev && prev.focus) try { prev.focus() } catch (e) {}
        if (opts.onclose) opts.onclose()
        resolve(v)
      }
      function onKey(ev) {
        if (openLayers[openLayers.length - 1] !== close) return
        if (ev.key === 'Escape') { ev.stopPropagation(); ev.preventDefault(); close(undefined) }
        else if (ev.key === 'Tab') { // keep focus inside
          var f = box.querySelectorAll('button, [href], input, textarea, select, [tabindex]:not([tabindex="-1"])')
          if (!f.length) return
          var first = f[0], last = f[f.length - 1]
          if (ev.shiftKey && document.activeElement === first) { ev.preventDefault(); last.focus() }
          else if (!ev.shiftKey && document.activeElement === last) { ev.preventDefault(); first.focus() }
        }
      }
      var box = h('div', { class: 'dlg' + (opts.side ? ' dlg-side' : '') + (opts.wide ? ' dlg-wide' : ''), role: 'dialog', 'aria-modal': 'true', 'aria-label': opts.title || 'Dialog' },
        h('div', { class: 'dlg-head' }, h('h2', { text: opts.title || '' }), btn('', { icon: 'x', kind: 'ghost', aria: 'Close', onclick: function () { close(undefined) } })),
        h('div', { class: 'dlg-body' }, opts.body || null),
        opts.actions && opts.actions.length ? h('div', { class: 'dlg-foot' }, opts.actions.map(function (a) { return btn(a.label, { kind: a.kind || 'plain', onclick: function () { close(a.value) } }) })) : null)
      var back = h('div', { class: 'dlg-back' + (opts.side ? ' dlg-back-side' : ''), onclick: function (ev) { if (ev.target === back) close(undefined) } }, box)
      document.getElementById('layers').appendChild(back)
      openLayers.push(close)
      document.addEventListener('keydown', onKey, true)
      var focusEl = box.querySelector('[data-autofocus]') || box.querySelector('.dlg-foot .btn-primary') || box.querySelector('button')
      if (focusEl) focusEl.focus()
      if (opts.handle) opts.handle.close = close
    })
  }
  function confirmDlg(title, message, yes, danger) {
    return dialog({ title: title, body: h('p', { class: 'dlg-msg', text: message }), actions: [{ label: 'Cancel', value: false }, { label: yes || 'OK', kind: danger ? 'danger' : 'primary', value: true }] }).then(function (v) { return v === true })
  }
  function layerOpen() { return openLayers.length > 0 }
  /** Closes every open dialog and panel, newest first (used when the route changes, e.g. the Back button). */
  function closeAll() { openLayers.slice().reverse().forEach(function (c) { c(undefined) }) }

  // ---- reference: periodic table and equation sheet ----
  function periodicTable() {
    var Ref = g.Ref, grid = h('div', { class: 'ptable', role: 'img', 'aria-label': 'Periodic table of the elements with atomic numbers and atomic masses' })
    Ref.elements.forEach(function (e) {
      var row = e.row >= 8 ? e.row + 1 : e.row
      grid.appendChild(h('div', { class: 'pt-el' + (e.row >= 8 ? ' pt-f' : ''), style: { 'grid-row': row, 'grid-column': e.col }, title: e.name },
        h('span', { class: 'pt-z', text: e.z }), h('span', { class: 'pt-sym', text: e.sym }), h('span', { class: 'pt-m', text: e.mass })))
    })
    grid.appendChild(h('div', { class: 'pt-note', style: { 'grid-row': 9, 'grid-column': '1 / span 3' }, text: 'Lanthanoids 58–71' }))
    grid.appendChild(h('div', { class: 'pt-note', style: { 'grid-row': 10, 'grid-column': '1 / span 3' }, text: 'Actinoids 90–103' }))
    return h('div', { class: 'ptable-scroll' }, grid)
  }
  function equationSheet() {
    return h('div', { class: 'sheet-ref' }, g.Ref.sheet.map(function (sec) {
      return h('section', { class: 'ref-sec' }, h('h3', { text: sec.title }), sec.note ? h('p', { class: 'fine ref-note', rich: sec.note }) : null,
        h('table', { class: 'ref-table' }, h('tbody', null, sec.rows.map(function (r) { return h('tr', null, h('th', { scope: 'row', rich: r[0] }), h('td', { rich: r[1] })) }))))
    }))
  }
  function referenceBody() {
    var tabs = h('div', { class: 'seg', role: 'tablist' }), pane = h('div', { class: 'ref-pane' })
    function show(which, b) {
      Array.prototype.forEach.call(tabs.children, function (c) { c.setAttribute('aria-selected', c === b ? 'true' : 'false') })
      clear(pane).appendChild(which === 'pt' ? periodicTable() : equationSheet())
    }
    var b1 = h('button', { type: 'button', role: 'tab', class: 'seg-b', 'data-autofocus': true, text: 'Periodic table', onclick: function () { show('pt', b1) } })
    var b2 = h('button', { type: 'button', role: 'tab', class: 'seg-b', text: 'Equations and constants', onclick: function () { show('eq', b2) } })
    add(tabs, [b1, b2])
    show('pt', b1)
    return h('div', null, tabs, pane, h('p', { class: 'fine', text: 'Values not listed here (specific heats, bond enthalpies, enthalpies of formation, entropies, reduction potentials, K values, solubility facts) are given in the question when you need them.' }))
  }
  function openReference() { return dialog({ title: 'Reference', body: referenceBody(), side: true, wide: true }) }

  // ---- calculator: a small expression evaluator (no eval) ----
  function calcEval(src, ans) {
    var s = String(src).replace(/\s+/g, '').replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-').replace(/\^/g, '^').toLowerCase(), i = 0
    function peek() { return s.charAt(i) }
    function fail(m) { throw new Error(m || 'Check the expression') }
    function number() {
      var m = /^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/.exec(s.slice(i))
      if (!m) fail()
      i += m[0].length
      return parseFloat(m[0])
    }
    function primary() {
      var c = peek()
      if (c === '(') { i++; var v = expr(); if (peek() !== ')') fail('Missing )'); i++; return v }
      if (c === '-') { i++; return -power() }
      if (c === '+') { i++; return power() }
      var f = /^(sqrt|ln|log|exp|abs|ans|pi)/.exec(s.slice(i))
      if (f) {
        i += f[0].length
        if (f[0] === 'ans') return ans
        if (f[0] === 'pi') return Math.PI
        if (peek() !== '(') fail(f[0] + ' needs ( )')
        i++
        var a = expr()
        if (peek() !== ')') fail('Missing )')
        i++
        return f[0] === 'sqrt' ? Math.sqrt(a) : f[0] === 'ln' ? Math.log(a) : f[0] === 'log' ? Math.log10(a) : f[0] === 'exp' ? Math.exp(a) : Math.abs(a)
      }
      return number()
    }
    function power() { var b = primary(); if (peek() === '^') { i++; var e = power2(); return Math.pow(b, e) } return b }
    function power2() { var c = peek(); if (c === '-') { i++; return -power2() } return power() }
    function term() { var v = power(); for (;;) { var c = peek(); if (c === '*') { i++; v *= power() } else if (c === '/') { i++; v /= power() } else if (c === '(') { v *= power() } else return v } }
    function expr() { var v = term(); for (;;) { var c = peek(); if (c === '+') { i++; v += term() } else if (c === '-') { i++; v -= term() } else return v } }
    if (!s) fail('Type an expression')
    var out = expr()
    if (i < s.length) fail()
    if (!isFinite(out)) fail('Not a number')
    return out
  }
  function calcFmt(v) {
    if (v === 0) return '0'
    var a = Math.abs(v)
    if (a >= 1e9 || a < 1e-4) { var p = v.toExponential(6).split('e'); return parseFloat(p[0]) + ' × 10^' + (+p[1]) }
    return String(parseFloat(v.toPrecision(8)))
  }
  var calcState = { ans: 0, tape: [] }
  function openCalculator() {
    var input = h('input', { class: 'calc-in', type: 'text', inputmode: 'text', autocomplete: 'off', spellcheck: 'false', 'aria-label': 'Expression', placeholder: 'e.g. 0.250*1000*0.385*(41.0-24.5)/1000', 'data-autofocus': true })
    var tape = h('ol', { class: 'calc-tape', 'aria-live': 'polite' })
    function draw() { clear(tape); calcState.tape.slice(-6).forEach(function (t) { tape.appendChild(h('li', null, h('span', { class: 'calc-e', text: t.e }), h('span', { class: 'calc-v', text: t.v }))) }) }
    function run() {
      if (!input.value.trim()) return
      try { var v = calcEval(input.value, calcState.ans); calcState.ans = v; calcState.tape.push({ e: input.value, v: '= ' + calcFmt(v) }); input.value = '' }
      catch (e) { calcState.tape.push({ e: input.value, v: e.message }) }
      draw()
    }
    function ins(t) { var st = input.selectionStart === null ? input.value.length : input.selectionStart, en = input.selectionEnd === null ? st : input.selectionEnd; input.value = input.value.slice(0, st) + t + input.value.slice(en); input.focus(); var p = st + t.length; try { input.setSelectionRange(p, p) } catch (e) {} }
    input.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') { ev.preventDefault(); run() } ev.stopPropagation() })
    var keys = ['7', '8', '9', '÷', 'sqrt(', '4', '5', '6', '×', 'ln(', '1', '2', '3', '−', 'log(', '0', '.', 'e', '+', '^', '(', ')', 'Ans', 'C', '=']
    var pad = h('div', { class: 'calc-pad' }, keys.map(function (k) {
      return h('button', { type: 'button', class: 'calc-k' + (k === '=' ? ' calc-eq' : ''), text: k === 'e' ? 'EE' : k, title: k === 'e' ? 'Times ten to the power: 6.022e23' : null,
        onclick: function () { if (k === '=') run(); else if (k === 'C') { input.value = ''; input.focus() } else ins(k === 'Ans' ? 'ans' : k) } })
    }))
    draw()
    return dialog({ title: 'Calculator', side: true, body: h('div', { class: 'calc' }, tape, input, pad, h('p', { class: 'fine', text: 'Type or tap. EE enters a power of ten (6.022e23). Functions: sqrt, ln, log, exp. “Ans” is the last result.' })) })
  }

  g.UI = { h: h, add: add, clear: clear, icon: icon, btn: btn, fmtTime: fmtTime, fmtMins: fmtMins, pct: pct, fmtDate: fmtDate, toast: toast, dialog: dialog, confirm: confirmDlg, layerOpen: layerOpen, closeAll: closeAll,
    openReference: openReference, referenceBody: referenceBody, openCalculator: openCalculator, calcEval: calcEval }
})(typeof window !== 'undefined' ? window : globalThis)
