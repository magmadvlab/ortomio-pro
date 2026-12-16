'use client'
import {useState} from 'react'
import type {Garden} from '@/types'
import type {BundleInput} from '@/services/notebookBundle'

export function NotebookBundle({gardens,selection}:{gardens:Garden[];selection:Omit<BundleInput,'ids'>}){
  const [ids,setIds]=useState<string[]>([])
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState(false)
  async function download(){
    if(busy)return
    setBusy(true);setError(false)
    try{
      const {notebookBundle}=await import('@/services/notebookBundle')
      const zip=await notebookBundle({...selection,ids})
      const link=document.createElement('a')
      link.href=URL.createObjectURL(new Blob([new Uint8Array(zip)],{type:'application/zip'}))
      link.download='ortomio-'+selection.dataset+'-'+selection.from+'-'+selection.to+'.zip'
      link.click()
      setTimeout(()=>URL.revokeObjectURL(link.href),30000)
    }catch{setError(true)}finally{setBusy(false)}
  }
  return <details className="rounded-lg border bg-white p-5">
    <summary className="cursor-pointer font-semibold">Riunisci i file di più orti</summary>
    <p className="my-3 text-sm">Seleziona solo gli orti della stessa azienda. Lo ZIP contiene un JSON esteso per orto e un indice di verifica. Il periodo impostato sopra vale per tutti. Controlla che la selezione sia completa. Gli allegati originali restano separati.</p>
    <fieldset disabled={busy} className="space-y-2">
      <legend className="font-medium">{selection.from} – {selection.to} · {selection.includeVoided?'annullati inclusi':'solo righe valide'}</legend>
      {gardens.map(g=><label key={g.id} className="block"><input type="checkbox" checked={ids.includes(g.id)}
        onChange={event=>setIds(event.target.checked?[...ids,g.id]:ids.filter(id=>id!==g.id))}/> {g.name} {g.archivedAt?'(archiviato)':''}</label>)}
      <button type="button" className="rounded-lg bg-emerald-800 px-4 py-3 text-white disabled:opacity-50"
        disabled={ids.length<2||!selection.from||!selection.to||selection.from>selection.to} onClick={download}>
        {busy?'Verifica dei file…':'Scarica ZIP degli orti selezionati ('+ids.length+')'}
      </button>
    </fieldset>
    {error && <p role="alert">Archivio non creato. Verifica gli accessi e riprova. Nessun file parziale è stato scaricato.</p>}
  </details>
}
