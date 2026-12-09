'use client'

import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '@/packages/core/hooks/useAuth'
import { planPages } from '@/services/cultivationPlan'
import {
  fertilizerBalances,
  fertilizerMovement,
  readFertilizerMovements,
  validateFertilizerMove,
  type FertilizerMovement,
} from '@/services/notebookFertilizers'
import type { FertilizerStockRow } from '@/services/notebookStock'
import { planClient } from './PlanList'

const cloud = process.env.NEXT_PUBLIC_NOTEBOOK_FERTILIZER_STORAGE === 'supabase'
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
  if (!cloud) {
    const movements = readFertilizerMovements(localStorage.getItem(key))
    return {
      ...fertilizerBalances(rows, movements),
      movements,
      pending: [] as FertilizerMovement[],
      localWarning: '',
    }
  }
  const history = await planPages((offset) =>
    planClient()
      .from('notebook_fertilizer_movements')
      .select('payload')
      .eq('garden_id', garden)
      .order('id')
      .range(offset, offset + 99),
  )
  const movements = history.map((r) => fertilizerMovement.parse(r.payload))
  const known = new Map(movements.map((m) => [m.id, JSON.stringify(m)]))
  let local: FertilizerMovement[] = []
  let localWarning = ''
  try {
    local = readFertilizerMovements(localStorage.getItem(key))
  } catch {
    localWarning = 'Movimenti del browser non leggibili per il trasferimento.'
  }
  return {
    rows,
    localWarning,
    conflicts: [] as string[],
    blocked: new Set<string>(),
    movements,
    pending: local.filter((m) => known.get(m.id) !== JSON.stringify(m)),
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
  const key = garden && user?.id ? 'ortomio:qdc:fertilizzanti:v1:' + JSON.stringify([user.id, garden]) : ''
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
    if (cloud) {
      if (!active.data.movements.some((m) => m.id === move.id))
        validateFertilizerMove(active.data.rows, move, today)
      await post(garden, [move])
    } else {
      if (!navigator.locks)
        throw Error(
          'Per registrare i movimenti apri il Quaderno su localhost o HTTPS con un browser compatibile.',
        )
      await navigator.locks.request(key, async () => {
        const base = await readBase(garden)
        const movements = readFertilizerMovements(localStorage.getItem(key))
        const saved = movements.find((m) => m.id === move.id)
        if (saved && JSON.stringify(saved) === JSON.stringify(fertilizerMovement.parse(move))) return
        if (saved) throw Error('Identificativo già utilizzato.')
        const { rows, blocked } = fertilizerBalances(base, movements)
        if (blocked.has(move.inventoryId))
          throw Error('Verifica la giacenza del prodotto prima di registrare il movimento.')
        movements.push(validateFertilizerMove(rows, move, today))
        localStorage.setItem(key, JSON.stringify({ version: 1, movements }))
      })
    }
    window.dispatchEvent(new Event(eventName))
  }
  async function transfer() {
    if (!cloud || !active?.data?.pending.length) return
    await post(garden, active.data.pending)
    refresh()
  }
  return {
    data: active?.data,
    error: active?.error || (!loading && !key ? 'Accedi e seleziona un orto.' : ''),
    refresh,
    save,
    transfer,
    cloud,
  }
}
