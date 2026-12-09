'use client'

import { useCallback, useMemo, useSyncExternalStore } from 'react'
import { useAuth } from '@/packages/core/hooks/useAuth'
import {
  addMonitoring,
  monitoringKey,
  readMonitoring,
  type MonitorRecord,
} from '@/services/notebookMonitoring'

const changed = 'ortomio-monitoraggi'
const unavailable = Symbol('unavailable')
export function useNotebookMonitoring(garden: string) {
  const { user, loading } = useAuth()
  const key = garden && user?.id ? monitoringKey(user.id, garden) : ''
  const snapshot = useCallback(() => {
    try {
      return key ? localStorage.getItem(key) : null
    } catch {
      return unavailable
    }
  }, [key])
  const subscribe = useCallback(
    (update: () => void) => {
      const onStorage = (e: StorageEvent) => {
        if (!e.key || e.key === key) update()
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
  const raw = useSyncExternalStore(subscribe, snapshot, () => null)
  const records = useMemo(() => {
    try {
      return raw === unavailable ? null : readMonitoring(raw)
    } catch {
      return null
    }
  }, [raw])
  async function save(record: MonitorRecord, year: number, today: string) {
    if (!key || !records) throw Error('Archivio locale non disponibile.')
    if (!navigator.locks)
      throw Error('Per salvare apri il Quaderno su localhost o HTTPS con un browser compatibile.')
    await navigator.locks.request(key, () => {
      const next = addMonitoring(readMonitoring(localStorage.getItem(key)), record, year, today)
      localStorage.setItem(key, JSON.stringify({ version: 1, records: next }))
    })
    window.dispatchEvent(new Event(changed))
  }
  return {
    records,
    save,
    loading,
    error:
      !key && !loading
        ? 'Accedi e seleziona un orto.'
        : records === null
          ? 'Archivio monitoraggi del browser non leggibile.'
          : '',
  }
}
