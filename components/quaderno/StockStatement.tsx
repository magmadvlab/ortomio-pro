'use client'

import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import type { PhytoInventoryItemDB } from '@/types'
import { planPages } from '@/services/cultivationPlan'
import { stockBySector, type FertilizerStockRow } from '@/services/notebookStock'
import { planClient } from './PlanList'
import { materialStockLines } from '@/services/notebookMaterials'
import { useNotebookMaterials } from './useNotebookMaterials'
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
  const materials = useNotebookMaterials(garden)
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
  if (materials.error)
    return (
      <p role="alert">
        {materials.error}{' '}
        {materials.cloud && (
          <button className={secondary} onClick={materials.refresh}>
            Riprova
          </button>
        )}
      </p>
    )
  if (!fertilizers || materials.loading) return <p role="status">Caricamento delle giacenze…</p>
  const groups = stockBySector(items, fertilizers, includeEmpty, materialStockLines(materials.lots))
  const report = (
    <article className={styles.report}>
      <h3 className="text-lg font-semibold">
        {printable ? 'Situazione magazzino' : 'Settori di stoccaggio'}
      </h3>
      <p>
        {gardenName} · {today.split('-').reverse().join('/')}
      </p>
      <p>
        Agrofarmaci, fertilizzanti, corroboranti, sostanze di base, trappole e ausiliari ·{' '}
        {includeEmpty ? 'Giacenze a zero incluse' : 'Giacenze diverse da zero'}
      </p>
      {!materials.cloud && (
        <p>
          Per corroboranti, sostanze di base, trappole e ausiliari sono inclusi i lotti di questo browser.
        </p>
      )}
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
