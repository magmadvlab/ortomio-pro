import { getSupabaseClient } from '@/config/supabase'
import { planPages } from './cultivationPlan'
import { readCadastre, type CadastralParcel } from './notebookCadastre'

function database() {
  const db = getSupabaseClient()
  if (!db) throw Error('Connessione non disponibile.')
  return db
}

export async function loadNotebookCadastre(garden: string) {
  const rows = await planPages(offset => database().from('notebook_cadastral_parcels')
    .select('parcel_data').eq('garden_id',garden).order('id').range(offset,offset+99))
  return readCadastre(JSON.stringify(rows.map(row=>row.parcel_data)))
}

export async function saveNotebookCadastre(garden: string, rows: CadastralParcel[], expected: CadastralParcel | null = null) {
  const {error} = await database().rpc('save_notebook_cadastral_parcels',{
    p_garden:garden,p_rows:rows,p_expected:expected,
  })
  if (error) throw Error(error.message)
}
