'use client'

import Link from 'next/link'
import { useState,useEffect,useRef } from 'react'
import { useAuth } from '@/packages/core/hooks/useAuth'
import { type ProductionCycle } from '@/services/productionCycleRegister'
import { validateFertilizationArea,type FertilizationArea, type AreaKind } from '@/services/fertilizationAreas'
import { notebookHref,type NotebookLocation } from '@/services/workspaceNavigation'
import { asIrrigationArea,saveIrrigationArea } from '@/services/notebookIrrigationAreas'
import { loadProductionCycles } from '@/services/productionCycleStorage'
import { useProductionCycles } from './useProductionCycles'
import { planPages } from '@/services/cultivationPlan'
import { planClient } from './PlanList'
import { control,primary,secondary } from './FarmProfileForm'

import { saveRegister } from '@/services/notebookSharedRegister'
import { useSharedRegister } from './useSharedRegister'
const empty:FertilizationArea={id:'',name:'',soil:'',irrigation:'',planId:'',unitIds:[]}

export function HomogeneousPlanAreas({location,plans,readOnly,kind='fertilization'}:{
  location:NotebookLocation;plans:{id:string;name:string}[];readOnly:boolean;kind?:AreaKind
}){
  const irrigating=kind==='irrigation'
  const {user}=useAuth()
  const key=user?.id
  const shared=useSharedRegister<FertilizationArea>('notebook_fertilization_register',irrigating?undefined:key,location.garden,location.year)
  const [draftRevision,setDraftRevision]=useState(0)
  const [remote,setRemote]=useState<{status:'loading'|'unavailable'|'ready'|'error';areas:ReturnType<typeof asIrrigationArea>[]}>(
    {status:'loading',areas:[]},
  )
  const [revision,setRevision]=useState(0)
  useEffect(()=>{
    if(!irrigating||!user?.id)return
    let active=true
    setRemote({status:'loading',areas:[]})
    async function load(){
      const db=planClient()
      let unavailable=false
      const rows=await planPages((offset)=>db.from('notebook_irrigation_areas').select('*')
        .eq('garden_id',location.garden).eq('campaign',location.year).order('effective_on',{ascending:false}).order('id')
        .range(offset,offset+99).then(result=>{
          if(result.error?.code==='42P01'||result.error?.code==='PGRST205'){
            unavailable=true
            return {data:[],error:null}
          }
          return result
        }))
      if(!active)return
      if(unavailable){setRemote({status:'unavailable',areas:[]});return}
      if(active)setRemote({status:'ready',areas:rows.map(asIrrigationArea)})
    }
    void load().catch(()=>{if(active)setRemote({status:'error',areas:[]})})
    return ()=>{active=false}
  },[irrigating,user?.id,location.garden,location.year,revision])
  const [draft,setDraft]=useState<FertilizationArea>()
  const [error,setError]=useState('')
  const [notice,setNotice]=useState('')
  const [busy,setBusy]=useState(false)
  const pending=useRef(false)
  const registry=useProductionCycles(location.garden,user?.id)
  const inCampaign=(unit:ProductionCycle)=>
    unit.fields.start<=location.year+'-12-31'&&unit.fields.end>=location.year+'-01-01'
  try {
    const remoteById=new Map(remote.areas.map(area=>[area.id,area]))
    const areas=irrigating?remote.areas:(shared.rows??[])
    const units=(registry.cycles??[]).filter(inCampaign)
    const canSave=!!registry.cycles&&(irrigating?remote.status==='ready':!!shared.rows)
    const unitById=new Map(units.map(unit=>[unit.id,unit]))
    const visible=areas.filter(area=>!location.parcel||area.unitIds.some(id=>unitById.get(id)?.parcel===location.parcel))
    const planById=new Map(plans.map(plan=>[plan.id,plan]))
    return <section className="space-y-4 rounded-lg border p-4">
      <h4 className="font-semibold">Aree omogenee</h4>
      <nav className="flex flex-wrap gap-2" aria-label="Gestione aree omogenee">
        <button type="button" className={secondary} onClick={()=>{setDraft(undefined);setError('')}}>Elenco</button>
        {!readOnly&&key&&<button type="button" className={primary} onClick={()=>{
          setDraftRevision(0);setDraft({...empty,id:crypto.randomUUID()});setNotice('');setError('')
        }}>Nuova area omogenea</button>}
      </nav>
      {irrigating&&remote.status==='unavailable'&&<p role="status">Registro condiviso in attesa della migrazione. I dati locali restano disponibili per il recupero.</p>}
      {irrigating&&remote.status==='error'&&<p role="alert">Registro condiviso non disponibile. <button type="button" className="underline" onClick={()=>setRevision(n=>n+1)}>Riprova</button></p>}
      {irrigating&&remote.status==='loading'&&<p role="status">Caricamento del registro condiviso…</p>}
      {!irrigating&&shared.error&&<p role="alert">{shared.error} <button onClick={shared.refresh}>Riprova</button></p>}
      {!irrigating&&!shared.error&&!shared.rows&&<p role="status">Caricamento delle aree omogenee…</p>}
      {registry.error&&<p role="alert">Lettura dei cicli non riuscita. <button onClick={registry.refresh}>Riprova</button></p>}
      {notice&&<p role="status">{notice}</p>}
      {error&&<p role="alert">{error}</p>}
      {draft&&!readOnly&&key ? <form onSubmit={async event=>{
        event.preventDefault()
        if(pending.current||!canSave)return
        const values=new FormData(event.currentTarget)
        const period=values.get('waterPeriod')
        const candidate:FertilizationArea={id:draft.id,name:String(values.get('name')),soil:String(values.get('soil')??''),
          irrigation:String(values.get('irrigation')),planId:String(values.get('plan')),unitIds:values.getAll('unit').map(String),
          ...(irrigating?{effectiveOn:String(values.get('effectiveOn')??''),maximumWater:Number(values.get('maximumWater')),
            waterPeriod:period==='intervento'||period==='campagna'?period:undefined}:{})}
        pending.current=true;setBusy(true);setError('')
        try {
          const latestUnits=(await loadProductionCycles(location.garden)).filter(inCampaign)
          const saved=validateFertilizationArea(candidate,areas,latestUnits,plans,kind,location.year)
          if(irrigating){
            await saveIrrigationArea(planClient(),location.garden,location.year,saved,latestUnits,draftRevision)
            setRevision(n=>n+1)
          }else{
            await saveRegister('save_notebook_fertilization_area',{p_garden:location.garden,p_campaign:location.year,p_area:saved},draftRevision)
            shared.refresh()
          }
          setDraft(undefined);setNotice('Area omogenea salvata nel registro condiviso.')
        } catch(cause){if(irrigating)setRevision(n=>n+1);else shared.refresh();setError(cause instanceof Error?cause.message:'Salvataggio non riuscito.')}
        finally{pending.current=false;setBusy(false)}
      }}>
        <fieldset disabled={busy} className="grid gap-3 sm:grid-cols-2" key={draft.id}>
          <label>Nome dell’area<input className={control} name="name" required maxLength={160} defaultValue={draft.name}/></label>
          {irrigating?<>
            <label>Data di riferimento<input className={control} name="effectiveOn" type="date" required
              min={location.year+'-01-01'} max={location.year+'-12-31'} defaultValue={draft.effectiveOn}/></label>
            <label>Apporto irriguo massimo (m³/ha)<input className={control} type="number" step="any" min="0.000001"
              name="maximumWater" required defaultValue={draft.maximumWater}/></label>
            <label>Periodo di riferimento<select className={control} name="waterPeriod" required defaultValue={draft.waterPeriod??''}>
              <option value="">Seleziona periodo</option><option value="intervento">Per intervento</option><option value="campagna">Per campagna</option>
            </select></label>
          </>:<label>Caratteristiche del suolo e riferimento all’analisi<input className={control} name="soil" required maxLength={500} defaultValue={draft.soil}/></label>}
          <label>Tipologia di impianto irriguo<input className={control} name="irrigation" required maxLength={200} defaultValue={draft.irrigation}/></label>
          <label>{irrigating?'Programma irriguo comune':'Piano di fertilizzazione comune'}<select className={control} name="plan" required defaultValue={draft.planId}>
            <option value="">Seleziona una programmazione</option>
            {plans.map(plan=><option key={plan.id} value={plan.id}>{plan.name}</option>)}
          </select></label>
          {!plans.length&&<p>{irrigating?'Nessun programma irriguo disponibile per la campagna.':'Nessun piano di fertilizzazione disponibile per la campagna.'}</p>}
          <fieldset className="space-y-2 sm:col-span-2">
            <legend className="font-semibold">Unità produttive della stessa coltura</legend>
            {units.map(unit=><label key={unit.id} className="block">
              <input type="checkbox" name="unit" value={unit.id} defaultChecked={draft.unitIds.includes(unit.id)}/>
              {' '}{unit.fields.name} · {unit.fields.crop}{unit.fields.variety&&' / '+unit.fields.variety} · {unit.fields.start} – {unit.fields.end}
            </label>)}
            {!units.length&&<Link className="underline" href={notebookHref({...location,detail:'unita'})}>Apri Unità produttive</Link>}
          </fieldset>
          <button className={primary} disabled={busy||!canSave||!plans.length||!units.length}>Salva area omogenea</button>
        </fieldset>
      </form>:<>
        {!visible.length&&<p>Nessuna area omogenea per questa selezione.</p>}
        <ul className="divide-y">{visible.map(area=><li key={area.id} className="space-y-2 py-3">
          <h5 className="font-semibold">{area.name}</h5>
          <p>Piano · {planById.get(area.planId)?.name??remoteById.get(area.id)?.scheduleName??'Programmazione non disponibile'}</p>
          {irrigating&&<p>Data di riferimento · {area.effectiveOn??'Da indicare'} · {remoteById.has(area.id)?'Registro condiviso':'Salvata nel browser'}</p>}
          {irrigating&&remoteById.get(area.id)?.recordedAt&&<p>Registrata il · {new Intl.DateTimeFormat('it-IT',{dateStyle:'short',timeZone:'Europe/Rome'}).format(new Date(remoteById.get(area.id)!.recordedAt))}</p>}
           {irrigating ? <p>Apporto massimo · {area.maximumWater?.toLocaleString('it-IT')} m³/ha per {area.waterPeriod}</p> : <p>Suolo · {area.soil}</p>}<p>Impianto irriguo · {area.irrigation}</p>
          <ul>{area.unitIds.map(id=>{
            const unit=unitById.get(id)
            return <li key={id}>{unit?<Link className="underline" href={notebookHref({...location,year:unit.year,parcel:unit.parcel,detail:'unita:'+unit.id})}>
              {unit.fields.name} · {unit.fields.crop}
            </Link>:remoteById.get(area.id)?.units.find(item=>item.id===id)?.name??'Unità produttiva non disponibile'}</li>
          })}</ul>
          {!readOnly&&key&&<button className={secondary} type="button" onClick={()=>{setError('');setNotice('');setDraftRevision(remoteById.get(area.id)?.revision??shared.rows?.find(item=>item.id===area.id)?.revision??0);setDraft(area)}}>Modifica area</button>}
        </li>)}</ul>
      </>}
    </section>
  } catch{return <p role="alert">Il registro delle aree omogenee o delle unità produttive non è leggibile.</p>}
}
