'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { materialCategories, isMaterialCategory } from '@/services/notebookMaterials'
import { SeedlingStock } from './SeedlingStock'
import { SeedStock } from './SeedStock'
import { FertilizerStock } from './FertilizerStock'
import { MaterialStock } from './MaterialStock'
import { notebookHref, type NotebookLocation } from '@/services/workspaceNavigation'
import { directoryTab } from '@/services/notebookDirectory'
import { catalogNumber, type OfficialProduct } from '@/services/ministryCatalog'
import type { NotebookEntry } from '@/services/campaignNotebookService'
import { StockStatement } from './StockStatement'
import { currentStockQuantity, productUsage, stockAlerts, visibleLots } from '@/services/notebookStock'
import type { PhytoInventoryItemDB } from '@/types'
import { control, primary, secondary } from './FarmProfileForm'
import { StockLedger, WithdrawStock } from './StockMovements'
import { StockHistory } from './StockHistory'
import { StockReceipt } from './StockReceipt'
import { PlanList, planClient } from './PlanList'

async function readStockCatalog(numbers:string[]) {
  const catalog = new Map<string, OfficialProduct>()
  for (let offset = 0; offset < numbers.length; offset += 80) {
    const { data, error } = await planClient()
      .from('phyto_catalog')
      .select('*')
      .in('registration_number', numbers.slice(offset, offset + 80))
    if (error) throw error
    for (const row of data ?? []) catalog.set(row.registration_number, row)
  }
  return catalog
}

const tabs = {
  carichi: 'Elenco carichi',
  'nuovo-carico': 'Nuovo carico in magazzino',
  scarichi: 'Elenco scarichi',
  'nuovo-scarico': 'Nuovo scarico da magazzino',
  agrofarmaci: 'Visualizza giacenze agrofarmaci',
  scadenze: 'Giacenze revocate o scadute',
  anno: 'Quantitativi impiegati per anno',
  campo: 'Quantitativi per unità produttiva',
} as const

