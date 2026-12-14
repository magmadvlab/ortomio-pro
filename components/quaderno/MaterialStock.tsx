'use client'

import {materialLedger,saveLedger} from '@/services/notebookLedger'
import { currentStockQuantity } from '@/services/notebookStock'

import { useRef, useState, type FormEvent } from 'react'
import {
  materialCategories,
  materialUnits,
  remainingAmount,
  stockAmount,
  type MaterialCategory,
  type MaterialLot,
} from '@/services/notebookMaterials'
import { useNotebookMaterials } from './useNotebookMaterials'
import { primary, secondary, control } from './FarmProfileForm'

type Inventory = ReturnType<typeof useNotebookMaterials>
type Props = { enabled:boolean; threshold:number; category: MaterialCategory; today: string; garden: string }

export function MaterialStock({ enabled, threshold, category, today, garden }: Props) {
  const store = useNotebookMaterials(garden)
  if (store.loading) return <p role="status">Caricamento dei lotti…</p>
  if (store.error)
    return (
      <p role="alert">
        {store.error}{' '}
        {store.cloud && (
          <button className={secondary} onClick={store.refresh}>
            Riprova
          </button>
        )}
      </p>
    )
  return <MaterialRegister key={store.key + category} {...{ enabled, threshold, category, today, store }} />
}

