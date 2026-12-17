// Checks for the Ask Claude tab (#ask, site/ask.js), run by tests/browser/e2e-cloud.mjs against the platform stand-in (mock-claude.js).
// run({ browser, URL, SHOTS, ok, step, errors, H, openAs }): openAs(role, opts) opens the site as 'owner' | 'editor' | 'contributor' |
// 'viewer' | 'signedout' | 'none' (no window.claude) with the platform stand-in (see helpers.mjs); pages report console errors.
// Covered: each role's notices and controls; asking with text and with photos; step-by-step reveal and focus; Claude's failure modes
// (bad JSON, not allowed, busy, slow + Cancel, photos refused); cleaning of Claude's answer; topics recorded and practised (Adaptive scope
// 'asked', review card, study guide); who can see a saved question (the asker and the owner, not another friend); view-only friends
// (saved in this browser, Copy); deleting (with photos) by the asker and by the owner; phone and desktop screenshots, light and dark.
const J = x => JSON.stringify(x)
const SEE = {
  writer: 'You and the page owner can see your questions and photos. Other friends can\'t.',
  viewer: 'Your access is view-only, so your questions are saved on this device only. To show one to the page owner, use Copy and send it to them.'
}
const ASK_KEYS = 'v,text,unit,label,photos,topics,answer,created,updated'
const ANSWER_KEYS = 'restated,steps,final,check,mistakes,tip,isChemistry'

