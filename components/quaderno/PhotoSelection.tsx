import Image from 'next/image'
import { useState } from 'react'
import { readPlantPhotoReport } from '@/types/plantPhotoReport'

export type FieldPhoto = {
  id:string; title:string; category:string; reference:string; created_at:string
  photo_bytes:number|null; photo_report:unknown; sha256:string
}

export default function PhotoSelection({rows,endpoint}:{rows:FieldPhoto[];endpoint:string}) {
  const [selected,setSelected]=useState<string[]>([])
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const photos=rows.filter(row=>row.category==='Fotografia di campo')
  const chosen=photos.filter(row=>selected.includes(row.id))
  const bytes=photos.reduce((sum,row)=>sum+(row.photo_bytes??0),0)
  async function download(){
    setBusy(true)
    setError('')
    try {
      const {zipSync,strToU8}=await import('fflate')
      const files:Record<string,Uint8Array>={}
      for(const row of chosen){
        const res=await fetch(endpoint+'&id='+row.id,{redirect:'error'})
        if(!res.ok) throw new Error()
        const data=await res.arrayBuffer()
        const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),b=>b.toString(16).padStart(2,'0')).join('')
        if(hash!==row.sha256) throw new Error()
        files[row.id+(res.headers.get('content-type')==='image/png'?'.png':'.jpg')]=new Uint8Array(data)
      }
      files['indice.json']=strToU8(JSON.stringify(chosen,null,2))
      const link=document.createElement('a')
      link.href=URL.createObjectURL(new Blob([Uint8Array.from(zipSync(files,{level:0})).buffer],{type:'application/zip'}))
      link.download='foto-quaderno.zip'
      link.click()
      setTimeout(()=>URL.revokeObjectURL(link.href),30000)
    } catch {setError('Download incompleto o integrità non confermata. Nessuno ZIP generato.')}
    finally {setBusy(false)}
  }
  if(!photos.length)return null
  return <section className="space-y-2 rounded-lg border p-3">
    <p>{photos.length} foto · {(bytes/1048576).toFixed(2)} MB misurati nella selezione dei filtri
      {photos.some(p=>!p.photo_bytes)&&' (dimensioni non disponibili per alcuni file)'}</p>
    <p>Seleziona due foto per confrontarle o fino a dieci per lo ZIP.</p>
    <div className="grid gap-3 sm:grid-cols-2">
      {photos.map(row=>{
        const report=readPlantPhotoReport(row.photo_report)
        const checked=selected.includes(row.id)
        return <article key={row.id}>
          <label><input type="checkbox" checked={checked} disabled={busy||(!checked&&chosen.length>=10)}
            onChange={()=>setSelected(ids=>checked?ids.filter(id=>id!==row.id):[...ids,row.id])}/> {row.title}</label>
          {report&&<details><summary>Analisi visiva</summary><p>{report.observation}</p>
            {report.hypotheses.map((h,i)=><p key={i}>{h.cause} · {h.check}</p>)}<p>{report.followUp}</p></details>}
        </article>
      })}
    </div>
    <div className="grid grid-cols-2 gap-2">{chosen.map(row=><figure key={row.id}>
      <Image unoptimized width={480} height={360} alt={row.title} src={endpoint+'&id='+row.id+'&preview=1'}/>
      <figcaption>{row.title}</figcaption></figure>)}</div>
    <button type="button" className="underline" disabled={busy||!chosen.length} onClick={download}>
      {busy?'Verifica integrità…':'Scarica ZIP fotografico ('+chosen.length+')'}</button>
    {error&&<p role="alert">{error}</p>}
  </section>
}
