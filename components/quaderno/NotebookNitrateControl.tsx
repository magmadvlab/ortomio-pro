import type {NotebookData,NotebookEntry} from '@/services/campaignNotebookService'
import {notebookNitrateControl} from '@/services/notebookNitrateControl'

const fmt=(n:number)=>n.toLocaleString('it-IT',{maximumFractionDigits:4})

export function NotebookNitrateControl({entries,parcel,logs}:{entries:NotebookEntry[];parcel:string;logs:NotebookData['fertilizer_application_logs']}){
  const plots=notebookNitrateControl(entries,parcel,logs)
  return <section aria-label="Controllo nitrati" className="mb-4 space-y-3 rounded-xl border p-4 text-sm">
    <h2 className="font-semibold">Nitrati · Azoto da reflui per appezzamento</h2>
    <p>Il calcolo considera i prodotti identificati come reflui nella campagna selezionata e la superficie effettivamente interessata.</p>
    <p>Il prospetto per campo non verifica la media aziendale. Per confermare un movimento apri la concimazione e scegli «Dati integrativi e storico».</p>
    {!plots.length && <p>Nessun intervento con reflui identificati nella selezione.</p>}
    {plots.map(plot=><div key={plot.id} className="border-t pt-2">
      <h3 className="font-semibold">{plot.name}</h3>
      <p>Azoto da reflui per ettaro · {plot.kgPerHa===null?'n.d.':fmt(plot.kgPerHa)+' kg N/ha'}</p>
      <p>{plot.incomplete?'Azoto documentato (parziale)':'Azoto da reflui'} · {plot.hasKnown?fmt(plot.kg)+' kg N':'n.d.'}</p>
      <p>Superficie effettiva unica · {plot.area===null?'n.d.':fmt(plot.area/10000)+' ha'}</p>
      {plot.area===null && plot.passes.every(p=>p.areaSqm!==null) && <p>Sovrapposizione delle superfici parziali sconosciuta.</p>}
      {plot.incomplete && <p className="break-words text-amber-900">Confronto sospeso · {[...new Set(plot.passes.flatMap(p=>p.issues))].join(' · ')}</p>}
      <details><summary>Interventi ({plot.passes.length})</summary><ul>{plot.passes.map(pass=>
        <li className="break-words" key={pass.sourceId}>{pass.date} · {pass.incomplete?'n.d.':fmt(pass.kg)+' kg N'}
          {pass.areaSqm!==null && ' · '+fmt(pass.areaSqm)+' m²'}{[...pass.reviews,...pass.issues].map(issue=>' · '+issue).join('')}</li>
      )}</ul></details>
    </div>)}
  </section>
}
