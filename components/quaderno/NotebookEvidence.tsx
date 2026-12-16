'use client'

import { useRef, useState } from 'react'
import { getSupabaseClient } from '@/config/supabase'
import { detailOf, totalApplied } from '@/services/notebookChecks'
import type { NotebookEntry, NotebookData } from '@/services/campaignNotebookService'
import type { ElaborationEntry } from '@/services/notebookOperationEntries'
import { isSpecialOperation } from '@/services/notebookReview'
import { control, primary } from './FarmProfileForm'

import { roleReminders } from '@/services/notebookChecks'

type Field=[string,string,('number'|'date'|string[])?]
const actors:Field[]=[['executor','Esecutore'],['compiler','Compilatore'],['client','Committente'],['signing','Riferimento alla scheda o firma']]
const totals:Field[]=[['declaredTotal','Totale dichiarato','number'],['totalUnit','Unità del totale',['kg','L']]]
function fieldsFor(e:NotebookEntry):Field[]{
  if(e.kind==='Concimazione'){
    const reviews:Field[]=[]
    for(const {movementId:id,name} of e.fertilization?.products??[{movementId:e.sourceId,name:e.title}]){
      const label=name+' · '+id.slice(0,8)
      reviews.push(['nClass_'+id,'Controllo reflui · '+label,['Refluo','Escluso','Da classificare']],
        ['nOrigin_'+id,'Origine del materiale · '+label],['nSource_'+id,'Fonte della verifica · '+label],
        ['nDate_'+id,'Data della verifica · '+label,'date'])
    }
    return [
    ['fertilizerKind','Tipo di concime'],['phosphorus','Titolo di fosforo (%)','number'],['basis','Base dichiarata',['P','P2O5']],
    ['nitrogen','Azoto (%)','number'],['potassium','Potassio (%)','number'],...reviews,...totals,...actors]
  }
  if(e.kind==='Raccolta' && e.sourceTable==='harvest_logs' && !e.details.field_row_id && !e.details.zone_id &&
    (!e.parcelId || detailOf(e.details).harvestParcel))return [['harvestParcel','Campo della raccolta'],...actors]
  if(e.kind==='Irrigazione') return [
    ['waterArea','Superficie irrigata (m²)','number'],['waterSource','Fonte idrica'],['permit','Concessione ed ente'],
    ['permitExpiry','Scadenza concessione','date'],['fertilizerId','ID concimazione collegata'],...actors]
  if(e.kind!=='Trattamento') return [...actors]
  const fields:Field[]=[
    ['workCode','Codice intervento comune ai prodotti dello stesso lavoro'],
    ['operationRef','Concia, magazzino o derrata dello stesso giorno'],
    ['recordRole','Compilazione',['Titolare','Utilizzatore','Delegato','Terzista con modulo','Terzista con controfirma','CAA','Cooperativa']],
    ['holder','Titolare'],['buyer','Acquirente'],
    ['copyStatus','Consegna al committente dichiarata',['Da consegnare','Accesso fornito','Copia consegnata']],
    ['copyDate','Data di consegna o accesso','date'],['copyVersion','Versione consegnata'],
    ['copyReceipt','Riferimento alla ricevuta o alla prova di accesso'],
    ['stockReview','Verifica giacenza · non modifica il saldo',['Da verificare','Consumo confermato','Movimento compensativo documentato']],
    ['medium','Supporto iniziale',['carta','digitale','ignoto']],['firstNote','Prima annotazione','date'],
    ['converted','Conversione digitale','date'],['reference','Riferimento area e campagna'],['labelVersion','Etichetta e versione']]
  if(e.details.area_identification_method==='gps') fields.push(['latitude','Latitudine','number'],['longitude','Longitudine','number'])
  if((e.details.use_type||'superfici')==='superfici') fields.push(['cropHa','Coltura (ha)','number'],['fraction','Porzione trattata'])
  if((e.details.use_type||'superfici')==='superfici' && e.productionUnits && e.productionUnits.length>1){
    for(const unit of e.productionUnits) fields.push(['sqm_'+unit.id,'Quota trattata (m²) · '+unit.name+' · '+unit.id.slice(0,8),'number'])
  }
  return [...fields,...totals,...actors,['equipmentCheck','Scadenza controllo funzionale','date'],
    ['adjusted','Regolazione macchina','date'],['sprayVolume','Volume di irrorazione (L/ha)','number']]
}

