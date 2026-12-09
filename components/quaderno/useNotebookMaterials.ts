'use client'

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { useAuth } from '@/packages/core/hooks/useAuth'
import {
  materialArchiveKey,
  materialImported,
  readMaterialLots,
  receiveMaterial,
  withdrawMaterial,
  type MaterialLot,
  type MaterialExit,
  type MaterialCategory,
} from '@/services/notebookMaterials'
import { readCloudMaterials, postCloudMaterial } from '@/services/notebookMaterialsCloud'
import { planClient } from './PlanList'

const unavailable = Symbol('storageUnavailable')
const serverSnapshot = () => null
const cloud = process.env.NEXT_PUBLIC_NOTEBOOK_MATERIAL_STORAGE === 'supabase'
const changed = 'ortomio-material-stock'

export function useNotebookMaterials(garden: string) {
  const { user, loading } = useAuth()
  const key = user?.id && garden ? materialArchiveKey(user.id, garden) : null
  const getSnapshot = useCallback(() => {
    if (!key) return null
    try {
      return localStorage.getItem(key)
    } catch {
      return unavailable
    }
  }, [key])
  const subscribe = useCallback(
    (update: () => void) => {
      const onStorage = (e: StorageEvent) => {
        if (e.key === key || e.key === null) update()
      }
      window.addEventListener('storage', onStorage)
      window.addEventListener(changed, update)
      return () => {
        window.removeEventListener('storage', onStorage)
        window.removeEventListener(changed, update)
      }
    },
    [key],
  )
  const raw = useSyncExternalStore(subscribe, getSnapshot, serverSnapshot)
  const local = useMemo(() => {
    try {
      return typeof raw === 'symbol' ? null : readMaterialLots(raw)
    } catch {
      return null
    }
  }, [raw])
  const [revision, setRevision] = useState(0)
  const [remote, setRemote] = useState<{ key: string; lots: MaterialLot[] | null }>()
  useEffect(() => {
    if (!cloud || !key) return
    let current = true
    const load = async () => readCloudMaterials(planClient(), garden)
    load()
      .then((lots) => {
        if (current) setRemote({ key, lots })
      })
      .catch(() => {
        if (current) setRemote({ key, lots: null })
      })
    return () => {
      current = false
    }
  }, [garden, key, revision])
  const remoteLots = remote?.key === key ? remote?.lots : undefined
  const lots = (cloud ? remoteLots : local) ?? []
  const localError = local === null ? 'Archivio del browser non leggibile.' : ''
  const error =
    !key && !loading
      ? 'Accedi per consultare i lotti di questo orto.'
      : cloud
        ? remoteLots === null
          ? 'Archivio Supabase non disponibile. Verifica la connessione e la configurazione del Magazzino.'
          : ''
        : localError
  const refresh = () => setRevision((value) => value + 1)
  async function localWrite(change: (current: MaterialLot[]) => MaterialLot[]) {
    if (!key || error) throw Error(error || 'Account non disponibile.')
    if (!navigator.locks)
      throw Error('Per salvare usa un browser che supporti i blocchi di scrittura su localhost o HTTPS.')
    await navigator.locks.request(key, () => {
      const next = change(readMaterialLots(localStorage.getItem(key)))
      localStorage.setItem(key, JSON.stringify({ version: 1, lots: next }))
    })
    window.dispatchEvent(new Event(changed))
  }
  async function receive(lot: MaterialLot, today: string) {
    if (!cloud) return localWrite((current) => receiveMaterial(current, lot, today))
    receiveMaterial([], lot, today)
    await postCloudMaterial(planClient(), garden, lot, [])
    refresh()
  }
  async function withdraw(lot: MaterialLot, exit: MaterialExit, today: string) {
    if (!cloud) return localWrite((current) => withdrawMaterial(current, lot.category, lot.id, exit, today))
    if (!lot.exits.some((row) => row.id === exit.id))
      withdrawMaterial([lot], lot.category, lot.id, exit, today)
    await postCloudMaterial(planClient(), garden, lot, [exit])
    refresh()
  }
  const pending = useMemo(() => {
    if (!cloud || !local || !remoteLots) return []
    const byId = new Map(remoteLots.map((lot) => [lot.id, lot]))
    return local.filter((lot) => !materialImported(lot, byId.get(lot.id)))
  }, [local, remoteLots])
  async function importCategory(category: MaterialCategory) {
    if (!cloud || !remoteLots) throw Error('Database non disponibile.')
    try {
      for (const lot of pending.filter((row) => row.category === category))
        await postCloudMaterial(planClient(), garden, lot, lot.exits)
    } finally {
      refresh()
    }
  }
  return {
    lots,
    cloud,
    key,
    loading: loading || (cloud && !!key && remoteLots === undefined),
    error,
    localError,
    refresh,
    receive,
    withdraw,
    pending,
    importCategory,
  }
}
