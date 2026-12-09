'use client'

import { useCallback, useEffect, useState, useMemo, useSyncExternalStore } from 'react'
import { useAuth } from '@/packages/core/hooks/useAuth'
import { planPages } from '@/services/cultivationPlan'
import {
  fertilizerBalances,
  fertilizerMovement,
  validateFertilizerMove,
  type FertilizerMovement,
} from '@/services/notebookFertilizers'
import type { FertilizerStockRow } from '@/services/notebookStock'
import { planClient } from './PlanList'

import { appendLocalFertilization, fertilizerLedgerKey, localApplicationSnapshots, localFertilizationRows, pendingFertilizerMovements, readFertilizerLedger, type FertilizationLabels } from '@/services/localFertilizationLedger'
import { registerNotebookFertilization, type NotebookFertilizationInput } from '@/services/notebookFertilizationService'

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
    const movements = readFertilizerLedger(localStorage.getItem(key),garden).movements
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
        const ledger = readFertilizerLedger(localStorage.getItem(key),garden)
        const movements = ledger.movements
        const saved = movements.find((m) => m.id === move.id)
        if (saved && JSON.stringify(saved) === JSON.stringify(fertilizerMovement.parse(move))) return
        if (saved) throw Error('Identificativo già utilizzato.')
        const { rows, blocked } = fertilizerBalances(base, movements)
        if (blocked.has(move.inventoryId))
          throw Error('Verifica la giacenza del prodotto prima di registrare il movimento.')
        movements.push(validateFertilizerMove(rows, move, today))
        localStorage.setItem(key, JSON.stringify({ ...ledger, movements }))
      })
    }
    window.dispatchEvent(new Event(eventName))
  }
  async function registerApplication(input: NotebookFertilizationInput, labels: FertilizationLabels, today: string) {
    if (!key || input.gardenId !== garden || !active?.data) throw Error('Seleziona un orto disponibile.')
    if (cloud) {
      await registerNotebookFertilization(planClient(), input)
    } else {
      if (!navigator.locks) throw Error('Per registrare la fertilizzazione apri il Quaderno su localhost o HTTPS con un browser compatibile.')
      await navigator.locks.request(key, async () => {
        const base = await readBase(garden)
        const ledger = readFertilizerLedger(localStorage.getItem(key),garden)
        const next = appendLocalFertilization(ledger, base, input, labels, today)
        if (next !== ledger) localStorage.setItem(key, JSON.stringify(next))
      })
    }
    window.dispatchEvent(new Event(eventName))
  }
  async function transfer() {
    if (!cloud || !key || !active?.data?.pending.length) return
    const ledger = readFertilizerLedger(localStorage.getItem(key),garden)
    const owners = new Map(localApplicationSnapshots(ledger,garden).flatMap(app => app.input.products.map(p => [p.movementId,app] as const)))
    const sent = new Set<string>()
    let ordinary: FertilizerMovement[] = []
    try {
      for (const move of active.data.pending) {
        const application = owners.get(move.id)
        if (!application) { ordinary.push(move); continue }
        if (sent.has(application.input.operationId)) continue
        if (ordinary.length) {
          await post(garden, ordinary)
          ordinary = []
        }
        await registerNotebookFertilization(planClient(), application.input, application.details)
        sent.add(application.input.operationId)
      }
      if (ordinary.length) await post(garden, ordinary)
    } finally { refresh() }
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

export function useLocalFertilizationRows(garden: string) {
  const { user } = useAuth()
  const key = garden && user?.id ? fertilizerLedgerKey(user.id, garden) : ''
  const subscribe = useCallback((listener: () => void) => {
    const changed = (event: StorageEvent) => { if (!event.key || event.key === key) listener() }
    window.addEventListener('storage', changed)
    window.addEventListener(eventName, listener)
    return () => {
      window.removeEventListener('storage', changed)
      window.removeEventListener(eventName, listener)
    }
  }, [key])
  const read = useCallback(() => {
    try { return key ? localStorage.getItem(key) : null } catch { return '' }
  }, [key])
  const raw = useSyncExternalStore(subscribe, read, () => null)
  return useMemo(() => {
    try { return {rows: localFertilizationRows(readFertilizerLedger(raw,garden), garden), error: ''} }
    catch { return {rows: [], error: 'Le fertilizzazioni salvate in questo browser non sono leggibili.'} }
  }, [garden, raw])
}
