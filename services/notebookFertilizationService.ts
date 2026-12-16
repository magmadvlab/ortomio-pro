import { z } from 'zod'
import type { SupabaseClient } from '@supabase/supabase-js'
import { fertilizerUnits } from './notebookFertilizers'
import { calendarDate } from './qdcaCompliance'

export const fertilizerApplicationMethods = ['broadcast', 'band', 'foliar', 'fertigation', 'manual', 'incorporated', 'surface'] as const
const percentage=z.number().min(0).max(100).optional()
const slurryDryAnalysis=z.strictObject({
  dryPercent:percentage,densityKgL:z.number().positive().optional(),
  nitrogen:percentage,phosphorus:percentage,potassium:percentage,
})
export type SlurryDryAnalysis=z.infer<typeof slurryDryAnalysis>
const product = z.object({
  manualName: z.string().trim().min(1).max(200).optional(),
  inventoryId: z.uuid(), movementId: z.uuid(), quantity: z.number().positive().max(99999999.99).multipleOf(0.01),
  unit: z.enum(fertilizerUnits), liquidSlurry:z.literal(true).optional(), slurryDryAnalysis:slurryDryAnalysis.optional(),
})
const text = z.string().trim().nullable().optional()
const selection = z.array(z.uuid())
const bbchStage=z.number().int().min(0).max(99).optional()
const form = z.object({
  operationId: z.uuid(), gardenId: z.uuid(), date: z.iso.date(), productionUnitIds: selection.min(1),
  products: z.array(product).min(1), operatorIds: selection, equipmentIds: selection,
  bbchStage,effectiveAreaSqm:z.number().positive().optional(), applicationMethod: text, notes: text, waterVolume: text, totalWater: text,
})
export type NotebookFertilizationInput = z.infer<typeof form>

const named = z.object({ id: z.uuid(), name: z.string().min(1) })
const details = z.object({
  recordedContext:z.array(named.extend({
    farmId:z.string().nullable(),farmName:z.string().nullable(),cuaa:z.string().nullable(),
    cycleId:z.string().nullable(),crop:z.string().nullable(),variety:z.string().nullable(),
  })).optional(),
  bbchStage,wholeParcel:z.boolean().optional(), productionUnits: z.array(named).min(1), products: z.array(product.extend({ name: z.string().min(1) })).min(1),
  labelSource: z.enum(['local_transfer', 'directory']).optional(),
  operators: z.array(named), equipment: z.array(named), waterVolume: z.string().nullable(), totalWater: z.string().nullable(),
})
export type NotebookFertilizationDetails = z.infer<typeof details>
export function isNotebookFertilizationDetails(value: unknown): value is NotebookFertilizationDetails {
  return details.safeParse(value).success
}

export function validateNotebookFertilization(input: NotebookFertilizationInput, today: string): NotebookFertilizationInput {
  if (!input.date || calendarDate(input.date) !== input.date || input.date > today) throw Error('Scegli una data effettiva valida, entro oggi.')
  const read = form.safeParse(input)
  if (!read.success) throw Error('Verifica unità produttive, fertilizzanti, quantità e selezioni dalle anagrafiche.')
  const data = read.data
  if (data.products[0].movementId !== data.operationId) throw Error('Il primo movimento deve identificare la fertilizzazione.')
  for (const ids of [data.productionUnitIds, data.operatorIds, data.equipmentIds, data.products.map(p => p.inventoryId), data.products.map(p => p.movementId)]) {
    if (new Set(ids).size !== ids.length) throw Error('Una selezione o un movimento è duplicato.')
  }
  if (data.applicationMethod && !fertilizerApplicationMethods.some(method => method === data.applicationMethod)) throw Error('Modalità di applicazione non valida.')
  for (const water of [data.waterVolume, data.totalWater]) {
    if (!water) continue
    const amount = /^([+-]?(?:\d+(?:[.,]\d*)?|[.,]\d+)(?:[eE][+-]?\d+)?)\s+\S/.exec(water)?.[1]
    const value = Number(amount?.replace(',', '.'))
    if (!Number.isFinite(value) || value < 0) throw Error('Per ogni dato acqua indica una quantità non negativa e la relativa unità.')
  }
  return { ...data, productionUnitIds: data.productionUnitIds.sort(), operatorIds: data.operatorIds.sort(), equipmentIds: data.equipmentIds.sort(),
    applicationMethod: data.applicationMethod || null, notes: data.notes || null, waterVolume: data.waterVolume || null, totalWater: data.totalWater || null }
}

