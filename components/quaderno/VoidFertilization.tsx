'use client'

import { useState } from 'react'
import { planClient } from './PlanList'
import { control, secondary } from './FarmProfileForm'

export function VoidFertilization({garden, operation, refresh}: {
  garden: string
  operation: string
  refresh: () => void
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  return <details className="my-3 rounded-lg border p-3">
    <summary className="cursor-pointer">Storna fertilizzazione</summary>
    <p>Il registro escluderà l’intero intervento. Solo i prodotti scaricati saranno reintegrati alla data originale. Lo storico conserverà i movimenti e il motivo.</p>
    <form className="mt-2 flex flex-wrap items-end gap-3" onSubmit={async event => {
      event.preventDefault()
      if (busy) return
      const reason = String(new FormData(event.currentTarget).get('reason') ?? '').trim()
      if (!reason) return setError('Indica il motivo dello storno.')
      setBusy(true)
      setError('')
      try {
        const {error} = await planClient().rpc('void_notebook_fertilization', {
          p_garden: garden, p_operation: operation, p_reason: reason,
        })
        if (error) throw error
        refresh()
      } catch {
        setError('Storno non confermato. Verifica il registro prima di riprovare.')
      } finally {
        setBusy(false)
      }
    }}>
      <label>Motivo dello storno<input className={control} name="reason" required maxLength={150} disabled={busy}/></label>
      <button className={secondary} disabled={busy} type="submit">Conferma storno</button>
      {error && <p role="alert">{error}</p>}
    </form>
  </details>
}
