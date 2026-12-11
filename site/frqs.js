/* FRQs tab (#frq): every free-response question in the bank, worked one at a time with saved typing and self-scoring.
   Routes: #frq (the list), #frq-<frqId> (one question, arg.id); an id the bank does not have arrives as arg.unknown.
   Placeholder until the FRQs tab is built; styles go in frqs.css. */
(function (g) {
  'use strict'
  var UI = g.UI, h = UI.h
  var App = g.App = g.App || {}
  App.views = App.views || {}

  App.views.frq = function (el, arg) {
    var B = App.S.B, f = arg.id && B.frq[arg.id]
    var page = h('div', { class: 'page fade-in frqs' })
    var hero = App.hero('Free response', f ? f.title : 'Free-response questions', f ? 'Unit ' + f.unit + ' · ' + (f.kind === 'long' ? 'long' : 'short') + ' · ' + f.points + ' points' : 'Work any free-response question on its own, then score it against the guideline.')
    page.appendChild(hero.el)
    page.appendChild(h('section', { class: 'section' }, h('div', { class: 'card tab-placeholder', role: 'status' },
      h('p', { text: 'Free-response practice is on its way. ' + Object.keys(B.frq).length + ' questions will be listed here.' }),
      arg.unknown ? h('p', { class: 'muted', text: 'There is no free-response question called “' + arg.unknown + '”, so this shows the full list.' }) : null,
      f ? h('p', null, h('a', { href: '#frq', text: 'All free-response questions' })) : null)))
    page.appendChild(App.footer())
    el.appendChild(page)
    App.focusHead(hero.h1)
  }
})(window)
