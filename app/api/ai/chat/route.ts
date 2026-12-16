import { NextRequest, NextResponse } from 'next/server'
import { verifyTier, getSupabaseClient } from '@/lib/auth.server'
import { isChatProvider } from '@/lib/ai/personalProviders'
import { ProviderError, chatCompletion } from '@/services/chatCompletion.server'
import { accountProvider } from '@/services/apiConfiguration.server'
import { GoogleGenerativeAI } from '@google/generative-ai'
import { getCreditCost } from '@/lib/credits'
import { buildAIAssistantGroundingContext } from '@/services/aiGroundingService'
import { consumeAICredits, isInsufficientAICreditsError } from '@/lib/ai-credits.server'


type GlobalAIChatContextType =
  | 'garden-context'
  | 'task-context'
  | 'health-context'
  | 'diary-environment-context'
  | 'irrigation-context'
  | 'harvest-maturity-context'
  | 'director-context'

interface GlobalAIChatContextPayload {
  type: GlobalAIChatContextType
  scope?: Record<string, unknown>
  summary?: string
  signals?: Record<string, unknown>
  gardenContext?: Record<string, unknown>
  missingSignals?: string[]
  routingHints?: Array<{
    label: string
    route?: string
  }>
}

const allowedContextTypes = new Set<GlobalAIChatContextType>([
  'garden-context',
  'task-context',
  'health-context',
  'diary-environment-context',
  'irrigation-context',
  'harvest-maturity-context',
  'director-context',
])

const sanitizeText = (value: unknown, maxLength = 1200): string | undefined => {
  if (typeof value !== 'string') {
    return undefined
  }

  const trimmed = value.trim()
  return trimmed.length > maxLength ? `${trimmed.slice(0, maxLength)}...` : trimmed
}

const sanitizeRecord = (value: unknown): Record<string, unknown> | undefined => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return undefined
  }

  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>)
      .filter(([, entryValue]) => ['string', 'number', 'boolean'].includes(typeof entryValue))
      .slice(0, 12)
  )
}

const parseChatContext = (value: unknown): GlobalAIChatContextPayload | null => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null
  }

  const raw = value as Record<string, unknown>
  const type = raw.type
  if (typeof type !== 'string' || !allowedContextTypes.has(type as GlobalAIChatContextType)) {
    return null
  }

  const routingHints = Array.isArray(raw.routingHints)
    ? raw.routingHints
        .reduce<Array<{ label: string; route?: string }>>((acc, entry) => {
          if (!entry || typeof entry !== 'object') return acc
          const hint = entry as Record<string, unknown>
          const label = sanitizeText(hint.label, 120)
          if (!label) return acc
          acc.push({
            label,
            route: sanitizeText(hint.route, 120),
          })
          return acc
        }, [])
        .slice(0, 5)
    : undefined

  return {
    type: type as GlobalAIChatContextType,
    scope: sanitizeRecord(raw.scope),
    summary: sanitizeText(raw.summary),
    signals: sanitizeRecord(raw.signals),
    gardenContext: sanitizeRecord(raw.gardenContext),
    missingSignals: Array.isArray(raw.missingSignals)
      ? raw.missingSignals.map((entry) => sanitizeText(entry, 80)).filter(Boolean).slice(0, 10) as string[]
      : undefined,
    routingHints,
  }
}

