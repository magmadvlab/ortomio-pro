import type { IStorageProvider } from '../packages/core/storage/interface'
import { allocateTotal, productAmount } from './plantAllocation'

// A correction changes the product or dose, never the set of recipients.
export async function refreshTreatmentShares(storage:IStorageProvider,id:string,targets?:string[]) {
  if (!storage.savePlantShares || !storage.getTreatment || !storage.getTreatmentRecipients)
    throw Error('Archivio delle quote non disponibile.')
  const record=await storage.getTreatment(id)
  if (!record?.garden_id) throw Error('Trattamento non disponibile.')
  const plants=targets ?? await storage.getTreatmentRecipients(record.garden_id,id)
  if (!plants.length) return []
  const amount=productAmount(Number(record.dosage),record.dosage_unit ?? '',record.area_treated,
    record.mixture_liters)
  if (!amount) throw Error('Base della dose incompleta.')
  const shares=allocateTotal(amount.value,plants.map(plantId=>({plantId,weight:1})))
  return storage.savePlantShares(record.garden_id,'treatment_register',id,shares.map(({plantId,quantity})=>({
    plantId,quantity,unit:amount.unit,operationDate:record.treatment_date,operationTime:record.application_time,
    productName:record.product_name,fieldRowId:record.field_row_id,gardenRowId:record.bed_row_id,
    notes:[record.notes,'Quota stimata uniforme'].filter(Boolean).join(' · '),
    operationContext:{allocation:{method:'Quota stimata uniforme',revision:record.revision_no}}
  })))
}
