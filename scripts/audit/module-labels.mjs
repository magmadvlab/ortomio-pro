import assert from 'node:assert/strict'

// Use a fresh browser context signed in to the local PRO fixture, with external traffic blocked.
export async function checkModuleLabels(page, origin) {
  const base = new URL(origin)
  assert.equal(base.hostname, '127.0.0.1')
  const routes = [
    'diary', 'export', 'mechanical-work', 'nutrition', 'certifications', 'planner',
    'irrigation', 'ndvi', 'prescription-maps', 'smart', 'satellite-config',
  ]
  const checkText = async () => {
    const text = await page.locator('body').innerText()
    assert.doesNotMatch(text, /\bbeta\b|Timeline canonica di attività ed esiti|Application error/i, page.url())
    return text
  }
  for (const route of routes) {
    await page.setViewportSize({ width: 1440, height: 850 })
    const path = '/app/' + route
    const response = await page.goto(base.origin + path, { waitUntil: 'domcontentloaded' })
    assert.equal(response.status(), 200, path)
    const menu = page.getByRole('button', { name: 'Menu', exact: true }).first()
    await menu.waitFor()
    await page.locator('main').getByRole('heading').first().waitFor()
    assert.equal(new URL(page.url()).pathname, path)
    if (route === 'prescription-maps') {
      await page.getByRole('button', { name: 'Chiudi introduzione' }).click()
    }
    for (const width of [1440, 375]) {
      await page.setViewportSize({ width, height: 850 })
      await menu.click()
      const search = page.getByLabel('Cerca una sezione')
      await search.waitFor()
      await checkText()
      await page.keyboard.press('Escape')
      await search.waitFor({ state: 'hidden' })
      await checkText()
    }
    console.log('PASS', path)
  }
  for (const path of ['/', '/privacy', '/terms']) {
    const response = await page.goto(base.origin + path)
    assert.equal(response.status(), 200, path)
    const content = await checkText()
    if (path === '/') assert.match(content, /Irrigazione · Esempio/i)
    console.log('PASS', path)
  }
}
