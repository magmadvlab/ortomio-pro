import {useState} from 'react'
import {getSupabaseClient} from '@/config/supabase'
import {planPages} from '@/services/cultivationPlan'

type Choice={share_id:string;photo_id:string;plant_id:string;plant_code:string|null;photo_type:string;captured_at:string;linked:boolean}
export function SeasonPhotos({garden,table,ids}:{garden:string;table:string;ids:string[]}){
  const [choices,setChoices]=useState<Choice[]>([])
  const [message,setMessage]=useState('')
  const [busy,setBusy]=useState(false)
  const [selected,setSelected]=useState('')
  async function load(){
    const db=getSupabaseClient()
    if(!db)return
    setBusy(true)
    try{
      const data=await planPages<Choice>(offset=>db.from('season_photo_choices').select('*')
        .eq('garden_id',garden).eq('parent_operation_table',table).in('parent_operation_id',ids)
        .order('share_id').order('photo_id').range(offset,offset+99))
      setChoices(data)
      setSelected('')
      setMessage(data.length?'Seleziona solo una foto di cui hai verificato l’episodio.':'Nessuna foto associabile alle piante dell’intervento.')
    }catch{setMessage('Foto non disponibili.')}
    finally{setBusy(false)}
  }
  const choice=choices.find(c=>c.photo_id+c.share_id===selected)
  async function change(){
    const db=getSupabaseClient()
    if(!db||!choice||busy)return
    setBusy(true)
    const key={garden_id:garden,photo_id:choice.photo_id,share_id:choice.share_id}
    try{
      const query=db.from('season_photo_links')
      const {error}=await (choice.linked?query.delete().match(key):query.insert(key)).select('photo_id').single()
      if(error)throw error
      setChoices([])
      setMessage('Collegamento aggiornato. Riapri il confronto per rileggere le fonti.')
    }catch{setMessage('Collegamento non verificato. Ricarica le foto.')}
    finally{setBusy(false)}
  }
  return <div className="my-2 print:hidden">
    <button type="button" className="underline" disabled={busy} onClick={load}>Verifica foto delle piante</button>
    <p role="status">{message}</p>
    {!!choices.length&&<select aria-label="Foto dell’episodio" className="block w-full rounded border p-2" value={selected} onChange={e=>setSelected(e.target.value)}>
      <option value="">Scegli una foto</option>
      {choices.map(c=><option key={c.photo_id+c.share_id} value={c.photo_id+c.share_id}>
        {c.plant_code||c.plant_id} · {c.captured_at} · {c.photo_type} · {c.photo_id}
      </option>)}
    </select>}
    {choice&&<button type="button" className="underline" disabled={busy} onClick={change}>{choice.linked?'Rimuovi solo il collegamento':'Conferma collegamento foto'}</button>}
  </div>
}
