import type { NotebookEntry } from './campaignNotebookService'
import { totalApplied } from './notebookChecks'
import type { PhytoInventoryItemDB } from '@/types'
import { catalogNumber, type OfficialProduct } from './ministryCatalog'

/** Current balance in the lot's own unit. Movement quantities and historical balances stay exact. */
export function currentStockQuantity(quantity: number, threshold: number): number
export function currentStockQuantity(quantity: number | null, threshold: number): number | null
export function currentStockQuantity(quantity: number | null, threshold: number) {
  return quantity !== null && quantity > 0 && quantity <= threshold ? 0 : quantity
}

export function visibleLots(items: PhytoInventoryItemDB[], query: string, includeEmpty: boolean,
  catalog: ReadonlyMap<string,OfficialProduct> = new Map()) {
  const term = query.trim().toLocaleLowerCase('it')
  return items.filter(
    (item) =>
      (includeEmpty || item.quantity > 0) &&
      ((!!item.registration_number && catalogNumber(item.registration_number)===catalogNumber(term)) || [
        item.product_name,
        catalog.get(catalogNumber(item.registration_number || ''))?.active_ingredient,
        item.active_ingredient,
        item.lot_code,
        item.registration_number,
        item.storage_location,
      ].some((value) => value?.toLocaleLowerCase('it').includes(term))),
  )
}

export function stockAlerts(lot: PhytoInventoryItemDB, product: OfficialProduct | undefined, day: string) {
  const alerts: string[] = []
  if (lot.expiry_date && lot.expiry_date < day) alerts.push('Lotto scaduto')
  if (!product) alerts.push('Autorizzazione da verificare')
  else {
    if ((product.revoked_from && product.revoked_from <= day) || /^revocat/i.test(product.status))
      alerts.push('Revoca indicata nel catalogo')
    if (
      (product.authorization_expires && product.authorization_expires < day) ||
      /^scadut/i.test(product.status)
    )
      alerts.push('Autorizzazione scaduta')
    if (
      !alerts.some((s) => s.startsWith('Revoca') || s.startsWith('Autorizzazione')) &&
      (!product.authorization_expires || !/^(Autorizzato|Ri-registrato|Rinnovato)( |$)/.test(product.status))
    )
      alerts.push('Autorizzazione da verificare')
  }
  return alerts
}

export function productUsage(entries: NotebookEntry[], byParcel: boolean, selectedParcel = '') {
  const groups = new Map<
    string,
    { product: string; parcel: string; unit: string; total: number; count: number }
  >()
  let missing = 0
  let unallocated = 0
  for (const entry of entries) {
    if (entry.kind !== 'Trattamento' || entry.details.voided_at) continue
    const units = entry.productionUnits ?? []
    if (byParcel && selectedParcel) {
      if (entry.parcelId !== selectedParcel && !units.some(unit => unit.id === selectedParcel)) continue
      if (units.length > 1) {
        unallocated++
        continue
      }
    }
    const amount = totalApplied(entry.details)
    if (!amount) {
      missing++
      continue
    }
    const parcel = byParcel ? entry.parcel || 'Campo non associato' : ''
    const product = String(entry.details.product_name || entry.title)
    const key = JSON.stringify([
      product,
      entry.details.registration_number || '',
      byParcel ? (units.length > 1 ? units.map(unit => unit.id).sort() : entry.parcelId || parcel) : '',
      amount.unit,
    ])
    const group = groups.get(key) || { product, parcel, unit: amount.unit, total: 0, count: 0 }
    group.total += amount.value
    group.count++
    groups.set(key, group)
  }
  return { rows: [...groups.values()], missing, unallocated }
}

export type FertilizerStockRow = {
  id: string
  fertilizer_name: string
  purchase_date?: string | null
  quantity: number
  quantity_unit: string
  expiry_date: string | null
  storage_location: string | null
}

export type StockLine = {
  id: string
  product: string
  category: string
  lot?: string | null
  quantity: number
  unit: string
  expiry?: string | null
  sector?: string | null
}

export function stockBySector(
  phyto: PhytoInventoryItemDB[],
  fertilizers: FertilizerStockRow[],
  includeEmpty: boolean,
  materialLines: StockLine[] = [],
  threshold = 0,
) {
  const lines: StockLine[] = [
    ...materialLines,
    ...phyto.map((r) => ({
      id: r.id,
      product: r.product_name,
      category: 'Agrofarmaco',
      lot: r.lot_code,
      quantity: r.quantity,
      unit: r.quantity_unit || r.unit,
      expiry: r.expiry_date,
      sector: r.storage_location,
    })),
    ...fertilizers.map((r) => ({
      id: r.id,
      product: r.fertilizer_name,
      category: 'Fertilizzante',
      quantity: r.quantity,
      unit: r.quantity_unit,
      expiry: r.expiry_date,
      sector: r.storage_location,
    })),
  ]
  const sectors = new Map<string, StockLine[]>()
  for (const source of lines) {
    const line = {...source, quantity: currentStockQuantity(source.quantity,threshold)}
    if (!includeEmpty && line.quantity === 0) continue
    const sector = line.sector?.trim() || ''
    const group = sectors.get(sector)
    if (group) group.push(line)
    else sectors.set(sector, [line])
  }
  for (const group of sectors.values())
    group.sort(
      (a, b) => a.product.localeCompare(b.product, 'it') || (a.lot || '').localeCompare(b.lot || '', 'it'),
    )
  return [...sectors].sort(([a], [b]) => Number(!a) - Number(!b) || a.localeCompare(b, 'it'))
}
