'use client'

import {PhytoDraftQueue} from './PhytoDraftQueue'
import {writeDraft,type PhytoDraft} from '@/services/phytoDrafts'
import {TreatmentSheetsPanel} from '@/components/quaderno/TreatmentSheetsPanel'
import {plannedTreatmentSheets} from '@/services/notebookTreatmentSheets'
import React, { useState, useEffect, useCallback } from 'react'
import { 
  Calendar, 
  Plus, 
  Search, 
  Filter, 
  Edit, 
  Trash2, 
  Eye,
  Clock,
  MapPin,
  Beaker,
  CheckCircle,
  XCircle,
  AlertTriangle,
  Play,
  RotateCcw,
  Save,
  X,
  Target,
  Droplets,
  Leaf
} from 'lucide-react'
import { Garden } from '@/types'
import { 
  NutritionTreatment, 
  NutritionSchedule,
  FertilizerProduct,
  TreatmentProduct
} from '@/types/nutrition'
import { advancedNutritionService, validateNutritionDose } from '@/services/advancedNutritionService'
import { buildNutritionMeasuredFeedback } from '@/services/agronomicMeasuredFeedbackService'
import { buildNutritionOperatorEvidence } from '@/services/agronomicOperatorEvidenceService'
import type { PhytoUnitOption } from '@/services/cultivationPlan'
import { PhytoProductionUnits } from './PhytoProductionUnits'
import { matchesPlan, needsMixture } from '@/services/notebookTreatmentSearch'
import { isDocumentableHistory, canCopyProduct, catalogNumber, productMatches } from '@/services/ministryCatalog'
import { CatalogSource, useCatalogProducts } from '@/components/quaderno/MinistryCatalog'
import {WholeAreaField} from '@/components/quaderno/WholeAreaField'
import {selectedAreaSqm} from '@/services/notebookSelectedArea'
import { TreatmentFields } from '@/components/quaderno/TreatmentFields'
import { readNotebookSettings } from '@/services/notebookSettings'
import { getSupabaseClient } from '@/config/supabase'
import { useRegistrationDay } from '@/components/quaderno/useRegistrationDay'
import { loadPlannerLinks, recordedWarning, registrationReminders } from '@/services/registrationReminders'
import type { NotebookRow } from '@/services/campaignNotebookService'
import { missingQdcaFields, requireTreatmentExecutionDate } from '@/services/qdcaCompliance'
import { missingTreatmentFields, missingTreatmentKeys, plannerTreatmentFields, type TreatmentRequiredField } from '@/services/treatmentCompletenessService'
import { eppoCrops } from '@/data/eppoCrops'
import { useAuth } from '@/packages/core/hooks/useAuth'
import { verifyCycleCoverage } from '@/services/productionCycleStorage'
import { useStorage } from '@/packages/core/hooks/useStorage'
import { executeNutritionTreatmentThroughUnifiedService } from '@/services/operationExecutionBridgeService'
import { finalizeTaskExecutionPostAction } from '@/services/taskExecutionPostActionService'
import { format, parseISO, isToday, isTomorrow, isPast } from 'date-fns'
import { it } from 'date-fns/locale'
import TaskExecutionEvidenceContract from '@/components/shared/TaskExecutionEvidenceContract'
import TaskExecutionFormContextSummary from '@/components/shared/TaskExecutionFormContextSummary'
import TaskExecutionQuickFeedback from '@/components/shared/TaskExecutionQuickFeedback'
import TaskExecutionQuickNotes from '@/components/shared/TaskExecutionQuickNotes'
import { mergeTaskExecutionQuickPayloadNotes } from '@/services/taskExecutionQuickPayloadService'

interface TreatmentPlannerProps {
  focusPlan?: string | null
  garden: Garden
  launchRequest?: TreatmentPlannerLaunchRequest | null
  onLaunchHandled?: () => void
}

type ViewMode = 'treatments' | 'schedules'
type TreatmentStatus = 'all' | 'planned' | 'in_progress' | 'completed' | 'cancelled'
type TreatmentFormData = Partial<NutritionTreatment> & Partial<NutritionSchedule> & {
  historySource?:string
  historical?:boolean
  primaryTimeSlot?: string
  scheduleProductId?: string
  scheduleRegistration?: string
  scheduleProductName?: string
  scheduleTreatmentType?: string
  scheduleDosage?: number
  scheduleDosageUnit?: string
  scheduleApplicationMethod?: string
}

export interface TreatmentPlannerLaunchRequest {
  key: number
  newPhyto?: boolean
  viewMode: ViewMode
  initialData?: Partial<NutritionTreatment> | Partial<NutritionSchedule>
  sourceTaskId?: string
}

const buildTreatmentScopeLabel = (treatment: Partial<NutritionTreatment>): string | null => {
  if (treatment.fieldRowId) {
    return `Filare ${treatment.fieldRowId}`
  }

  if (treatment.sectionId) {
    return `Sezione ${treatment.sectionId}`
  }

  if (treatment.zoneId) {
    return `Zona ${treatment.zoneId}`
  }

  return null
}

