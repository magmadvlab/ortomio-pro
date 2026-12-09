import type { NotebookEntry } from './campaignNotebookService'
import { totalApplied } from './notebookChecks'
import type { PhytoInventoryItemDB } from '@/types'
import type { OfficialProduct } from './ministryCatalog'

export function visibleLots(items: PhytoInventoryItemDB[], query: string, includeEmpty: boolean) {
  const term = query.trim().toLocaleLowerCase('it')
  return items.filter(
    (item) =>
      (includeEmpty || item.quantity > 0) &&
      [
        item.product_name,
        item.active_ingredient,
        item.lot_code,
        item.registration_number,
        item.storage_location,
      ].some((value) => value?.toLocaleLowerCase('it').includes(term)),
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

export function productUsage(entries: NotebookEntry[], byParcel: boolean) {
  const groups = new Map<
    string,
    { product: string; parcel: string; unit: string; total: number; count: number }
  >()
  let missing = 0
  for (const entry of entries) {
    if (entry.kind !== 'Trattamento' || entry.details.voided_at) continue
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
      byParcel ? entry.parcelId || parcel : '',
      amount.unit,
    ])
    const group = groups.get(key) || { product, parcel, unit: amount.unit, total: 0, count: 0 }
    group.total += amount.value
    group.count++
    groups.set(key, group)
  }
  return { rows: [...groups.values()], missing }
}
