'use client'

import {saveLedger} from '@/services/notebookLedger'
import { useRef, useState } from 'react'
import type { PhytoInventoryItemDB } from '@/types'
import { directoryRows } from '@/services/notebookDirectory'
import { planPages } from '@/services/cultivationPlan'
import { PlanList, planClient } from './PlanList'
import { control, primary } from './FarmProfileForm'

const reasons = { reso: 'Reso', smaltimento: 'Smaltimento', altro: 'Altro scarico' }

export function StockLedger({ garden, year, receipts, period }: { garden: string; year: number; receipts: boolean; period:{from:string;to:string} }) {
  return (
    <PlanList
      title={receipts ? 'Elenco carichi' : 'Elenco scarichi manuali'}
      empty={'Nessun movimento registrato nel ' + year + '.'}
      load={() =>
        planPages((offset) => {
          const q = planClient()
            .from('notebook_stock_movements')
            .select('*')
            .eq('garden_id', garden)
            .gte('operation_date', period.from)
            .lte('operation_date', period.to)
          return (receipts ? q.eq('reason', 'carico') : q.neq('reason', 'carico'))
            .order('operation_date', { ascending: false })
            .order('id')
            .range(offset, offset + 99)
        })
      }
    >
      {(rows) => (
        <div><button className="underline" onClick={()=>saveLedger((receipts?'carichi-':'scarichi-manuali-')+year,
          [['ID','Data','Prodotto','Lotto','Causale','Quantità','Unità','Documento'],...rows.map(r=>[r.id,r.operation_date,r.product_name,r.lot_code,r.reason,r.quantity,r.unit,r.ddt])])}>Scarica movimenti CSV</button>
        <ul className="divide-y">
          {rows.map((row) => (
            <li className="py-2" key={row.id}>
              <strong>
                {row.operation_date} · {row.product_name}
              </strong>{' '}
              · {row.lot_code || 'Lotto non indicato'} · {row.quantity} {row.unit}
              <p>
                {[
                  reasons[row.reason as keyof typeof reasons],
                  row.supplier,
                  row.ddt && 'DDT ' + row.ddt,
                  row.invoice && 'Fattura ' + row.invoice,
                  row.operator_name,
                  row.equipment_name,
                  row.notes,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            </li>
          ))}
        </ul></div>
      )}
    </PlanList>
  )
}

export function WithdrawStock({
  garden,
  items,
  today,
  onSaved,
}: {
  garden: string
  items: PhytoInventoryItemDB[]
  today: string
  onSaved: (date: string) => void
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const pending = useRef<{ key: string; id: string } | null>(null)
  const lots = items.filter((item) => item.quantity > 0)
  if (!lots.length) return <p>Nessun lotto disponibile per uno scarico.</p>
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault()
        if (busy) return
        const form = new FormData(e.currentTarget)
        const args = {
          p_garden: garden,
          p_lot: String(form.get('lot')),
          p_quantity: Number(form.get('quantity')),
          p_operator: form.get('operator') || null,
          p_equipment: form.get('equipment') || null,
          p_date: String(form.get('date')),
          p_reason: String(form.get('reason')),
          p_notes: String(form.get('notes')).trim() || null,
        }
        const key = JSON.stringify(args)
        if (pending.current?.key !== key) pending.current = { key, id: crypto.randomUUID() }
        setBusy(true)
        setError('')
        try {
          const { error } = await planClient().rpc('withdraw_notebook_stock', {
            ...args,
            p_id: pending.current.id,
          })
          if (error) {
            if (error.message.includes('insufficient_stock'))
              throw Error('La quantità supera la giacenza disponibile.')
            if (error.message.includes('before_purchase'))
              throw Error('Lo scarico precede la data di acquisto del lotto.')
            if (error.code === 'PGRST202')
              throw Error('Aggiorna il database per abilitare lo scarico manuale.')
            throw Error('Scarico non confermato. Controlla l’elenco prima di cambiare i dati.')
          }
          onSaved(args.p_date)
        } catch (e) {
          setError(e instanceof Error ? e.message : 'Scarico non confermato.')
        } finally {
          setBusy(false)
        }
      }}
    >
      <fieldset disabled={busy} className="grid gap-3 sm:grid-cols-2">
        <legend className="mb-2 font-semibold">Nuovo scarico manuale</legend>
        <label>
          Lotto
          <select className={control} name="lot" required>
            {lots.map((item) => (
              <option key={item.id} value={item.id}>
                {item.product_name} · {item.lot_code || 'Senza codice'} · {item.quantity}{' '}
                {item.quantity_unit || item.unit}
              </option>
            ))}
          </select>
        </label>
        <label>
          Quantità nell’unità del lotto
          <input className={control} type="number" step="any" min="0.000000001" name="quantity" required />
        </label>
        <label>
          Data operazione
          <input className={control} type="date" name="date" defaultValue={today} max={today} required />
        </label>
        <label>
          Tipo di scarico
          <select className={control} name="reason">
            {Object.entries(reasons).map(([v, t]) => (
              <option key={v} value={v}>
                {t}
              </option>
            ))}
          </select>
        </label>
        <PlanList
          title="Risorse aziendali"
          empty="Nessun operatore o macchinario in anagrafica."
          load={async () => {
            const [operators, equipment] = await Promise.all([
              directoryRows(planClient(), garden, 'farm_operators'),
              directoryRows(planClient(), garden, 'farm_equipment'),
            ])
            return [{ operators, equipment }]
          }}
        >
          {([{ operators, equipment }]) => (
            <div className="grid gap-3">
              <label>
                Operatore
                <select className={control} name="operator">
                  <option value="">Non indicato</option>
                  {operators.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Macchinario
                <select className={control} name="equipment">
                  <option value="">Non indicato</option>
                  {equipment.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          )}
        </PlanList>
        <label>
          Note
          <input className={control} name="notes" maxLength={1000} />
        </label>
        <button className={primary}>Registra scarico</button>
        {error && <p role="alert">{error}</p>}
      </fieldset>
    </form>
  )
}