type Version={seq:number;recorded_at:string;reason:string|null;operation:string;payload:Record<string,unknown>}
export function NotebookEvidence({farmParcels,entry:e,operations,readOnly,refresh}:{farmParcels?:NotebookData['farm_parcels'];entry:NotebookEntry;operations:ElaborationEntry[];readOnly:boolean;refresh:()=>void}) {
  const [role,setRole]=useState(detailOf(e.details).recordRole??'')
  const [versions,setVersions]=useState<Version[]>([])
  const [message,setMessage]=useState('')
  const [busy,setBusy]=useState(false)
  const attempt=useRef({key:'',id:''})
  const details=detailOf(e.details), fields=fieldsFor(e), total=totalApplied(e.details)
  if(e.kind!=='Trattamento' || (e.details.use_type||'superfici')==='superfici'){
    if(!fields.some(([key])=>key==='fraction'))fields.push(['fraction','Porzione interessata'])
    fields.push(['bufferAreaSqm','Buffer zone esclusa (m²)','number'])
  }
  const candidates=operations.filter(op=>op.date===e.date && isSpecialOperation(op) &&
    (op.title!=='Concia sementi'||e.details.use_type==='sementi'))
  const garden=e.details.garden_id
  if(!garden || !e.details.book_context) return null
  const load=async()=>{
    const db=getSupabaseClient()
    if(!db) return
    const {data,error}=await db.from('notebook_history').select('seq,recorded_at,operation,reason,payload')
      .eq('garden_id',garden).eq('source_table',e.sourceTable).eq('source_id',e.sourceId)
      .order('seq',{ascending:false}).range(versions.length,versions.length+49)
    if(error) setMessage('Storico non disponibile.')
    else if(!data?.length) setMessage('Fine dello storico disponibile.')
    else setVersions(v=>[...v,...data])
  }
  return <div className="my-3 space-y-3 text-sm">
    {total && <strong>Totale calcolato · {total.value} {total.unit}</strong>}
    <details className="rounded-xl border border-emerald-100 p-3" open={!!e.details.book_recheck||undefined}>
      <summary className="cursor-pointer font-semibold text-emerald-900">Dati integrativi e storico</summary>
      <p className="my-2 break-all text-xs">ID operazione · {e.sourceId}</p>
      {e.kind==='Trattamento' && <p className="mb-3 text-gray-700">Usa lo stesso codice solo per i prodotti di un unico intervento nello stesso giorno e orto. Sono ammessi lettere senza accenti, numeri, punti, trattini, barra e tratto basso, fino a 60 caratteri. Per un terzista allega il modulo o la controfirma per ogni intervento. Verifica le deleghe e la firma di fine anno ove richieste. Il riferimento non sostituisce il documento.</p>}
      {fields.some(([name])=>name.startsWith('sqm_')) && <p className="mb-3">Per attribuire il codice intervento indica le quote di tutti i campi. La somma deve essere di {String(e.details.area_treated)} m².</p>}
      {e.kind==='Concimazione' && <p className="mb-3">Per ogni movimento indica se rientra tra i reflui. Per registrare la verifica compila anche origine, fonte e data. Se la quota di una miscela è incerta, scegli «Da classificare». Il nome del prodotto da solo non conferma la categoria.</p>}
      {roleReminders({...details,recordRole:role}).map(text=><p key={text} className="mb-2 text-amber-900">{text}</p>)}
      <form onSubmit={async event=>{
        event.preventDefault()
        if(readOnly||busy)return
        const form=new FormData(event.currentTarget)
        const detail=Object.fromEntries(fields.map(([key])=>[key,String(form.get(key)??'').trim()]).filter(([,v])=>v))
        const reason=String(form.get('reason')??'').trim()
        if(!reason){setMessage('Indica la motivazione.');return}
        const key=JSON.stringify([detail,reason])
        if(attempt.current.key!==key) attempt.current={key,id:crypto.randomUUID()}
        setBusy(true);setMessage('')
        try {
          const db=getSupabaseClient()
          if(!db)throw new Error()
          const {error}=await db.rpc('save_notebook_detail',{p_garden:garden,p_table:e.sourceTable,p_id:e.sourceId,
            p_expected:e.details.book_version??0,p_request:attempt.current.id,p_reason:reason,p_detail:detail})
          if(error){setMessage(error.message.includes('invalid_nitrate_review')?'Verifica categoria, origine, fonte e data per ogni movimento. La verifica deve essere compresa tra la concimazione e oggi.':error.message.includes('work_area_')?'Verifica le quote di tutti i campi, la somma e le superfici già attribuite allo stesso prodotto e intervento.':error.message.includes('revision_conflict')?'La registrazione è cambiata. Ricarica prima di modificare.':'Controlla date, valori e collegamenti. Per la consegna specifica committente, data, versione e ricevuta. Salvataggio non confermato.');return}
          refresh()
        }catch{setMessage('Connessione assente. Riprova con gli stessi dati.')}finally{setBusy(false)}
      }}>
        <fieldset disabled={readOnly||busy} className="grid gap-3 sm:grid-cols-2">
          {fields.map(([name,label,type])=><label key={name}>{label}
            {name==='harvestParcel'?<select className={control} name={name} defaultValue={details[name]??''}>
              <option value="">Campo da identificare</option>
              {farmParcels?.map(p=><option key={String(p.id)} value={String(p.id)}>{String(p.name)} · {String(p.id).slice(0,8)}</option>)}
              {details[name]&&!farmParcels?.some(p=>p.id===details[name])&&<option value={details[name]}>{details[name]}</option>}
            </select>:name==='operationRef'?<select className={control} name={name} defaultValue={details[name]??''}>
              <option value="">{candidates.length?'Nessun collegamento':'Nessuna operazione compatibile'}</option>
              {details[name]&&!candidates.some(op=>op.sourceId===details[name])&&
                <option value={details[name]}>Da verificare · {details[name]}</option>}
              {candidates.map(op=><option key={op.sourceId} value={op.sourceId}>
                {[op.title,op.details.product_name,op.parcel,op.sourceId].filter(Boolean).join(' · ')}
              </option>)}
            </select>:Array.isArray(type)?<select onChange={name==='recordRole'?event=>setRole(event.target.value):undefined} className={control} name={name} defaultValue={details[name]??''}>
              <option value="">Da verificare</option>{type.map(t=><option key={t}>{t}</option>)}</select>:
              <input className={control} type={type??'text'} step={type==='number'?'any':undefined}
                maxLength={500} defaultValue={details[name]??''} name={name}/>}</label>)}
          {!readOnly&&<><label>Motivo della modifica<input name="reason" required maxLength={500} className={control}/></label>
            <button type="submit" className={primary}>Salva integrazioni</button></>}
        </fieldset>
      </form>
      <button type="button" className="my-3 underline" onClick={load}>{versions.length?'Altre versioni':'Consulta storico'}</button>
      {versions.map(v=><details key={v.seq}><summary className="cursor-pointer">{new Date(v.recorded_at).toLocaleString('it-IT',{timeZone:'Europe/Rome'})} · {v.operation} · {v.reason}</summary>
        <dl>{Object.entries(v.payload).filter(([,value])=>value!=null).map(([k,value])=><div key={k} className="break-words py-1"><dt className="font-medium">{fields.find(f=>f[0]===k)?.[1]??k}</dt><dd>{String(value)}</dd></div>)}</dl></details>)}
      <p role="status">{message}</p>
    </details>
  </div>
}
