'use client'

import { useEffect, useState } from 'react'
import { getSupabaseClient } from '@/config/supabase'
import { canCopyProduct, ministryUrl, type OfficialProduct } from '@/services/ministryCatalog'

const dateIt=(date:string)=>date.split('-').reverse().join('/')
const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Rome'}).format(new Date())

function useProducts(value:string) {
  const term=value.trim()
  const [results,setResults]=useState<{term:string;items:OfficialProduct[];error?:string}>()
  const enabled=term.length>=2 || /^[0-9]$/.test(term)
  useEffect(()=>{
    if(!enabled) return
    let current=true
    const timer=setTimeout(async()=>{
      try {
        const db=getSupabaseClient()
        if(!db) throw Error()
        const {data,error}=await db.rpc('search_phyto_catalog',{p_term:term})
        if(error) throw error
        if(current) setResults({term,items:data??[]})
      } catch {
        if(current) setResults({term,items:[],error:'Catalogo non disponibile. Verifica la fonte ministeriale.'})
      }
    },300)
    return ()=>{current=false;clearTimeout(timer)}
  },[term,enabled])
  if(!enabled) return {items:[],message:''}
  if(results?.term!==term) return {items:[],message:'Ricerca in corso…'}
  return {items:results.items,message:results.error || (results.items.length?'':'Nessuna corrispondenza nel catalogo.')}
}

function Source({date}:{date?:string}) {
  return <a className="text-teal-900 underline" href={ministryUrl} target="_blank" rel="noreferrer">Ministero della Salute{date?' · '+dateIt(date):''} · IODL 2.0 ↗</a>
}

function Details({item}:{item:OfficialProduct}) {
  return <>
    <p className="font-semibold">{item.name} · n. {item.registration_number}</p>
    <p>{item.status} · Scadenza {item.authorization_expires?dateIt(item.authorization_expires):'non indicata'}
      {item.revoked_from && ' · Revoca dal '+dateIt(item.revoked_from)}</p>
    <p className="break-words text-xs">{item.active_ingredient||'Sostanza attiva non indicata'}</p>
  </>
}

export function MinistryCatalog({onCopy}:{onCopy:(product:OfficialProduct)=>void}) {
  const [term,setTerm]=useState('')
  const {items,message}=useProducts(term)
  return <section className="space-y-2 rounded-xl border border-teal-200 bg-teal-50 p-4 text-sm">
    <label data-notebook-filters className="block font-semibold text-teal-950">Cerca nel catalogo ministeriale
      <input className="mt-2 block w-full rounded-lg border border-gray-300 bg-white px-3 py-2 font-normal" type="search"
        placeholder="Nome o numero di registrazione" maxLength={100} value={term} onChange={e=>setTerm(e.target.value)}/>
    </label>
    <p className="text-xs"><Source date={items[0]?.source_date}/> · Verifica l’etichetta aggiornata e gli impieghi autorizzati.</p>
    {message && <p role="status">{message}</p>}
    {!!items.length && <>
      <p>La selezione sostituisce nome, numero e sostanza attiva nel modulo. Verifica gli altri campi prima di salvare.</p>
      <ul className="max-h-64 divide-y overflow-y-auto rounded-lg bg-white">{items.map(item=>
        <li key={item.registration_number} className="space-y-1 break-words p-3">
          <Details item={item}/>
          {canCopyProduct(item,today()) ?
            <button type="button" className="rounded-lg bg-teal-800 px-3 py-2 text-white" onClick={()=>{onCopy(item);setTerm('')}}>Compila con {item.name}</button> :
            <p className="text-xs font-medium text-amber-900">Solo consultazione · Verifica stato, scadenza e dati mancanti.</p>}
        </li>)}</ul>
      {items.length===20 && <p>Primi 20 risultati. Affina la ricerca o usa il numero.</p>}
    </>}
  </section>
}

export function ProductStatus({number}:{number:string}) {
  const valid=/^[0-9]{1,6}$/.test(number.trim())
  const {items,message}=useProducts(valid?number:'')
  const item=items[0]
  if(!valid) return null
  return <div role="status" className="rounded-lg border bg-white p-3 text-sm sm:col-span-2">
    {item && <Details item={item}/>}
    {message && <p>{message}</p>}
    {item && !canCopyProduct(item,today()) && <p className="font-semibold text-amber-900">Verifica lo stato del prodotto prima di procedere.</p>}
    <p className="mt-1 text-xs"><Source date={item?.source_date}/> · Stato dell’ultima edizione disponibile. Verifica l’etichetta.</p>
  </div>
}
