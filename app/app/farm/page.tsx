'use client'

import dynamic from 'next/dynamic'
import { Suspense, useEffect, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { ListChecks, Brain } from 'lucide-react'
import { FeatureGate } from '@/components/shared/FeatureGate'

const FarmCommandCenter = dynamic(() =>
  import('@/components/farm/FarmCommandCenter').then((module) => module.FarmCommandCenter), {
    ssr: false,
    loading: () => (
      <div className="flex min-h-[360px] items-center justify-center">
        <div className="text-center">
          <div className="mx-auto mb-4 h-10 w-10 animate-spin rounded-full border-b-2 border-emerald-700" />
          <p className="text-sm text-gray-600">Caricamento centro operativo...</p>
        </div>
      </div>
    ),
  }
)

const AIPredictionsDashboard = dynamic(() =>
  import('@/components/ai/predictions/AIPredictionsDashboard'), {
    ssr: false,
    loading: () => (
      <div className="flex min-h-[360px] items-center justify-center">
        <div className="mx-auto mb-4 h-10 w-10 animate-spin rounded-full border-b-2 border-blue-600" />
        <p className="text-sm text-gray-600">Caricamento predizioni AI...</p>
      </div>
    ),
  }
)

type FarmTab = 'map' | 'predictions'
const FARM_TABS: FarmTab[] = ['map', 'predictions']

function FarmPageContent() {
  const searchParams = useSearchParams()
  const [activeTab, setActiveTab] = useState<FarmTab>('map')

  useEffect(() => {
    const tab = searchParams.get('tab')
    if (tab && FARM_TABS.includes(tab as FarmTab)) {
      setActiveTab(tab as FarmTab)
    }
  }, [searchParams])

  const tabs = [
    { id: 'map' as const, label: 'Priorità dei terreni', icon: ListChecks },
    { id: 'predictions' as const, label: 'Predizioni AI', icon: Brain },
  ]

  return (
    <main className="mx-auto w-full max-w-5xl space-y-5 px-4 pb-28 pt-6 text-slate-900 sm:px-6 sm:pt-9">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="max-w-2xl">
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Centro operativo</h1>
          <p className="mt-2 text-sm leading-6 text-slate-600 sm:text-base">Confronta i terreni e scegli dove fare un sopralluogo. Gli avvisi più urgenti vengono prima. Aprire un avviso non registra un intervento.</p>
        </div>
        <Link href="/app" className="text-sm font-semibold text-emerald-800 underline underline-offset-4">Attività pianificate in Oggi →</Link>
      </header>
      <nav aria-label="Viste del Centro operativo" className="flex gap-2 border-b border-slate-200 pb-3">
        {tabs.map((tab) => {
          const Icon = tab.icon
          return (
            <button
              key={tab.id}
              aria-pressed={activeTab===tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-4 py-2 rounded-lg font-medium text-sm transition-colors flex items-center gap-2 ${
                activeTab === tab.id
                  ? 'bg-green-100 text-green-900'
                  : 'text-gray-600 hover:bg-gray-100'
              }`}
            >
              <Icon className="w-4 h-4" />
              {tab.label}
            </button>
          )
        })}
      </nav>

      {activeTab === 'map' && <FarmCommandCenter />}

      {activeTab === 'predictions' && (
        <div className="rounded-xl">
          <p className="mb-4 text-sm text-slate-600">Le previsioni riguardano il terreno attivo. Controlla il nome prima di interpretare i risultati.</p>
          <FeatureGate
            feature="AI_PREDICTIONS"
            fallback={
              <div className="bg-white rounded-xl border border-gray-200 p-8 max-w-md mx-auto mt-8 text-center">
                <div className="text-6xl mb-4">🧠</div>
                <h2 className="text-2xl font-bold text-gray-900 mb-2">Predizioni AI</h2>
                <p className="text-gray-600 mb-4">Questa funzionalità non è ancora disponibile.</p>
                <p className="text-sm text-gray-500">Contatta l&apos;amministratore per attivarla.</p>
              </div>
            }
          >
            <AIPredictionsDashboard />
          </FeatureGate>
        </div>
      )}
    </main>
  )
}

export default function AppFarmPage() {
  return (
    <Suspense fallback={null}>
      <FarmPageContent />
    </Suspense>
  )
}
