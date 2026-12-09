'use client'

import Link from 'next/link'
import { useProductionCycles } from './useProductionCycles'
import { useCallback, useState, useSyncExternalStore } from 'react'
import { useAuth } from '@/packages/core/hooks/useAuth'
import { cyclesForDate, productionCycleKey } from '@/services/productionCycleRegister'
import type { NotebookRow } from '@/services/campaignNotebookService'
import { groupCadastralRotations, saveRotationSelection, type SavedCadastralRotations } from '@/services/cadastralRotations'
import { control, primary, secondary } from './FarmProfileForm'
import { notebookHref, type NotebookLocation } from '@/services/workspaceNavigation'

function subscribe(listener:()=>void) {
  window.addEventListener('ortomio-production-cycles',listener)
  window.addEventListener('storage',listener)
  return ()=>{window.removeEventListener('ortomio-production-cycles',listener);window.removeEventListener('storage',listener)}
}

export function CycleReferences({location,date,parcels,cadastralParcels,readOnly=false}:{
  location:Pick<NotebookLocation,'garden'|'year'|'parcel'>;date?:string;parcels?:string[];cadastralParcels?:NotebookRow[];readOnly?:boolean
}) {
  const [filters,setFilters]=useState<Record<string,string>>({})
  const [ignoreParts,setIgnoreParts]=useState(false)
  const [preview,setPreview]=useState<boolean|null>(null)
  const [notice,setNotice]=useState('')
  const [busy,setBusy]=useState(false)
  const {user}=useAuth()
  const registry=useProductionCycles(location.garden,user?.id)
  const rotationKey=user?.id&&productionCycleKey(user.id,location.garden)+':cadastral-rotations'
  const readSaved=useCallback(()=>{
    try{return rotationKey?localStorage.getItem(rotationKey):null}catch{return ''}
  },[rotationKey])
  const savedRaw=useSyncExternalStore(subscribe,readSaved,()=>null)
  try {
    if(registry.error)return <p role="alert">Lettura dei cicli non riuscita. <button onClick={registry.refresh}>Riprova</button></p>
    if(!registry.cycles)return <p role="status">Caricamento dei cicli…</p>
    const cycles=registry.cycles
    if(cadastralParcels){
      const year=filters.year||String(location.year)
      const candidates=cycles.filter(cycle=>!location.parcel||cycle.parcel===location.parcel)
      const matching=candidates.filter(cycle=>
        cycle.fields.start<=year+'-12-31'&&cycle.fields.end>=year+'-01-01'&&
        (!filters.query||[cycle.fields.name,cycle.fields.code].some(value=>value?.toLocaleLowerCase('it').includes(filters.query.toLocaleLowerCase('it'))))&&
        (!filters.crop||cycle.fields.crop===filters.crop)&&(!filters.confirmed||cycle.fields.confirmed===filters.confirmed)&&
        (!filters.from||cycle.fields.end>=filters.from)&&(!filters.until||cycle.fields.start<=filters.until))
        .sort((a,b)=>a.fields.start.localeCompare(b.fields.start))
      const {rotations,unmatched}=groupCadastralRotations(matching,cadastralParcels,preview??ignoreParts)
      let saved:SavedCadastralRotations[]=[]
      let unavailable=false
      try {
        saved=JSON.parse(savedRaw??'[]')
        if(!Array.isArray(saved)||saved.some(row=>!row||!Array.isArray(row.rotations)))throw Error()
      } catch { saved=[];unavailable=true }
      const current=saved.filter(row=>row.year===year&&row.parcel===location.parcel)
      async function save(){
        if(!rotationKey||preview===null||readOnly||busy||unavailable||!rotations.length)return
        setBusy(true);setNotice('')
        try {
          if(!navigator.locks)throw Error('Apri il Quaderno su localhost o HTTPS per salvare.')
          await navigator.locks.request(rotationKey,()=>{
            const previous:SavedCadastralRotations[]=JSON.parse(localStorage.getItem(rotationKey)??'[]')
            if(!Array.isArray(previous))throw Error('Le rotazioni salvate non sono leggibili.')
            const next=saveRotationSelection(previous,{year,parcel:location.parcel,ignoreParts:preview,filters,rotations})
            localStorage.setItem(rotationKey,JSON.stringify(next))
          })
          window.dispatchEvent(new Event('ortomio-production-cycles'))
          setNotice('Rotazioni da catasto salvate in questo browser.')
        } catch(cause){setNotice(cause instanceof Error?cause.message:'Salvataggio non riuscito.')}
        finally{setBusy(false)}
      }
      const start=Date.parse(year+'-01-01'), end=Date.parse(Number(year)+1+'-01-01')
      const day=86400000
      return <section className="space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className={secondary} onClick={()=>setPreview(ignoreParts)}>Genera rotazioni da catasto</button>
          <label><input type="checkbox" checked={ignoreParts} onChange={event=>setIgnoreParts(event.target.checked)}/> Ignora sezione e subalterno</label>
        </div>
        {preview!==null&&<section aria-label="Anteprima rotazioni">
          <h4 className="font-semibold">Raggruppamento catastale · {preview?'foglio e particella':'foglio, particella, sezione e subalterno'}</h4>
          {rotations.length ? <ul>{rotations.map(rotation=><li key={rotation.key}>{rotation.label} · {rotation.phases.map(row=>row.crop).join(' → ')}</li>)}</ul> : <p>Nessun ciclo filtrato con riferimenti catastali.</p>}
          {!!unmatched.length&&<p>Cicli senza riferimenti catastali completi · {unmatched.join(', ')}</p>}
          {!readOnly&&current.some(selection=>selection.ignoreParts===preview)&&
            <p>Il salvataggio aggiorna la rotazione già salvata per questa campagna e questo criterio.</p>}
          {!readOnly&&!!rotationKey&&<button type="button" className={primary} disabled={busy||unavailable||!rotations.length} onClick={()=>void save()}>Salva rotazioni</button>}
        </section>}
        {unavailable&&<p role="alert">Le rotazioni salvate in questo browser non sono leggibili.</p>}
        {notice&&<p role="status">{notice}</p>}
        {!!current.length&&<section aria-label="Rotazioni salvate">
          <h4 className="font-semibold">Rotazioni salvate · {year}</h4>
          {current.map(selection=><div key={String(selection.ignoreParts)}>
            <p>{selection.ignoreParts?'Foglio e particella':'Foglio, particella, sezione e subalterno'}</p>
            <ul>{selection.rotations.map(rotation=><li key={rotation.key}>
              <strong>{rotation.label}</strong>
              <ol>{rotation.phases.map(phase=><li key={phase.id}>
                <Link className="underline" href={notebookHref({...location,tab:'Piano di coltivazione',parcel:phase.parcel,year:phase.year,detail:'unita:'+phase.id})}>{phase.name} · {phase.crop}</Link>
                {' · '}{phase.start} – {phase.end}
              </li>)}</ol>
            </li>)}</ul>
          </div>)}
        </section>}
        <form className="flex flex-wrap items-end gap-3" onSubmit={event=>{
          event.preventDefault()
          const fields=Object.fromEntries(Array.from(new FormData(event.currentTarget),([key,value])=>[key,String(value).trim()]))
          setFilters(fields)
        }}>
          <label>Unità produttiva / codice<input className={control} name="query"/></label>
          <label>Coltura<select className={control} name="crop"><option value="">Qualsiasi</option>
            {[...new Set(candidates.map(row=>row.fields.crop))].sort().map(crop=><option key={crop}>{crop}</option>)}</select></label>
          <label>Anno<input className={control} type="number" name="year" min={1900} max={2200} defaultValue={location.year} required/></label>
          <label>Da confermare<select className={control} name="confirmed"><option value="">Qualsiasi</option><option value="yes">Sì</option><option value="no">No</option></select></label>
          <label>Attive dal<input className={control} type="date" name="from"/></label>
          <label>Attive al<input className={control} type="date" name="until"/></label>
          <button className={secondary}>Filtra tabella</button>
        </form>
        <div className="overflow-x-auto"><table className="w-full min-w-[36rem] text-left">
          <thead><tr>{['Unità produttiva','Coltura','Periodo',year].map(label=><th className="border-b p-2" key={label} scope="col">{label}</th>)}</tr></thead>
          <tbody>{matching.map(cycle=>{
            const left=Math.max(start,Date.parse(cycle.fields.start))
            const right=Math.min(end,Date.parse(cycle.fields.end)+day)
            return <tr key={cycle.id} className="border-b">
              <td className="p-2"><Link className="underline" href={notebookHref({...location,tab:'Piano di coltivazione',parcel:cycle.parcel,year:cycle.year,detail:'unita:'+cycle.id})}>{cycle.fields.name}</Link></td>
              <td>{cycle.fields.crop}</td><td>{cycle.fields.start} – {cycle.fields.end}</td>
              <td className="w-2/5 p-2"><div className="h-4 rounded bg-gray-100">
                <div className="h-full rounded bg-teal-700" aria-hidden style={{marginLeft:100*(left-start)/(end-start)+'%',width:100*(right-left)/(end-start)+'%'}}/>
              </div></td>
            </tr>
          })}{!matching.length&&<tr><td colSpan={4} className="p-3">Nessun ciclo corrisponde ai filtri.</td></tr>}</tbody>
        </table></div>
      </section>
    }
    const matching=date&&parcels? [...new Map(parcels.flatMap(parcel=>cyclesForDate(cycles,parcel,date)).map(row=>[row.id,row])).values()] :
      cycles.filter(cycle=>(!location.parcel||cycle.parcel===location.parcel) &&
        cycle.fields.start<=location.year+'-12-31' && cycle.fields.end>=location.year+'-01-01')
    if(!matching.length)return null
    return <section className="space-y-2">
      <h4 className="font-semibold">{date?'Cicli compatibili con data e appezzamento':'Cicli delle unità produttive'}</h4>
      <ul>{matching.map(cycle=><li key={cycle.id}>
        <Link className="underline" href={notebookHref({...location,tab:'Piano di coltivazione',parcel:cycle.parcel,year:cycle.year,detail:'unita:'+cycle.id})}>
          {cycle.fields.name} · {cycle.fields.crop}
        </Link> · {cycle.fields.start} – {cycle.fields.end}
      </li>)}</ul>
    </section>
  } catch {return <p role="alert">Il registro locale delle unità produttive non è leggibile.</p>}
}
