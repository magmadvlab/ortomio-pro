import type {FieldRow} from '../types/fieldRow'
import type {FertilizerProduct} from '../types/nutrition'
import type {IrrigationSystem,IrrigationZone} from '../types/irrigation'
import {totalApplied} from './notebookChecks'

export const positive=(n:unknown):n is number=>typeof n==='number' && Number.isFinite(n) && n>0
export const formatAmount=(n:number)=>n.toLocaleString('it-IT',{maximumFractionDigits:3})
export const localDay=(now=new Date())=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Rome'}).format(now)
export function rowGeometry(row:FieldRow){
  const length=Number(row.lengthMeters)
  const width=Number(row.rowWidthMeters)||Number(row.distanceFromPreviousRow)/100
  const spacing=Number(row.plantSpacing)
  const count=Number(row.plantCount)|| (positive(spacing)?Math.floor(length*100/spacing):0)
  return {length,width,count,area:positive(length)&&positive(width)?length*width:0}
}
export function lineFlow(row:FieldRow,zone?:IrrigationZone,measured?:number,velocity?:number,system?:IrrigationSystem){
  const config=(row.irrigationLine??row.irrigationConfig) as (FieldRow['irrigationLine'] & {
    emitterSpacing?:number;emitterFlowRate?:number;dripperSpacing?:number;dripperFlowRate?:number;
    flowRatePerMeterLph?:number;flowRatePerMeter?:number
  })|undefined
  if(positive(measured))return {lph:measured,source:'Portata indicata per il filare'}
  const diameter=Number(config?.pipeDiameterMm??system?.pipeConfig?.diameterMm)
  if(positive(diameter)&&positive(velocity)){
    const lph=Math.PI*(diameter/2000)**2*velocity*3600000
    return {lph,source:'Diametro interno e velocità media indicata'}
  }
  if(positive(system?.flowRateLh))return {lph:system.flowRateLh,source:'Portata del sistema dedicato '+system.name}
  const perMeter=Number(config?.flowRatePerMeterLph??config?.flowRatePerMeter)
  if(positive(perMeter)&&positive(row.lengthMeters))return {lph:perMeter*row.lengthMeters,source:'Portata lineare × lunghezza del filare'}
  const spacing=Number(config?.emitterSpacingCm??config?.emitterSpacing??config?.dripperSpacing)
  const rate=Number(config?.emitterFlowRateLph??config?.emitterFlowRate??config?.dripperFlowRate)
  if(positive(spacing)&&positive(rate)&&positive(row.lengthMeters)){
    const count=Math.floor(row.lengthMeters*100/spacing)
    if(count>0)return {lph:count*rate,source:count+' erogatori stimati × '+formatAmount(rate)+' L/h'}
  }
  const emitter=system?.emitterConfig
  if(positive(emitter?.flowRateLh)){
    const count=emitter.count??(positive(emitter.spacingCm)?Math.floor(row.lengthMeters*100/emitter.spacingCm):0)
    if(positive(count))return {lph:count*emitter.flowRateLh,source:'Erogatori del sistema dedicato '+system?.name}
  }
  if(zone?.rowIds?.length===1 && zone.rowIds[0]===row.id && positive(zone.flowRateLph))
    return {lph:zone.flowRateLph,source:'Portata della zona dedicata'}
  return null
}
export function waterPlan(area:number,needMm:number,efficiency:number,alreadyLiters:number,lph:number,count:number){
  if(!positive(area)||!positive(efficiency)||efficiency>100 || !Number.isFinite(needMm)||needMm<0 ||
     !Number.isFinite(alreadyLiters)||alreadyLiters<0)return null
  const target=Math.max(0,area*needMm*100/efficiency-alreadyLiters)
  const minutes=positive(lph)?target===0?0:Math.max(1,Math.ceil(target*60/lph-1e-10)):null
  return {target,minutes,perPlant:positive(count)?target/count:null}
}
export const methods={
  soil:'Al suolo nella fascia coltivata',side_dress:'In banda laterale lungo la fila',
  granular_broadcast:'Distribuzione uniforme sulla superficie selezionata',
  fertigation:'Fertirrigazione sulle linee dei filari selezionati',
  foliar:'Applicazione fogliare sulle chiome dei filari selezionati'
}
export type Focus='N'|'P'|'K'
const titles={N:'nitrogenPercentage',P:'phosphorusPercentage',K:'potassiumPercentage'} as const
export function suitableProducts(products:FertilizerProduct[],focus:Focus,day:string){
  return products.filter(p=>{
    const title=p[titles[focus]]
    return positive(title)&&title<=100 && positive(p.recommendedDosage) &&
      Object.hasOwn(methods,p.applicationMethod) && (!p.expiryDate||p.expiryDate.slice(0,10)>=day)
  }).sort((a,b)=>a.name.localeCompare(b.name,'it'))
}
export function fertilizerAmount(product:FertilizerProduct,area:number,mixture?:number){
  if(!positive(area))return null
  return totalApplied({dosage:product.recommendedDosage,dosage_unit:product.dosageUnit,
    area_applied:area,mixture_liters:mixture??null})
}
