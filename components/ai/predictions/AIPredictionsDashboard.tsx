'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import { Brain, RefreshCw, Calendar, TrendingUp, Droplets } from 'lucide-react'
import { useGarden } from '@/packages/core/hooks/useGarden'
import DiseasePredictionsCard from './DiseasePredictionsCard'
import YieldPredictionsCard from './YieldPredictionsCard'
import ResourceOptimizationCard from './ResourceOptimizationCard'
import type { DiseasePredicition, YieldPrediction, ResourceOptimization } from '@/services/aiPredictiveEngine'
import type { AIGroundingContext } from '@/services/aiGroundingService'

function missingSignalLabels(signals: string[]) {
  const labels: Record<string, string> = { persisted_weather: 'meteo registrato', soil_analysis_and_moisture: 'analisi del suolo e umidità', observed_plant_health: 'salute osservata delle piante', source_timestamps: 'date attendibili delle misure', dated_weather_forecast: 'previsione meteo aggiornata', comparable_irrigation_volumes: 'volumi irrigui confrontabili' }
  return [...new Set(signals.map(signal => signal.startsWith('harvest_cycle:') ? 'ciclo o data di raccolta della coltivazione' : signal.startsWith('source_read_failed:') ? 'una fonte dati non è disponibile' : labels[signal] || 'misure complete e verificate'))].join(', ')
}

interface PredictionsData {
  photoFollowUps?: import('@/services/agronomicPredictionPipelineService').PhotoFollowUp[]
  recentOperations?: import('@/services/agronomicPredictionPipelineService').OperationTotal[]
  operationFeedback?: { measured_records: number; recorded_work_cost: number | null }
  status: 'generated' | 'insufficient_data'
  missingSignals: string[]
  modelVersion: string
  ruleVersion: string
  sourceQuality: 'measured' | 'mixed' | 'estimated' | 'insufficient'
  confidence: number | null
  horizonDays: number
  validUntil: string
  diseasePredicitions: DiseasePredicition[]
  yieldPredictions: YieldPrediction[]
  resourceOptimizations: ResourceOptimization[]
  generatedAt: string
  grounding?: AIGroundingContext | null
}

export default function AIPredictionsDashboard() {
  const {activeGarden,loading,error}=useGarden()
  if(loading)return <p role="status">Caricamento terreno…</p>
  if(error)return <p role="alert">Terreno non disponibile. Ricarica la pagina.</p>
  return <GardenPredictions key={activeGarden?.id} activeGarden={activeGarden}/>
}