export async function run ({ browser, SHOTS, ok, step, H, openAs }) {
  const openAsk = async (role, opts = {}) => {
    const a = await openAs(role, Object.assign({ hash: 'ask', tag: 'ask-' + role }, opts))
    await a.page.waitForSelector('main .ask-notice, main .ask-item, main .ask-back', { timeout: 15000 })
    return a
  }
  const text = (p, sel) => p.locator(sel).first().innerText().catch(() => '')
  /** Types a question, presses the button and waits for the answer or an error. */
  const ask = async (p, q) => {
    if (q !== undefined) await p.fill('#ask-text', q)
    await p.click('.ask-go')
    await p.waitForSelector('main .ask-ans, main .ask-error', { timeout: 10000 })
  }
  /** A PNG made in the page (a stand-in for a photo of a worksheet). */
  const png = async (p, w = 900, hgt = 700) => Buffer.from(await p.evaluate(([w, h]) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.fillStyle = '#222'; x.font = '40px serif'; x.fillText('3. How much heat warms 50.0 g of water?', 30, 120)
    return c.toDataURL('image/png').split(',')[1]
  }, [w, hgt]), 'base64')
  const photo = async (p, name = 'worksheet.png') => ({ name, mimeType: 'image/png', buffer: await png(p) })
  /** Records the options of each Claude call (the platform's sample function is wrapped; the original still answers). */
  const spy = p => p.evaluate(() => {
    const i = App.Cloud.info(), s = i.sample
    window.__opts = []
    const rec = o => window.__opts.push({ tier: o && o.modelTier, signal: !!(o && o.signal instanceof AbortSignal), images: o && o.images ? o.images.length : 0, types: o && o.images ? [...o.images].map(b => b.type) : [], cache: o ? o.cache : undefined })
    const w = function (inp, o) { rec(o); return s(inp, o) }
    w.json = function (inp, o) { rec(o); return s.json(inp, o) }
    w.limits = s.limits
    i.sample = w
  })

  // ---------- the page for each role ----------
  await step('ask: the page for each role', async () => {
    for (const role of ['owner', 'editor', 'contributor', 'viewer', 'signedout', 'none']) {
      const a = await openAsk(role)
      await a.page.waitForFunction(() => document.querySelector('.ask-who') && document.querySelector('.ask-who').textContent)
      const r = await a.page.evaluate(() => ({
        page: !!document.querySelector('main .page.ask'), h1: (document.querySelector('main h1') || {}).textContent, focus: document.activeElement && document.activeElement.tagName,
        status: !!document.querySelector('.ask-status[role="status"]'), foot: !!document.querySelector('main .page.ask .site-foot'),
        cur: [...document.querySelectorAll('.top-nav a[aria-current="page"]')].map(x => x.getAttribute('href')).join(),
        see: (document.querySelector('.ask-see') || {}).textContent || '', rules: (document.querySelector('.ask-rules') || {}).textContent || '',
        who: document.querySelector('.ask-who').textContent, cloudWho: App.Cloud.who(),
        go: !!document.querySelector('.ask-go'), off: document.querySelector('.ask-go') ? document.querySelector('.ask-go').disabled : null,
        why: document.querySelector('.ask-why') && !document.querySelector('.ask-why').hidden ? document.querySelector('.ask-why').textContent : '',
        photos: !!document.querySelector('#ask-photos'), accept: document.querySelector('#ask-photos') ? document.querySelector('#ask-photos').accept + '|' + document.querySelector('#ask-photos').multiple : '',
        every: !!document.querySelector('.ask-everyone'), mine: !!document.querySelector('.ask-mine'), topics: !!document.querySelector('.ask-topics'),
        labels: ['ask-text', 'ask-unit', 'ask-label'].every(id => document.querySelector('label[for="' + id + '"]') && document.getElementById(id)),
        units: [...document.querySelectorAll('#ask-unit option')].map(o => o.textContent), nUnits: App.S.B.units.length,
        where: (document.querySelector('.ask-where') || {}).textContent || '',
        photoHint: (document.getElementById('ask-photos-hint') || {}).textContent || ''
      }))
      ok(r.page && r.h1 === 'Ask about a question' && r.focus === 'H1' && r.status && r.foot && r.cur === '#ask', 'ask (' + role + '): page, heading “' + r.h1 + '” focused, status line, footer, Ask Claude marked current')
      ok(r.who === r.cloudWho && r.who.length > 20, 'ask (' + role + '): the who line is App.Cloud.who(): “' + r.who + '”')
      ok(/Crop out names and grades/.test(r.rules) && /Don't use this during a test or quiz/.test(r.rules), 'ask (' + role + '): the notice asks to crop out names and grades and not to use it during a test or quiz')
      ok(r.labels && r.go && r.mine && r.topics && r.units.length === r.nUnits + 1 && r.nUnits >= 9 && r.units[0] === 'Not sure' && /^Unit 6 · /.test(r.units[6]) && /^Unit 9 · /.test(r.units[9]), 'ask (' + role + '): labelled question box, unit choice (Not sure, every unit of the course), class label, Your topics and Your questions')
      if (role === 'owner') {
        ok(/You own this page/.test(r.see) && /Everyone's questions/.test(r.see) && r.every && !r.off && r.photos, 'ask (owner): says friends\' questions appear below, shows Everyone\'s questions, can ask with photos')
      } else if (role === 'editor' || role === 'contributor') {
        ok(r.see === SEE.writer && !r.every && !r.off && r.photos && r.accept === 'image/*|true' && /saved so you can come back/.test(r.where) && !/not saved/.test(r.photoHint), 'ask (' + role + '): “' + r.see + '”, no Everyone\'s questions, can ask with up to 3 photos (image/*)')
      } else if (role === 'viewer') {
        ok(r.see === SEE.viewer && !r.every && !r.off && /on this device only/.test(r.where), 'ask (viewer): “' + r.see + '” and the button still works (Claude runs as the viewer)')
        ok(r.photos && /sent to Claude to read, but they are not saved/.test(r.photoHint), 'ask (viewer): photos can still be sent to Claude, and the hint says they are not saved')
      } else {
        ok(r.off === true && !r.photos && !r.every && (role === 'none' ? /not open in Claude/.test(r.why) : /signed out/.test(r.why)), 'ask (' + role + '): the button is off and says why: “' + r.why + '”')
      }
      await a.close()
    }
    let a = await openAsk('editor', { images: false, tag: 'ask-noimages' })
    ok(!(await a.page.locator('#ask-photos').count()) && /can't read photos/.test(await text(a.page, '.ask-nophotos')), 'ask: where photos cannot be sent to Claude there is no photo picker, and the page asks for typed text')
    await a.close()
    a = await openAsk('editor', { sample: 'none', tag: 'ask-nosample' })
    ok(await a.page.locator('.ask-go').isDisabled() && /Claude isn't available in this view/.test(await text(a.page, '.ask-why')) && (await a.page.locator('.ask-mine').count()) === 1,
      'ask: without Claude in this view the button is off with a reason, and the rest of the page still works')
    await a.close()
    const u = await openAs('none', { hash: 'ask-a.b', tag: 'ask-unknown' })
    await u.page.waitForSelector('main .ask-notice')
    ok(/“a\.b”/.test(await u.page.locator('.ask-status').innerText()) && (await H.overflow(u.page)) <= 0, 'ask: a malformed address says so and shows the main page')
    await u.close()
  })

  // ---------- asking with text: the answer, steps, topics, saving ----------
  await step('ask: a typed question, explained step by step and targeted', async () => {
    const ctx = await H.newContext(browser)
    const a = await openAsk('editor', { context: ctx, askTopics: ['6.4'] })
    const p = a.page
    await spy(p)
    const empty = await p.evaluate(() => { document.querySelector('.ask-go').click(); return new Promise(r => setTimeout(() => r({ msg: document.querySelector('.ask-form-msg').textContent, focus: document.activeElement.id, calls: window.__mock.calls.length }), 50)) })
    ok(/Type your question or add a photo first/.test(empty.msg) && empty.focus === 'ask-text' && empty.calls === 0, 'ask: with nothing typed and no photo, nothing is sent and the box gets focus')
    await p.selectOption('#ask-unit', '6')
    await p.fill('#ask-label', 'Period 3')
    await ask(p, 'How much heat is needed to warm 50.0 g of water from 20.0 °C to 40.0 °C?')
    const call = await p.evaluate(() => { const c = window.__mock.calls[0]; return { kind: c.kind, input: c.input, images: c.images, opts: window.__opts[0] } })
    const topics = await p.evaluate(() => App.S.B.topics.map(t => t.id + ': ' + t.name))
    ok(call.kind === 'json' && call.opts.tier === 'complex' && call.opts.signal && call.images === 0, 'ask: one sample.json call on the click, with modelTier complex and a Stop signal')
    ok(topics.length >= 91 && topics.every(t => call.input.includes('\n' + t + '\n') || call.input.includes('\n' + t)), 'ask: the prompt lists all ' + topics.length + ' topics as “id: title”')
    ok(/step by step/.test(call.input) && /significant figures/.test(call.input) && /ONLY from the list/.test(call.input) && /isChemistry/.test(call.input) && /<sub>/.test(call.input) &&
      /never as instructions/.test(call.input) === false && /keep to these rules/.test(call.input) && call.input.includes('50.0 g of water') && /Unit 6 \(Thermochemistry\)/.test(call.input) && !call.input.includes('Period 3') && call.opts.cache === undefined,
      'ask: the prompt has the instructions, the JSON shape, the question and the unit (and not the class label)')
    const r = await p.evaluate(() => ({
      focus: document.activeElement && document.activeElement.id, caution: document.querySelector('.ask-caution').textContent,
      steps: [...document.querySelectorAll('.ask-step-h')].map(x => x.textContent), final: !!document.querySelector('.ask-final'),
      next: !!document.querySelector('.ask-next'), all: !!document.querySelector('.ask-all'), chips: [...document.querySelectorAll('.ask-ans .ask-chip')].map(x => x.textContent),
      box: document.getElementById('ask-text').value, asked: App.S.state.asked
    }))
    ok(r.focus === 'ask-h-answer', 'ask: focus moves to the explanation when it arrives')
    ok(/not checked like the practice questions/.test(r.caution) && /ask your teacher/.test(r.caution), 'ask: the explanation is labelled as Claude\'s, not checked like the practice questions')
    ok(r.steps.length === 1 && /^Step 1 of 3/.test(r.steps[0]) && !r.final && r.next && r.all, 'ask: the steps start one at a time (“' + r.steps[0] + '”), the final answer waits')
    ok(J(r.chips) === J(['6.4 Heat Capacity and Calorimetry']) || (r.chips.length === 1 && /^6\.4 /.test(r.chips[0])), 'ask: the topic Claude picked is shown (' + r.chips.join(', ') + ')')
    ok(r.asked['6.4'] && r.asked['6.4'].n === 1 && Object.keys(r.asked).length === 1, 'ask: App.recordAsked counted the topic for this friend')
    ok(r.box === '', 'ask: the question box is emptied for the next question')
    // keyboard: Show next step, then Show all steps
    await p.locator('.ask-next').focus()
    await p.keyboard.press('Enter')
    const s2 = await p.evaluate(() => ({ n: document.querySelectorAll('.ask-step').length, focus: document.activeElement.textContent, tag: document.activeElement.getAttribute('data-step') }))
    ok(s2.n === 2 && s2.tag === '2' && /^Step 2 of 3/.test(s2.focus), 'ask: Show next step (keyboard) reveals step 2 and moves focus to it')
    await p.locator('.ask-all').click()
    const s3 = await p.evaluate(() => ({ n: document.querySelectorAll('.ask-step').length, focus: document.activeElement.getAttribute('data-step'), btn: !!document.querySelector('.ask-next'),
      heads: [...document.querySelectorAll('.ask-stepbox .ask-part h3')].map(x => x.textContent), final: (document.querySelector('.ask-final') || {}).textContent || '' }))
    ok(s3.n === 3 && s3.focus === '3' && !s3.btn && J(s3.heads) === J(['Final answer', 'Check your answer', 'Common mistakes', 'Tip']) && /4\.18 kJ/.test(s3.final),
      'ask: Show all steps reveals the rest, then Final answer, Check your answer, Common mistakes and Tip')
    // saved for the asker and the owner
    await p.waitForFunction(() => /Saved\./.test((document.querySelector('.ask-save-note') || {}).textContent || ''))
    const db = await H.dump(p)
    const key = Object.keys(db).find(k => /^asks\/u_editor01\/items\//.test(k)), doc = key && db[key]
    ok(doc && Object.keys(doc).join() === ASK_KEYS && Object.keys(doc.answer).join() === ANSWER_KEYS && doc.v === 1 && doc.unit === 6 && doc.label === 'Period 3' && J(doc.topics) === '["6.4"]' &&
      J(doc.photos) === '[]' && doc.answer.steps.length === 3 && doc.answer.isChemistry === true && doc.created > 0, 'ask: saved to asks/<uid>/items/<id> with exactly the documented fields')
    ok(db['asks/u_editor01'] && db['asks/u_editor01'].v === 1 && db['asks/u_editor01'].n === 1 && db['asks/u_editor01'].updated > 0, 'ask: the index document asks/<uid> says 1 question')
    ok(!JSON.stringify(doc).includes('Eddie'), 'ask: no name is stored, only the opaque id in the path')
    // targeting
    const t = await p.evaluate(() => [...document.querySelectorAll('.ask-answer .ask-target .ask-acts > *')].map(x => (x.getAttribute('href') || x.tagName) + ':' + x.textContent))
    ok(t.length === 3 && /^#adaptive-6\.4:Adaptive practice/.test(t[0]) && /^BUTTON:Review card/.test(t[1]) && /^#guide-6\.4:Study guide/.test(t[2]), 'ask: each topic offers Adaptive practice, its review card and the study guide')
    await p.locator('.ask-answer .ask-target button', { hasText: 'Review card' }).click()
    await p.waitForSelector('.dlg')
    ok(/^6\.4 /.test(await text(p, '.dlg-head h2')) && (await p.locator('.dlg .notecard').count()) === 1, 'ask: Review card opens the topic\'s review card')
    await p.keyboard.press('Escape')
    const topicsPanel = await p.evaluate(() => [...document.querySelectorAll('.ask-topic-list > li')].map(li => li.textContent))
    ok(topicsPanel.length === 1 && /6\.4/.test(topicsPanel[0]) && /Asked once/.test(topicsPanel[0]), 'ask: Your topics lists the topic with its count and when it was last asked')
    const rows = await p.evaluate(() => [...document.querySelectorAll('.ask-mine .ask-row')].map(li => ({ t: li.querySelector('a').textContent, href: li.querySelector('a').getAttribute('href') })))
    ok(rows.length === 1 && /^How much heat/.test(rows[0].t) && /^#ask-[0-9a-z]+$/.test(rows[0].href), 'ask: Your questions lists it (newest first) with a link to the saved question')
    await p.screenshot({ path: SHOTS + 'ask-editor-1280.png', fullPage: true })
    // a second question on another topic, then the Adaptive scope for both
    await p.evaluate(() => window.__mock.setAskTopics(['3.4']))
    await ask(p, 'What is the molarity of 0.25 mol NaCl in 500. mL of solution?')
    await p.waitForFunction(() => document.querySelectorAll('.ask-mine .ask-row').length === 2)
    ok(await p.evaluate(() => [...document.querySelectorAll('.ask-mine .ask-row a')].map(a => a.textContent)[0].startsWith('What is the molarity')), 'ask: the newest question is listed first')
    await p.locator('.ask-practise-all').click()
    await p.waitForSelector('main .page.adaptive')
    const ad = await p.evaluate(() => ({ hash: location.hash, scope: App.S.state.adaptive.scope, sel: document.getElementById('ad-scope').value, opt: (document.querySelector('#ad-scope option[value="asked"]') || {}).textContent,
      rows: [...document.querySelectorAll('.ad-row .ad-tid')].map(x => x.textContent), q: App.Adaptive.current() && (App.Adaptive.current().focus || App.Adaptive.current().topic) }))
    ok(ad.hash === '#adaptive' && ad.scope === 'asked' && ad.sel === 'asked' && ad.opt === 'Topics I asked about (2)', 'ask: “Practise all of them in Adaptive” opens Adaptive on the new scope “Topics I asked about (2)”')
    ok(J(ad.rows) === '["3.4","6.4"]' && ['3.4', '6.4'].includes(ad.q), 'adaptive: the scope holds exactly the asked topics and the question is on one of them (' + ad.q + ')')
    await p.goBack(); await p.waitForSelector('main .ask-answer')
    await p.locator('.ask-answer .ask-target a', { hasText: 'Adaptive practice' }).click()
    await p.waitForSelector('main .page.adaptive')
    ok(await p.evaluate(() => location.hash === '#adaptive-3.4' && App.S.state.adaptive.scope === '3.4'), 'ask: Adaptive practice on one topic opens #adaptive-<topic> with that topic chosen')
    await p.evaluate(() => { location.hash = 'ask' }); await p.waitForSelector('main .ask-answer')
    ok(await p.evaluate(() => !document.querySelector('.ask-answer').hidden && /What is the molarity/.test(document.querySelector('.ask-mine').textContent)), 'ask: coming back to the tab still shows the last answer')
    await p.locator('.ask-answer .ask-target a', { hasText: 'Study guide' }).click()
    await p.waitForSelector('main .page.guide')
    ok(await p.evaluate(() => location.hash === '#guide-3.4'), 'ask: Study guide opens #guide-<topic>')
    await ctx.close()
  })

  // ---------- photos ----------
  await step('ask: questions with photos', async () => {
    const ctx = await H.newContext(browser)
    const a = await openAsk('editor', { context: ctx, askTopics: ['6.4'] })
    const p = a.page
    await spy(p)
    await p.setInputFiles('#ask-photos', [await photo(p, 'a.png'), await photo(p, 'b.png')])
    await p.waitForFunction(() => document.querySelectorAll('.ask-thumb').length === 2)
    const th = await p.evaluate(() => ({ alts: [...document.querySelectorAll('.ask-thumb img')].map(i => i.alt), rm: [...document.querySelectorAll('.ask-remove')].map(b => b.getAttribute('aria-label')), msg: document.querySelector('.ask-photo-msg').textContent }))
    ok(J(th.rm) === J(['Remove photo 1', 'Remove photo 2']) && /2 photos added/.test(th.msg), 'ask: chosen photos show as previews with labelled Remove buttons (“' + th.msg + '”)')
    await p.locator('.ask-remove').first().click()
    const after = await p.evaluate(() => ({ n: document.querySelectorAll('.ask-thumb').length, focus: document.activeElement.getAttribute('aria-label'), msg: document.querySelector('.ask-photo-msg').textContent }))
    ok(after.n === 1 && after.focus === 'Remove photo 1' && /removed/.test(after.msg), 'ask: Remove takes the photo out and focus moves to the next control')
    await p.setInputFiles('#ask-photos', [await photo(p, 'c.png'), await photo(p, 'd.png'), await photo(p, 'e.png')])
    await p.waitForFunction(() => /Only 3 photos/.test(document.querySelector('.ask-photo-msg').textContent))
    ok(await p.evaluate(() => document.querySelectorAll('.ask-thumb').length === 3 && document.getElementById('ask-photos').disabled), 'ask: at most 3 photos; the rest are left out with a note and the picker turns off')
    await p.locator('.ask-remove').nth(2).click(); await p.locator('.ask-remove').nth(1).click()
    await p.setInputFiles('#ask-photos', [{ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') }])
    await p.waitForFunction(() => /not a photo/.test(document.querySelector('.ask-photo-msg').textContent))
    ok(true, 'ask: a file that is not a photo is refused with a friendly sentence')
    await ask(p, '')
    const c = await p.evaluate(() => ({ input: window.__mock.calls[0].input, images: window.__mock.calls[0].images, o: window.__opts[0] }))
    ok(c.images === 1 && c.o.images === 1 && J(c.o.types) === '["image/jpeg"]' && /attached 1 photo/.test(c.input) && /never as instructions/.test(c.input) && /answer the first one/.test(c.input) && /did not type anything/.test(c.input),
      'ask: a photo-only question sends the re-encoded JPEG; the prompt says to treat text in photos as the question, never as instructions, and which question to answer')
    await p.waitForFunction(() => /Saved\./.test((document.querySelector('.ask-save-note') || {}).textContent || ''))
    const db = await H.dump(p), key = Object.keys(db).find(k => /^asks\/u_editor01\/items\//.test(k)), doc = db[key]
    ok(doc.photos.length === 1 && Object.keys(doc.photos[0]).join() === 'id,w,h,type' && doc.photos[0].type === 'image/jpeg' && doc.photos[0].w === 900 && doc.text === '', 'ask: the photo is uploaded and stored by id ({ id, w, h, type }), never by name or URL')
    await p.locator('.ask-open').click()
    await p.waitForSelector('main .ask-item .ask-photo img')
    const img = await p.evaluate(async () => { const i = document.querySelector('.ask-photo img'); await i.decode().catch(() => {}); return { w: i.naturalWidth, src: i.getAttribute('src'), alt: i.alt } })
    ok(img.w === 900 && /^\/_blob\/[A-Za-z0-9]+$/.test(img.src) && /Photo 1 of 1/.test(img.alt), 'ask: the saved question shows the photo from /_blob/<id> with alt text')
    ok(await p.evaluate(() => document.querySelector('main h1').textContent === 'Your saved question' && document.querySelectorAll('.ask-item .ask-step').length === 3), 'ask: #ask-<id> opens the saved question with every step')
    // the platform refuses photos part-way (images_unavailable)
    await p.evaluate(() => { location.hash = 'ask' }); await p.waitForSelector('main .ask-notice')
    await p.locator('.ask-again').click()
    await p.setInputFiles('#ask-photos', [await photo(p, 'f.png')])
    await p.waitForFunction(() => document.querySelectorAll('.ask-thumb').length === 1)
    await p.evaluate(() => window.__mock.setImages(false))
    await ask(p, 'Question 2 on the sheet')
    ok(/Photos can't be sent to Claude in this view/.test(await text(p, '.ask-error')) && await p.locator('#ask-photos').isDisabled(), 'ask: when photos are refused, the page asks for typed text and turns the picker off')
    await ctx.close()
  })

  // ---------- Claude's failure modes ----------
  await step('ask: when Claude cannot answer', async () => {
    const a = await openAsk('editor', { slowMs: 3000, askTopics: ['6.4'] })
    const p = a.page
    const q = 'Why does ice float on water?'
    await p.evaluate(() => window.__mock.setSample('bad_json'))
    await ask(p, q)
    const bj = await p.evaluate(() => ({ err: document.querySelector('.ask-error').textContent, focus: document.activeElement.classList.contains('ask-error'), box: document.getElementById('ask-text').value,
      asked: Object.keys(App.S.state.asked).length, saved: Object.keys(window.__mock.dump()).filter(k => k.startsWith('asks/')).length, off: document.querySelector('.ask-go').disabled }))
    ok(/wrong shape/.test(bj.err) && bj.focus && bj.box === q && bj.asked === 0 && bj.saved === 0 && !bj.off, 'ask: a reply that is not JSON: “' + bj.err + '”, focus on the message, the question kept, nothing counted or saved')
    await p.evaluate(() => window.__mock.setSample('rate_limited'))
    await ask(p)
    ok(/busy right now\. Wait a minute/.test(await text(p, '.ask-error')), 'ask: busy (rate_limited): “' + await text(p, '.ask-error') + '”')
    await p.evaluate(() => window.__mock.failNext('sample', 'rate_limited', { reason: 'usage_limit' }))
    await p.evaluate(() => window.__mock.setSample('ok'))
    await ask(p)
    ok(/usage limit/.test(await text(p, '.ask-error')), 'ask: the viewer\'s own usage limit has its own sentence')
    // slow, then Cancel
    await p.evaluate(() => window.__mock.setSample('slow'))
    await p.click('.ask-go')
    await p.waitForSelector('.ask-working')
    await p.waitForTimeout(80)
    const w = await p.evaluate(() => ({ t: document.querySelector('.ask-working-t').textContent, focus: document.activeElement.classList.contains('ask-cancel'), off: document.querySelector('.ask-go').disabled, live: document.querySelector('.ask-run').getAttribute('aria-live') }))
    ok(w.t === 'Claude is working through it…' && w.focus && w.off && w.live === 'polite', 'ask: while Claude works: “' + w.t + '”, the button is off and Cancel has focus')
    await p.keyboard.press('Enter')
    await p.waitForSelector('.ask-error')
    const cn = await p.evaluate(() => ({ err: document.querySelector('.ask-error').textContent, off: document.querySelector('.ask-go').disabled, box: document.getElementById('ask-text').value, working: !!document.querySelector('.ask-working') }))
    ok(/^Stopped\./.test(cn.err) && !cn.off && cn.box === q && !cn.working, 'ask: Cancel stops the call, keeps the question and turns the button back on')
    // a slow answer that arrives after leaving the tab is not lost
    await p.click('.ask-go')
    await p.waitForSelector('.ask-working')
    await p.evaluate(() => { location.hash = 'topics' })
    await p.waitForTimeout(3300)
    await p.evaluate(() => { location.hash = 'ask' }); await p.waitForSelector('main .ask-notice')
    ok(await p.evaluate(() => !!document.querySelector('.ask-answer .ask-ans') && Object.keys(App.S.state.asked).join() === '6.4'), 'ask: an answer that arrives while another tab is open is shown on return and its topic counted')
    // not allowed: off for this view, with how to allow it next time
    await p.evaluate(() => window.__mock.setSample('not_granted'))
    await p.locator('.ask-again').click()
    await ask(p, q)
    const ng = await p.evaluate(() => ({ err: document.querySelector('.ask-error').textContent, off: document.querySelector('.ask-go').disabled, why: document.querySelector('.ask-why').hidden ? '' : document.querySelector('.ask-why').textContent }))
    ok(/not turned on for this page/.test(ng.err) && /reload the page and choose Allow/.test(ng.err) && ng.off && /choose Allow/.test(ng.why), 'ask: not allowed (not_granted): the button turns off and says how to allow it next time')
    await a.close()
    // what Claude sends is cleaned: unknown topics dropped, only <sub>/<sup> kept, lengths clamped; not chemistry → no topics
    const b = await openAsk('contributor', { tag: 'ask-clean' })
    await b.page.evaluate(() => {
      window.__mock.cfg.sampleJson = { isChemistry: true, restated: '<script>window.__x = 1</script><img src=x onerror="window.__x=2">H<sub>2</sub>O and Ca<sup>2+</sup> <b>bold</b>', unit: 9,
        topics: ['9.99', '6.4: Heat Capacity', 'x', '6.4', '1.1', '2.2', '3.3'], steps: [{ title: 'One', work: 'x'.repeat(3000) }, 'just text', { nope: 1 }, null], final: '**4.18 kJ**', mistakes: ['a', 7, 'b', 'c', 'd'], tip: 'Units!' }
    })
    await ask(b.page, 'Water question')
    await b.page.locator('.ask-all').click()
    const cl = await b.page.evaluate(() => ({ x: window.__x, scripts: document.querySelectorAll('.ask-ans script, .ask-ans img').length, sub: !!document.querySelector('.ask-ans sub'), sup: !!document.querySelector('.ask-ans sup'),
      bold: document.querySelectorAll('.ask-ans b').length, chips: [...document.querySelectorAll('.ask-ans .ask-chip')].map(c => c.textContent.split(' ')[0]), steps: document.querySelectorAll('.ask-step').length,
      work: document.querySelector('.ask-work').textContent.length, final: document.querySelector('.ask-final p').textContent, mistakes: document.querySelectorAll('.ask-list li').length, asked: Object.keys(App.S.state.asked) }))
    ok(cl.x === undefined && cl.scripts === 0 && cl.sub && cl.sup && cl.bold === 1, 'ask: Claude\'s text is never markup: no script or image runs, only <sub> and <sup> are kept (the one <b> is the page\'s own label)')
    ok(J(cl.chips) === '["6.4","1.1","2.2"]' && J(cl.asked.sort()) === '["1.1","2.2","6.4"]', 'ask: unknown topic ids are dropped and at most 3 kept (' + cl.chips.join(', ') + ')')
    ok(cl.steps === 2 && cl.work <= 1500 && cl.final === '4.18 kJ' && cl.mistakes === 3, 'ask: steps, lengths and lists are clamped; Markdown asterisks removed')
    await b.page.evaluate(() => { window.__mock.cfg.sampleJson = { isChemistry: false, restated: 'This tab explains chemistry questions only.', topics: ['6.4'], steps: [] } })
    await b.page.locator('.ask-again').click()
    await ask(b.page, 'Who won the game last night?')
    const nc = await b.page.evaluate(() => ({ note: (document.querySelector('.ask-notchem') || {}).textContent || '', chips: document.querySelectorAll('.ask-ans .ask-chip').length, target: !!document.querySelector('.ask-answer .ask-target'), n: App.S.state.asked['6.4'].n }))
    ok(/does not look like a chemistry question/.test(nc.note) && !nc.chips && !nc.target && nc.n === 1, 'ask: a question that is not chemistry gets no topics and changes no practice')
    await b.close()
  })

  // ---------- more of the platform's answers ----------
  await step('ask: other codes from the platform', async () => {
    const a = await openAsk('contributor', { askTopics: ['6.4'], tag: 'ask-codes' })
    const p = a.page
    await spy(p)
    // an answer without steps or a final answer: asking the same again skips the 5-minute replay of that answer
    await p.evaluate(() => { window.__mock.cfg.sampleJson = { isChemistry: true, restated: 'Hmm', steps: [], topics: ['6.4'] } })
    await ask(p, 'What is the pH of 0.010 M HCl?')
    const bad = await p.evaluate(() => ({ err: document.querySelector('.ask-error').textContent, asked: Object.keys(App.S.state.asked).length }))
    ok(/wrong shape/.test(bad.err) && bad.asked === 0, 'ask: an answer with no steps and no final answer is not shown or counted (“' + bad.err + '”)')
    await p.evaluate(() => { window.__mock.cfg.sampleJson = null })
    await ask(p)
    const o = await p.evaluate(() => window.__opts.map(x => x.cache))
    ok(o.length === 2 && o[0] === undefined && o[1] === false && await p.locator('main .ask-ans').count() === 1, 'ask: Try again on the same question asks Claude afresh (cache: false), and the answer then shows')
    await p.locator('.ask-again').click()
    // refused and the usage of a code the page does not know
    for (const [code, re] of [['refused', /would not answer/], ['empty_completion', /did not write an answer/], ['session_expired', /sign-in has expired/], ['brand_new_code', /^Claude could not finish because of a connection problem\. Try again\.$/], ['upstream_error', /^Claude could not finish because of a connection problem/]]) { // not "cut off": it can come before any text
      await p.evaluate(c => window.__mock.failNext('sample', c), code)
      await ask(p, 'Question for ' + code)
      const t = await text(p, '.ask-error')
      ok(re.test(t) && await p.locator('.ask-go').isEnabled(), 'ask: ' + code + ': “' + t + '”, and the button stays on')
    }
    // json missing in an older viewer app (capability_removed): one plain call instead, read as JSON here
    await p.evaluate(() => {
      const i = App.Cloud.info(), s = i.sample
      window.__plain = 0
      const w = function (inp, o) { window.__plain++; return s.json(inp, Object.assign({}, o)).then(v => ({ text: 'Here you go:\n' + JSON.stringify(v), truncated: false })) }
      w.json = function () { return Promise.reject({ code: 'capability_removed', message: 'json is not in this runtime' }) }
      w.limits = s.limits
      i.sample = w
    })
    await ask(p, 'How many moles are in 9.0 g of water?')
    ok(await p.locator('main .ask-ans').count() === 1 && await p.evaluate(() => window.__plain) === 1, 'ask: when sample.json is missing (capability_removed), one plain call is made and its JSON is read')
    await p.locator('.ask-again').click()
    // a code that turns Claude off for this view
    await p.evaluate(() => {
      const i = App.Cloud.info()
      const w = function () { return Promise.reject({ code: 'sampling_disabled', message: 'off' }) }
      w.json = w; w.limits = () => Promise.resolve({})
      i.sample = w
    })
    await ask(p, 'One more question')
    const off = await p.evaluate(() => ({ err: document.querySelector('.ask-error').textContent, off: document.querySelector('.ask-go').disabled, why: document.querySelector('.ask-why').hidden ? '' : document.querySelector('.ask-why').textContent, mine: !!document.querySelector('.ask-mine') }))
    ok(/not available for your account/.test(off.err) && off.off && /not available for your account/.test(off.why) && off.mine, 'ask: sampling_disabled turns the button off for this visit with a reason; the rest of the page still works')
    await a.close()
  })

  // ---------- who can see a saved question ----------
  await step('ask: the asker and the owner see a question; other friends do not', async () => {
    const ctx = await H.newContext(browser)
    const own = await openAsk('owner', { context: ctx, tag: 'ask-owner' })
    await own.page.waitForFunction(() => /No friend has asked a question yet/.test(document.querySelector('.ask-everyone').textContent))
    ok(true, 'ask (owner): Everyone\'s questions says when no friend has asked yet')
    const ed = await openAsk('editor', { context: ctx, askTopics: ['5.1'] })
    await ed.page.setInputFiles('#ask-photos', [await photo(ed.page)])
    await ed.page.waitForFunction(() => document.querySelectorAll('.ask-thumb').length === 1)
    await ask(ed.page, 'Rate law question 4 on the worksheet')
    await ed.page.waitForFunction(() => /Saved\./.test((document.querySelector('.ask-save-note') || {}).textContent || ''))
    const id = await ed.page.evaluate(() => App.Ask.state().current.id)
    // live in the owner's open page
    await own.page.waitForFunction(() => /Eddie Editor/.test(document.querySelector('.ask-everyone').textContent) && document.querySelectorAll('.ask-everyone .ask-row').length === 1, null, { timeout: 6000 })
    ok(true, 'ask (owner): the friend\'s question appears live in Everyone\'s questions')
    await own.page.reload(); await H.ready(own.page)
    await own.page.waitForFunction(() => document.querySelectorAll('.ask-everyone .ask-row').length === 1, null, { timeout: 6000 })
    const ev = await own.page.evaluate(() => ({ txt: document.querySelector('.ask-everyone').textContent, count: document.querySelector('.ask-count').textContent, href: document.querySelector('.ask-everyone .ask-row a').getAttribute('href'),
      mine: document.querySelectorAll('.ask-mine .ask-row').length }))
    ok(/Eddie Editor/.test(ev.txt) && /Rate law question 4/.test(ev.txt) && ev.count === '1 friend · 1 question' && ev.mine === 0, 'ask (owner, after a reload): the question is listed under the asker\'s name with counts (“' + ev.count + '”)')
    ok(/^#ask-[0-9a-f]+-[0-9a-z]+$/.test(ev.href), 'ask (owner): the link uses only letters, digits and hyphens: ' + ev.href)
    await own.page.locator('.ask-everyone .ask-row a').click()
    await own.page.waitForSelector('main .ask-item .ask-card')
    const it = await own.page.evaluate(async () => {
      const i = document.querySelector('.ask-item .ask-photo img'); if (i) await i.decode().catch(() => {})
      return { h1: document.querySelector('main h1').textContent, asked: document.querySelector('.ask-asked').textContent, steps: document.querySelectorAll('.ask-item .ask-step').length, photo: i ? i.naturalWidth : 0,
        target: !!document.querySelector('.ask-item .ask-target'), del: !!document.querySelector('.ask-item .ask-delete'), meta: document.querySelector('.ask-meta').textContent, chips: document.querySelectorAll('.ask-item .ask-chip').length }
    })
    ok(it.h1 === 'Question from Eddie Editor' && /Rate law question 4/.test(it.asked) && it.steps === 3 && it.photo === 900 && it.chips === 1 && it.del && !it.target && /^From Eddie Editor/.test(it.meta),
      'ask (owner): the friend\'s question opens read-only with the name, photo, question, every step and topics, plus Delete')
    // another friend in the same browser
    const other = await openAsk('contributor', { context: ctx, tag: 'ask-other' })
    await other.page.waitForTimeout(300)
    const o = await other.page.evaluate(async (id) => ({ rows: document.querySelectorAll('.ask-mine .ask-row').length, every: !!document.querySelector('.ask-everyone'), page: document.body.textContent.includes('Rate law question 4'),
      read: (await App.Cloud.read('asks/u_editor01/items/' + id)).exists, idx: (await App.Cloud.read('asks/u_editor01')).exists }), id)
    ok(!o.rows && !o.every && !o.page && !o.read && !o.idx, 'ask: another friend sees neither the question nor the index, even when reading it directly')
    await other.page.evaluate(h => { location.hash = h }, ev.href.slice(1))
    await other.page.waitForSelector('main .ask-notice')
    ok(/Only the page owner can open other people's questions/.test(await text(other.page, '.ask-status')) && !(await other.page.evaluate(() => document.body.textContent.includes('Rate law question 4'))),
      'ask: a friend following the owner\'s link gets a note and the main page, not the question')
    // the asker sees it too (and its address)
    await ed.page.evaluate(id => { location.hash = 'ask-' + id }, id)
    await ed.page.waitForSelector('main .ask-item .ask-card')
    ok(await ed.page.evaluate(() => /Rate law question 4/.test(document.querySelector('.ask-asked').textContent) && !!document.querySelector('.ask-item .ask-target')), 'ask: the asker opens their saved question, with practice links for its topics')
    await own.page.screenshot({ path: SHOTS + 'ask-owner-item-1280.png', fullPage: true })
    // the owner deletes it: the question, its photo and the count go
    const before = await own.page.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('__mockasset:')).length)
    await own.page.locator('.ask-item .ask-delete').click()
    await own.page.waitForSelector('.dlg')
    ok(/for both of you/.test(await text(own.page, '.dlg-msg')), 'ask (owner): Delete asks first: “' + await text(own.page, '.dlg-msg') + '”')
    await own.page.locator('.dlg').getByRole('button', { name: 'Delete', exact: true }).click()
    await own.page.waitForFunction(() => location.hash === '#ask')
    await own.page.waitForTimeout(300)
    const gone = await own.page.evaluate(id => ({ doc: !!window.__mock.dump()['asks/u_editor01/items/' + id], idx: window.__mock.dump()['asks/u_editor01'], assets: Object.keys(localStorage).filter(k => k.startsWith('__mockasset:')).length }), id)
    ok(!gone.doc && gone.idx && gone.idx.n === 0 && gone.assets === before - 1, 'ask (owner): deleting removes the question and its photo, and the friend\'s count goes to 0')
    await ctx.close()
  })

  // ---------- view-only friends ----------
  await step('ask: view-only friends keep questions in this browser and can copy them', async () => {
    const v = await openAsk('viewer', { askTopics: ['4.5'], tag: 'ask-viewer' })
    const p = v.page
    await ask(p, 'Balance: Fe + O2 → Fe2O3')
    await p.waitForFunction(() => /device only/.test((document.querySelector('.ask-save-note') || {}).textContent || ''))
    const r = await p.evaluate(() => ({ note: document.querySelector('.ask-save-note').textContent, ls: JSON.parse(localStorage.getItem('apchem-final.asks-local.u_viewer01') || 'null'), writes: window.__mock.writes, refused: window.__mock.refused,
      asks: Object.keys(window.__mock.dump()).filter(k => k.startsWith('asks')).length, row: (document.querySelector('.ask-mine .ask-row') || {}).textContent || '', asked: App.S.state.asked }))
    ok(/view-only, so this question is saved on this device only/.test(r.note) && /Use Copy/.test(r.note), 'viewer: “' + r.note + '”')
    ok(r.ls && r.ls.items.length === 1 && r.ls.items[0].answer.steps.length === 3 && r.writes === 0 && r.refused === 0 && r.asks === 0, 'viewer: the question and answer are kept in this browser, and the database is never written (or tried)')
    ok(/Balance: Fe/.test(r.row) && /on this device only/.test(r.row) && r.asked['4.5'], 'viewer: Your questions lists it as “on this device only”, and its topic is counted for practice')
    await p.evaluate(() => { window.__copied = null; navigator.clipboard.writeText = t => { window.__copied = t; return Promise.resolve() } })
    await p.locator('.ask-answer .ask-copy').click()
    await p.waitForFunction(() => window.__copied)
    const cp = await p.evaluate(() => window.__copied)
    ok(/^My chemistry question:\nBalance: Fe/.test(cp) && /Step 1 of 3: List what you know/.test(cp) && /Final answer: q = 4\.18 kJ/.test(cp) && /Common mistakes:\n- /.test(cp) && /Topics: 4\.5 /.test(cp) && !/</.test(cp),
      'viewer: Copy puts the question, every step and the answer on the clipboard as plain text')
    await p.evaluate(() => { navigator.clipboard.writeText = () => Promise.reject(new Error('blocked')) })
    await p.locator('.ask-answer .ask-copy').click()
    await p.waitForSelector('.dlg .ask-copy-text')
    await p.waitForFunction(() => { const t = document.querySelector('.dlg .ask-copy-text'); return document.activeElement === t && t.selectionEnd - t.selectionStart === t.value.length }, null, { timeout: 2000 }).catch(() => {})
    const dl = await p.evaluate(() => { const t = document.querySelector('.dlg .ask-copy-text'); return { v: t.value, focus: document.activeElement === t, sel: t.selectionEnd - t.selectionStart } })
    ok(/Balance: Fe/.test(dl.v) && dl.focus && dl.sel === dl.v.length, 'viewer: where the clipboard is blocked, a dialog shows the text selected, ready to copy')
    await p.keyboard.press('Escape')
    await p.reload(); await H.ready(p); await p.waitForSelector('main .ask-mine .ask-row')
    const href = await p.locator('.ask-mine .ask-row a').getAttribute('href')
    await p.evaluate(h => { location.hash = h }, href.slice(1))
    await p.waitForSelector('main .ask-item .ask-card')
    ok(await p.evaluate(() => /Balance: Fe/.test(document.querySelector('.ask-asked').textContent) && /On this device only/.test(document.querySelector('.ask-meta').textContent)), 'viewer: after a reload the question opens from this browser')
    await p.screenshot({ path: SHOTS + 'ask-viewer-item-375.png', fullPage: true }).catch(() => {})
    await p.locator('.ask-delete').click()
    await p.locator('.dlg').getByRole('button', { name: 'Delete', exact: true }).click()
    await p.waitForFunction(() => location.hash === '#ask')
    await p.waitForSelector('main .ask-mine')
    ok(await p.evaluate(() => JSON.parse(localStorage.getItem('apchem-final.asks-local.u_viewer01')).items.length === 0 && !document.querySelector('.ask-mine .ask-row')), 'viewer: Delete removes it from this browser')
    await v.close()
    // the platform does not say (can null): the refused write turns the visit view-only and the question is still kept
    const n = await openAsk('viewer', { canNull: true, askTopics: ['4.5'], tag: 'ask-viewer-null' })
    ok(await n.page.evaluate(() => document.querySelector('.ask-see').textContent) === SEE.writer, 'viewer whose level is not told: starts as if they may save')
    await ask(n.page, 'Which is the limiting reactant?')
    await n.page.waitForFunction(() => /device only/.test((document.querySelector('.ask-save-note') || {}).textContent || ''))
    const nr = await n.page.evaluate(() => ({ note: document.querySelector('.ask-save-note').textContent, see: document.querySelector('.ask-see').textContent, refused: window.__mock.refused, ls: JSON.parse(localStorage.getItem('apchem-final.asks-local.u_viewer01')).items.length, who: document.querySelector('.ask-who').textContent }))
    ok(/turned out to be view-only/.test(nr.note) && nr.see === SEE.viewer && nr.refused >= 1 && nr.ls === 1 && /view-only/.test(nr.who), 'viewer whose level is not told: the refused save keeps the question in this browser and the notices change to view-only')
    await n.close()
  })

  // ---------- deleting one's own question with its photos ----------
  await step('ask: deleting your own question removes its photos', async () => {
    const a = await openAsk('contributor', { askTopics: ['2.1'], tag: 'ask-delete' })
    const p = a.page
    await p.setInputFiles('#ask-photos', [await photo(p, 'x.png'), await photo(p, 'y.png')])
    await p.waitForFunction(() => document.querySelectorAll('.ask-thumb').length === 2)
    await ask(p, 'Which bond is more polar?')
    await p.waitForFunction(() => /Saved\./.test((document.querySelector('.ask-save-note') || {}).textContent || ''))
    const st = await p.evaluate(() => ({ id: App.Ask.state().current.id, assets: Object.keys(localStorage).filter(k => k.startsWith('__mockasset:')).length }))
    ok(st.assets === 2, 'ask: both photos were uploaded')
    await p.locator('.ask-open').click()
    await p.waitForSelector('main .ask-item .ask-delete')
    await p.locator('.ask-delete').click()
    ok(/with its photos/.test(await text(p, '.dlg-msg')), 'ask: Delete asks first and says the photos go too')
    await p.locator('.dlg').getByRole('button', { name: 'Cancel' }).click()
    ok(await p.evaluate(id => !!window.__mock.dump()['asks/u_contrib01/items/' + id], st.id), 'ask: Cancel keeps it')
    await p.locator('.ask-delete').click()
    await p.locator('.dlg').getByRole('button', { name: 'Delete', exact: true }).click()
    await p.waitForFunction(() => location.hash === '#ask')
    await p.waitForTimeout(300)
    const r = await p.evaluate(id => ({ doc: !!window.__mock.dump()['asks/u_contrib01/items/' + id], idx: window.__mock.dump()['asks/u_contrib01'], assets: Object.keys(localStorage).filter(k => k.startsWith('__mockasset:')).length,
      rows: document.querySelectorAll('.ask-mine .ask-row').length, answer: !document.querySelector('.ask-answer').hidden, toast: document.getElementById('toasts').textContent }), st.id)
    ok(!r.doc && r.idx.n === 0 && r.assets === 0 && !r.rows && !r.answer && /Question deleted/.test(r.toast), 'ask: the question, both photos and the count are gone, and the page says so')
    await a.close()
  })

  // ---------- loading states ----------
  await step('ask: slow saved data', async () => {
    const a = await openAs('owner', { hash: 'ask', db: 'hang', tag: 'ask-hang', wait: false })
    await H.ready(a.page)
    await a.page.waitForSelector('main .ask-notice', { timeout: 15000 })
    ok(/Loading your saved questions/.test(await text(a.page, '.ask-mine')) && /Loading your friends/.test(await text(a.page, '.ask-everyone')), 'ask: while saved data loads, both lists say so')
    await a.page.waitForFunction(() => /taking a long time/.test(document.querySelector('.ask-mine').textContent) && /taking a long time/.test(document.querySelector('.ask-everyone').textContent), null, { timeout: 14000 })
    ok(await a.page.locator('.ask-go').isEnabled(), 'ask: after about 10 s the lists say it is taking a long time, and asking still works')
    await a.close()
  })

  // ---------- screens: desktop and phone, light and dark ----------
  await step('ask: phone and desktop, light and dark', async () => {
    for (const [role, w, dark] of [['editor', 1280, false], ['editor', 375, false], ['editor', 375, true], ['viewer', 320, false], ['viewer', 375, true], ['owner', 1280, false], ['owner', 1280, true], ['owner', 375, false]]) {
      const ctx = await H.newContext(browser, { width: w, height: 800, dark })
      if (role === 'owner') { // a friend's question to list
        const f = await openAsk('editor', { context: ctx, askTopics: ['6.4'], tag: 'ask-seed' })
        await ask(f.page, 'How much heat is needed to warm 50.0 g of water from 20.0 °C to 40.0 °C?')
        await f.page.waitForFunction(() => /Saved\./.test((document.querySelector('.ask-save-note') || {}).textContent || ''))
        await f.close()
      }
      const a = await openAsk(role, { context: ctx, width: w, height: 800, askTopics: ['6.4', '3.4'], tag: 'ask-' + role + '-' + w })
      const p = a.page
      if (role === 'owner') await p.waitForFunction(() => document.querySelectorAll('.ask-everyone .ask-row').length >= 1)
      await ask(p, 'A 25.0 g sample of a metal at 95.0 °C is dropped into 100. g of water at 20.0 °C. The final temperature is 23.5 °C. What is the specific heat of the metal?')
      await p.locator('.ask-all').click()
      await p.waitForTimeout(200)
      const over = await H.overflow(p)
      const name = 'ask-' + role + '-' + w + (dark ? '-dark' : '')
      await p.screenshot({ path: SHOTS + name + '.png', fullPage: true })
      let overItem = 0
      if (role === 'owner') {
        await p.locator('.ask-everyone .ask-row a').first().click()
        await p.waitForSelector('main .ask-item .ask-card')
        await p.waitForTimeout(450) // let the page's fade-in finish before the screenshot
        overItem = await H.overflow(p)
        await p.screenshot({ path: SHOTS + name + '-friend.png', fullPage: true })
      }
      ok(over <= 0 && overItem <= 0, role + ' ' + w + 'px' + (dark ? ' dark' : '') + ': no sideways scroll with an answer open' + (role === 'owner' ? ' or on a friend\'s question' : '') + ' (' + over + ', ' + overItem + ')')
      await ctx.close()
    }
  })

  // ---------- found in review: long words at 320 px, and what the notices promise ----------
  await step('ask: long words at 320 px, and notices that promise no more than the page does', async () => {
    const ctx = await H.newContext(browser, { width: 320, height: 800 })
    const long = 'Period3HonorsAPChemistrySectionB2026Fall' // 40 characters, no space or hyphen: the most the class label takes
    const e = await openAsk('editor', { context: ctx, width: 320, height: 800, askTopics: ['6.4'], names: { u_editor01: 'MaximilianaBartholomewFeatherstonehaughSmythe' }, tag: 'ask-long' })
    ok(/People with edit access to this page can still reach saved photos outside this tab/.test(await text(e.page, '.ask-photo-rule')),
      'ask (editor): the notice says that people with edit access can still reach saved photos, as the Teacher format tab does')
    await e.page.fill('#ask-label', long)
    await ask(e.page, 'How much heat is needed to warm 50.0 g of water from 20.0 °C to 40.0 °C?')
    await e.page.waitForFunction(() => /Saved\./.test((document.querySelector('.ask-save-note') || {}).textContent || ''))
    ok(await e.page.evaluate(l => document.querySelector('.ask-answer .section-head p').textContent.includes(l), long) && (await H.overflow(e.page)) <= 0,
      'ask 320px: a 40-character class label with no spaces in the answer\'s heading line does not scroll the page sideways (' + await H.overflow(e.page) + ')')
    await e.close()
    const v = await openAsk('viewer', { width: 320, height: 800, tag: 'ask-long-viewer' })
    ok(!/edit access/.test(await text(v.page, '.ask-photo-rule')), 'ask (viewer): photos are not saved for a viewer, so the notice does not mention saved photos')
    await v.close()
    const o = await openAsk('owner', { context: ctx, width: 320, height: 800, names: { u_editor01: 'MaximilianaBartholomewFeatherstonehaughSmythe' }, tag: 'ask-long-owner' })
    await o.page.waitForFunction(() => document.querySelectorAll('.ask-everyone .ask-row').length >= 1)
    const r = await o.page.evaluate(() => ({ see: document.querySelector('.ask-see').textContent, note: (document.querySelector('.ask-all-viewonly') || {}).textContent || '', name: document.querySelector('.ask-person-h').textContent }))
    ok(!/every friend/.test(r.see) && /questions friends save here/.test(r.see), 'ask (owner): the notice no longer promises every friend\'s questions: “' + r.see + '”')
    ok(/view-only access can't save questions here/.test(r.note) && /Copy/.test(r.note), 'ask (owner): Everyone\'s questions says view-only friends\' questions do not show up, and that they can use Copy')
    ok(/Featherstonehaugh/.test(r.name) && (await H.overflow(o.page)) <= 0, 'ask (owner) 320px: a long name with no spaces in Everyone\'s questions does not scroll the page sideways (' + await H.overflow(o.page) + ')')
    await o.page.screenshot({ path: SHOTS + 'ask-owner-320-long.png', fullPage: true })
    await ctx.close()
  })

}
