import { z } from 'zod'
import type { NotebookEntry } from './campaignNotebookService'
import { entryKey } from './workspaceNavigation'

export const nurseryLocations = { Indoor: 'Interno', Greenhouse: 'Serra', ColdFrame: 'Cassone freddo' }
export type SeedlingBatchRow = {
  id: string
  plant_name: string
  variety: string | null
  sowing_date: string
  quantity: number
  initial_quantity: number | null
  current_quantity: number | null
  location: keyof typeof nurseryLocations
}
export const batchName = (row: SeedlingBatchRow) =>
  [...new Set([row.plant_name, row.variety].filter(Boolean))].join(' · ')
const count = z.number().int().min(0).max(2147483647)
const text = z.string().trim().max(200)
export const seedlingMovement = z.object({
  id: z.uuid(),
  batchId: z.string().min(1),
  product: z.string().trim().min(1).max(405),
  date: z.iso.date(),
  quantity: count.positive(),
  reason: z.enum(['Carico', 'Trapianto', 'Reso', 'Scarto']),
  note: text,
  newBatch: z
    .object({
      species: text.min(1),
      variety: text,
      source: z.enum(['home', 'nursery']),
      location: z.enum(['Indoor', 'Greenhouse', 'ColdFrame']),
      nurseryName: text,
    })
    .optional(),
  transplant: z
    .object({
      table: z.enum(['garden_tasks', 'planting_batches']),
      id: z.string().min(1),
      accounted: z.boolean(),
    })
    .optional(),
})
export type SeedlingMovement = z.infer<typeof seedlingMovement>
export function transplantKey(m: SeedlingMovement) {
  return m.transplant
    ? entryKey({ sourceTable: m.transplant.table, sourceId: m.transplant.id, kind: 'Trapianto' })
    : ''
}
const archive = z.object({ version: z.literal(1), movements: z.array(seedlingMovement) })
export function readSeedlingMovements(raw: string | null) {
  if (raw === null) return []
  const { movements } = archive.parse(JSON.parse(raw))
  if (new Set(movements.map((m) => m.id)).size !== movements.length)
    throw Error('Movimenti piantine duplicati.')
  return movements
}
const available = (b: SeedlingBatchRow) => b.current_quantity ?? b.initial_quantity ?? b.quantity

export function seedlingBalances(base: SeedlingBatchRow[], moves: SeedlingMovement[]) {
  const batches = new Map(base.map((row) => [row.id, { ...row, current_quantity: available(row) }]))
  const conflicts = new Map<string, string>()
  for (const m of moves) {
    let b = batches.get(m.batchId)
    if (m.newBatch && !b) {
      b = {
        id: m.batchId,
        plant_name: m.newBatch.species,
        variety: m.newBatch.variety || null,
        sowing_date: m.date,
        location: m.newBatch.location,
        quantity: 0,
        initial_quantity: 0,
        current_quantity: 0,
      }
      batches.set(b.id, b)
    } else if (!b || m.newBatch) {
      conflicts.set(m.batchId, m.product)
      continue
    }
    if (m.transplant?.accounted) continue
    if (m.reason === 'Carico') {
      b.initial_quantity = (b.initial_quantity ?? b.quantity) + m.quantity
      b.quantity += m.quantity
      b.current_quantity += m.quantity
    } else b.current_quantity -= m.quantity
    if (!count.safeParse(b.current_quantity).success) conflicts.set(b.id, batchName(b))
  }
  return { batches: [...batches.values()], conflicts }
}
export function validateSeedlingMove(
  batches: SeedlingBatchRow[],
  history: SeedlingMovement[],
  raw: SeedlingMovement,
  today: string,
  entries: NotebookEntry[],
) {
  const parsed = seedlingMovement.safeParse(raw)
  if (!parsed.success)
    throw Error('Controlla i dati del lotto e inserisci un numero intero positivo di piantine.')
  const m = parsed.data
  const b = batches.find((row) => row.id === m.batchId)
  if (m.newBatch ? b || m.reason !== 'Carico' : !b) throw Error('Seleziona un lotto disponibile.')
  if (m.date > today || (b && m.date < b.sowing_date))
    throw Error('Verifica la data del movimento e la data di origine del lotto.')
  if ((m.reason === 'Trapianto') !== !!m.transplant) throw Error('Seleziona il trapianto nel Quaderno.')
  if (m.transplant) {
    const key = transplantKey(m)
    const source = entries.find((e) => e.kind === 'Trapianto' && !e.details.voided_at && entryKey(e) === key)
    if (
      !source ||
      source.date !== m.date ||
      (source.details.seedling_batch_id && source.details.seedling_batch_id !== m.batchId)
    )
      throw Error('Verifica la data e il lotto del trapianto selezionato.')
    const linked = history.filter((row) => transplantKey(row) === key)
    if (linked.some((row) => row.batchId === m.batchId))
      throw Error('Scarico già collegato a questo trapianto e lotto.')
    if (
      typeof source.details.plants_count === 'number' &&
      m.quantity + linked.reduce((sum, row) => sum + row.quantity, 0) > source.details.plants_count
    )
      throw Error('La quantità supera il numero di piantine del trapianto.')
  }
  if (b && !m.transplant?.accounted) {
    if (m.reason !== 'Carico' && m.quantity > available(b))
      throw Error('La quantità supera la giacenza disponibile.')
    if (
      m.reason === 'Carico' &&
      !count.safeParse(Math.max(available(b), b.quantity, b.initial_quantity ?? 0) + m.quantity).success
    )
      throw Error('Il carico supera la capacità del lotto.')
  }
  return m
}