function GardenPredictions({activeGarden}:{activeGarden:ReturnType<typeof useGarden>['activeGarden']}) {
  const requestRef=useRef<AbortController|null>(null)
  const [failed,setFailed]=useState(false)
  const [loading, setLoading] = useState(true)
  const [predictions, setPredictions] = useState<PredictionsData | null>(null)
  const [activeTab, setActiveTab] = useState<'diseases' | 'yield' | 'resources'>('diseases')
  const [refreshing, setRefreshing] = useState(false)

  const loadPredictions = useCallback(async () => {
    if (!activeGarden) return
    requestRef.current?.abort()
    const controller=new AbortController()
    requestRef.current=controller
    setFailed(false)
    setPredictions(null)

    try {
      setLoading(true)
      const response = await fetch('/api/ai/predictions', {
        method: 'POST',
        signal: AbortSignal.any([controller.signal,AbortSignal.timeout(30000)]),
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          gardenId: activeGarden.id,
        }),
      })

      if (!response.ok) {
        throw new Error(`Failed to load predictions: ${response.statusText}`)
      }

      const result = await response.json()
      if (!['generated','insufficient_data'].includes(result.data?.status) ||
          !['diseasePredicitions','yieldPredictions','resourceOptimizations','missingSignals'].every(key=>Array.isArray(result.data[key])))
        throw Error('Risposta incompleta')
      if (!controller.signal.aborted) setPredictions(result.data)
    } catch {
      if(!controller.signal.aborted)setFailed(true)
    } finally {
      if(!controller.signal.aborted)setLoading(false)
    }
  }, [activeGarden])

  useEffect(() => {
    if (activeGarden) {
      loadPredictions()
    }
    return ()=>requestRef.current?.abort()
  }, [activeGarden, loadPredictions])

  const handleRefresh = async () => {
    setRefreshing(true)
    await loadPredictions()
    setRefreshing(false)
  }

  if (!activeGarden) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-6">
        <div className="bg-white rounded-xl border border-gray-200 p-8 max-w-md text-center">
          <div className="text-6xl mb-4">🌱</div>
          <h2 className="text-2xl font-bold text-gray-900 mb-2">
            Seleziona un Orto
          </h2>
          <p className="text-gray-600">
            Seleziona un orto per visualizzare le predizioni AI.
          </p>
        </div>
      </div>
    )
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <Brain className="w-16 h-16 text-blue-600 animate-pulse mx-auto mb-4" />
          <p className="text-gray-600">Caricamento predizioni AI...</p>
        </div>
      </div>
    )
  }

  if(failed)return <section role="alert" className="rounded-xl border bg-white p-5">
    <p>Previsioni non disponibili per {activeGarden.name}. Verifica la connessione o l’accesso al terreno.</p>
    <button className="mt-3 rounded-lg bg-emerald-900 px-4 py-2 text-white" onClick={handleRefresh}>Riprova</button>
  </section>

  const tabs = [
    { id: 'diseases' as const, label: 'Malattie', icon: Brain, count: predictions?.diseasePredicitions.length || 0 },
    { id: 'yield' as const, label: 'Resa', icon: TrendingUp, count: predictions?.yieldPredictions.length || 0 },
    { id: 'resources' as const, label: 'Risorse', icon: Droplets, count: predictions?.resourceOptimizations.length || 0 },
  ]

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <div className="flex flex-wrap gap-3 items-center justify-between">
            <div className="flex flex-wrap items-center gap-3">
              <div className="p-3 bg-blue-100 rounded-xl">
                <Brain className="w-8 h-8 text-blue-600" />
              </div>
              <div>
                <h1 className="text-2xl font-bold text-gray-900">
                  Predizioni AI
                </h1>
                <p className="text-sm text-gray-600">
                  Stime per {activeGarden.name}
                </p>
              </div>
            </div>
            
            <div className="flex flex-wrap items-center gap-3">
              {predictions && (
                <div className="text-sm text-gray-500 flex items-center gap-2">
                  <Calendar className="w-4 h-4" />
                  Aggiornato: {new Date(predictions.generatedAt).toLocaleString('it-IT')}
                </div>
              )}
              <button
                onClick={handleRefresh}
                disabled={refreshing}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50 flex items-center gap-2"
              >
                <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
                Aggiorna
              </button>
            </div>
          </div>

          <div className="mt-4 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900">
            Modello {predictions?.modelVersion || 'non disponibile'} · regole {predictions?.ruleVersion || 'non disponibili'} ·
            orizzonte {predictions?.horizonDays || 0} giorni · qualità della fonte {predictions?.sourceQuality || 'insufficiente'}.
            Modello sperimentale. Verifica le stime sul campo prima di decidere un intervento.
          </div>
          {predictions?.status === 'insufficient_data' && (
            <div className="mt-3 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">
              Dati insufficienti per una previsione riproducibile. Mancano: {missingSignalLabels(predictions.missingSignals)}.
              Registra misure meteo, analisi suolo/umidità e salute osservata delle piante.
            </div>
          )}
          {predictions?.status === 'generated' && (
            <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-800">
              Indice sperimentale, non calibrato: {Math.round((predictions.confidence || 0) * 100)}% · valida fino al {new Date(predictions.validUntil).toLocaleString('it-IT')}.
              {predictions.missingSignals.length > 0 && <p className="mt-2">Risultato parziale. Dati mancanti: {missingSignalLabels(predictions.missingSignals)}. Le stime che richiedono questi dati non sono disponibili.</p>}
            </div>
          )}
          {predictions?.grounding && (
            <div className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
              Grounding: {predictions.grounding.siteContext.isControlledEnvironment ? 'ambiente controllato' : 'open field'} ·
              fonte {predictions.grounding.source} · confidenza {Math.round(predictions.grounding.confidence * 100)}%
            </div>
          )}

          {Boolean(predictions?.recentOperations?.length) && (
        <section className="max-w-7xl mx-auto px-4 py-4">
          <h2 className="font-semibold">Interventi registrati negli ultimi 15 giorni</h2>
          <ul>{Object.entries({ watering: 'Irrigazioni', work: 'Lavorazioni', treatment: 'Trattamenti', fertilizing: 'Concimazioni' }).map(([kind, label]) => (
            <li key={kind}>{label}: {predictions?.recentOperations?.filter(row => row.kind === kind)
              .reduce((sum, row) => sum + row.executions, 0)}</li>
          ))}</ul>
          {predictions?.operationFeedback?.recorded_work_cost != null &&
            <p>Costo registrato delle lavorazioni: {predictions.operationFeedback.recorded_work_cost.toLocaleString('it-IT', {style:'currency',currency:'EUR'})}</p>}
        </section>
      )}
          {Boolean(predictions?.photoFollowUps?.length) && <section className="mt-4">
            <h2 className="font-semibold">Controlli suggeriti dalle foto recenti</h2>
            {predictions?.photoFollowUps?.map((item,i) => <p key={i}><strong>{item.plantCode}</strong> · {new Date(item.capturedAt).toLocaleDateString('it-IT')} · {item.observation} {item.followUp}</p>)}
          </section>}
      {/* Tabs */}
          <div hidden={predictions?.status!=='generated'} className={predictions?.status==='generated'?'mt-6 flex flex-wrap gap-2':'hidden'}>
            {tabs.map((tab) => {
              const Icon = tab.icon
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`
                    px-4 py-2 rounded-lg font-medium transition-colors flex items-center gap-2
                    ${activeTab === tab.id
                      ? 'bg-blue-100 text-blue-900'
                      : 'text-gray-600 hover:bg-gray-100'
                    }
                  `}
                >
                  <Icon className="w-4 h-4" />
                  {tab.label}
                  {tab.count > 0 && (
                    <span className={`
                      px-2 py-0.5 rounded-full text-xs font-bold
                      ${activeTab === tab.id
                        ? 'bg-blue-200 text-blue-900'
                        : 'bg-gray-200 text-gray-700'
                      }
                    `}>
                      {tab.count}
                    </span>
                  )}
                </button>
              )
            })}
          </div>
        </div>
      </div>

      {/* Content */}
      {predictions?.status==='generated' && <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {activeTab === 'diseases' && (
          <DiseasePredictionsCard predictions={predictions?.diseasePredicitions || []} />
        )}
        {activeTab === 'yield' && (
          <YieldPredictionsCard predictions={predictions?.yieldPredictions || []} />
        )}
        {activeTab === 'resources' && (
          <ResourceOptimizationCard optimizations={predictions?.resourceOptimizations || []} />
        )}
      </div>}
    </div>
  )
}
