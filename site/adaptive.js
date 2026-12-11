/* Adaptive tab (#adaptive): one question at a time, harder after right answers, easier after misses, missed questions come back.
   Routes: #adaptive (all units), #adaptive-<topicId> (one topic, arg.topic), #adaptive-u<unit> (one unit, arg.unit);
   an id the bank does not have arrives as arg.unknown. Placeholder until the Adaptive tab is built; styles go in adaptive.css. */
(function (g) {
  'use strict'
  var UI = g.UI, h = UI.h
  var App = g.App = g.App || {}
  App.views = App.views || {}

  App.views.adaptive = function (el, arg) {
    var B = App.S.B, t = arg.topic && B.topic[arg.topic]
    var scope = t ? 'Topic ' + t.id + ' ' + t.name : arg.unit ? 'Unit ' + arg.unit : 'All units'
    var page = h('div', { class: 'page fade-in adaptive' })
    var hero = App.hero('Adaptive', 'Adaptive practice', 'One question at a time. Questions get harder after right answers and easier after misses, and anything you miss comes back later.')
    page.appendChild(hero.el)
    page.appendChild(h('section', { class: 'section' }, h('div', { class: 'card tab-placeholder', role: 'status' },
      h('p', { text: 'Adaptive practice is on its way. Scope: ' + scope + '.' }),
      arg.unknown ? h('p', { class: 'muted', text: 'There is no topic called “' + arg.unknown + '”, so this shows all units.' }) : null)))
    page.appendChild(App.footer())
    el.appendChild(page)
    App.focusHead(hero.h1)
  }
})(window)
