'use client'

import {SeasonMemory} from '@/components/quaderno/SeasonMemory'
import { fieldRowScope } from '@/services/fieldRowScope'
import { LandTrail } from '@/components/shared/LandTrail'
import { landQuery } from '@/services/workspaceNavigation'
import { useState, useEffect } from 'react'
import { useSearchParams, useRouter } from 'next/navigation'
import { useStorage } from '@/packages/core/hooks/useStorage'
import { Garden } from '@/types'
import { FieldRow } from '@/types/fieldRow'
import { ArrowLeft, Trash2, Settings, Droplets, Sprout, Plus, Edit2, Brain, TrendingUp, History } from 'lucide-react'
import Link from 'next/link'
import { useFieldRowPredictions } from '@/services/fieldRowPredictiveService'
import FieldRowPredictionWidget from '@/components/fieldrows/FieldRowPredictionWidget'
import FieldRowCropHistoryPanel from '@/components/fieldrows/FieldRowCropHistoryPanel'

export default function GardenRowsPage() {
  const params=useSearchParams()
  return <ScopedRows key={params.toString()}/>
}

function ScopedRows(){
  const { storageProvider } = useStorage()
  const searchParams = useSearchParams()
  const router = useRouter()

  const [gardens, setGardens] = useState<Garden[]>([])
  const [fieldRows, setFieldRows] = useState<FieldRow[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedGarden, setSelectedGarden] = useState<Garden | null>(null)
  const [showPredictions, setShowPredictions] = useState(false)
  const [selectedRowForHistory, setSelectedRowForHistory] = useState<string | null>(null)

  // URL parameters
  const gardenId = searchParams.get('garden')
  const zone = searchParams.get('zone')

  // Previsioni
  const { predictions: allPredictions, loading: predictionsLoading, error: predictionsError } = useFieldRowPredictions(selectedGarden?.id || '')

  const predictions = new Map(fieldRows.flatMap(row=>{
    const prediction=allPredictions.get(row.id)
    return prediction?[[row.id,prediction] as const]:[]
  }))
  const [scopeName,setScopeName]=useState('')
  const [failure,setFailure]=useState('')
  useEffect(() => {
    const loadData = async () => {
      try {
        const allGardens = await storageProvider.getGardens()
        // Filtra: escludi colture specializzate (hanno le loro pagine dedicate)
        const specializedTypes = ['Orchard', 'OliveGrove', 'Vineyard']
        const loadedGardens = allGardens.filter(g => !specializedTypes.includes(g.gardenType || ''))
        setGardens(loadedGardens)
        
        // Select garden from URL or first available
        const garden = gardenId 
          ? loadedGardens.find(g => g.id === gardenId)
          : loadedGardens[0]
        
        if (garden) {
          const scope=await fieldRowScope(garden.id,zone,storageProvider)
          const rows=await storageProvider.getFieldRows(garden.id,scope.id)
          setScopeName(scope.name)
          setSelectedGarden(garden)
          setFieldRows(rows.filter(r=>!scope.id || r.zoneId===scope.id))
        }
      } catch (error) {
        setFailure(error instanceof Error ? error.message : 'Filari non disponibili.')
      } finally {
        setLoading(false)
      }
    }
    loadData()
  }, [storageProvider, gardenId, zone])

  const handleDeleteRow = async (rowId: string, rowName: string) => {
    if (!confirm(`Sei sicuro di voler eliminare il filare "${rowName}"?`)) return

    try {
      await storageProvider.deleteFieldRow(rowId)
      setFieldRows(previous=>previous.filter(row=>row.id!==rowId))
      alert('✅ Filare eliminato con successo')
    } catch (error) {
      console.error('Error deleting field row:', error)
      alert('❌ Errore durante l\'eliminazione del filare')
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p className="text-gray-600">Caricamento...</p>
      </div>
    )
  }

  if (failure || (!selectedGarden && gardenId)) return <div className="workspace space-y-4">
    <p role="alert">{failure || 'Orto non disponibile.'}</p>
    <Link className="workspace-button" href={gardenId?'/app/garden/zones?'+landQuery(gardenId):'/app/garden'}>Torna alle zone</Link>
    {zone && gardenId && <Link className="workspace-button" href={'/app/garden/rows?'+landQuery(gardenId)}>Tutti i filari dell’orto</Link>}
  </div>
  if (!selectedGarden) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center p-8">
          <h2 className="text-2xl font-bold text-gray-900 mb-4">Nessun orto trovato</h2>
          <p className="text-gray-600 mb-6">Crea il tuo primo orto per gestire i filari</p>
          <Link
            href="/app/settings?section=gardens"
            className="bg-green-600 text-white px-6 py-3 rounded-lg hover:bg-green-700 transition-colors"
          >
            Crea Orto
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white border-b border-gray-200 px-4 py-6">
        <div className="max-w-7xl mx-auto">
      <SeasonMemory garden={selectedGarden.id}/>
          <LandTrail garden={selectedGarden.id} zone={zone} current="Filari"/>
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-4">
              <Link
                href={(zone?'/app/garden/zones?':'/app/garden?')+landQuery(selectedGarden.id)} aria-label="Indietro"
                className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
              >
                <ArrowLeft size={20} />
              </Link>
              <div>
                <h1 className="text-2xl md:text-3xl font-bold text-gray-900 flex items-center gap-3">
                  Filari {scopeName && '· '+scopeName}
                </h1>
                <p className="text-gray-600 mt-1">
                  {selectedGarden.name} • {fieldRows.length} {fieldRows.length===1?'filare':'filari'}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2 text-sm">
              <button
                onClick={() => setShowPredictions(!showPredictions)}
                className={`px-4 py-2 rounded-lg transition-colors flex items-center gap-2 ${
                  showPredictions 
                    ? 'bg-purple-600 text-white hover:bg-purple-700' 
                    : 'border border-purple-300 text-purple-700 hover:bg-purple-50'
                }`}
              >
                <Brain size={16} />
                Previsioni
                {predictionsLoading && <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>}
              </button>
              <Link
                href={'/app/garden/rows/edit?'+landQuery(selectedGarden.id,zone)}
                className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors flex items-center gap-2"
              >
                <Plus size={16} />
                Nuovo filare
              </Link>
              <Link
                href="/app/settings?section=gardens"
                className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors flex items-center gap-2"
              >
                <Settings size={16} />
                Impostazioni
              </Link>
            </div>
          </div>

          {/* Garden Selector */}
          {gardens.length > 1 && (
            <div className="mb-4">
              <label className="block text-sm font-medium text-gray-700 mb-2">Seleziona Orto:</label>
              <select
                value={selectedGarden.id}
                onChange={(e) => {
                  const newGarden = gardens.find(g => g.id === e.target.value)
                  if (newGarden) {
                    router.push(`/app/garden/rows?garden=${newGarden.id}`)
                  }
                }}
                className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent"
              >
                {gardens.map(garden => (
                  <option key={garden.id} value={garden.id}>
                    {garden.name}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      </header>

      {/* Content */}
      <main className="max-w-7xl mx-auto p-4">
        {/* Previsioni Panel */}
        {showPredictions && fieldRows.length > 0 && (
          <div className="mb-8">
            <div className="bg-gradient-to-r from-purple-500 to-blue-600 rounded-lg p-6 text-white mb-6">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-2xl font-bold flex items-center gap-3">
                    <Brain size={28} />
                    Previsioni Dashboard
                  </h2>
                  <p className="text-purple-100 mt-2">
                    Analisi predittiva avanzata per {fieldRows.length} filari • Powered by Director AI
                  </p>
                </div>
                <div className="text-right">
                  <div className="text-sm text-purple-100">
                    {predictionsLoading ? 'Analizzando...' : `${predictions.size} predizioni generate`}
                  </div>
                  {predictionsError && (
                    <div className="text-red-200 text-sm mt-1">
                      Errore: {predictionsError}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Predictions Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
              {fieldRows.map((row) => {
                const prediction = predictions.get(row.id)
                return prediction ? (
                  <FieldRowPredictionWidget
                    key={row.id}
                    prediction={prediction}
                    compact={false}
                    showDetails={false}
                  />
                ) : (
                  <div key={row.id} className="bg-gray-100 rounded-lg p-6 flex items-center justify-center">
                    <div className="text-center text-gray-500">
                      <Brain size={32} className="mx-auto mb-2 opacity-50" />
                      <p>Analisi in corso per {row.name}...</p>
                    </div>
                  </div>
                )
              })}
            </div>

            {/* Summary Stats */}
            {predictions.size > 0 && (
              <div className="bg-white rounded-lg border border-gray-200 p-6 mb-8">
                <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
                  <TrendingUp size={20} />
                  Riepilogo Predizioni
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                  <div className="text-center">
                    <div className="text-2xl font-bold text-green-600">
                      {Array.from(predictions.values()).filter(p => p.healthStatus.riskLevel === 'low').length}
                    </div>
                    <div className="text-sm text-gray-600">Filari Sani</div>
                  </div>
                  <div className="text-center">
                    <div className="text-2xl font-bold text-yellow-600">
                      {Array.from(predictions.values()).filter(p => p.healthStatus.riskLevel === 'medium').length}
                    </div>
                    <div className="text-sm text-gray-600">Attenzione</div>
                  </div>
                  <div className="text-center">
                    <div className="text-2xl font-bold text-orange-600">
                      {Array.from(predictions.values()).filter(p => p.healthStatus.riskLevel === 'high').length}
                    </div>
                    <div className="text-sm text-gray-600">Rischio Alto</div>
                  </div>
                  <div className="text-center">
                    <div className="text-2xl font-bold text-red-600">
                      {Array.from(predictions.values()).filter(p => p.healthStatus.riskLevel === 'critical').length}
                    </div>
                    <div className="text-sm text-gray-600">Critici</div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {fieldRows.length === 0 ? (
          <div className="bg-white rounded-lg border border-gray-200 p-8 text-center">
            <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
              <Sprout className="text-green-600" size={32} />
            </div>
            <h3 className="text-xl font-semibold text-gray-900 mb-2">Nessun filare configurato</h3>
            <p className="text-gray-600 mb-6">
              Inizia creando il tuo primo filare per organizzare le coltivazioni del campo aperto
            </p>
            <Link
              href={'/app/garden/rows/edit?'+landQuery(selectedGarden.id,zone)}
              className="inline-flex items-center gap-2 px-6 py-3 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors"
            >
              <Plus size={20} />
              Crea Primo Filare
            </Link>
          </div>
        ) : (
          <div className="space-y-8">
            <dl className="grid grid-cols-2 gap-3 rounded-2xl border border-[#dfe5dc] bg-white p-5 text-sm sm:grid-cols-4">
              <div><dt>Filari</dt><dd className="text-xl font-semibold">{fieldRows.length}</dd></div>
              <div><dt>Con irrigazione</dt><dd className="text-xl font-semibold">{fieldRows.filter(row=>row.irrigationConfig?.lineType).length}</dd></div>
              <div><dt>Coltivati</dt><dd className="text-xl font-semibold">{fieldRows.filter(row=>row.cultivar).length}</dd></div>
              <div><dt>Lunghezza totale</dt><dd className="text-xl font-semibold">{fieldRows.reduce((sum,row)=>sum+(row.lengthMeters??row.length_meters??0),0).toLocaleString('it-IT')} m</dd></div>
            </dl>
            {/* Field Rows Grid - Larger cards with plant icons */}
            <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-6">
              {fieldRows.map((row, index) => {
                const prediction = predictions.get(row.id)
                const planted=row.plantedDate ?? row.planted_date
                const spacing=row.plantSpacing ?? row.plant_spacing
                const distance=row.distanceFromPreviousRow ?? row.distance_from_previous_row
                return (
                  <div id={'row-'+row.id} style={{scrollMarginTop:140}} key={row.id} className="bg-white rounded-xl border-2 border-gray-200 hover:border-green-300 hover:shadow-xl transition-all duration-300 overflow-hidden">
                    <div className="border-b border-[#e6ebe4] bg-emerald-50 px-6 py-4">
                      <h3 className="break-words text-lg font-semibold text-emerald-950">{row.name}</h3>
                      <p className="mt-1 text-sm text-emerald-800">Filare {row.rowNumber ?? row.row_number ?? index+1}
                        {row.plantCount!=null && ' · '+row.plantCount+' piante'}
                      </p>
                    </div>
                    {/* Content */}
                    <div className="p-6">
                      {/* AI Prediction Compact Widget */}
                      {showPredictions && prediction && (
                        <div className="mb-4">
                          <FieldRowPredictionWidget
                            prediction={prediction}
                            compact={true}
                          />
                        </div>
                      )}

                      {/* Status Badges */}
                      <div className="flex flex-wrap gap-2 mb-4">
                        {row.irrigationConfig?.lineType && (
                          <span className="inline-flex items-center gap-1 px-3 py-1 bg-cyan-100 text-cyan-700 text-sm font-medium rounded-full">
                            <Droplets size={14} />
                            Irrigato
                          </span>
                        )}
                        {row.cultivar && (
                          <span className="inline-flex items-center gap-1 px-3 py-1 bg-green-100 text-green-700 text-sm font-medium rounded-full">
                            <span>🌱</span>
                            {row.cultivar}
                          </span>
                        )}
                        {planted && (
                          <span className="inline-flex items-center gap-1 px-3 py-1 bg-purple-100 text-purple-700 text-sm font-medium rounded-full">
                            <span>📅</span>
                            {new Date(planted).toLocaleDateString('it-IT')}
                          </span>
                        )}
                      </div>
                      
                      {/* Details Grid */}
                      <div className="grid grid-cols-2 gap-4 text-sm text-gray-600 mb-4">
                        <div className="flex items-center gap-2">
                          <span className="text-lg">📏</span>
                          <div>
                            <div className="font-medium text-gray-900">Lunghezza</div>
                            <div>{row.lengthMeters ?? row.length_meters}m</div>
                          </div>
                        </div>
                        {distance && (
                          <div className="flex items-center gap-2">
                            <span className="text-lg">↔️</span>
                            <div>
                              <div className="font-medium text-gray-900">Distanza</div>
                              <div>{distance}cm</div>
                            </div>
                          </div>
                        )}
                        {spacing && (
                          <div className="flex items-center gap-2">
                            <span className="text-lg">📐</span>
                            <div>
                              <div className="font-medium text-gray-900">Spaziatura</div>
                              <div>{spacing}cm</div>
                            </div>
                          </div>
                        )}
                        {row.orientation && (
                          <div className="flex items-center gap-2">
                            <span className="text-lg">🧭</span>
                            <div>
                              <div className="font-medium text-gray-900">Orientamento</div>
                              <div>{row.orientation}</div>
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Irrigation Details */}
                      {row.irrigationConfig?.lineType && (
                        <div className="mb-4 p-4 bg-cyan-50 border border-cyan-200 rounded-lg">
                          <div className="flex items-center gap-2 mb-2">
                            <Droplets className="text-cyan-600" size={16} />
                            <span className="font-medium text-cyan-800">Sistema Irrigazione Attivo</span>
                          </div>
                          <div className="text-sm text-cyan-700 space-y-1">
                            <div>Tipo: {row.irrigationConfig.lineType === 'Dripline' ? 'Goccia a Goccia' : row.irrigationConfig.lineType}</div>
                            {!!row.irrigationConfig.emitterFlowRateLph && row.irrigationConfig.emitterFlowRateLph > 0 && (
                              <div>Portata gocciolatore: {row.irrigationConfig.emitterFlowRateLph} L/h</div>
                            )}
                            {!!row.irrigationConfig.emitterSpacingCm && (
                              <div>Spaziatura gocciolatori: {row.irrigationConfig.emitterSpacingCm} cm</div>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                    
                    {/* Actions */}
                    <div className="px-6 pb-6">
                      <div className="grid grid-cols-1 gap-2 min-[365px]:grid-cols-3">
                        <Link
                          href={'/app/plants?'+landQuery(selectedGarden.id,zone,{fieldRow:row.id})}
                          className="flex items-center justify-center gap-1 px-1 py-3 text-xs font-medium bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors"
                        >
                          <span className="text-sm">🌱</span>
                          Piante
                        </Link>
                        <button
                          onClick={() => setSelectedRowForHistory(row.id)}
                          className="flex items-center justify-center gap-1 px-1 py-3 text-xs font-medium bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition-colors"
                        >
                          <History size={14} />
                          Storico
                        </button>
                        <Link
                          href={'/app/garden/rows/edit?'+landQuery(selectedGarden.id,zone,{id:row.id})}
                          className="flex items-center justify-center gap-1 px-1 py-3 text-xs font-medium border-2 border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 hover:border-gray-400 transition-colors"
                        >
                          <Edit2 size={14} />
                          Modifica
                        </Link>
                      </div>
                      
                      {/* Delete button */}
                      <button
                        onClick={() => handleDeleteRow(row.id, row.name)}
                        className="w-full mt-3 flex items-center justify-center gap-2 px-4 py-2 text-sm text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                      >
                        <Trash2 size={14} />
                        Elimina Filare
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {/* Crop History Modal */}
        {selectedRowForHistory && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
            <div className="bg-white rounded-lg shadow-xl max-w-4xl w-full max-h-[90vh] overflow-hidden flex flex-col">
              <div className="p-6 border-b border-gray-200 flex items-center justify-between">
                <h2 className="text-2xl font-bold text-gray-900 flex items-center gap-3">
                  <History size={28} className="text-purple-600" />
                  Storico e Rotazione Colture
                </h2>
                <button
                  onClick={() => setSelectedRowForHistory(null)}
                  className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
                >
                  <span className="text-2xl">×</span>
                </button>
              </div>
              <div className="flex-1 overflow-y-auto">
                <FieldRowCropHistoryPanel
                  rowId={selectedRowForHistory}
                  rowName={fieldRows.find(r => r.id === selectedRowForHistory)?.name || 'Filare'}
                  zoneId={fieldRows.find(r => r.id === selectedRowForHistory)?.zoneId || undefined}
                />
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  )
}
