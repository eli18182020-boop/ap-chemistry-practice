/* Study guide tab (#guide): the review cards for Units 1–6 in one readable page.
   Routes: #guide (top), #guide-u<unit> (scroll to a unit, arg.unit), #guide-<topicId> (arg.topic and its arg.unit);
   an id the bank does not have arrives as arg.unknown. Placeholder until the Study guide tab is built; styles go in guide.css. */
(function (g) {
  'use strict'
  var UI = g.UI, h = UI.h
  var App = g.App = g.App || {}
  App.views = App.views || {}

  App.views.guide = function (el, arg) {
    var B = App.S.B
    var page = h('div', { class: 'page fade-in guide' })
    var hero = App.hero('Study guide', 'Study guide', 'The key ideas of every topic in Units 1–6, in one place.')
    page.appendChild(hero.el)
    page.appendChild(h('section', { class: 'section' }, h('div', { class: 'card tab-placeholder', role: 'status' },
      h('p', { text: 'The study guide is on its way.' + (arg.unit ? ' It will open at Unit ' + arg.unit + (arg.topic ? ', topic ' + arg.topic : '') + '.' : '') }),
      arg.unknown ? h('p', { class: 'muted', text: 'There is no unit or topic called “' + arg.unknown + '”, so this opens at the top.' }) : null)))
    page.appendChild(h('nav', { class: 'row', style: { 'margin-top': '14px' }, 'aria-label': 'Units' }, B.units.map(function (u) { return h('a', { class: 'chip', href: '#guide-u' + u.unit, text: 'Unit ' + u.unit }) })))
    page.appendChild(App.footer())
    el.appendChild(page)
    App.focusHead(hero.h1)
  }
})(window)
