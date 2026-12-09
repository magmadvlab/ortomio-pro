import type { DocumentTarget } from './notebookDirectory'

export const documentViews = [
  ['company', 'Documenti azienda'],
  ['units', 'Documenti unità produttive'],
  ['operations', 'Documenti operazioni'],
  ['operators', 'Documenti operatori aziendali'],
  ['equipment', 'Documenti attrezzature'],
] as const
export type DocumentView = typeof documentViews[number][0]

export function documentView(target: DocumentTarget): DocumentView | undefined {
  if (target.event_kind) return 'operations'
  switch (target.target_table) {
    case 'farm_profiles': return 'company'
    case 'farm_parcels': case 'farm_estates': return 'units'
    case 'farm_operators': return 'operators'
    case 'farm_equipment': return 'equipment'
  }
}

export function validDuringYear(year: string, from?: string | null, until?: string | null) {
  return !year || ((!from || from <= year + '-12-31') && (!until || until >= year + '-01-01'))
}
