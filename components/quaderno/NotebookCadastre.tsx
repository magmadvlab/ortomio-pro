'use client'

import Link from 'next/link'
import { useProductionCycles } from './useProductionCycles'
import { loadProductionCycles } from '@/services/productionCycleStorage'
import { loadNotebookCadastre, saveNotebookCadastre } from '@/services/notebookCadastreStorage'
import { useState,useEffect,useRef } from 'react'
import { useAuth } from '@/packages/core/hooks/useAuth'
import type { PlanContext } from '@/services/cultivationPlan'
import { productionCycleKey } from '@/services/productionCycleRegister'
import { cadastralIdentity,readCadastre,validateCadastralParcel,type CadastralParcel } from '@/services/notebookCadastre'
import { notebookHref } from '@/services/workspaceNavigation'
import { control,primary,secondary } from './FarmProfileForm'

const labels=[
  ['municipality','Comune catastale'],['belfiore','Codice Belfiore'],['section','Sezione censuaria'],
  ['sheet','Foglio'],['number','Particella'],['subparcel','Subalterno'],
] as const
const format=(area:number)=>area.toLocaleString('it-IT',{maximumFractionDigits:6})+' ha'
const empty={id:'',municipality:'',belfiore:'',section:'',sheet:'',number:'',subparcel:'',area:0,allocations:[]}

