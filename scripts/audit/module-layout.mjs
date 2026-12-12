import assert from 'node:assert/strict'

const pages = [
  ['mechanical-work', 'Lavorazioni'], ['diary', 'Diario'],
  ['nutrition', 'Nutrizione'], ['export', 'Export'],
  ['certifications', 'Certificazioni'], ['planner', 'Planner'],
]

/** Use a Playwright page signed in to a local test tenant with all six sections. */
export async function checkModuleLayout(page, selection = pages) {
  const { hostname, origin } = new URL(page.url())
  assert.ok(['127.0.0.1', 'localhost'].includes(hostname))
  const failures = []
  for (const [route, query] of selection) {
    for (const width of [1440, 375]) {
      await page.setViewportSize({ width, height: 850 })
      await page.getByRole('button', { name: 'Menu', exact: true }).click()
      await page.getByLabel('Cerca una sezione').fill(query)
      const link = page.locator('dialog a[href="/app/' + route + '"]')
      await link.click()
      await page.waitForURL(origin + '/app/' + route)
      const main = page.locator('main')
      await main.getByRole('heading').first().waitFor()
      await page.evaluate(() => document.fonts.ready.then(() => true))
      for (const size of width === 375 ? [375, 320, 768] : [1440]) {
        await page.setViewportSize({ width: size, height: 850 })
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
        const measured = await page.evaluate(() => document.documentElement.scrollWidth)
        if (measured > size) failures.push({ route, size, measured })
      }
    }
    console.log(route, 'checked')
  }
  assert.deepEqual(failures, [])
}

export const integrationPages = [
  ['irrigation', 'Irrigazione'],
  ['prescription-maps', 'Prescription Maps'], ['smart', 'Smart Hub'],
]

// Profilo ordinario PRO in locale, senza provider Sentinel configurato.
export async function checkLocalIntegrationMenu(page) {
  await checkModuleLayout(page, integrationPages)
  await page.getByRole('button', { name: 'Menu', exact: true }).click()
  const dialog = page.locator('dialog')
  await page.getByLabel('Cerca una sezione').fill('')
  await dialog.locator('a[href="/app/irrigation"]').waitFor()
  for (const route of ['satellite-config', 'ndvi']) {
    assert.equal(await dialog.locator('a[href="/app/' + route + '"]').count(), 0, route)
  }
  await page.keyboard.press('Escape')
}
