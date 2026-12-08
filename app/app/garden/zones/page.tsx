'use client'

import { LandTrail } from '@/components/shared/LandTrail'
import { landQuery } from '@/services/workspaceNavigation'
import { useState, useEffect, useCallback, type FormEvent } from 'react'
import { useSearchParams, useRouter } from 'next/navigation'
import { useStorage } from '@/packages/core/hooks/useStorage'
import { Garden } from '@/types'
import { ArrowLeft, Plus, Trash2, TrendingUp, History, Leaf, FlaskConical, X } from 'lucide-react'
import Link from 'next/link'
import {
  getLandZones,
  createLandZone,
  deleteLandZone,
  toggleZoneStatus,
  getZoneStats,
  calculateZoneSoilHealth,
  getZoneRotationSuggestions,
  getZoneHistory,
  type LandZone,
  type ZoneStats,
  type ZoneSoilHealth,
  type ZoneRotationSuggestion,
  type ZoneHistoryEntry,
} from '@/services/landZoneService'
import type { LandZoneInput } from '@/lib/land-zones'
import { SoilAnalysisForm } from '@/components/soilAnalysis/SoilAnalysisForm'

const EMPTY_ZONE_FORM: LandZoneInput = {
  zoneName: '',
  zoneCode: '',
  shapeType: 'rectangle',
  lengthMeters: undefined,
  widthMeters: undefined,
  areaSquareMeters: undefined,
  currentStatus: 'active',
  soilType: '',
  notes: '',
}

