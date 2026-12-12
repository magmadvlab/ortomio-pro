'use client'

import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '@/packages/core/hooks/useAuth'
import { planPages } from '@/services/cultivationPlan'
import {
  fertilizerMovement,
  validateFertilizerMove,
  type FertilizerMovement,
} from '@/services/notebookFertilizers'
import type { FertilizerStockRow } from '@/services/notebookStock'
import { requireStockActivation,recoverStock } from '@/services/notebookBrowserRecovery'
import { planClient } from './PlanList'

import { fertilizerLedgerKey, pendingFertilizerMovements, readFertilizerLedger, type FertilizationLabels } from '@/services/localFertilizationLedger'
import { registerNotebookFertilization, type NotebookFertilizationInput } from '@/services/notebookFertilizationService'

const cloud = true
const eventName = 'ortomio-fertilizer-movements'

function readBase(garden: string): Promise<FertilizerStockRow[]> {
  return planPages((offset) =>
    planClient()
      .from('fertilizer_inventory')
      .select('id,fertilizer_name,quantity,quantity_unit,expiry_date,storage_location,purchase_date')
      .eq('garden_id', garden)
      .order('fertilizer_name')
      .order('id')
      .range(offset, offset + 99),
  )
}

async function snapshot(garden: string, key: string) {
  const rows = await readBase(garden)
  const history = await planPages((offset) =>
    planClient()
      .from('notebook_fertilizer_movements')
      .select('payload')
      .eq('garden_id', garden)
      .order('id')
      .range(offset, offset + 99),
  )
  const movements = history.map((r) => fertilizerMovement.parse(r.payload))
  let ledger
  let localWarning = ''
  try {
    ledger = readFertilizerLedger(localStorage.getItem(key),garden)
  } catch {
    localWarning = 'Movimenti del browser non leggibili per il trasferimento.'
  }
  const requests = new Map<string,unknown>()
  const applications = ledger?.applications ?? []
  for (let offset=0; offset<applications.length; offset+=100) {
    const ids = applications.slice(offset,offset+100).map(row=>row.input.operationId)
    const {data,error} = await planClient().from('fertilizer_application_logs').select('id,notebook_request')
      .eq('garden_id',garden).in('id',ids)
    if (error?.code === '42703' && /\bnotebook_request\b/.test(error.message)) break
    if (error) throw error
    for (const row of data ?? []) requests.set(row.id,row.notebook_request)
  }
  return {
    rows,
    localWarning,
    conflicts: [] as string[],
    blocked: new Set<string>(),
    movements,
    pending: ledger ? pendingFertilizerMovements(ledger, movements, requests) : [],
  }
}

async function post(garden: string, moves: FertilizerMovement[]) {
  const { error } = await planClient().rpc('post_notebook_fertilizers', { p_garden: garden, p_moves: moves })
  if (error)
    throw Error(
      error.message.includes('insufficient_stock')
        ? 'La quantità supera la giacenza disponibile.'
        : 'Movimenti non confermati. Controlla il registro e riprova.',
    )
}

export function useFertilizerStock(garden: string) {
  const { user, loading } = useAuth()
  const key = garden && user?.id ? fertilizerLedgerKey(user.id, garden) : ''
  const [revision, setRevision] = useState(0)
  const refresh = useCallback(() => setRevision((n) => n + 1), [])
  const [result, setResult] = useState<{
    key: string
    data?: Awaited<ReturnType<typeof snapshot>>
    error?: string
  }>()
  useEffect(() => {
    if (!key) return
    let current = true
    snapshot(garden, key)
      .then((data) => {
        if (current) setResult({ key, data })
      })
      .catch(() => {
        if (current)
          setResult({ key, error: 'Lettura di inventario e movimenti fertilizzanti non riuscita.' })
      })
    return () => {
      current = false
    }
  }, [garden, key, revision])
  useEffect(() => {
    const changed = (e: StorageEvent) => {
      if (!e.key || e.key === key) refresh()
    }
    window.addEventListener('storage', changed)
    window.addEventListener(eventName, refresh)
    return () => {
      window.removeEventListener('storage', changed)
      window.removeEventListener(eventName, refresh)
    }
  }, [key, refresh])
  const active = result?.key === key ? result : undefined
  async function save(move: FertilizerMovement, today: string) {
    if (!key || !active?.data) throw Error('Seleziona un orto disponibile.')
    await requireStockActivation(planClient(),garden,'fertilizzanti')
    if(active.data.pending.length||active.data.localWarning)throw Error('Verifica prima il registro locale in Controlli.')
    if (!active.data.movements.some((m) => m.id === move.id))
      validateFertilizerMove(active.data.rows, move, today)
    await post(garden, [move])
    window.dispatchEvent(new Event(eventName))
  }
  async function registerApplication(input: NotebookFertilizationInput, _labels: FertilizationLabels, _today: string, stockEnabled=true) {
    if (!key || input.gardenId !== garden || !active?.data) throw Error('Seleziona un orto disponibile.')
    if(stockEnabled) await requireStockActivation(planClient(),garden,'fertilizzanti')
    if(stockEnabled && (active.data.pending.length||active.data.localWarning))throw Error('Verifica prima il registro locale in Controlli.')
    await registerNotebookFertilization(planClient(), input)
    window.dispatchEvent(new Event(eventName))
  }
  async function transfer() {
    if(!user?.id)throw Error('Account non disponibile.')
    try { await recoverStock(planClient(),user.id,garden,'fertilizzanti') } finally { refresh() }
  }
  return {
    data: active?.data,
    error: active?.error || (!loading && !key ? 'Accedi e seleziona un orto.' : ''),
    refresh,
    save,
    transfer,
    registerApplication,
    cloud,
  }
}
