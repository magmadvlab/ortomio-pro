'use client'

import type {CampaignPeriod} from '@/services/notebookCampaign'
import { useState } from 'react'
import { useAuth } from '@/packages/core/hooks/useAuth'
import { regionalNotebookPrintProfiles, type RegionalNotebookPrintProfile } from '@/services/notebookPrintProfiles'
import { control, primary, secondary } from './FarmProfileForm'
import { useProductionCycles } from './useProductionCycles'

export function NotebookRegionalExports({garden,period,parcel}: {garden:string;period:CampaignPeriod;parcel:string}) {
  const { user } = useAuth()
  const registry = useProductionCycles(garden,user?.id)
  const [region,setRegion] = useState<RegionalNotebookPrintProfile>('piemonte-sra24')
  const [from,setFrom] = useState(period.from)
  const [to,setTo] = useState(period.to)
  const [query,setQuery] = useState('')
  const [selected,setSelected] = useState<string[]>([])
  const valid = !!from && !!to && from <= to
  const eligible = valid ? (registry.cycles??[]).filter(cycle => (!parcel || cycle.parcel===parcel) &&
    cycle.fields.end>=from && cycle.fields.start<=to) : []
  const visible = eligible.filter(cycle => [cycle.fields.name,cycle.fields.code,cycle.fields.crop,cycle.fields.variety]
    .some(value=>value?.toLocaleLowerCase('it').includes(query.trim().toLocaleLowerCase('it'))))
  const ids = eligible.filter(cycle=>selected.includes(cycle.id)).map(cycle=>cycle.id)
  const params = new URLSearchParams({dataset:'campaign_notebook',profile:region,garden_id:garden,from,to})
  for (const id of ids) params.append('cycle',id)

  return <section className="space-y-4">
    <h2 className="text-xl font-semibold">Esportazioni Regione</h2>
    <p>Genera un prospetto di supporto con i cicli selezionati e le operazioni registrate nel periodo.</p>
    <div data-notebook-filters className="grid gap-3 sm:grid-cols-3">
      <label>Regione<select className={control} value={region}
        onChange={event=>setRegion(event.target.value as RegionalNotebookPrintProfile)}>
        {Object.entries(regionalNotebookPrintProfiles).map(([id,label])=><option key={id} value={id}>{label}</option>)}
      </select></label>
      <label>Dal<input className={control} type="date" value={from} onChange={event=>setFrom(event.target.value)}/></label>
      <label>Al<input className={control} type="date" value={to} onChange={event=>setTo(event.target.value)}/></label>
    </div>
    {region==='piemonte-sra24' && <a className="underline" href="https://www.regione.piemonte.it/web/temi/fondi-progetti-europei/sviluppo-rurale-piemonte/complemento-regionale-per-sviluppo-rurale-2023-2027-csr/sra24-aca24-pratiche-agricoltura-precisione">Modelli ufficiali SRA24 della Regione Piemonte</a>}
    {!valid && <p role="alert">Indica un periodo valido.</p>}
    {registry.error ? <p role="alert">Lettura delle unità produttive non riuscita. <button className={secondary} onClick={registry.refresh}>Riprova</button></p>
      : !registry.cycles ? <p role="status">Caricamento delle unità produttive…</p> : valid && <>
        <label data-notebook-filters className="block max-w-sm">Nome, codice, coltura o varietà<input className={control}
          type="search" value={query} onChange={event=>setQuery(event.target.value)}/></label>
        <fieldset className="space-y-2">
          <legend className="font-semibold">Unità produttive da includere</legend>
          {visible.map(cycle => <label key={cycle.id} className="block">
            <input type="checkbox" checked={selected.includes(cycle.id)} onChange={event=>setSelected(current =>
              event.target.checked ? [...current,cycle.id] : current.filter(id=>id!==cycle.id))}/>
            {' '}{cycle.fields.name} · {cycle.fields.crop} · {cycle.fields.start} – {cycle.fields.end}
          </label>)}
          {!visible.length && <p>Nessun ciclo corrisponde ai filtri.</p>}
        </fieldset>
        <p role="status">{ids.length} unità selezionate per il periodo indicato.</p>
        {ids.length>100 && <p role="alert">Seleziona al massimo 100 unità produttive per esportazione.</p>}
        {ids.length>0 && ids.length<=100
          ? <a className={primary} href={'/api/export/pdf?'+params}>Genera prospetto PDF</a>
          : <button className={primary} disabled>Genera prospetto PDF</button>}
      </>}
  </section>
}