function MaterialRegister({
  enabled,
  threshold,
  category,
  today,
  store,
}: {
  enabled: boolean
  threshold: number
  category: MaterialCategory
  today: string
  store: Inventory
}) {
  const lots = store.lots.filter((lot) => lot.category === category)
  const pending = store.pending.filter((lot) => lot.category === category)
  const available = lots.filter((lot) => remainingAmount(lot) > 0)
  const [includeEmpty, setIncludeEmpty] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const locked = useRef(false)
  const request = useRef({ key: '', id: '' })
  const quantity = (milli: number) => (milli / 1000).toLocaleString('it-IT', { maximumFractionDigits: 3 })
  const balance = (lot: MaterialLot) => currentStockQuantity(remainingAmount(lot)/1000,threshold)
  const current = lots.filter(lot => includeEmpty || balance(lot) !== 0)
  const actions = lots
    .flatMap((lot) => [
      {
        id: lot.id,
        date: lot.date,
        type: 'Carico',
        lot,
        amount: lot.amount,
        note: [lot.supplier, lot.document].filter(Boolean).join(' · '),
      },
      ...lot.exits.map((exit) => ({
        id: exit.id,
        date: exit.date,
        type: exit.reason,
        lot,
        amount: exit.amount,
        note: exit.notes,
      })),
    ])
    .sort((a, b) => b.date.localeCompare(a.date))

  async function run(work: () => Promise<void>, success: string) {
    if (locked.current) return
    locked.current = true
    setBusy(true)
    setError('')
    setMessage('')
    try {
      await work()
      request.current = { key: '', id: '' }
      setMessage(success)
    } catch (e) {
      setError(
        e instanceof Error && e.name === 'Error'
          ? e.message
          : 'Salvataggio non confermato. Controlla i dati e lo spazio disponibile.',
      )
    } finally {
      locked.current = false
      setBusy(false)
    }
  }
  function submit(event: FormEvent<HTMLFormElement>, receipt: boolean) {
    event.preventDefault()
    const form = event.currentTarget
    const values = new FormData(form)
    const get = (name: string) => String(values.get(name) ?? '').trim()
    void run(
      async () => {
        const key = JSON.stringify([receipt, ...values.entries()])
        if (key !== request.current.key) request.current = { key, id: crypto.randomUUID() }
        const shared = { id: request.current.id, date: get('date'), amount: stockAmount(get('quantity')) }
        if (receipt) {
          const lot: MaterialLot = {
            ...shared,
            category,
            product: get('product'),
            code: get('code'),
            unit: get('unit'),
            expiry: get('expiry'),
            sector: get('sector'),
            supplier: get('supplier'),
            document: get('document'),
            exits: [],
          }
          await store.receive(lot, today)
        } else {
          const lot = available.find((l) => l.id === get('lot'))
          if (!lot) throw Error('Seleziona un lotto disponibile.')
          const reason = get('reason')
          if (reason !== 'Impiego' && reason !== 'Reso' && reason !== 'Smaltimento')
            throw Error('Seleziona la causale.')
          await store.withdraw(lot, { ...shared, reason, notes: get('notes') }, today)
        }
        form.reset()
      },
      receipt ? 'Carico registrato.' : 'Scarico registrato.',
    )
  }
  return (
    <section className="space-y-4">
      <h3 className="text-lg font-semibold">{materialCategories[category]}</h3>
      <p className="text-sm">
        {store.cloud
          ? 'Archivio aziendale su Supabase.'
          : 'I movimenti di questo orto sono salvati in questo browser per il tuo account.'}
      </p>
      {store.cloud && store.localError && <p role="alert">{store.localError}</p>}
      {enabled && store.cloud && pending.length > 0 && (
        <button
          className={secondary}
          disabled={busy}
          onClick={() =>
            void run(() => store.importCategory(category), 'Trasferimento dei lotti completato.')
          }
        >
          Trasferisci al database i lotti di questo browser ({pending.length})
        </button>
      )}
      {message && <p role="status">{message}</p>}
      {error && <p role="alert">{error}</p>}
      {enabled && <details className="rounded-xl border p-3">
        <summary className="cursor-pointer font-semibold">Nuovo carico</summary>
        <form onSubmit={(e) => submit(e, true)}>
          <fieldset disabled={busy} className="mt-4 grid gap-3 sm:grid-cols-2">
            <label>
              Data di carico
              <input className={control} name="date" type="date" max={today} defaultValue={today} required />
            </label>
            <label>
              Prodotto
              <input className={control} name="product" maxLength={200} required pattern=".*\S.*" />
            </label>
            <label>
              Codice lotto
              <input className={control} name="code" maxLength={200} required pattern=".*\S.*" />
            </label>
            <label>
              Quantità
              <input className={control} name="quantity" type="number" step="0.001" min="0.001" required />
            </label>
            <label>
              Unità
              <select className={control} name="unit">
                {materialUnits(category).map((u) => (
                  <option key={u}>{u}</option>
                ))}
              </select>
            </label>
            <label>
              Settore di stoccaggio
              <input className={control} name="sector" maxLength={200} />
            </label>
            <label>
              Scadenza
              <input className={control} type="date" name="expiry" />
            </label>
            <label>
              Fornitore
              <input className={control} name="supplier" maxLength={200} />
            </label>
            <label>
              Riferimento documento
              <input className={control} name="document" maxLength={200} />
            </label>
            <button className={primary}>Registra carico</button>
          </fieldset>
        </form>
      </details>}
      {enabled && !!available.length && (
        <details className="rounded-xl border p-3">
          <summary className="cursor-pointer font-semibold">Nuovo scarico</summary>
          <form onSubmit={(e) => submit(e, false)}>
            <fieldset disabled={busy} className="mt-4 grid gap-3 sm:grid-cols-2">
              <label>
                Lotto
                <select className={control} name="lot" required>
                  {available.map((lot) => (
                    <option key={lot.id} value={lot.id}>
                      {lot.product} · {lot.code} · {lot.date} · {lot.sector} ·{' '}
                      {quantity(remainingAmount(lot))} {lot.unit}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Data di scarico
                <input
                  className={control}
                  name="date"
                  type="date"
                  defaultValue={today}
                  max={today}
                  required
                />
              </label>
              <label>
                Quantità nell’unità del lotto
                <input className={control} type="number" name="quantity" min="0.001" step="0.001" required />
              </label>
              <label>
                Causale
                <select className={control} name="reason">
                  {['Impiego', 'Reso', 'Smaltimento'].map((r) => (
                    <option key={r}>{r}</option>
                  ))}
                </select>
              </label>
              <label>
                Note
                <input className={control} name="notes" maxLength={200} />
              </label>
              <button className={primary}>Registra scarico</button>
            </fieldset>
          </form>
        </details>
      )}
      <h4 className="font-semibold">Giacenze attuali</h4>
      <label data-notebook-filters className="flex gap-2">
        <input type="checkbox" checked={includeEmpty} onChange={(e) => setIncludeEmpty(e.target.checked)} />
        Includi giacenze a zero
      </label>
      {current.length ? (
        <ul className="divide-y">
          {current.map((lot) => (
            <li key={lot.id} className="py-2">
              <strong>{lot.product}</strong> · {lot.code} · {balance(lot).toLocaleString('it-IT',{maximumFractionDigits:3})} {lot.unit}
              <p>{[lot.sector, lot.expiry && 'Scadenza ' + lot.expiry].filter(Boolean).join(' · ')}</p>
            </li>
          ))}
        </ul>
      ) : (
        <p>Nessun lotto per questa selezione.</p>
      )}
      <h4 className="font-semibold">Movimenti</h4>
      <button className={secondary} disabled={!lots.length||!!pending.length||!!store.localError} onClick={()=>{
        try{saveLedger(category+'-'+today,materialLedger(lots))}catch{setError('Verifica i saldi prima di esportare.')}
      }}>Scarica tutti i movimenti e saldi per lotto (CSV)</button>
      {actions.length ? (
        <ul className="divide-y">
          {actions.map((row) => (
            <li key={row.id} className="py-2">
              {row.date} · {row.type} · {row.lot.product} · {row.lot.code} · {quantity(row.amount)}{' '}
              {row.lot.unit} {row.note && ' · ' + row.note}
            </li>
          ))}
        </ul>
      ) : (
        <p>Nessun movimento registrato.</p>
      )}
    </section>
  )
}
