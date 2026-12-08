'use client'

import dynamic from 'next/dynamic'
import { Heart } from 'lucide-react'
import { LivingIcon } from './LivingIcon'
import { healthTone } from './math'

const Orb = dynamic(() => import('./LivingHealthOrb'), { ssr: false })
const labels = { ok: 'Buono', attenzione: 'Attenzione', critico: 'Critico' }

export function HealthIndicator({ score }: { score: number | null }) {
  if (score === null) return <p className="text-sm text-slate-600">Indice di salute non disponibile</p>
  const tone = healthTone(score)
  return (
    <div className="inline-flex items-center gap-2 text-left">
      <LivingIcon label="Salute delle colture" className="h-12 w-12" fallback={<Heart aria-hidden size={24} />}>
        <Orb score={score} />
      </LivingIcon>
      <div>
        <p className="text-xs text-slate-600">Indice stimato dagli avvisi</p>
        <p className="font-semibold tabular-nums text-slate-900">{score}/100 · {labels[tone]}</p>
      </div>
    </div>
  )
}
