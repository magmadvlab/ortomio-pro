import { NextRequest, NextResponse } from 'next/server'
import { verifyTier, getSupabaseClient } from '@/lib/auth.server'
import { isChatProvider } from '@/lib/ai/personalProviders'
import { ProviderError, chatCompletion } from '@/services/chatCompletion.server'
import { accountProvider } from '@/services/apiConfiguration.server'
import { GoogleGenerativeAI } from '@google/generative-ai'
import { getCreditCost, CREDIT_COSTS, type CreditFeature } from '@/lib/credits'
import { consumeAICredits, isInsufficientAICreditsError } from '@/lib/ai-credits.server'
import { normalizeLegacyContents } from '@/lib/ai/legacyContents'
import { ZodError } from 'zod'

const isCreditFeature = (value: unknown): value is CreditFeature =>
  typeof value === 'string' && value in CREDIT_COSTS

/**
 * Generic server-side Gemini proxy for the legacy client-side AI helpers
 * (geminiService, recipeService, diseaseDiagnosisEngine, photoAnalysisService).
 * Replaces direct client-side GoogleGenerativeAI calls that relied on a
 * publicly exposed NEXT_PUBLIC_GEMINI_API_KEY. The caller builds the same
 * prompt/contents/config it always built; only the actual Gemini call moves
 * server-side, gated by tier and credits like /api/ai/chat.
 */
export async function POST(request: NextRequest) {
  try {
    const result = await verifyTier(request, ['PLUS', 'PRO'])

    if ('error' in result) {
      return NextResponse.json({ error: result.error }, { status: result.status })
    }

    const { user, profile } = result
    const { feature, model: modelName, contents, config, provider = 'ai_gemini' } = await request.json()

    if (!isCreditFeature(feature)) {
      return NextResponse.json({ error: 'invalid_feature' }, { status: 400 })
    }

    if (!modelName || typeof modelName !== 'string' || !contents) {
      return NextResponse.json({ error: 'model_and_contents_required' }, { status: 400 })
    }

    const normalizedContents = normalizeLegacyContents(contents)

    const cost = getCreditCost(feature)
    const available = (profile.ai_credits_total || 0) - (profile.ai_credits_used || 0)

    if (available < cost) {
      return NextResponse.json(
        {
          error: 'insufficient_credits',
          message: `Credits insufficienti. Servono ${cost} credits, ne hai ${available}.`,
          data: { required: cost, available, resetDate: profile.ai_credits_reset_date },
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
    const text = provider !== 'ai_gemini'
      ? await chatCompletion(provider, personal.key, personal.model, normalizedContents)
      : (await new GoogleGenerativeAI(personal.key).getGenerativeModel({model: personal.model})
        .generateContent({contents: normalizedContents, generationConfig: config}, {timeout: 30000})).response.text()

    const supabase = getSupabaseClient()
    const remaining = await consumeAICredits(supabase, {
      userId: user.id,
      amount: cost,
      feature,
      description: `Legacy AI proxy request (${feature})`,
    })

    return NextResponse.json({
      text,
      creditsUsed: cost,
      creditsRemaining: remaining,
    })
  } catch (error: unknown) {
    if (error instanceof ProviderError) return NextResponse.json({error: 'provider_error', message: error.message}, {status: 502})
    if (error instanceof ZodError || error instanceof SyntaxError) return NextResponse.json({ error: 'invalid_request' }, { status: 400 })
    if (isInsufficientAICreditsError(error)) {
      return NextResponse.json(
        { error: 'insufficient_credits', message: 'Credits insufficienti' },
        { status: 402 }
      )
    }
    return NextResponse.json(
      { error: 'internal_error', message: 'Errore durante la generazione AI' },
      { status: 500 }
    )
  }
}
