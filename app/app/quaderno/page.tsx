'use client'

import {SeasonMemory} from '@/components/quaderno/SeasonMemory'
import {TreatmentSheetsPanel} from '@/components/quaderno/TreatmentSheetsPanel'
import {recordedTreatmentSheets} from '@/services/notebookTreatmentSheets'
import {bbchCode} from '@/services/notebookBbch'
import { CycleReferences } from '@/components/quaderno/CycleReferences'
import { treatmentWaterModes, type TreatmentWaterMode } from '@/services/treatmentWater'
import { useRegistrationDay } from '@/components/quaderno/useRegistrationDay'
import { retentionReview, loadExecutionPlans, registrationReminders, remindersForCampaign, type ExecutionPlan } from '@/services/registrationReminders'
import { TreatmentMonitoring } from '@/components/quaderno/TreatmentMonitoring'
import { NotebookMonitoring } from '@/components/quaderno/NotebookMonitoring'
import { CultivationPlan } from '@/components/quaderno/CultivationPlan'
import { GardenOptions } from '@/components/quaderno/GardenOptions'

import { sectionInventory } from '@/services/sian/notebookReadiness'
import { NotebookDirectory } from '@/components/quaderno/NotebookDirectory'
import { NotebookDelegations } from '@/components/quaderno/NotebookDelegations'
import { activityTarget } from '@/services/notebookDirectory'
import { RecordDocuments } from '@/components/quaderno/DocumentLinks'
import { directoryTab, operationTarget } from '@/services/notebookDirectory'
import { NotebookDossier } from '@/components/quaderno/NotebookDossier'
import { AssignedNotebook } from '@/components/quaderno/AssignedNotebook'
import { useAuth } from '@/packages/core/hooks/useAuth'
import { NotebookGraphicAreaControl } from '@/components/quaderno/NotebookGraphicAreaControl'
import { NotebookPacControl } from '@/components/quaderno/NotebookPacControl'
import { NotebookNitrateControl } from '@/components/quaderno/NotebookNitrateControl'
import {NotebookTechnicalReview} from '@/components/quaderno/NotebookTechnicalReview'
import {NotebookRain} from '@/components/quaderno/NotebookRain'
import { NotebookAdvanced } from '@/components/quaderno/NotebookAdvanced'
import { NotebookRegisterChecks } from '@/components/quaderno/NotebookRegisterChecks'
import { NotebookBrowserRecovery } from '@/components/quaderno/NotebookBrowserRecovery'
import { NotebookImport } from '@/components/quaderno/NotebookImport'
import { NotebookEvidence } from '@/components/quaderno/NotebookEvidence'
import { VoidFertilization } from '@/components/quaderno/VoidFertilization'
import { PhytoPending } from '@/components/quaderno/PhytoReview'
import { TreatmentRevisions } from '@/components/quaderno/TreatmentRevisions'
import Link from 'next/link'
import { Suspense, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { notebookMacroSections, notebookSectionFor, operationMenu, operationLabels as labels, entryKey, readNotebook, notebookHref, type NotebookTab, type NotebookLocation } from '@/services/workspaceNavigation'
import { LayoutDashboard, ListChecks, Route, Warehouse, ScanEye, Printer, ChartColumn, ClipboardCheck, BookOpen, Download, Plus, RefreshCw, FolderOpen, Sprout, Settings } from 'lucide-react'
import { getSupabaseClient } from '@/config/supabase'
import { useStorage } from '@/packages/core/hooks/useStorage'
import { control, primary, secondary, registryError } from '@/components/quaderno/FarmProfileForm'
import { FarmResources } from '@/components/quaderno/FarmResources'
import { FertilizationForm, fertilizerMethods } from '@/components/quaderno/FertilizationForm'
import { PersistentOperation } from '@/components/quaderno/PersistentOperation'
import { notebookOperationForms } from '@/services/notebookOperationForms'
import { NotebookCompany, companySections } from '@/components/quaderno/NotebookCompany'
import { ProductionDispatches } from '@/components/quaderno/ProductionDispatches'
import { NotebookRegionalExports } from '@/components/quaderno/NotebookRegionalExports'
import { NotebookCropPlanImport } from '@/components/quaderno/NotebookCropPlanImport'
import { operationEntries } from '@/services/notebookOperationEntries'
import { NotebookCropCosts } from '@/components/quaderno/NotebookCropCosts'
import { NotebookStatistics } from '@/components/quaderno/NotebookStatistics'
import {campaignPeriod,campaignYear,inCampaign,type CampaignStart} from '@/services/notebookCampaign'
import {readNotebookSettings} from '@/services/notebookSettings'
import { NotebookSettingsPanel } from '@/components/quaderno/NotebookSettingsPanel'
import { NotebookReports } from '@/components/quaderno/NotebookReports'
import { NotebookStock } from '@/components/quaderno/NotebookStock'
import {categoryLabel,matchesTreatment} from '@/services/notebookTreatmentSearch'
import {reviewTreatments} from '@/services/notebookReview'
import { buildEntries, campaignView, harvestWarnings, matchesNotebookParcel, kinds, readNotebookForDisplay, type NotebookMode, type NotebookData, type NotebookEntry } from '@/services/campaignNotebookService'
import type { Garden, PhytoInventoryItemDB } from '@/types'

const sectionIcons = { Azienda: FolderOpen, 'Piano di coltivazione': Sprout, Magazzino: Warehouse,
  Monitoraggi: ScanEye, Operazioni: ListChecks, Rintracciabilità: Route, Controlli: ClipboardCheck,
  Stampe: Printer, Elaborazioni: ChartColumn }
const yearNow = () => Number(new Intl.DateTimeFormat('it-IT',{year:'numeric',timeZone:'Europe/Rome'}).format(new Date()))
const dateIt = (iso:string)=>iso.split('-').reverse().join('/')
const fieldNames:Record<string,string> = {
  reason:'Categoria o finalità',active_ingredient:'Sostanze attive',void_reason:'Motivo annullamento',target_pest:'Avversità',dosage:'Dose',dosage_unit:'Unità',application_time:'Ora',area_treated:'Superficie (m²)',
  operator_name:'Operatore',license_number:'Patentino',equipment_name:'Macchina',equipment_serial:'Matricola',
  pre_harvest_interval_days:'Carenza (giorni)',product_lot_code:'Lotto',registration_number:'Autorizzazione',
  eppo_code:'EPPO',bbch_stage:'BBCH',inventory_used:'Scarico',inventory_unit:'Unità di magazzino',
  water_application_mode:'Volume d’acqua impiegato',water_volume_hl_per_ha:'Volume per ettaro (hL/ha)',total_water_hl:'Totale acqua utilizzata (hL)',
  mixture_liters:'Miscela (L)',notes:'Note',method:'Metodo',application_method:'Metodo',area_m2:'Superficie (m²)',
  liters_applied:'Acqua (L)',quantity:'Quantità',unit:'Unità di raccolta',work_type:'Tipo di lavoro',
  area_identification_method:'Identificazione area',surface_type:'Tipo di superficie',use_type:'Tipo di utilizzo',structure_ref:'N. deposito/serra',
  structure_volume_m3:'Volume struttura (m³)',structure_surface_m2:'Superficie struttura (m²)',seed_quantity:'Sementi trattate',seed_quantity_unit:'Unità sementi',seed_lot_code:'Lotto sementi',
  duration_minutes:'Durata (minuti)',plants_count:'Piante',variety:'Varietà',area_applied:'Superficie (m²)',
}
function displayField(key: string, value: unknown) {
  if(key==='reason')return categoryLabel(value)
  if(key==='bbch_stage')return bbchCode(value)
  if (key === 'water_application_mode' && typeof value === 'string' && Object.hasOwn(treatmentWaterModes, value)) {
    return treatmentWaterModes[value as TreatmentWaterMode]
  }
  return String(value)
}
function showField(key:string, entry:NotebookEntry) {
  if (entry.kind !== 'Trattamento') return true
  const type = entry.details.use_type || 'superfici'
  if (key.startsWith('structure_')) return type === 'ambiente_chiuso'
  if (key.startsWith('seed_')) return type === 'sementi'
  if (key === 'area_treated' || key === 'surface_type') return type === 'superfici'
  return true
}
function Events({farmParcels,operations,manualArea,bbchEnabled,stockEnabled,showSheets,garden,year,entries,refresh,detail,onDetail,readOnly,extended}:{farmParcels?:NotebookData['farm_parcels'];operations:ReturnType<typeof operationEntries>;manualArea:boolean;bbchEnabled:boolean;stockEnabled:boolean;showSheets:boolean;garden:string;year:number;extended:boolean;readOnly:boolean;entries:NotebookEntry[];refresh:()=>void;detail:string;onDetail:(key:string)=>void}) {
  if (!entries.length) return <p className="py-6 text-sm text-gray-600">Nessuna registrazione con questi filtri.</p>
  return <ul className="divide-y divide-gray-200">{entries.map(e=><li key={entryKey(e)} className="py-4">
    <details open={detail===entryKey(e)} ref={node=>{if(node?.open) node.scrollIntoView({block:'center'})}}>
    <summary onClick={event=>{event.preventDefault();onDetail(detail===entryKey(e)?'':entryKey(e))}} className="cursor-pointer break-words text-sm">
      <time dateTime={e.date} className="mr-3 tabular-nums text-gray-600">{dateIt(e.date)}</time>
      <span className="font-semibold text-teal-900">{e.kind}</span> · {[e.title!==e.kind?e.title:'',e.crop,e.parcel].filter(Boolean).join(' · ') || 'Dettagli'}
      {bbchCode(e.details.bbch_stage) && ' · BBCH '+bbchCode(e.details.bbch_stage)}
      {(!!e.warnings.length) && <span className="ml-2 text-amber-800">Da verificare</span>}
    </summary>
    <dl className="my-3 grid grid-cols-2 gap-3 rounded-lg bg-gray-50 p-4 text-sm sm:grid-cols-3">
      {e.fertilization ? <>
        <div><dt className="text-gray-500">Data</dt><dd>{dateIt(e.date)}</dd></div>
        {e.fertilization.bbchStage!=null && <div><dt>BBCH</dt><dd>{bbchCode(e.fertilization.bbchStage)}</dd></div>}
        <div><dt className="text-gray-500">Fertilizzanti</dt><dd><ul>{e.fertilization.products.map(product =>
          <li key={product.inventoryId}>{product.name} · {product.quantity.toLocaleString('it-IT')} {product.unit}</li>)}</ul></dd></div>
        <div><dt className="text-gray-500">Volume d’acqua impiegato</dt><dd>{e.fertilization.waterVolume ?? '—'}</dd></div>
        <div><dt className="text-gray-500">Totale acqua utilizzata</dt><dd>{e.fertilization.totalWater ?? '—'}</dd></div>
        <div><dt className="text-gray-500">Modalità di applicazione</dt><dd>{fertilizerMethods[String(e.details.application_method) as keyof typeof fertilizerMethods] ?? String(e.details.application_method || '—')}</dd></div>
        <div><dt className="text-gray-500">Attrezzature</dt><dd>{e.fertilization.equipment.map(item => item.name).join(', ') || '—'}</dd></div>
        <div><dt className="text-gray-500">Operatori</dt><dd>{e.fertilization.operators.map(item => item.name).join(', ') || '—'}</dd></div>
        <div><dt className="text-gray-500">Nota</dt><dd className="whitespace-pre-wrap">{String(e.details.notes || '—')}</dd></div>
      </> : Object.entries(fieldNames).map(([key,title])=>showField(key,e) && e.details[key]!=null && e.details[key]!=='' && <div key={key} className="break-words"><dt className="text-gray-500">{title}</dt><dd>{displayField(key, e.details[key])}</dd></div>)}
      <div><dt className="text-gray-500">{e.productionUnits?.length ? 'Unità produttive' : 'Appezzamento'}</dt><dd>{e.parcel || 'Non associato'}</dd></div>
    </dl>
    {detail===entryKey(e)&&<CycleReferences location={{garden,year:Number(e.date.slice(0,4)),parcel:e.parcelId}}
      date={e.date} parcels={e.productionUnits?.map(unit=>unit.id)??(e.parcelId?[e.parcelId]:[])}/>}
    {e.warnings.length>0 && <p className="text-sm text-amber-900">Da verificare · {e.warnings.join(' · ')}</p>}
    {stockEnabled && !readOnly && e.kind==='Semina' && <Link className="underline" href={notebookHref({garden,year,tab:'Magazzino',detail:'sementi:'+entryKey(e)})}>Apri scarico sementi</Link>}
    {stockEnabled && !readOnly && e.kind==='Trapianto' && <Link className="underline" href={notebookHref({garden,year,tab:'Magazzino',detail:'piantine:'+entryKey(e)})}>Apri scarico piantine</Link>}
    {extended && !readOnly && e.fertilization && !e.details.browser_only && detail===entryKey(e) &&
      <VoidFertilization garden={garden} operation={e.sourceId} refresh={()=>{onDetail('');refresh()}}/>}
    {e.fertilization && e.details.browser_only === true && <p className="text-sm text-gray-600">Fertilizzazione registrata in questo browser.</p>}
    {extended&&!e.details.browser_only&&detail===entryKey(e)&&<RecordDocuments garden={garden} year={Number(e.date.slice(0,4))} target={operationTarget(e)} readOnly={readOnly||!!e.details.voided_at}/>}
    {extended&&!e.details.browser_only&&detail===entryKey(e)&&<NotebookEvidence farmParcels={farmParcels} operations={operations} key={entryKey(e)+'/'+e.details.book_version} entry={e} readOnly={readOnly||!!e.details.voided_at} refresh={refresh}/>}
    {showSheets && e.kind==='Trattamento' && detail===entryKey(e) && <TreatmentSheetsPanel garden={garden} sheets={recordedTreatmentSheets(e)}/>}
    {e.kind==='Trattamento' && detail===entryKey(e) && <TreatmentMonitoring key={garden+entryKey(e)} garden={garden} entry={e} readOnly={readOnly||!!e.details.voided_at}/>}
    {e.kind==='Trattamento' && <TreatmentRevisions manualArea={manualArea} bbchEnabled={bbchEnabled} readOnly={readOnly} entry={e} refresh={refresh}/>}
    </details>
  </li>)}</ul>
}

export default function NotebookPage() {
  const {user}=useAuth()
  return <Suspense fallback={<p>Caricamento del quaderno…</p>}><Notebook key={user?.id??'anon'}/></Suspense>
}

function Notebook() {
  const {user}=useAuth()
  const params=useSearchParams()
  const today=useRegistrationDay()
  const [calendar,setCalendar]=useState<{garden:string;start:CampaignStart}>()
  const start=calendar?.garden===params.get('garden') ? calendar.start : '01-01'
  const location=readNotebook(params,campaignYear(today,start))
  const {garden,year,parcel,detail}=location
  const navigate=(patch:Partial<NotebookLocation>,replace=false)=>{
    const href=notebookHref({...location,detail:'',...patch})
    if(replace) window.history.replaceState(null,'',href)
    else window.history.pushState(null,'',href)
  }
  const setTab=(tab:NotebookTab)=>navigate({tab})
  const onDetail=(detail:string)=>navigate({detail})
  const returnTo=encodeURIComponent(notebookHref(location))

  const {storageProvider:storage,isInitialized}=useStorage()
  const [gardens,setGardens]=useState<Garden[]>([])
  const [delegated,setDelegated]=useState<string[]>([])
  const archived=!!gardens.find(g=>g.id===garden)?.archivedAt
  const hidden=(section:string)=>archived && ['Magazzino','Operatori','Macchinari'].includes(section)
  const tab=hidden(location.tab)?'Riepilogo':location.tab
  const filter=(patch:Partial<NotebookLocation>)=>navigate({...patch,detail:tab===directoryTab ? (patch.garden ? detail.split(':')[0] : detail) : tab==='Piano di coltivazione'||tab==='Magazzino'||tab==='Monitoraggi'||tab==='Rintracciabilità'||tab==='Elaborazioni'?detail:''})
  const [search,setSearch]=useState('')
  useEffect(()=>setSearch(''),[garden,tab])
  const [manualArea,setManualArea]=useState(true)
  const [bbchEnabled,setBbchEnabled]=useState(true)
  const [slurryDryDefault,setSlurryDryDefault]=useState(false)
  const [pacControls,setPacControls]=useState({sra:true,eco:true})
  const [nitrateControlEnabled,setNitrateControlEnabled]=useState(true)
  const [highlightFilters,setHighlightFilters]=useState(true)
  const [stockEnabled,setStockEnabled]=useState(true)
  const [stockThreshold,setStockThreshold]=useState(0)
  const [showSheets,setShowSheets]=useState(true)
  const [loadedGarden,setLoadedGarden]=useState('')
  const [mode,setMode]=useState<NotebookMode>('extended')
  const legacy=mode!=='extended'
  const basic=mode==='basic'
  const [records,setRecords]=useState<NotebookData>()
  const data=loadedGarden===garden?records:undefined
  const period=useMemo(()=>campaignPeriod(year,start),[year,start])
  const [plans,setPlans]=useState<ExecutionPlan[] | null>([])
  const [inventory,setInventory]=useState<PhytoInventoryItemDB[]>([])
  const [error,setError]=useState('')
  const [revision,setRevision]=useState(0)
  const refresh=()=>setRevision(r=>r+1)
  useEffect(()=>{
    if(!isInitialized || storage.persistenceKind!=='cloud') return
    let current=true
    setError('')
    setRecords(undefined)
    const load=async()=>{
      const db=getSupabaseClient()
      if(!db) throw new Error('Connessione non disponibile.')
      const [owned,assigned]=await Promise.all([storage.getGardens({includeArchived:true}),db.rpc('notebook_assigned_gardens')])
      if(assigned.error&&assigned.error.code!=='PGRST202')throw assigned.error
      const shares=(assigned.data??[]) as {id:string;name:string;archived_at:string|null}[]
      const list=[...owned,...shares.map(row=>({id:row.id,name:row.name,archivedAt:row.archived_at??undefined,sizeSqMeters:0,createdAt:''}))]

      if(!current)return
      setGardens(list);setDelegated(shares.map(row=>row.id))
      if(!list.length){setLoadedGarden(garden);setRecords({});return}
      if(!garden){
        const params=new URLSearchParams(window.location.search)
        let preferred:string|null=null
        try { preferred=localStorage.getItem('ortoLastUsedGardenId') } catch {}
        params.set('garden',list.find(g=>g.id===preferred && !g.archivedAt)?.id ?? list.find(g=>!g.archivedAt)?.id ?? list[0].id)
        window.history.replaceState(null,'','/app/quaderno?'+params)
        return
      }
      if(!list.some(g=>g.id===garden)){setError('Orto non disponibile.');return}
      if(shares.some(row=>row.id===garden)){setLoadedGarden(garden);setRecords({});return}
      const readOnly=!!list.find(g=>g.id===garden)?.archivedAt
      const [records,items,executionPlans,settings]=await Promise.all([
        readNotebookForDisplay(db,garden),
        readOnly ? [] : storage.getPhytoInventory(garden),
        readOnly ? [] : loadExecutionPlans(db,garden).catch(()=>null),
        readNotebookSettings(db,garden,true),
      ])
      if(current){setManualArea(settings.manual_area_enabled);setBbchEnabled(settings.bbch_enabled);setSlurryDryDefault(settings.default_slurry_dry);setPacControls({sra:settings.sra_control_enabled,eco:settings.eco_control_enabled});setNitrateControlEnabled(settings.nitrate_control_enabled);setHighlightFilters(settings.highlight_search_filters);setStockEnabled(settings.stock_management_enabled);setStockThreshold(settings.stock_residue_threshold);setShowSheets(settings.show_treatment_sheets);setCalendar({garden,start:settings.campaign_start});setLoadedGarden(garden);setRecords(records.rows);setMode(records.mode);setInventory(items);setPlans(executionPlans)}
    }
    load().catch(e=>{if(current)setError(registryError(e))})
    return ()=>{current=false}
  },[storage,isInitialized,garden,revision])
  const all=useMemo(()=>buildEntries(data??{},true),[data])
  const entries=useMemo(()=>all.filter(e=>!e.details.voided_at),[all])
  const voided=campaignView(all,year,parcel,period).filter(e=>e.details.voided_at)
  const filtered=useMemo(()=>campaignView(entries,year,parcel,period),[entries,year,parcel,period])
  const registered=useMemo(()=>operationEntries(data??{}),[data])
  const warnings=useMemo(()=>harvestWarnings([...entries,...registered.flatMap(e=>
    e.kind==='Raccolta'?[{...e,kind:'Raccolta' as const}]:[])],year,parcel,period),[entries,registered,year,parcel,period])
  const treatments=filtered.filter(e=>e.kind==='Trattamento')
  const issues=filtered.filter(e=>e.warnings.length)
  const reminders=useMemo(()=>data && plans && !archived
    ? registrationReminders(plans,data,garden,today,true) : [],[plans,data,garden,today,archived])
  const pending=remindersForCampaign(reminders,year,parcel,period)
  const issueCount=issues.length+warnings.length+pending.length
  const parcelAreas=new Map((data?.farm_parcels??[]).map(p=>[String(p.id),typeof p.area_ha==='number'?p.area_ha:undefined]))
  const parcels=new Map((data?.farm_parcels??[]).map(p=>[String(p.id),String(p.name)]))
  for (const entry of all) {
    if (entry.parcelId && !parcels.has(entry.parcelId)) parcels.set(entry.parcelId, entry.parcel)
    for (const unit of entry.productionUnits ?? []) if (!parcels.has(unit.id)) parcels.set(unit.id, unit.name)
  }
  const campaignOperations=registered.filter(row=>inCampaign(row.date,period)&&(!parcel||matchesNotebookParcel(row,parcel)))
  const retention=retentionReview(year,today)
  const review=reviewTreatments(treatments,campaignOperations)
  const {workCount}=review
  const ordered=(tab==='Operazioni'||tab==='Riepilogo') ? [
    ...filtered.map(entry=>({date:entry.date,entry,record:undefined})),
    ...campaignOperations.map(record=>({date:record.date,record,entry:undefined})),
  ].sort((a,b)=>b.date.localeCompare(a.date)) : []
  const timeline=tab==='Riepilogo'?ordered.slice(0,6):ordered
  const years=[...new Set([yearNow(),year,yearNow()-1,yearNow()+1,...reminders.map(e=>campaignYear(e.date,start)),...[...all,...registered].map(e=>campaignYear(e.date,start))])].sort((a,b)=>b-a)
  const selectedFarm=data?.farm_parcels?.find(item=>item.id===parcel)?.farm_id
  const farmQuery=new URLSearchParams({section:'farm',garden,returnTo:notebookHref(location)})
  if(typeof selectedFarm==='string')farmQuery.set('farm',selectedFarm)
  const activeKind=kinds[labels.findIndex(l=>l===tab)]
  const selectedOperation=operationMenu.find(item=>item.tab===tab)
  const creatingFertilization = tab === 'Concimazioni' && detail === 'nuova' && !archived
  const section=notebookSectionFor(tab)
  const isRegistry=['Operatori','Macchinari'].includes(tab) || (tab==='Magazzino' && detail!=='piantine' && !detail.startsWith('piantine:') && detail!=='sementi' && !detail.startsWith('sementi:') && !['carichi','scarichi','anno','campo'].includes(detail))
  if(delegated.includes(garden))return <div className="workspace space-y-4"><h1 className="text-2xl font-semibold">Quaderno di campagna</h1>
    <label>Orto <select className={control} value={garden} onChange={e=>navigate({garden:e.target.value,parcel:'',detail:''})}><GardenOptions gardens={gardens}/></select></label>
    <label>Campagna <input key={year} type="number" className={control} defaultValue={year} min={1900} max={2200}
      onBlur={e=>{const y=e.target.valueAsNumber;if(Number.isInteger(y)&&y>=1900&&y<=2200)navigate({year:y})}}/></label>
    {user&&<NotebookDelegations key={user.id} user={user.id} period={period}/>}
    <AssignedNotebook key={[garden,year,detail].join(':')} location={location}/></div>
  return <div data-highlight-filters={highlightFilters} className="workspace space-y-5">
    <header className="flex flex-wrap items-center justify-between gap-4">
      <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight"><BookOpen aria-hidden className="shrink-0 text-teal-800"/>Quaderno di campagna</h1>
      <div className="flex flex-wrap gap-2">
        {!!data && !!gardens.length && !basic && <>{!archived && tab==='Trattamenti' && <Link href={'/app/nutrition?tab=treatments&garden='+encodeURIComponent(garden)+'&returnTo='+returnTo} className={primary+' inline-flex items-center gap-1'}><Plus size={16}/>Trattamento</Link>}
        <Link href={'/app/export?dataset=campaign_notebook&garden_id='+encodeURIComponent(garden)+'&year='+year+'&returnTo='+returnTo} className={secondary+' inline-flex items-center gap-1'}><Download size={16}/>Esporta</Link></>}
        <Link href={'/docs/manual/47-quaderno-campagna'+(tab==='Piano di coltivazione'?'#piano-di-coltivazione':tab==='Monitoraggi'?'#monitoraggi':tab==='Magazzino'?'#magazzino':'')} className={secondary+' inline-flex items-center gap-1'}><BookOpen size={16} aria-hidden/>Guida</Link>
        <button className={secondary} aria-label="Aggiorna quaderno" onClick={refresh}><RefreshCw size={16}/></button>
      </div>
    </header>
    {user&&<NotebookDelegations key={[user.id,garden,period.from].join(':')} user={user.id} garden={data&&!archived?garden:undefined} period={period}/>}
    {isInitialized && storage.persistenceKind!=='cloud' ? <p>Accedi al tuo account cloud per usare il quaderno.</p> :
    error ? <p role="alert">{error} <button className={secondary} onClick={refresh}>Riprova</button> <Link className="underline" href="/app/quaderno">Scegli orto</Link></p> :
    !data ? <p role="status">Caricamento del quaderno…</p> :
    !gardens.length ? <Link className="underline" href="/app/settings?section=gardens">Crea il tuo primo orto</Link> :
    <>
      {archived && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-950">Orto archiviato · Puoi consultare lo storico ed esportare le registrazioni.</p>}
      <div data-notebook-filters className="grid grid-cols-[minmax(0,1fr)_105px] gap-3 text-sm font-medium sm:grid-cols-3">
        <label className="min-w-0">Orto<select className={control} value={garden} onChange={e=>{filter({garden:e.target.value,parcel:''})}}><GardenOptions gardens={gardens}/></select></label>
        {!isRegistry && <><label>Campagna{(tab==='Piano di coltivazione' || tab==='Magazzino' || tab==='Monitoraggi')?<input key={year} className={control} aria-label="Campagna" type="number" defaultValue={year} min="1900" max="2200"
          onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur()}} onBlur={e=>{
            const value=e.currentTarget.valueAsNumber
            if(Number.isInteger(value)&&value>=1900&&value<=2200&&value!==year)filter({year:value})
            else e.currentTarget.value=String(year)
          }}/> : <select className={control} value={year} onChange={e=>filter({year:Number(e.target.value)})}>{years.map(y=><option key={y} value={y}>{start==='01-01'?y:(y-1)+'/'+y}</option>)}</select>}</label>
        {tab!==directoryTab && (tab!=='Magazzino' || detail==='campo') && <label className="col-span-full min-w-0 sm:col-span-1">Appezzamento<select className={control} value={parcel} onChange={e=>filter({parcel:e.target.value})}><option value="">Tutti</option>{parcel && !parcels.has(parcel) && <option value={parcel}>Non disponibile</option>}{[...parcels].map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label>}</>}
      </div>
      {!isRegistry && start!=='01-01' && <p>Campagna {year-1}/{year} · {dateIt(period.from)} – {dateIt(period.to)}</p>}
      <div className="grid items-start gap-5 lg:grid-cols-[235px_minmax(0,1fr)]">
        <nav aria-label="Sezioni del quaderno" className="grid grid-cols-2 gap-1 rounded-2xl border border-[#dfe5dc] bg-white p-2 sm:grid-cols-3 lg:block">
          <Link className="col-span-full flex min-h-11 items-center gap-2 border-b px-3 text-sm font-medium lg:mb-2" aria-current={tab==='Riepilogo'?'page':undefined}
            href={notebookHref({...location,tab:'Riepilogo',detail:''})}><LayoutDashboard size={18}/>Riepilogo campagna</Link>
          {notebookMacroSections.map(({tab:t,label})=>{
            if (hidden(t)) return null
            const Icon=sectionIcons[t]
            return <div key={t} className={section===t && (t==='Azienda'||t==='Operazioni')?'col-span-full':''}><Link aria-current={section===t?'page':undefined}
              className={'flex min-h-12 w-full items-center gap-2 rounded-lg px-3 text-left text-sm font-semibold '+(section===t?'bg-emerald-50 text-emerald-900':'hover:bg-gray-50')}
              href={notebookHref({...location,tab:t,detail:''})}><Icon size={18}/>{label}{t==='Controlli' && issueCount>0 ? ' ('+issueCount+')':''}</Link>
              {t==='Azienda' && section===t && tab!=='Azienda' && <ul aria-label="Voci di Azienda" className="ml-4 border-l pl-2">
                {companySections.map(item=><li key={item.detail}><Link
                  href={notebookHref({...location,tab:directoryTab,detail:item.detail})}
                  aria-current={tab===directoryTab&&detail.split(':')[0]===item.detail?'page':undefined}
                  className={'block rounded px-2 py-2 text-sm '+(detail.split(':')[0]===item.detail?'bg-emerald-50 font-semibold':'hover:bg-gray-50')}
                >{item.title}</Link></li>)}
              </ul>}
              {t==='Operazioni' && section===t && <ul aria-label="Tipi di operazione" className="ml-4 border-l pl-2">
                {operationMenu.map(item=><li key={item.tab}><Link
                  href={notebookHref({...location,tab:item.tab,detail:''})}
                  aria-current={tab===item.tab?'page':undefined}
                  className={'block rounded px-2 py-2 text-sm '+(tab===item.tab?'bg-emerald-50 font-semibold':'hover:bg-gray-50')}
                >{item.label}</Link></li>)}
              </ul>}</div>
          })}
          <Link className="col-span-full flex min-h-11 items-center gap-2 rounded-lg px-3 text-sm font-semibold hover:bg-gray-50"
            aria-current={tab==='Impostazioni'?'page':undefined} href={notebookHref({...location,tab:'Impostazioni',detail:''})}>
            <Settings size={18}/>Impostazioni
          </Link>
        </nav>
        <div className="min-w-0 space-y-5">
      {tab!==section && <Link className="inline-block text-sm underline" href={notebookHref({...location,tab:section,detail:''})}>
        Torna a {section}
      </Link>}
      {legacy&&<p role="alert" className="rounded-xl bg-amber-50 p-4">{basic?'Registro trattamenti in modalità di consultazione. Puoi leggere le operazioni registrate. Per inserire o rettificare trattamenti ed esportare il Quaderno occorre aggiornare il database.':'Vista base. Lo storico esteso e i dati integrativi saranno disponibili dopo l’aggiornamento del database.'} <button className="underline" onClick={refresh}>Riprova</button></p>}
      {!archived && plans===null && <p role="alert" className="rounded-xl bg-amber-50 p-4 text-amber-950">
        Impossibile verificare i trattamenti in attesa di registrazione. <button className="underline" onClick={refresh}>Riprova</button>
      </p>}
      {data && !basic && !archived && stockEnabled && (tab==='Controlli'||tab==='Magazzino') &&
        <PhytoPending key={garden+revision} garden={garden} refresh={refresh}/>}
      {data && !basic && (tab==='Controlli'||tab==='Trattamenti') && (treatments.length>0||review.unlinked.length>0) &&
        <details className="rounded-xl border bg-white p-4 text-sm">
          <summary className="cursor-pointer font-semibold">Verifica registro · {review.pending.length} conversioni da controllare · {review.unlinked.length} attività da confrontare</summary>
          <p className="my-2">Orto e campagna selezionati · {Array.from(review.conversion,([label,n])=>label+' '+n).join(' · ')}</p>
          <p className="my-2">{retention.review
            ? 'Riesamina la conservazione con il responsabile. Verifica gli altri obblighi e le controversie prima di decidere su registro, documenti e copie di sicurezza.'
            : 'Conserva il registro dei trattamenti almeno fino al '+dateIt(retention.through)+' per gli interventi del '+year+'.'} Nessuna cancellazione automatica.</p>
          <p>Verifica i registri cartacei anche fuori dall’app. Per gli utilizzi del 2026 la conversione è prevista entro il 31 dicembre 2026. Controlla separatamente l’annotazione e la raccolta.</p>
          <ul>{review.pending.map(({entry,status,deadline})=><li key={entry.sourceId}>
            <Link className="block py-2 underline" href={notebookHref({...location,tab:'Trattamenti',detail:entryKey(entry)})}
              onClick={()=>setSearch('')}>{dateIt(entry.date)} · {entry.title} · {status}{deadline?' · termine '+dateIt(deadline):''}</Link>
          </li>)}</ul>
          {!!review.unlinked.length && <p className="mt-2">Verifica se queste operazioni hanno richiesto un fitosanitario. Se sì, seleziona l’operazione nei dati integrativi della riga del registro. Non duplicare il trattamento.</p>}
          <ul>{review.unlinked.map(op=><li key={op.sourceId} className="my-2 break-all">{dateIt(op.date)} · {op.title} · {op.details.product_name} · <code>{op.sourceId}</code></li>)}</ul>
        </details>}
      {pending.length>0 && ['Controlli','Riepilogo','Trattamenti'].includes(tab) &&
        <section aria-label="Promemoria di registrazione" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-amber-950">
          <h2 className="font-semibold">Registrazioni da controllare ({pending.length})</h2>
          <p className="mt-1 text-sm">Questi lavori non hanno una registrazione collegata. Controlla se li hai già registrati a mano. Le scadenze sono indicative.</p>
          <ul className="mt-2 divide-y divide-amber-200">
            {(tab==='Riepilogo'?pending.slice(0,3):pending).map(item=><li key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
              <div className="min-w-0 break-words">
                <strong>{item.product}</strong> · {item.status==='verify'?'Avviato':'Eseguito'} il {dateIt(item.date)}
                {item.parcelIds.map(id=>parcels.get(id)).filter(Boolean).map(name=>' · '+name).join('')}
                <p className={item.status==='late'?'font-medium text-red-800':''}>{item.message}</p>
              </div>
              <Link className="inline-flex min-h-11 items-center font-semibold underline" aria-label={'Apri nel planner '+item.product}
                href={'/app/nutrition?tab=treatments&garden='+encodeURIComponent(garden)+'&plan='+encodeURIComponent(item.id)+'&returnTo='+returnTo}>Apri nel planner</Link>
            </li>)}
          </ul>
          {tab==='Riepilogo' && pending.length>3 && <button className="min-h-11 text-sm font-semibold underline" onClick={()=>setTab('Controlli')}>Vedi tutti i promemoria</button>}
        </section>}

      {tab==='Riepilogo' && <section>
        <h2 className="mb-3 text-lg font-semibold">{filtered.length-treatments.length+workCount+campaignOperations.length} operazioni nella campagna {year}</h2>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{kinds.map((kind,i)=><button className="rounded-xl border border-gray-200 bg-white p-3 text-left hover:border-teal-600" key={kind} onClick={()=>setTab(labels[i])}>
          <span className="block text-sm text-gray-600">{labels[i]}</span><strong className="text-2xl tabular-nums">{kind==='Trattamento'?workCount:filtered.filter(e=>e.kind===kind).length+campaignOperations.filter(e=>e.kind===kind).length}</strong>
        </button>)}
        <button className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-left text-amber-950" onClick={()=>setTab('Controlli')}><span className="block text-sm">Da verificare</span><strong className="text-2xl">{issueCount}</strong></button></div>
      </section>}
      <section className="rounded-xl border border-gray-200 bg-white p-4 sm:p-6">
        {tab==='Impostazioni' ? <NotebookSettingsPanel onManualArea={setManualArea} onBbch={setBbchEnabled} onSlurryDryDefault={setSlurryDryDefault} onPacControls={setPacControls} onNitrateControl={setNitrateControlEnabled} onHighlightFilters={setHighlightFilters} onStockEnabled={setStockEnabled} onStockThreshold={setStockThreshold} onSheets={setShowSheets} onCalendar={start=>setCalendar({garden,start})} key={garden} garden={garden} gardenName={gardens.find(item=>item.id===garden)?.name??garden} readOnly={archived}/> :
          tab==='Azienda' ? <NotebookCompany location={location}/> :
          tab==='Rintracciabilità'&&detail==='partite' ? <ProductionDispatches campaignStart={start} key={[garden,year,parcel].join(':')}
            location={location} today={today} readOnly={archived} plots={(data.farm_parcels??[]).map(row=>({
              id:String(row.id),name:String(row.name),field_row_id:typeof row.field_row_id==='string'?row.field_row_id:null,
              zone_id:typeof row.zone_id==='string'?row.zone_id:null,
            }))}/> :
          tab==='Elaborazioni'&&detail==='regione' ? <>
            <Link className="text-sm underline" href={notebookHref({...location,detail:''})}>Torna a Elaborazioni</Link>
            <NotebookRegionalExports key={[garden,period.from,parcel].join(':')} garden={garden} period={period} parcel={parcel}/>
          </> :
          tab==='Elaborazioni'&&detail==='importa-piano' ? <>
            <Link className="text-sm underline" href={notebookHref({...location,detail:''})}>Torna a Elaborazioni</Link>
            <NotebookCropPlanImport key={garden} garden={garden} readOnly={archived}
              plots={(data.farm_parcels??[]).map(row=>({id:String(row.id),name:String(row.name)}))}/>
          </> :
          tab==='Elaborazioni'&&detail==='costi' ? <>
            <Link className="text-sm underline" href={notebookHref({...location,detail:''})}>Torna a Elaborazioni</Link>
            <NotebookCropCosts garden={garden} readOnly={archived} key={[garden,year,parcel].join(':')} year={year} parcel={parcel} period={period} entries={[...entries,...registered]} inventory={inventory}/>
          </> :
          tab==='Elaborazioni'&&detail==='statistiche' ? <>
            <Link className="text-sm underline" href={notebookHref({...location,detail:''})}>Torna a Elaborazioni</Link>
      <SeasonMemory garden={garden} year={year} parcel={parcel}/>
            <NotebookStatistics period={period} key={[garden,period.from,parcel,revision].join(':')} garden={garden} year={year} parcel={parcel}
              plots={data.farm_parcels??[]} entries={entries} legacy={legacy}/>
          </> :
          tab==='Rintracciabilità'||tab==='Stampe'||tab==='Elaborazioni' ? <NotebookReports period={period} location={location} basic={basic} archived={archived}/> :
          tab==='Monitoraggi' ? <NotebookMonitoring key={[garden,year,parcel,detail,revision].join(':')} location={location} today={today} readOnly={archived}
          fields={(data.farm_parcels??[]).map(p=>({id:String(p.id),name:String(p.name),hectares:typeof p.area_ha==='number'?p.area_ha:undefined,zone:typeof p.zone_id==='string'?p.zone_id:undefined}))}/> :
          tab==='Piano di coltivazione' ? <CultivationPlan period={period} key={[garden,year,parcel,detail,revision,start].join(':')} location={location} data={data} entries={filtered} cycleEntries={all} readOnly={archived} farmHref={'/app/settings?'+farmQuery}/> : tab===directoryTab ? <NotebookDirectory gardens={gardens} garden={garden} parcel={parcel} year={year} readOnly={archived} detail={detail}>
          {legacy?<p>Il fascicolo richiede l’aggiornamento del database.</p>:<NotebookDossier key={garden+year+detail} garden={garden} year={year} entries={all}
            parcels={parcels} readOnly={archived} allCampaigns initialDocument={detail.split(':')[1]}/>}
        </NotebookDirectory> : tab==='Appezzamenti e colture' ? <>
          {!archived && <Link className="font-medium text-teal-800 underline" href={'/app/settings?'+farmQuery}>Gestisci aziende e appezzamenti</Link>}
          {[...parcels].filter(([id])=>!parcel||parcel===id).map(([id,name])=>{
            const ops=filtered.filter(e=>matchesNotebookParcel(e,id))
            return <div key={id} className="border-b py-4"><Link className="font-semibold underline" href={notebookHref({garden,year,tab:directoryTab,detail:'farm_parcels:'+id})}>{name}</Link> · {ops.length} operazioni<p className="text-sm">{[...new Set(ops.map(e=>e.crop).filter(Boolean))].join(', ') || 'Nessuna coltura registrata'}</p></div>
          })}
        </> : tab==='Operatori'||tab==='Macchinari' ? <FarmResources key={tab} garden={garden} year={year} kind={tab==='Operatori'?'farm_operators':'farm_equipment'}/> :
        tab==='Magazzino' ? <NotebookStock period={period} enabled={stockEnabled} threshold={stockThreshold} gardenName={gardens.find(g=>g.id===garden)?.name || garden} key={[garden,detail,year,parcel,revision].join(':')} location={location} items={inventory} entries={campaignView(entries,year,detail==='campo'?parcel:'',period)} today={today}
          onSaved={(detail,date)=>{navigate({detail,year:campaignYear(date,start)});refresh()}}/> :
        tab==='Controlli' ? <>
          {!legacy&&<NotebookDossier entries={all} key={garden+year} garden={garden} year={year} parcels={parcels} readOnly={archived}/>}
          <NotebookGraphicAreaControl key={'graphic:'+garden+':'+parcel+':'+revision} garden={garden} parcel={parcel}/>
          {pacControls.sra || pacControls.eco ? <NotebookPacControl enabled={pacControls} key={'pac:'+garden+':'+revision} garden={garden} year={year} period={period} parcel={parcel}
            parcels={parcels} events={[...filtered,...campaignOperations]}/> :
            <p className="mb-4 text-sm">Controlli PAC disattivati per questo orto.</p>}
          {nitrateControlEnabled ? <NotebookNitrateControl entries={filtered} parcel={parcel} logs={data?.fertilizer_application_logs}/> :
            <p className="mb-4 text-sm">Controllo nitrati disattivato per questo orto.</p>}
          {data&&!delegated.includes(garden)&&<NotebookTechnicalReview key={[garden,period.from,parcel,revision,nitrateControlEnabled].join(':')} garden={garden} entries={entries} period={period} parcel={parcel} logs={data.fertilizer_application_logs} nitrates={nitrateControlEnabled}/>}
          {!archived&&!delegated.includes(garden)&&<NotebookRain parcel={parcel} key={garden+today+parcel} garden={garden} today={today}/>}
          {!archived&&<NotebookAdvanced ecoEnabled={pacControls.eco} entries={filtered} parcel={parcel} key={'advanced:'+garden+':'+year+parcel+revision+pacControls.eco} garden={garden} year={year}/>}
          <NotebookRegisterChecks key={'controlli:'+garden+':'+period.from} garden={garden} year={year} period={period}/>
          {!archived&&<NotebookBrowserRecovery stockEnabled={stockEnabled} garden={garden}/>}
          {!legacy&&!archived&&<NotebookImport key={garden} garden={garden} today={today} refresh={refresh}/>}
          <details className="mb-4 rounded-xl border p-4 text-sm">
            <summary className="cursor-pointer font-semibold">Dati disponibili per il CAA</summary>
            <p className="my-2">Operazioni nei filtri correnti, raggruppate secondo le sezioni storiche AGEA. Verifica le corrispondenze con il CAA. Nessun invio al SIAN.</p>
            <dl>{sectionInventory(filtered).map(([name,value])=><div key={name} className="flex justify-between gap-3 border-t py-2"><dt>{name}</dt><dd>{value??'Da censire'}</dd></div>)}</dl>
          </details>
          <h2 className="font-semibold">Intervalli di carenza da verificare</h2>
          <p className="my-2 text-sm text-gray-600">Verifica coltura e intervallo in etichetta. Sono incluse anche le voci senza campo da confrontare.</p>
          {!warnings.length && <p className="text-sm">Nessuna sovrapposizione rilevata nei dati confrontabili.</p>}
          {warnings.map(({harvest,treatment,days,interval,unlocated,conflicting})=><div className="my-2 rounded-lg bg-amber-50 p-3 text-sm" key={harvest.sourceTable+harvest.sourceId+treatment.sourceId}>
            <strong>{conflicting?'Da confrontare · la stessa fila risulta in campi diversi. Verifica entrambe le registrazioni.'
              :unlocated?'Da confrontare · verifica il campo e la fila della raccolta e del trattamento.':'Possibile sovrapposizione.'}</strong>
            <p>{harvest.crop} · {dateIt(harvest.date)} · {days} {days===1?'giorno':'giorni'} dal trattamento con {treatment.title} del {dateIt(treatment.date)}.
              {interval===null?' Intervallo da verificare in etichetta.':' Intervallo registrato di '+interval+(interval===1?' giorno.':' giorni.')}
              {unlocated?' La posizione comune non è accertata.':' Verifica coltura, ciclo e vincoli di successione.'}</p>
            <Link className="mr-4 underline" href={notebookHref({garden,year,...(harvest.sourceTable==='notebook_operation_records'
              ? {tab:'Raccolte' as const,detail:'operation:'+harvest.sourceId} : {tab:'Operazioni' as const,detail:entryKey(harvest)})})}>Apri raccolta</Link>
            <Link className="underline" href={notebookHref({garden,year:campaignYear(treatment.date,start),tab:'Trattamenti',detail:entryKey(treatment)})}>Apri trattamento</Link>
          </div>)}
          <h2 className="mt-6 font-semibold">Registrazioni da verificare ({issues.length})</h2><Events farmParcels={data?.farm_parcels} operations={registered} manualArea={manualArea} bbchEnabled={bbchEnabled} stockEnabled={stockEnabled} showSheets={showSheets} year={year} garden={garden} extended={!legacy} readOnly={archived||basic} detail={detail} onDetail={onDetail} refresh={refresh} entries={issues}/>
        </> : <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold">{selectedOperation?.label ?? (tab==='Riepilogo'?'Ultime operazioni':section)}</h2>
            {section==='Operazioni' ? <select aria-label="Tipo di operazione" className="min-h-11 max-w-full rounded-lg border px-3 text-sm lg:hidden" value={tab} onChange={e=>setTab(e.target.value as NotebookTab)}>
              <option value="Operazioni">Tutte le operazioni</option>{operationMenu.map(item=><option key={item.tab} value={item.tab}>{item.label}</option>)}
            </select> : <button className="min-h-11 text-sm font-semibold text-emerald-800" onClick={()=>setTab('Operazioni')}>Vedi tutte</button>}
          </div>
          {tab==='Trattamenti' && <div className="my-3 space-y-2">
            <label className="block text-sm">Cerca nel registro per nome, sostanza, numero, lotto, campo, categoria, operatore o avversità
              <input type="search" className={control} value={search} onChange={event=>setSearch(event.target.value)} />
            </label>
            <p className="text-sm" role="status">{treatments.filter(e=>matchesTreatment(e,search)).length} righe su {treatments.length} · {workCount} interventi nella selezione · campagna {year} · {parcel?parcels.get(parcel):'tutti i campi'}</p>
            {(search||parcel) && <button className="underline" onClick={()=>{setSearch('');filter({parcel:''})}}>Azzera ricerca e campo</button>}
          </div>}
          {tab==='Trattamenti' && !archived && !basic && (
            <Link className={primary+' my-3 inline-flex items-center gap-1'} href={'/app/nutrition?tab=treatments&action=new-phyto&garden='+encodeURIComponent(garden)+'&returnTo='+returnTo}>
              <Plus size={16} aria-hidden/>Nuova operazione
            </Link>
          )}
          {selectedOperation && notebookOperationForms[tab] && <PersistentOperation manualArea={manualArea} bbchEnabled={bbchEnabled} onSaved={refresh}
            key={[garden,period.from,parcel,tab].join(':')} garden={garden} period={period} parcel={parcel} operation={tab} selectedId={detail.startsWith('operation:')?detail.slice(10):undefined}
            today={today} readOnly={archived || basic} plots={[...parcels].map(([id,name])=>({id,name,hectares:parcelAreas.get(id)}))}/>}
          {detail.startsWith('operation:')&&registered.filter(op=>op.sourceId===detail.slice(10)&&op.title===tab).map(op=>
            <RecordDocuments key={op.sourceId} garden={garden} year={year} readOnly={archived||basic}
              target={activityTarget({id:op.sourceId,operation:op.title,occurred_on:op.date})}/>)}
          {(tab==='Operazioni'||tab==='Riepilogo')&&timeline.map(item=>item.record
            ? <p key={item.record.sourceId} className="border-b py-3"><Link className="underline" href={notebookHref({...location,
                tab:operationMenu.find(option=>option.tab===item.record.title)?.tab,detail:'operation:'+item.record.sourceId})}>
                {dateIt(item.date)} · {item.record.kind} · {item.record.parcel} {item.record.details.notes}{bbchCode(item.record.details.bbch_stage) && ' · BBCH '+bbchCode(item.record.details.bbch_stage)}</Link></p>
            : <Events farmParcels={data?.farm_parcels} operations={registered} manualArea={manualArea} bbchEnabled={bbchEnabled} stockEnabled={stockEnabled} showSheets={showSheets} key={entryKey(item.entry)} year={year} garden={garden} extended={!legacy} readOnly={archived||basic}
                detail={detail} onDetail={onDetail} refresh={refresh} entries={[item.entry]}/>)}
          {tab === 'Concimazioni' && !creatingFertilization && !archived &&
            <Link href={notebookHref({...location, detail: 'nuova'})} className={primary+' my-3 inline-flex items-center gap-1'}>
              <Plus size={16} aria-hidden/>Nuova operazione
            </Link>}
          {creatingFertilization ? <FertilizationForm manualArea={manualArea} bbchEnabled={bbchEnabled} slurryDryDefault={slurryDryDefault} stockEnabled={stockEnabled} key={garden} garden={garden} today={today}
            onCancel={() => navigate({detail: ''})}
            onSaved={(date, id) => {
              navigate({year: campaignYear(date,start), parcel: '', detail: entryKey({sourceTable: 'fertilizer_application_logs', sourceId: id, kind: 'Concimazione'})}, true)
              refresh()
            }}/> : (selectedOperation && !activeKind) || timeline.length>0 ? null : <Events farmParcels={data?.farm_parcels} operations={registered} manualArea={manualArea} bbchEnabled={bbchEnabled} stockEnabled={stockEnabled} showSheets={showSheets} year={year} garden={garden} extended={!legacy} readOnly={archived||basic} detail={detail} onDetail={onDetail} refresh={refresh} entries={(activeKind ? filtered.filter(e=>e.kind===activeKind && (tab!=='Trattamenti'||matchesTreatment(e,search))) : tab==='Riepilogo' ? filtered.slice(-6) : filtered).slice().reverse()}/>}
          {tab==='Trattamenti' && !!voided.length && <details className="mt-4"><summary className="cursor-pointer">Annullati ({voided.length})</summary><Events farmParcels={data?.farm_parcels} operations={registered} manualArea={manualArea} bbchEnabled={bbchEnabled} stockEnabled={stockEnabled} showSheets={showSheets} year={year} garden={garden} extended={!legacy} readOnly={archived||basic} detail={detail} onDetail={onDetail} refresh={refresh} entries={voided.filter(e=>matchesTreatment(e,search))}/></details>}
        </>}
      </section>
        </div>
      </div>
    </>}
  </div>
}
