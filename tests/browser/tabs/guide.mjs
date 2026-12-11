// Checks for the guide tab (#guide). Called by tests/browser/e2e-tabs.mjs; only this tab's builder edits this file.
// ctx: { browser, page (desktop, on the site), URL, SHOTS, ok(cond, msg), step(label, fn), errors, fresh({ width, height, dark, tag }) → new page with empty storage }
export async function run ({ page, URL, SHOTS, ok, fresh }) {
  await page.evaluate(() => { location.hash = 'guide' })
  await page.waitForSelector('main .page.guide')
  ok((await page.locator('main h1').innerText()) === 'Study guide', 'guide: the tab opens with its heading')
  await page.screenshot({ path: SHOTS + 'tab-guide.png', fullPage: true })
  const phone = await fresh({ width: 375, height: 800, tag: 'guide-phone' })
  await phone.goto(URL + '#guide')
  await phone.waitForSelector('main .page.guide')
  ok(await phone.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth) <= 0, 'guide: no sideways scroll at 375 px')
  await phone.screenshot({ path: SHOTS + 'tab-guide-375.png', fullPage: true })
  await phone.context().close()
}
