'use client'

import {useEffect,useState} from 'react'
import {readFarmNotes,type FarmNote} from '@/services/notebookFarmNotes'
import {planClient} from './PlanList'
import {control,primary} from './FarmProfileForm'

function NoteForm({farm,readOnly}:{farm:FarmNote;readOnly:boolean}){
  const [note,setNote]=useState(farm.ddt_default_note)
  const [saved,setSaved]=useState(note)
  const [busy,setBusy]=useState(false)
  const [message,setMessage]=useState('')
  return <form className="space-y-2" onSubmit={async event=>{
    event.preventDefault()
    if(busy||readOnly)return
    setBusy(true)
    try{
      const {error}=await planClient().from('farm_profiles').update({ddt_default_note:note.trim()})
        .eq('id',farm.id).select('id').single()
      if(error)throw error
      setSaved(note.trim());setNote(note.trim());setMessage('Nota aziendale salvata.')
    }catch{setMessage('Salvataggio della nota non riuscito.')}
    finally{setBusy(false)}
  }}>
    <label>Nota DDT · {farm.legal_name}<textarea className={control} maxLength={4000} value={note}
      disabled={readOnly||busy} onChange={event=>{setNote(event.target.value);setMessage('')}}/></label>
    {!readOnly&&<button className={primary} disabled={busy||note===saved}>Salva nota aziendale</button>}
    {message&&<p role="status">{message}</p>}
  </form>
}

export function FarmDispatchNotes({garden,readOnly}:{garden:string;readOnly:boolean}){
  const [farms,setFarms]=useState<FarmNote[]>()
  const [error,setError]=useState(false)
  useEffect(()=>{
    let active=true
    readFarmNotes(planClient(),garden).then(rows=>{if(active)setFarms(rows)},()=>{if(active)setError(true)})
    return ()=>{active=false}
  },[garden])
  return <section className="space-y-3"><h3 className="font-semibold">Note aziendali per i DDT</h3>
    <p>Il testo viene proposto sui nuovi documenti degli orti collegati alla stessa azienda.</p>
    {error&&<p role="alert">Lettura delle note aziendali non riuscita.</p>}
    {farms?.map(farm=><NoteForm key={farm.id} farm={farm} readOnly={readOnly}/>)}
    {farms?.length===0&&<p>Collega un appezzamento a un’azienda per configurare la nota.</p>}
  </section>
}