export function NotebookCadastre({location,data,readOnly}:PlanContext&{readOnly:boolean}){
  const {user}=useAuth()
  const cycleKey=user?.id&&productionCycleKey(user.id,location.garden)
  const key=cycleKey&&cycleKey+':cadastre'
  const registry=useProductionCycles(location.garden,user?.id)
  const [result,setResult]=useState<{key:string;rows?:CadastralParcel[];error?:boolean}>()
  const [revision,refresh]=useState(0)
  const garden=location.garden
  useEffect(()=>{
    if(!key)return
    let current=true
    void loadNotebookCadastre(garden).then(
      rows=>{if(current)setResult({key,rows})},
      ()=>{if(current)setResult({key,error:true})},
    )
    return ()=>{current=false}
  },[garden,key,revision])
  const [draft,setDraft]=useState<CadastralParcel>()
  const [filters,setFilters]=useState<Record<string,string>>({})
  const [error,setError]=useState('')
  const [notice,setNotice]=useState('')
  const pending=useRef(false)
  const [busy,setBusy]=useState(false)
  const current=result?.key===key?result:undefined
  if(current?.error)return <p role="alert">Lettura del Catasto non riuscita. <button onClick={()=>refresh(value=>value+1)}>Riprova</button></p>
  if(!current?.rows)return <p role="status">Caricamento del Catasto…</p>
  try {
    if(registry.error)return <p role="alert">Lettura dei cicli non riuscita. <button onClick={registry.refresh}>Riprova</button></p>
    if(!registry.cycles)return <p role="status">Caricamento dei cicli…</p>
    const saved=current.rows
    const hasLocal=!!key&&!readOnly&&typeof window!=='undefined'&&Boolean(localStorage.getItem(key))
    const cycles=registry.cycles
    const cycleById=new Map(cycles.map(cycle=>[cycle.id,cycle]))
    const legacy=(data.farm_parcels??[]).flatMap(plot=>{
      if(!plot.cadastral_municipality||!plot.sheet||!plot.parcel)return []
      return [{
        id:String(plot.id),municipality:String(plot.cadastral_municipality),belfiore:String(plot.belfiore_code??''),
        section:String(plot.census_section??''),sheet:String(plot.sheet),number:String(plot.parcel),
        subparcel:String(plot.subparcel??''),area:0,
        allocations:cycles.filter(cycle=>cycle.parcel===plot.id).map(cycle=>({cycleId:cycle.id,area:cycle.area})),
      }]
    })
    // A cadastral record entered in the notebook takes precedence over inferred land references.
    const rows=[...saved,...legacy.filter(row=>!saved.some(item=>cadastralIdentity(item)===cadastralIdentity(row)))]
    const visible=rows.flatMap(row=>{
      if(filters.municipality&&row.municipality!==filters.municipality||filters.sheet&&row.sheet!==filters.sheet)return []
      const links=row.allocations.flatMap(link=>{
        const cycle=cycleById.get(link.cycleId)
        if(!cycle||location.parcel&&cycle.parcel!==location.parcel||filters.unit&&cycle.id!==filters.unit||
          filters.crop&&cycle.fields.crop!==filters.crop||filters.year&&
            (cycle.fields.start>filters.year+'-12-31'||cycle.fields.end<filters.year+'-01-01'))return []
        return [{...link,cycle}]
      })
      const relevantPlot=legacy.some(plot=>plot.id===location.parcel&&cadastralIdentity(plot)===cadastralIdentity(row))
      return !links.length&&(filters.crop||filters.unit||filters.year||location.parcel&&!relevantPlot)?[]:[{...row,links}]
    })
    return <section className="space-y-4">
      <nav className="flex flex-wrap gap-2" aria-label="Gestione catasto">
        <button type="button" className={secondary} onClick={()=>{setDraft(undefined);setError('')}}>Elenco</button>
        {!readOnly&&key&&<button type="button" className={primary} onClick={()=>{setDraft({...empty,id:crypto.randomUUID()});setError('');setNotice('')}}>Nuova particella catastale</button>}
      </nav>
      {hasLocal&&<button type="button" className={secondary} disabled={busy} onClick={async ()=>{
        if(!key||pending.current)return
        pending.current=true;setBusy(true);setError('');setNotice('')
        try {
          const raw=localStorage.getItem(key)
          const local=readCadastre(raw)
          if(local.length)await saveNotebookCadastre(garden,local)
          if(localStorage.getItem(key)===raw)localStorage.removeItem(key)
          setNotice('Particelle trasferite su Supabase.')
          refresh(value=>value+1)
        } catch(cause){setError(cause instanceof Error?cause.message:'Trasferimento non riuscito.')}
        finally{pending.current=false;setBusy(false)}
      }}>Trasferisci le particelle salvate in questo browser</button>}
      {notice&&<p role="status">{notice}</p>}
      {error&&<p role="alert">{error}</p>}
      {draft&&!readOnly&&key&&cycleKey ? <form className="space-y-4" onSubmit={async event=>{
        event.preventDefault()
        if(pending.current)return
        const form=new FormData(event.currentTarget)
        const candidate={...draft,...Object.fromEntries(labels.map(([name])=>[name,String(form.get(name)??'').trim()])),
          belfiore:String(form.get('belfiore')??'').trim().toUpperCase(),area:Number(form.get('area')),
          allocations:cycles.flatMap(cycle=>{
            const value=String(form.get('area:'+cycle.id)??'').trim()
            return value?[{cycleId:cycle.id,area:Number(value)}]:[]
          })}
        pending.current=true;setBusy(true);setError('')
        try {
          const latest=await loadNotebookCadastre(garden)
          const validated=validateCadastralParcel(candidate,latest,await loadProductionCycles(garden))
          await saveNotebookCadastre(garden,[validated],saved.find(row=>row.id===candidate.id)??null)
          const rows=await loadNotebookCadastre(garden)
          setResult({key,rows})
          setDraft(undefined);setNotice('Particella catastale salvata.')
        } catch(cause){setError(cause instanceof Error?cause.message:'Salvataggio non riuscito.')}
        finally{pending.current=false;setBusy(false)}
      }}>
        <fieldset disabled={busy} className="grid gap-3 sm:grid-cols-2" key={draft.id}>
          <legend className="font-semibold">Dati della particella catastale</legend>
          {labels.map(([name,label])=><label key={name}>{label}<input className={control} name={name}
            required={['municipality','sheet','number'].includes(name)} defaultValue={draft[name]} maxLength={100}/></label>)}
          <label>Superficie catastale (ha)<input className={control} name="area" type="number" step="any" min="0" required defaultValue={draft.area||''}/></label>
          <fieldset className="space-y-2 sm:col-span-2">
            <legend className="font-semibold">Unità produttive assegnate</legend>
            <p>Indica la superficie assegnata in ettari per ciascun ciclo. Lascia vuote le unità da escludere.</p>
            {cycles.map(cycle=><label key={cycle.id} className="block">
              {cycle.fields.name} · {cycle.fields.crop} · {cycle.fields.start} – {cycle.fields.end}
              <input aria-label={'Superficie assegnata a '+cycle.fields.name} className={control} type="number" step="any" min="0"
                name={'area:'+cycle.id} defaultValue={draft.allocations.find(item=>item.cycleId===cycle.id)?.area}/>
            </label>)}
            {!cycles.length&&<Link className="underline" href={notebookHref({...location,detail:'unita'})}>Apri Unità produttive</Link>}
          </fieldset>
          <button className={primary}>Salva particella</button>
        </fieldset>
      </form>:<>
        <form className="flex flex-wrap items-end gap-3" onSubmit={event=>{
          event.preventDefault()
          setFilters(Object.fromEntries(Array.from(new FormData(event.currentTarget),([name,value])=>[name,String(value)])))
        }}>
          {([
            ['municipality','Comune',rows.map(row=>({id:row.municipality,name:row.municipality}))],
            ['sheet','Foglio',rows.map(row=>({id:row.sheet,name:row.sheet}))],
            ['crop','Coltura',cycles.map(row=>({id:row.fields.crop,name:row.fields.crop}))],
            ['unit','Unità produttiva',cycles.map(row=>({id:row.id,name:row.fields.name}))],
            ['year','Anno',[...new Set([location.year,...cycles.flatMap(row=>[Number(row.fields.start.slice(0,4)),Number(row.fields.end.slice(0,4))])])].sort().map(year=>({id:String(year),name:String(year)}))],
          ] as const).map(([name,label,options])=><label key={name}>{label}<select name={name} className={control}>
            <option value="">Qualsiasi</option>
            {[...new Map(options.map(option=>[option.id,option])).values()].map(option=><option key={option.id} value={option.id}>{option.name}</option>)}
          </select></label>)}
          <button className={secondary}>Filtra tabella</button>
        </form>
        <div className="overflow-x-auto"><table className="w-full text-left">
          <thead><tr>{['Particelle catastali','Superficie catastale','Unità produttive assegnate (periodo di coltivazione)','Superficie assegnata'].map(label=>
            <th key={label} scope="col" className="border-b p-2">{label}</th>)}</tr></thead>
          <tbody>{visible.map(row=><tr key={row.id} className="border-b align-top">
            <td className="p-2">{[row.municipality,row.section,row.sheet,row.number,row.subparcel].filter(Boolean).join(' / ')}
              {!readOnly&&key&&<button type="button" className="ml-2 underline" onClick={()=>{setDraft(row.area?row:{...row,id:crypto.randomUUID()});setError('');setNotice('')}}>
                {row.area?'Modifica':'Completa scheda'}
              </button>}</td>
            <td className="p-2">{row.area?format(row.area):'Da indicare'}</td>
            <td className="p-2">{row.links.map(({cycle})=><div key={cycle.id}>
              <Link className="underline" href={notebookHref({...location,year:cycle.year,parcel:cycle.parcel,detail:'unita:'+cycle.id})}>{cycle.fields.name}</Link>
              {' · '}{cycle.fields.start} – {cycle.fields.end}
            </div>)}</td>
            <td className="p-2">{row.links.map(link=><div key={link.cycleId}>{row.area?format(link.area):'Da confermare'}</div>)}</td>
          </tr>)}
          {!visible.length&&<tr><td colSpan={4} className="p-3">Nessuna particella corrisponde ai filtri.</td></tr>}</tbody>
        </table></div>
      </>}
    </section>
  } catch{return <p role="alert">Impossibile visualizzare le particelle e le unità produttive.</p>}
}
