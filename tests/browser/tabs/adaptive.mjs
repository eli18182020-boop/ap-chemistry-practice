// Checks for the adaptive tab (#adaptive). Called by tests/browser/e2e-tabs.mjs; only this tab's builder edits this file.
// ctx: { browser, page (desktop, on the site), URL, SHOTS, ok(cond, msg), step(label, fn), errors, fresh({ width, height, dark, tag }) → new page with empty storage }
export async function run ({ page, URL, SHOTS, ok, fresh }) {
  await page.evaluate(() => { location.hash = 'adaptive' })
  await page.waitForSelector('main .page.adaptive')
  ok((await page.locator('main h1').innerText()) === 'Adaptive practice', 'adaptive: the tab opens with its heading')
  await page.screenshot({ path: SHOTS + 'tab-adaptive.png', fullPage: true })
  const phone = await fresh({ width: 375, height: 800, tag: 'adaptive-phone' })
  await phone.goto(URL + '#adaptive')
  await phone.waitForSelector('main .page.adaptive')
  ok(await phone.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth) <= 0, 'adaptive: no sideways scroll at 375 px')
  await phone.screenshot({ path: SHOTS + 'tab-adaptive-375.png', fullPage: true })
  await phone.context().close()
}
