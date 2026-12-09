'use client'

import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import type { PhytoInventoryItemDB } from '@/types'
import { planPages } from '@/services/cultivationPlan'
import { stockBySector, type FertilizerStockRow } from '@/services/notebookStock'
import { planClient } from './PlanList'
import { primary, secondary } from './FarmProfileForm'
import styles from './StockStatement.module.css'

export function readFertilizerStock(garden: string): Promise<FertilizerStockRow[]> {
  return planPages((offset) =>
    planClient()
      .from('fertilizer_inventory')
      .select('id,fertilizer_name,quantity,quantity_unit,expiry_date,storage_location')
      .eq('garden_id', garden)
      .order('fertilizer_name')
      .order('id')
      .range(offset, offset + 99),
  )
}

export function StockStatement({
  garden,
  gardenName,
  items,
  today,
  printable,
}: {
  garden: string
  gardenName: string
  items: PhytoInventoryItemDB[]
  today: string
  printable: boolean
}) {
  const [fertilizers, setFertilizers] = useState<FertilizerStockRow[]>()
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [includeEmpty, setIncludeEmpty] = useState(false)

  useEffect(() => {
    let current = true
    setFailed(false)
    setFertilizers(undefined)
    readFertilizerStock(garden)
      .then((rows) => {
        if (current) setFertilizers(rows)
      })
      .catch(() => {
        if (current) setFailed(true)
      })
    return () => {
      current = false
    }
  }, [garden, attempt])

  if (failed)
    return (
      <p role="alert">
        Lettura delle giacenze dei fertilizzanti non riuscita.{' '}
        <button className={secondary} onClick={() => setAttempt((n) => n + 1)}>
          Riprova
        </button>
      </p>
    )
  if (!fertilizers) return <p role="status">Caricamento delle giacenze…</p>
  const groups = stockBySector(items, fertilizers, includeEmpty)
  const report = (
    <article className={styles.report}>
      <h3 className="text-lg font-semibold">
        {printable ? 'Situazione magazzino' : 'Settori di stoccaggio'}
      </h3>
      <p>
        {gardenName} · {today.split('-').reverse().join('/')}
      </p>
      <p>
        Agrofarmaci e fertilizzanti · {includeEmpty ? 'Giacenze a zero incluse' : 'Giacenze diverse da zero'}
      </p>
      {groups.length === 0 && <p>Nessun prodotto per questa selezione.</p>}
      {groups.map(([sector, rows]) => (
        <section key={sector} className="mt-4">
          <h4 className="font-semibold">{sector || 'Settore non indicato'}</h4>
          <div className={styles.tableWrap}>
            <table>
              <thead>
                <tr>
                  {['Prodotto', 'Categoria', 'Lotto', 'Quantità', 'Scadenza'].map((h) => (
                    <th scope="col" key={h}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.category + row.id}>
                    <th scope="row">{row.product}</th>
                    <td>{row.category}</td>
                    <td>{row.lot || '—'}</td>
                    <td>
                      {row.quantity.toLocaleString('it-IT', { maximumSignificantDigits: 15 })} {row.unit}
                    </td>
                    <td>{row.expiry?.split('-').reverse().join('/') || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ))}
    </article>
  )
  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center gap-4">
        <label className="flex gap-2">
          <input type="checkbox" checked={includeEmpty} onChange={(e) => setIncludeEmpty(e.target.checked)} />
          Includi giacenze a zero
        </label>
        {printable && (
          <button className={primary} onClick={() => window.print()}>
            Stampa o salva PDF
          </button>
        )}
      </div>
      {report}
      {printable && createPortal(<div className={styles.printSheet}>{report}</div>, document.body)}
    </section>
  )
}