export default function TreatmentPlanner({
  garden,
  focusPlan,
  launchRequest,
  onLaunchHandled
}: TreatmentPlannerProps) {
  const { storageProvider } = useStorage()
  const {user}=useAuth()
  const draftScope = user?.id && storageProvider.persistenceKind==='cloud' ? JSON.stringify([user.id,garden.id]) : ''
  useEffect(()=>{
    // Cache no authenticated responses. A closed tab can show recovery
    // instructions even before a fresh session can be authenticated.
    if (draftScope && 'serviceWorker' in navigator && window.isSecureContext)
      void navigator.serviceWorker.register('/quaderno-recovery.js',{scope:'/app/nutrition'}).catch(()=>{})
  },[draftScope])
  const [restored,setRestored]=useState<PhytoDraft>()
  const [loadedGarden,setLoadedGarden]=useState('')
  const [cropFilter,setCropFilter]=useState('')
  const [viewMode, setViewMode] = useState<ViewMode>('treatments')
  const [treatments, setTreatments] = useState<NutritionTreatment[]>([])
  const [catalogStatus,setCatalogStatus]=useState<'ready'|'loading'|'error'>('ready')
  const [catalogIngredients,setCatalogIngredients]=useState<Map<string,string>>(new Map())
  const [links,setLinks] = useState<NotebookRow[] | null>()
  const today = useRegistrationDay()
  const [schedules, setSchedules] = useState<NutritionSchedule[]>([])
  const [products, setProducts] = useState<(FertilizerProduct | TreatmentProduct)[]>([])
  const [loading, setLoading] = useState(true)
  const [searchTerm, setSearchTerm] = useState('')
  const [statusFilter, setStatusFilter] = useState<TreatmentStatus>('all')
  const [newPhyto, setNewPhyto] = useState(false)
  const [showModal, setShowModal] = useState(false)
  const [launchScope,setLaunchScope]=useState('')
  const openNewPhyto=useCallback(()=>{
    setLaunchScope('')
    setShowModal(true)
  },[])
  const [modalMode, setModalMode] = useState<'create' | 'edit' | 'view'>('create')
  const [selectedItem, setSelectedItem] = useState<NutritionTreatment | NutritionSchedule | null>(null)
  const [initialModalData, setInitialModalData] = useState<
    Partial<NutritionTreatment> | Partial<NutritionSchedule> | null
  >(null)

  const [loadError,setLoadError]=useState('')
  const loadVersion=React.useRef(0)
  const loadData = useCallback(async () => {
    const version=++loadVersion.current
    try {
      setLoading(true)
      setLoadError('')
      setProducts([])
      
      if (viewMode === 'treatments') {
        const treatmentData = await advancedNutritionService.getNutritionTreatments(garden.id)
        if(version!==loadVersion.current)return
        setLinks(undefined)
        setTreatments(treatmentData)
      } else {
        const scheduleData = await advancedNutritionService.getNutritionSchedules(garden.id)
        if(version!==loadVersion.current)return
        setSchedules(scheduleData)
      }
      
      // Load products for both modes
      const [fertilizers, treatmentProducts] = await Promise.all([
        advancedNutritionService.getFertilizerProducts(garden.id),
        advancedNutritionService.getTreatmentProducts(garden.id)
      ])
      if(version===loadVersion.current){
        setProducts([...fertilizers, ...treatmentProducts])
        setLoadedGarden(garden.id)
      }
      
    } catch (error) {
      if(version===loadVersion.current)setLoadError(error instanceof Error ? error.message : 'Lettura del piano non riuscita.')
    } finally {
      if(version===loadVersion.current)setLoading(false)
    }
  }, [garden.id, viewMode])

  useEffect(() => {
    void loadData()
  }, [loadData])

  useEffect(()=>{
    if(showModal || (loadedGarden===garden.id && !loadError))return
    const reconnect=()=>void loadData()
    window.addEventListener('online',reconnect)
    return ()=>window.removeEventListener('online',reconnect)
  },[showModal,loadedGarden,garden.id,loadError,loadData])

  useEffect(() => {
    if (!launchRequest) {
      return
    }

    setRestored(undefined)
    setNewPhyto(Boolean(launchRequest.newPhyto))
    setViewMode(launchRequest.viewMode)
    setSelectedItem(null)
    setInitialModalData(
      launchRequest.sourceTaskId
        ? {
            ...(launchRequest.initialData || {}),
            sourceTaskId: launchRequest.sourceTaskId,
          }
        : (launchRequest.initialData || null)
    )
    setModalMode('create')
    // A direct link must not cover an earlier submission before the queue
    // has read the receipt or the user has chosen to start a different job.
    const checkScope=launchRequest.newPhyto ? draftScope : ''
    setLaunchScope(checkScope)
    setShowModal(!checkScope)
    onLaunchHandled?.()
  }, [launchRequest, onLaunchHandled, draftScope])

  const handleCreateTreatment = () => {
    setLaunchScope('')
    setNewPhyto(false)
    setSelectedItem(null)
    setInitialModalData(null)
    setModalMode('create')
    setShowModal(true)
  }

  const handleEditItem = (item: NutritionTreatment | NutritionSchedule) => {
    setLaunchScope('')
    setSelectedItem(item)
    setInitialModalData(null)
    setModalMode('edit')
    setShowModal(true)
  }

  const handleViewItem = (item: NutritionTreatment | NutritionSchedule) => {
    setLaunchScope('')
    setSelectedItem(item)
    setInitialModalData(null)
    setModalMode('view')
    setShowModal(true)
  }

  const handleDeleteItem = async (itemId: string) => {
    if (!confirm('Sei sicuro di voler eliminare questo elemento?')) return
    
    try {
      if (viewMode === 'treatments') {
        await advancedNutritionService.deleteTreatment(itemId)
      } else {
        await advancedNutritionService.deleteNutritionSchedule(itemId)
      }
      await loadData()
    } catch (error) {
      console.error('Error deleting item:', error)
    }
  }

  const handleExecuteTreatment = async (treatment: NutritionTreatment, date: string) => {
    try {
      setExecutionError(null)
      setConfirmation('')
      await advancedNutritionService.updateNutritionTreatment(treatment.id, {
        status: 'in_progress',
        actualApplicationDate: treatment.treatmentType === 'fertilization' ? today : requireTreatmentExecutionDate(date, today)
      })
      await loadData()
    } catch (error) {
      setExecutionError(error instanceof Error ? error.message : 'Impossibile avviare il trattamento.')
      console.error('Error executing treatment:', error)
    }
  }

  const [confirmation,setConfirmation] = useState('')
  const [executionError, setExecutionError] = useState<string | null>(null)
  const handleCompleteTreatment = async (treatment: NutritionTreatment, date: string, fromQueue=false) => {
    try {
      setExecutionError(null)
      setConfirmation('')
      if(treatment.treatmentType!=='fertilization' && (!treatment.useType||treatment.useType==='superfici') && treatment.productionUnitIds?.length) {
        await verifyCycleCoverage(user?.id,garden.id,treatment.productionUnitIds,date,treatment.eppoCode)
      }
      const treatmentForExecution: NutritionTreatment = {
        ...treatment,
        actualApplicationDate: treatment.treatmentType === 'fertilization'
          ? treatment.actualApplicationDate || today
          : requireTreatmentExecutionDate(date, today),
        status: 'completed'
      }

      const product = products.find((item): item is TreatmentProduct => item.id === treatment.productId && 'treatmentType' in item)
      const result = await executeNutritionTreatmentThroughUnifiedService(storageProvider, treatmentForExecution, {
        cropName: !treatment.fieldRowId && treatment.eppoCode ? eppoCrops[treatment.eppoCode]?.[0] : undefined,
        targetPest: treatment.targetPest || undefined,
        registrationNumber: product?.registrationNumber,
      })
      await advancedNutritionService.updateNutritionTreatment(treatment.id, {
        status: 'completed',
        actualApplicationDate: treatmentForExecution.actualApplicationDate
      })
      if (treatment.treatmentType !== 'fertilization' && result.rowOperationIds[0] && !fromQueue) {
        const saved = await storageProvider.getTreatment(result.rowOperationIds[0])
        if (saved) {
          const missing = [...missingTreatmentFields(saved), ...missingQdcaFields(saved)]
          setConfirmation(['Trattamento registrato nel quaderno.', ...(saved.register_warnings ?? []),
            result.errors?.length ? 'Quote individuali incomplete. Verifica il censimento e le dosi nel Quaderno.' : '',
            missing.length ? 'Dati mancanti · ' + missing.join(', ') : ''].filter(Boolean).join(' '))
        }
      }
      if(fromQueue && result.errors?.length)setExecutionError('Quote individuali incomplete. Verifica il censimento e le dosi nel Quaderno.')
      await finalizeTaskExecutionPostAction({
        storageProvider,
        gardenId: garden.id,
        sourceTaskId: treatment.sourceTaskId,
        operatorEvidence: buildNutritionOperatorEvidence(treatmentForExecution),
        measuredFeedback: buildNutritionMeasuredFeedback(treatmentForExecution),
        refresh: [loadData],
      })
    } catch (error) {
      setExecutionError(error instanceof Error ? error.message : 'Impossibile registrare il trattamento.')
      console.error('Error completing treatment:', error)
      await loadData()
      if(fromQueue)throw error
    }
  }

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'completed': return 'text-green-600 bg-green-100'
      case 'in_progress': return 'text-blue-600 bg-blue-100'
      case 'planned': return 'text-yellow-600 bg-yellow-100'
      case 'cancelled': return 'text-red-600 bg-red-100'
      case 'postponed': return 'text-gray-600 bg-gray-100'
      default: return 'text-gray-600 bg-gray-100'
    }
  }

  const getTreatmentTypeIcon = (type: string) => {
    switch (type) {
      case 'fertilization': return <Leaf className="text-green-600" size={16} />
      case 'pest_control': return <Target className="text-red-600" size={16} />
      case 'disease_control': return <Beaker className="text-blue-600" size={16} />
      case 'weed_control': return <XCircle className="text-orange-600" size={16} />
      case 'growth_regulation': return <RotateCcw className="text-purple-600" size={16} />
      default: return <Droplets className="text-gray-600" size={16} />
    }
  }

  const formatDate = (dateString: string) => {
    const date = parseISO(dateString)
    if (isToday(date)) return 'Oggi'
    if (isTomorrow(date)) return 'Domani'
    return format(date, 'dd MMM yyyy', { locale: it })
  }

  useEffect(() => {
    const db = getSupabaseClient()
    if (!db || storageProvider.persistenceKind !== 'cloud' || viewMode !== 'treatments') return
    let current = true
    const ids = treatments.filter(t=>t.gardenId===garden.id && t.treatmentType!=='fertilization' &&
      (t.status==='in_progress' || t.status==='completed')).map(t=>t.id)
    const numbers=[...new Set(treatments.filter(t=>t.gardenId===garden.id&&t.status!=='completed')
      .map(t=>t.catalogRegistrationNumber).filter((n):n is string=>!!n).map(catalogNumber))]
    setCatalogIngredients(new Map())
    setCatalogStatus('loading')
    void loadPlannerLinks(db,garden.id,ids).then(async rows=>{
      if(!current)return
      setLinks(rows)
      const lookup=new Map<string,string>()
      for(let i=0;current&&i<numbers.length;i+=80){
        const {data,error}=await db.from('phyto_catalog').select('registration_number,active_ingredient')
          .in('registration_number',numbers.slice(i,i+80))
        if(error){if(current)setCatalogStatus('error');return}
        for(const row of data??[])lookup.set(row.registration_number,row.active_ingredient??'')
      }
      if(current){setCatalogIngredients(lookup);setCatalogStatus('ready')}
    }).catch(()=>{if(current)setLinks(null)})
    return ()=>{current=false}
  },[treatments,garden.id,storageProvider.persistenceKind,viewMode])

  const notices = React.useMemo(()=>{
    const messages = new Map<string,string>()
    if (!links) return messages
    const plans = treatments.map(t=>({
      id:t.id,garden_id:t.gardenId,product_name:t.productName,status:t.status,
      product_type:t.treatmentType==='fertilization'?'fertilizer':'treatment',
      actual_application_date:t.actualApplicationDate, production_unit_ids:t.productionUnitIds,
    }))
    for(const alert of registrationReminders(plans,{treatment_register:links},garden.id,today,true)) {
      messages.set(alert.id,alert.message)
    }
    for(const row of links) {
      if (row.voided_at || !row.planner_execution_id) continue
      const warning=recordedWarning(row)
      const missingVolume=needsMixture(row.dosage_unit,row.mixture_liters)
      const message=[warning,missingVolume && 'Eseguito · dati incompleti. Verifica volume e scarico.',...(Array.isArray(row.register_warnings)?row.register_warnings:[])].filter(Boolean).join(' · ')
      if(message) messages.set(String(row.planner_execution_id),message)
    }
    return messages
  },[links,treatments,garden.id,today])

  useEffect(()=>{
    if (focusPlan && !loading && viewMode==='treatments') {
      document.getElementById('plan-'+focusPlan)?.focus()
    }
  },[focusPlan,loading,viewMode])

  const records = new Map(links?.map(row=>[row.planner_execution_id,row]))
  const privateProducts = new Map(products.filter((p):p is TreatmentProduct=>'treatmentType' in p).map(p=>[p.id,p]))
  const cropOf=(t:NutritionTreatment)=>String(records.get(t.id)?.crop_name || (t.eppoCode && (eppoCrops[t.eppoCode]?.[0]||t.eppoCode)) || '')
  const crops=Array.from(new Set(treatments.map(cropOf).filter(Boolean))).sort((a,b)=>a.localeCompare(b,'it'))
  const filteredTreatments = treatments.filter(treatment => {
    const matchesSearch = matchesPlan(treatment,searchTerm,records.get(treatment.id)??{active_ingredient:catalogIngredients.get(catalogNumber(treatment.catalogRegistrationNumber??''))},privateProducts.get(treatment.productId))
    const matchesStatus = statusFilter === 'all' || treatment.status === statusFilter
    return matchesSearch && matchesStatus && (!cropFilter||cropFilter===cropOf(treatment))
  })

  const filteredSchedules = schedules.filter(schedule =>
    schedule.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    (schedule.description && schedule.description.toLowerCase().includes(searchTerm.toLowerCase()))
  )

  return (
    <div className="space-y-6">
      {draftScope && user && !showModal && <PhytoDraftQueue key={draftScope} scope={draftScope} userId={user.id}
        garden={garden.id} ready={loadedGarden===garden.id}
        startNew={launchScope===draftScope ? openNewPhyto : undefined}
        execute={async plan=>{
          if(plan.status==='completed') await loadData()
          else await handleCompleteTreatment(plan,plan.actualApplicationDate||'',true)
        }}
        confirmed={row=>setConfirmation(['Trattamento registrato nel quaderno.', ...(row.register_warnings??[]),
          ...missingTreatmentFields(row).map(field=>'Da completare · '+field),
          ...missingQdcaFields(row).map(field=>'Da completare · '+field)].join(' '))}
        resume={draft=>{
          setLaunchScope('')
          setRestored(draft)
          setNewPhyto(true)
          setSelectedItem(null)
          setInitialModalData(null)
          setViewMode('treatments')
          setModalMode('create')
          setShowModal(true)
        }}/>}
      {confirmation && <p role="status" className="mb-3 rounded-lg bg-green-50 p-3 text-green-900">{confirmation}</p>}
      {executionError && <p role="alert" className="text-red-700">{executionError}</p>}
      {/* Header */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-4 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <div className="w-12 h-12 shrink-0 bg-blue-600 rounded-xl flex items-center justify-center">
              <Calendar className="text-white" size={24} />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-bold text-gray-900">Pianificazione Trattamenti</h1>
              <p className="text-gray-600">Gestisci trattamenti e programmazioni automatiche</p>
            </div>
          </div>
          <button
            onClick={handleCreateTreatment}
            className="flex items-center justify-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
          >
            <Plus size={16} />
            Nuovo {viewMode === 'treatments' ? 'Trattamento' : 'Programmazione'}
          </button>
        </div>
      </div>

      {/* View Mode Tabs */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200">
        <div className="border-b border-gray-200">
          <nav className="-mb-px flex">
            <button
              onClick={() => setViewMode('treatments')}
              className={`flex min-w-0 flex-1 items-center justify-center gap-1 py-4 px-1 border-b-2 font-medium text-xs sm:flex-none sm:px-6 sm:text-sm ${
                viewMode === 'treatments'
                  ? 'border-blue-500 text-blue-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
              }`}
            >
              <Droplets size={16} />
              Trattamenti ({treatments.length})
            </button>
            <button
              onClick={() => setViewMode('schedules')}
              className={`flex min-w-0 flex-1 items-center justify-center gap-1 py-4 px-1 border-b-2 font-medium text-xs sm:flex-none sm:px-6 sm:text-sm ${
                viewMode === 'schedules'
                  ? 'border-blue-500 text-blue-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
              }`}
            >
              <Clock size={16} />
              Programmazioni ({schedules.length})
            </button>
          </nav>
        </div>

        {/* Filters */}
        <div className="p-6 border-b border-gray-200">
          <div className="flex flex-wrap items-center gap-4">
            <div className="relative min-w-0 basis-full sm:flex-1">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" size={16} />
              <input
                type="text"
                placeholder={`Cerca ${viewMode === 'treatments' ? 'trattamenti' : 'programmazioni'}...`}
                aria-label={viewMode==='treatments'?'Cerca trattamenti':'Cerca programmazioni'}
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
              />
            </div>
            
            {viewMode === 'treatments' && (
              <select
                aria-label="Stato del trattamento"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as TreatmentStatus)}
                className="px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
              >
                <option value="all">Tutti gli stati</option>
                <option value="planned">Pianificati</option>
                <option value="in_progress">In corso</option>
                <option value="completed">Completati</option>
                <option value="cancelled">Annullati</option>
              </select>
            )}
            
            {viewMode==='treatments' && <label>Coltura
              <select value={cropFilter} onChange={event=>setCropFilter(event.target.value)} className="ml-1 rounded-lg border p-2">
                <option value="">Qualsiasi</option>
                {cropFilter&&!crops.includes(cropFilter)&&<option>{cropFilter}</option>}
                {crops.map(c=><option key={c}>{c}</option>)}
              </select>
              {!loading&&!loadError&&!crops.length && <span className="block text-xs">Nessuna coltura associata al piano.</span>}
            </label>}
            <button type="button" onClick={()=>{setSearchTerm('');setStatusFilter('all');setCropFilter('')}} className="flex items-center gap-2 px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50">
              <Filter size={16} />
              Azzera filtri
            </button>
          </div>
        </div>

        {viewMode==='treatments' && catalogStatus==='error' && <p role="alert" className="px-6 pt-4 text-sm text-amber-900">
          Ricerca per sostanza incompleta. <button className="underline" onClick={loadData}>Riprova il catalogo</button>
        </p>}
        {viewMode==='treatments' && links===null && <p role="alert" className="px-6 pt-4 text-sm text-amber-900">
          Promemoria di registrazione non disponibili. <button className="underline" onClick={loadData}>Riprova</button>
        </p>}
        {/* Content */}
        <div className="p-6">
          {loadError ? <p role="alert">{loadError} <button type="button" className="underline" onClick={()=>void loadData()}>Riprova</button></p> : loading ? (
            <div className="space-y-4">
              {[...Array(3)].map((_, i) => (
                <div key={i} className="animate-pulse">
                  <div className="h-20 bg-gray-100 rounded-lg"></div>
                </div>
              ))}
            </div>
          ) : viewMode === 'treatments' ? (
            filteredTreatments.length === 0 ? (
              <div className="text-center py-12">
                <Droplets className="mx-auto h-12 w-12 text-gray-400 mb-4" />
                <h3 className="text-lg font-medium text-gray-900 mb-2">{links===null || catalogStatus==='error'?'Ricerca incompleta. Riprova la lettura dei dati.':(links===undefined || catalogStatus==='loading') && storageProvider.persistenceKind==='cloud'?'Lettura del registro…':'Nessun trattamento trovato'}</h3>
                <p className="text-gray-600 mb-6">
                  {searchTerm || statusFilter !== 'all' ? 'Prova a modificare i filtri' : 'Inizia pianificando il primo trattamento'}
                </p>
                <button
                  onClick={handleCreateTreatment}
                  className="bg-blue-600 text-white px-6 py-3 rounded-lg hover:bg-blue-700 transition-colors"
                >
                  Nuovo Trattamento
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                {filteredTreatments.map((treatment) => (
                  <TreatmentCard
                    key={`${treatment.id}:${treatment.status}:${treatment.actualApplicationDate || ''}`}
                    treatment={treatment}
                    today={today}
                    notice={notices.get(treatment.id)}
                    onEdit={() => handleEditItem(treatment)}
                    onView={() => handleViewItem(treatment)}
                    onDelete={() => handleDeleteItem(treatment.id)}
                    onExecute={date => handleExecuteTreatment(treatment, date)}
                    onComplete={date => handleCompleteTreatment(treatment, date)}
                    getStatusColor={getStatusColor}
                    getTreatmentTypeIcon={getTreatmentTypeIcon}
                    formatDate={formatDate}
                  />
                ))}
              </div>
            )
          ) : (
            filteredSchedules.length === 0 ? (
              <div className="text-center py-12">
                <Clock className="mx-auto h-12 w-12 text-gray-400 mb-4" />
                <h3 className="text-lg font-medium text-gray-900 mb-2">Nessuna programmazione trovata</h3>
                <p className="text-gray-600 mb-6">
                  {searchTerm ? 'Prova a modificare i criteri di ricerca' : 'Inizia creando la prima programmazione automatica'}
                </p>
                <button
                  onClick={handleCreateTreatment}
                  className="bg-blue-600 text-white px-6 py-3 rounded-lg hover:bg-blue-700 transition-colors"
                >
                  Nuova Programmazione
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                {filteredSchedules.map((schedule) => (
                  <ScheduleCard
                    key={schedule.id}
                    schedule={schedule}
                    onEdit={() => handleEditItem(schedule)}
                    onView={() => handleViewItem(schedule)}
                    onDelete={() => handleDeleteItem(schedule.id)}
                    formatDate={formatDate}
                  />
                ))}
              </div>
            )
          )}
        </div>
      </div>

      {/* Modal */}
      {showModal && ((!loadError && !loading) || (restored && restored.scope===draftScope)) && (
        <TreatmentModal
          key={draftScope}
          restored={restored?.scope===draftScope?restored:undefined}
          draftScope={draftScope}
          mode={modalMode}
          newPhyto={modalMode === 'create' && newPhyto}
          viewMode={viewMode}
          item={selectedItem}
          initialData={modalMode === 'create' ? initialModalData : null}
          garden={garden}
          products={products}
          onClose={() => {setShowModal(false);setRestored(undefined)}}
          onQueued={()=>{setConfirmation('');setExecutionError(null);setShowModal(false);setRestored(undefined)}}
          onSave={created => {
            setRestored(undefined)
            setShowModal(false)
            if (created) void handleCompleteTreatment(created, created.actualApplicationDate || '')
            else void loadData()
          }}
        />
      )}
    </div>
  )
}

