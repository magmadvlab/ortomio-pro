'use client'
import {useState} from 'react'
import {recordedCost,recordedTotal,priceHeader,weightedStock,type CostInputs} from '@/services/notebookCosts'
import type {ElaborationEntry} from '@/services/notebookOperationEntries'
import {control,secondary} from './FarmProfileForm'
import {planClient} from './PlanList'
import {saveLedger} from '@/services/notebookLedger'

export type CostRevision={details:CostInputs;revision:number}
export type Rate={name:string;id:string;hourly_eur?:number|null;plate_or_serial?:string|null}
const inputs={hours:'Ore operatore',rate:'€/h operatore',machineHours:'Ore macchina',machineRate:'€/h macchina',
  supplies:'Mezzi tecnici (€)',external:'Terzisti (€)',other:'Altri costi (€)'}
export function NotebookCostEditor({garden,entry,history,operators,equipment,onSaved,readOnly}:{
 garden:string;entry:ElaborationEntry;history:CostRevision[];operators:Rate[];equipment:Rate[]
 onSaved:(row:CostRevision)=>void;readOnly:boolean
}){
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const last=history[0]
  return <details className="my-2 rounded border p-3">
    <summary className="cursor-pointer">Consuntivo e storico dei costi</summary>
    {history.map(({revision,details:d})=><p key={revision}>Rev. {revision} · {d.reference} · {d.crop} · {recordedTotal(d)} € · {d.operator} {d.hours} h × {d.rate} · {d.machine} {d.machineHours} h × {d.machineRate} · mezzi {d.supplies} · terzi {d.external} · altri {d.other}</p>)}
    {!readOnly&&<form key={last?.revision??0} className="grid gap-2 sm:grid-cols-2" onSubmit={async e=>{
      e.preventDefault()
      if(busy)return
      const form=new FormData(e.currentTarget)
      const result=recordedCost.safeParse({...Object.fromEntries(form),...Object.fromEntries(Object.keys(inputs).map(k=>[k,Number(form.get(k))]))})
      if(!result.success){setError('Indica un riferimento e costi non negativi.');return}
      setBusy(true);setError('')
      try{
        const {data,error}=await planClient().rpc('save_notebook_supplement',{p_garden:garden,p_table:entry.sourceTable,p_id:entry.sourceId,p_item:entry.kind,p_previous:last?.revision??0,p_details:result.data})
        if(error||typeof data!=='number')throw Error()
        if(data!==last?.revision)onSaved({details:result.data,revision:data})
        else setError('Consuntivo già registrato.')
      }catch{setError('Salvataggio non riuscito. Rileggi lo storico prima di riprovare.')}
      finally{setBusy(false)}
    }}>
      <p className="sm:col-span-2">Il consuntivo sostituisce la stima. Indica zero per i costi assenti. La coltura contabile non cambia il registro.</p>
      <label>Coltura contabile<input className={control} name="crop" maxLength={200} required defaultValue={last?.details.crop||entry.crop}/></label>
      <label>Documento o motivo<input name="reference" className={control} required maxLength={200}/></label>
      {(['operator','machine'] as const).map(field=>{
        const list=field==='operator'?operators:equipment
        return <label key={field}>{field==='operator'?'Operatore':'Macchina'}<select className={control} onChange={e=>{
          const form=e.target.form!
          const row=list.find(r=>r.id===e.target.value)
          if(!row)return
          const name=form.elements.namedItem(field) as HTMLInputElement
          const rate=form.elements.namedItem(field==='operator'?'rate':'machineRate') as HTMLInputElement
          name.value=row.name+(row.plate_or_serial?' · '+row.plate_or_serial:'')
          rate.value=row.hourly_eur==null?'':String(row.hourly_eur)
        }}><option value="">Copia tariffa da anagrafica</option>{list.map(r=><option key={r.id} value={r.id}>{r.name} {r.plate_or_serial} · {r.hourly_eur??'—'} €/h</option>)}</select>
        <input aria-label={field==='operator'?'Nome operatore':'Nome macchina'} name={field} maxLength={200} className={control} defaultValue={last?.details[field]??String(entry.details[field==='operator'?'operator_name':'equipment_name']??'')}/></label>
      })}
      {(Object.keys(inputs) as (keyof typeof inputs)[]).map(k=><label key={k}>{inputs[k]}<input className={control} name={k} type="number" step="0.01" min="0" max="9999999" required defaultValue={last?.details[k]}/></label>)}
      <button disabled={busy} className={secondary}>Salva consuntivo</button>
      {error&&<p role="status">{error}</p>}
    </form>}
  </details>
}

export function WeightedStock(){
 const [rows,setRows]=useState<ReturnType<typeof weightedStock>>([])
 const [error,setError]=useState('')
 return <details className="rounded border p-3"><summary className="cursor-pointer">Costo medio ponderato · prospetto da CSV</summary>
   <p>Un prodotto per codice e unità. Progressivo crescente, causali carico, rettifica+, scarico, reso o rettifica-. Prezzo unitario solo sulle entrate. Le uscite sono al costo medio corrente. Il calcolo non modifica le giacenze.</p>
   <button className={secondary} onClick={()=>saveLedger('modello-prezzi',[priceHeader.split(';')])}>Scarica modello</button>
   <input type="file" accept=".csv" aria-label="Carica prezzi" onChange={async e=>{
     const file=e.target.files?.[0]
     const element=e.target
     setError('');setRows([])
     if(!file)return
     try{if(file.size>2000000)throw Error('File troppo grande')
       const text=await file.text()
       if(file===element.files?.[0])setRows(weightedStock(text))
     }catch(err){setError(err instanceof Error?err.message:'CSV non valido')}
   }}/>
   {error&&<p role="alert">{error}</p>}
   {rows.map(r=><p key={JSON.stringify([r.product,r.unit])}>{r.product} · {r.quantity} {r.unit} · costo medio {r.average??'—'} €/{r.unit} · valore {r.value} €</p>)}
   {!!rows.length&&<button className={secondary} onClick={()=>saveLedger('costo-medio',[['Prodotto','Unità','Giacenza','Prezzo medio','Valore'],...rows.map(r=>[r.product,r.unit,r.quantity,r.average,r.value])])}>Esporta valorizzazione</button>}
 </details>
}
