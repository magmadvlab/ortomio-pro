import { useEffect, useState } from 'react'
import { loadRegister, type RegisterView, type Versioned } from '@/services/notebookSharedRegister'

export function useSharedRegister<T>(view: RegisterView, user: string | undefined, garden: string, campaign?: number) {
  const key = JSON.stringify([view, user, garden, campaign])
  const [result, setResult] = useState<{ key: string; rows?: Versioned<T>[]; error?: string }>()
  const [version, setVersion] = useState(0)
  useEffect(() => {
    if (!user || !garden) return
    let current = true
    loadRegister<T>(view, garden, campaign).then(
      rows => { if (current) setResult({ key, rows }) },
      () => { if (current) setResult({ key, error: 'Lettura del registro condiviso non riuscita.' }) },
    )
    return () => { current = false }
  }, [key, view, user, garden, campaign, version])
  return { ...(result?.key === key ? result : {}), refresh: () => setVersion(n => n + 1) }
}
