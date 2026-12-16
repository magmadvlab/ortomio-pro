import type {NotebookEntry,NotebookRow} from './campaignNotebookService'
import type {NutritionTreatment, TreatmentProduct} from '@/types/nutrition'
import {catalogNumber} from './ministryCatalog'

const categories:Record<string,string>={
  weed_control:'Controllo infestanti',growth_regulation:'Regolazione crescita',
  disease_control:'Controllo malattie',pest_control:'Controllo parassiti',
  curative:'Curativo',preventive:'Preventivo',nutrient:'Nutrizione',fertilization:'Concimazione',
}
export function categoryLabel(key:unknown) {
  const value=String(key??'')
  return Object.hasOwn(categories,value)?categories[value]:value
}
const normalize=(value:unknown)=>String(value??'').trim().normalize('NFD')
  .replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s+/g,' ')

function match(query:string,number:unknown,fields:unknown[]) {
  const term=normalize(query)
  return !term || (/^\d{1,6}$/.test(term) && !!number && catalogNumber(term)===catalogNumber(String(number))) ||
    fields.flat().some(v=>normalize(v).includes(term))
}
export function matchesTreatment(entry:NotebookEntry, query:string) {
  const d=entry.details
  return match(query,d.registration_number,[entry.title,entry.parcel,entry.crop,d.registration_number,
    d.phyto_job,(d.book_detail as unknown as {workCode?:string}|null)?.workCode,d.active_ingredient,d.target_pest,d.product_lot_code,d.operator_name,categoryLabel(d.reason),d.notes])
}
export function matchesPlan(t:NutritionTreatment,query:string,link?:NotebookRow,product?:TreatmentProduct) {
  const number=link?.registration_number||t.catalogRegistrationNumber||product?.registrationNumber
  return !!t.phytoBatch?.products.some(line=>match(query,line.registration,[line.name,line.ingredient,line.registration,line.pest,categoryLabel(line.reason)])) ||
    match(query,number,[t.productName,t.notes,t.operatorName,t.targetPest,categoryLabel(t.treatmentType),
    number,categoryLabel(link?.reason),link?.active_ingredient||product?.activeIngredient,link?.target_pest,link?.operator_name,
    link?.product_lot_code,link?.production_unit_labels,link?.product_name,link?.notes])
}
export function needsMixture(unit:unknown,volume:unknown){
  return (unit==='ml_per_liter'||unit==='g_per_liter') && !(Number(volume)>0)
}