const buildGlobalChatPrompt = (message: string, context: GlobalAIChatContextPayload | null): string => {
  const fieldRowHint = context?.gardenContext
    ? sanitizeText((context.gardenContext as Record<string, unknown>).fieldRowId, 120)
    : undefined
  const contextBlock = context
    ? [
        `CONTESTO DICHIARATO: ${context.type}`,
        context.scope ? `SCOPE: ${JSON.stringify(context.scope)}` : null,
        context.summary ? `SINTESI: ${context.summary}` : null,
        context.signals ? `SEGNALI: ${JSON.stringify(context.signals)}` : null,
        context.gardenContext ? `GARDEN_CONTEXT: ${JSON.stringify(context.gardenContext)}` : null,
        fieldRowHint ? `FIELD_ROW_ID: ${fieldRowHint}` : null,
        context.missingSignals?.length ? `SEGNALI MANCANTI: ${context.missingSignals.join(', ')}` : null,
        context.routingHints?.length
          ? `AZIONI NAVIGAZIONE DISPONIBILI: ${context.routingHints
              .map((hint) => `${hint.label}${hint.route ? ` (${hint.route})` : ''}`)
              .join('; ')}`
          : null,
      ].filter(Boolean).join('\n')
    : 'NESSUN CONTESTO APPLICATIVO DICHIARATO.'

  return `Sei l'assistente AI di OrtoMio.
Rispondi in italiano, in modo pratico e agronomicamente prudente.
Usa solo il contesto dichiarato sotto; se manca un dato, dichiaralo come limite.
Non dire di avere creato task, registrato operazioni, comandato dispositivi o modificato dati.
Puoi suggerire azioni o moduli da aprire solo come raccomandazioni all'utente.

${contextBlock}

DOMANDA UTENTE:
${message}`
}

export async function POST(request: NextRequest) {
  try {
    // Verify tier PRO
    const result = await verifyTier(request, ['PLUS', 'PRO'])
    
    if ('error' in result) {
      return NextResponse.json(
        { error: result.error },
        { status: result.status }
      )
    }
    
    const { user, profile } = result
    const { message, context, provider = 'ai_gemini' } = await request.json()
    
    if (!message || typeof message !== 'string') {
      return NextResponse.json(
        { error: 'message_required' },
        { status: 400 }
      )
    }
    const boundedContext = parseChatContext(context)
    const grounding = buildAIAssistantGroundingContext({
      scope: 'global-chat',
      summary: boundedContext?.summary,
      extraSignals: boundedContext?.missingSignals,
    })
    
    // Check credits (cost: 1 credit)
    const cost = getCreditCost('chat')
    const available = (profile.ai_credits_total || 0) - (profile.ai_credits_used || 0)
    
    if (available < cost) {
      return NextResponse.json(
        {
          error: 'insufficient_credits',
          message: `Credits insufficienti. Servono ${cost} credits, ne hai ${available}.`,
        },
        { status: 402 }
      )
    }
    
    if (!isChatProvider(provider)) {
      return NextResponse.json({error: 'invalid_provider'}, {status: 400})
    }
    const personal = await accountProvider(getSupabaseClient(), user.id, provider)
    if (!personal) {
      return NextResponse.json({
        error: 'personal_key_required',
        message: 'Configura la chiave del provider scelto in Impostazioni → AI e chiavi API.',
      }, { status: 422 })
    }
    const prompt = buildGlobalChatPrompt(message, boundedContext)
    const reply = provider !== 'ai_gemini'
      ? await chatCompletion(provider, personal.key, personal.model, [{role: 'user', parts: [{text: prompt}]}])
      : (await new GoogleGenerativeAI(personal.key).getGenerativeModel({model: personal.model})
        .generateContent(prompt)).response.text()

    const supabase = getSupabaseClient()
    const remaining = await consumeAICredits(supabase, {
      userId: user.id,
      amount: cost,
      feature: 'chat',
      description: 'AI chat request',
    })
    
    return NextResponse.json({
      reply,
      creditsUsed: cost,
      creditsRemaining: remaining,
      contextAccepted: Boolean(boundedContext),
      grounding,
    })
  } catch (error: unknown) {
    if (error instanceof ProviderError) return NextResponse.json({error: 'provider_error', message: error.message}, {status: 502})
    if (isInsufficientAICreditsError(error)) {
      return NextResponse.json(
        { error: 'insufficient_credits', message: 'Credits insufficienti' },
        { status: 402 }
      )
    }
    return NextResponse.json(
      { error: 'internal_error', message: 'Il motore AI non è disponibile in questo momento. Riprova tra poco.' },
      { status: 500 }
    )
  }
}
