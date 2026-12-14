'use client'

import {saveLedger} from '@/services/notebookLedger'

import { currentStockQuantity } from '@/services/notebookStock'

import { useRef, useState, type FormEvent } from 'react'
import { fertilizerReasons, fertilizerUnits, type FertilizerMovement } from '@/services/notebookFertilizers'
import { control, primary, secondary } from './FarmProfileForm'
import { useFertilizerStock } from './useFertilizerStock'

export function FertilizerStock({ enabled, threshold, garden, today, year, period }: { period:{from:string;to:string}; enabled: boolean; threshold: number; garden: string; today: string; year: number }) {
  const store = useFertilizerStock(garden)
  const [action, setAction] = useState<'Carico' | 'Scarico'>('Carico')
  const [selected, setSelected] = useState('')
  const [showEmpty, setShowEmpty] = useState(false)
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState('')
  const [failure, setFailure] = useState('')
  const lock = useRef(false)
  const retry = useRef<{ key: string; move: FertilizerMovement } | null>(null)
  if (store.error)
    return (
      <p role="alert">
        {store.error}{' '}
        <button className={secondary} onClick={store.refresh}>
          Riprova
        </button>
      </p>
    )
  if (!store.data) return <p role="status">Caricamento delle giacenze fertilizzanti…</p>
  const { rows, blocked, conflicts, movements, pending } = store.data
  const receipt = action === 'Carico'
  const choices = receipt ? rows : rows.filter((row) => row.quantity > 0)
  const row = choices.find((r) => r.id === selected)
  const create = receipt && selected === 'new'
  const visible = rows.filter((r) => showEmpty || currentStockQuantity(r.quantity,threshold) !== 0)
  const history = movements
    .filter((m) => m.date>=period.from&&m.date<=period.to)
    .sort((a, b) => b.date.localeCompare(a.date))

  async function run(work: () => Promise<void>, message: string) {
    if (lock.current) return
    lock.current = true
    setBusy(true)
    setFeedback('')
    setFailure('')
    try {
      await work()
      setFeedback(message)
    } catch (e) {
      setFailure(e instanceof Error ? e.message : 'Registrazione non confermata.')
    } finally {
      lock.current = false
      setBusy(false)
    }
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    const values = new FormData(form)
    const get = (name: string) => String(values.get(name) || '').trim()
    void run(
      async () => {
        if (!create && !row) throw Error('Seleziona un prodotto in inventario.')
        const key = JSON.stringify([garden, action, selected, ...values.entries()])
        if (retry.current?.key !== key) {
          retry.current = {
            key,
            move: {
              id: crypto.randomUUID(),
              inventoryId: row?.id ?? crypto.randomUUID(),
              product: row?.fertilizer_name ?? get('product'),
              unit: (row?.quantity_unit ?? get('unit')) as FertilizerMovement['unit'],
              date: get('date'),
              reason: receipt ? 'Carico' : (get('reason') as FertilizerMovement['reason']),
              quantity: Number(get('quantity')),
              reference: get('reference'),
              notes: get('notes'),
              ...(create
                ? {
                    newProduct: {
                      type: get('type') as NonNullable<FertilizerMovement['newProduct']>['type'],
                      sector: get('sector'),
                      expiry: get('expiry'),
                    },
                  }
                : {}),
            },
          }
        }
        await store.save(retry.current.move, today)
        retry.current = null
        form.reset()
        setSelected('')
      },
      receipt ? 'Carico registrato.' : 'Scarico registrato.',
    )
  }
  return (
    <section className="space-y-4">
      <h3 className="text-lg font-semibold">Magazzino fertilizzanti</h3>
      <p>
        {store.cloud
          ? 'Registro aziendale dei movimenti.'
          : 'Il saldo comprende l’inventario dell’orto e i movimenti registrati in questo browser per il tuo account.'}
      </p>
      {store.data.localWarning && <p role="alert">{store.data.localWarning}</p>}
      {!!conflicts.length && (
        <p role="alert">
          Inventario modificato. Verifica unità e disponibilità di {conflicts.join(', ')} prima di movimentare
          queste voci.
        </p>
      )}
      {enabled && !!pending.length && (
        <button
          className={secondary}
          disabled={busy}
          onClick={() => void run(store.transfer, 'Trasferimento completato.')}
        >
          Trasferisci al database i movimenti locali ({pending.length})
        </button>
      )}
      {feedback && <p role="status">{feedback}</p>}
      {failure && <p role="alert">{failure}</p>}
      {enabled && <><div className="flex flex-wrap gap-2">
        {(['Carico', 'Scarico'] as const).map((item) => (
          <button
            key={item}
            disabled={busy}
            aria-pressed={action === item}
            className={action === item ? primary : secondary}
            onClick={() => {
              setAction(item)
              setSelected('')
              setFailure('')
              setFeedback('')
            }}
          >
            Nuovo {item.toLowerCase()}
          </button>
        ))}
      </div>
      {!receipt && !choices.length ? (
        <p>Nessun fertilizzante disponibile per lo scarico.</p>
      ) : (
        <form key={action} onSubmit={submit}>
          <fieldset disabled={busy} className="grid gap-3 sm:grid-cols-2">
            <legend className="font-semibold">{action} di fertilizzante</legend>
            <label>
              Voce di inventario
              <select
                className={control}
                name="inventory"
                value={selected}
                onChange={(e) => setSelected(e.target.value)}
                required
              >
                <option value="">Seleziona un prodotto</option>
                {choices.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.fertilizer_name} · {r.quantity} {r.quantity_unit}
                    {r.storage_location && ' · ' + r.storage_location}
                    {r.expiry_date && ' · scad. ' + r.expiry_date}
                  </option>
                ))}
                {receipt && <option value="new">Aggiungi nuovo prodotto</option>}
              </select>
            </label>
            {create && (
              <>
                <label>
                  Nome del fertilizzante
                  <input name="product" className={control} maxLength={200} required />
                </label>
                <label>
                  Tipo
                  <select name="type" className={control} defaultValue="" required>
                    <option value="">Seleziona il tipo</option>
                    <option value="organic">Organico</option>
                    <option value="mineral">Minerale</option>
                    <option value="chemical">Chimico</option>
                    <option value="mixed">Misto</option>
                  </select>
                </label>
                <label>
                  Unità
                  <select className={control} name="unit">
                    {fertilizerUnits.map((u) => (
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
                  <input className={control} name="expiry" type="date" />
                </label>
              </>
            )}
            <label>
              Data movimento
              <input
                className={control}
                name="date"
                type="date"
                defaultValue={today}
                max={today}
                min={row?.purchase_date || undefined}
                required
              />
            </label>
            <label>
              Quantità{row && ' (' + row.quantity_unit + ')'}
              <input
                className={control}
                name="quantity"
                type="number"
                step="0.01"
                min="0.01"
                max="99999999.99"
                required
              />
            </label>
            {!receipt && (
              <label>
                Causale
                <select className={control} name="reason">
                  {fertilizerReasons.slice(1).map((r) => (
                    <option key={r}>{r}</option>
                  ))}
                </select>
              </label>
            )}
            <label>
              Riferimento documento
              <input className={control} name="reference" maxLength={200} />
            </label>
            <label>
              Note
              <input className={control} name="notes" maxLength={200} />
            </label>
            <button className={primary} disabled={(!row && !create) || blocked.has(selected)}>
              Registra {action.toLowerCase()}
            </button>
          </fieldset>
        </form>
      )}
      </>}
      <h4 className="font-semibold">Giacenze fertilizzanti</h4>
      <label data-notebook-filters className="flex gap-2">
        <input type="checkbox" checked={showEmpty} onChange={(e) => setShowEmpty(e.target.checked)} />
        Includi giacenze a zero
      </label>
      {visible.length ? (
        <ul className="divide-y">
          {visible.map((r) => (
            <li key={r.id} className="py-2">
              <strong>{r.fertilizer_name}</strong> · {currentStockQuantity(r.quantity,threshold).toLocaleString('it-IT',{maximumSignificantDigits:15})} {r.quantity_unit}{' '}
              {r.storage_location && ' · ' + r.storage_location}{' '}
              {r.expiry_date && ' · Scadenza ' + r.expiry_date}
            </li>
          ))}
        </ul>
      ) : (
        <p>Nessuna giacenza per questa selezione.</p>
      )}
      <h4 className="font-semibold">Movimenti fertilizzanti · {year}</h4>
      {!!history.length&&<button className="underline" disabled={blocked.size>0||!!pending.length||!!conflicts.length} onClick={()=>saveLedger('fertilizzanti-'+year,[['ID','Inventario','Data','Prodotto','Causale','Quantità','Unità'],...history.map(m=>[m.id,m.inventoryId,m.date,m.product,m.reason,m.quantity,m.unit])])}>Scarica movimenti CSV</button>}
      {history.length ? (
        <ul className="divide-y">
          {history.map((m) => (
            <li key={m.id} className="py-2">
              {m.date} · {m.reason} · {m.product} · {m.quantity.toLocaleString('it-IT')} {m.unit}
              {m.reference && ' · ' + m.reference}
              {m.notes && ' · ' + m.notes}
            </li>
          ))}
        </ul>
      ) : (
        <p>Nessun movimento registrato nel {year}.</p>
      )}
    </section>
  )
}
