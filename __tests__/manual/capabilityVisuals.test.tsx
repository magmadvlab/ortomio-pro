import React from 'react'
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { renderToStaticMarkup } from 'react-dom/server'
import { PathnameContext } from 'next/dist/shared/lib/hooks-client-context.shared-runtime'
import { CAPABILITIES } from '@/config/capabilities'
import { CapabilityBadge, CapabilityPageBadge } from '@/components/capabilities/CapabilityVisuals'

const banner = (path: string) => renderToStaticMarkup(
  <PathnameContext.Provider value={path}><CapabilityPageBadge /></PathnameContext.Provider>,
)

test('menu e pagine anche annidate non espongono lo stato tecnico né un banner vuoto', () => {
  for (const item of CAPABILITIES) {
    const badge = renderToStaticMarkup(<CapabilityBadge capability={item} />)
    if (item.maturity === 'simulation') assert.match(badge, />Simulazione</)
    else assert.equal(badge, '', item.id)
    if (!item.route) continue
    for (const path of [item.route, item.route + '/dettaglio']) {
      if (item.maturity === 'simulation') assert.match(banner(path), /Simulazione/)
      else assert.equal(banner(path), '', path)
    }
  }
})

test('una pagina di simulazione mostra avviso e descrizione anche sotto un modulo normale', () => {
  const simulated = CAPABILITIES.find(c => c.id === 'drone-reference')!
  const route = '/app/diary/prova-simulazione'
  CAPABILITIES.push({ ...simulated, route })
  try {
    const html = banner(route + '/dettaglio')
    assert.match(html, /Simulazione/)
    assert.ok(html.includes(simulated.description))
  } finally {
    CAPABILITIES.pop()
  }
})

test('interfaccia e guida pubblica non reintroducono etichette Beta scritte a mano', () => {
  for (const dir of ['app','components','docs/manual','public/docs/manual']) {
    for (const name of readdirSync(dir, { recursive: true, encoding: 'utf8' })) {
      if (!/\.(tsx|jsx|md)$/.test(name)) continue
      const path = join(dir, name)
      const content = readFileSync(path, 'utf8')
      assert.doesNotMatch(content, /\bbeta\b/i, path)
    }
  }
  assert.match(readFileSync('components/smart/IntegratedSmartHub.tsx','utf8'), /risultati simulati/i)
  assert.match(readFileSync('components/landing/sections/DecisionScenario.tsx','utf8'), /Irrigazione · Esempio/)
})
