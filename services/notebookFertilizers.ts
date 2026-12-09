import { z } from 'zod'
import type { FertilizerStockRow } from './notebookStock'

export const fertilizerUnits = ['kg', 'g', 'L', 'ml'] as const
export const fertilizerReasons = ['Carico', 'Impiego', 'Reso', 'Smaltimento'] as const
const label = z.string().trim().min(1).max(200)
const optionalText = z.string().trim().max(200)
export const fertilizerMovement = z.object({
  id: z.uuid(),
  inventoryId: z.string().min(1),
  product: label,
  unit: z.enum(fertilizerUnits),
  date: z.iso.date(),
  reason: z.enum(fertilizerReasons),
  quantity: z.number().positive().max(99999999.99).multipleOf(0.01),
  reference: optionalText,
  notes: optionalText,
  newProduct: z
    .object({
      type: z.enum(['organic', 'chemical', 'mineral', 'mixed']),
      sector: optionalText,
      expiry: z.union([z.literal(''), z.iso.date()]),
    })
    .optional(),
})
export type FertilizerMovement = z.infer<typeof fertilizerMovement>
const archive = z.object({ version: z.literal(1), movements: z.array(fertilizerMovement) })

export function readFertilizerMovements(raw: string | null) {
  if (raw === null) return []
  const { movements } = archive.parse(JSON.parse(raw))
  if (new Set(movements.map((m) => m.id)).size !== movements.length)
    throw Error('Movimenti fertilizzanti duplicati.')
  return movements
}

// La quantità di partenza è sempre quella dell’inventario condiviso.
export function fertilizerBalances(base: FertilizerStockRow[], movements: FertilizerMovement[]) {
  const rows = new Map(base.map((row) => [row.id, { ...row }]))
  const conflicts = new Map<string, string>()
  for (const move of movements) {
    let row = rows.get(move.inventoryId)
    if (move.newProduct && !row && move.reason === 'Carico') {
      row = {
        id: move.inventoryId,
        fertilizer_name: move.product,
        quantity: 0,
        quantity_unit: move.unit,
        storage_location: move.newProduct.sector,
        expiry_date: move.newProduct.expiry || null,
        purchase_date: move.date,
      }
      rows.set(row.id, row)
    } else if (move.newProduct || !row || row.quantity_unit !== move.unit) {
      conflicts.set(move.inventoryId, move.product)
      continue
    }
    const cents = Math.round(move.quantity * 100)
    row.quantity = (Math.round(row.quantity * 100) + (move.reason === 'Carico' ? cents : -cents)) / 100
  }
  for (const row of rows.values()) {
    if (row.quantity < 0 || row.quantity > 99999999.99) conflicts.set(row.id, row.fertilizer_name)
  }
  return { rows: [...rows.values()], conflicts: [...conflicts.values()], blocked: new Set(conflicts.keys()) }
}

export function validateFertilizerMove(base: FertilizerStockRow[], input: FertilizerMovement, today: string) {
  const parsed = fertilizerMovement.safeParse(input)
  if (!parsed.success) throw Error('Verifica prodotto, data e quantità (massimo due decimali).')
  const move = parsed.data
  if (move.date > today) throw Error('La data del movimento non può essere futura.')
  const row = base.find((r) => r.id === move.inventoryId)
  if (move.newProduct) {
    if (row || move.reason !== 'Carico') throw Error('Il nuovo prodotto richiede un primo carico.')
  } else {
    if (!row || row.quantity_unit !== move.unit)
      throw Error('Voce o unità di inventario cambiata. Riapri il prodotto.')
    if (row.purchase_date && move.date < row.purchase_date)
      throw Error('Il movimento precede la data di acquisto.')
    if (move.reason !== 'Carico' && move.quantity > row.quantity)
      throw Error('La quantità supera la giacenza disponibile.')
    if (
      move.reason === 'Carico' &&
      Math.round(row.quantity * 100) + Math.round(move.quantity * 100) > 9999999999
    )
      throw Error('Il carico supera la capacità della voce di inventario.')
  }
  return move
}
