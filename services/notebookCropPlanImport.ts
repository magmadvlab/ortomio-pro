import { readCsv } from './notebookImport'
import { calendarDate } from './qdcaCompliance'

export const cropPlanColumns = ['id_appezzamento', 'nome_unita', 'codice', 'coltura', 'varieta', 'inizio', 'fine', 'superficie_ha']

export function readCropPlan(csv: string, parcels: Set<string>) {
  const [header, ...records] = readCsv(csv.replace(/^\uFEFF/, ''))
  if (!header || header.join(';') !== cropPlanColumns.join(';') || records.length < 1 || records.length > 500) {
    throw Error('Usa il modello CSV OrtoMio e compila da 1 a 500 righe.')
  }
  return records.map((record,index) => {
    const [parcel,name,code,crop,variety,from,to,surface] = record
    const start = /^\d{4}-\d{2}-\d{2}$/.test(from) && calendarDate(from)
    const end = /^\d{4}-\d{2}-\d{2}$/.test(to) && calendarDate(to)
    const area = Number(surface?.replace(',','.'))
    if (record.length !== cropPlanColumns.length || !parcels.has(parcel) || !name || !crop ||
      [name,code,crop,variety].some(value => value.length > 200) || !start || !end || start > end || start < '1900-01-01' || start > '2200-12-31' ||
      !/^\d+(?:[.,]\d+)?$/.test(surface) || !Number.isFinite(area) || area <= 0) throw Error(`Riga ${index+2}: verifica appezzamento, nome, coltura, date e superficie.`)
    return {parcel,name,code,crop,variety,start,end,area}
  })
}
