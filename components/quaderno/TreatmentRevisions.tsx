'use client'

import { PhytoReview } from './PhytoReview'
import { useStorage } from '@/packages/core/hooks/useStorage'
import { refreshTreatmentShares } from '@/services/refreshTreatmentShares'
import { totalApplied } from '@/services/notebookChecks'
import { useState } from 'react'
import { getSupabaseClient } from '@/config/supabase'
import { treatmentWaterModes } from '@/services/treatmentWater'
import { treatmentRevisions } from '@/services/treatmentRegistryService'
import type { NotebookEntry, NotebookRow } from '@/services/campaignNotebookService'
import { IDENTIFICATION_METHODS, SEED_UNITS, SURFACE_TYPES, USE_TYPES } from '@/services/qdcaCompliance'
import { control, primary, secondary } from './FarmProfileForm'

const fields = [
  ['reason','Categoria o finalità','select'],['operator_name','Esecutore'],['mixture_liters','Volume effettivo della miscela (L)','number'],
  ['treatment_date','Data','date'],['application_time','Ora','time'],['crop_name','Coltura'],
  ['eppo_code','EPPO'],['bbch_stage','BBCH','number'],['product_name','Prodotto'],
  ['active_ingredient','Principio attivo'],['registration_number','N. autorizzazione'],
  ['product_lot_code','Lotto'],['target_pest','Avversità'],['dosage','Dose','number'],
  ['dosage_unit','Unità'],['area_treated','Superficie (m²)','number'],['method','Metodo'],
  ['water_application_mode','Volume d’acqua impiegato','select'],['water_volume_hl_per_ha','Volume per ettaro (hL/ha)','number'],
  ['total_water_hl','Totale acqua utilizzata (hL)','number'],
  ['pre_harvest_interval_days','Carenza in giorni','number'],['notes','Note'],
  ['area_identification_method','Identificazione area','select'],['surface_type','Tipo di superficie','select'],
  ['use_type','Tipo di utilizzo','select'],['structure_ref','N. deposito/serra'],
  ['structure_volume_m3','Volume struttura (m³)','number'],['structure_surface_m2','Superficie struttura (m²)','number'],
  ['seed_quantity','Sementi trattate','number'],['seed_quantity_unit','Unità sementi','select'],['seed_lot_code','Lotto sementi']
]
const options:Record<string,Record<string,string>>={reason:{weed_control:'Controllo infestanti',growth_regulation:'Regolazione crescita',pest_control:'Controllo parassiti',disease_control:'Controllo malattie',preventive:'Preventivo',curative:'Curativo',nutrient:'Nutrizione'},water_application_mode:treatmentWaterModes,area_identification_method:IDENTIFICATION_METHODS,surface_type:SURFACE_TYPES,use_type:USE_TYPES,seed_quantity_unit:SEED_UNITS}
type Revision = {revision:number; changed_at:string; reason:string; before:NotebookRow; after:NotebookRow}
const labels = new Map(fields.map(([k,label])=>[k,label]))
labels.set('void_reason','Annullamento')
labels.set('outcome_notes','Esito')
labels.set('effectiveness_score','Efficacia')

function historyValue(key: string, value: unknown) {
  return typeof value === 'string' && options[key] && Object.hasOwn(options[key], value)
    ? options[key][value] : String(value ?? '—')
}

