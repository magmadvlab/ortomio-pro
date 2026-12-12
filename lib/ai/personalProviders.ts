export const chatProviders = {
  ai_anthropic: 'Anthropic',
  ai_gemini: 'Google Gemini',
  ai_groq: 'Groq',
  ai_mistral: 'Mistral',
  ai_nvidia: 'NVIDIA',
  ai_openai: 'OpenAI',
  ai_openrouter: 'OpenRouter',
} as const
export type ChatProvider = keyof typeof chatProviders
export function isChatProvider(value: unknown): value is ChatProvider {
  return typeof value === 'string' && Object.hasOwn(chatProviders, value)
}
