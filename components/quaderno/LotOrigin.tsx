'use client'
import {useState} from 'react'
import {lotPath} from '@/services/notebookOrigin'
import {planPages} from '@/services/cultivationPlan'
import {planClient} from './PlanList'
import {control,secondary} from './FarmProfileForm'

type Origin={photo:string;proof:string;mark:string;name:string;photoReference?:string;proofReference?:string}
type Doc={id:string;title:string;category:string;reference:string|null;supersedes:string|null;valid_until:string|null;valid_from:string|null}
const table='notebook_production_dispatch_lines'
export function LotOrigin({product,garden,dispatch,source,year,readOnly,date}:{product:string;garden:string;dispatch:string;source:string;year:number;readOnly:boolean;date:string}){
 const [qr,setQr]=useState('')
 const [docs,setDocs]=useState<Doc[]>([])
 const [history,setHistory]=useState<{details:Origin;revision:number}[]>()
 const [busy,setBusy]=useState(false)
 const [status,setStatus]=useState('')
 const latest=history?.[0]
 const url='/api/quaderno/documents?garden='+encodeURIComponent(garden)+'&id='
 async function load(){
   setStatus('');setBusy(true)
   try{
     const db=planClient()
     const [documents,revisions]=await Promise.all([
       planPages(offset=>db.from('notebook_documents').select('id,title,category,reference,supersedes,valid_from,valid_until').eq('garden_id',garden).order('id').range(offset,offset+99)),
       planPages(offset=>db.from('notebook_supplements').select('revision,details').eq('garden_id',garden)
         .eq('source_table',table).eq('source_id',dispatch).eq('item',source).order('revision',{ascending:false}).range(offset,offset+99))])
     setDocs(documents)
     setHistory(revisions)
   }catch{setStatus('Impossibile leggere i documenti del lotto.')}
   finally{setBusy(false)}
 }
 const current=docs.filter(d=>!docs.some(v=>v.supersedes===d.id))
 const proofs=current.filter(d=>d.category==='Altra prova'&&d.reference?.trim()&&d.valid_from&&d.valid_from<=date&&d.valid_until&&d.valid_until>=date)
 const photos=current.filter(d=>d.category==='Fotografia di campo')
 return <details className="my-2 rounded border p-2 print:hidden">
   <summary className="cursor-pointer">QR privato e documenti di origine</summary>
   <p>Accesso riservato agli utenti autorizzati. Il codice non contiene nomi, note né immagini.</p>
   <button className={secondary} onClick={async()=>{
     try{const QR=await import('qrcode'); setQr(await QR.toDataURL(window.location.origin+lotPath(garden,year,dispatch,source),{width:360,margin:4}))}
     catch{setStatus('QR non disponibile.')}
   }}>Genera QR</button>
   {qr&&<a href={qr} download={'lotto-'+dispatch+'-'+source.replace(':','-')+'.png'}><img alt="QR del lotto" width="220" height="220" src={qr}/>Scarica PNG</a>}
   <button className={secondary} disabled={busy} onClick={load}>Leggi documenti e revisioni</button>
   {history?.map(({details:r,revision})=><p key={revision}>Revisione {revision} · {r.mark||'Nessun marchio'} {r.name} {r.photoReference} {r.proofReference}
     {[r.photo,r.proof].filter(Boolean).map(id=><a className="ml-2 underline" key={id} href={url+encodeURIComponent(id)}>{docs.find(d=>d.id===id)?.title||'Allegato'}{!current.some(d=>d.id===id)&&' (storico)'}</a>)}</p>)}
   {history&&!readOnly&&<form key={latest?.revision||0} className="my-3 grid gap-2" onSubmit={async e=>{
     e.preventDefault()
     const values=Object.fromEntries(new FormData(e.currentTarget))
     if(values.mark&&(!String(values.name).trim()||!proofs.some(d=>d.id===values.proof))){setStatus('Per il marchio indica denominazione e prova valida alla data del DDT.');return}
     if(!values.mark){values.name='';values.proof=''}
     if(values.photo&&(!values.photoRights||!String(values.photoReference).trim())){setStatus('Conferma i diritti e indica il riferimento della foto.');return}
     if(!values.photo){delete values.photoRights;delete values.photoReference}
     if(values.mark){values.certifiedProduct=product;values.sourceKey=source}
     else delete values.proofReference
     setBusy(true)
     try{
       const {error}=await planClient().rpc('save_notebook_supplement',{p_garden:garden,p_table:table,p_id:dispatch,p_item:source,p_previous:latest?.revision??0,p_details:values})
       if(error)throw error
       await load()
     }catch{setStatus('Salvataggio non riuscito. Rileggi le revisioni prima di riprovare.')}
     finally{setBusy(false)}
   }}>
     <p>Associa solo fotografie autorizzate e attestazioni pertinenti del fascicolo. La dichiarazione resta interna e non modifica il DDT.</p>
     <label>Foto del territorio<select className={control} name="photo" defaultValue={latest?.details.photo}><option value="">Nessuna</option>{photos.map(d=><option key={d.id} value={d.id}>{d.title}</option>)}</select></label>
     <label><input type="checkbox" name="photoRights" value="confirmed"/> Confermo il diritto di usare la foto per questa partita</label>
     <label>Riferimento autorizzazione foto<input className={control} name="photoReference" maxLength={200}/></label>
     <label>Marchio dichiarato<select name="mark" className={control} defaultValue={latest?.details.mark}><option value="">Nessuno</option>{['DOP','IGP','STG'].map(m=><option key={m}>{m}</option>)}</select></label>
     <label>Denominazione<input name="name" className={control} maxLength={200} defaultValue={latest?.details.name}/></label>
     <label>Documento di prova<select className={control} name="proof" defaultValue={latest?.details.proof}><option value="">Seleziona</option>{proofs.map(d=><option key={d.id} value={d.id}>{d.title} · {d.reference}</option>)}</select></label>
     <label>Riferimento attestazione per {product} (categoria Altra prova, con inizio e fine validità)<input className={control} name="proofReference" maxLength={200}/></label>
     <button className={secondary} disabled={busy}>Registra dichiarazione</button>
   </form>}
   <p role="status">{status}</p>
 </details>
}
