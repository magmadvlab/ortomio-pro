import { getSupabaseClient } from '@/config/supabase'
import { planPages } from './cultivationPlan'
import { requireCycleCoverage, type ProductionCycle } from './productionCycleRegister'

function database() {
  const db = getSupabaseClient()
  if (!db) throw Error('Connessione non disponibile.')
  return db
}

export async function loadAutomaticUnitCodes(garden: string) {
  const {data,error} = await database().rpc('notebook_automatic_unit_codes',{p_garden:garden})
  if (error || typeof data !== 'boolean') throw Error('Impossibile leggere la modalità di numerazione.')
  return data
}

export async function loadProductionCycles(garden: string) {
  const db = database()
  const rows = await planPages(offset => db.from('notebook_production_cycles')
    .select('id,revision,parcel_id,campaign,cultivated_ha,fields,flags,protocol_changes')
    .eq('garden_id', garden).order('id').range(offset, offset + 99))
  return rows.map(row => ({
    id: row.id, revision: row.revision, parcel: row.parcel_id, year: row.campaign, area: Number(row.cultivated_ha),
    fields: row.fields, flags: row.flags, protocolChanges: row.protocol_changes,
  })) as ProductionCycle[]
}

export async function saveProductionCycles(garden: string, cycles: ProductionCycle[]) {
  if (!cycles.length) return
  const { error } = await database().rpc('save_notebook_cycles',{p_garden:garden,
    p_rows:cycles.map(cycle=>({...cycle,revision:cycle.revision??0}))})
  if (error) throw Error(error.message)
}

export async function loadDeliverySites(garden: string) {
  const db = database()
  const rows = await planPages(offset => db.from('notebook_delivery_sites').select('name')
    .eq('garden_id', garden).order('name').range(offset, offset + 99))
  return rows.map(row => String(row.name))
}

export async function verifyCycleCoverage(user: string | undefined, garden: string, parcels: string[], date: string, eppoCode?: string|null) {
  if (!user || !parcels.length) return
  requireCycleCoverage(await loadProductionCycles(garden), parcels, date, eppoCode)
}
