'use client'

import { useEffect,useState } from 'react'
import Link from 'next/link'
import type { NotebookRow } from '@/services/campaignNotebookService'
import { notebookHref,type NotebookLocation } from '@/services/workspaceNavigation'
import { planClient } from './PlanList'
import { NotebookCadastre } from './NotebookCadastre'
import { CycleReferences } from './CycleReferences'
import { HomogeneousPlanAreas } from './HomogeneousPlanAreas'
import { ProductionUnitCycles } from './ProductionUnitCycles'
import { secondary } from './FarmProfileForm'

type Context={plots:NotebookRow[];plans:{id:string;name:string}[];canCreate:boolean;canEdit:boolean;nutritionRead:boolean;nutritionCreate:boolean;nutritionEdit:boolean}
export function AssignedNotebook({location}:{location:NotebookLocation}){
  const [context,setContext]=useState<Context>()
  const [error,setError]=useState(false)
  const [retry,setRetry]=useState(0)
  useEffect(()=>{
    let active=true
    setError(false)
    Promise.resolve(planClient().rpc('notebook_planning_context',{p_garden:location.garden,p_campaign:location.year})).then(({data,error})=>{
      if(active){if(error||!data)setError(true);else setContext(data)}
    },()=>{if(active)setError(true)})
    return ()=>{active=false}
  },[location.garden,location.year,retry])
  if(error)return <p role="alert">Lettura della delega non riuscita. <button onClick={()=>setRetry(n=>n+1)}>Riprova</button></p>
  if(!context)return <p role="status">Caricamento dei registri assegnati…</p>
  const data={farm_parcels:context.plots}
  const readOnly=!context.canCreate&&!context.canEdit
  const detail=location.detail.split(':')[0]
  return <section className="space-y-4">
    <h2 className="text-xl font-semibold">Registri condivisi</h2>
    <nav className="flex flex-wrap gap-2">{[['catasto','Catasto'],['unita','Unità produttive'],['successioni','Rotazioni catastali'],...(context.nutritionRead?[['fertilizzazione','Aree di fertilizzazione']]:[])].map(([key,label])=>
      <Link key={key} className={secondary} href={notebookHref({...location,tab:'Piano di coltivazione',detail:key})}>{label}</Link>)}</nav>
    {detail==='unita'?<ProductionUnitCycles location={location} data={data} entries={[]} farmHref="/app/quaderno" readOnly={readOnly}/>:
      detail==='successioni'?<CycleReferences location={location} cadastralParcels={context.plots} readOnly={readOnly}/>:
      detail==='fertilizzazione'&&context.nutritionRead?<HomogeneousPlanAreas location={location} plans={context.plans} readOnly={!context.nutritionCreate&&!context.nutritionEdit}/>:
      <NotebookCadastre location={location} data={data} readOnly={readOnly}/>}
  </section>
}
