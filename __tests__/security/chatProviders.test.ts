import { test } from 'node:test'
import assert from 'node:assert/strict'
import { chatCompletion } from '../../services/chatCompletion.server'
import { chatProviders, isChatProvider, type ChatProvider } from '../../lib/ai/personalProviders'

test('each chat adapter transmits the selected model and photo only to its own provider', async t => {
  const hosts = {
    ai_anthropic:'api.anthropic.com', ai_openai:'api.openai.com', ai_nvidia:'integrate.api.nvidia.com',
    ai_openrouter:'openrouter.ai', ai_mistral:'api.mistral.ai', ai_groq:'api.groq.com',
  }
  assert.equal(isChatProvider('toString'), false)
  const mock = t.mock.method(globalThis, 'fetch', async () =>
    Response.json({choices:[{message:{content:'ok'}}], content:[{type:'text',text:'ok'}]}))
  for (const id of Object.keys(chatProviders) as ChatProvider[]) {
    if (id === 'ai_gemini') continue
    const reply = await chatCompletion(id, 'synthetic', 'fixture/my-model', [{role:'user',parts:[
      {text:'test'}, {inlineData:{mimeType:'image/jpeg', data:'AA=='}},
    ]}])
    assert.equal(reply,'ok')
    const [url, options] = mock.mock.calls.at(-1)!.arguments
    assert.equal(new URL(String(url)).hostname, hosts[id])
    assert.equal(options?.redirect,'error')
    const payload = JSON.parse(String(options?.body))
    assert.equal(payload.model,'fixture/my-model')
    assert.match(JSON.stringify(payload.messages), /AA==/)
    assert.doesNotMatch(JSON.stringify(payload), /synthetic/)
  }
})
