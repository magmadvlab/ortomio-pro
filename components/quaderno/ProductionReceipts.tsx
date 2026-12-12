'use client'

import { useCallback, useRef, useState, type FormEvent } from 'react'
import { planPages } from '@/services/cultivationPlan'
import { control, primary, secondary } from './FarmProfileForm'
import { planClient, PlanList } from './PlanList'

const textFields = [
  ['supplier', 'Fornitore / origine', true],
  ['product', 'Produzione agricola', true],
  ['lot_code', 'Codice lotto del fornitore', true],
  ['document', 'DDT o altro documento'],
  ['variety', 'Varietà / cultivar'],
  ['intended_use', 'Impiego'],
] as const

type Receipt = {
  id: string; received_on: string; supplier: string; product: string; lot_code: string; document: string
  variety: string; intended_use: string; quantity: number; unit: string; notes: string
}

export function ProductionReceipts({garden, year, today, readOnly}: {
  garden: string; year: number; today: string; readOnly: boolean
}) {
  const [creating, setCreating] = useState(false)
  const [saving, setSaving] = useState(false)
  const [revision, setRevision] = useState(0)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [filters, setFilters] = useState({year: String(year), query: ''})
  const request = useRef<{key: string; id: string}>()
  const pending = useRef(false)
  const load = useCallback(async () => await planPages(offset => planClient()
    .from('notebook_production_receipts')
    .select('id,received_on,supplier,product,lot_code,document,variety,intended_use,quantity,unit,notes')
    .eq('garden_id', garden).order('received_on', {ascending:false}).order('id').range(offset, offset+99)) as Receipt[], [garden])

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending.current || readOnly) return
    pending.current = true
    setSaving(true)
    setError('')
    try {
      const input = Object.fromEntries([...new FormData(event.currentTarget)].map(([key, value]) => [key, String(value).trim()]))
      if (textFields.some(([key,,required]) => required && !input[key]) || !input.unit || !input.date ||
        input.date > today || !Number.isFinite(Number(input.quantity)) || Number(input.quantity) <= 0) {
        throw Error('Verifica data, origine, prodotto, lotto, quantità e unità.')
      }
      const key = JSON.stringify(input)
      if (request.current?.key !== key) request.current = {key, id: crypto.randomUUID()}
      const result = await planClient().rpc('save_notebook_production_receipt', {
        p_garden: garden, p_id: request.current.id, p_input: input,
      })
      if (result.error) throw Error(result.error.message)
      request.current = undefined
      setFilters({year: input.date.slice(0,4), query: ''})
      setRevision(value => value + 1)
      setCreating(false)
      setNotice('Partita in ingresso registrata.')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Salvataggio non riuscito.')
    } finally {
      pending.current = false
      setSaving(false)
    }
  }

  return <section className="space-y-4">
    <h3 className="text-lg font-semibold">Produzioni in ingresso</h3>
    {!readOnly && !creating && <button className={primary} onClick={() => {
      setNotice('')
      setCreating(true)
    }}>Nuova partita in ingresso</button>}
    {notice && <p role="status">{notice}</p>}
    {error && <p role="alert">{error}</p>}
    {creating ? <form className="space-y-3" onSubmit={save}>
      <fieldset className="grid gap-3 sm:grid-cols-2" disabled={saving}>
        <label>Data<input name="date" className={control} max={today}
          defaultValue={today.startsWith(String(year)) ? today : ''} type="date" required/></label>
        {textFields.map(([key,label,required]) => <label key={key}>{label}
          <input name={key} className={control} required={required} maxLength={200}/>
        </label>)}
        <label>Quantità caricata<input name="quantity" className={control} type="number" step="any" min="0.000000001" required/></label>
        <label>Unità di misura<input name="unit" className={control} maxLength={25} required/></label>
        <label className="sm:col-span-2">Descrizione / note<textarea name="notes" className={control} maxLength={4000}/></label>
      </fieldset>
      <div className="flex flex-wrap gap-2">
        <button className={primary} disabled={saving}>Salva partita in ingresso</button>
        <button type="button" className={secondary} disabled={saving} onClick={() => {
          setCreating(false)
          setError('')
        }}>Annulla</button>
      </div>
    </form> : <PlanList title="Partite registrate" load={load} key={revision} renderEmpty>
      {rows => {
        const years = [...new Set([String(year), ...rows.map(row => row.received_on.slice(0,4))])].sort().reverse()
        const query = filters.query.trim().toLocaleLowerCase('it')
        const filtered = rows.filter(row => (!filters.year || row.received_on.startsWith(filters.year + '-')) &&
          (!query || [row.product,row.supplier,row.variety,row.lot_code,row.document].some(value => value.toLocaleLowerCase('it').includes(query))))
        return <>
          <div data-notebook-filters className="flex flex-wrap items-end gap-3">
            <label>Prodotto, fornitore, lotto o DDT<input className={control} type="search" value={filters.query}
              onChange={event => setFilters({...filters,query:event.target.value})}/></label>
            <label>Anno<select className={control} value={filters.year}
              onChange={event => setFilters({...filters,year:event.target.value})}>
              <option value="">Qualsiasi</option>{years.map(value => <option key={value}>{value}</option>)}
            </select></label>
          </div>
          {filtered.length ? <ul className="divide-y">{filtered.map(row => <li key={row.id} className="py-2">
            <details>
              <summary>{row.received_on} · {row.product} · {row.quantity} {row.unit} · {row.supplier}</summary>
              <dl className="grid gap-2 p-2 text-sm sm:grid-cols-2">
                {[['Lotto fornitore',row.lot_code],['Documento',row.document],['Varietà / cultivar',row.variety],
                  ['Impiego',row.intended_use],['Note',row.notes]].map(([label,value]) => value &&
                    <div key={label}><dt className="font-medium">{label}</dt><dd className="whitespace-pre-wrap">{value}</dd></div>)}
              </dl>
            </details>
          </li>)}</ul> : <p>Nessuna partita in ingresso trovata per i criteri impostati.</p>}
        </>
      }}
    </PlanList>}
  </section>
}
