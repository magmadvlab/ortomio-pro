import { getSupabaseClient } from '@/config/supabase'
import { planPages } from './cultivationPlan'

export type Versioned<T> = T & { revision: number }

function database() {
  const db = getSupabaseClient()
  if (!db) throw Error('Connessione al Quaderno non disponibile.')
  return db
}

export type RegisterView = 'notebook_cadastre_register' | 'notebook_rotation_register' | 'notebook_fertilization_register'

export function loadRegister<T>(view: RegisterView, garden: string, campaign?: number) {
  return planPages<Versioned<T>>(async offset => {
    let query = database().from(view).select('id,revision,payload').eq('garden_id', garden)
    if (campaign !== undefined) query = query.eq('campaign', campaign)
    const { data, error } = await query.order('id').range(offset, offset + 99)
    return { data: data?.map(row => ({ ...row.payload, id: row.id, revision: row.revision })) ?? null, error }
  })
}

export async function saveRegister(rpc: string, args: Record<string, unknown>, revision: number) {
  const { data, error } = await database().rpc(rpc, { ...args, p_revision: revision })
  if (error?.message === 'revision_conflict') throw Error('La scheda è cambiata in un’altra sessione. Riapri la versione aggiornata.')
  if (error?.message === 'garden_unavailable') throw Error('L’orto è archiviato o il ruolo non consente questa modifica.')
  if (error) throw Error(error.message)
  if (data !== revision + 1) throw Error('Il database non ha confermato la revisione attesa.')
  return data as number
}
