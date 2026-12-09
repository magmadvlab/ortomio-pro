import type { SupabaseClient } from '@supabase/supabase-js'
import { planPages } from './cultivationPlan'
import { parseMaterialLot, type MaterialExit, type MaterialLot } from './notebookMaterials'

export async function readCloudMaterials(db: SupabaseClient, garden: string) {
  const rows = await planPages((offset) =>
    db
      .from('notebook_material_balances')
      .select('record,id')
      .eq('garden_id', garden)
      .order('id')
      .range(offset, offset + 99),
  )
  return rows.map((row) => parseMaterialLot(row.record))
}

export async function postCloudMaterial(
  db: SupabaseClient,
  garden: string,
  lot: MaterialLot,
  exits: MaterialExit[],
) {
  const { exits: _previousExits, ...receipt } = lot
  const { error } = await db.rpc('post_notebook_material', {
    p_garden: garden,
    p_receipt: receipt,
    p_exits: exits,
  })
  if (error) {
    if (error.message.includes('insufficient_stock'))
      throw Error('La quantità supera la giacenza disponibile.')
    if (error.message.includes('material_conflict'))
      throw Error('Esiste già una registrazione diversa con lo stesso identificativo.')
    throw Error('Registrazione non confermata dal database. Riprova con gli stessi dati.')
  }
}
