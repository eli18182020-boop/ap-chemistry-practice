/* Safe renderer for the small markup subset used by the question bank.
   Text is never parsed as HTML: whitelisted tags become elements, everything else becomes text nodes. */
(function (g) {
  'use strict'
  var ALLOWED = { p: 1, br: 1, sub: 1, sup: 1, i: 1, b: 1, em: 1, strong: 1, ul: 1, ol: 1, li: 1 }
  var ENT = { '&lt;': '<', '&gt;': '>', '&amp;': '&', '&nbsp;': ' ' }
  var TAG = /<\/?([a-zA-Z][a-zA-Z0-9]*)\s*\/?>/g
  function decode(s) { return s.replace(/&(?:lt|gt|amp|nbsp);/g, function (m) { return ENT[m] }) }

  /** Appends the markup in `src` to `parent` as DOM nodes. Returns parent. */
  function fill(parent, src) {
    var doc = parent.ownerDocument, s = String(src == null ? '' : src), stack = [parent], last = 0, m
    function put(t) { if (t) stack[stack.length - 1].appendChild(doc.createTextNode(decode(t))) }
    TAG.lastIndex = 0
    while ((m = TAG.exec(s))) {
      var name = m[1].toLowerCase()
      if (!ALLOWED[name]) continue
      put(s.slice(last, m.index)); last = TAG.lastIndex
      if (name === 'br') { stack[stack.length - 1].appendChild(doc.createElement('br')); continue }
      if (m[0].charAt(1) === '/') {
        for (var i = stack.length - 1; i > 0; i--) if (stack[i].localName === name) { stack.length = i; break }
      } else {
        var e = doc.createElement(name)
        stack[stack.length - 1].appendChild(e); stack.push(e)
      }
    }
    put(s.slice(last))
    return parent
  }
  /** Creates <tag class=cls> filled with the markup. */
  function node(tag, src, cls) {
    var e = document.createElement(tag)
    if (cls) e.className = cls
    return fill(e, src)
  }
  /** Plain text of the markup (tags removed, entities decoded). */
  function plain(src) { return decode(String(src == null ? '' : src).replace(TAG, function (m, n) { return ALLOWED[n.toLowerCase()] ? (/^<\/?(p|br|li)/i.test(m) ? ' ' : '') : m })).replace(/\s+/g, ' ').trim() }
  /** Inline tokens for SVG text: [{t, sub, sup, i, b}] */
  function tokens(src) {
    var s = String(src == null ? '' : src), out = [], st = { sub: 0, sup: 0, i: 0, b: 0 }, last = 0, m
    var map = { sub: 'sub', sup: 'sup', i: 'i', em: 'i', b: 'b', strong: 'b' }
    function put(t) { if (t) out.push({ t: decode(t), sub: st.sub > 0, sup: st.sup > 0, i: st.i > 0, b: st.b > 0 }) }
    TAG.lastIndex = 0
    while ((m = TAG.exec(s))) {
      var name = m[1].toLowerCase()
      if (!ALLOWED[name]) continue
      put(s.slice(last, m.index)); last = TAG.lastIndex
      var k = map[name]
      if (k) st[k] += m[0].charAt(1) === '/' ? -1 : 1
    }
    put(s.slice(last))
    return out
  }
  g.Rich = { fill: fill, node: node, plain: plain, tokens: tokens }
})(typeof window !== 'undefined' ? window : globalThis)
