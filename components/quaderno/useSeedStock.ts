'use client'

import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '@/packages/core/hooks/useAuth'
import { type NotebookEntry } from '@/services/campaignNotebookService'
import { planPages } from '@/services/cultivationPlan'
import {
  readSeedMovements,
  seedBalances,
  seedMovement,
  validateSeedMove,
  type SeedMovement,
  type SeedPacketRow,
} from '@/services/notebookSeeds'
import { requireStockActivation,recoverStock } from '@/services/notebookBrowserRecovery'
import { planClient } from './PlanList'

const cloud = true
const eventName = 'ortomio-seed-movements'
function readPackets(garden: string): Promise<SeedPacketRow[]> {
  return planPages((offset) =>
    planClient()
      .from('seed_inventory')
      .select('id,species_name,variety_name,purchase_date,expiry_year,current_quantity,quantity_remaining')
      .eq('garden_id', garden)
      .order('id')
      .range(offset, offset + 99),
  )
}
async function snapshot(garden: string, key: string) {
  const base = await readPackets(garden)
  const history = await planPages((offset) =>
    planClient()
      .from('notebook_seed_movements')
      .select('payload')
      .eq('garden_id', garden)
      .order('id')
      .range(offset, offset + 99),
  )
  const movements = history.map((r) => seedMovement.parse(r.payload))
  const known = new Map(movements.map((m) => [m.id, JSON.stringify(m)]))
  let pending: SeedMovement[] = []
  let localWarning = ''
  try {
    pending = readSeedMovements(localStorage.getItem(key)).filter(
      (m) => known.get(m.id) !== JSON.stringify(m),
    )
  } catch {
    localWarning = 'Movimenti del browser non leggibili per il trasferimento.'
  }
  return { ...seedBalances(base, []), movements, pending, localWarning }
}
async function post(garden: string, moves: SeedMovement[]) {
  const { error } = await planClient().rpc('post_notebook_seeds', { p_garden: garden, p_moves: moves })
  if (error) throw Error('Registrazione non confermata. Verifica giacenza, semina e movimenti già presenti.')
}
export function useSeedStock(garden: string) {
  const { user, loading } = useAuth()
  const key = user?.id && garden ? 'ortomio:qdc:sementi:v1:' + JSON.stringify([user.id, garden]) : ''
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
        if (current) setResult({ key, error: 'Lettura di archivio e movimenti sementi non riuscita.' })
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
  async function save(move: SeedMovement, today: string, sowings: NotebookEntry[]) {
    if (!active?.data || !key) throw Error('Seleziona un orto disponibile.')
    await requireStockActivation(planClient(),garden,'sementi')
    if(active.data.pending.length||active.data.localWarning)throw Error('Verifica prima il registro locale in Controlli.')
    if (!active.data.movements.some((m) => m.id === move.id))
      validateSeedMove(active.data.packets, active.data.movements, move, today, sowings)
    await post(garden, [move])
    window.dispatchEvent(new Event(eventName))
  }
  async function transfer() {
    if(!user?.id)throw Error('Account non disponibile.')
    try { await recoverStock(planClient(),user.id,garden,'sementi') } finally { refresh() }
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
