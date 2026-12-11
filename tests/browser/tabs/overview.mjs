// Checks for the overview tab (#overview). Called by tests/browser/e2e-tabs.mjs; only this tab's builder edits this file.
// ctx: { browser, page (desktop, on the site), URL, SHOTS, ok(cond, msg), step(label, fn), errors, fresh({ width, height, dark, tag }) → new page with empty storage }
export async function run ({ page, URL, SHOTS, ok, fresh }) {
  await page.evaluate(() => { location.hash = 'overview' })
  await page.waitForSelector('main .page.overview')
  ok((await page.locator('main h1').innerText()) === 'Your results', 'overview: the tab opens with its heading')
  await page.screenshot({ path: SHOTS + 'tab-overview.png', fullPage: true })
  const phone = await fresh({ width: 375, height: 800, tag: 'overview-phone' })
  await phone.goto(URL + '#overview')
  await phone.waitForSelector('main .page.overview')
  ok(await phone.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth) <= 0, 'overview: no sideways scroll at 375 px')
  await phone.screenshot({ path: SHOTS + 'tab-overview-375.png', fullPage: true })
  await phone.context().close()
}
