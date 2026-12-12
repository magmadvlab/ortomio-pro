/**
 * Unified Timeline Diary - Diario con Timeline Esistenti
 * 
 * Riutilizza i componenti timeline già ben progettati:
 * - TimelineView per operazioni agricole
 * - PhotoTimeline per documentazione fotografica  
 * - PlantLifecycleTimeline per cicli colturali
 * - Integrazione intelligente con AI e analytics
 */

'use client'

import { mergeWorkDiary } from '@/lib/mechanical-work/diary'
import React, { useState, useEffect, useMemo, useCallback } from 'react'
import {
  BookOpen,
  Calendar,
  Plus,
  Camera,
  BarChart3,
  Leaf,
  Activity,
  Download
} from 'lucide-react'
import { TimelineView } from '@/components/garden/TimelineView'
import { PhotoTimeline } from '@/components/photo/PhotoTimeline'
import { PlantLifecycleTimeline } from '@/components/planner/PlantLifecycleTimeline'
import DiaryPlannerIntegration from './DiaryPlannerIntegration'
import { createOperationalDiaryService } from '@/services/operationalDiaryService'
import type { DiaryEvent } from '@/types/diary'
import type { Garden, GardenTask } from '@/types'
import { useStorage } from '@/packages/core/hooks/useStorage'
import QuickEventModal, { type QuickEvent } from './QuickEventModal'

interface DiaryPhoto {
  id: string
  url: string
  date: Date
  plantName?: string
  notes?: string
}

type DiaryEventWithPlant = DiaryEvent & { plantName?: string }

interface UnifiedTimelineDiaryProps {
  gardenId: string
  garden: Garden
  tasks?: GardenTask[]
}

function diaryRange(filter: string) {
  const end = new Intl.DateTimeFormat('sv-SE', {timeZone:'Europe/Rome'}).format(new Date())
  const first = new Date(end+'T00:00:00Z')
  first.setUTCDate(first.getUTCDate() - (filter === 'last7' ? 6 : filter === 'last90' ? 89 : 29))
  return {start:first.toISOString().slice(0,10), end}
}

