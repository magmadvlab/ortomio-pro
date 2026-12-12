import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { accountGemini, encryptAPISecret } from '../../services/apiConfiguration.server'

test('Gemini requests select only the active personal key and never substitute the server key', async () => {
  const previous = process.env.API_CONFIGURATION_ENCRYPTION_KEY
  try {
    process.env.API_CONFIGURATION_ENCRYPTION_KEY = 'ab'.repeat(32)
    const encrypted = encryptAPISecret('fixture-key', 'owner')
    const filters = new Map<string, unknown>()
    let data: { api_key_encrypted: string, config: {model: string} } | null = null
    const db = { from: () => ({
      select() { return this },
      eq(field: string, value: unknown) { filters.set(field, value); return this },
      order() { return this },
      limit() { return this },
      async maybeSingle() { return { data, error: null } },
    }) }
    assert.equal(await accountGemini(db as never, 'owner'), null)
    assert.deepEqual(Object.fromEntries(filters), { user_id: 'owner', service_name: 'ai_gemini', is_active: true })
    data = { api_key_encrypted: encrypted, config: { model: 'test-model' } }
    assert.deepEqual(await accountGemini(db as never, 'owner'), {key: 'fixture-key', model: 'test-model'})
    await assert.rejects(accountGemini(db as never, 'other'))
    for (const route of ['chat','generate','diagnose','recipe']) {
      const source = readFileSync('app/api/ai/' + route + '/route.ts', 'utf8')
      assert.doesNotMatch(source, /process\.env\.GEMINI_API_KEY/)
      assert.match(source, /account(?:Gemini|Provider)\(getSupabaseClient\(\), user.id(?:, provider)?\)/)
      assert.match(source, /personal_key_required/)
    }
  } finally {
    if (previous === undefined) delete process.env.API_CONFIGURATION_ENCRYPTION_KEY
    else process.env.API_CONFIGURATION_ENCRYPTION_KEY = previous
  }
})
