'use client'

import { useState } from 'react'
import { canCopyProduct, catalogNumber } from '@/services/ministryCatalog'
import type { PhytoBatch, PhytoProductLine, PhytoShare } from '@/types/nutrition'
import type { PhytoInventoryItemDB } from '@/types'
import { control, secondary } from './FarmProfileForm'
import { useCatalogProducts } from './MinistryCatalog'

type Lots = PhytoInventoryItemDB[]
export function Shares({lots,registration,shares,change}:{lots:Lots; registration?:string; shares:PhytoShare[]; change:(value:PhytoShare[])=>void}) {
  const available=lots.filter(l=>registration && catalogNumber(l.registration_number||'')===catalogNumber(registration))
  return <div className="space-y-2">
    {shares.map(({lot,quantity},i)=>{
      const selected=available.find(l=>l.id===lot)
      const update=(patch:Partial<PhytoShare>)=>change(shares.map((s,n)=>n===i?{...s,...patch}:s))
      return <div className="grid gap-2 sm:grid-cols-3" key={i}>
        <label>Lotto {i+1}<select className={control} value={lot} onChange={e=>update({lot:e.target.value,quantity:0})}>
          <option value="">Seleziona lotto</option>
          {available.map(l=><option key={l.id} value={l.id}>{l.lot_code || l.id.slice(0,8)} · {l.quantity} {l.quantity_unit||l.unit}</option>)}
        </select></label>
        <label>Quantità {selected?.quantity_unit||selected?.unit}<input type="number" step="any" min="0" className={control}
          value={quantity||''} onChange={e=>update({quantity:Number(e.target.value)})}/></label>
        <button type="button" className={secondary} onClick={()=>change(shares.filter((_,n)=>n!==i))}>Rimuovi quota</button>
      </div>
    })}
    <button type="button" className={secondary} onClick={()=>change([...shares,{lot:'',quantity:0}])}>Aggiungi lotto</button>
    {(!shares.length||shares.some(s=>!available.some(l=>l.id===s.lot)||!(s.quantity>0)))&&
      <p className="text-amber-900">Quote incomplete. Gli scarichi di tutto l’intervento resteranno sospesi.</p>}
  </div>
}

function ExtraProduct({product,lots,stock,update,remove}:{product:PhytoProductLine;lots:Lots;stock:boolean;update:(p:Partial<PhytoProductLine>)=>void;remove:()=>void}) {
  const [query,setQuery]=useState('')
  const {items,message,more}=useCatalogProducts(query)
  const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Rome'}).format(new Date())
  return <div className="space-y-2 border-t pt-3">
    {product.registration ? <p><b>{product.name}</b> · {product.registration} · {product.ingredient}</p> :
      <><label>Nome, principio attivo o autorizzazione<input className={control} value={query} onChange={e=>setQuery(e.target.value)}/></label>
        {message&&<p>{message}</p>}
        {items.map(item=><button type="button" className={secondary} key={item.registration_number} disabled={!canCopyProduct(item,day)}
          onClick={()=>update({registration:item.registration_number,name:item.name,ingredient:item.active_ingredient||''})}>
          {item.name} · {item.registration_number} · {item.active_ingredient} · {item.status}</button>)}
        {more&&<button type="button" className={secondary} onClick={more}>Altri risultati</button>}</>}
    <div className="grid gap-2 sm:grid-cols-2">
      <label>Categoria<select className={control} value={product.reason} onChange={e=>update({reason:e.target.value})}>
        <option value="pest_control">Parassiti</option><option value="disease_control">Malattie</option>
        <option value="weed_control">Infestanti</option><option value="growth_regulation">Regolazione crescita</option>
      </select></label>
      <label>Avversità<input className={control} value={product.pest} onChange={e=>update({pest:e.target.value})}/></label>
      <label>Dose<input className={control} type="number" step="any" min="0" value={product.dose||''} onChange={e=>update({dose:Number(e.target.value)})}/></label>
      <label>Unità<select className={control} value={product.unit} onChange={e=>update({unit:e.target.value})}>
        {Object.entries({kg_per_ha:'kg/ha',l_per_ha:'L/ha',g_per_liter:'g/L',ml_per_liter:'ml/L',g_per_sqm:'g/m²',ml:'ml',g:'g',L:'L',kg:'kg'}).map(([v,t])=><option key={v} value={v}>{t}</option>)}
      </select></label>
    </div>
    {stock&&<Shares lots={lots} shares={product.shares} registration={product.registration} change={shares=>update({shares})}/>}
    <button className={secondary} type="button" onClick={remove}>Rimuovi prodotto</button>
  </div>
}

export function PhytoBatchFields({lots,registration,stock,value,disabled,change,initialLot}:{
  lots:Lots; registration?:string; stock:boolean; value?:PhytoBatch|null; disabled:boolean
  change:(b:PhytoBatch|null)=>void; initialLot?:string|null
}) {
  const batch=value??{shares:[{lot:initialLot||'',quantity:0}],products:[]}
  const products=batch.products
  return <fieldset disabled={disabled} className="col-span-full space-y-3">
    {value&&<>
      <legend className="font-semibold">Un intervento · {products.length+1} prodotti · {new Set([...batch.shares,...products.flatMap(p=>p.shares)].map(s=>s.lot).filter(Boolean)).size} lotti</legend>
      {stock&&<><p>Primo prodotto. Indica la quantità complessiva prelevata da ciascun lotto.</p>
        <Shares lots={lots} shares={batch.shares} registration={registration} change={shares=>change({...batch,shares})}/></>}
      {products.map((p,i)=><ExtraProduct key={i} product={p} lots={lots} stock={stock}
        update={patch=>change({...batch,products:products.map((v,n)=>n===i?{...v,...patch}:v)})}
        remove={()=>change({...batch,products:products.filter((_,n)=>n!==i)})}/>)}
    </>}
    {stock&&!value&&<button type="button" className={secondary} onClick={()=>change(batch)}>Ripartisci tra lotti</button>}
    {value&&!products.length&&<button type="button" className={secondary} onClick={()=>change(null)}>Torna al lotto singolo</button>}
    <button type="button" className={secondary} onClick={()=>change({...batch,products:[...products,{
      registration:'',name:'',ingredient:'',reason:'pest_control',dose:0,unit:'l_per_ha',pest:'',shares:[]
    }]})}>Aggiungi prodotto</button>
  </fieldset>
}