// Treatment Card Component
interface TreatmentCardProps {
  notice?: string
  treatment: NutritionTreatment
  onEdit: () => void
  onView: () => void
  onDelete: () => void
  today: string
  onExecute: (date: string) => Promise<void>
  onComplete: (date: string) => Promise<void>
  getStatusColor: (status: string) => string
  getTreatmentTypeIcon: (type: string) => React.ReactNode
  formatDate: (date: string) => string
}

function TreatmentCard({
  treatment,
  today,
  notice,
  onEdit,
  onView,
  onDelete,
  onExecute,
  onComplete,
  getStatusColor,
  getTreatmentTypeIcon,
  formatDate
}: TreatmentCardProps) {
  const actionPending = React.useRef(false)
  const [selectedDate, setSelectedDate] = useState(treatment.actualApplicationDate || '')
  const [saving, setSaving] = useState(false)
  const isPhyto = treatment.treatmentType !== 'fertilization'
  const canExecute = treatment.status === 'planned' || treatment.status === 'in_progress'
  const hasExecutionDate = !isPhyto || Boolean(selectedDate && selectedDate <= today)
  const run = async (action: (date: string) => Promise<void>) => {
    if (actionPending.current) return
    actionPending.current = true
    setSaving(true)
    try { await action(selectedDate) } finally { actionPending.current = false; setSaving(false) }
  }
  const isOverdue = treatment.status === 'planned' && isPast(parseISO(treatment.scheduledDate))
  
  return (
    <div id={'plan-'+treatment.id} tabIndex={-1} className={`scroll-mt-40 border rounded-lg p-4 hover:shadow-md focus:outline-2 focus:outline-emerald-700 transition-shadow ${
      isOverdue ? 'border-red-200 bg-red-50' : 'border-gray-200 bg-white'
    }`}>
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex min-w-0 flex-wrap items-center gap-3 flex-1">
          <div className="flex-shrink-0">
            {getTreatmentTypeIcon(treatment.treatmentType)}
          </div>
          
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-1">
              <h3 className="font-semibold text-gray-900 truncate">{treatment.productName}</h3>
              {isOverdue && (
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-800">
                  <AlertTriangle size={12} className="mr-1" />
                  Piano scaduto
                </span>
              )}
            </div>
            
            <div className="flex flex-wrap items-center gap-2 break-all text-sm text-gray-600">
              <span className="flex items-center gap-1">
                <Calendar size={12} />
                {isPhyto ? `Prevista ${formatDate(treatment.scheduledDate)}` : formatDate(treatment.actualApplicationDate || treatment.scheduledDate)}
                {isPhyto && treatment.actualApplicationDate && ` · Effettiva ${formatDate(treatment.actualApplicationDate)}`}
              </span>
              
              <span className="flex items-center gap-1">
                <Beaker size={12} />
                {treatment.dosage} {treatment.dosageUnit}
              </span>
              
              {buildTreatmentScopeLabel(treatment) && (
                <span className="flex items-center gap-1">
                  <MapPin size={12} />
                  {buildTreatmentScopeLabel(treatment)}
                </span>
              )}
              
              {treatment.totalCost && (
                <span className="flex items-center gap-1">
                  €{treatment.totalCost}
                </span>
              )}
            </div>
            
            {treatment.notes && (
              <p className="text-xs text-gray-500 mt-1 truncate">{treatment.notes}</p>
            )}
          </div>
          
          <div className="flex-shrink-0">
            <span className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${getStatusColor(treatment.status)}`}>
              {treatment.status === 'completed' ? 'Completato' :
               treatment.status === 'in_progress' ? 'In corso' :
               treatment.status === 'planned' ? 'Pianificato' :
               treatment.status === 'cancelled' ? 'Annullato' :
               'Posticipato'}
            </span>
          </div>
        </div>
        
        <div className="flex flex-wrap items-center gap-2 lg:ml-4">
          {isPhyto && canExecute && (
            <label className="flex flex-col text-sm text-gray-700">
              Data effettiva del trattamento
              <input type="date" required max={today} value={selectedDate} disabled={saving}
                onChange={event => setSelectedDate(event.target.value)} className="rounded border border-gray-300 p-2" />
            </label>
          )}
          {treatment.status === 'planned' && (
            <button
              onClick={() => void run(onExecute)} disabled={saving || !hasExecutionDate}
              className="p-2 text-gray-600 hover:text-green-600 hover:bg-green-50 rounded-lg transition-colors"
              title="Avvia trattamento"
            >
              <Play size={16} />
            </button>
          )}
          
          {(treatment.status === 'in_progress' || (isPhyto && treatment.status === 'planned')) && (
            <button
              onClick={() => void run(onComplete)} disabled={saving || !hasExecutionDate}
              className="p-2 text-gray-600 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
              title={treatment.status === 'planned' ? 'Registra trattamento eseguito' : 'Completa trattamento'}
            >
              <CheckCircle size={16} />
            </button>
          )}
          
          <button
            onClick={onView}
            className="p-2 text-gray-600 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
            title="Visualizza dettagli"
          >
            <Eye size={16} />
          </button>
          
          <button
            onClick={onEdit}
            className="p-2 text-gray-600 hover:text-green-600 hover:bg-green-50 rounded-lg transition-colors"
            title="Modifica"
          >
            <Edit size={16} />
          </button>
          
          <button
            onClick={onDelete}
            className="p-2 text-gray-600 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
            title="Elimina"
          >
            <Trash2 size={16} />
          </button>
        </div>
      </div>
      {isPhyto && canExecute && <TreatmentSheetsPanel garden={treatment.gardenId} sheets={plannedTreatmentSheets(treatment)}/>}
      {notice && <p className="mt-3 rounded-lg bg-amber-50 p-3 text-sm font-medium text-amber-950">{notice}</p>}
    </div>
  )
}

// Schedule Card Component
interface ScheduleCardProps {
  schedule: NutritionSchedule
  onEdit: () => void
  onView: () => void
  onDelete: () => void
  formatDate: (date: string) => string
}

function ScheduleCard({ schedule, onEdit, onView, onDelete, formatDate }: ScheduleCardProps) {
  return (
    <div className="border border-gray-200 rounded-lg p-4 bg-white hover:shadow-md transition-shadow">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4 flex-1">
          <div className="flex-shrink-0">
            <Clock className={`${schedule.isActive ? 'text-green-600' : 'text-gray-400'}`} size={16} />
          </div>
          
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-1">
              <h3 className="font-semibold text-gray-900 truncate">{schedule.name}</h3>
              <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${
                schedule.isActive ? 'text-green-600 bg-green-100' : 'text-gray-600 bg-gray-100'
              }`}>
                {schedule.isActive ? 'Attivo' : 'Inattivo'}
              </span>
            </div>
            
            <div className="flex items-center gap-4 text-sm text-gray-600">
              <span className="flex items-center gap-1">
                <RotateCcw size={12} />
                {schedule.frequency === 'weekly' ? 'Settimanale' :
                 schedule.frequency === 'monthly' ? 'Mensile' :
                 schedule.frequency === 'daily' ? 'Giornaliero' :
                 'Personalizzato'}
              </span>
              
              {schedule.nextExecutionDate && (
                <span className="flex items-center gap-1">
                  <Calendar size={12} />
                  Prossimo: {formatDate(schedule.nextExecutionDate)}
                </span>
              )}
              
              <span className="flex items-center gap-1">
                <Target size={12} />
                {schedule.treatments.length} trattamenti
              </span>
            </div>
            
            {schedule.description && (
              <p className="text-xs text-gray-500 mt-1 truncate">{schedule.description}</p>
            )}
          </div>
        </div>
        
        <div className="flex items-center gap-2 ml-4">
          <button
            onClick={onView}
            className="p-2 text-gray-600 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
            title="Visualizza dettagli"
          >
            <Eye size={16} />
          </button>
          
          <button
            onClick={onEdit}
            className="p-2 text-gray-600 hover:text-green-600 hover:bg-green-50 rounded-lg transition-colors"
            title="Modifica"
          >
            <Edit size={16} />
          </button>
          
          <button
            onClick={onDelete}
            className="p-2 text-gray-600 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
            title="Elimina"
          >
            <Trash2 size={16} />
          </button>
        </div>
      </div>
    </div>
  )
}

