'use client'

import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '@/packages/core/hooks/useAuth'
import { type NotebookEntry } from '@/services/campaignNotebookService'
import { planPages } from '@/services/cultivationPlan'
import {
  readSeedlingMovements,
  seedlingBalances,
  seedlingMovement,
  validateSeedlingMove,
  type SeedlingMovement,
  type SeedlingBatchRow,
} from '@/services/notebookSeedlings'
import { requireStockActivation,recoverStock } from '@/services/notebookBrowserRecovery'
import { planClient } from './PlanList'

const cloud = true
const eventName = 'ortomio-seedling-movements'
function readBatches(garden: string): Promise<SeedlingBatchRow[]> {
  return planPages((offset) =>
    planClient()
      .from('seedling_batches')
      .select('id,plant_name,variety,sowing_date,quantity,initial_quantity,current_quantity,location')
      .eq('garden_id', garden)
      .order('id')
      .range(offset, offset + 99),
  )
}
async function snapshot(garden: string, key: string) {
  const base = await readBatches(garden)
  const history = await planPages((offset) =>
    planClient()
      .from('notebook_seedling_movements')
      .select('payload')
      .eq('garden_id', garden)
      .order('id')
      .range(offset, offset + 99),
  )
  const movements = history.map((r) => seedlingMovement.parse(r.payload))
  const known = new Map(movements.map((m) => [m.id, JSON.stringify(m)]))
  let pending: SeedlingMovement[] = []
  let localWarning = ''
  try {
    pending = readSeedlingMovements(localStorage.getItem(key)).filter(
      (m) => known.get(m.id) !== JSON.stringify(m),
    )
  } catch {
    localWarning = 'Movimenti del browser non leggibili per il trasferimento.'
  }
  return { ...seedlingBalances(base, []), movements, pending, localWarning }
}
async function post(garden: string, moves: SeedlingMovement[]) {
  const { error } = await planClient().rpc('post_notebook_seedlings', { p_garden: garden, p_moves: moves })
  if (error)
    throw Error('Registrazione non confermata. Verifica giacenza, trapianto e movimenti già presenti.')
}
export function useSeedlingStock(garden: string) {
  const { user, loading } = useAuth()
  const key = user?.id && garden ? 'ortomio:qdc:piantine:v1:' + JSON.stringify([user.id, garden]) : ''
  const [revision, setRevision] = useState(0)
  const refresh = useCallback(() => setRevision((v) => v + 1), [])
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
        if (current) setResult({ key, error: 'Lettura di archivio e movimenti piantine non riuscita.' })
      })
    return () => {
      current = false
    }
  }, [key, garden, revision])
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (!e.key || e.key === key) refresh()
    }
    window.addEventListener('storage', onStorage)
    window.addEventListener(eventName, refresh)
    return () => {
      window.removeEventListener('storage', onStorage)
      window.removeEventListener(eventName, refresh)
    }
  }, [key, refresh])
  const active = result?.key === key ? result : undefined
  async function save(move: SeedlingMovement, today: string, transplants: NotebookEntry[]) {
    if (!active?.data || !key) throw Error('Seleziona un orto disponibile.')
    await requireStockActivation(planClient(),garden,'piantine')
    if(active.data.pending.length||active.data.localWarning)throw Error('Verifica prima il registro locale in Controlli.')
    if (!active.data.movements.some((m) => m.id === move.id))
      validateSeedlingMove(active.data.batches, active.data.movements, move, today, transplants)
    await post(garden, [move])
    window.dispatchEvent(new Event(eventName))
  }
  async function transfer() {
    if(!user?.id)throw Error('Account non disponibile.')
    try { await recoverStock(planClient(),user.id,garden,'piantine') } finally { refresh() }
  }
  return {
    data: active?.data,
    error: active?.error || (!key && !loading ? 'Accedi e seleziona un orto.' : ''),
    save,
    transfer,
    refresh,
    cloud,
  }
}