export function TreatmentRevisions({entry,refresh,readOnly,bbchEnabled,manualArea}:{manualArea:boolean;bbchEnabled:boolean;readOnly?:boolean;entry:NotebookEntry;refresh:()=>void}) {
  const {storageProvider}=useStorage()
  const [mode,setMode]=useState<'edit'|'void'|'history'>()
  const [history,setHistory]=useState<Revision[]>([])
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  const editableFields=fields.filter(([key])=>(bbchEnabled || key!=='bbch_stage') && (manualArea || key!=='area_treated'))
  const row=entry.details
  const total=totalApplied(row)
  const suspended=Array.isArray(row.register_warnings) && row.register_warnings.includes('Scarico sospeso. Verifica unità, superficie o volume miscela')
  async function confirmDebit(){
    if(busy||readOnly||!total)return
    setBusy(true);setError('')
    try{
      const db=getSupabaseClient()
      if(!db)throw Error()
      const {error}=await db.rpc('confirm_notebook_mixture',{p_id:entry.sourceId,p_revision:row.revision_no,
        p_reason:'Conferma scarico dopo integrazione del volume'})
      if(error)throw error
      refresh()
    }catch{setError('Scarico non confermato. Ricarica e verifica disponibilità, lotto, unità e data di acquisto.')}
    finally{setBusy(false)}
  }
  async function view() {
    setError(''); setBusy(true)
    try {
      const db=getSupabaseClient()
      if(!db) throw Error()
      const {data,error}=await db.from('treatment_register_revisions').select('revision,changed_at,reason,before,after')
        .eq('treatment_id',entry.sourceId).order('revision',{ascending:false})
      if(error) throw error
      setHistory(data??[]);setMode('history')
    } catch {setError('Storico non disponibile. Riprova.')} finally {setBusy(false)}
  }
  const [shareStatus,setShareStatus]=useState('')
  async function recalculate() {
    setBusy(true)
    setError('')
    setShareStatus('')
    try {
      if (!storageProvider) throw Error()
      const ids=await refreshTreatmentShares(storageProvider,entry.sourceId)
      setShareStatus(ids.length===1 ? 'Quote aggiornate per una pianta.' : ids.length ? 'Quote aggiornate per '+ids.length+' piante.' :
        'Nessun destinatario storico. Nessuna quota creata.')
    } catch {
      setShareStatus('Quote non aggiornate. Controlla dose e posizione delle piante. I dati precedenti sono conservati.')
    } finally {setBusy(false)}
  }
  async function save(form: FormData) {
    setShareStatus('')
    setError('');setBusy(true)
    try {
      const db=getSupabaseClient()
      if(!db) throw Error()
      const service=treatmentRevisions(db,Number(row.revision_no ?? 0))
      const reason=String(form.get('reason')??'')
      if(mode==='void') await service.voidTreatment(entry.sourceId,reason)
      else {
        const patch:Record<string,string|number|null>={}
        for(const [key,,type] of editableFields) {
          const value=String(form.get(key==='reason'?'category':key)??'').trim()
          if(value===String(row[key]??'') || (type==='time' && value+':00'===row[key])) continue
          patch[key]=!value?null:type==='number'?Number(value):key==='eppo_code'?value.toUpperCase():value
        }
        await service.amendTreatment(entry.sourceId,patch,reason)
        try {
          if (!storageProvider) throw Error()
          await refreshTreatmentShares(storageProvider,entry.sourceId)
        } catch {
          setError('Rettifica salvata. Quote individuali non aggiornate. Verifica destinatari, posizione e dose prima di ricalcolare.')
        }
      }
      setMode(undefined);refresh()
    } catch(e) {setError(e instanceof Error && e.message ? e.message : 'Salvataggio non riuscito. Ricarica il quaderno e riprova.')}
    finally {setBusy(false)}
  }
  return <div className="mt-4 space-y-3 text-sm">
    {!readOnly && (!!row.phyto_job || (Number(row.revision_no)>0 && Number(row.inventory_used)>0)) &&
      <PhytoReview key={entry.sourceId+'/'+row.revision_no} id={entry.sourceId} refresh={refresh}/>}
    <div className="flex flex-wrap gap-2">
      {!readOnly && !row.voided_at && <button type="button" disabled={busy} className={secondary}
        onClick={recalculate}>Ricalcola quote esistenti</button>}
      <button disabled={busy} className={secondary} onClick={view}>Storico ({String(row.revision_no??0)})</button>
      {!readOnly && !row.voided_at && <><button disabled={busy} className={secondary} onClick={()=>{setMode('edit');setError('')}}>Rettifica</button>
      <button disabled={busy} className={secondary} onClick={()=>{setMode('void');setError('')}}>Annulla registrazione</button></>}
    </div>
    {!readOnly && !row.voided_at && suspended && row.inventory_used==null && total &&
      (row.dosage_unit==='ml_per_liter'||row.dosage_unit==='g_per_liter') &&
      <button type="button" className={secondary} disabled={busy} onClick={confirmDebit}>
        Conferma scarico di {total.value} {total.unit} dal lotto {String(row.product_lot_code||'registrato')}
      </button>}
    {mode==='history' && <ol>{!history.length && <li>Nessuna rettifica.</li>}{history.map(h=><li className="break-words border-t py-2" key={h.revision}>
      <strong>Rev. {h.revision} · {new Date(h.changed_at).toLocaleString('it-IT')}</strong> · {h.reason}
      {[...labels].map(([key,title])=>(h.before[key]??null)!==(h.after[key]??null) && <p key={key}>{title} · {historyValue(key,h.before[key])} → {historyValue(key,h.after[key])}</p>)}
    </li>)}</ol>}
    {!readOnly && (mode==='edit'||mode==='void') && <form key={mode} onSubmit={e=>{e.preventDefault();void save(new FormData(e.currentTarget))}} className="space-y-3 rounded-lg border p-4">
      {mode==='edit' && <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{editableFields.map(([key,label,type])=>
        <label key={key} className="min-w-0">{label}{type==='select'
          ? <select className={control} name={key==='reason'?'category':key} defaultValue={String(row[key]??'')}><option value="">Non indicato</option>
              {row[key] != null && row[key] !== '' && !Object.hasOwn(options[key], String(row[key])) && <option value={String(row[key])}>{String(row[key])}</option>}
              {Object.entries(options[key]).map(([code,name])=><option key={code} value={code}>{name}</option>)}</select>
          : <input className={control} name={key} pattern={key==='eppo_code'?'[a-zA-Z0-9]{5}':undefined} type={type||'text'} min={key==='water_volume_hl_per_ha' || key==='total_water_hl' ? 0 : undefined} step={type==='time'?1:type==='number'?'any':undefined} defaultValue={String(row[key]??'')}/>}</label>)}</div>}
      <p className="text-amber-900">{mode==='void'?'La registrazione resterà nello storico e sarà esclusa dai conteggi. ':''}Lo scarico di magazzino originale resta invariato. Verifica le giacenze dopo la modifica.</p>
      <label className="block">Motivo obbligatorio<input name="reason" className={control} required maxLength={1000}/></label>
      <div className="flex flex-wrap gap-2"><button disabled={busy} className={primary}>{mode==='edit'?'Salva rettifica':'Conferma annullamento'}</button>
      <button type="button" disabled={busy} className={secondary} onClick={()=>{setMode(undefined);setError('')}}>Chiudi</button></div>
    </form>}
    {shareStatus && <p role="status">{shareStatus}</p>}
    {error && <p role="alert" className="text-red-800">{error}</p>}
  </div>
}
