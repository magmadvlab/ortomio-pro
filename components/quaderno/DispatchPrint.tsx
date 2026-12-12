'use client'

import {useEffect,useState} from 'react'
import {createPortal} from 'react-dom'

type Dispatch = {
  ddt_number:number; ddt_year:number; dispatched_on:string; destination:string
  qualification:string; other_document:string; notes:string; share_notes:boolean
}
type Line = {
  source_key:string; product:string; variety:string|null; quantity:number; unit:string
  packages:number|null; intended_use:string; parcel_names:string[]; harvest_on:string
}

export function DispatchPrint({document:ddt,lines}:{document:Dispatch;lines:Line[]}) {
  const [printing,setPrinting]=useState(false)
  useEffect(()=>{
    if(!printing)return
    const done=()=>setPrinting(false)
    window.addEventListener('afterprint',done)
    window.print()
    return ()=>window.removeEventListener('afterprint',done)
  },[printing])

  return <>
    <button type="button" className="underline print:hidden" onClick={()=>setPrinting(true)}>Stampa DDT</button>
    {printing && createPortal(<article className="notebook-ddt-print">
      <h1>Documento di trasporto {ddt.ddt_number}/{ddt.ddt_year}</h1>
      <p>Data · {ddt.dispatched_on}</p>
      <p>Destinatario · {ddt.destination}</p>
      <p>Qualifica · {ddt.qualification}</p>
      {ddt.other_document && <p>Altro documento fiscale · {ddt.other_document}</p>}
      <h2>Prodotti</h2>
      <ul>{lines.map(line=><li key={line.source_key}>
        <strong>{line.product}</strong> · {line.quantity.toLocaleString('it-IT',{maximumFractionDigits:9})} {line.unit}
        {line.packages!==null && ' · '+line.packages+' colli'}
        <p>{[line.variety,line.intended_use,...line.parcel_names,'Raccolta del '+line.harvest_on].filter(Boolean).join(' · ')}</p>
      </li>)}</ul>
      {ddt.share_notes && ddt.notes.trim() && <section><h2>Nota</h2><p className="whitespace-pre-wrap">{ddt.notes}</p></section>}
    </article>,document.body)}
  </>
}
