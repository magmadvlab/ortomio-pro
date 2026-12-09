'use client'

import Link from 'next/link'
import { directoryTab } from '@/services/notebookDirectory'
import { notebookHref } from '@/services/workspaceNavigation'
import { useState } from 'react'
import { getSupabaseClient } from '@/config/supabase'
import { control, primary, registryError } from './FarmProfileForm'
import type { PhytoInventoryItemDB } from '@/types'

export function NotebookStock({gardenId,items,refresh}:{gardenId:string;items:PhytoInventoryItemDB[];refresh:()=>void}) {
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  return <section className="space-y-4">
    <h2 className="text-xl font-semibold">Magazzino fitosanitari</h2>
    <Link className="underline" target="_blank" rel="noreferrer" href={notebookHref({garden:gardenId,tab:directoryTab,detail:'certified_suppliers'})}>Apri anagrafica fornitori</Link>
    <details className="rounded-xl border bg-white p-4"><summary className="cursor-pointer font-semibold">Carica un nuovo lotto</summary>
      <form className="mt-4 grid gap-3 text-sm sm:grid-cols-2" onSubmit={async e=>{
        e.preventDefault()
        const data=new FormData(e.currentTarget)
        const get=(key:string)=>String(data.get(key)??'').trim()
        setBusy(true)
        setError('')
        try {
          const db=getSupabaseClient()
          const user=(await db?.auth.getUser())?.data.user
          if(!db || !user) throw new Error('Accedi di nuovo per continuare.')
          if (!get('product') || !get('lot') || !(Number(get('quantity'))>0)) throw new Error('Verifica prodotto, lotto e quantità.')
          const {error}=await db.from('phyto_inventory').insert({garden_id:gardenId,user_id:user.id,product_name:get('product'),
            lot_code:get('lot'),registration_number:get('registration')||null,quantity:Number(get('quantity')),quantity_unit:get('unit'),expiry_date:get('expiry')||null})
          if(error) throw error
          refresh()
        }catch(e){setError(registryError(e))}finally{setBusy(false)}
      }}>
        <label>Prodotto<input className={control} name="product" required/></label>
        <label>Autorizzazione ministeriale<input className={control} name="registration"/></label>
        <label>Lotto<input className={control} name="lot" required/></label>
        <label>Scadenza<input className={control} type="date" name="expiry"/></label>
        <label>Quantità<input className={control} name="quantity" type="number" step="any" min="0" required/></label>
        <label>Unità<select className={control} name="unit">{['kg','g','L','ml'].map(u=><option key={u}>{u}</option>)}</select></label>
        {error && <p role="alert">{error}</p>}
        <button disabled={busy} className={primary}>Registra lotto</button>
      </form>
    </details>
    {!items.length && <p>Nessun lotto registrato per questo orto.</p>}
    {items.map(i=><div key={i.id} className="flex flex-wrap justify-between gap-2 border-b py-3"><span>{i.product_name} · {i.lot_code || 'Lotto non indicato'} {i.expiry_date && ' · Scadenza ' + i.expiry_date}</span><strong>{i.quantity} {i.quantity_unit || i.unit}</strong></div>)}
  </section>
}
