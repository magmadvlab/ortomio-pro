/**
 * ActivityRegistry - Registro completo delle attività dell'orto
 * Sistema per visualizzare, filtrare e analizzare tutte le attività registrate
 */

import React, { useState, useEffect } from 'react'
import {
  Search,
  Download,
  Eye,
  Clock,
  MapPin,
  Camera,
  FileText,
  TrendingUp,
  BarChart3,
  Activity,
  Leaf,
  Droplets,
  Package,
  Bug,
  Thermometer,
  X,
  type LucideIcon
} from 'lucide-react'
import { GardenTask } from '@/types'
import type { IStorageProvider } from '@/packages/core/storage/interface'
import type { OperationalLedgerSummary, OperationalLedgerUnifiedEvent } from '@/services/operationalLedgerService'
import { getOperationalLedgerSummary } from '@/services/operationalLedgerService'
import { format, parseISO, isWithinInterval, startOfMonth, endOfMonth } from 'date-fns'
import { it } from 'date-fns/locale'

// `GardenTask` non ha mai avuto questi 4 campi (esiste solo `durationMinutes`, non usato qui):
// restano sempre i default/fallback qui sotto.
type LegacyTaskActivityFields = {
  location?: string
  unit?: string
  estimatedDuration?: number
  assignedTo?: string
}

interface ActivityRecord {
  id: string
  date: string
  type: 'task' | 'observation' | 'harvest' | 'treatment' | 'photo' | 'note' | 'ledger'
  category: string
  title: string
  description: string
  plantName?: string
  location?: string
  weather?: {
    temperature: number
    humidity: number
    conditions: string
  }
  photos?: string[]
  quantity?: number
  unit?: string
  cost?: number
  duration?: number // minuti
  operator?: string
  notes?: string
  completed: boolean
  completedAt?: string
  linkedTaskId?: string
  source?: string
  resultClass?: string | null
  hasMeasuredResult?: boolean
  hasExecutionEvidence?: boolean
}

interface ActivityRegistryProps {
  tasks?: GardenTask[]
  gardenId?: string
  storageProvider?: Pick<
    IStorageProvider,
    | 'getAgronomicOperationOutcomeProjection'
    | 'getAgronomicOperationSignalProjection'
    | 'getAgronomicPrecisionExecutionProjection'
  >
  onTaskUpdate?: (task: GardenTask) => void
  onExportData?: () => void
}

