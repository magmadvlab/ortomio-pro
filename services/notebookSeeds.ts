import { z } from 'zod'
import type { NotebookEntry } from './campaignNotebookService'
import { entryKey } from './workspaceNavigation'

export type SeedPacketRow = {
  id: string
  species_name: string
  variety_name: string
  purchase_date: string | null
  expiry_year: number | null
  current_quantity: number | null
  quantity_remaining: string | null
}
export const packetName = (row: SeedPacketRow) =>
  [...new Set([row.species_name, row.variety_name].filter(Boolean))].join(' · ')
const label = z.string().trim().min(1).max(200)
const count = z.number().int().min(0).max(2147483647)
export const seedMovement = z.object({
  id: z.uuid(),
  packetId: z.string().min(1),
  product: label.max(405),
  date: z.iso.date(),
  quantity: count,
  reason: z.enum(['Carico', 'Semina', 'Reso', 'Scarto', 'Conteggio']),
  note: z.string().trim().max(200),
  newPacket: z
    .object({ species: label, variety: label, expiryYear: z.number().int().min(1900).max(9999) })
    .optional(),
  sowing: z
    .object({
      table: z.enum(['garden_tasks', 'planting_batches']),
      id: z.string().min(1),
      accounted: z.boolean(),
    })
    .optional(),
})
export type SeedMovement = z.infer<typeof seedMovement>
export function seedSowingKey(m: SeedMovement) {
  return m.sowing ? entryKey({ sourceTable: m.sowing.table, sourceId: m.sowing.id, kind: 'Semina' }) : ''
}
const archive = z.object({ version: z.literal(1), movements: z.array(seedMovement) })
export function readSeedMovements(raw: string | null) {
  if (raw === null) return []
  const { movements } = archive.parse(JSON.parse(raw))
  if (new Set(movements.map((m) => m.id)).size !== movements.length)
    throw Error('Movimenti sementi duplicati.')
  return movements
}

export function seedBalances(base: SeedPacketRow[], moves: SeedMovement[]) {
  const packets = new Map(
    base.map((row) => [
      row.id,
      { ...row, current_quantity: row.current_quantity ?? (row.quantity_remaining === 'Empty' ? 0 : null) },
    ]),
  )
  const conflicts = new Map<string, string>()
  for (const move of moves) {
    let packet = packets.get(move.packetId)
    if (move.newPacket && !packet) {
      packet = {
        id: move.packetId,
        species_name: move.newPacket.species,
        variety_name: move.newPacket.variety,
        expiry_year: move.newPacket.expiryYear,
        purchase_date: move.date,
        current_quantity: 0,
        quantity_remaining: null,
      }
      packets.set(packet.id, packet)
    } else if (!packet || move.newPacket) {
      conflicts.set(move.packetId, move.product)
      continue
    }
    if (move.sowing?.accounted) continue
    if (move.reason === 'Conteggio' && packet.current_quantity === null)
      packet.current_quantity = move.quantity
    else if (packet.current_quantity === null || move.reason === 'Conteggio')
      conflicts.set(packet.id, move.product)
    else packet.current_quantity += (move.reason === 'Carico' ? 1 : -1) * move.quantity
  }
  for (const p of packets.values())
    if (p.current_quantity !== null && !count.safeParse(p.current_quantity).success)
      conflicts.set(p.id, packetName(p))
  return { packets: [...packets.values()], conflicts }
}

export function validateSeedMove(
  packets: SeedPacketRow[],
  history: SeedMovement[],
  raw: SeedMovement,
  today: string,
  sowings: NotebookEntry[],
) {
  const parsed = seedMovement.safeParse(raw)
  if (!parsed.success) throw Error('Controlla i dati della bustina e inserisci un numero intero di semi.')
  const m = parsed.data
  const p = packets.find((r) => r.id === m.packetId)
  if (m.date > today || (p?.purchase_date && m.date < p.purchase_date))
    throw Error('Data successiva a oggi o precedente all’acquisto.')
  if (m.newPacket ? p || m.reason !== 'Carico' : !p) throw Error('Seleziona una bustina disponibile.')
  if ((m.reason === 'Semina') !== !!m.sowing) throw Error('Seleziona la semina nel Quaderno.')
  if (m.sowing) {
    const key = seedSowingKey(m)
    const source = sowings.find((e) => e.kind === 'Semina' && !e.details.voided_at && entryKey(e) === key)
    if (
      !source ||
      source.date !== m.date ||
      (source.details.seed_packet_id && source.details.seed_packet_id !== m.packetId)
    )
      throw Error('Verifica la data e la bustina della semina selezionata.')
    if (history.some((row) => row.packetId === m.packetId && seedSowingKey(row) === key))
      throw Error('Scarico già collegato a questa semina e bustina.')
  }
  if (m.reason === 'Conteggio') {
    if (p?.current_quantity !== null) throw Error('Questa bustina ha già una giacenza numerica.')
  } else {
    if (m.quantity === 0) throw Error('Inserisci almeno un seme.')
    if (!m.sowing?.accounted) {
      const available = m.newPacket ? 0 : p?.current_quantity
      if (available == null) throw Error('Registra prima il conteggio dei semi presenti nella bustina.')
      if (m.reason !== 'Carico' && m.quantity > available)
        throw Error('La quantità supera la giacenza disponibile.')
      if (m.reason === 'Carico' && available + m.quantity > 2147483647)
        throw Error('Il carico supera la capacità della voce.')
    }
  }
  return m
}