// Treatment Modal Component (simplified for now)
interface TreatmentModalProps {
  draftScope:string
  restored?:PhytoDraft
  onQueued:()=>void
  newPhyto: boolean
  mode: 'create' | 'edit' | 'view'
  viewMode: ViewMode
  item: NutritionTreatment | NutritionSchedule | null
  initialData?: Partial<NutritionTreatment> | Partial<NutritionSchedule> | null
  garden: Garden
  products: (FertilizerProduct | TreatmentProduct)[]
  onClose: () => void
  onSave: (created?: NutritionTreatment) => void
}

function TreatmentModal({
  draftScope,restored,onQueued,
  newPhyto,
  mode,
  viewMode,
  item,
  initialData,
  garden,
  products,
  onClose,
  onSave
}: TreatmentModalProps) {
  const { storageProvider } = useStorage()
  const today = useRegistrationDay()
  const [selectedUnits, setSelectedUnits] = useState<PhytoUnitOption[]>([])
  const [choosingUnits, setChoosingUnits] = useState(newPhyto)
  const [productSearch, setProductSearch] = useState('')
  const [formData, setFormData] = useState<TreatmentFormData>({})
  const [saving, setSaving] = useState(false)
  const savePending = React.useRef(false)
  const pendingPlan = React.useRef<{id:string;payload:string}|null>(null)
  const [saveError,setSaveError] = useState('')
  const [quickOutcome, setQuickOutcome] = useState<'good' | 'attention' | 'critical' | null>(null)
  const [quickFollowUpRequired, setQuickFollowUpRequired] = useState(false)

  const [dosePreference, setDosePreference] = useState<{garden: string; enabled: boolean; minimum:boolean; manualArea:boolean; bbch:boolean; stockEnabled:boolean}>()
  useEffect(() => {
    let current = true
    const db = getSupabaseClient()
    const preference = db && storageProvider.persistenceKind === 'cloud'
      ? readNotebookSettings(db, garden.id).then(settings => ({enabled:settings.suggest_phyto_dose,manualArea:settings.manual_area_enabled,bbch:settings.bbch_enabled,minimum:settings.use_minimum_phyto_dose,stockEnabled:settings.stock_management_enabled})).catch(() => ({enabled:false,manualArea:false,bbch:false,minimum:false,stockEnabled:true}))
      : Promise.resolve({enabled:true,manualArea:true,bbch:true,minimum:false,stockEnabled:true})
    void preference.then(options => { if (current) setDosePreference({garden: garden.id, ...options}) })
    return () => { current = false }
  }, [garden.id, storageProvider.persistenceKind])

  const manualArea=dosePreference?.garden===garden.id && dosePreference.manualArea
  const bbchEnabled=dosePreference?.garden===garden.id && dosePreference.bbch

  function productDose(product?: FertilizerProduct | TreatmentProduct) {
    if (!product) return {dosage: undefined, dosageUnit: ''}
    if ('treatmentType' in product) {
      const rate = dosePreference?.minimum ? product.minimumDosage : product.recommendedDosage
      const unit = dosePreference?.minimum ? product.minimumDosageUnit : product.dosageUnit
      if (!dosePreference?.enabled || (unit !== 'kg_per_ha' && unit !== 'l_per_ha') ||
          typeof rate !== 'number' || !Number.isFinite(rate) || rate <= 0) {
        return {dosage: undefined, dosageUnit: ''}
      }
      return {dosage: rate, dosageUnit: unit}
    }
    return {dosage: product.recommendedDosage ?? undefined, dosageUnit: product.dosageUnit}
  }

  const treatmentProducts = products.filter((product): product is TreatmentProduct => 'treatmentType' in product)
  const fertilizerProducts = products.filter((product): product is FertilizerProduct => 'fertilizerType' in product)
  const scheduleMode=viewMode==='schedules'
  const showSearch=mode!=='view' && (newPhyto || (scheduleMode ? formData.scheduleTreatmentType!=='fertilization' : !!formData.treatmentType && formData.treatmentType!=='fertilization' && formData.status!=='completed'))
  const searchTerm = showSearch ? productSearch.trim() : ''
  const catalog = useCatalogProducts(searchTerm)
  const localNumbers = new Set(treatmentProducts.map(product => catalogNumber(product.registrationNumber || '')))
  const officialNumbers = new Set(catalog.items.map(item => item.registration_number))
  const matchingProducts = searchTerm ? treatmentProducts.filter(product =>
    productMatches(product, searchTerm) || officialNumbers.has(catalogNumber(product.registrationNumber || ''))
  ) : treatmentProducts
  const officialProducts = catalog.items
  const duplicates=officialProducts.filter(item=>localNumbers.has(item.registration_number))
  const selectedProduct = (newPhyto ? treatmentProducts : products).find(product => product.id === formData.productId)
  const catalogNumberSelected = scheduleMode ? formData.scheduleRegistration : formData.catalogRegistrationNumber
  const registerProduct = catalogNumberSelected
    ? {name: formData.productName || '', registrationNumber: catalogNumberSelected}
    : selectedProduct && 'treatmentType' in selectedProduct ? selectedProduct : undefined
  const requiresCompleteRegister=viewMode==='treatments' && formData.treatmentType!=='fertilization' &&
    (newPhyto||formData.status==='completed'||formData.status==='in_progress')
  const registerFields=plannerTreatmentFields(formData,registerProduct?.registrationNumber)
  const missingRegister=requiresCompleteRegister?missingTreatmentKeys(registerFields,true):[]
  const fieldError=(key:TreatmentRequiredField)=>missingRegister.includes(key)
    ? <span className="block text-sm text-red-700">{key==='dosage'||key==='area_treated'?'Indica un valore maggiore di zero.':key==='treatment_date'?'Indica una data effettiva valida.':key==='application_time'?'Indica un orario valido.':'Campo obbligatorio per il registro.'}</span>:null

  const catalogSearch = showSearch && <label className="mb-3 block text-sm font-medium text-gray-700">
                    Cerca per nome commerciale, principio attivo o numero di registrazione
                    <input type="search" name="phytoProductSearch" value={productSearch} maxLength={100}
                      placeholder="Cerca anche nel catalogo ministeriale"
                      onChange={event => setProductSearch(event.target.value)}
                      className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2" />
                  </label>
  const historicalOption=(item:typeof officialProducts[number])=>newPhyto &&
    isDocumentableHistory(item,formData.actualApplicationDate,today)
  const catalogOptions = officialProducts.length > 0 && <optgroup label="Catalogo del Ministero della Salute">
                      {officialProducts.map(item => {
                        const available = canCopyProduct(item, today) || historicalOption(item)
                        return <option key={item.registration_number} value={'catalog:' + item.registration_number} disabled={!available}>
                          {[item.name, item.active_ingredient, 'Reg. ' + item.registration_number,
                            !item.active_ingredient?.trim() && 'Sostanza non indicata', historicalOption(item) && 'Solo storico · fonte richiesta',
                            !available && item.status + ' · solo consultazione'].filter(Boolean).join(' · ')}
                        </option>
                      })}
                    </optgroup>
  const catalogFeedback = searchTerm && <div className="mt-2 space-y-1 text-sm text-gray-700">
                    {duplicates.length>0 && <p className="text-amber-900">Schede aziendali e ministeriali con lo stesso numero ({duplicates.map(p=>p.registration_number).join(', ')}). Confronta nome e sostanze prima di scegliere.</p>}
                    <p role="status">{catalog.message || (officialProducts.length === 1 && !matchingProducts.length
                      ? `${officialProducts[0].name} · ${canCopyProduct(officialProducts[0], today) ? 'Seleziona nel menu Prodotto' : historicalOption(officialProducts[0])?'Solo storico · indica la fonte':'Solo consultazione · per lo storico verifica la data effettiva'}`
                      : `${matchingProducts.length + officialProducts.length} risultati nel menu Prodotto`)}</p>
                    {catalog.more && <button type="button" className="underline" onClick={catalog.more}>Mostra altri risultati</button>}
                    <p className="text-xs"><CatalogSource date={catalog.items[0]?.source_date}/> · Verifica l’etichetta e gli impieghi autorizzati.</p>
                  </div>
  const selectedScheduleProduct = products.find((product) => product.id === formData.scheduleProductId)

  useEffect(() => {
    pendingPlan.current=null
    if(restored){
      setFormData(restored.form)
      setSelectedUnits(restored.units)
      setProductSearch(restored.search)
      setQuickOutcome(restored.outcome)
      setQuickFollowUpRequired(restored.followUp)
      setChoosingUnits(false)
      return
    }
    setSelectedUnits([])
    setChoosingUnits(newPhyto)
    setProductSearch('')
    if (item) {
      if (viewMode === 'treatments') {
        setFormData(item)
        setQuickFollowUpRequired(Boolean((item as NutritionTreatment).followUpRequired))
        setQuickOutcome(null)
      } else {
        const schedule = item as NutritionSchedule
        const primaryTreatment = schedule.treatments[0]
        setFormData({
          ...schedule,
          primaryTimeSlot: schedule.timeSlots?.[0] || '08:00',
          scheduleProductId: primaryTreatment?.productId || '',
          scheduleRegistration: primaryTreatment?.catalogRegistrationNumber,
          scheduleProductName: primaryTreatment?.productName || '',
          scheduleTreatmentType: primaryTreatment?.treatmentType || 'fertilization',
          scheduleDosage: primaryTreatment?.dosage || 0,
          scheduleDosageUnit: primaryTreatment?.dosageUnit || 'ml_per_liter',
          scheduleApplicationMethod: primaryTreatment?.applicationMethod || 'soil'
        })
      }
    } else {
      if (viewMode === 'treatments') {
        setFormData({
          gardenId: garden.id,
          treatmentType: newPhyto ? undefined : 'fertilization',
          productId: '',
          productName: '',
          dosage: newPhyto ? undefined : 0,
          dosageUnit: newPhyto ? '' : 'ml_per_liter',
          applicationMethod: newPhyto ? '' : 'spray',
          scheduledDate: new Date().toISOString().split('T')[0],
          status: 'planned',
          organicCompliant: false,
          followUpRequired: false,
          calibrationCheck: false,
          ...initialData
        })
        setQuickOutcome(null)
        setQuickFollowUpRequired(Boolean((initialData as Partial<NutritionTreatment> | null)?.followUpRequired))
      } else {
        setFormData({
          gardenId: garden.id,
          name: '',
          description: '',
          scheduleType: 'recurring',
          frequency: 'weekly',
          isActive: true,
          startDate: new Date().toISOString().split('T')[0],
          endDate: '',
          primaryTimeSlot: '08:00',
          scheduleProductId: '',
          scheduleProductName: '',
          scheduleTreatmentType: 'fertilization',
          scheduleDosage: 0,
          scheduleDosageUnit: 'ml_per_liter',
          scheduleApplicationMethod: 'soil',
          treatments: [],
          executionCount: 0,
          ...initialData
        })
      }
    }
  }, [item, viewMode, garden.id, initialData, newPhyto,restored])

  const {user}=useAuth()

  const [draftMessage,setDraftMessage]=useState('')
  const draft=React.useRef(restored)
  const writes=React.useRef(Promise.resolve())
  const localDraft=newPhyto&&!!draftScope&&viewMode==='treatments'
  const persist=useCallback((payload?:PhytoDraft['payload'])=>{
    const snapshot={form:formData,units:selectedUnits,search:productSearch,outcome:quickOutcome,followUp:quickFollowUpRequired}
    const result=writes.current.then(async()=>{
      if(draft.current?.payload)throw Error('Invio già in corso.')
      const stored=await writeDraft({
        id:draft.current?.id??crypto.randomUUID(),revision:draft.current?.revision??0,
        scope:draftScope,...snapshot,payload
      })
      draft.current=stored
      setDraftMessage('Bozza salvata su questo dispositivo alle '+new Date(stored.updated!).toLocaleTimeString('it-IT')+'.')
    })
    writes.current=result.catch(error=>{
      setDraftMessage('Bozza non salvata. Tieni aperta la pagina e riprova. '+(error instanceof Error?error.message:''))
    })
    return result
  },[draftScope,formData,selectedUnits,productSearch,quickOutcome,quickFollowUpRequired])
  useEffect(()=>{
    if(localDraft && !choosingUnits && formData.gardenId===garden.id && !savePending.current)void persist().catch(()=>{})
  },[persist,choosingUnits,localDraft,formData.gardenId,garden.id])

  const handleSave = async () => {
    if (savePending.current) return
    savePending.current = true
    try {
      setSaving(true)
      setSaveError('')
      
      if (viewMode === 'treatments') {
        const specialUse=formData.useType==='sementi'||formData.useType==='ambiente_chiuso'
        if (newPhyto && (choosingUnits || (!specialUse&&!selectedUnits.length))) {
          setSaveError('Seleziona almeno una unità produttiva.')
          return
        }
        if(specialUse && !['kg','g','L','ml','ml_per_liter','g_per_liter'].includes(formData.dosageUnit||'')){
          setSaveError('Per questo utilizzo indica una quantità totale o una dose per litro di miscela.')
          return
        }
        if(missingRegister.length){
          setSaveError('Completa i dati obbligatori del trattamento · '+missingTreatmentFields(registerFields,true).join(', '))
          return
        }
        if (newPhyto && (!formData.treatmentType || formData.treatmentType === 'fertilization')) {
          setSaveError('Seleziona il tipo di trattamento fitosanitario.')
          return
        }
        let scheduledDate = formData.scheduledDate || today
        let executionDate = formData.actualApplicationDate
        if (newPhyto || (formData.treatmentType !== 'fertilization' && (formData.status === 'in_progress' || formData.status === 'completed'))) {
          try {
            executionDate = requireTreatmentExecutionDate(executionDate, today)
            // Direct entries have no preceding plan but the planner requires a scheduled date.
            const parcelIds = newPhyto ? selectedUnits.map(unit=>unit.id) : formData.productionUnitIds??[]
            if(newPhyto && (!formData.useType || formData.useType==='superfici')) {
              const maximum=selectedAreaSqm(selectedUnits)
              if(maximum!=null && Number(formData.actualCoverage)>maximum) throw Error('La superficie trattata supera i '+maximum.toLocaleString('it-IT')+' m² selezionati.')
            }
            if(!specialUse && !localDraft) await verifyCycleCoverage(user?.id,garden.id,parcelIds,executionDate,formData.eppoCode)
            if (newPhyto) scheduledDate = executionDate
          } catch (error) {
            setSaveError((error as Error).message)
            return
          }
        }
        if (newPhyto && !catalogNumberSelected && !treatmentProducts.some(product => product.id === formData.productId)) {
          setSaveError('Seleziona un prodotto dall’archivio dei trattamenti fitosanitari.')
          return
        }
        if (formData.treatmentType !== 'fertilization' && (!formData.dosageUnit || !Number.isFinite(formData.dosage) || Number(formData.dosage) <= 0)) {
          setSaveError('Inserisci la dose e la relativa unità.')
          return
        }
        if ((newPhyto || catalogNumberSelected) && !formData.applicationMethod) {
          setSaveError('Seleziona il metodo di applicazione.')
          return
        }
        const context=formData.applicationContext
        if((context?.time || context?.stage) && !context.reason?.trim()){
          setSaveError('Indica la fonte o il motivo per la pertinenza di ora e BBCH.')
          return
        }
        if(newPhyto && catalogNumberSelected && formData.historical && !formData.historySource?.trim()){
          setSaveError('Indica la fonte per documentare il trattamento storico.')
          return
        }
        if (formData.treatmentType !== 'fertilization' && formData.phytoBatch?.products.some(line =>
          !line.registration || !(line.dose>0) || !line.pest.trim())) {
          setSaveError('Completa prodotto, dose e avversità per ogni riga dell’intervento.')
          return
        }
        const treatmentPayload: Omit<NutritionTreatment, 'id' | 'createdAt' | 'updatedAt'> = {
          gardenId: formData.gardenId || garden.id,
          sourceTaskId: formData.sourceTaskId,
          productionUnitIds: newPhyto ? selectedUnits.map(unit => unit.id) : formData.productionUnitIds,
          zoneId: formData.zoneId,
          fieldRowId: formData.fieldRowId,
          targetPest: formData.targetPest?.trim() || null,
          eppoCode: formData.eppoCode ?? null,
          bbchStage: (bbchEnabled ? formData.bbchStage : (item as NutritionTreatment | undefined)?.bbchStage) ?? null,
          farmOperatorId: formData.farmOperatorId,
          equipmentId: formData.equipmentId,
          inventoryId: formData.inventoryId,
          applicationContext: formData.treatmentType==='fertilization'?null:formData.applicationContext,
          phytoBatch: formData.treatmentType === 'fertilization' ? null : formData.phytoBatch,
          mixtureLiters: formData.mixtureLiters,
          waterApplicationMode: mode === 'create' ? formData.waterApplicationMode ?? undefined : formData.waterApplicationMode,
          waterVolumeHlPerHa: mode === 'create' ? formData.waterVolumeHlPerHa ?? undefined : formData.waterVolumeHlPerHa,
          totalWaterHl: mode === 'create' ? formData.totalWaterHl ?? undefined : formData.totalWaterHl,
          areaIdentificationMethod: formData.areaIdentificationMethod ?? null,
          surfaceType: formData.surfaceType ?? null,
          useType: formData.useType ?? null,
          structureRef: formData.structureRef?.trim() || null,
          structureVolumeM3: formData.structureVolumeM3 ?? null,
          structureSurfaceM2: formData.structureSurfaceM2 ?? null,
          seedQuantity: formData.seedQuantity ?? null,
          seedQuantityUnit: formData.seedQuantityUnit ?? null,
          seedLotCode: formData.seedLotCode?.trim() || null,

          sectionId: formData.sectionId,
          plantIds: formData.plantIds || [],
          treatmentType: formData.treatmentType || 'fertilization',
          productId: formData.productId || '',
          catalogRegistrationNumber: catalogNumberSelected,
          productName: selectedProduct?.name || formData.productName || '',
          dosage: Number(formData.dosage) || 0,
          dosageUnit: formData.dosageUnit || 'ml_per_liter',
          applicationMethod: formData.applicationMethod || 'spray',
          mixingInstructions: formData.mixingInstructions,
          scheduledDate,
          actualApplicationDate: executionDate,
          applicationTime: formData.applicationTime,
          weatherConditions: formData.weatherConditions,
          soilConditions: formData.soilConditions,
          operatorId: formData.operatorId,
          operatorName: formData.operatorName,
          equipmentUsed: formData.equipmentUsed,
          applicationDurationMinutes: formData.applicationDurationMinutes,
          calibrationCheck: Boolean(formData.calibrationCheck),
          mixingRatio: formData.mixingRatio,
          actualCoverage: specialUse ? undefined : formData.actualCoverage,
          effectiveness: formData.effectiveness,
          sideEffects: formData.sideEffects || [],
          plantResponse: formData.plantResponse,
          followUpRequired: Boolean(formData.followUpRequired),
          followUpDate: formData.followUpDate,
          organicCompliant: Boolean(formData.organicCompliant),
          certificationNotes: formData.certificationNotes,
          photosBeforeIds: formData.photosBeforeIds || [],
          photosAfterIds: formData.photosAfterIds || [],
          productCost: formData.productCost,
          laborCost: formData.laborCost,
          equipmentCost: formData.equipmentCost,
          totalCost: formData.totalCost,
          notes: [newPhyto && catalogNumberSelected && formData.historical ? '[Impiego storico] '+formData.historySource?.trim() : undefined,
            mergeTaskExecutionQuickPayloadNotes(formData.notes, {
            outcome: quickOutcome,
            followUpRequired: quickFollowUpRequired,
          })].filter(Boolean).join('\n')||undefined,
          status: formData.status || 'planned'
        }

        if (mode === 'create') {
          if(localDraft){
            await persist(treatmentPayload)
            onQueued()
            return
          }
          const payload=JSON.stringify(treatmentPayload)
          if (pendingPlan.current && pendingPlan.current.payload!==payload) {
            const db=getSupabaseClient()
            if(!db)throw Error('Connessione non disponibile. Riprova.')
            const {data,error}=await db.from('nutrition_treatments').select('id').eq('id',pendingPlan.current.id).eq('garden_id',garden.id).maybeSingle()
            if(error || data)throw Error('Verifica il salvataggio precedente nel piano prima di modificare i dati.')
            pendingPlan.current=null
          }
          pendingPlan.current ??= {id:crypto.randomUUID(),payload}
          const created = await advancedNutritionService.createNutritionTreatment(treatmentPayload,pendingPlan.current.id)
          if (newPhyto) {
            onSave(created)
            return
          }
        } else {
          if (!formData.id) throw new Error('Trattamento da aggiornare non identificato')
          await advancedNutritionService.updateNutritionTreatment(formData.id, treatmentPayload)
        }
      } else {
        if ((formData.scheduleRegistration || (selectedScheduleProduct && 'treatmentType' in selectedScheduleProduct)) &&
            (!formData.scheduleDosageUnit || !(Number(formData.scheduleDosage) > 0))) {
          setSaveError('Inserisci la dose e la relativa unità.')
          return
        }
        if (formData.scheduleTreatmentType!=='fertilization' && (!formData.scheduleApplicationMethod || (!formData.scheduleRegistration && !selectedScheduleProduct))) {
          setSaveError('Seleziona un prodotto e il metodo di applicazione.')
          return
        }
        if (formData.scheduleTreatmentType!=='fertilization') {
          validateNutritionDose(Number(formData.scheduleDosage), formData.scheduleDosageUnit || '')
        }
        const schedulePayload: Omit<NutritionSchedule, 'id' | 'createdAt' | 'updatedAt'> = {
          gardenId: formData.gardenId || garden.id,
          name: formData.name || '',
          description: formData.description,
          zoneId: formData.zoneId,
          fieldRowId: formData.fieldRowId,
          sectionId: formData.sectionId,
          cropType: formData.cropType,
          scheduleType: formData.scheduleType || 'recurring',
          isActive: Boolean(formData.isActive),
          frequency: formData.frequency,
          interval: formData.interval,
          daysOfWeek: formData.daysOfWeek || [],
          timeSlots: formData.primaryTimeSlot ? [formData.primaryTimeSlot] : [],
          startDate: formData.startDate,
          endDate: formData.endDate || undefined,
          seasonalPattern: formData.seasonalPattern,
          growthStages: formData.growthStages || [],
          conditions: formData.conditions,
          treatments: formData.scheduleProductId || formData.scheduleRegistration
            ? [{
                productId: formData.scheduleProductId || '',
                catalogRegistrationNumber: formData.scheduleRegistration,
                productName: selectedScheduleProduct?.name || formData.scheduleProductName || '',
                treatmentType: formData.scheduleTreatmentType || 'fertilization',
                dosage: Number(formData.scheduleDosage) || 0,
                dosageUnit: formData.scheduleDosageUnit || 'ml_per_liter',
                applicationMethod: formData.scheduleApplicationMethod || 'soil',
                priority: (item as NutritionSchedule | null)?.treatments?.[0]?.priority ?? 'medium'
              },...((item as NutritionSchedule | null)?.treatments?.slice(1) ?? [])]
            : [],
          lastExecutionDate: formData.lastExecutionDate,
          nextExecutionDate: formData.nextExecutionDate,
          executionCount: Number(formData.executionCount) || 0
        }

        if (mode === 'create') {
          await advancedNutritionService.createNutritionSchedule(schedulePayload)
        } else {
          if (!formData.id) throw new Error('Programmazione da aggiornare non identificata')
          await advancedNutritionService.updateNutritionSchedule(formData.id, schedulePayload)
        }
      }
      
      onSave()
    } catch (error) {
      setSaveError(error instanceof Error ? error.message :
        'Salvataggio non riuscito. Controlla prodotto, dose, data e campi del registro.')
      console.error('Error saving:', error)
    } finally {
      savePending.current = false
      setSaving(false)
    }
  }

  const isReadOnly = mode === 'view' || !!(item && 'status' in item && item.status === 'completed')

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-gray-200">
          <div>
            <h2 className="text-xl font-bold text-gray-800">
              {mode === 'create' ? 'Nuovo' : mode === 'edit' ? 'Modifica' : 'Dettagli'} {' '}
              {newPhyto ? 'trattamento fitosanitario' : viewMode === 'treatments' ? 'Trattamento' : 'Programmazione'}
            </h2>
            <p className="text-sm text-gray-600">
              {mode === 'create' ? 'Crea un nuovo elemento' : 
               mode === 'edit' ? 'Modifica le informazioni' :
               'Visualizza i dettagli'}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 hover:bg-gray-100 rounded-full transition-colors"
          >
            <X size={20} className="text-gray-500" />
          </button>
        </div>

        {/* Form Content */}
        <div className="p-6">
          {newPhyto && choosingUnits ? (
            <PhytoProductionUnits gardenId={garden.id} selected={selectedUnits} onProceed={units => {
              setSelectedUnits(units)
              setFormData(prev => ({ ...prev, useType:units.length?null:'sementi', productionUnitIds: units.map(unit => unit.id), ...(!manualArea ? {actualCoverage:undefined} : {}) }))
              setChoosingUnits(false)
              setSaveError('')
            }}/>
          ) : viewMode === 'treatments' ? (
            <div className="space-y-4">
              {newPhyto && <div>
                <h3 className="font-semibold">Unità produttive selezionate</h3>
                <ul>{selectedUnits.map(unit => <li key={unit.id}>{unit.name}{unit.code && ` · ${unit.code}`}{unit.crops.length > 0 && ` · ${unit.crops.join(', ')}`}</li>)}</ul>
                <button type="button" className="text-sm underline" onClick={() => setChoosingUnits(true)}>Modifica selezione</button>
              </div>}
              <TaskExecutionFormContextSummary sourceTaskId={formData.sourceTaskId} storageProvider={storageProvider} />
              <TaskExecutionEvidenceContract sourceTaskId={formData.sourceTaskId} storageProvider={storageProvider} />
              <TaskExecutionQuickFeedback
                outcome={quickOutcome}
                followUpRequired={quickFollowUpRequired}
                onOutcomeChange={(value) => {
                  setQuickOutcome(value)
                  setFormData((prev) => ({
                    ...prev,
                    effectiveness:
                      value === 'good'
                        ? 8
                        : value === 'attention'
                          ? 5
                          : value === 'critical'
                            ? 3
                            : prev.effectiveness,
                  }))
                }}
                onFollowUpRequiredChange={(value) => {
                  setQuickFollowUpRequired(value)
                  setFormData((prev) => ({ ...prev, followUpRequired: value }))
                }}
              />
              {formData.fieldRowId && formData.treatmentType === 'fertilization' && (
                <div className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-950">
                  <strong>Proposta iniziale sul filare</strong>
                  <p>{formData.notes}</p>
                  {formData.actualCoverage != null && <p>Superficie interessata {formData.actualCoverage} m²</p>}
                </div>
              )}
              <TaskExecutionQuickNotes
                sourceTaskId={formData.sourceTaskId}
                storageProvider={storageProvider}
                notes={formData.notes || ''}
                extraTokens={[
                  quickOutcome ? `esito ${quickOutcome}` : '',
                  quickFollowUpRequired ? 'follow-up richiesto' : '',
                ].filter(Boolean)}
                onChange={(notes) => setFormData((prev) => ({ ...prev, notes }))}
              />

              <div className="rounded-lg border border-blue-200 bg-blue-50/70 p-4">
                <p className="text-xs font-semibold text-blue-800">Quick execution fields</p>
                <p className="mt-1 text-xs text-blue-900">
                  Aggiorna i segnali minimi che alimentano davvero feedback ed evidence del trattamento.
                </p>
                <div className="mt-3 grid grid-cols-1 gap-4 md:grid-cols-3">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Efficacia percepita</label>
                    <select
                      value={formData.effectiveness ?? ''}
                      onChange={(e) =>
                        setFormData((prev) => ({
                          ...prev,
                          effectiveness: e.target.value === '' ? undefined : Number(e.target.value),
                        }))
                      }
                      disabled={isReadOnly}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 disabled:bg-gray-50"
                    >
                      <option value="">Non indicata</option>
                      <option value="8">Buona</option>
                      <option value="5">Da monitorare</option>
                      <option value="3">Critica</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Risposta coltura</label>
                    <select
                      value={formData.plantResponse || ''}
                      onChange={(e) => setFormData((prev) => ({ ...prev, plantResponse: e.target.value || undefined }))}
                      disabled={isReadOnly}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 disabled:bg-gray-50"
                    >
                      <option value="">Non indicata</option>
                      <option value="stabile">Stabile</option>
                      <option value="in miglioramento">In miglioramento</option>
                      <option value="segnali di stress">Segnali di stress</option>
                    </select>
                  </div>
                  {(!formData.useType || formData.useType==='superfici') && <div>
                    <label htmlFor="treatment-actual-coverage" className="block text-sm font-medium text-gray-700 mb-2">Superficie effettiva (m²)</label>
                    {manualArea ? <input
                      type="number"
                      min="0"
                      step="any"
                      id="treatment-actual-coverage"
                      name="actualCoverage"
                      value={formData.actualCoverage ?? ''}
                      onChange={(e) =>
                        setFormData((prev) => ({
                          ...prev,
                          actualCoverage: e.target.value === '' ? undefined : Number(e.target.value),
                        }))
                      }
                      disabled={isReadOnly}
                      placeholder="es. 0.8"
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 disabled:bg-gray-50"
                    />
                    : newPhyto && !isReadOnly ? <WholeAreaField key={selectedUnits.map(u=>u.id).join()} area={selectedAreaSqm(selectedUnits)}
                        onChange={actualCoverage=>setFormData(prev=>({...prev,actualCoverage}))}/> :
                      <p>{formData.actualCoverage==null?'Superficie non registrata':formData.actualCoverage.toLocaleString('it-IT')+' m²'}</p>}
                    {fieldError('area_treated')}
                  </div>}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Tipo trattamento</label>
                  <select
                    aria-label="Tipo trattamento" required={newPhyto}
                    value={formData.treatmentType || (newPhyto ? '' : 'fertilization')}
                    onChange={(e) => {
                      const treatmentType = e.target.value as NutritionTreatment['treatmentType']
                      if (newPhyto && !formData.treatmentType) {
                        setFormData(prev => ({ ...prev, treatmentType }))
                        return
                      }
                      setProductSearch('')
                      setFormData((prev) => ({
                        ...prev,
                        productId: '', productName: '', catalogRegistrationNumber: null, inventoryId: null, targetPest: null,
                        dosage: undefined, dosageUnit: '',
                        ...(newPhyto ? { applicationMethod: '' } : {}),
                        treatmentType
                      }))
                    }}
                    disabled={isReadOnly}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 disabled:bg-gray-50"
                  >
                    {newPhyto ? <option value="" disabled>Seleziona tipo di trattamento</option> :
                      <option value="fertilization">Fertilizzazione</option>}
                    <option value="pest_control">Controllo parassiti</option>
                    <option value="disease_control">Controllo malattie</option>
                    <option value="weed_control">Controllo infestanti</option>
                    <option value="growth_regulation">Regolazione crescita</option>
                  </select>
                </div>
                <div>
                  {catalogSearch}
                  {newPhyto && catalogNumberSelected && formData.historical && <label className="block rounded bg-amber-50 p-2 text-sm">
                    Fonte storica verificata e riferimento all’etichetta alla data dell’impiego
                    <input className="block w-full border p-2" value={formData.historySource??''}
                      onChange={event=>setFormData({...formData,historySource:event.target.value})}/>
                    La scheda è scaduta. Registra solo un fatto passato da sottoporre a verifica.
                  </label>}
                  <label className="block text-sm font-medium text-gray-700 mb-2">Prodotto</label>
                  <select
                    aria-label="Prodotto" value={catalogNumberSelected ? 'catalog:' + catalogNumberSelected : formData.productId || ''}
                    onChange={(e) => {
                      const value = e.target.value
                      const official = officialProducts.find(item => 'catalog:' + item.registration_number === value)
                      if (official && !canCopyProduct(official, today) && !historicalOption(official)) return
                      const product = (newPhyto ? treatmentProducts : products).find(item => item.id === value)
                      setFormData((prev) => ({
                        ...prev,
                        inventoryId: null, targetPest: null, historical:!!official && historicalOption(official), historySource:undefined,
                        productId: product?.id || '',
                        catalogRegistrationNumber: official?.registration_number ?? null,
                        productName: official?.name ?? product?.name ?? '',
                        ...(prev.useType && prev.useType!=='superfici' ? {dosage:undefined,dosageUnit:''} : productDose(product)),
                        applicationMethod: showSearch ? product?.applicationMethod || '' : prev.applicationMethod || product?.applicationMethod || 'spray',
                        organicCompliant: product?.organicApproved ?? false
                      }))
                    }}
                    disabled={isReadOnly || dosePreference?.garden !== garden.id}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 disabled:bg-gray-50"
                  >
                    <option value="">Seleziona prodotto</option>
                    {formData.treatmentType === 'fertilization' && fertilizerProducts.length > 0 && (
                      <optgroup label="Fertilizzanti">
                        {fertilizerProducts.map((product) => (
                          <option key={product.id} value={product.id}>
                            {product.name}
                          </option>
                        ))}
                      </optgroup>
                    )}
                    {showSearch && selectedProduct && !matchingProducts.some(product => product.id === selectedProduct.id) &&
                      <optgroup label="Prodotto selezionato"><option value={selectedProduct.id}>{selectedProduct.name}</option></optgroup>}
                    {catalogNumberSelected && !officialProducts.some(item => item.registration_number === catalogNumberSelected) &&
                      <option value={'catalog:' + catalogNumberSelected}>{formData.productName} · Reg. {catalogNumberSelected}</option>}
                    {formData.treatmentType !== 'fertilization' && matchingProducts.length > 0 && (
                      <optgroup label={newPhyto ? 'Prodotti aziendali' : 'Trattamenti'}>
                        {matchingProducts.map((product) => (
                          <option key={product.id} value={product.id}>
                            {showSearch ? [product.name, product.activeIngredient, product.registrationNumber && `Reg. ${product.registrationNumber}`].filter(Boolean).join(' · ') : product.name}
                          </option>
                        ))}
                      </optgroup>
                    )}
                    {catalogOptions}
                  </select>
                  {missingRegister.includes('registration_number') && <p className="text-sm text-red-700">Seleziona un prodotto con numero di autorizzazione.</p>}
                  {catalogFeedback}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Dose</label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    aria-label="Dose" value={formData.dosage ?? ''}
                    onChange={(e) => setFormData((prev) => ({ ...prev, dosage: e.target.value === '' ? undefined : Number(e.target.value) }))}
                    disabled={isReadOnly}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 disabled:bg-gray-50"
                  />
                    {fieldError('dosage')}
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Unità dose</label>
                  <select
                    aria-label="Unità dose" value={formData.dosageUnit || ''}
                    onChange={(e) => setFormData((prev) => ({ ...prev, dosageUnit: e.target.value }))}
                    disabled={isReadOnly}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 disabled:bg-gray-50"
                  >
                    <option value="" disabled>Seleziona unità</option>
                    <option value="ml_per_liter">ml/L</option>
                    <option value="g_per_liter">g/L</option>
                    {(!formData.useType||formData.useType==='superfici') ? <>
                      <option value="g_per_sqm">g/m²</option>
                      <option value="kg_per_ha">kg/ha</option>
                      <option value="l_per_ha">L/ha</option>
                    </> : <>
                      <option value="kg">kg totali</option><option value="g">g totali</option>
                      <option value="L">L totali</option><option value="ml">ml totali</option>
                    </>}
                  </select>
                    {fieldError('dosage_unit')}
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Metodo</label>
                  <select
                    aria-label="Metodo" value={formData.applicationMethod || (showSearch ? '' : 'spray')}
                    onChange={(e) => setFormData((prev) => ({ ...prev, applicationMethod: e.target.value }))}
                    disabled={isReadOnly}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 disabled:bg-gray-50"
                  >
                    {showSearch && <option value="" disabled>Seleziona metodo</option>}
                    <option value="spray">Irrorazione</option>
                    <option value="seed_treatment">Concia del seme</option>
                    <option value="trunk_injection">Iniezione al tronco</option>
                    <option value="fumigation">Fumigazione</option>
                    {formData.treatmentType === 'fertilization' && <option value="side_dress">In banda laterale</option>}
                    <option value="soil">Terreno</option>
                    <option value="foliar">Fogliare</option>
                    <option value="fertigation">Fertirrigazione</option>
                    <option value="soil_drench">Soil drench</option>
                    <option value="granular_broadcast">Granulare</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {!newPhyto && <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Data prevista</label>
                  <input
                    type="date"
                    value={formData.scheduledDate || ''}
                    onChange={(e) => setFormData((prev) => ({ ...prev, scheduledDate: e.target.value, ...(bbchEnabled ? {bbchStage:undefined} : {}) }))}
                    disabled={isReadOnly}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 disabled:bg-gray-50"
                  />
                </div>}
                {(newPhyto || (formData.treatmentType && formData.treatmentType !== 'fertilization')) && (formData.status === 'in_progress' || formData.status === 'completed') && (
                  <label className="block text-sm font-medium text-gray-700">
                    Data effettiva del trattamento
                    <input type="date" required max={today} value={formData.actualApplicationDate || ''}
                      disabled={isReadOnly} className="mt-2 w-full rounded-lg border border-gray-300 px-3 py-2"
                      onChange={e => setFormData(prev => ({ ...prev, actualApplicationDate: e.target.value, ...(bbchEnabled ? {bbchStage:undefined} : {}) }))} />
                    {fieldError('treatment_date')}
                  </label>
                )}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Ora</label>
                  <input
                    type="time"
                    value={formData.applicationTime || ''}
                    onChange={(e) => setFormData((prev) => ({ ...prev, applicationTime: e.target.value }))}
                    disabled={isReadOnly}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 disabled:bg-gray-50"
                  />
                  {fieldError('application_time')}
                </div>
                {!newPhyto && <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Stato</label>
                  <select
                    value={formData.status || 'planned'}
                    onChange={(e) => setFormData((prev) => ({
                      ...prev,
                      status: e.target.value as NutritionTreatment['status']
                    }))}
                    disabled={isReadOnly}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 disabled:bg-gray-50"
                  >
                    <option value="planned">Pianificato</option>
                    <option value="in_progress">In corso</option>
                    {formData.status === 'completed' && <option value="completed">Completato</option>}
                    <option value="cancelled">Annullato</option>
                    <option value="postponed">Posticipato</option>
                  </select>
                </div>}
              </div>

              {formData.treatmentType && formData.treatmentType !== 'fertilization' && (
                <TreatmentFields bbchEnabled={bbchEnabled} stockEnabled={dosePreference?.stockEnabled??true} gardenId={garden.id} form={formData} disabled={isReadOnly}
                  fieldError={fieldError}
                  product={registerProduct}
                  change={patch=>setFormData(prev=>({...prev,...patch}))} />
              )}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <label className="flex items-center gap-2 text-sm text-gray-700">
                  <input
                    type="checkbox"
                    checked={Boolean(formData.organicCompliant)}
                    onChange={(e) => setFormData((prev) => ({ ...prev, organicCompliant: e.target.checked }))}
                    disabled={isReadOnly}
                    className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                  />
                  Conforme biologico
                </label>
                <label className="flex items-center gap-2 text-sm text-gray-700">
                  <input
                    type="checkbox"
                    checked={Boolean(formData.calibrationCheck)}
                    onChange={(e) => setFormData((prev) => ({ ...prev, calibrationCheck: e.target.checked }))}
                    disabled={isReadOnly}
                    className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                  />
                  Calibrazione verificata
                </label>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Nome programmazione</label>
                  <input
                    type="text"
                    value={formData.name || ''}
                    onChange={(e) => setFormData((prev) => ({ ...prev, name: e.target.value }))}
                    disabled={isReadOnly}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 disabled:bg-gray-50"
                    placeholder="Es. Piano fertirrigazione primavera"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Frequenza</label>
                  <select
                    value={formData.frequency || 'weekly'}
                    onChange={(e) => setFormData((prev) => ({
                      ...prev,
                      frequency: e.target.value as NutritionSchedule['frequency']
                    }))}
                    disabled={isReadOnly}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 disabled:bg-gray-50"
                  >
                    <option value="daily">Giornaliera</option>
                    <option value="weekly">Settimanale</option>
                    <option value="biweekly">Ogni 2 settimane</option>
                    <option value="monthly">Mensile</option>
                    <option value="custom">Personalizzata</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Descrizione</label>
                <textarea
                  rows={3}
                  value={formData.description || ''}
                  onChange={(e) => setFormData((prev) => ({ ...prev, description: e.target.value }))}
                  disabled={isReadOnly}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 disabled:bg-gray-50"
                  placeholder="Obiettivo della programmazione e condizioni di utilizzo"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Data inizio</label>
                  <input
                    type="date"
                    value={formData.startDate || ''}
                    onChange={(e) => setFormData((prev) => ({ ...prev, startDate: e.target.value }))}
                    disabled={isReadOnly}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 disabled:bg-gray-50"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Data fine</label>
                  <input
                    type="date"
                    value={formData.endDate || ''}
                    onChange={(e) => setFormData((prev) => ({ ...prev, endDate: e.target.value }))}
                    disabled={isReadOnly}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 disabled:bg-gray-50"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Ora</label>
                  <input
                    type="time"
                    value={formData.primaryTimeSlot || '08:00'}
                    onChange={(e) => setFormData((prev) => ({ ...prev, primaryTimeSlot: e.target.value }))}
                    disabled={isReadOnly}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 disabled:bg-gray-50"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  {catalogSearch}
                  <label className="block text-sm font-medium text-gray-700 mb-2">Prodotto</label>
                  <select aria-label="Prodotto"
                    value={catalogNumberSelected ? 'catalog:' + catalogNumberSelected : formData.scheduleProductId || ''}
                    onChange={(e) => {
                      const value=e.target.value
                      const official=officialProducts.find(item=>'catalog:'+item.registration_number===value)
                      if(official && !canCopyProduct(official,today))return
                      const product = products.find(item=>item.id===value)
                      const suggestion = productDose(product)
                      setFormData((prev) => ({
                        ...prev,
                        scheduleProductId: product?.id || '',
                        scheduleRegistration:official?.registration_number,
                        scheduleProductName: official?.name ?? product?.name ?? '',
                        scheduleDosage: suggestion.dosage,
                        scheduleDosageUnit: suggestion.dosageUnit,
                        scheduleApplicationMethod: product?.applicationMethod || ''
                      }))
                    }}
                    disabled={isReadOnly || dosePreference?.garden !== garden.id}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 disabled:bg-gray-50"
                  >
                    <option value="">Seleziona prodotto</option>
                    {formData.scheduleTreatmentType==='fertilization' && fertilizerProducts.length > 0 && (
                      <optgroup label="Fertilizzanti">
                        {fertilizerProducts.map((product) => (
                          <option key={product.id} value={product.id}>
                            {product.name}
                          </option>
                        ))}
                      </optgroup>
                    )}
                    {catalogNumberSelected && !officialProducts.some(item=>item.registration_number===catalogNumberSelected) &&
                      <option value={'catalog:'+catalogNumberSelected}>{formData.scheduleProductName} · Reg. {catalogNumberSelected}</option>}
                    {selectedScheduleProduct && 'treatmentType' in selectedScheduleProduct && !matchingProducts.includes(selectedScheduleProduct) &&
                      <option value={selectedScheduleProduct.id}>{selectedScheduleProduct.name}</option>}
                    {formData.scheduleTreatmentType!=='fertilization' && matchingProducts.length > 0 && (
                      <optgroup label="Trattamenti">
                        {matchingProducts.map((product) => (
                          <option key={product.id} value={product.id}>
                            {product.name}
                          </option>
                        ))}
                      </optgroup>
                    )}
                    {catalogOptions}
                  </select>
                  {catalogFeedback}
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Tipo</label>
                  <select
                    aria-label="Tipo trattamento" value={formData.scheduleTreatmentType || 'fertilization'}
                    onChange={(e) => {
                      const type=e.target.value
                      setProductSearch('')
                      setFormData(prev=>({...prev,scheduleTreatmentType:type,scheduleRegistration:undefined,scheduleProductId:'',scheduleProductName:'',scheduleDosage:undefined,scheduleDosageUnit:'',scheduleApplicationMethod:''}))
                    }}
                    disabled={isReadOnly}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 disabled:bg-gray-50"
                  >
                    <option value="fertilization">Fertilizzazione</option>
                    <option value="pest_control">Controllo parassiti</option>
                    <option value="disease_control">Controllo malattie</option>
                    <option value="weed_control">Controllo infestanti</option>
                    <option value="growth_regulation">Regolazione crescita</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Dose</label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    aria-label="Dose" value={formData.scheduleDosage ?? ''}
                    onChange={(e) => setFormData((prev) => ({ ...prev, scheduleDosage: e.target.value === '' ? undefined : Number(e.target.value) }))}
                    disabled={isReadOnly}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 disabled:bg-gray-50"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Unità dose</label>
                  <select
                    aria-label="Unità dose" value={formData.scheduleDosageUnit || ''}
                    onChange={(e) => setFormData((prev) => ({ ...prev, scheduleDosageUnit: e.target.value }))}
                    disabled={isReadOnly}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 disabled:bg-gray-50"
                  >
                    <option value="" disabled>Seleziona unità</option>
                    <option value="ml_per_liter">ml/L</option>
                    <option value="g_per_liter">g/L</option>
                    <option value="g_per_sqm">g/m²</option>
                    <option value="kg_per_ha">kg/ha</option>
                    <option value="l_per_ha">L/ha</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Metodo</label>
                  <select
                    aria-label="Metodo" value={formData.scheduleApplicationMethod || ''}
                    onChange={(e) => setFormData((prev) => ({ ...prev, scheduleApplicationMethod: e.target.value }))}
                    disabled={isReadOnly}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 disabled:bg-gray-50"
                  >
                    <option value="" disabled>Seleziona metodo</option>
                    <option value="soil">Terreno</option>
                    <option value="foliar">Fogliare</option>
                    <option value="fertigation">Fertirrigazione</option>
                    <option value="spray">Irrorazione</option>
                    <option value="soil_drench">Soil drench</option>
                  </select>
                </div>
              </div>

              <label className="flex items-center gap-2 text-sm text-gray-700">
                <input
                  type="checkbox"
                  checked={Boolean(formData.isActive)}
                  onChange={(e) => setFormData((prev) => ({ ...prev, isActive: e.target.checked }))}
                  disabled={isReadOnly}
                  className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                />
                Programmazione attiva
              </label>
            </div>
          )}
        </div>

        {requiresCompleteRegister && needsMixture(formData.dosageUnit,formData.mixtureLiters) &&
          <p role="status" className="px-6 text-amber-900">Manca il volume effettivo della miscela. Se registri ora, il totale resterà da verificare e lo scarico sarà sospeso.</p>}
        {draftMessage && <p className="px-6 text-sm" role={draftMessage.includes('non salvata')?'alert':'status'}>{draftMessage}</p>}
        {localDraft && !choosingUnits && <p className="px-6 text-sm">Esecutore · {formData.operatorName||'da indicare'} {formData.farmOperatorId&&(' · '+formData.farmOperatorId.slice(0,8))}</p>}
        {saveError && <p role="alert" className="px-6 text-red-700">{saveError}</p>}
        {/* Footer */}
        <div className="flex justify-between p-6 border-t border-gray-200">
          <button
            onClick={onClose}
            className="px-4 py-2 text-gray-700 hover:bg-gray-100 rounded-lg transition-colors"
          >
            {isReadOnly ? 'Chiudi' : localDraft && !choosingUnits ? 'Chiudi e conserva' : 'Annulla'}
          </button>
          
          {!isReadOnly && !(newPhyto && choosingUnits) && (
            <button
              onClick={handleSave}
              disabled={saving||missingRegister.length>0}
              className="flex items-center gap-2 px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50"
            >
              {saving ? (
                <>
                  <div className="animate-spin rounded-full h-4 w-4 border-2 border-white border-t-transparent"></div>
                  Salvando...
                </>
              ) : (
                <>
                  <Save size={16} />
                  {newPhyto ? 'Registra trattamento' : 'Salva'}
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