export default function ActivityRegistry({
  tasks = [],
  gardenId,
  storageProvider,
  onExportData
}: ActivityRegistryProps) {
  const [activities, setActivities] = useState<ActivityRecord[]>([])
  const [filteredActivities, setFilteredActivities] = useState<ActivityRecord[]>([])
  const [ledgerSummary, setLedgerSummary] = useState<OperationalLedgerSummary | null>(null)
  const [ledgerLoading, setLedgerLoading] = useState(false)
  const [ledgerError, setLedgerError] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedType, setSelectedType] = useState<string>('all')
  const [selectedMonth, setSelectedMonth] = useState<string>(format(new Date(), 'yyyy-MM'))
  const [selectedActivity, setSelectedActivity] = useState<ActivityRecord | null>(null)
  const [showDetails, setShowDetails] = useState(false)
  const [viewMode, setViewMode] = useState<'list' | 'timeline' | 'stats'>('list')
  const isLedgerPrimary = Boolean(ledgerSummary?.events?.length)
  const isTaskFallbackMode = Boolean(gardenId && !ledgerLoading && !isLedgerPrimary)

  const buildLedgerActivityRecord = (event: OperationalLedgerUnifiedEvent): ActivityRecord => {
    const category = event.category || event.family
    const kind = event.kind || event.source
    const hasEvidence = event.hasExecutionEvidence || event.hasMeasuredResult

    return {
      id: event.id,
      date: event.occurredAt || new Date(0).toISOString(),
      type: event.family === 'outcome' ? 'task' : 'ledger',
      category,
      title: `${category} - ${kind}`,
      description: [
        event.source,
        event.resultClass ? `esito: ${event.resultClass}` : null,
        event.hasExecutionEvidence ? 'evidenza esecuzione' : null,
        event.hasMeasuredResult ? 'risultato misurato' : null,
      ].filter(Boolean).join(' · '),
      completed: hasEvidence,
      completedAt: event.occurredAt || undefined,
      linkedTaskId: event.taskId || undefined,
      source: event.source,
      resultClass: event.resultClass,
      hasMeasuredResult: event.hasMeasuredResult,
      hasExecutionEvidence: event.hasExecutionEvidence,
    }
  }

  // Converti ledger reale o, in fallback, tasks in activity records
  useEffect(() => {
    if (ledgerSummary?.events?.length) {
      setActivities(ledgerSummary.events.map(buildLedgerActivityRecord))
      return
    }

    if (!tasks || tasks.length === 0) {
      setActivities([])
      return
    }

    const activityRecords: ActivityRecord[] = tasks.map(task => {
      const legacyTask = task as GardenTask & LegacyTaskActivityFields
      return {
        id: task.id,
        date: task.actualCompletedDate || task.date,
        type: 'task',
        category: getTaskCategory(task.taskType),
        title: `${task.taskType} - ${task.plantName}`,
        description: task.notes || `${task.taskType} per ${task.plantName}`,
        plantName: task.plantName,
        location: legacyTask.location || 'Non specificata',
        quantity: task.quantity,
        unit: legacyTask.unit,
        duration: legacyTask.estimatedDuration,
        operator: legacyTask.assignedTo || 'Utente',
        notes: task.notes,
        completed: task.completed,
        completedAt: task.actualCompletedDate,
        linkedTaskId: task.id
      }
    })

    setActivities(activityRecords)
  }, [ledgerSummary, tasks])

  useEffect(() => {
    let cancelled = false

    const loadLedgerSummary = async () => {
      if (!gardenId || !storageProvider) {
        setLedgerSummary(null)
        setLedgerError(null)
        setLedgerLoading(false)
        return
      }

      setLedgerLoading(true)
      setLedgerError(null)

      try {
        const filters: { from?: string; to?: string; limit: number } = { limit: 500 }
        if (selectedMonth) {
          const [year, month] = selectedMonth.split('-')
          const parsedYear = parseInt(year)
          const parsedMonth = parseInt(month)
          if (Number.isFinite(parsedYear) && Number.isFinite(parsedMonth)) {
            const monthStart = startOfMonth(new Date(parsedYear, parsedMonth - 1))
            const monthEnd = endOfMonth(new Date(parsedYear, parsedMonth - 1))
            filters.from = monthStart.toISOString()
            filters.to = monthEnd.toISOString()
          }
        }

        const summary = await getOperationalLedgerSummary(storageProvider, gardenId, filters)

        if (!cancelled) {
          setLedgerSummary(summary)
        }
      } catch (error) {
        if (!cancelled) {
          setLedgerSummary(null)
          setLedgerError(error instanceof Error ? error.message : 'Impossibile leggere il ledger operativo')
        }
      } finally {
        if (!cancelled) {
          setLedgerLoading(false)
        }
      }
    }

    loadLedgerSummary()

    return () => {
      cancelled = true
    }
  }, [gardenId, selectedMonth, storageProvider])

  // Filtra attività
  useEffect(() => {
    let filtered = activities

    // Filtro per tipo
    if (selectedType !== 'all') {
      filtered = filtered.filter(activity => activity.type === selectedType)
    }

    // Filtro per mese
    if (selectedMonth) {
      const [year, month] = selectedMonth.split('-')
      const monthStart = startOfMonth(new Date(parseInt(year), parseInt(month) - 1))
      const monthEnd = endOfMonth(new Date(parseInt(year), parseInt(month) - 1))
      
      filtered = filtered.filter(activity => {
        const activityDate = parseISO(activity.date)
        return isWithinInterval(activityDate, { start: monthStart, end: monthEnd })
      })
    }

    // Filtro per ricerca
    if (searchQuery) {
      filtered = filtered.filter(activity =>
        activity.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        activity.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
        activity.plantName?.toLowerCase().includes(searchQuery.toLowerCase())
      )
    }

    // Ordina per data (più recenti prima)
    filtered.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())

    setFilteredActivities(filtered)
  }, [activities, selectedType, selectedMonth, searchQuery])

  const getTaskCategory = (taskType: string): string => {
    const categories: Record<string, string> = {
      'Sowing': 'Semina',
      'Transplant': 'Trapianto',
      'Irrigation': 'Irrigazione',
      'Fertilization': 'Concimazione',
      'Pruning': 'Potatura',
      'Harvest': 'Raccolta',
      'Treatment': 'Trattamento',
      'Weeding': 'Diserbo',
      'Mulching': 'Pacciamatura',
      'Tilling': 'Lavorazione'
    }
    return categories[taskType] || taskType
  }

  const getTypeIcon = (type: string) => {
    const icons: Record<string, LucideIcon> = {
      'task': Activity,
      'observation': Eye,
      'harvest': Package,
      'treatment': Bug,
      'photo': Camera,
      'note': FileText,
      'ledger': BarChart3
    }
    const Icon = icons[type] || Activity
    return <Icon size={16} />
  }

  const getTypeColor = (type: string): string => {
    const colors: Record<string, string> = {
      'task': 'bg-blue-100 text-blue-700',
      'observation': 'bg-green-100 text-green-700',
      'harvest': 'bg-orange-100 text-orange-700',
      'treatment': 'bg-red-100 text-red-700',
      'photo': 'bg-purple-100 text-purple-700',
      'note': 'bg-gray-100 text-gray-700',
      'ledger': 'bg-emerald-100 text-emerald-700'
    }
    return colors[type] || 'bg-gray-100 text-gray-700'
  }

  const calculateStats = () => {
    const stats = {
      totalActivities: filteredActivities.length,
      completedTasks: filteredActivities.filter(a => a.completed).length,
      totalHarvest: filteredActivities
        .filter(a => a.type === 'harvest' && a.quantity)
        .reduce((sum, a) => sum + (a.quantity || 0), 0),
      totalDuration: filteredActivities
        .filter(a => a.duration)
        .reduce((sum, a) => sum + (a.duration || 0), 0),
      byType: activities.reduce((acc, activity) => {
        acc[activity.type] = (acc[activity.type] || 0) + 1
        return acc
      }, {} as Record<string, number>)
    }
    return stats
  }

  const stats = calculateStats()

  const handleActivityClick = (activity: ActivityRecord) => {
    setSelectedActivity(activity)
    setShowDetails(true)
  }

  const handleExport = () => {
    if (onExportData) {
      onExportData()
    } else {
      // Export CSV semplice
      const csvData = filteredActivities.map(activity => ({
        Data: format(parseISO(activity.date), 'dd/MM/yyyy'),
        Tipo: activity.type,
        Categoria: activity.category,
        Titolo: activity.title,
        Pianta: activity.plantName || '',
        Ubicazione: activity.location || '',
        Quantità: activity.quantity || '',
        Unità: activity.unit || '',
        Durata: activity.duration ? `${activity.duration} min` : '',
        Operatore: activity.operator || '',
        Note: activity.notes || ''
      }))

      if (csvData.length === 0) {
        return
      }
      
      const csv = [
        Object.keys(csvData[0]).join(','),
        ...csvData.map(row => Object.values(row).join(','))
      ].join('\n')
      
      const blob = new Blob([csv], { type: 'text/csv' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `registro-attivita-${selectedMonth}.csv`
      a.click()
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-xl shadow-lg border border-gray-200 p-6">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h2 className="text-2xl font-bold text-gray-900 flex items-center gap-3">
              Registro Attività
            </h2>
            <p className="text-gray-600 mt-1">
              Cronologia completa di tutte le attività dell'orto
            </p>
          </div>
          
          <div className="flex items-center gap-3">
            {/* View Mode Toggle */}
            <div className="flex bg-gray-100 rounded-lg p-1">
              {[
                { id: 'list' as const, icon: FileText, label: 'Lista' },
                { id: 'timeline' as const, icon: Clock, label: 'Timeline' },
                { id: 'stats' as const, icon: BarChart3, label: 'Statistiche' }
              ].map(mode => (
                <button
                  key={mode.id}
                  onClick={() => setViewMode(mode.id)}
                  className={`flex items-center gap-2 px-3 py-2 rounded-md text-sm font-medium transition-colors ${
                    viewMode === mode.id
                      ? 'bg-white text-gray-900 shadow-sm'
                      : 'text-gray-600 hover:text-gray-900'
                  }`}
                >
                  <mode.icon size={16} />
                  {mode.label}
                </button>
              ))}
            </div>
            
            <button
              onClick={handleExport}
              className="flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors active:scale-[0.98]"
            >
              <Download size={16} />
              Esporta
            </button>
          </div>
        </div>

        {/* Filtri */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {/* Ricerca */}
          <div className="relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" size={16} />
            <input
              type="text"
              placeholder="Cerca attività..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent"
            />
          </div>

          {/* Filtro Tipo */}
          <select
            value={selectedType}
            onChange={(e) => setSelectedType(e.target.value)}
            className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent"
          >
            <option value="all">Tutti i tipi</option>
            <option value="task">Task</option>
            <option value="observation">Osservazioni</option>
            <option value="harvest">Raccolti</option>
            <option value="treatment">Trattamenti</option>
            <option value="photo">Foto</option>
            <option value="note">Note</option>
          </select>

          {/* Filtro Mese */}
          <input
            type="month"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent"
          />

          {/* Statistiche rapide */}
          <div className="text-sm text-gray-600">
            <div className="font-semibold">{stats.totalActivities} attività</div>
            <div>{stats.completedTasks} completate</div>
          </div>
        </div>

        {(gardenId || ledgerSummary || ledgerLoading || ledgerError) && (
          <div className="mt-6 border border-gray-200 rounded-lg p-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h3 className="text-sm font-semibold text-gray-900 flex items-center gap-2">
                  <BarChart3 size={16} className="text-green-700" />
                  Ledger operativo
                </h3>
                <p className="text-xs text-gray-500 mt-1">
                  Proiezioni reali outcome, segnali specializzati ed esecuzioni precision per il mese selezionato
                </p>
              </div>
              {ledgerLoading && <span className="text-xs text-gray-500">Caricamento...</span>}
              {ledgerError && <span className="text-xs text-red-600">Ledger non disponibile</span>}
            </div>

            {isTaskFallbackMode && (
              <p className={`mt-3 text-xs ${ledgerError ? 'text-red-600' : 'text-amber-700'}`}>
                {ledgerError
                  ? 'Vista degradata: il ledger DB non e raggiungibile, quindi la lista mostra solo i task gia disponibili.'
                  : 'Nessun evento ledger per il periodo selezionato: la lista mostra i task reali disponibili come fallback, non una proiezione locale equivalente.'}
              </p>
            )}

            {!ledgerLoading && !ledgerError && (
              <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mt-4 text-sm">
                <div>
                  <div className="font-semibold text-gray-900">{ledgerSummary?.totalEvents || 0}</div>
                  <div className="text-xs text-gray-500">eventi</div>
                </div>
                <div>
                  <div className="font-semibold text-gray-900">{ledgerSummary?.outcomeEvents || 0}</div>
                  <div className="text-xs text-gray-500">outcome</div>
                </div>
                <div>
                  <div className="font-semibold text-gray-900">{ledgerSummary?.signalEvents || 0}</div>
                  <div className="text-xs text-gray-500">segnali</div>
                </div>
                <div>
                  <div className="font-semibold text-gray-900">{ledgerSummary?.precisionExecutionEvents || 0}</div>
                  <div className="text-xs text-gray-500">precision</div>
                </div>
                <div>
                  <div className="font-semibold text-gray-900">{ledgerSummary?.verifiedExecutionEvents || 0}</div>
                  <div className="text-xs text-gray-500">evidenze</div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Statistiche */}
      {viewMode === 'stats' && (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
            <div className="flex items-center gap-3">
              <Activity className="text-blue-600" size={20} />
              <div>
                <p className="text-sm text-blue-600">Attività Totali</p>
                <p className="text-2xl font-bold text-blue-700">{stats.totalActivities}</p>
              </div>
            </div>
          </div>
          
          <div className="bg-green-50 border border-green-200 rounded-lg p-4">
            <div className="flex items-center gap-3">
              <Package className="text-green-600" size={20} />
              <div>
                <p className="text-sm text-green-600">Raccolto Totale</p>
                <p className="text-2xl font-bold text-green-700">{stats.totalHarvest.toFixed(1)} kg</p>
              </div>
            </div>
          </div>
          
          <div className="bg-orange-50 border border-orange-200 rounded-lg p-4">
            <div className="flex items-center gap-3">
              <Clock className="text-orange-600" size={20} />
              <div>
                <p className="text-sm text-orange-600">Tempo Investito</p>
                <p className="text-2xl font-bold text-orange-700">{Math.round(stats.totalDuration / 60)}h</p>
              </div>
            </div>
          </div>
          
          <div className="bg-purple-50 border border-purple-200 rounded-lg p-4">
            <div className="flex items-center gap-3">
              <TrendingUp className="text-purple-600" size={20} />
              <div>
                <p className="text-sm text-purple-600">Completamento</p>
                <p className="text-2xl font-bold text-purple-700">
                  {stats.totalActivities > 0 ? Math.round((stats.completedTasks / stats.totalActivities) * 100) : 0}%
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Lista Attività */}
      {(viewMode === 'list' || viewMode === 'timeline') && (
        <div className="bg-white rounded-xl shadow-lg border border-gray-200">
          <div className="p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">
              Attività Registrate ({filteredActivities.length})
            </h3>
            
            {filteredActivities.length === 0 ? (
              <div className="text-center py-12 text-gray-500">
                <Activity size={48} className="mx-auto mb-4 text-gray-300" />
                <p className="text-lg font-medium">Nessuna attività trovata</p>
                <p className="text-sm">Modifica i filtri per vedere più risultati</p>
              </div>
            ) : (
              <div className="space-y-3">
                {filteredActivities.map(activity => (
                  <div
                    key={activity.id}
                    onClick={() => handleActivityClick(activity)}
                    className="border border-gray-200 rounded-lg p-4 hover:bg-gray-50 cursor-pointer transition-colors active:scale-[0.98]"
                  >
                    <div className="flex items-start justify-between">
                      <div className="flex-1">
                        <div className="flex items-center gap-3 mb-2">
                          <span className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium ${getTypeColor(activity.type)}`}>
                            {getTypeIcon(activity.type)}
                            {activity.category}
                          </span>
                          
                          <span className="text-sm text-gray-500">
                            {format(parseISO(activity.date), 'dd MMM yyyy', { locale: it })}
                          </span>
                          
                          {activity.completed && (
                            <span className="text-xs bg-green-100 text-green-700 px-2 py-1 rounded-full">
                              Completata
                            </span>
                          )}

                          {activity.hasMeasuredResult && (
                            <span className="text-xs bg-blue-100 text-blue-700 px-2 py-1 rounded-full">
                              Misurata
                            </span>
                          )}
                        </div>
                        
                        <h4 className="font-semibold text-gray-900 mb-1">{activity.title}</h4>
                        <p className="text-sm text-gray-600 mb-2">{activity.description}</p>
                        
                        <div className="flex items-center gap-4 text-xs text-gray-500">
                          {activity.plantName && (
                            <span className="flex items-center gap-1">
                              <Leaf size={12} />
                              {activity.plantName}
                            </span>
                          )}
                          
                          {activity.location && (
                            <span className="flex items-center gap-1">
                              <MapPin size={12} />
                              {activity.location}
                            </span>
                          )}
                          
                          {activity.quantity && (
                            <span className="flex items-center gap-1">
                              <Package size={12} />
                              {activity.quantity} {activity.unit}
                            </span>
                          )}
                          
                          {activity.duration && (
                            <span className="flex items-center gap-1">
                              <Clock size={12} />
                              {activity.duration} min
                            </span>
                          )}

                          {activity.source && (
                            <span className="flex items-center gap-1">
                              <BarChart3 size={12} />
                              {activity.source}
                            </span>
                          )}
                        </div>
                      </div>
                      
                      <div className="flex items-center gap-2">
                        {activity.photos && activity.photos.length > 0 && (
                          <Camera size={16} className="text-gray-400" />
                        )}
                        <Eye size={16} className="text-gray-400" />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal Dettagli Attività */}
      {showDetails && selectedActivity && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            <div className="p-6">
              <div className="flex items-start justify-between mb-6">
                <div>
                  <h3 className="text-xl font-bold text-gray-900">{selectedActivity.title}</h3>
                  <p className="text-gray-600 mt-1">
                    {format(parseISO(selectedActivity.date), 'EEEE d MMMM yyyy', { locale: it })}
                  </p>
                </div>
                <button
                  onClick={() => setShowDetails(false)}
                  className="text-gray-400 hover:text-gray-600"
                >
                  <X size={24} />
                </button>
              </div>
              
              <div className="space-y-4">
                <div>
                  <h4 className="font-semibold text-gray-900 mb-2">Descrizione</h4>
                  <p className="text-gray-700">{selectedActivity.description}</p>
                </div>
                
                {selectedActivity.plantName && (
                  <div>
                    <h4 className="font-semibold text-gray-900 mb-2">Pianta</h4>
                    <p className="text-gray-700">{selectedActivity.plantName}</p>
                  </div>
                )}
                
                {selectedActivity.location && (
                  <div>
                    <h4 className="font-semibold text-gray-900 mb-2">Ubicazione</h4>
                    <p className="text-gray-700">{selectedActivity.location}</p>
                  </div>
                )}
                
                {selectedActivity.weather && (
                  <div>
                    <h4 className="font-semibold text-gray-900 mb-2">Condizioni Meteo</h4>
                    <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
                      <div className="flex items-center gap-4 text-sm">
                        <span className="flex items-center gap-1">
                          <Thermometer size={16} className="text-blue-600" />
                          {selectedActivity.weather.temperature}°C
                        </span>
                        <span className="flex items-center gap-1">
                          <Droplets size={16} className="text-blue-600" />
                          {selectedActivity.weather.humidity}%
                        </span>
                        <span>{selectedActivity.weather.conditions}</span>
                      </div>
                    </div>
                  </div>
                )}
                
                {selectedActivity.notes && (
                  <div>
                    <h4 className="font-semibold text-gray-900 mb-2">Note</h4>
                    <p className="text-gray-700 bg-gray-50 p-3 rounded-lg">{selectedActivity.notes}</p>
                  </div>
                )}
                
                <div className="grid grid-cols-2 gap-4 text-sm">
                  {selectedActivity.quantity && (
                    <div>
                      <span className="font-medium text-gray-900">Quantità:</span>
                      <span className="ml-2 text-gray-700">{selectedActivity.quantity} {selectedActivity.unit}</span>
                    </div>
                  )}
                  
                  {selectedActivity.duration && (
                    <div>
                      <span className="font-medium text-gray-900">Durata:</span>
                      <span className="ml-2 text-gray-700">{selectedActivity.duration} minuti</span>
                    </div>
                  )}
                  
                  {selectedActivity.operator && (
                    <div>
                      <span className="font-medium text-gray-900">Operatore:</span>
                      <span className="ml-2 text-gray-700">{selectedActivity.operator}</span>
                    </div>
                  )}
                  
                  {selectedActivity.completedAt && (
                    <div>
                      <span className="font-medium text-gray-900">Completata:</span>
                      <span className="ml-2 text-gray-700">
                        {format(parseISO(selectedActivity.completedAt), 'dd/MM/yyyy HH:mm')}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
