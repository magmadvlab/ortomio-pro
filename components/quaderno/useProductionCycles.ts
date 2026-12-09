import { useEffect, useState } from 'react'
import { loadProductionCycles } from '@/services/productionCycleStorage'
import type { ProductionCycle } from '@/services/productionCycleRegister'

export function useProductionCycles(garden: string, user: string | undefined) {
  const [result, setResult] = useState<{ garden: string; user: string; cycles?: ProductionCycle[]; error?: boolean }>()
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    if (!user) return
    let active = true
    loadProductionCycles(garden).then(
      cycles => { if (active) setResult({ garden, user, cycles }) },
      () => { if (active) setResult({ garden, user, error: true }) },
    )
    return () => { active = false }
  }, [garden, user, revision])
  const current = result?.garden === garden && result.user === user ? result : undefined
  return { ...current, refresh: () => setRevision(value => value + 1) }
}