const errors: Record<string, string> = {
  manual_fertilizer_unavailable: 'Verifica il nome del fertilizzante e che il magazzino sia disattivato.',
  garden_unavailable: 'Orto non disponibile.',
  fertilization_conflict: 'Questa fertilizzazione è già registrata con dati diversi.',
  movement_conflict: 'Il movimento di magazzino è già registrato con dati diversi.',
  insufficient_stock: 'Giacenza insufficiente per i fertilizzanti selezionati.',
  inventory_changed: 'La giacenza, l’unità o la data di acquisto del fertilizzante è cambiata.',
  fertilization_selection_unavailable: 'Una delle selezioni non è disponibile per questo orto o utente.',
}

function transferLabels(input: NotebookFertilizationInput, snapshot: NotebookFertilizationDetails) {
  if (!isNotebookFertilizationDetails(snapshot) || snapshot.products.length !== input.products.length ||
      snapshot.products.some((p, index) => {
        const original = input.products[index]
        return p.inventoryId !== original.inventoryId || p.movementId !== original.movementId || p.unit !== original.unit || p.quantity !== original.quantity
      }) || snapshot.waterVolume !== input.waterVolume || snapshot.totalWater !== input.totalWater) {
    throw Error('Lo storico locale non corrisponde alla fertilizzazione da trasferire.')
  }
  const names = (ids: string[], rows: {id:string;name:string}[]) => {
    const labels = Object.fromEntries(rows.map(row => [row.id, row.name]))
    if (ids.length !== rows.length || ids.some(id => !labels[id])) throw Error('Le anagrafiche dello storico locale sono incomplete.')
    return labels
  }
  return {
    productionUnits: names(input.productionUnitIds,snapshot.productionUnits), operators: names(input.operatorIds,snapshot.operators),
    equipment: names(input.equipmentIds,snapshot.equipment),
    products: Object.fromEntries(snapshot.products.map(p => [p.inventoryId,p.name])),
  }
}

export async function registerNotebookFertilization(db: Pick<SupabaseClient, 'rpc'>, input: NotebookFertilizationInput, expectedDetails?: NotebookFertilizationDetails) {
  const request = validateNotebookFertilization(input, calendarDate(new Date().toISOString()))
  const args = expectedDetails ? { p_input: request, p_labels: transferLabels(request,expectedDetails) } : { p_input: request }
  const { data, error } = await db.rpc('register_notebook_fertilization', args)
  if (error) {
    if (error.code === 'PGRST202' || error.code === '42883') throw Error('Lo schema del database non supporta ancora la registrazione delle fertilizzazioni.')
    throw Error(errors[error.message] || 'Registrazione della fertilizzazione non confermata.')
  }
  const receipt = z.object({ operationId: z.uuid(), logIds: z.array(z.uuid()) }).safeParse(data)
  if (!receipt.success || receipt.data.operationId !== request.operationId || receipt.data.logIds.length !== request.products.length ||
      receipt.data.logIds.some((id, i) => id !== request.products[i].movementId)) throw Error('Ricevuta della fertilizzazione non verificabile. Riprova con la stessa operazione.')
  return receipt.data
}

// Older registrations kept the selected area only in the original request.
// The header is the sole source of area for all products of one operation.
export function recordedFertilizationArea(row: Record<string, unknown>) {
  for (const value of [row.area_applied, row.requested_area]) {
    if (typeof value === 'number' && Number.isFinite(value) && value > 0) return value
  }
  return undefined
}