export function NotebookStock({
  location,
  period,
  enabled,
  threshold,
  gardenName,
  items,
  entries,
  today,
  onSaved,
}: {
  enabled: boolean
  threshold: number
  gardenName: string
  period: {from:string;to:string}
  location: NotebookLocation
  items: PhytoInventoryItemDB[]
  entries: NotebookEntry[]
  today: string
  onSaved: (section: 'carichi' | 'scarichi', date: string) => void
}) {
  const { garden, year, detail } = location
  const href = (detail: string) => notebookHref({ ...location, detail })
  const [query, setQuery] = useState('')
  const [includeEmpty, setIncludeEmpty] = useState(false)
  const section = detail.startsWith('sementi:')
    ? 'sementi'
    : detail.startsWith('piantine:')
      ? 'piantine'
      : isMaterialCategory(detail) ||
          ['fertilizzanti', 'sementi', 'piantine', 'settori', 'stampa'].includes(detail) ||
          Object.hasOwn(tabs, detail)
        ? detail
        : 'agrofarmaci'
  const currentLots = items.map(lot => ({...lot,quantity:currentStockQuantity(lot.quantity,threshold)}))
  const numbers = section==='agrofarmaci' && query.trim()
    ? [...new Set(items.filter(lot=>!lot.active_ingredient?.trim()).map(lot=>catalogNumber(lot.registration_number || '')).filter(n=>/^\d{6}$/.test(n)))].sort().join(',')
    : ''
  const [lookup,setLookup]=useState<{key:string;catalog:Map<string,OfficialProduct>;error?:boolean}>()
  useEffect(()=>{
    if(!numbers) return
    let current=true
    readStockCatalog(numbers.split(',')).then(
      catalog=>{if(current)setLookup({key:numbers,catalog})},
      ()=>{if(current)setLookup({key:numbers,catalog:new Map(),error:true})})
    return ()=>{current=false}
  },[numbers])
  const inventory = visibleLots(currentLots, query, includeEmpty,lookup?.key===numbers?lookup.catalog:undefined)
  const usage = productUsage(entries, section === 'campo', location.parcel)
  const cropQuery = new URLSearchParams({ garden })
  return (
    <section className="space-y-5">
      <h2 className="text-xl font-semibold">Magazzino</h2>
      {!enabled && <p role="status">Gestione magazzino disattivata. Giacenze e movimenti sono consultabili.</p>}
      {threshold>0 && <p className="text-sm">Soglia delle giacenze attuali: {threshold.toLocaleString('it-IT',{maximumSignificantDigits:15})} per lotto, nella sua unità. I movimenti riportano le quantità esatte.</p>}
      <nav aria-label="Archivi di magazzino" className="flex flex-wrap gap-2">
        <Link href={href('agrofarmaci')} className={Object.hasOwn(tabs, section) ? primary : secondary}>
          Agrofarmaci
        </Link>
        <Link href={href('fertilizzanti')} className={section === 'fertilizzanti' ? primary : secondary}>
          Fertilizzanti
        </Link>
        {(['corroboranti', 'sostanze-di-base'] as const).map((id) => (
          <Link
            key={id}
            href={href(id)}
            aria-current={section === id ? 'page' : undefined}
            className={section === id ? primary : secondary}
          >
            {materialCategories[id]}
          </Link>
        ))}
        <Link
          href={href('sementi')}
          aria-current={section === 'sementi' ? 'page' : undefined}
          className={section === 'sementi' ? primary : secondary}
        >
          Sementi
        </Link>
        {(['trappole', 'ausiliari'] as const).map((id) => (
          <Link
            key={id}
            href={href(id)}
            aria-current={section === id ? 'page' : undefined}
            className={section === id ? primary : secondary}
          >
            {materialCategories[id]}
          </Link>
        ))}
        <Link
          href={href('piantine')}
          aria-current={section === 'piantine' ? 'page' : undefined}
          className={section === 'piantine' ? primary : secondary}
        >
          Piantine
        </Link>
        <Link href={'/app/harvest?' + cropQuery} className={secondary}>
          Derrate · raccolte
        </Link>
        <Link href={href('settori')} className={section === 'settori' ? primary : secondary}>
          Settori di stoccaggio
        </Link>
        <Link
          href={notebookHref({ ...location, tab: directoryTab, detail: 'documents' })}
          className={secondary}
        >
          Etichette e SDS · fascicolo
        </Link>
        <Link href={href('stampa')} className={section === 'stampa' ? primary : secondary}>
          Stampa situazione magazzino
        </Link>
      </nav>
      {isMaterialCategory(section) ? (
        <MaterialStock enabled={enabled} threshold={threshold} category={section} garden={garden} today={today} />
      ) : section === 'settori' || section === 'stampa' ? (
        <StockStatement threshold={threshold}
          garden={garden}
          gardenName={gardenName}
          today={today}
          items={items}
          printable={section === 'stampa'}
        />
      ) : section === 'piantine' ? (
        <SeedlingStock enabled={enabled} threshold={threshold} location={location} entries={entries} today={today} />
      ) : section === 'sementi' ? (
        <SeedStock enabled={enabled} threshold={threshold} location={location} entries={entries} today={today} />
      ) : section === 'fertilizzanti' ? (
        <FertilizerStock period={period} enabled={enabled} threshold={threshold} garden={garden} today={today} year={year} />
      ) : (
        <>
          <h3 className="font-semibold">Magazzino agrofarmaci</h3>
          <nav aria-label="Operazioni agrofarmaci" className="flex flex-wrap gap-2">
            {Object.entries(tabs).filter(([id])=>enabled || !id.startsWith('nuovo-')).map(([id, title]) => (
              <Link
                key={id}
                href={href(id)}
                aria-current={section === id ? 'page' : undefined}
                className={section === id ? primary : secondary}
              >
                {title}
              </Link>
            ))}
          </nav>
          {enabled && section === 'nuovo-carico' && (
            <>
              <Link
                className="underline"
                href={notebookHref({ ...location, tab: directoryTab, detail: 'certified_suppliers' })}
              >
                Apri anagrafica fornitori
              </Link>
              <StockReceipt gardenId={garden} onSaved={(date) => onSaved('carichi', date)} />
            </>
          )}
          {section === 'agrofarmaci' && (
            <>
              <StockHistory garden={garden} today={today}/>
              <h4 className="font-semibold">Giacenze attuali</h4>
              <label data-notebook-filters className="block">
                Cerca prodotto, autorizzazione, lotto, sostanza attiva o settore
                <input
                  className={control}
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </label>
              <label data-notebook-filters className="flex gap-2">
                <input
                  type="checkbox"
                  checked={includeEmpty}
                  onChange={(e) => setIncludeEmpty(e.target.checked)}
                />
                Includi giacenze a zero
              </label>
              {numbers && lookup?.key!==numbers && <p role="status">Verifica delle sostanze attive…</p>}
              {numbers && lookup?.key===numbers && lookup.error && <p role="alert">Catalogo non disponibile. La ricerca usa solo i dati dei lotti.</p>}
              {inventory.length ? (
                <ul className="divide-y">
                  {inventory.map((i) => (
                    <li key={i.id} className="py-2">
                      <strong>{i.product_name}</strong> · {i.lot_code || 'Lotto non indicato'} · {i.quantity}{' '}
                      {i.quantity_unit || i.unit}
                      <p>
                        {[
                          i.registration_number && 'Reg. ' + i.registration_number,
                          i.active_ingredient?.trim() || (lookup?.key===numbers && lookup.catalog.get(catalogNumber(i.registration_number || ''))?.active_ingredient),
                          i.storage_location,
                          i.expiry_date && 'Scadenza ' + i.expiry_date,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    </li>
                  ))}
                </ul>
              ) : (
                (!numbers || lookup?.key===numbers) && <p>Nessun lotto corrisponde alla selezione.</p>
              )}
            </>
          )}
          {section === 'carichi' && <StockLedger garden={garden} period={period} year={year} receipts />}
          {enabled && section === 'nuovo-scarico' && (
              <WithdrawStock
                garden={garden}
                items={items}
                today={today}
                onSaved={(date) => onSaved('scarichi', date)}
              />
          )}
          {section === 'scarichi' && (
            <>
              <StockLedger garden={garden} period={period} year={year} receipts={false} />
              <Link
                href={notebookHref({ ...location, tab: 'Trattamenti', detail: '' })}
                className="underline"
              >
                Consulta gli scarichi associati ai trattamenti
              </Link>
            </>
          )}
          {section === 'scadenze' && (
            <PlanList
              title="Lotti da verificare"
              empty="Nessuna segnalazione per i lotti in giacenza."
              load={async () => {
                const stock = items.filter((i) => i.quantity > 0)
                const numbers = [
                  ...new Set(
                    stock
                      .map((i) => catalogNumber(i.registration_number || ''))
                      .filter((n) => /^\d{6}$/.test(n)),
                  ),
                ]
                const catalog = await readStockCatalog(numbers)
                return stock.flatMap((lot) => {
                  const product = catalog.get(catalogNumber(lot.registration_number || ''))
                  const alerts = stockAlerts(lot, product, today)
                  return alerts.length ? [{ lot, product, alerts }] : []
                })
              }}
            >
              {(rows) => (
                <ul>
                  {rows.map(({ lot, product, alerts }) => (
                    <li key={lot.id} className="border-b py-2">
                      <strong>
                        {lot.product_name} · {lot.lot_code}
                      </strong>{' '}
                      · {alerts.join(' · ')}
                      {product && ' · Catalogo del ' + product.source_date}
                    </li>
                  ))}
                </ul>
              )}
            </PlanList>
          )}
          {(section === 'anno' || section === 'campo') && (
            <>
              <h4 className="font-semibold">
                {section === 'anno' ? 'Impieghi per anno' : 'Impieghi per unità produttiva'} · {year}
              </h4>
              {!usage.rows.length && <p>Nessun quantitativo calcolabile per la selezione.</p>}
              <ul className="divide-y">
                {usage.rows.map((r, i) => (
                  <li className="py-2" key={i}>
                    <strong>{r.product}</strong> {r.parcel && ' · ' + r.parcel} ·{' '}
                    {r.total.toLocaleString('it-IT', { maximumSignificantDigits: 12 })} {r.unit} · Interventi:{' '}
                    {r.count}
                  </li>
                ))}
              </ul>
              {!!usage.unallocated && <p>Trattamenti su più unità con quantità non ripartita per questo campo: {usage.unallocated}.</p>}
              {!!usage.missing && <p>Trattamenti con quantità da verificare: {usage.missing}.</p>}
            </>
          )}
        </>
      )}
    </section>
  )
}