export default function LandZonesPage() {
  const { storageProvider } = useStorage()
  const searchParams = useSearchParams()
  const router = useRouter()
  
  const [gardens, setGardens] = useState<Garden[]>([])
  const [selectedGarden, setSelectedGarden] = useState<Garden | null>(null)
  const [zones, setZones] = useState<LandZone[]>([])
  const [loading, setLoading] = useState(true)
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [zoneForm, setZoneForm] = useState<LandZoneInput>(EMPTY_ZONE_FORM)
  const [createError, setCreateError] = useState<string | null>(null)
  const [creatingZone, setCreatingZone] = useState(false)
  const [selectedZoneForHistory, setSelectedZoneForHistory] = useState<string | null>(null)
  const [zoneHistory, setZoneHistory] = useState<ZoneHistoryEntry[]>([])
  const [historyLoading, setHistoryLoading] = useState(false)
  const [historyError, setHistoryError] = useState<string | null>(null)
  const [selectedZoneForSoilAnalysis, setSelectedZoneForSoilAnalysis] = useState<string | null>(null)
  
  // Zone stats cache
  const [zoneStats, setZoneStats] = useState<Map<string, ZoneStats>>(new Map())
  const [zoneSoilHealth, setZoneSoilHealth] = useState<Map<string, ZoneSoilHealth>>(new Map())
  const [zoneRotationSuggestions, setZoneRotationSuggestions] = useState<Map<string, ZoneRotationSuggestion[]>>(new Map())

  const gardenId = searchParams.get('garden')

  const loadZones = useCallback(async (targetGardenId: string) => {
    try {
      const loadedZones = await getLandZones(targetGardenId)
      setZones(loadedZones)

      const statsMap = new Map<string, ZoneStats>()
      const healthMap = new Map<string, ZoneSoilHealth>()
      const suggestionsMap = new Map<string, ZoneRotationSuggestion[]>()

      for (const zone of loadedZones) {
        const [stats, health, suggestions] = await Promise.all([
          getZoneStats(zone.id),
          calculateZoneSoilHealth(zone.id),
          getZoneRotationSuggestions(zone.id)
        ])

        if (stats) statsMap.set(zone.id, stats)
        if (health) healthMap.set(zone.id, health)
        suggestionsMap.set(zone.id, suggestions)
      }

      setZoneStats(statsMap)
      setZoneSoilHealth(healthMap)
      setZoneRotationSuggestions(suggestionsMap)
    } catch (error) {
      console.error('Error loading zones:', error)
    }
  }, [])

  const loadData = useCallback(async () => {
    try {
      setLoading(true)
      const allGardens = await storageProvider.getGardens()
      // Filtra: escludi colture specializzate (hanno le loro pagine dedicate)
      const specializedTypes = ['Orchard', 'OliveGrove', 'Vineyard']
      const loadedGardens = allGardens.filter(g => !specializedTypes.includes(g.gardenType || ''))
      setGardens(loadedGardens)
      
      const garden = gardenId 
        ? loadedGardens.find(g => g.id === gardenId)
        : loadedGardens[0]
      
      if (garden) {
        setSelectedGarden(garden)
        await loadZones(garden.id)
      } else {
        setSelectedGarden(null)
        setZones([])
      }
    } catch (error) {
      console.error('Error loading data:', error)
    } finally {
      setLoading(false)
    }
  }, [gardenId, loadZones, storageProvider])

  useEffect(() => {
    void loadData()
  }, [loadData])

  const handleOpenHistory = async (zoneId: string) => {
    setSelectedZoneForHistory(zoneId)
    setZoneHistory([])
    setHistoryError(null)
    setHistoryLoading(true)
    try {
      setZoneHistory(await getZoneHistory(zoneId))
    } catch (error) {
      console.error('Error loading zone history:', error)
      setHistoryError('Impossibile caricare lo storico della zona.')
    } finally {
      setHistoryLoading(false)
    }
  }

  const handleToggleStatus = async (zoneId: string) => {
    try {
      await toggleZoneStatus(zoneId)
      if (selectedGarden) {
        await loadZones(selectedGarden.id)
      }
    } catch (error) {
      console.error('Error toggling zone status:', error)
      alert('❌ Errore durante il cambio di status')
    }
  }

  const handleDeleteZone = async (zoneId: string, zoneName: string) => {
    if (!confirm(`Sei sicuro di voler eliminare la zona "${zoneName}"?\n\nATTENZIONE: Questo eliminerà anche tutta la memoria del terreno associata!`)) {
      return
    }

    try {
      await deleteLandZone(zoneId)
      if (selectedGarden) {
        await loadZones(selectedGarden.id)
      }
      alert('✅ Zona eliminata con successo')
    } catch (error) {
      console.error('Error deleting zone:', error)
      alert('❌ Errore durante l\'eliminazione della zona')
    }
  }

  const handleCreateZone = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!selectedGarden || creatingZone) return

    setCreateError(null)
    setCreatingZone(true)
    try {
      await createLandZone(selectedGarden.id, zoneForm)
      await loadZones(selectedGarden.id)
      setZoneForm(EMPTY_ZONE_FORM)
      setShowCreateModal(false)
    } catch (error) {
      console.error('Error creating zone:', error)
      setCreateError(
        error instanceof Error
          ? `Impossibile creare la zona: ${error.message}`
          : 'Impossibile creare la zona. Riprova.',
      )
    } finally {
      setCreatingZone(false)
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p className="text-gray-600">Caricamento...</p>
      </div>
    )
  }

  if (!selectedGarden) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center p-8">
          <h2 className="text-2xl font-bold text-gray-900 mb-4">Nessun orto trovato</h2>
          <p className="text-gray-600 mb-6">Crea il tuo primo orto per gestire le zone</p>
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
          <LandTrail garden={selectedGarden.id} current="Zone"/>
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-4">
              <Link
                href={'/app/garden?'+landQuery(selectedGarden.id)} aria-label="Torna ai terreni"
                className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
              >
                <ArrowLeft size={20} />
              </Link>
              <div>
                <h1 className="text-2xl md:text-3xl font-bold text-gray-900 flex items-center gap-3">
                  Zone del terreno
                </h1>
                <p className="text-gray-600 mt-1">
                  {selectedGarden.name} • {zones.length} zone configurate
                </p>
              </div>
            </div>
            <button
              onClick={() => setShowCreateModal(true)}
              className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors flex items-center gap-2"
            >
              <Plus size={16} />
              Nuova Zona
            </button>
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
                    router.push(`/app/garden/zones?garden=${newGarden.id}`)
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
        {zones.length === 0 ? (
          <div className="bg-white rounded-lg border border-gray-200 p-8 text-center">
            <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
              <Leaf className="text-green-600" size={32} />
            </div>
            <h3 className="text-xl font-semibold text-gray-900 mb-2">Nessuna zona configurata</h3>
            <p className="text-gray-600 mb-6">
              Crea le tue prime zone per organizzare la rotazione delle colture e preservare la memoria del terreno
            </p>
            <button
              onClick={() => setShowCreateModal(true)}
              className="inline-flex items-center gap-2 px-6 py-3 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors"
            >
              <Plus size={20} />
              Crea Prima Zona
            </button>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Zones Grid */}
            {zones.map((zone) => {
              const stats = zoneStats.get(zone.id)
              const health = zoneSoilHealth.get(zone.id)
              const suggestions = zoneRotationSuggestions.get(zone.id)
              const isActive = zone.current_status === 'active'

              return (
                <div 
                  key={zone.id} 
                  className={`bg-white rounded-xl border-2 ${
                    isActive ? 'border-green-300' : 'border-yellow-300'
                  } hover:shadow-xl transition-all duration-300 overflow-hidden`}
                >
                  {/* Header */}
                  <div className={`${
                    isActive 
                      ? 'bg-gradient-to-r from-green-500 to-green-600' 
                      : 'bg-gradient-to-r from-yellow-500 to-yellow-600'
                  } p-6 text-white`}>
                    <div className="flex items-center justify-between">
                      <div>
                        <h3 className="text-2xl font-bold">{zone.zone_name}</h3>
                        {zone.zone_code && (
                          <p className="text-sm opacity-90 mt-1">Codice: {zone.zone_code}</p>
                        )}
                      </div>
                      <div className="text-right">
                        <div className="text-3xl mb-1">{isActive ? '🟢' : '🟡'}</div>
                        <div className="text-sm font-medium">
                          {isActive ? 'ATTIVA' : 'RIPOSO'}
                        </div>
                        <div className="text-xs opacity-90 mt-1">
                          dal {new Date(zone.status_since).toLocaleDateString('it-IT')}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Content */}
                  <div className="p-6">
                    {/* Basic Info */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
                      <div className="flex items-center gap-3">
                        <div className="w-12 h-12 bg-blue-100 rounded-lg flex items-center justify-center">
                          <span className="text-2xl">📏</span>
                        </div>
                        <div>
                          <div className="text-sm text-gray-600">Superficie</div>
                          <div className="text-lg font-bold text-gray-900">{zone.area_hectares} ha</div>
                        </div>
                      </div>

                      {zone.soil_type && (
                        <div className="flex items-center gap-3">
                          <div className="w-12 h-12 bg-amber-100 rounded-lg flex items-center justify-center">
                            <span className="text-2xl">🌱</span>
                          </div>
                          <div>
                            <div className="text-sm text-gray-600">Tipo Terreno</div>
                            <div className="text-lg font-bold text-gray-900 capitalize">{zone.soil_type}</div>
                          </div>
                        </div>
                      )}

                      {stats && (
                        <div className="flex items-center gap-3">
                          <div className="w-12 h-12 bg-purple-100 rounded-lg flex items-center justify-center">
                            <span className="text-2xl">🌾</span>
                          </div>
                          <div>
                            <div className="text-sm text-gray-600">Filari Attivi</div>
                            <div className="text-lg font-bold text-gray-900">{stats.activeFieldRows}</div>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Soil Health */}
                    {health && (
                      <div className="mb-6 p-4 bg-gradient-to-r from-green-50 to-blue-50 border border-green-200 rounded-lg">
                        <div className="flex items-center justify-between mb-3">
                          <h4 className="font-semibold text-gray-900 flex items-center gap-2">
                            <TrendingUp size={18} className="text-green-600" />
                            Salute del Terreno
                          </h4>
                          <div className="text-2xl font-bold text-green-600">
                            {health.health_score}/100
                          </div>
                        </div>
                        <div className="grid grid-cols-3 gap-4 text-sm">
                          <div>
                            <div className="text-gray-600">Bilancio Azoto</div>
                            <div className={`font-bold ${
                              health.nitrogen_balance > 0 ? 'text-green-600' : 'text-red-600'
                            }`}>
                              {health.nitrogen_balance > 0 ? '+' : ''}{health.nitrogen_balance}
                            </div>
                          </div>
                          <div>
                            <div className="text-gray-600">Diversità</div>
                            <div className="font-bold text-blue-600">{health.diversity_score}</div>
                          </div>
                          <div>
                            <div className="text-gray-600">Colture Recenti</div>
                            <div className="font-bold text-purple-600">{health.recent_crops_count}</div>
                          </div>
                        </div>
                        <div className="mt-3 text-sm text-gray-700">
                          💡 {health.recommendation}
                        </div>
                      </div>
                    )}

                    {/* Rotation Suggestions */}
                    {suggestions && suggestions.length > 0 && (
                      <div className="mb-6 p-4 bg-purple-50 border border-purple-200 rounded-lg">
                        <h4 className="font-semibold text-gray-900 mb-3 flex items-center gap-2">
                          <Leaf size={18} className="text-purple-600" />
                          Suggerimenti Rotazione
                        </h4>
                        <div className="space-y-2">
                          {suggestions.slice(0, 3).map((suggestion, idx) => (
                            <div key={idx} className="flex items-center justify-between text-sm">
                              <div>
                                <span className="font-medium text-gray-900">{suggestion.family}</span>
                                <span className="text-gray-600 ml-2">• {suggestion.reason}</span>
                              </div>
                              <div className="flex items-center gap-2">
                                <span className={`px-2 py-1 rounded text-xs font-medium ${
                                  suggestion.nitrogen_benefit === 'high' 
                                    ? 'bg-green-100 text-green-700'
                                    : suggestion.nitrogen_benefit === 'medium'
                                    ? 'bg-yellow-100 text-yellow-700'
                                    : 'bg-gray-100 text-gray-700'
                                }`}>
                                  N: {suggestion.nitrogen_benefit}
                                </span>
                                <span className="text-purple-600 font-bold">{suggestion.score}</span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Notes */}
                    {zone.notes && (
                      <div className="mb-6 p-4 bg-gray-50 border border-gray-200 rounded-lg">
                        <h4 className="font-semibold text-gray-900 mb-2">📝 Note</h4>
                        <p className="text-sm text-gray-700">{zone.notes}</p>
                      </div>
                    )}

                    {/* Actions */}
                    <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                      <button
                        onClick={() => handleToggleStatus(zone.id)}
                        className={`px-4 py-2 rounded-lg font-medium transition-colors ${
                          isActive
                            ? 'bg-yellow-100 text-yellow-700 hover:bg-yellow-200'
                            : 'bg-green-100 text-green-700 hover:bg-green-200'
                        }`}
                      >
                        {isActive ? '🟡 Metti a Riposo' : '🟢 Attiva'}
                      </button>

                      <button
                        onClick={() => void handleOpenHistory(zone.id)}
                        className="px-4 py-2 bg-purple-100 text-purple-700 rounded-lg hover:bg-purple-200 transition-colors font-medium flex items-center justify-center gap-2"
                      >
                        <History size={16} />
                        Storico
                      </button>

                      <button
                        onClick={() => setSelectedZoneForSoilAnalysis(zone.id)}
                        className="px-4 py-2 bg-amber-100 text-amber-700 rounded-lg hover:bg-amber-200 transition-colors font-medium flex items-center justify-center gap-2"
                      >
                        <FlaskConical size={16} />
                        Analisi Suolo
                      </button>

                      <Link
                        href={`/app/garden/rows?garden=${selectedGarden.id}&zone=${zone.id}`}
                        className="px-4 py-2 bg-blue-100 text-blue-700 rounded-lg hover:bg-blue-200 transition-colors font-medium flex items-center justify-center gap-2"
                      >
                        <span>🌾</span>
                        Filari
                      </Link>

                      <button
                        onClick={() => handleDeleteZone(zone.id, zone.zone_name)}
                        className="px-4 py-2 bg-red-100 text-red-700 rounded-lg hover:bg-red-200 transition-colors font-medium flex items-center justify-center gap-2"
                      >
                        <Trash2 size={16} />
                        Elimina
                      </button>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </main>

      {selectedZoneForHistory && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50" role="presentation">
          <div
            className="bg-white rounded-lg shadow-xl max-w-3xl w-full p-6 max-h-[90vh] overflow-y-auto"
            role="dialog"
            aria-modal="true"
            aria-labelledby="zone-history-title"
          >
            <div className="flex items-start justify-between gap-4 mb-5">
              <div>
                <h2 id="zone-history-title" className="text-2xl font-bold text-gray-900">
                  Storico zona
                </h2>
                <p className="text-sm text-gray-600 mt-1">
                  {zones.find((zone) => zone.id === selectedZoneForHistory)?.zone_name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedZoneForHistory(null)}
                className="p-2 text-gray-500 hover:bg-gray-100 rounded-lg"
                aria-label="Chiudi storico zona"
              >
                <X size={20} />
              </button>
            </div>

            {historyLoading ? (
              <p className="py-8 text-center text-gray-600">Caricamento storico...</p>
            ) : historyError ? (
              <p role="alert" className="p-4 bg-red-50 border border-red-200 text-red-700 rounded-lg">
                {historyError}
              </p>
            ) : zoneHistory.length === 0 ? (
              <div className="py-8 text-center">
                <History className="mx-auto text-gray-400 mb-3" size={36} />
                <p className="font-medium text-gray-900">Nessuna coltura registrata</p>
                <p className="text-sm text-gray-600 mt-1">
                  Lo storico apparirà quando la memoria del terreno conterrà cicli colturali per questa zona.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-gray-200 text-left text-gray-600">
                      <th className="py-3 pr-4">Coltura</th>
                      <th className="py-3 pr-4">Famiglia</th>
                      <th className="py-3 pr-4">Impianto</th>
                      <th className="py-3 pr-4">Raccolta</th>
                      <th className="py-3 pr-4 text-right">Resa</th>
                      <th className="py-3 text-right">Qualità</th>
                    </tr>
                  </thead>
                  <tbody>
                    {zoneHistory.map((entry, index) => (
                      <tr
                        key={`${entry.planting_date}-${entry.crop_name}-${index}`}
                        className="border-b border-gray-100"
                      >
                        <td className="py-3 pr-4 font-medium text-gray-900">{entry.crop_name}</td>
                        <td className="py-3 pr-4 text-gray-700">{entry.crop_family}</td>
                        <td className="py-3 pr-4 text-gray-700">
                          {new Date(entry.planting_date).toLocaleDateString('it-IT')}
                        </td>
                        <td className="py-3 pr-4 text-gray-700">
                          {entry.harvest_date
                            ? new Date(entry.harvest_date).toLocaleDateString('it-IT')
                            : 'In corso'}
                        </td>
                        <td className="py-3 pr-4 text-right text-gray-700">
                          {entry.yield_kg == null ? 'n/d' : `${entry.yield_kg} kg`}
                        </td>
                        <td className="py-3 text-right text-gray-700">
                          {entry.quality_rating == null ? 'n/d' : `${entry.quality_rating}/5`}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {selectedZoneForSoilAnalysis && selectedGarden && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50" role="presentation">
          <div
            className="bg-white rounded-lg shadow-xl max-w-3xl w-full p-6 max-h-[90vh] overflow-y-auto"
            role="dialog"
            aria-modal="true"
            aria-labelledby="zone-soil-analysis-title"
          >
            <div className="flex items-start justify-between gap-4 mb-5">
              <div>
                <h2 id="zone-soil-analysis-title" className="text-2xl font-bold text-gray-900">
                  Analisi suolo
                </h2>
                <p className="text-sm text-gray-600 mt-1">
                  {zones.find((zone) => zone.id === selectedZoneForSoilAnalysis)?.zone_name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedZoneForSoilAnalysis(null)}
                className="p-2 text-gray-500 hover:bg-gray-100 rounded-lg"
                aria-label="Chiudi analisi suolo"
              >
                <X size={20} />
              </button>
            </div>
            <SoilAnalysisForm
              gardenId={selectedGarden.id}
              zoneId={selectedZoneForSoilAnalysis}
            />
          </div>
        </div>
      )}

      {/* Create Zone Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50" role="presentation">
          <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full p-6 max-h-[90vh] overflow-y-auto" role="dialog" aria-modal="true" aria-labelledby="create-zone-title">
            <h2 className="text-2xl font-bold text-gray-900 mb-4">Crea Nuova Zona</h2>
            <p className="text-sm text-gray-600 mb-5">
              La zona verrà associata a <strong>{selectedGarden.name}</strong>. L’utente e la proprietà
              dell’orto vengono verificati dal server.
            </p>
            <form onSubmit={handleCreateZone} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <label className="text-sm font-medium text-gray-700">
                  Nome zona *
                  <input
                    required
                    maxLength={120}
                    value={zoneForm.zoneName}
                    onChange={(event) => setZoneForm({ ...zoneForm, zoneName: event.target.value })}
                    className="mt-1 w-full px-3 py-2 border border-gray-300 rounded-lg"
                    placeholder="Es. Campo nord"
                  />
                </label>
                <label className="text-sm font-medium text-gray-700">
                  Codice
                  <input
                    maxLength={40}
                    value={zoneForm.zoneCode || ''}
                    onChange={(event) => setZoneForm({ ...zoneForm, zoneCode: event.target.value })}
                    className="mt-1 w-full px-3 py-2 border border-gray-300 rounded-lg"
                    placeholder="Es. NORD-01"
                  />
                </label>
              </div>

              <label className="block text-sm font-medium text-gray-700">
                Geometria *
                <select
                  value={zoneForm.shapeType}
                  onChange={(event) => setZoneForm({
                    ...zoneForm,
                    shapeType: event.target.value as LandZoneInput['shapeType'],
                  })}
                  className="mt-1 w-full px-3 py-2 border border-gray-300 rounded-lg"
                >
                  <option value="rectangle">Rettangolo (calcolo automatico)</option>
                  <option value="custom">Forma personalizzata (area nota)</option>
                </select>
              </label>

              {zoneForm.shapeType === 'rectangle' ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <label className="text-sm font-medium text-gray-700">
                    Lunghezza (m) *
                    <input
                      required
                      min="0.01"
                      step="0.01"
                      type="number"
                      value={zoneForm.lengthMeters ?? ''}
                      onChange={(event) => setZoneForm({
                        ...zoneForm,
                        lengthMeters: event.target.value ? Number(event.target.value) : undefined,
                      })}
                      className="mt-1 w-full px-3 py-2 border border-gray-300 rounded-lg"
                    />
                  </label>
                  <label className="text-sm font-medium text-gray-700">
                    Larghezza (m) *
                    <input
                      required
                      min="0.01"
                      step="0.01"
                      type="number"
                      value={zoneForm.widthMeters ?? ''}
                      onChange={(event) => setZoneForm({
                        ...zoneForm,
                        widthMeters: event.target.value ? Number(event.target.value) : undefined,
                      })}
                      className="mt-1 w-full px-3 py-2 border border-gray-300 rounded-lg"
                    />
                  </label>
                </div>
              ) : (
                <label className="block text-sm font-medium text-gray-700">
                  Superficie (m²) *
                  <input
                    required
                    min="0.01"
                    step="0.01"
                    type="number"
                    value={zoneForm.areaSquareMeters ?? ''}
                    onChange={(event) => setZoneForm({
                      ...zoneForm,
                      areaSquareMeters: event.target.value ? Number(event.target.value) : undefined,
                    })}
                    className="mt-1 w-full px-3 py-2 border border-gray-300 rounded-lg"
                  />
                </label>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <label className="text-sm font-medium text-gray-700">
                  Stato iniziale
                  <select
                    value={zoneForm.currentStatus}
                    onChange={(event) => setZoneForm({
                      ...zoneForm,
                      currentStatus: event.target.value as LandZoneInput['currentStatus'],
                    })}
                    className="mt-1 w-full px-3 py-2 border border-gray-300 rounded-lg"
                  >
                    <option value="active">Attiva</option>
                    <option value="resting">A riposo</option>
                  </select>
                </label>
                <label className="text-sm font-medium text-gray-700">
                  Tipo di terreno
                  <input
                    maxLength={80}
                    value={zoneForm.soilType || ''}
                    onChange={(event) => setZoneForm({ ...zoneForm, soilType: event.target.value })}
                    className="mt-1 w-full px-3 py-2 border border-gray-300 rounded-lg"
                    placeholder="Es. franco argilloso"
                  />
                </label>
              </div>

              <label className="block text-sm font-medium text-gray-700">
                Note
                <textarea
                  maxLength={2000}
                  rows={3}
                  value={zoneForm.notes || ''}
                  onChange={(event) => setZoneForm({ ...zoneForm, notes: event.target.value })}
                  className="mt-1 w-full px-3 py-2 border border-gray-300 rounded-lg"
                />
              </label>

              {createError && (
                <div role="alert" className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-lg">
                  {createError}
                </div>
              )}

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  disabled={creatingZone}
                  onClick={() => {
                    setCreateError(null)
                    setShowCreateModal(false)
                  }}
                  className="px-4 py-2 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300 disabled:opacity-50"
                >
                  Annulla
                </button>
                <button
                  type="submit"
                  disabled={creatingZone}
                  className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50"
                >
                  {creatingZone ? 'Creazione…' : 'Crea zona'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
