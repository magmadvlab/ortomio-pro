'use client'

import { useEffect, useRef, useState } from 'react'
import { getSupabaseClient } from '@/config/supabase'
import { control, primary, registryError } from './FarmProfileForm'
import { directoryRows } from '@/services/notebookDirectory'
import { planClient } from './PlanList'
import { MinistryCatalog } from './MinistryCatalog'
import { useRegistrationDay } from './useRegistrationDay'

export function StockReceipt({ gardenId, onSaved }: { gardenId: string; onSaved: (date: string) => void }) {
  const today = useRegistrationDay()
  const pending = useRef<{ key: string; id: string } | null>(null)
  const [opened, setOpened] = useState(false)
  const [suppliers, setSuppliers] = useState<string[]>([])
  const [supplierError, setSupplierError] = useState(false)
  useEffect(() => {
    if (!opened) return
    let current = true
    const load = async () => directoryRows(planClient(), gardenId, 'certified_suppliers')
    load()
      .then((rows) => {
        if (current) {
          setSuppliers(rows.map((r) => r.name))
          setSupplierError(false)
        }
      })
      .catch(() => {
        if (current) setSupplierError(true)
      })
    return () => {
      current = false
    }
  }, [gardenId, opened])
  const [identity,setIdentity]=useState({product:'',registration:'',ingredient:''})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  return (
    <section className="space-y-4">
      <details onToggle={(e) => setOpened(e.currentTarget.open)} className="rounded-xl border bg-white p-4">
        <summary className="cursor-pointer font-semibold">Carica un nuovo lotto</summary>
        <MinistryCatalog onCopy={item=>setIdentity({product:item.name,registration:item.registration_number,ingredient:item.active_ingredient??''})}/>
        <form
          className="mt-4 grid gap-3 text-sm sm:grid-cols-2"
          onSubmit={async (e) => {
            e.preventDefault()
            if (busy) return
            const data = new FormData(e.currentTarget)
            const get = (key: string) => String(data.get(key) ?? '').trim()
            setBusy(true)
            setError('')
            try {
              const db = getSupabaseClient()
              const user = (await db?.auth.getUser())?.data.user
              if (!db || !user) throw new Error('Accedi di nuovo per continuare.')
              if (!get('product') || !get('lot') || !(Number(get('quantity')) > 0))
                throw new Error('Verifica prodotto, lotto e quantità.')
              const row = {
                garden_id: gardenId,
                user_id: user.id,
                product_name: get('product'),
                lot_code: get('lot'),
                registration_number: get('registration') || null,
                quantity: Number(get('quantity')),
                quantity_unit: get('unit'),
                expiry_date: get('expiry') || null,
                purchase_date: get('date'),
                active_ingredient: get('ingredient') || null,
                storage_location: get('sector') || null,
                notes: get('notes') || null,
                ...(get('supplier') && { receipt_supplier: get('supplier') }),
                ...(get('ddt') && { receipt_ddt: get('ddt') }),
                ...(get('invoice') && { receipt_invoice: get('invoice') }),
              }
              const key = JSON.stringify(row)
              if (pending.current?.key !== key) pending.current = { key, id: crypto.randomUUID() }
              const { error } = await db.from('phyto_inventory').insert({ ...row, id: pending.current.id })
              if (error && error.code !== '23505') {
                if (error.code === 'PGRST204')
                  throw Error('Aggiorna il database per registrare i dati del documento di carico.')
                throw error
              }
              if (error) {
                const saved = await db
                  .from('phyto_inventory')
                  .select('id')
                  .eq('garden_id', gardenId)
                  .eq('id', pending.current.id)
                  .maybeSingle()
                if (!saved.data) throw Error('Il lotto risulta già presente. Verifica le giacenze.')
              }
              onSaved(get('date'))
            } catch (e) {
              setError(registryError(e))
            } finally {
              setBusy(false)
            }
          }}
        >
          <label>
            Data operazione
            <input className={control} name="date" type="date" defaultValue={today} max={today} required />
          </label>
          <div>
            <label>
              Fornitore
              <input className={control} list="fornitori-carico" name="supplier" />
            </label>
            <datalist id="fornitori-carico">
              {[...new Set(suppliers)].map((name) => (
                <option key={name} value={name} />
              ))}
            </datalist>
            {supplierError && (
              <p role="status">Anagrafica fornitori non disponibile. Puoi inserire il nome.</p>
            )}
          </div>
          <label>
            Documento di carico / DDT
            <input className={control} name="ddt" />
          </label>
          <label>
            Numero fattura
            <input className={control} name="invoice" />
          </label>
          <label>
            Sostanza attiva
            <input className={control} name="ingredient" value={identity.ingredient} onChange={e=>setIdentity({...identity,ingredient:e.target.value})} />
          </label>
          <label>
            Settore di stoccaggio
            <input className={control} name="sector" />
          </label>
          <label>
            Note
            <input className={control} name="notes" />
          </label>
          <label>
            Prodotto
            <input className={control} name="product" value={identity.product} onChange={e=>setIdentity({...identity,product:e.target.value})} required />
          </label>
          <label>
            Autorizzazione ministeriale
            <input className={control} name="registration" value={identity.registration} onChange={e=>setIdentity({...identity,registration:e.target.value})} />
          </label>
          <label>
            Lotto
            <input className={control} name="lot" required />
          </label>
          <label>
            Scadenza
            <input className={control} type="date" name="expiry" />
          </label>
          <label>
            Quantità
            <input className={control} name="quantity" type="number" step="any" min="0" required />
          </label>
          <label>
            Unità
            <select className={control} name="unit">
              {['kg', 'g', 'L', 'ml'].map((u) => (
                <option key={u}>{u}</option>
              ))}
            </select>
          </label>
          {error && <p role="alert">{error}</p>}
          <button disabled={busy} className={primary}>
            Registra lotto
          </button>
        </form>
      </details>
    </section>
  )
}
