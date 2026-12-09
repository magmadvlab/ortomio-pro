'use client'

import { useEffect, useState } from 'react'
import { useAuth } from '@/packages/core/hooks/useAuth'
import { planPages } from '@/services/cultivationPlan'
import { addMonitoring, monitoringKey, readMonitoring, type MonitorRecord } from '@/services/notebookMonitoring'
import { materialArchiveKey, readMaterialLots } from '@/services/notebookMaterials'
import { postCloudMaterial } from '@/services/notebookMaterialsCloud'
import { planClient } from './PlanList'

async function readRegister(garden: string) {
  const db = planClient()
  const rows = await planPages(offset => db.from('notebook_monitoring_register')
    .select('sequence,payload').eq('garden_id', garden).order('sequence').range(offset, offset + 99))
  return {
    revision: rows.at(-1)?.sequence ?? 0,
    records: readMonitoring(JSON.stringify({version: 1, records: rows.map(row => row.payload)})),
  }
}

async function append(garden: string, user: string, revision: number, records: MonitorRecord[]) {
  const db = planClient()
  const lotIds = [...new Set(records.flatMap(row =>
    (row.kind === 'posa' || row.kind === 'rilievo') && row.lotId ? [row.lotId] : [],
  ))]
  if (lotIds.length) {
    const { data, error } = await db.from('notebook_material_lots').select('id').eq('garden_id', garden).in('id', lotIds)
    if (error) throw Error(error.message)
    const existing = new Set(data.map(row => row.id))
    const missing = lotIds.filter(id => !existing.has(id))
    if (missing.length) {
      const local = readMaterialLots(localStorage.getItem(materialArchiveKey(user, garden)))
      for (const id of missing) {
        const lot = local.find(item => item.id === id && item.category === 'trappole')
        if (!lot) throw Error('Il lotto della trappola non è disponibile nel magazzino di questo orto.')
        await postCloudMaterial(db, garden, lot, lot.exits)
      }
    }
  }
  const {error} = await db.rpc('append_notebook_monitoring', {
    p_garden: garden, p_expected: revision, p_records: records,
  })
  if (error?.message === 'monitoring_register_changed') {
    throw Error('Il registro è cambiato in un’altra sessione. Riprova il salvataggio.')
  }
  if (error) throw Error(error.message)
}

export function useNotebookMonitoring(garden: string, readOnly = false) {
  const { user, loading } = useAuth()
  const key = garden && user?.id ? monitoringKey(user.id, garden) : ''
  const [result, setResult] = useState<{ key: string; records: MonitorRecord[] | null; error: string }>()
  const [revision, retry] = useState(0)
  const userId = user?.id
  useEffect(() => {
    if (!key || !userId) return
    let current = true
    async function load() {
      const remote = await readRegister(garden)
      const legacy = readOnly ? [] : readMonitoring(localStorage.getItem(key))
      const existing = new Set(remote.records.map(row => row.id))
      const missing = legacy.filter(row => !existing.has(row.id))
      if (missing.length && userId) await append(garden, userId, remote.revision, missing)
      const records = missing.length ? (await readRegister(garden)).records : remote.records
      if (current) setResult({key, records, error: ''})
    }
    void load().catch(cause => {
      if (current) setResult({key, records: null, error: cause instanceof Error ? cause.message : 'Lettura del registro non riuscita.'})
    })
    return () => { current = false }
  }, [garden, key, readOnly, revision, userId])

  async function save(record: MonitorRecord, year: number, today: string) {
    if (!key || !userId || readOnly) throw Error('Registro non disponibile per il salvataggio.')
    const remote = await readRegister(garden)
    const next = addMonitoring(remote.records, record, year, today)
    await append(garden, userId, remote.revision, next.slice(-1))
    setResult({key, records: next, error: ''})
  }

  const current = result?.key === key ? result : undefined
  return {
    records: current?.records ?? null,
    save,
    retry: () => retry(value => value + 1),
    loading: loading || (!!key && !current),
    error: !key && !loading ? 'Accedi e seleziona un orto.' : current?.error ?? '',
  }
}
