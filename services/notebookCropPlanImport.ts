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

import {polygonArea} from '../lib/prescription/zoneMetrics'
type PlanGeometry={type:'Polygon';coordinates:number[][][]}
type GraphicRow=ReturnType<typeof readCropPlan>[number] & {geometry:PlanGeometry}

export function readGraphicPlan(text:string,parcels:Set<string>):GraphicRow[]{
  const doc=JSON.parse(text.replace(/^\uFEFF/,''))
  if(doc?.type!=='FeatureCollection'||doc.crs||!Array.isArray(doc.features)||!doc.features.length||doc.features.length>500)
    throw Error('Usa una FeatureCollection GeoJSON WGS84 di 1–500 poligoni.')
  const seen=new Set<string>()
  let remaining=12000
  return doc.features.map((feature:unknown,index:number)=>{
    const f=feature as {type:string;properties:Record<string,unknown>;geometry:PlanGeometry}
    const g=f?.geometry
    if(f?.type!=='Feature'||!f.properties||g?.type!=='Polygon'||!Array.isArray(g.coordinates)||
      !g.coordinates.every(r=>Array.isArray(r)&&r.every(p=>Array.isArray(p)&&p.length===2)))
      throw Error('Geometria non supportata alla posizione '+(index+1))
    const count=g.coordinates.reduce((n,r)=>n+r.length,0)
    remaining-=count
    if(count>1500||remaining<0)throw Error('Semplifica i poligoni prima di importarli.')
    const area=Number((polygonArea(g.coordinates)/10000).toFixed(8))
    const fields=cropPlanColumns.map(key=>{
      const raw=key==='superficie_ha'?area.toFixed(8):f.properties[key]??''
      if(typeof raw!=='string'||/[\r\n]/.test(raw))throw Error('Proprietà testuale non valida: '+key)
      return '"'+raw.replaceAll('"','""')+'"'
    })
    const [row]=readCropPlan(cropPlanColumns.join(';')+'\n'+fields.join(';'),parcels)
    const key=JSON.stringify([row.parcel,row.start,row.end,row.crop.toLowerCase(),row.name.toLowerCase()])
    if(seen.has(key))throw Error('Ciclo ripetuto nel file: '+row.name)
    seen.add(key)
    return {...row,geometry:{type:'Polygon',coordinates:g.coordinates}}
  })
}
