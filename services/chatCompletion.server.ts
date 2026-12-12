import 'server-only'
import { isNvidiaId } from '@/lib/ai/nvidiaModels'
import type { Content } from '@google/generative-ai'
import { chatProviders, type ChatProvider } from '@/lib/ai/personalProviders'

export class ProviderError extends Error {}

const endpoints = {
  ai_nvidia: 'https://integrate.api.nvidia.com/v1/chat/completions',
  ai_anthropic: 'https://api.anthropic.com/v1/messages',
  ai_openai: 'https://api.openai.com/v1/chat/completions',
  ai_openrouter: 'https://openrouter.ai/api/v1/chat/completions',
  ai_groq: 'https://api.groq.com/openai/v1/chat/completions',
  ai_mistral: 'https://api.mistral.ai/v1/chat/completions',
} as const

export async function chatCompletion(provider: Exclude<ChatProvider, 'ai_gemini'>,
  key: string, model: string | undefined, contents: Content[]) {
  if (!model?.trim()) throw new ProviderError('Inserisci il nome del modello nelle impostazioni AI.')
  if (provider === 'ai_nvidia' && !isNvidiaId(model)) {
    throw new ProviderError('Nome modello NVIDIA non valido. Apri Gestisci chiave API e scegli il modello dall’elenco.')
  }
  const name = chatProviders[provider]
  const anthropic = provider === 'ai_anthropic'
  const messages = contents.map(({role, parts}) => ({
    role: role === 'model' ? 'assistant' : 'user',
    content: parts.map(part => {
      if (part.text !== undefined) return {type: 'text', text: part.text}
      const image = part.inlineData
      if (!image || !/^image\/(png|jpeg|webp)$/.test(image.mimeType)) {
        throw new ProviderError('Usa una foto JPEG, PNG o WebP.')
      }
      if (anthropic) return {type: 'image', source: {type: 'base64', media_type: image.mimeType, data: image.data}}
      const url = 'data:' + image.mimeType + ';base64,' + image.data
      return {type: 'image_url', image_url: provider === 'ai_mistral' ? url : {url}}
    }),
  }))
  const headers = new Headers({'Content-Type': 'application/json', Accept: 'application/json'})
  if (anthropic) {
    headers.set('x-api-key', key)
    headers.set('anthropic-version', '2023-06-01')
  } else headers.set('Authorization', 'Bearer ' + key)
  const response = await fetch(endpoints[provider], {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(60000), headers,
    body: JSON.stringify({
      model, messages, stream: false,
      ...(provider === 'ai_openai' ? { max_completion_tokens: 4096 } : { max_tokens: 4096 }),
    }),
  }).catch(() => { throw new ProviderError('Connessione a ' + name + ' non riuscita. Riprova.') })
  if (!response.ok) {
    if ([401,403].includes(response.status)) throw new ProviderError(name + ' ha rifiutato la chiave o i permessi del modello.')
    if (response.status === 429) throw new ProviderError('Limite raggiunto. Controlla la quota su ' + name + ' o riprova più tardi.')
    throw new ProviderError(name + ' (HTTP ' + response.status + ') · Verifica il modello e il formato della richiesta.')
  }
  const result = await response.json().catch(() => null)
  const text = anthropic
    ? result?.content?.find((part: {type: string}) => part.type === 'text')?.text
    : result?.choices?.[0]?.message?.content
  if (typeof text !== 'string' || !text.trim()) throw new ProviderError(name + ' non ha restituito una risposta utilizzabile.')
  return text.trim()
}
