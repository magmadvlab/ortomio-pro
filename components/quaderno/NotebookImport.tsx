'use client'

import { useState } from 'react'
import { getSupabaseClient } from '@/config/supabase'
import { previewImport, readCsv, readWorkbook } from '@/services/notebookImport'
import { primary } from './FarmProfileForm'

export function NotebookImport({garden,today,refresh}:{garden:string;today:string;refresh:()=>void}){
  const [lines,setLines]=useState<ReturnType<typeof previewImport>>([])
  const [sha,setSha]=useState('')
  const [message,setMessage]=useState('')
  const [busy,setBusy]=useState(false)
  const [done,setDone]=useState(false)
  async function read(file?:File){
    setLines([]);setMessage('');setSha('');setDone(false)
    if(!file)return
    setBusy(true)
    try{
      if(file.size>2*1024*1024||!file.size||!/[.](csv|xlsx)$/i.test(file.name))throw new Error('Scegli CSV o XLSX fino a 2 MB.')
      const bytes=new Uint8Array(await file.arrayBuffer())
      const rows=/xlsx$/i.test(file.name)?await readWorkbook(bytes):readCsv(new TextDecoder('utf-8',{fatal:true}).decode(bytes))
      const results=previewImport(rows,today)
      if(!results.length)throw new Error('Il file è vuoto.')
      setSha(Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join(''))
      setLines(results)
    }catch(error){setMessage(error instanceof Error?error.message:'File non leggibile.')}finally{setBusy(false)}
  }
  async function save(){
    const db=getSupabaseClient()
    if(!db||busy||!sha)return
    setBusy(true)
    const result=[]
    try{
      for(const line of lines){
        if(line.error){result.push(line);continue}
        const {data,error}=await db.rpc('import_notebook_treatment',{p_garden:garden,p_sha:sha,p_row:line.row})
        result.push({...line,error:error?'Salvataggio non confermato':data==='inserted'?'Importato':data==='duplicate'?'Già importato':'Possibile duplicato. Verifica e rettifica la riga originale.'})
      }
      setLines(result);setDone(true);setMessage('Controlla gli esiti prima di aggiornare il Quaderno.')
    }catch{setMessage('Importazione interrotta. Riprova con lo stesso file.')}finally{setBusy(false)}
  }
  return <details className="mb-4 rounded-xl border p-4 text-sm">
    <summary className="cursor-pointer font-semibold">Importa trattamenti su superfici agricole</summary>
    <p className="my-2">Usa un ID stabile per intervento. CSV UTF-8 o primo foglio XLSX, fino a 500 righe. Date come testo gg/mm/aaaa. Le scorte restano invariate.</p>
    <a className="underline" href="/schemas/import-trattamenti.csv" download>Scarica modello</a>
    <input className="my-3 block max-w-full" type="file" aria-label="Registro da importare" disabled={busy} accept=".csv,.xlsx" onChange={e=>void read(e.target.files?.[0])}/>
    <div className="max-h-60 overflow-auto">{lines.map(({row,line,error})=><p className="border-b py-2" key={line}>{line} · {row.id} · {row.date} · {row.crop} · {row.product} · {row.dose} {row.unit} · {row.area} m² <strong>{error}</strong></p>)}</div>
    <p role="status">{busy?'Operazione in corso…':message}</p>
    {done?<button className={primary} onClick={refresh}>Aggiorna Quaderno</button>:!!lines.length&&<button disabled={busy||!lines.some(l=>!l.error)} className={primary} onClick={save}>Conferma importazione di {lines.filter(l=>!l.error).length} righe valide</button>}
  </details>
}
