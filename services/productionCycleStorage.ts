import { getSupabaseClient } from '@/config/supabase'
import { planPages } from './cultivationPlan'
import { requireCycleCoverage, type ProductionCycle } from './productionCycleRegister'

function database() {
  const db = getSupabaseClient()
  if (!db) throw Error('Connessione non disponibile.')
  return db
}

export async function loadProductionCycles(garden: string) {
  const db = database()
  const rows = await planPages(offset => db.from('notebook_production_cycles')
    .select('id,parcel_id,campaign,cultivated_ha,fields,flags,protocol_changes')
    .eq('garden_id', garden).order('id').range(offset, offset + 99))
  return rows.map(row => ({
    id: row.id, parcel: row.parcel_id, year: row.campaign, area: Number(row.cultivated_ha),
    fields: row.fields, flags: row.flags, protocolChanges: row.protocol_changes,
  })) as ProductionCycle[]
}

export async function saveProductionCycles(garden: string, cycles: ProductionCycle[], importLegacy = false) {
  if (!cycles.length) return
  const { error } = await database().from('notebook_production_cycles').upsert(cycles.map(cycle => ({
    id: cycle.id, garden_id: garden, parcel_id: cycle.parcel, campaign: cycle.year,
    cultivated_ha: cycle.area, fields: cycle.fields, flags: cycle.flags,
    protocol_changes: cycle.protocolChanges ?? [],
  })), { onConflict: 'id', ignoreDuplicates: importLegacy })
  if (error) throw Error(error.message)
}

export async function loadDeliverySites(garden: string) {
  const db = database()
  const rows = await planPages(offset => db.from('notebook_delivery_sites').select('name')
    .eq('garden_id', garden).order('name').range(offset, offset + 99))
  return rows.map(row => String(row.name))
}

export async function verifyCycleCoverage(user: string | undefined, garden: string, parcels: string[], date: string) {
  if (!user || !parcels.length) return
  requireCycleCoverage(await loadProductionCycles(garden), parcels, date)
}
