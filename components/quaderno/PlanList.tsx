'use client'

import { useState, useEffect, type ReactNode } from 'react'
import { getSupabaseClient } from '@/config/supabase'

export function planClient() {
  const db = getSupabaseClient()
  if (!db) throw new Error('Connessione non disponibile.')
  return db
}

// Il genitore rimonta il pannello al cambio di orto, campagna, filtro o voce.
export function PlanList<T>({
  title,
  load,
  children,
  empty = 'Nessun dato presente.',
  renderEmpty = false,
}: {
  title: string
  load: () => Promise<T[]>
  children: (rows: T[]) => ReactNode
  empty?: string
  renderEmpty?: boolean
}) {
  const [rows, setRows] = useState<T[]>()
  const [error, setError] = useState(false)
  const [attempt, retry] = useState(0)
  useEffect(() => {
    let current = true
    setError(false)
    load()
      .then((result) => {
        if (current) setRows(result)
      })
      .catch(() => {
        if (current) setError(true)
      })
    return () => {
      current = false
    }
  }, [load, attempt])
  return (
    <section className="space-y-2">
      <h4 className="font-semibold">{title}</h4>
      {error ? (
        <p role="alert">
          Lettura non riuscita.{' '}
          <button className="underline" onClick={() => retry((n) => n + 1)}>
            Riprova
          </button>
        </p>
      ) : !rows ? (
        <p role="status">Caricamento…</p>
      ) : rows.length || renderEmpty ? (
        children(rows)
      ) : (
        <p>{empty}</p>
      )}
    </section>
  )
}
