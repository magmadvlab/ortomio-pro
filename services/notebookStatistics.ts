import {bbchCode} from './notebookBbch'
import { matchesNotebookParcel, type NotebookEntry, type NotebookRow } from './campaignNotebookService'
import type { ProductionCycle } from './productionCycleRegister'

export const statisticsSections = ['Unità produttive', 'Interventi', 'Agrofarmaci', 'Esportazioni per la sostenibilità'] as const
export type StatisticsSection = typeof statisticsSections[number]
export type StatisticsCell = string | number
export type StatisticsRow = { start: string; end: string; values: Record<string, StatisticsCell> }
export type StatisticsFilters = Record<string, string>
export type StatisticsOperation = {
  occurred_on: string; operation: string; parcel_ids: string[]
  details: Record<string, StatisticsCell | boolean>; notes: string
}

export function filterStatistics(rows: StatisticsRow[], filters: StatisticsFilters) {
  return rows.filter(({ start, end, values }) =>
    (!filters.from || end >= filters.from) && (!filters.to || start <= filters.to) &&
    (!filters.minArea || Number(values['Superficie (ha)']) >= Number(filters.minArea)) &&
    (!filters.maxArea || Number(values['Superficie (ha)']) <= Number(filters.maxArea)) &&
    [['flower', 'Fioritura'], ['harvest', 'Prima raccolta']].every(([key, column]) => {
      const date = String(values[column] ?? '')
      return (!filters[key + 'From'] || date >= filters[key + 'From']) &&
        (!filters[key + 'To'] || (date !== '' && date <= filters[key + 'To']))
    }) &&
    Object.entries(values).every(([key, value]) => !filters[key] || filters[key] === String(value)),
  )
}

const unitColumns = ['Unità produttiva', 'Codice appezzamento', 'Coltura', 'Varietà', 'Coltura precedente', 'Sede di conferimento', 'Provincia aziendale', 'Superficie (ha)', 'Inizio', 'Fine', 'Fioritura', 'Prima raccolta']
const operationColumns = ['Data', 'Intervento', 'Appezzamento', 'Coltura', 'Descrizione','BBCH']
const productColumns = ['Prodotto', 'Autorizzazione', 'Sostanza attiva', 'Dose', 'Unità dose', 'Superficie trattata (m²)']
const sustainabilityColumns = ['Acqua (L)', 'Quantità raccolta', 'Unità raccolta', 'Azoto (N)', 'Fosforo (P)', 'Potassio (K)']

export function statisticsData(section: StatisticsSection, cycles: ProductionCycle[], plots: NotebookRow[],
  entries: NotebookEntry[], parcel: string, provinces: Record<string,string>, operations: StatisticsOperation[] = []): { columns: string[]; rows: StatisticsRow[] } {
  if (section === 'Unità produttive') {
    const byPlot = new Map(plots.map(plot => [plot.id, plot]))
    const chronological = [...cycles].sort((a,b) => b.fields.end.localeCompare(a.fields.end))
    const rows = cycles.filter(cycle => !parcel || cycle.parcel === parcel).map(cycle => {
      const { fields } = cycle
      const plot = byPlot.get(cycle.parcel)
      const previous = chronological.find(candidate => candidate.parcel === cycle.parcel && candidate.fields.end < fields.start)
      const crop = fields.crop?.trim().toLocaleLowerCase('it')
      const harvest = crop ? entries.find(entry => entry.kind === 'Raccolta' && matchesNotebookParcel(entry, cycle.parcel) &&
        entry.crop.trim().toLocaleLowerCase('it') === crop &&
        entry.date >= fields.start && entry.date <= fields.end) : undefined
      return { start: fields.start, end: fields.end, values: {
        'Unità produttiva': fields.name, 'Codice appezzamento': fields.code || String(plot?.pcg_reference ?? ''),
        Coltura: fields.crop, Varietà: fields.variety || '', 'Coltura precedente': previous?.fields.crop || '',
        'Sede di conferimento': fields.destination || '', 'Provincia aziendale': provinces[String(plot?.farm_id)] || '',
        'Superficie (ha)': cycle.area, Inizio: fields.start, Fine: fields.end, Fioritura: fields.flowerStart || '',
        'Prima raccolta': harvest?.date || fields.harvest || '',
      } }
    })
    return { columns: unitColumns, rows }
  }

  const products = section === 'Agrofarmaci'
  const sustainability = section === 'Esportazioni per la sostenibilità'
  const columns = [...operationColumns, ...(products ? productColumns : sustainability ? sustainabilityColumns : [])]
  const rows = entries.filter(entry => !entry.details.voided_at && (!parcel || matchesNotebookParcel(entry, parcel)) &&
    (!products || entry.kind === 'Trattamento') &&
    (!sustainability || ['Irrigazione', 'Raccolta', 'Concimazione'].includes(entry.kind))).map(entry => {
    const { details } = entry
    const cell = (key: string) => {
      const value = details[key]
      return typeof value === 'string' || typeof value === 'number' ? value : ''
    }
    const values: Record<string, StatisticsCell> = {
      Data: entry.date, Intervento: entry.kind,
      Appezzamento: entry.productionUnits?.map(unit => unit.name).join(', ') || entry.parcel,
      Coltura: entry.crop, Descrizione: entry.title, BBCH:bbchCode(details.bbch_stage),
    }
    if (products) Object.assign(values, {
      Prodotto: cell('product_name'), Autorizzazione: cell('registration_number'), 'Sostanza attiva': cell('active_ingredient'),
      Dose: cell('dosage'), 'Unità dose': cell('dosage_unit'), 'Superficie trattata (m²)': cell('area_treated'),
    })
    if (sustainability) Object.assign(values, {
      'Acqua (L)': cell('liters_applied'), 'Quantità raccolta': cell('quantity'), 'Unità raccolta': cell('unit'),
      'Azoto (N)': cell('nitrogen_n'), 'Fosforo (P)': cell('phosphorus_p'), 'Potassio (K)': cell('potassium_k'),
    })
    return { start: entry.date, end: entry.date, values }
  })
  const plotNames = new Map(plots.map(plot => [plot.id, String(plot.name ?? '')]))
  for (const operation of operations) {
    if (operation.operation === 'Calcola botte' || (parcel && !operation.parcel_ids.includes(parcel))) continue
    const details = operation.details
    if (products && !['Confusione sessuale / Disorientamento', 'Concia sementi', 'Disinfestazione magazzini derrate', 'Trattamenti su Derrata'].includes(operation.operation)) continue
    if (sustainability && !['Irrigazioni', 'Raccolte'].includes(operation.operation)) continue
    const values: Record<string, StatisticsCell> = {
      Data: operation.occurred_on, Intervento: operation.operation,
      Appezzamento: operation.parcel_ids.map(id => plotNames.get(id) || id).join(', '),
      Coltura: '', Descrizione: operation.notes, BBCH:bbchCode(details.bbchStage),
    }
    if (products && typeof details.product === 'string') values.Prodotto = details.product
    if (sustainability && operation.operation === 'Irrigazioni' && typeof details.waterTotal === 'number') {
      values['Acqua (L)'] = details.waterTotal * 1000
    }
    rows.push({ start: operation.occurred_on, end: operation.occurred_on, values })
  }
  return { columns, rows: rows.sort((a,b) => a.start.localeCompare(b.start)) }
}
