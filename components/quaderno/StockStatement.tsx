'use client'

import { useState } from 'react'
import { createPortal } from 'react-dom'
import type { PhytoInventoryItemDB } from '@/types'
import { useSeedlingStock } from './useSeedlingStock'
import { batchName, nurseryLocations } from '@/services/notebookSeedlings'
import { useSeedStock } from './useSeedStock'
import { packetName } from '@/services/notebookSeeds'
import { useFertilizerStock } from './useFertilizerStock'
import { stockBySector } from '@/services/notebookStock'
import { materialStockLines } from '@/services/notebookMaterials'
import { useNotebookMaterials } from './useNotebookMaterials'
import { primary, secondary } from './FarmProfileForm'
import styles from './StockStatement.module.css'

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
  const seedlings = useSeedlingStock(garden)
  const seeds = useSeedStock(garden)
  const materials = useNotebookMaterials(garden)
  const fertilizers = useFertilizerStock(garden)
  const [includeEmpty, setIncludeEmpty] = useState(false)
  if (seedlings.error || seedlings.data?.conflicts.size)
    return (
      <p role="alert">
        {seedlings.error ||
          'Giacenze piantine da verificare: ' +
            Array.from(seedlings.data!.conflicts.values()).join(', ')}{' '}
        <button className={secondary} onClick={seedlings.refresh}>
          Riprova
        </button>
      </p>
    )
  if (seeds.error || seeds.data?.conflicts.size)
    return (
      <p role="alert">
        {seeds.error ||
          'Giacenze sementi da verificare: ' + Array.from(seeds.data!.conflicts.values()).join(', ')}{' '}
        <button className={secondary} onClick={seeds.refresh}>
          Riprova
        </button>
      </p>
    )
  if (fertilizers.error || fertilizers.data?.conflicts.length)
    return (
      <p role="alert">
        {fertilizers.error ||
          'Giacenze fertilizzanti da verificare: ' + fertilizers.data?.conflicts.join(', ')}{' '}
        <button className={secondary} onClick={fertilizers.refresh}>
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
  if (!seedlings.data || !seeds.data || !fertilizers.data || materials.loading)
    return <p role="status">Caricamento delle giacenze…</p>
  const groups = stockBySector(items, fertilizers.data.rows, includeEmpty, [
    ...seedlings.data.batches.map((b) => ({
      id: b.id,
      category: 'Piantine',
      product: batchName(b),
      lot: b.id.slice(-8),
      quantity: b.current_quantity,
      unit: 'piantine',
      sector: nurseryLocations[b.location],
    })),
    ...materialStockLines(materials.lots),
    ...seeds.data.packets.flatMap((p) =>
      p.current_quantity === null
        ? []
        : [
            {
              id: p.id,
              category: 'Sementi',
              product: packetName(p),
              lot: p.id.slice(-8),
              quantity: p.current_quantity,
              unit: 'semi',
              expiry: p.expiry_year ? String(p.expiry_year) : null,
            },
          ],
    ),
  ])
  const uncounted = seeds.data.packets.filter((p) => p.current_quantity === null)
  const report = (
    <article className={styles.report}>
      <h3 className="text-lg font-semibold">
        {printable ? 'Situazione magazzino' : 'Settori di stoccaggio'}
      </h3>
      <p>
        {gardenName} · {today.split('-').reverse().join('/')}
      </p>
      <p>
        Agrofarmaci, fertilizzanti, corroboranti, sostanze di base, sementi, trappole, ausiliari e piantine ·{' '}
        {includeEmpty ? 'Giacenze a zero incluse' : 'Giacenze diverse da zero'}
      </p>
      {!fertilizers.cloud && (
        <p>Le giacenze fertilizzanti comprendono i movimenti registrati in questo browser.</p>
      )}
      {!materials.cloud && (
        <p>
          Per corroboranti, sostanze di base, trappole e ausiliari sono inclusi i lotti di questo browser.
        </p>
      )}
      {!seedlings.cloud && <p>Le giacenze piantine comprendono i movimenti registrati in questo browser.</p>}
      {!seeds.cloud && <p>Le giacenze sementi comprendono i movimenti registrati in questo browser.</p>}
      {!!uncounted.length && (
        <section>
          <h4 className="font-semibold">Bustine da contare</h4>
          <ul>
            {uncounted.map((p) => (
              <li key={p.id}>
                {packetName(p)} · Bustina {p.id.slice(-8)}
              </li>
            ))}
          </ul>
        </section>
      )}
      {groups.length === 0 && !uncounted.length && <p>Nessun prodotto per questa selezione.</p>}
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