export default function UnifiedTimelineDiary({ 
  gardenId, 
  garden, 
  tasks = [] 
}: UnifiedTimelineDiaryProps) {
  const { storageProvider } = useStorage()
  const diaryService = useMemo(() => createOperationalDiaryService(storageProvider), [storageProvider])
  const [activeView, setActiveView] = useState<'timeline' | 'photos' | 'lifecycle' | 'analytics'>('timeline')
  const [entries, setEntries] = useState<DiaryEvent[]>([])
  const request = React.useRef(0)
  const [voided,setVoided] = useState<DiaryEvent[]>([])
  const [photos, setPhotos] = useState<DiaryPhoto[]>([])
  const [loading, setLoading] = useState(true)
  const [showQuickEvent, setShowQuickEvent] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [filters, setFilters] = useState({
    dateRange: 'last30',
    category: 'all',
    plantName: 'all'
  })

  const loadDiaryData = useCallback(async () => {
    const seq = ++request.current
    setLoading(true)
    try {
      // Carica entries dal servizio esistente
      setError(null)
      const range = diaryRange(filters.dateRange)
      const records = await diaryService.getEntries(gardenId, {
        includeVoided: true,
        dateRange: range,
        category: filters.category !== 'all' ? filters.category as 'harvest' | 'analysis' | 'growth' | 'planning' | 'protection' | 'seeding' | 'care' : undefined
      })
      
      const diaryEntries = records.filter(e => e.status !== 'voided')
      const works = filters.category === 'all' || filters.category === 'care'
        ? await storageProvider.getMechanicalWorks(gardenId, {dateFrom: range.start, dateTo: range.end})
        : []
      if (request.current !== seq) return
      setVoided(records.filter(e=>e.status==='voided'))
      setEntries(mergeWorkDiary(diaryEntries, works, gardenId))
      
      // Estrai foto dalle entries
      const photoEntries = diaryEntries
        .filter(entry => entry.photos && entry.photos.length > 0)
        .flatMap(entry => 
          entry.photos!.map(photoUrl => ({
            id: `${entry.id}-${photoUrl}`,
            url: photoUrl,
            date: new Date(entry.date),
            plantName: (entry as DiaryEventWithPlant).plantName || entry.operationData?.plantName,
            notes: entry.title
          }))
        )

      setPhotos(photoEntries)

    } catch (error) {
      if (request.current !== seq) return
      setEntries([])
      setVoided([])
      setPhotos([])
      console.error('Error loading diary data:', error)
      setError(error instanceof Error ? error.message : 'Diario non disponibile')
    } finally {
      if (request.current === seq) setLoading(false)
    }
  }, [diaryService, gardenId, filters, storageProvider])

  useEffect(() => {
    void loadDiaryData()
    return () => { request.current++ }
  }, [loadDiaryData])

  const saveQuickEvent = async (event: QuickEvent) => {
    const type = event.type === 'action' ? 'operation' : event.type === 'weather_event' ? 'weather' : event.type
    const photos = event.photos?.length && storageProvider.uploadPhoto
      ? await Promise.all(event.photos.map(file => storageProvider.uploadPhoto!(file, `diary-${crypto.randomUUID()}`, gardenId)))
      : []
    await diaryService.addEntry(gardenId, {
      date: event.date, time: event.time, type, category: type === 'issue' ? 'protection' : type === 'milestone' ? 'growth' : 'care',
      title: event.title, description: event.description, source: 'manual', verified: true,
      operationData: event.location ? { area: event.location } : undefined, photos, tags: event.tags,
      idempotencyKey: crypto.randomUUID(),
    })
    await loadDiaryData()
  }

  const editEntry = async (entry: DiaryEvent) => {
    const title = window.prompt('Titolo evento', entry.title)
    if (!title?.trim() || title === entry.title) return
    try { await diaryService.updateEntry(entry.id, { title: title.trim() }) }
    catch { setError('Modifica non confermata. Ricarica il Diario.'); return }
    await loadDiaryData()
  }

  const voidEntry = async (entry: DiaryEvent) => {
    const reason = window.prompt('Motivo dell’annullamento')
    if (!reason?.trim()) return
    try { await diaryService.voidEntry(entry.id, reason) }
    catch { setError('Annullamento non confermato. Ricarica il Diario.'); return }
    await loadDiaryData()
  }


  const convertEntriesToTasks = () => {
    return entries
      .filter(entry => entry.type === 'operation')
      .map(entry => ({
        id: entry.id,
        plantName: (entry as DiaryEventWithPlant).plantName || entry.operationData?.plantName || 'Generico',
        taskType: mapCategoryToTaskType(entry.category),
        date: entry.date,
        completed: entry.id.startsWith('work:') || (entry.performance ? entry.performance.effectiveness > 80 : false),
        variety: '',
        description: entry.description
      })) as unknown as GardenTask[]
  }

  const mapCategoryToTaskType = (category: string) => {
    const mapping: Record<string, string> = {
      'seeding': 'Sowing',
      'transplant': 'Transplant', 
      'harvest': 'Harvest',
      'irrigation': 'Watering',
      'fertilization': 'Fertilizing',
      'treatment': 'Treatment',
      'pruning': 'Pruning'
    }
    return mapping[category] || 'Other'
  }

  // Ottieni piante uniche per lifecycle timeline
  const getUniqueePlants = () => {
    const plants = [...new Set(entries.map(e => (e as DiaryEventWithPlant).plantName || e.operationData?.plantName).filter((p): p is string => Boolean(p)))]
    return plants.slice(0, 3) // Mostra solo le prime 3 piante
  }

  const renderViewContent = () => {
    if (loading) {
      return (
        <div className="flex items-center justify-center h-64">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-green-500"></div>
          <span className="ml-3 text-gray-600">Caricamento diario...</span>
        </div>
      )
    }

    switch (activeView) {
      case 'timeline':
        return (
          <div className="space-y-6">
            <TimelineView garden={garden} tasks={convertEntriesToTasks()} onUpdateTask={() => {}} />
            <section className="rounded-xl border border-gray-200 bg-white p-4">
              <h3 className="mb-3 font-semibold text-gray-900">Registro eventi</h3>
              <p className="text-sm">Export JSON include gli eventi attivi e le lavorazioni del registro filtrato. Gli annullamenti sono esclusi.</p>
              {voided.length > 0 && <details className="my-3"><summary>Eventi annullati ({voided.length})</summary>
                {voided.map(e=><p key={e.id}>{e.date} · {e.title} · {e.voidReason}</p>)}
              </details>}
              <div className="divide-y">{entries.map(entry => <article data-event-id={entry.id} key={entry.id} className="flex items-start gap-3 py-3">
                <div className="min-w-0 flex-1"><p className="text-sm font-medium text-gray-900">{entry.title}</p><p className="text-xs text-gray-500">{entry.date} · {entry.type} · {entry.category}</p><p className="mt-1 text-sm text-gray-700">{entry.description}</p></div>
                {entry.id.startsWith('work:') ? <a href="/app/mechanical-work" className="text-sm text-green-700">Apri Lavorazioni</a> : <>
                <button onClick={() => editEntry(entry)} className="text-xs font-medium text-blue-700 hover:underline">Modifica</button>
                <button onClick={() => voidEntry(entry)} className="text-xs font-medium text-red-700 hover:underline">Annulla</button></>}
              </article>)}</div>
              {entries.length === 0 && <p className="py-5 text-center text-sm text-gray-500">Nessun evento registrato.</p>}
            </section>
          </div>
        )
      
      case 'photos':
        return <PhotoTimeline photos={photos} />
      
      case 'lifecycle':
        return (
          <div className="space-y-6">
            {getUniqueePlants().map(plantName => (
              <PlantLifecycleTimeline
                key={plantName}
                plantName={plantName}
                sowingMonths={[2, 3, 4]} // Esempio: Mar-Apr-Mag
                transplantMonths={[4, 5]} // Esempio: Mag-Giu
                harvestMonths={[7, 8, 9]} // Esempio: Ago-Set-Ott
              />
            ))}
            {getUniqueePlants().length === 0 && (
              <div className="text-center py-8 text-gray-500">
                <Leaf size={48} className="mx-auto mb-4 text-gray-300" />
                <p>Nessuna pianta registrata nel diario</p>
              </div>
            )}
          </div>
        )
      
      case 'analytics':
        return (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Analytics Cards */}
            <div className="bg-white rounded-xl border border-gray-200 p-6">
              <div className="flex items-center gap-3 mb-4">
                <BarChart3 className="text-green-600" size={20} />
                <h3 className="font-semibold text-gray-900">Performance Operazioni</h3>
              </div>
              <div className="space-y-3">
                {entries.slice(0, 5).map(entry => (
                  <div key={entry.id} className="flex items-center justify-between">
                    <span className="text-sm text-gray-600">{entry.title}</span>
                    <div className="flex items-center gap-2">
                      <div className="w-16 bg-gray-200 rounded-full h-2">
                        <div 
                          className="bg-green-500 h-2 rounded-full"
                          style={{ width: `${entry.performance?.effectiveness || 0}%` }}
                        />
                      </div>
                      <span className="text-xs text-gray-500">
                        {entry.performance?.effectiveness || 0}%
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white rounded-xl border border-gray-200 p-6">
              <div className="flex items-center gap-3 mb-4">
                <Activity className="text-blue-600" size={20} />
                <h3 className="font-semibold text-gray-900">Attività Recenti</h3>
              </div>
              <div className="space-y-3">
                {entries.slice(0, 5).map(entry => (
                  <div key={entry.id} className="flex items-start gap-3">
                    <div className="w-2 h-2 bg-blue-500 rounded-full mt-2 flex-shrink-0" />
                    <div>
                      <p className="text-sm font-medium text-gray-900">{entry.title}</p>
                      <p className="text-xs text-gray-500">
                        {new Date(entry.date).toLocaleDateString('it-IT')}
                        {(entry as DiaryEventWithPlant).plantName || (entry.operationData?.plantName && ` • ${entry.operationData.plantName}`)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )
      
      default:
        return null
    }
  }

  return (
    <div className="space-y-6">
      {/* Header con Navigation */}
      <div className="bg-white rounded-xl border border-gray-200 p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
          <div className="flex items-center gap-3">
            <BookOpen className="text-green-600" size={24} />
            <div>
              <h2 className="text-xl font-bold text-gray-900">Diario Operativo</h2>
              <p className="text-sm text-gray-600">Timeline unificata e intelligente</p>
            </div>
          </div>
          
          <div className="flex items-center gap-2">
            <button onClick={() => setShowQuickEvent(true)} className="flex items-center gap-2 px-3 py-2 text-sm bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors">
              <Plus size={16} />
              Nuova Entry
            </button>
            <button disabled={loading || !!error || !entries.length} onClick={()=>{
              const link = document.createElement('a')
              link.href = URL.createObjectURL(new Blob([JSON.stringify({gardenId,filters,entries},null,2)],{type:'application/json'}))
              link.download = 'diario-'+gardenId+'.json'
              link.click()
              setTimeout(()=>URL.revokeObjectURL(link.href),1000)
            }} className="flex items-center gap-2 px-3 py-2 text-sm border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50">
              <Download size={16} />
              Export
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap gap-2">
          {[
            { key: 'timeline', label: 'Timeline', icon: Calendar },
            { key: 'photos', label: 'Foto', icon: Camera },
            { key: 'lifecycle', label: 'Cicli', icon: Leaf },
            { key: 'analytics', label: 'Analytics', icon: BarChart3 }
          ].map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              onClick={() => setActiveView(key as 'timeline' | 'photos' | 'lifecycle' | 'analytics')}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                activeView === key
                  ? 'bg-green-100 text-green-700 border border-green-200'
                  : 'text-gray-600 hover:bg-gray-100'
              }`}
            >
              <Icon size={16} />
              {label}
            </button>
          ))}
        </div>

        {/* Filters */}
        <div className="flex flex-wrap gap-3 mt-4 pt-4 border-t border-gray-200">
          <select
            aria-label="Periodo eventi" value={filters.dateRange}
            onChange={(e) => setFilters(prev => ({ ...prev, dateRange: e.target.value }))}
            className="px-3 py-2 border border-gray-300 rounded-lg text-sm"
          >
            <option value="last7">Ultimi 7 giorni</option>
            <option value="last30">Ultimi 30 giorni</option>
            <option value="last90">Ultimi 90 giorni</option>
          </select>
          
          <select
            aria-label="Categoria eventi" value={filters.category}
            onChange={(e) => setFilters(prev => ({ ...prev, category: e.target.value }))}
            className="px-3 py-2 border border-gray-300 rounded-lg text-sm"
          >
            <option value="all">Tutte le categorie</option>
            <option value="seeding">Semine</option>
            <option value="care">Cura e lavorazioni</option>
            <option value="protection">Protezione</option>
            <option value="growth">Crescita</option>
            <option value="analysis">Analisi</option>
            <option value="planning">Pianificazione</option>
            <option value="harvest">Raccolti</option>
          </select>
        </div>
      </div>

      {/* Content Area */}
      <div className="min-h-[400px]">
        {error && <div className="mb-4 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</div>}
        {renderViewContent()}
      </div>

      <QuickEventModal isOpen={showQuickEvent} onClose={() => setShowQuickEvent(false)} onSave={saveQuickEvent} gardenId={gardenId} />

      {/* AI Integration */}
      <DiaryPlannerIntegration
        gardenId={gardenId}
        garden={garden}
        tasks={tasks}
      />
    </div>
  )
}
