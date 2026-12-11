import { z } from 'zod'
import { fertilizerBalances, fertilizerMovement, validateFertilizerMove, type FertilizerMovement } from './notebookFertilizers'
import type { FertilizerStockRow } from './notebookStock'
import { validateNotebookFertilization, type NotebookFertilizationDetails, type NotebookFertilizationInput } from './notebookFertilizationService'

const namedResource = z.object({ id: z.uuid(), name: z.string().trim().min(1) })
const resources = z.object({
  productionUnits: z.array(namedResource),
  equipment: z.array(namedResource),
  operators: z.array(namedResource),
})
export type FertilizationLabels = z.infer<typeof resources>
interface LocalApplication {
  input: NotebookFertilizationInput
  labels: FertilizationLabels
}
export interface FertilizerLedger {
  version: 1
  movements: FertilizerMovement[]
  applications: LocalApplication[]
}

const archive = z.object({
  version: z.literal(1),
  movements: z.array(fertilizerMovement),
  applications: z.array(z.object({ input: z.custom<NotebookFertilizationInput>(), labels: resources })).default([]),
})

export function fertilizerLedgerKey(userId: string, garden: string) {
  return 'ortomio:qdc:fertilizzanti:v1:' + JSON.stringify([userId, garden])
}

export function readFertilizerLedger(raw: string | null, garden?:string): FertilizerLedger {
  const ledger = archive.parse(raw === null ? { version: 1, movements: [] } : JSON.parse(raw))
  const moves = new Map(ledger.movements.map(move => [move.id, move]))
  if (moves.size !== ledger.movements.length) throw Error('Movimenti fertilizzanti duplicati.')
  const operations = new Set<string>()
  for (const application of ledger.applications) {
    application.input = validateNotebookFertilization(application.input, '9999-12-31')
    if (garden && application.input.gardenId !== garden) throw Error('Il registro locale contiene una fertilizzazione di un altro orto.')
    const { operationId, products } = application.input
    if (operations.has(operationId)) throw Error('Fertilizzazione duplicata nel registro locale.')
    operations.add(operationId)
    for (const line of products) {
      const move = moves.get(line.movementId)
      if (!move || move.reference !== operationId || move.reason !== 'Impiego' ||
          move.date !== application.input.date || move.inventoryId !== line.inventoryId ||
          move.quantity !== line.quantity || move.unit !== line.unit) {
        throw Error('Scarico della fertilizzazione incoerente con il registro locale.')
      }
    }
  }
  return ledger
}

export function appendLocalFertilization(ledger: FertilizerLedger, base: FertilizerStockRow[],
  draft: NotebookFertilizationInput, labels: FertilizationLabels, today: string): FertilizerLedger {
  const input = validateNotebookFertilization(draft, today)
  const existing = ledger.applications.find(row => row.input.operationId === input.operationId)
  if (existing) {
    if (JSON.stringify(existing.input) !== JSON.stringify(input)) throw Error('Identificativo già utilizzato per una fertilizzazione diversa.')
    return ledger
  }
  const snapshots = resources.parse(labels)
  function match(ids: string[], selected: {id:string;name:string}[]) {
    const byId = new Map(selected.map(item => [item.id, item]))
    return ids.map(id => {
      const item = byId.get(id)
      if (!item) throw Error('Una delle risorse selezionate non è disponibile.')
      return item
    })
  }
  const savedLabels = {
    productionUnits: match(input.productionUnitIds, snapshots.productionUnits),
    equipment: match(input.equipmentIds, snapshots.equipment),
    operators: match(input.operatorIds, snapshots.operators),
  }
  const { rows, blocked } = fertilizerBalances(base, ledger.movements)
  const movements = input.products.map(line => {
    const row = rows.find(item => item.id === line.inventoryId)
    if (!row || blocked.has(row.id)) throw Error('Verifica la giacenza del fertilizzante selezionato.')
    if (ledger.movements.some(item => item.id === line.movementId)) throw Error('Identificativo movimento già utilizzato.')
    return validateFertilizerMove(rows, {
      id: line.movementId, inventoryId: row.id, product: row.fertilizer_name, unit: line.unit,
      date: input.date, reason: 'Impiego', quantity: line.quantity, reference: input.operationId, notes: '',
    }, today)
  })
  return {version: 1, movements: [...ledger.movements, ...movements], applications: [...ledger.applications, {input, labels: savedLabels}]}
}

// A posted stock movement alone does not establish that the dated application
// was registered. Compare its saved request to the actual database receipt.
export function pendingFertilizerMovements(ledger:FertilizerLedger, posted:FertilizerMovement[], requests:Map<string,unknown>) {
  const confirmed = new Set<string>()
  const applicationMoves = new Set<string>()
  for (const {input} of ledger.applications) {
    for (const product of input.products) applicationMoves.add(product.movementId)
    const request = requests.get(input.operationId)
    if (!request) continue
    const saved = validateNotebookFertilization(request as NotebookFertilizationInput,'9999-12-31')
    if (JSON.stringify(saved) === JSON.stringify(input)) {
      for (const product of input.products) confirmed.add(product.movementId)
    }
  }
  const ordinary = new Map(posted.map(move => [move.id,JSON.stringify(move)]))
  return ledger.movements.filter(move => applicationMoves.has(move.id)
    ? !confirmed.has(move.id)
    : ordinary.get(move.id) !== JSON.stringify(move))
}

function historicalFertilizationDetails({input,labels}:LocalApplication, byId:Map<string,FertilizerMovement>):NotebookFertilizationDetails {
  const products = input.products.map(p => {
    const move = byId.get(p.movementId)
    if (!move) throw Error('Scarico della fertilizzazione non disponibile.')
    return {...p,name:move.product}
  })
  return {...labels, ...(input.bbchStage!=null?{bbchStage:input.bbchStage}:{}), products, waterVolume:input.waterVolume ?? null,totalWater:input.totalWater ?? null}
}

export function localApplicationSnapshots(ledger:FertilizerLedger, garden:string) {
  const byId = new Map(ledger.movements.map(move => [move.id,move]))
  return ledger.applications.filter(({input})=>input.gardenId===garden).map(application=>({
    input:application.input,details:historicalFertilizationDetails(application,byId),
  }))
}

export function localFertilizationRows(ledger: FertilizerLedger, garden: string) {
  return localApplicationSnapshots(ledger,garden).flatMap(({input,details:notebook_details}) => {
    const {products,operators}=notebook_details
    return products.map(p => ({
      id: p.movementId, garden_id: garden, application_date: input.date, fertilizer_name: p.name,
      dosage: p.quantity, dosage_unit: p.unit, application_method: input.applicationMethod ?? null,
      operator_name: operators.map(item => item.name).join(', '), notes: input.notes ?? null,
      notebook_operation_id: input.operationId, notebook_details,
    }))
  })
}
