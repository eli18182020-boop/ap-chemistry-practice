/* Results tab (#overview): a dashboard of everything done so far (tests, adaptive practice, free response) by unit and topic.
   The per-attempt results of one test stay at #results. Placeholder until the Results tab is built; styles go in overview.css. */
(function (g) {
  'use strict'
  var UI = g.UI, h = UI.h
  var App = g.App = g.App || {}
  App.views = App.views || {}

  App.views.overview = function (el) {
    var st = App.S.state
    var page = h('div', { class: 'page fade-in overview' })
    var hero = App.hero('Results', 'Your results', 'How you are doing in every unit and topic, from tests, adaptive practice and free response.')
    page.appendChild(hero.el)
    page.appendChild(h('section', { class: 'section' }, h('div', { class: 'card tab-placeholder', role: 'status' },
      h('p', { text: 'The results dashboard is on its way. ' + (st.history.length ? 'You have finished ' + st.history.length + (st.history.length === 1 ? ' test.' : ' tests.') : 'Finish a test or some practice and it will show up here.') }),
      h('p', null, h('a', { href: '#history', text: 'See every finished test on the Progress page' })))))
    page.appendChild(App.footer())
    el.appendChild(page)
    App.focusHead(hero.h1)
  }
})(window)
