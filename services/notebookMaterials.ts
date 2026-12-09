import { z } from 'zod'
import type { StockLine } from './notebookStock'

export const materialCategories = {
  corroboranti: 'Corroboranti',
  'sostanze-di-base': 'Sostanze di base',
  trappole: 'Trappole',
  ausiliari: 'Ausiliari',
} as const
export type MaterialCategory = keyof typeof materialCategories
export const isMaterialCategory = (key: string): key is MaterialCategory =>
  Object.hasOwn(materialCategories, key)
export function materialUnits(category: MaterialCategory) {
  if (category === 'trappole') return ['pz', 'confezioni']
  if (category === 'ausiliari') return ['pz', 'confezioni', 'g', 'kg', 'ml', 'L']
  return ['kg', 'g', 'L', 'ml']
}

const text = z.string().trim().max(200)
const amount = z.number().int().positive().max(Number.MAX_SAFE_INTEGER)
const exitSchema = z.object({
  id: z.uuid(),
  date: z.iso.date(),
  amount,
  reason: z.enum(['Impiego', 'Reso', 'Smaltimento']),
  notes: text,
})
const lotSchema = z.object({
  id: z.uuid(),
  category: z.enum(['corroboranti', 'sostanze-di-base', 'trappole', 'ausiliari']),
  product: text.min(1),
  code: text.min(1),
  unit: text.min(1),
  amount,
  date: z.iso.date(),
  sector: text,
  supplier: text,
  document: text,
  expiry: z.union([z.literal(''), z.iso.date()]),
  exits: z.array(exitSchema),
})
const archiveSchema = z.object({ version: z.literal(1), lots: z.array(lotSchema) })
export type MaterialLot = z.infer<typeof lotSchema>
export type MaterialExit = z.infer<typeof exitSchema>

export function stockAmount(value: string) {
  if (!/^\d+(?:[.,]\d{1,3})?$/.test(value))
    throw Error('Inserisci una quantità positiva con al massimo tre decimali.')
  const [whole, fraction = ''] = value.replace(',', '.').split('.')
  const result = Number(whole) * 1000 + Number(fraction.padEnd(3, '0'))
  if (!amount.safeParse(result).success) throw Error('Quantità fuori intervallo.')
  return result
}
export function checkUnitAmount(unit: string, value: number) {
  if ((unit === 'pz' || unit === 'confezioni') && value % 1000 !== 0)
    throw Error('Per pezzi e confezioni inserisci una quantità intera.')
}
export const remainingAmount = (lot: MaterialLot) =>
  lot.exits.reduce((balance, exit) => balance - exit.amount, lot.amount)

export function materialArchiveKey(user: string, garden: string) {
  if (!user || !garden) throw Error('Seleziona un account e un orto.')
  return 'ortomio:qdc:materiali:v1:' + JSON.stringify([user, garden])
}
export function readMaterialLots(raw: string | null): MaterialLot[] {
  if (raw === null) return []
  const { lots } = archiveSchema.parse(JSON.parse(raw))
  if (new Set(lots.map((lot) => lot.id)).size !== lots.length) throw Error('Lotti duplicati.')
  return lots.map(parseMaterialLot)
}
export function receiveMaterial(lots: MaterialLot[], input: MaterialLot, today: string) {
  const lot = lotSchema.parse(input)
  if (
    !isMaterialCategory(lot.category) ||
    !materialUnits(lot.category).includes(lot.unit) ||
    lot.exits.length ||
    lot.date > today
  )
    throw Error('Verifica categoria, unità e data di carico.')
  checkUnitAmount(lot.unit, lot.amount)
  if (lots.some((item) => item.id === lot.id)) throw Error('Carico già registrato.')
  return [...lots, lot]
}
export function withdrawMaterial(
  lots: MaterialLot[],
  category: MaterialCategory,
  id: string,
  input: MaterialExit,
  today: string,
) {
  const exit = exitSchema.parse(input)
  const lot = lots.find((item) => item.id === id && item.category === category)
  if (!lot) throw Error('Seleziona un lotto disponibile.')
  checkUnitAmount(lot.unit, exit.amount)
  if (exit.date < lot.date || exit.date > today)
    throw Error('La data deve essere compresa tra il carico e oggi.')
  if (lot.exits.some((row) => row.id === exit.id)) throw Error('Scarico già registrato.')
  if (exit.amount > remainingAmount(lot)) throw Error('La quantità supera la giacenza disponibile.')
  return lots.map((item) => (item === lot ? { ...lot, exits: [...lot.exits, exit] } : item))
}
export function materialStockLines(lots: MaterialLot[]): StockLine[] {
  return lots.map((lot) => ({
    id: lot.id,
    category: materialCategories[lot.category],
    product: lot.product,
    lot: lot.code,
    quantity: remainingAmount(lot) / 1000,
    unit: lot.unit,
    sector: lot.sector,
    expiry: lot.expiry,
  }))
}

export function parseMaterialLot(value: unknown) {
  const lot = lotSchema.parse(value)
  checkUnitAmount(lot.unit, lot.amount)
  for (const exit of lot.exits) checkUnitAmount(lot.unit, exit.amount)
  if (
    !materialUnits(lot.category).includes(lot.unit) ||
    remainingAmount(lot) < 0 ||
    lot.exits.some((exit) => exit.date < lot.date) ||
    new Set(lot.exits.map((exit) => exit.id)).size !== lot.exits.length
  )
    throw Error('Movimenti del lotto non validi.')
  return lot
}

export function sameMaterialReceipt(a: MaterialLot, b: MaterialLot) {
  return (
    JSON.stringify({ ...lotSchema.parse(a), exits: [] }) ===
    JSON.stringify({ ...lotSchema.parse(b), exits: [] })
  )
}

export function materialImported(local: MaterialLot, remote: MaterialLot | undefined) {
  return (
    !!remote &&
    sameMaterialReceipt(local, remote) &&
    local.exits.every((exit) =>
      remote.exits.some(
        (other) =>
          other.id === exit.id &&
          other.date === exit.date &&
          other.amount === exit.amount &&
          other.reason === exit.reason &&
          other.notes === exit.notes,
      ),
    )
  )
}
